import {beforeEach, describe, expect, it, vi} from 'vitest';
import {computed, effectScope, nextTick, ref, shallowRef, triggerRef, type EffectScope} from 'vue';
import _ from 'lodash';
import {EXTENSION_API_VERSION} from '@/extensions/extensionApiVersion';
import type {ExtensionManifest, ExtensionPermission} from '@/extensions/manifest/extensionManifest';
import {
  createPanelApi,
  ExtensionApiError,
  ExtensionPermissionError,
  type ExtensionValidationError,
  type PanelApi,
  type PanelHost,
} from '@/extensions/api/panelApi';
import {createExtensionStorage} from '@/extensions/storage/extensionStorage';
import {saveInstalledExtensions} from '@/extensions/storage/installedExtensions';
import type {Path} from '@/utility/path';

const ALL_PERMISSIONS: ExtensionPermission[] = [
  'data:read',
  'data:write',
  'schema:read',
  'schema:write',
  'selection:read',
  'selection:write',
  'validation:read',
  'storage',
  'notifications',
];

function manifest(permissions: ExtensionPermission[]): ExtensionManifest {
  return {
    id: 'demo',
    name: 'Demo',
    version: '1.0.0',
    engines: {metaConfiguratorApi: '^0.2.0', vue: '^3.5.0'},
    main: 'index.js',
    permissions,
    panels: [{id: 'main', label: 'Demo', icon: 'pi pi-box', modes: ['dataEditor']}],
  };
}

// A host like MetaConfigurator's: shallow refs that are changed in place and then triggered
function fakeHost(options: {schemaWritable?: boolean} = {}) {
  const data = shallowRef<any>({name: 'Ada', items: [{id: 1}]});
  const schema = shallowRef<any>({type: 'object'});
  const selection = ref<Path>([]);
  const validation = shallowRef<ExtensionValidationError[]>([]);
  const settings = shallowRef<Record<string, unknown>>({color: 'yellow'});
  const notify = vi.fn();

  function setAt(target: typeof data, path: Path, value: unknown) {
    if (path.length === 0) {
      target.value = value;
    } else {
      _.set(target.value, path, value);
    }
    triggerRef(target);
  }
  function removeAt(target: typeof data, path: Path) {
    _.unset(target.value, path);
    triggerRef(target);
  }

  const host: PanelHost = {
    data: {
      read: () => data.value,
      source: () => data,
      writer: {setAt: (p, v) => setAt(data, p, v), removeAt: p => removeAt(data, p)},
    },
    schema: {
      read: () => schema.value,
      source: () => schema,
      ...(options.schemaWritable !== false && {
        writer: {setAt: (p, v) => setAt(schema, p, v), removeAt: p => removeAt(schema, p)},
      }),
    },
    selection: {
      read: () => selection.value,
      write: path => (selection.value = path),
      source: () => selection,
    },
    validation: {read: () => validation.value, source: () => validation},
    settings: {read: () => settings.value, source: () => settings},
    storage: () => createExtensionStorage('demo'),
    notify,
  };
  return {host, data, schema, selection, validation, settings, notify};
}

let scope: EffectScope;
let fake: ReturnType<typeof fakeHost>;

function createApi(permissions: ExtensionPermission[] = ALL_PERMISSIONS, options = {}): PanelApi {
  fake = fakeHost(options);
  return createPanelApi({
    manifest: manifest(permissions),
    mode: 'dataEditor',
    host: fake.host,
    scope,
  });
}

beforeEach(() => {
  scope = effectScope(true);
  window.localStorage.clear();
});

describe('general', () => {
  it('describes the extension, its mode and its permissions', () => {
    const api = createApi(['data:read']);
    expect(api.apiVersion).toBe(EXTENSION_API_VERSION);
    expect(api.extensionId).toBe('demo');
    expect(api.mode).toBe('dataEditor');
    expect(api.permissions).toEqual(['data:read']);
    expect(api.hasPermission('data:read')).toBe(true);
    expect(api.hasPermission('data:write')).toBe(false);
  });

  it('cannot be changed by the extension', () => {
    const api = createApi(['data:read']);
    expect(Object.isFrozen(api)).toBe(true);
    expect(Object.isFrozen(api.data)).toBe(true);
    expect(() => (api.permissions as ExtensionPermission[]).push('data:write')).toThrow();
    expect(api.hasPermission('data:write')).toBe(false);
  });
});

describe('permissions', () => {
  it('refuses every call whose permission is not in the manifest', () => {
    const api = createApi([]);
    const calls: [string, () => unknown][] = [
      ['data:read', () => api.data.get()],
      ['data:read', () => api.data.watch(() => {})],
      ['data:write', () => api.data.set(['name'], 'x')],
      ['data:write', () => api.data.remove(['name'])],
      ['schema:read', () => api.schema.get()],
      ['schema:write', () => api.schema.set(['type'], 'array')],
      ['selection:read', () => api.selection.get()],
      ['selection:write', () => api.selection.set(['name'])],
      ['validation:read', () => api.validation.getErrors()],
      ['storage', () => api.storage.get('key')],
      ['storage', () => api.storage.set('key', 1)],
      ['notifications', () => api.notify({summary: 'hi'})],
    ];
    for (const [permission, call] of calls) {
      expect(call).toThrow(ExtensionPermissionError);
      expect(call).toThrow(`needs the permission "${permission}"`);
    }
    // nothing was changed or shown
    expect(fake.data.value.name).toBe('Ada');
    expect(fake.notify).not.toHaveBeenCalled();
  });

  it('names the call and tells the developer how to fix it', () => {
    const api = createApi(['data:read']);
    expect(() => api.data.set(['name'], 'x')).toThrow(
      'The extension "demo" needs the permission "data:write" for api.data.set(). ' +
        'Add it to "permissions" in its manifest.json.'
    );
  });

  it("allows the extension's own settings without a permission", () => {
    const api = createApi([]);
    expect(api.settings.get()).toEqual({color: 'yellow'});
    expect(api.settings.get('color')).toBe('yellow');
    expect(api.settings.get('missing')).toBeUndefined();
  });
});

describe('api.data', () => {
  it('returns copies: changing them does not change the document', () => {
    const api = createApi();
    const copy = api.data.get() as any;
    copy.name = 'changed';
    (api.data.get(['items']) as any[]).push({id: 2});

    expect(fake.data.value).toEqual({name: 'Ada', items: [{id: 1}]});
    expect(api.data.get(['items', 0, 'id'])).toBe(1);
    expect(api.data.get(['missing', 'deeper'])).toBeUndefined();
  });

  it('sets and removes values, and stores a copy of what it gets', () => {
    const api = createApi();
    const value = {id: 2};
    api.data.set(['items', 1], value);
    value.id = 99;
    api.data.remove(['name']);

    expect(fake.data.value).toEqual({items: [{id: 1}, {id: 2}]});
    api.data.set([], {replaced: true});
    expect(fake.data.value).toEqual({replaced: true});
  });

  it('refuses wrong paths and values that are not JSON', () => {
    const api = createApi();
    expect(() => api.data.get('name' as any)).toThrow(ExtensionApiError);
    expect(() => api.data.set([-1], 1)).toThrow('A path must be an array');
    expect(() => api.data.set([{} as any], 1)).toThrow('A path must be an array');
    expect(() => api.data.set(['x'], undefined)).toThrow('use remove() to delete a value');
    const circular: any = {};
    circular.self = circular;
    expect(() => api.data.set(['x'], circular)).toThrow('not JSON-compatible');
  });

  it('is reactive inside a computed, also when the document is changed in place', () => {
    const api = createApi();
    const name = scope.run(() => computed(() => api.data.get(['name'])))!;
    expect(name.value).toBe('Ada');
    fake.data.value.name = 'Grace';
    triggerRef(fake.data);
    expect(name.value).toBe('Grace');
  });

  it('watch calls back with a copy when the watched value changes, and only then', async () => {
    const api = createApi();
    const onName = vi.fn();
    const onItems = vi.fn();
    api.data.watch(onName, ['name']);
    api.data.watch(onItems, ['items']);

    api.data.set(['name'], 'Grace');
    await nextTick();
    expect(onName).toHaveBeenCalledWith('Grace');
    expect(onItems).not.toHaveBeenCalled();

    // a change in place, like the editors make
    fake.data.value.items.push({id: 2});
    triggerRef(fake.data);
    await nextTick();
    expect(onItems).toHaveBeenCalledWith([{id: 1}, {id: 2}]);
  });

  it('watchers stop with the stop function and when the panel is closed', async () => {
    const api = createApi();
    const stopped = vi.fn();
    const closed = vi.fn();
    const stop = api.data.watch(stopped);
    api.data.watch(closed);

    stop();
    api.data.set(['name'], 'one');
    await nextTick();
    expect(stopped).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledTimes(1);

    scope.stop();
    api.data.set(['name'], 'two');
    await nextTick();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(() => api.data.watch(() => {})).toThrow('The panel is closed');
  });
});

describe('api.schema', () => {
  it('reads and writes the schema where it is a document', () => {
    const api = createApi();
    api.schema.set(['title'], 'Person');
    expect(api.schema.get()).toEqual({type: 'object', title: 'Person'});
  });

  it('is read-only where MetaConfigurator builds the schema', () => {
    const api = createApi(ALL_PERMISSIONS, {schemaWritable: false});
    expect(api.schema.get(['type'])).toBe('object');
    expect(() => api.schema.set(['type'], 'array')).toThrow(
      'api.schema is read-only in the mode "dataEditor"'
    );
    expect(() => api.schema.remove(['type'])).toThrow('read-only');
  });
});

describe('api.selection and api.validation', () => {
  it('reads, sets and watches the selected element', async () => {
    const api = createApi();
    const onSelect = vi.fn();
    api.selection.watch(onSelect);

    api.selection.set(['items', 0]);
    await nextTick();

    expect(fake.selection.value).toEqual(['items', 0]);
    expect(api.selection.get()).toEqual(['items', 0]);
    expect(onSelect).toHaveBeenCalledWith(['items', 0]);
  });

  it('gives copies of the validation errors and reports new ones', async () => {
    const api = createApi();
    const onErrors = vi.fn();
    api.validation.watch(onErrors);
    const error = {path: ['name'], message: 'must be number', keyword: 'type'};

    fake.validation.value = [error];
    await nextTick();

    expect(onErrors).toHaveBeenCalledWith([error]);
    const errors = api.validation.getErrors();
    errors[0]!.message = 'changed';
    expect(fake.validation.value[0]!.message).toBe('must be number');
  });
});

describe('api.notify', () => {
  it('shows a notification with the extension name in front', () => {
    const api = createApi(['notifications']);
    api.notify({summary: 'Saved', detail: '3 items', severity: 'success'});
    api.notify({summary: 'Hello'});

    expect(fake.notify).toHaveBeenNthCalledWith(1, {
      summary: 'Demo: Saved',
      detail: '3 items',
      severity: 'success',
    });
    expect(fake.notify).toHaveBeenNthCalledWith(2, {summary: 'Demo: Hello', severity: 'info'});
  });

  it('refuses wrong notifications and shortens long texts', () => {
    const api = createApi(['notifications']);
    expect(() => api.notify({summary: ''})).toThrow('non-empty "summary"');
    expect(() => api.notify(undefined as any)).toThrow('non-empty "summary"');
    expect(() => api.notify({summary: 'x', severity: 'danger' as any})).toThrow('"severity"');
    expect(() => api.notify({summary: 'x', detail: 5 as any})).toThrow('"detail"');

    api.notify({summary: 'a'.repeat(1000)});
    expect(fake.notify.mock.calls[0]![0].summary).toHaveLength('Demo: '.length + 200);
  });
});

describe('api.storage and api.settings', () => {
  it("stores the extension's own data", () => {
    saveInstalledExtensions({
      demo: {
        manifestUrl: 'https://example.org/manifest.json',
        manifest: manifest(['storage']),
        enabled: true,
        installedAt: '2026-01-01T00:00:00.000Z',
        storage: {},
      },
    });
    const api = createApi(['storage']);
    api.storage.set('count', 3);
    expect(api.storage.get('count')).toBe(3);
    expect(api.storage.keys()).toEqual(['count']);
    api.storage.remove('count');
    expect(api.storage.keys()).toEqual([]);
  });

  it("calls back when the extension's settings change", async () => {
    const api = createApi([]);
    const onSettings = vi.fn();
    api.settings.watch(onSettings);

    fake.settings.value = {color: 'blue'};
    await nextTick();

    expect(onSettings).toHaveBeenCalledWith({color: 'blue'});
  });
});
