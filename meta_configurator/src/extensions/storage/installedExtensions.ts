import {EXTENSION_ID_PATTERN} from '@/extensions/extensionPanelType';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';

// One installed extension, stored under its id in localStorage['extensions']
export interface InstalledExtension {
  manifestUrl: string;
  manifest: ExtensionManifest;
  // hash of the code, set if the extension was installed from the marketplace. Only code with this
  // hash is run. Extensions installed from another URL have no hash ("unverified").
  codeSha256?: string;
  enabled: boolean;
  installedAt: string;
  storage: Record<string, unknown>;
}

// All installed extensions, by extension id
export type InstalledExtensions = Record<string, InstalledExtension>;

// localStorage key of the installed extensions
export const INSTALLED_EXTENSIONS_STORAGE_KEY = 'extensions';

const EXTENSION_ID_REGEX = new RegExp(`^${EXTENSION_ID_PATTERN}$`);

// Reads the installed extensions from browser storage.
export function loadInstalledExtensions(
  storage: Storage | null = getLocalStorage()
): InstalledExtensions {
  const result: InstalledExtensions = {};
  for (const [id, entry] of Object.entries(readStoredExtensions(storage))) {
    const extension = toInstalledExtension(id, entry);
    if (extension) {
      result[id] = extension;
    } else {
      console.warn(`Ignoring the malformed installed extension entry "${id}".`, entry);
    }
  }
  return result;
}

// Saves all installed extensions to browser storage; false if the storage is missing or full
export function saveInstalledExtensions(
  extensions: InstalledExtensions,
  storage: Storage | null = getLocalStorage()
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(INSTALLED_EXTENSIONS_STORAGE_KEY, JSON.stringify(extensions));
    return true;
  } catch (error) {
    console.warn('Could not save the installed extensions.', error);
    return false;
  }
}

// Reads the current extensions from storage, applies the change and saves them.
// Always reading first means that changes made in the meantime (e.g. by api.storage) are not lost.
export function updateInstalledExtensions(
  change: (extensions: InstalledExtensions) => void,
  storage: Storage | null = getLocalStorage()
): boolean {
  const extensions = loadInstalledExtensions(storage);
  change(extensions);
  return saveInstalledExtensions(extensions, storage);
}

// Reads the stored object without checking its entries; {} if missing or broken
export function readStoredExtensions(storage: Storage | null): Record<string, unknown> {
  try {
    const raw = storage?.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (isObject(parsed)) {
      return parsed;
    }
    console.warn('The stored installed extensions have an unknown format and are ignored.');
  } catch (error) {
    console.warn('Could not read the installed extensions, starting without them.', error);
  }
  return {};
}

// Returns localStorage, or null if the browser blocks it
export function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isSha256(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

// Checks the basic shape of an entry; the full manifest check runs in the extension manager
function toInstalledExtension(id: string, entry: unknown): InstalledExtension | undefined {
  if (!EXTENSION_ID_REGEX.test(id) || !isObject(entry)) {
    return undefined;
  }
  const {manifestUrl, manifest, codeSha256, enabled, installedAt, storage} = entry;
  if (
    typeof manifestUrl !== 'string' ||
    !isObject(manifest) ||
    manifest.id !== id ||
    (codeSha256 !== undefined && !isSha256(codeSha256)) ||
    typeof enabled !== 'boolean' ||
    typeof installedAt !== 'string'
  ) {
    return undefined;
  }
  return {
    manifestUrl,
    manifest: manifest as ExtensionManifest,
    ...(codeSha256 !== undefined && {codeSha256}),
    enabled,
    installedAt,
    // broken data of the extension does not stop the extension itself
    storage: isObject(storage) ? storage : {},
  };
}
