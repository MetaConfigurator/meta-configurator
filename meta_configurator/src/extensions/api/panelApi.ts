import {watch, type EffectScope, type WatchSource} from 'vue';
import _ from 'lodash';
import {EXTENSION_API_VERSION} from '@/extensions/extensionApiVersion';
import type {
  ExtensionManifest,
  ExtensionPanelMode,
  ExtensionPermission,
} from '@/extensions/manifest/extensionManifest';
import type {ExtensionStorage} from '@/extensions/storage/extensionStorage';
import type {Path} from '@/utility/path';

// The Panel API: the object an extension panel receives as its "api" prop.
// Every function that touches MetaConfigurator checks a permission from the manifest.
// The documents are those of the mode the panel is shown in, like for the built-in panels:
// - dataEditor:   data = the data document,   schema = the schema (writable)
// - schemaEditor: data = the schema document, schema = the meta schema (read-only)
// - settings:     data = the settings,        schema = the settings schema (read-only)

export interface PanelApi {
  readonly apiVersion: string;
  readonly extensionId: string;
  readonly mode: ExtensionPanelMode;
  readonly permissions: readonly ExtensionPermission[];
  hasPermission(permission: ExtensionPermission): boolean;
  readonly data: DocumentApi;
  readonly schema: DocumentApi;
  readonly selection: SelectionApi;
  readonly validation: ValidationApi;
  readonly storage: ExtensionStorage;
  readonly settings: SettingsApi;
  notify(notification: ExtensionNotification): void;
}

export interface DocumentApi {
  // a copy of the value at the path (whole document for []); undefined if there is none
  get(path?: Path): unknown;
  // sets the value at the path; [] replaces the whole document. Can be undone by the user.
  set(path: Path, value: unknown): void;
  remove(path: Path): void;
  // calls the callback with a copy of the value at the path whenever it changes; returns a stop function
  watch(callback: (value: unknown) => void, path?: Path): () => void;
}

export interface SelectionApi {
  // path of the selected element; [] for the root
  get(): Path;
  set(path: Path): void;
  watch(callback: (path: Path) => void): () => void;
}

export interface ExtensionValidationError {
  path: Path;
  message: string;
  keyword: string;
}

export interface ValidationApi {
  getErrors(): ExtensionValidationError[];
  watch(callback: (errors: ExtensionValidationError[]) => void): () => void;
}

export interface SettingsApi {
  // the extension's own settings from the Settings editor (always allowed)
  get(): Record<string, unknown>;
  get(name: string): unknown;
  watch(callback: (settings: Record<string, unknown>) => void): () => void;
}

export type NotificationSeverity = 'info' | 'success' | 'warn' | 'error';

export interface ExtensionNotification {
  summary: string;
  detail?: string;
  severity?: NotificationSeverity;
}

// Error thrown to the extension when a call is not allowed or its arguments are wrong
export class ExtensionApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExtensionApiError';
  }
}

export class ExtensionPermissionError extends ExtensionApiError {
  constructor(
    public readonly extensionId: string,
    public readonly permission: ExtensionPermission,
    call: string
  ) {
    super(
      `The extension "${extensionId}" needs the permission "${permission}" for ${call}. ` +
        'Add it to "permissions" in its manifest.json.'
    );
    this.name = 'ExtensionPermissionError';
  }
}

// What MetaConfigurator provides to the API for one panel. Reading a value inside a Vue
// computed or render function is reactive; "source" is watched for changes.
export interface PanelHost {
  data: HostDocument;
  schema: HostDocument;
  selection: {read(): Path; write(path: Path): void; source(): WatchSource};
  validation: {read(): ExtensionValidationError[]; source(): WatchSource};
  settings: {read(): Record<string, unknown>; source(): WatchSource};
  storage(): ExtensionStorage;
  notify(
    notification: Required<Pick<ExtensionNotification, 'summary' | 'severity'>> & {
      detail?: string;
    }
  ): void;
}

export interface HostDocument {
  read(): unknown;
  source(): WatchSource;
  // undefined if the document cannot be changed in this mode
  writer?: {setAt(path: Path, value: unknown): void; removeAt(path: Path): void};
}

export interface PanelApiOptions {
  manifest: ExtensionManifest;
  mode: ExtensionPanelMode;
  host: PanelHost;
  // watchers are created in it, so they stop when the panel is closed
  scope: EffectScope;
}

const SEVERITIES: readonly NotificationSeverity[] = ['info', 'success', 'warn', 'error'];
const MAX_SUMMARY_LENGTH = 200;
const MAX_DETAIL_LENGTH = 1000;

export function createPanelApi({manifest, mode, host, scope}: PanelApiOptions): PanelApi {
  const permissions = Object.freeze([...manifest.permissions]);

  function requirePermission(permission: ExtensionPermission, call: string): void {
    if (!permissions.includes(permission)) {
      throw new ExtensionPermissionError(manifest.id, permission, call);
    }
  }

  // creates a watcher that stops with the panel; the callback gets a value only when it changed
  function watchValue<T>(source: WatchSource, read: () => T, callback: (value: T) => void) {
    if (typeof callback !== 'function') {
      throw new ExtensionApiError('watch() needs a callback function.');
    }
    // a copy: the documents are changed in place, so the old object would always look equal
    let previous = copy(read());
    const stop = scope.run(() =>
      watch(source, () => {
        const value = read();
        if (!_.isEqual(value, previous)) {
          previous = copy(value);
          callback(copy(value));
        }
      })
    );
    if (!stop) {
      throw new ExtensionApiError('The panel is closed, its watchers cannot be started.');
    }
    return () => stop();
  }

  function documentApi(document: HostDocument, name: 'data' | 'schema'): DocumentApi {
    const read = `${name}:read` as const;
    const write = `${name}:write` as const;

    function writer(call: string) {
      requirePermission(write, call);
      if (!document.writer) {
        throw new ExtensionApiError(
          `api.${name} is read-only in the mode "${mode}", it cannot be changed by ${call}.`
        );
      }
      return document.writer;
    }

    return Object.freeze({
      get(path: Path = []) {
        requirePermission(read, `api.${name}.get()`);
        return copy(valueAt(document.read(), checkPath(path)));
      },
      set(path: Path, value: unknown) {
        const target = writer(`api.${name}.set()`);
        target.setAt(checkPath(path), toJsonCopy(value));
      },
      remove(path: Path) {
        const target = writer(`api.${name}.remove()`);
        target.removeAt(checkPath(path));
      },
      watch(callback: (value: unknown) => void, path: Path = []) {
        requirePermission(read, `api.${name}.watch()`);
        const checked = checkPath(path);
        return watchValue(document.source(), () => valueAt(document.read(), checked), callback);
      },
    });
  }

  const selection: SelectionApi = Object.freeze({
    get() {
      requirePermission('selection:read', 'api.selection.get()');
      return copy(host.selection.read());
    },
    set(path: Path) {
      requirePermission('selection:write', 'api.selection.set()');
      host.selection.write(copy(checkPath(path)));
    },
    watch(callback: (path: Path) => void) {
      requirePermission('selection:read', 'api.selection.watch()');
      return watchValue(host.selection.source(), () => host.selection.read(), callback);
    },
  });

  const validation: ValidationApi = Object.freeze({
    getErrors() {
      requirePermission('validation:read', 'api.validation.getErrors()');
      return copy(host.validation.read());
    },
    watch(callback: (errors: ExtensionValidationError[]) => void) {
      requirePermission('validation:read', 'api.validation.watch()');
      return watchValue(host.validation.source(), () => host.validation.read(), callback);
    },
  });

  function storageCall<K extends keyof ExtensionStorage>(name: K): ExtensionStorage[K] {
    return ((...args: unknown[]) => {
      requirePermission('storage', `api.storage.${name}()`);
      return (host.storage()[name] as (...args: unknown[]) => unknown)(...args);
    }) as ExtensionStorage[K];
  }

  const storage: ExtensionStorage = Object.freeze({
    get: storageCall('get'),
    set: storageCall('set'),
    remove: storageCall('remove'),
    keys: storageCall('keys'),
    clear: storageCall('clear'),
  });

  function getSettings(name?: string): unknown {
    const settings = host.settings.read();
    if (name === undefined) {
      return copy(settings);
    }
    return Object.prototype.hasOwnProperty.call(settings, name) ? settings[name] : undefined;
  }

  const settings: SettingsApi = Object.freeze({
    get: getSettings as SettingsApi['get'],
    watch(callback: (settings: Record<string, unknown>) => void) {
      return watchValue(host.settings.source(), () => host.settings.read(), callback);
    },
  });

  return Object.freeze({
    apiVersion: EXTENSION_API_VERSION,
    extensionId: manifest.id,
    mode,
    permissions,
    hasPermission: (permission: ExtensionPermission) => permissions.includes(permission),
    data: documentApi(host.data, 'data'),
    schema: documentApi(host.schema, 'schema'),
    selection,
    validation,
    storage,
    settings,
    notify(notification: ExtensionNotification) {
      requirePermission('notifications', 'api.notify()');
      const {summary, detail, severity = 'info'} = (notification ?? {}) as ExtensionNotification;
      if (typeof summary !== 'string' || summary.trim() === '') {
        throw new ExtensionApiError('api.notify() needs a non-empty "summary" text.');
      }
      if (detail !== undefined && typeof detail !== 'string') {
        throw new ExtensionApiError('The "detail" of api.notify() must be a text.');
      }
      if (!SEVERITIES.includes(severity)) {
        throw new ExtensionApiError(`The "severity" of api.notify() must be one of ${SEVERITIES}.`);
      }
      host.notify({
        // the extension name tells the user where the notification comes from
        summary: `${manifest.name}: ${summary.slice(0, MAX_SUMMARY_LENGTH)}`,
        severity,
        ...(detail !== undefined && {detail: detail.slice(0, MAX_DETAIL_LENGTH)}),
      });
    },
  });
}

// Checks that a path is an array of object keys and array indices
export function checkPath(path: unknown): Path {
  if (
    !Array.isArray(path) ||
    !path.every(
      element =>
        typeof element === 'string' || (Number.isInteger(element) && (element as number) >= 0)
    )
  ) {
    throw new ExtensionApiError(
      'A path must be an array of object keys and array indices, e.g. ["items", 0, "name"].'
    );
  }
  return path as Path;
}

function valueAt(document: unknown, path: Path): unknown {
  let current: unknown = document;
  for (const key of path) {
    if (
      current === null ||
      typeof current !== 'object' ||
      !Object.prototype.hasOwnProperty.call(current, key)
    ) {
      return undefined;
    }
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

// The extension gets copies: changing them does not change MetaConfigurator's documents
function copy<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function toJsonCopy(value: unknown): unknown {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new ExtensionApiError('The value is not JSON-compatible.');
  }
  if (serialized === undefined) {
    throw new ExtensionApiError(
      'The value is not JSON-compatible, use remove() to delete a value.'
    );
  }
  return JSON.parse(serialized);
}
