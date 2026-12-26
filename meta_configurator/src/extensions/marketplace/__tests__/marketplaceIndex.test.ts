import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  fetchMarketplaceIndex,
  findNewestVersion,
  findUpdate,
  findWithdrawnReason,
  getMarketplaceFileUrl,
  parseMarketplaceIndex,
  type MarketplaceExtension,
  type MarketplaceVersion,
} from '@/extensions/marketplace/marketplaceIndex';
import type {InstalledExtension} from '@/extensions/storage/installedExtensions';

const HASH = 'a'.repeat(64);

function version(number: string, overrides: Partial<MarketplaceVersion> = {}): MarketplaceVersion {
  return {
    version: number,
    manifestPath: `extensions/demo/${number}/manifest.json`,
    manifestSha256: HASH,
    codeSha256: HASH,
    publishedAt: '2026-12-21T10:00:00Z',
    engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
    ...overrides,
  };
}

const incompatible = {engines: {metaConfiguratorApi: '^9.0.0', vue: '^3.5.0'}};

function demo(...versions: MarketplaceVersion[]): MarketplaceExtension {
  return {id: 'demo', name: 'Demo', versions};
}

function installed(number: string, codeSha256: string | undefined = HASH): InstalledExtension {
  return {
    manifestUrl: 'https://example.org/manifest.json',
    manifest: {id: 'demo', version: number} as any,
    codeSha256,
    enabled: true,
    installedAt: '',
    storage: {},
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('marketplace index', () => {
  it('is downloaded without using an outdated cached copy', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({schemaVersion: 1, extensions: [demo(version('1.0.0'))]}),
    }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchMarketplaceIndex()).toEqual([demo(version('1.0.0'))]);
    expect(fetchMock).toHaveBeenCalledWith(getMarketplaceFileUrl('index.json'), {
      cache: 'no-cache',
    });
  });

  it('sorts versions semantically, newest first', () => {
    const [extension] = parseMarketplaceIndex({
      schemaVersion: 1,
      extensions: [demo(version('1.9.0'), version('1.10.0'), version('1.0.0'))],
    });
    expect(extension!.versions.map(entry => entry.version)).toEqual(['1.10.0', '1.9.0', '1.0.0']);
  });

  it('leaves out malformed entries and rejects unknown formats', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      parseMarketplaceIndex({
        schemaVersion: 1,
        extensions: [
          {id: 'no_versions', name: 'x'},
          demo(version('1.0.0'), version('1.0.1', {codeSha256: 'short'})),
        ],
      })
    ).toEqual([demo(version('1.0.0'))]);
    expect(() => parseMarketplaceIndex({schemaVersion: 2, extensions: []})).toThrow(
      'unknown format'
    );
    expect(() => parseMarketplaceIndex(null)).toThrow('unknown format');
  });
});

describe('newest version and updates', () => {
  it('skips withdrawn, incompatible and pre-release versions', () => {
    const extension = demo(
      version('2.0.0', incompatible),
      version('1.3.0-beta.1'),
      version('1.2.0', {withdrawn: 'broken'}),
      version('1.1.0'),
      version('1.0.0')
    );
    expect(findNewestVersion(extension)!.version).toBe('1.1.0');
    expect(findNewestVersion(demo(version('1.0.0-beta.1')))!.version).toBe('1.0.0-beta.1');
    expect(findNewestVersion(demo(version('2.0.0', incompatible)))).toBeUndefined();
  });

  it('finds an update only if there is a newer version', () => {
    const extensions = [demo(version('1.10.0'), version('1.9.0'))];
    expect(findUpdate(installed('1.9.0'), extensions)!.version).toBe('1.10.0');
    expect(findUpdate(installed('1.10.0'), extensions)).toBeUndefined();
    expect(findUpdate(installed('2.0.0'), extensions)).toBeUndefined();
    expect(findUpdate(installed('1.0.0'), [])).toBeUndefined();
  });

  it('does not offer marketplace updates for an extension installed from a URL', () => {
    const fromUrl = {...installed('1.0.0'), codeSha256: undefined};
    expect(findUpdate(fromUrl, [demo(version('2.0.0'))])).toBeUndefined();
  });

  it('reports that the installed version was withdrawn', () => {
    const extensions = [demo(version('1.1.0'), version('1.0.0', {withdrawn: 'broken'}))];
    expect(findWithdrawnReason(installed('1.0.0'), extensions)).toBe('broken');
    expect(findWithdrawnReason(installed('1.1.0'), extensions)).toBeUndefined();
  });
});
