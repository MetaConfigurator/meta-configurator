
//  Keeps the JavaScript code of extensions that were installed from a .mcext.json file
//  Extensions installed from a URL are not stored here; their code is downloaded from the url

export const EXTENSION_CODE_DB_NAME = 'metaconfigurator_extensions_db';
export const EXTENSION_CODE_DB_VERSION = 1;
export const EXTENSION_CODE_STORE = 'extension_code';

interface StoredExtensionCode {
  key: string; //extension id
  code: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openExtensionCodeDb(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available.'));
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(EXTENSION_CODE_DB_NAME, EXTENSION_CODE_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(EXTENSION_CODE_STORE)) {
        db.createObjectStore(EXTENSION_CODE_STORE, {keyPath: 'key'});
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () =>
      reject(new Error(request.error?.message ?? 'Failed to open the extension code database.'));
  }).catch(error => {
    dbPromise = null;
    throw error;
  });

  return dbPromise;
}


// Stores or replaces the code of an extension.
export async function putExtensionCode(extensionId: string, code: string): Promise<void> {
  const value: StoredExtensionCode = {key: extensionId, code};
  await runWriteTransaction(store => store.put(value), 'store the code of', extensionId);
}

//  Reads the code of an extension.
export async function getExtensionCode(extensionId: string): Promise<string | null> {
  const db = await openExtensionCodeDb();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction(EXTENSION_CODE_STORE, 'readonly')
      .objectStore(EXTENSION_CODE_STORE)
      .get(extensionId);
    request.onsuccess = () => {
      const result = request.result as StoredExtensionCode | undefined;
      resolve(typeof result?.code === 'string' ? result.code : null);
    };
    request.onerror = () =>
      reject(
        new Error(
          request.error?.message ?? `Failed to read the code of the extension "${extensionId}".`
        )
      );
  });
}

// Deletes the code of an extension. Does nothing if none is stored.
export async function deleteExtensionCode(extensionId: string): Promise<void> {
  await runWriteTransaction(store => store.delete(extensionId), 'delete the code of', extensionId);
}

async function runWriteTransaction(
  operation: (store: IDBObjectStore) => void,
  action: string,
  extensionId: string
): Promise<void> {
  const db = await openExtensionCodeDb();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(EXTENSION_CODE_STORE, 'readwrite');
    operation(transaction.objectStore(EXTENSION_CODE_STORE));
    const message = `Failed to ${action} the extension "${extensionId}".`;
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error(transaction.error?.message ?? message));
    transaction.onabort = () => reject(new Error(transaction.error?.message ?? message));
  });
}
