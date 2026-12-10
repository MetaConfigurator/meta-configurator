import {getLocalStorage} from '@/extensions/storage/installedExtensions';

// Maximum size of one extension's storage: 100 KB
 export const EXTENSION_STORAGE_LIMIT = 100 * 1024;

const STORAGE_KEY_PREFIX = 'extensionStorage.';

// Error thrown to the extension when a storage call cannot be carried out
export class ExtensionStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExtensionStorageError';
  }
}

export interface ExtensionStorage {
  // gives a copy of the stored value, or undefined if the key is not set
  get(key: string): unknown;
  // stores a copy of a JSON-compatible value; throws ExtensionStorageError if it does not fit
  set(key: string, value: unknown): void;
  remove(key: string): void;
  keys(): string[];
  clear(): void;
}

// Creates the storage of one extension.
export function createExtensionStorage(
  extensionId: string,
  storage: Storage | null = getLocalStorage()
): ExtensionStorage {
  const storageKey = extensionStorageKey(extensionId);

  function read(): Record<string, unknown> {
    try {
      const raw = storage?.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {}; // broken content is treated as empty instead of breaking the extension
    }
  }

  function write(values: Record<string, unknown>): void {
    if (!storage) {
      throw new ExtensionStorageError('Browser storage is not available.');
    }
    const serialized = JSON.stringify(values);
    if (serialized.length > EXTENSION_STORAGE_LIMIT) {
      throw new ExtensionStorageError(
        `The storage of the extension "${extensionId}" would exceed its limit of ` +
          `${EXTENSION_STORAGE_LIMIT / 1024} KB (${Math.ceil(serialized.length / 1024)} KB).`
      );
    }
    try {
      if (Object.keys(values).length === 0) {
        storage.removeItem(storageKey);
      } else {
        storage.setItem(storageKey, serialized);
      }
    } catch {
      throw new ExtensionStorageError('The browser storage is full.');
    }
  }

  return {
    get(key) {
      checkKey(key);
      const values = read();
      return Object.prototype.hasOwnProperty.call(values, key)
        ? structuredClone(values[key])
        : undefined;
    },
    set(key, value) {
      checkKey(key);
      const values = read();
      values[key] = toJsonCopy(value);
      write(values);
    },
    remove(key) {
      checkKey(key);
      const values = read();
      if (Object.prototype.hasOwnProperty.call(values, key)) {
        delete values[key];
        write(values);
      }
    },
    keys() {
      return Object.keys(read());
    },
    clear() {
      write({});
    },
  };
}

// Deletes the complete storage of an extension
 export function deleteExtensionStorage(
  extensionId: string,
  storage: Storage | null = getLocalStorage()
): void {
  try {
    storage?.removeItem(extensionStorageKey(extensionId));
  } catch (error) {
    console.warn(`Could not delete the storage of the extension "${extensionId}".`, error);
  }
}

export function extensionStorageKey(extensionId: string): string {
  return STORAGE_KEY_PREFIX + extensionId;
}

function checkKey(key: unknown): void {
  if (typeof key !== 'string' || key.length === 0) {
    throw new ExtensionStorageError('A storage key must be a non-empty string.');
  }
}

// Returns a JSON copy of the value, or throws if the value cannot be stored as JSON.
function toJsonCopy(value: unknown): unknown {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new ExtensionStorageError('The value cannot be stored: it is not JSON-compatible.');
  }
  if (serialized === undefined) {
    throw new ExtensionStorageError(
      'The value cannot be stored: use remove() to delete a key, and only store JSON values.'
    );
  }
  return JSON.parse(serialized);
}
