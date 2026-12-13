import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  INSTALLED_EXTENSIONS_STORAGE_KEY,
  loadInstalledExtensions,
  saveInstalledExtensions,
  updateInstalledExtensions,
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
      permissions: ['data:read', 'storage'],
      panels: [{id: 'main', label: id, icon: 'pi pi-box', modes: ['dataEditor']}],
    },
    enabled: true,
    installedAt: '2026-12-10T10:00:00.000Z',
    storage: {},
  };
}

const molecule = installed('molecule_extension');
const topology = installed('precice-topology');

describe('installed extensions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns {} when nothing is stored', () => {
    expect(loadInstalledExtensions(new FakeStorage())).toEqual({});
  });

  it('saves and loads the extensions unchanged', () => {
    const storage = new FakeStorage();
    const extensions = {molecule_extension: molecule, 'precice-topology': topology};
    expect(saveInstalledExtensions(extensions, storage)).toBe(true);
    expect(loadInstalledExtensions(storage)).toEqual(extensions);
  });

  it('stores a plain map by extension id under the key "extensions"', () => {
    const storage = new FakeStorage();
    saveInstalledExtensions({molecule_extension: molecule}, storage);
    const stored = JSON.parse(storage.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY)!);
    expect(INSTALLED_EXTENSIONS_STORAGE_KEY).toBe('extensions');
    expect(Object.keys(stored)).toEqual(['molecule_extension']);
    expect(stored.molecule_extension).toEqual(molecule);
  });

  it('returns {} for broken JSON or a stored value that is not an object', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const raw of ['{broken', '[]', 'null', '"text"']) {
      const storage = new FakeStorage();
      storage.setItem(INSTALLED_EXTENSIONS_STORAGE_KEY, raw);
      expect(loadInstalledExtensions(storage), raw).toEqual({});
    }
  });

  it('leaves out malformed entries and keeps the valid ones', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storage = new FakeStorage();
    storage.setItem(
      INSTALLED_EXTENSIONS_STORAGE_KEY,
      JSON.stringify({
        molecule_extension: molecule,
        'wrong-key': topology, // key does not match manifest.id
        'not-enabled': {...installed('not-enabled'), enabled: 'yes'},
        'no-url': {...installed('no-url'), manifestUrl: undefined},
        'no-manifest': {...installed('no-manifest'), manifest: null},
        'Bad Id': installed('Bad Id'),
        text: 'not an object',
      })
    );
    expect(loadInstalledExtensions(storage)).toEqual({molecule_extension: molecule});
  });

  it('keeps an entry whose data is broken, with empty data', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storage = new FakeStorage();
    storage.setItem(
      INSTALLED_EXTENSIONS_STORAGE_KEY,
      JSON.stringify({molecule_extension: {...molecule, storage: 'broken'}})
    );
    expect(loadInstalledExtensions(storage).molecule_extension!.storage).toEqual({});
  });

  it('updateInstalledExtensions reads the current state before changing it', () => {
    const storage = new FakeStorage();
    saveInstalledExtensions({molecule_extension: molecule}, storage);
    // something else (e.g. api.storage) changes the stored data in the meantime
    const changed = {...molecule, storage: {lastSmiles: 'CCO'}};
    saveInstalledExtensions({molecule_extension: changed}, storage);

    updateInstalledExtensions(extensions => {
      extensions.molecule_extension!.enabled = false;
    }, storage);

    expect(loadInstalledExtensions(storage).molecule_extension).toEqual({
      ...changed,
      enabled: false,
    });
  });

  it('reports a failed save instead of throwing', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(saveInstalledExtensions({molecule_extension: molecule}, new FakeStorage(true))).toBe(
      false
    );
    expect(saveInstalledExtensions({molecule_extension: molecule}, null)).toBe(false);
    expect(loadInstalledExtensions(null)).toEqual({});
  });

  it('uses localStorage by default', () => {
    window.localStorage.clear();
    saveInstalledExtensions({molecule_extension: molecule});
    expect(loadInstalledExtensions()).toEqual({molecule_extension: molecule});
    window.localStorage.clear();
  });
});
