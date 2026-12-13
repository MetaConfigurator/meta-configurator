import {
  getLocalStorage,
  INSTALLED_EXTENSIONS_STORAGE_KEY,
  isObject,
  readStoredExtensions,
} from '@/extensions/storage/installedExtensions';

// Each extension's own data (api.storage), kept in its entry in localStorage['extensions']
// under "storage" getExtensionStorageUsage shows how much is used.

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
  // stores a copy of a JSON-compatible value
  set(key: string, value: unknown): void;
  remove(key: string): void;
  keys(): string[];
  clear(): void;
}

// Creates the storage of one installed extension
export function createExtensionStorage(
  extensionId: string,
  storage: Storage | null = getLocalStorage()
): ExtensionStorage {
  function read(): Record<string, unknown> {
    const entry = getEntry(readStoredExtensions(storage), extensionId);
    return entry && isObject(entry.storage) ? entry.storage : {};
  }

  function write(values: Record<string, unknown>): void {
    if (!storage) {
      throw new ExtensionStorageError('Browser storage is not available.');
    }
    const stored = readStoredExtensions(storage);
    const entry = getEntry(stored, extensionId);
    if (!entry) {
      throw new ExtensionStorageError(`The extension "${extensionId}" is not installed.`);
    }
    entry.storage = values;
    try {
      storage.setItem(INSTALLED_EXTENSIONS_STORAGE_KEY, JSON.stringify(stored));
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


export interface ExtensionStorageUsage {
  // the extension's own data (api.storage)
  dataSize: number;
  // the whole entry: manifest, status and data
  totalSize: number;
}

// Returns the storage used by an extension, or undefined if it is not installed
export function getExtensionStorageUsage(
  extensionId: string,
  storage: Storage | null = getLocalStorage()
): ExtensionStorageUsage | undefined {
  const entry = getEntry(readStoredExtensions(storage), extensionId);
  if (!entry) {
    return undefined;
  }
  return {
    dataSize: JSON.stringify(isObject(entry.storage) ? entry.storage : {}).length,
    totalSize: JSON.stringify(entry).length,
  };
}

function getEntry(
  stored: Record<string, unknown>,
  extensionId: string
): Record<string, any> | undefined {
  if (!Object.prototype.hasOwnProperty.call(stored, extensionId)) {
    return undefined;
  }
  const entry = stored[extensionId];
  return isObject(entry) ? entry : undefined;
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
