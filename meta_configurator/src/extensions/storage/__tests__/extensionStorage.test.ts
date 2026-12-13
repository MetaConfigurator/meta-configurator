import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  createExtensionStorage,
  ExtensionStorageError,
  getExtensionStorageUsage,
} from '@/extensions/storage/extensionStorage';
import {
  INSTALLED_EXTENSIONS_STORAGE_KEY,
  loadInstalledExtensions,
  saveInstalledExtensions,
  type InstalledExtension,
} from '@/extensions/storage/installedExtensions';
import {FakeStorage} from './fakeStorage';

function installed(id: string): InstalledExtension {
  return {
    manifestUrl: `https://example.org/${id}/manifest.json`,
    manifest: {
      id,
      name: id,
      version: '1.0.0',
      engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
      main: 'index.js',
      permissions: ['storage'],
      panels: [{id: 'main', label: id, icon: 'pi pi-box', modes: ['dataEditor']}],
    },
    enabled: true,
    installedAt: '2026-12-10T10:00:00.000Z',
    storage: {},
  };
}

// a browser storage with the given extensions installed
function storageWith(...ids: string[]): FakeStorage {
  const storage = new FakeStorage();
  saveInstalledExtensions(Object.fromEntries(ids.map(id => [id, installed(id)])), storage);
  return storage;
}

describe('extension storage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores, reads, lists and removes values', () => {
    const storage = createExtensionStorage('demo', storageWith('demo'));
    expect(storage.get('missing')).toBeUndefined();

    storage.set('count', 3);
    storage.set('options', {color: 'red', sizes: [1, 2]});
    expect(storage.get('count')).toBe(3);
    expect(storage.get('options')).toEqual({color: 'red', sizes: [1, 2]});
    expect(storage.keys()).toEqual(['count', 'options']);

    storage.remove('count');
    expect(storage.get('count')).toBeUndefined();
    expect(storage.keys()).toEqual(['options']);
  });

  it('keeps the data inside the extension entry in localStorage["extensions"]', () => {
    const browserStorage = storageWith('demo');
    createExtensionStorage('demo', browserStorage).set('lastSmiles', 'CCO');

    const stored = JSON.parse(browserStorage.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY)!);
    expect(stored.demo.storage).toEqual({lastSmiles: 'CCO'});
    // manifest and status are unchanged
    expect({...stored.demo, storage: {}}).toEqual(installed('demo'));
    // and the data is visible when the installed extensions are loaded
    expect(loadInstalledExtensions(browserStorage).demo!.storage).toEqual({lastSmiles: 'CCO'});
  });

  it('keeps values after a reload (a new storage object for the same extension)', () => {
    const browserStorage = storageWith('demo');
    createExtensionStorage('demo', browserStorage).set('lastSmiles', 'CCO');
    expect(createExtensionStorage('demo', browserStorage).get('lastSmiles')).toBe('CCO');
  });

  it('copies values in and out', () => {
    const storage = createExtensionStorage('demo', storageWith('demo'));
    const original = {list: [1]};
    storage.set('value', original);

    original.list.push(2); // changing the object after set() does not change the stored value
    const read = storage.get('value') as {list: number[]};
    read.list.push(3); // changing the returned object does not change the stored value either

    expect(storage.get('value')).toEqual({list: [1]});
  });

  it('keeps the data of different extensions apart', () => {
    const browserStorage = storageWith('first', 'second');
    createExtensionStorage('first', browserStorage).set('key', 'one');
    createExtensionStorage('second', browserStorage).set('key', 'two');
    expect(createExtensionStorage('first', browserStorage).get('key')).toBe('one');
    expect(createExtensionStorage('second', browserStorage).get('key')).toBe('two');
  });

  it('has no size limit', () => {
    const storage = createExtensionStorage('demo', storageWith('demo'));
    const big = 'x'.repeat(500 * 1024);
    storage.set('big', big);
    expect(storage.get('big')).toBe(big);
  });

  it('refuses values that are not JSON-compatible', () => {
    const storage = createExtensionStorage('demo', storageWith('demo'));
    const circular: any = {};
    circular.self = circular;
    for (const value of [undefined, () => 1, circular, BigInt(1)]) {
      expect(() => storage.set('key', value)).toThrow(ExtensionStorageError);
    }
    expect(storage.keys()).toEqual([]);
  });

  it('refuses empty or non-string keys', () => {
    const storage = createExtensionStorage('demo', storageWith('demo'));
    expect(() => storage.set('', 1)).toThrow(ExtensionStorageError);
    expect(() => storage.get(1 as any)).toThrow(ExtensionStorageError);
  });

  it('refuses to write for an extension that is not installed', () => {
    const storage = createExtensionStorage('unknown', storageWith('demo'));
    expect(storage.get('key')).toBeUndefined();
    expect(() => storage.set('key', 1)).toThrow('The extension "unknown" is not installed.');
  });

  it('reports a full browser storage as an extension storage error', () => {
    const browserStorage = storageWith('demo');
    browserStorage.failOnWrite = true;
    expect(() => createExtensionStorage('demo', browserStorage).set('key', 1)).toThrow(
      'The browser storage is full.'
    );
  });

  it('reports a missing browser storage as an extension storage error', () => {
    const storage = createExtensionStorage('demo', null);
    expect(storage.get('key')).toBeUndefined();
    expect(() => storage.set('key', 1)).toThrow('Browser storage is not available.');
  });

  it('treats broken data of the extension as empty', () => {
    const browserStorage = new FakeStorage();
    browserStorage.setItem(
      INSTALLED_EXTENSIONS_STORAGE_KEY,
      JSON.stringify({demo: {...installed('demo'), storage: 'broken'}})
    );
    const storage = createExtensionStorage('demo', browserStorage);
    expect(storage.keys()).toEqual([]);
    storage.set('key', 1);
    expect(storage.get('key')).toBe(1);
  });

  it('clear() removes the data of one extension only', () => {
    const browserStorage = storageWith('first', 'second');
    const first = createExtensionStorage('first', browserStorage);
    const second = createExtensionStorage('second', browserStorage);
    first.set('a', 1);
    second.set('b', 2);

    first.clear();
    expect(first.keys()).toEqual([]);
    expect(second.get('b')).toBe(2);
  });

  it('removing the extension entry removes its data too', () => {
    const browserStorage = storageWith('demo');
    createExtensionStorage('demo', browserStorage).set('key', 1);
    saveInstalledExtensions({}, browserStorage);
    expect(createExtensionStorage('demo', browserStorage).keys()).toEqual([]);
  });
});

describe('getExtensionStorageUsage', () => {
  it('reports the size of the data and of the whole entry', () => {
    const browserStorage = storageWith('demo');
    const empty = getExtensionStorageUsage('demo', browserStorage)!;
    expect(empty.dataSize).toBe(2); // '{}'

    createExtensionStorage('demo', browserStorage).set('text', 'x'.repeat(1000));
    const used = getExtensionStorageUsage('demo', browserStorage)!;
    expect(used.dataSize).toBe(JSON.stringify({text: 'x'.repeat(1000)}).length);
    expect(used.totalSize).toBe(empty.totalSize + used.dataSize - empty.dataSize);
  });

  it('returns undefined for an extension that is not installed', () => {
    expect(getExtensionStorageUsage('unknown', storageWith('demo'))).toBeUndefined();
    expect(getExtensionStorageUsage('demo', null)).toBeUndefined();
  });
});
