import {describe, expect, it} from 'vitest';
import {
  deleteExtensionCode,
  getExtensionCode,
  putExtensionCode,
} from '@/extensions/storage/extensionCodeStore';

describe('extension code store without IndexedDB', () => {
  it('rejects every call with a clear error', async () => {
    expect(typeof indexedDB).toBe('undefined');
    await expect(putExtensionCode('demo', 'export {}')).rejects.toThrow(
      'IndexedDB is not available.'
    );
    await expect(getExtensionCode('demo')).rejects.toThrow('IndexedDB is not available.');
    await expect(deleteExtensionCode('demo')).rejects.toThrow('IndexedDB is not available.');
  });
});
