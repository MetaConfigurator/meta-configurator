import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';

// Where an extension was installed from.
//  url: the manifest URL the code URL is 'main' resolved relative to it
//  file: a .mcext.json file its code is kept in IndexedDB
export type ExtensionSource = {kind: 'url'; manifestUrl: string} | {kind: 'file'; fileName: string};

// One entry of the installed extension list
export interface InstalledExtension {
  manifest: ExtensionManifest;
  source: ExtensionSource;
  enabled: boolean;
  installedAt: string;
}

// localStorage key of the installed extension list.
export const INSTALLED_EXTENSIONS_STORAGE_KEY = 'extensionsInstalled';

// Format version of the stored list, so that a later change of the format can be migrated.
const STORAGE_FORMAT_VERSION = 1;

interface StoredInstalledExtensions {
  formatVersion: number;
  extensions: InstalledExtension[];
}

// Reads the installed extension list from browser storage
export function loadInstalledExtensions(
  storage: Storage | null = getLocalStorage()
): InstalledExtension[] {
  let stored: unknown;
  try {
    const raw = storage?.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    stored = JSON.parse(raw);
  } catch (error) {
    console.warn('Could not read the installed extensions, starting without them.', error);
    return [];
  }

  if (!isStoredList(stored)) {
    console.warn('The stored list of installed extensions has an unknown format and is ignored.');
    return [];
  }

  const result: InstalledExtension[] = [];
  const seenIds = new Set<string>();
  for (const entry of stored.extensions) {
    if (!isInstalledExtension(entry)) {
      console.warn('Ignoring a malformed installed extension entry.', entry);
      continue;
    }
    if (seenIds.has(entry.manifest.id)) {
      console.warn(`Ignoring a second entry for the extension "${entry.manifest.id}".`);
      continue;
    }
    seenIds.add(entry.manifest.id);
    result.push(entry);
  }
  return result;
}

// Saves the installed extension list to browser storage
export function saveInstalledExtensions(
  extensions: InstalledExtension[],
  storage: Storage | null = getLocalStorage()
): boolean {
  if (!storage) {
    return false;
  }
  const stored: StoredInstalledExtensions = {formatVersion: STORAGE_FORMAT_VERSION, extensions};
  try {
    storage.setItem(INSTALLED_EXTENSIONS_STORAGE_KEY, JSON.stringify(stored));
    return true;
  } catch (error) {
    console.warn('Could not save the installed extensions.', error);
    return false;
  }
}

// Returns localStorage, or null if the browser blocks 
export function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isStoredList(value: unknown): value is StoredInstalledExtensions {
  return (
    isObject(value) &&
    value.formatVersion === STORAGE_FORMAT_VERSION &&
    Array.isArray(value.extensions)
  );
}

function isInstalledExtension(value: unknown): value is InstalledExtension {
  if (!isObject(value)) {
    return false;
  }
  const {manifest, source, enabled, installedAt} = value;
  return (
    isObject(manifest) &&
    typeof manifest.id === 'string' &&
    isSource(source) &&
    typeof enabled === 'boolean' &&
    typeof installedAt === 'string'
  );
}

function isSource(value: unknown): value is ExtensionSource {
  if (!isObject(value)) {
    return false;
  }
  if (value.kind === 'url') {
    return typeof value.manifestUrl === 'string';
  }
  if (value.kind === 'file') {
    return typeof value.fileName === 'string';
  }
  return false;
}

function isObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
