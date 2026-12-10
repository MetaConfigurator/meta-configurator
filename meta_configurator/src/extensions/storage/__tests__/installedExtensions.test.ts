import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  INSTALLED_EXTENSIONS_STORAGE_KEY,
  loadInstalledExtensions,
  saveInstalledExtensions,
  type InstalledExtension,
} from '@/extensions/storage/installedExtensions';
import {FakeStorage} from './fakeStorage';

function installed(id: string, source: InstalledExtension['source']): InstalledExtension {
  return {
    manifest: {
      id,
      name: id,
      version: '1.0.0',
      engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
      main: 'index.js',
      permissions: ['data:read'],
      panels: [{id: 'main', label: id, icon: 'pi pi-box', modes: ['dataEditor']}],
    },
    source,
    enabled: true,
    installedAt: '2026-12-02T10:00:00.000Z',
  };
}

const urlExtension = installed('molecule-viewer', {
  kind: 'url',
  manifestUrl: 'https://example.org/molecule-viewer/manifest.json',
});
const fileExtension = installed('precice-topology', {
  kind: 'file',
  fileName: 'precice-topology.mcext.json',
});

describe('installed extension list', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns an empty list when nothing is stored', () => {
    expect(loadInstalledExtensions(new FakeStorage())).toEqual([]);
  });

  it('saves and loads the list unchanged', () => {
    const storage = new FakeStorage();
    expect(saveInstalledExtensions([urlExtension, fileExtension], storage)).toBe(true);
    expect(loadInstalledExtensions(storage)).toEqual([urlExtension, fileExtension]);
  });

  it('stores the list with a format version, so the format can be migrated later', () => {
    const storage = new FakeStorage();
    saveInstalledExtensions([urlExtension], storage);
    const stored = JSON.parse(storage.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY)!);
    expect(stored.formatVersion).toBe(1);
    expect(stored.extensions).toHaveLength(1);
  });

  it('does not store any extension code in localStorage', () => {
    const storage = new FakeStorage();
    saveInstalledExtensions([fileExtension], storage);
    expect(storage.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY)).not.toContain('"code"');
  });

  it('returns an empty list for broken JSON or an unknown format', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const raw of ['{broken', '[]', '{"formatVersion": 99, "extensions": []}', 'null']) {
      const storage = new FakeStorage();
      storage.setItem(INSTALLED_EXTENSIONS_STORAGE_KEY, raw);
      expect(loadInstalledExtensions(storage), raw).toEqual([]);
    }
  });

  it('leaves out malformed entries and keeps the valid ones', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storage = new FakeStorage();
    storage.setItem(
      INSTALLED_EXTENSIONS_STORAGE_KEY,
      JSON.stringify({
        formatVersion: 1,
        extensions: [
          urlExtension,
          {...fileExtension, enabled: 'yes'},
          {...fileExtension, source: {kind: 'ftp', url: 'ftp://x'}},
          {...fileExtension, manifest: null},
          'not an object',
        ],
      })
    );
    expect(loadInstalledExtensions(storage)).toEqual([urlExtension]);
  });

  it('keeps only the first entry if an extension id appears twice', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storage = new FakeStorage();
    const duplicate = {...urlExtension, enabled: false};
    storage.setItem(
      INSTALLED_EXTENSIONS_STORAGE_KEY,
      JSON.stringify({formatVersion: 1, extensions: [urlExtension, duplicate]})
    );
    expect(loadInstalledExtensions(storage)).toEqual([urlExtension]);
  });

  it('reports a failed save instead of throwing', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(saveInstalledExtensions([urlExtension], new FakeStorage(true))).toBe(false);
    expect(saveInstalledExtensions([urlExtension], null)).toBe(false);
    expect(loadInstalledExtensions(null)).toEqual([]);
  });

  it('uses localStorage by default', () => {
    window.localStorage.clear();
    saveInstalledExtensions([urlExtension]);
    expect(loadInstalledExtensions()).toEqual([urlExtension]);
    window.localStorage.clear();
  });
});
