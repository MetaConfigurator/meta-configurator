import {describe, expect, it} from 'vitest';
import {
  createExtensionStorage,
  deleteExtensionStorage,
  EXTENSION_STORAGE_LIMIT,
  ExtensionStorageError,
  extensionStorageKey,
} from '@/extensions/storage/extensionStorage';
import {FakeStorage} from './fakeStorage';

describe('extension storage', () => {
  it('stores, reads, lists and removes values', () => {
    const storage = createExtensionStorage('demo', new FakeStorage());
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

  it('keeps values after a reload (a new storage object for the same extension)', () => {
    const browserStorage = new FakeStorage();
    createExtensionStorage('demo', browserStorage).set('lastSmiles', 'CCO');
    expect(createExtensionStorage('demo', browserStorage).get('lastSmiles')).toBe('CCO');
  });

  it('copies values in and out', () => {
    const storage = createExtensionStorage('demo', new FakeStorage());
    const original = {list: [1]};
    storage.set('value', original);

    original.list.push(2); // changing the object after set() does not change the stored value
    const read = storage.get('value') as {list: number[]};
    read.list.push(3); // changing the returned object does not change the stored value either

    expect(storage.get('value')).toEqual({list: [1]});
  });

  it('keeps the storage of different extensions apart', () => {
    const browserStorage = new FakeStorage();
    createExtensionStorage('first', browserStorage).set('key', 'one');
    createExtensionStorage('second', browserStorage).set('key', 'two');
    expect(createExtensionStorage('first', browserStorage).get('key')).toBe('one');
    expect(createExtensionStorage('second', browserStorage).get('key')).toBe('two');
  });

  it('refuses values that are not JSON-compatible', () => {
    const storage = createExtensionStorage('demo', new FakeStorage());
    const circular: any = {};
    circular.self = circular;
    for (const value of [undefined, () => 1, circular, BigInt(1)]) {
      expect(() => storage.set('key', value)).toThrow(ExtensionStorageError);
    }
    expect(storage.keys()).toEqual([]);
  });

  it('refuses empty or non-string keys', () => {
    const storage = createExtensionStorage('demo', new FakeStorage());
    expect(() => storage.set('', 1)).toThrow(ExtensionStorageError);
    expect(() => storage.get(1 as any)).toThrow(ExtensionStorageError);
  });

  it('refuses a write over the 100 KB limit and keeps the previous values', () => {
    const storage = createExtensionStorage('demo', new FakeStorage());
    storage.set('small', 'ok');
    expect(() => storage.set('big', 'x'.repeat(EXTENSION_STORAGE_LIMIT))).toThrow(
      /would exceed its limit of 100 KB/
    );
    expect(storage.keys()).toEqual(['small']);
    // a value that fits is still accepted
    storage.set('medium', 'x'.repeat(EXTENSION_STORAGE_LIMIT / 2));
    expect(storage.keys()).toEqual(['small', 'medium']);
  });

  it('reports a full browser storage as an extension storage error', () => {
    const storage = createExtensionStorage('demo', new FakeStorage(true));
    expect(() => storage.set('key', 1)).toThrow('The browser storage is full.');
  });

  it('reports a missing browser storage as an extension storage error', () => {
    const storage = createExtensionStorage('demo', null);
    expect(storage.get('key')).toBeUndefined();
    expect(() => storage.set('key', 1)).toThrow('Browser storage is not available.');
  });

  it('treats broken stored content as empty', () => {
    const browserStorage = new FakeStorage();
    browserStorage.setItem(extensionStorageKey('demo'), '{broken');
    const storage = createExtensionStorage('demo', browserStorage);
    expect(storage.keys()).toEqual([]);
    storage.set('key', 1);
    expect(storage.get('key')).toBe(1);
  });

  it('clear() and deleteExtensionStorage() remove everything of one extension only', () => {
    const browserStorage = new FakeStorage();
    const first = createExtensionStorage('first', browserStorage);
    const second = createExtensionStorage('second', browserStorage);
    first.set('a', 1);
    second.set('b', 2);

    first.clear();
    expect(browserStorage.getItem(extensionStorageKey('first'))).toBeNull();

    deleteExtensionStorage('second', browserStorage);
    expect(second.keys()).toEqual([]);
    expect(browserStorage.length).toBe(0);
  });
});
