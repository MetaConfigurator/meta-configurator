import compare from 'semver/functions/compare';
import gt from 'semver/functions/gt';
import prerelease from 'semver/functions/prerelease';
import valid from 'semver/functions/valid';
import {checkCompatibility} from '@/extensions/manifest/checkCompatibility';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {
  isObject,
  isSha256,
  type InstalledExtension,
} from '@/extensions/storage/installedExtensions';

// The marketplace is a static website. Its index.json lists all extensions and their versions.
// A published version never changes, so each version has its own URL and the hashes of its files.

// Can be replaced at build time, e.g. to test with a local marketplace
export const MARKETPLACE_URL: string =
  import.meta.env.VITE_EXTENSION_MARKETPLACE_URL ||
  'https://tanya1019.github.io/extension-marketplace/';

export interface MarketplaceVersion {
  version: string;
  //  path of the manifest, relative to the marketplace URL
  manifestPath: string;
  manifestSha256: string;
  codeSha256: string;
  publishedAt: string;
  engines: ExtensionManifest['engines'];
  //  reason why this version must not be installed any more
  withdrawn?: string;
}

export interface MarketplaceExtension {
  id: string;
  name: string;
  description?: string;
  //  newest version first
  versions: MarketplaceVersion[];
}

export async function fetchMarketplaceIndex(): Promise<MarketplaceExtension[]> {
  // no-cache: ask the server whether there is a newer index, so updates are seen immediately
  const response = await fetch(getMarketplaceFileUrl('index.json'), {cache: 'no-cache'});
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return parseMarketplaceIndex(await response.json());
}

export function getMarketplaceFileUrl(path: string): string {
  const baseUrl = MARKETPLACE_URL.endsWith('/') ? MARKETPLACE_URL : `${MARKETPLACE_URL}/`;
  return new URL(path, baseUrl).href;
}

// Reads the index. Malformed entries are left out, so one of them does not break the marketplace.
export function parseMarketplaceIndex(index: unknown): MarketplaceExtension[] {
  if (!isObject(index) || index.schemaVersion !== 1 || !Array.isArray(index.extensions)) {
    throw new Error('The marketplace index has an unknown format.');
  }
  const result: MarketplaceExtension[] = [];
  for (const entry of index.extensions) {
    if (
      !isObject(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.name !== 'string' ||
      !Array.isArray(entry.versions)
    ) {
      console.warn('Ignoring a malformed marketplace entry.', entry);
      continue;
    }
    const versions = entry.versions
      .filter(isMarketplaceVersion)
      .sort((a, b) => compare(b.version, a.version));
    if (versions.length > 0) {
      result.push({
        id: entry.id,
        name: entry.name,
        description: typeof entry.description === 'string' ? entry.description : undefined,
        versions,
      });
    }
  }
  return result;
}

// Whether a version can be installed: not withdrawn and compatible with this MetaConfigurator
export function isInstallable(version: MarketplaceVersion): boolean {
  return version.withdrawn === undefined && checkCompatibility(version).length === 0;
}

// Newest version that can be installed. Pre-releases only count if there is no stable version.
export function findNewestVersion(extension: MarketplaceExtension): MarketplaceVersion | undefined {
  const installable = extension.versions.filter(isInstallable);
  return installable.find(({version}) => prerelease(version) === null) ?? installable[0];
}

// The version an installed extension can be updated to.
// Only for extensions from the marketplace: others may have the same id, but different code.
export function findUpdate(
  installed: InstalledExtension,
  extensions: MarketplaceExtension[]
): MarketplaceVersion | undefined {
  if (installed.codeSha256 === undefined || valid(installed.manifest.version) === null) {
    return undefined;
  }
  const extension = extensions.find(({id}) => id === installed.manifest.id);
  const newest = extension && findNewestVersion(extension);
  return newest && gt(newest.version, installed.manifest.version) ? newest : undefined;
}

// Why the installed version was withdrawn from the marketplace, or undefined if it was not
export function findWithdrawnReason(
  installed: InstalledExtension,
  extensions: MarketplaceExtension[]
): string | undefined {
  if (installed.codeSha256 === undefined) {
    return undefined;
  }
  return extensions
    .find(({id}) => id === installed.manifest.id)
    ?.versions.find(({version}) => version === installed.manifest.version)?.withdrawn;
}

function isMarketplaceVersion(entry: unknown): entry is MarketplaceVersion {
  return (
    isObject(entry) &&
    typeof entry.version === 'string' &&
    valid(entry.version) !== null &&
    typeof entry.manifestPath === 'string' &&
    isSha256(entry.manifestSha256) &&
    isSha256(entry.codeSha256) &&
    typeof entry.publishedAt === 'string' &&
    isObject(entry.engines) &&
    typeof entry.engines.metaConfiguratorApi === 'string' &&
    typeof entry.engines.vue === 'string' &&
    (entry.withdrawn === undefined || typeof entry.withdrawn === 'string')
  );
}
