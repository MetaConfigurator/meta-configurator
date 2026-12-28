import {defineComponent, h, reactive, shallowRef} from 'vue';
import {panelTypeRegistry} from '@/components/panels/panelTypeRegistry';
import {SessionMode} from '@/store/sessionMode';
import {fetchExternalContent} from '@/utility/fetchExternalContent';
import {getDataForMode} from '@/data/useDataLink';
import {useSchemaSource} from '@/data/dataSource';
import {SETTINGS_SCHEMA} from '@/settings/settingsSchema';
import type {SettingsInterfacePanel} from '@/settings/settingsTypes';
import {checkManifest} from '@/extensions/manifest/checkCompatibility';
import {validateManifest} from '@/extensions/manifest/validateManifest';
import type {ExtensionManifest, ExtensionPermission} from '@/extensions/manifest/extensionManifest';
import {
  loadInstalledExtensions,
  updateInstalledExtensions,
  type InstalledExtension,
  type InstalledExtensions,
} from '@/extensions/storage/installedExtensions';
import {
  normalizeExtensionSettings,
  withExtensionSettingsSchema,
} from '@/extensions/settings/extensionSettings';
import {
  downloadFile,
  getCodeUrl,
  loadExtensionModule,
  type ExtensionModule,
} from '@/extensions/manager/loadExtensionModule';
import {
  getMarketplaceFileUrl,
  type MarketplaceVersion,
} from '@/extensions/marketplace/marketplaceIndex';
import {createPanelApi} from '@/extensions/api/panelApi';
import {createPanelHost} from '@/extensions/api/panelHost';
import {findNewPermissions} from '@/extensions/api/permissionDescriptions';
import ExtensionPanelHost from '@/components/panels/extension-panel/ExtensionPanelHost.vue';

// The extension manager is the only place that installs, enables, disables and removes extensions

// Installed extensions as stored in localStorage['extensions']
export const installedExtensions = shallowRef<InstalledExtensions>({});

// Current problems of extensions by id, like an incompatible manifest or code that failed to load
//it is not stored they are found again on every page load
export const extensionProblems = reactive<Record<string, string[]>>({});

// Loaded code of the extensions, so the code is downloaded only once per page load
const loadedModules = new Map<string, Promise<ExtensionModule>>();

export type InstallResult =
  | {status: 'installed'; manifest: ExtensionManifest}
  | {status: 'cancelled'}
  | {status: 'failed'; errors: string[]};

// Startup: registers the panels of all enabled extensions whose manifest passes the checks
// Synchronous, so the panels are known before the saved layout is cleaned up
export function initExtensions(): void {
  refreshInstalledExtensions();
  for (const extension of Object.values(installedExtensions.value)) {
    if (extension.enabled) {
      checkAndRegister(extension.manifest);
    }
  }
  updateSettingsSchema();
}

// What the user is asked to confirm before an extension is saved
export interface InstallRequest {
  manifest: ExtensionManifest;
  // manifest of the version that is installed now, if the extension is installed
  installed?: ExtensionManifest;
  // permissions the installed version did not have (all permissions for a new install)
  newPermissions: ExtensionPermission[];
  // false for extensions installed from a URL: their code can change at any time
  verified: boolean;
}

// Asks the user to confirm an install or update; called before anything is saved.
// The dialog decides when to ask: always for new permissions or a replaced version.
export type ConfirmInstall = (request: InstallRequest) => Promise<boolean>;

// Installs one version of an extension from the marketplace
// The manifest and the code must have the hashes listed in the marketplace index
export async function installFromMarketplace(
  extensionId: string,
  version: MarketplaceVersion,
  confirmInstall: ConfirmInstall
): Promise<InstallResult> {
  if (version.withdrawn !== undefined) {
    return failed(`Version ${version.version} was withdrawn: ${version.withdrawn}`);
  }
  const manifestUrl = getMarketplaceFileUrl(version.manifestPath);
  let downloaded: unknown;
  try {
    const bytes = await downloadFile(manifestUrl, version.manifestSha256);
    downloaded = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    return failed(`Could not download the manifest: ${errorMessage(error)}`);
  }

  const result = checkManifest(downloaded);
  if (!result.valid) {
    return {status: 'failed', errors: result.errors};
  }
  const manifest = result.manifest;
  if (manifest.id !== extensionId || manifest.version !== version.version) {
    return failed(
      `The manifest belongs to ${manifest.id} ${manifest.version}, ` +
        `not to ${extensionId} ${version.version}.`
    );
  }
  try {
    // only checked here: the code is loaded again when a panel is shown
    await downloadFile(getCodeUrl(manifestUrl, manifest.main), version.codeSha256);
  } catch (error) {
    return failed(`Could not download the code: ${errorMessage(error)}`);
  }
  return saveAndRegister(manifestUrl, manifest, version.codeSha256, confirmInstall);
}

// Installs an extension from the URL of its manifest.json, for developing extensions
// It is not verified: the code behind the URL can change at any time, also without a new version
export async function installExtension(
  manifestUrl: string,
  confirmInstall: ConfirmInstall
): Promise<InstallResult> {
  let downloaded: unknown;
  try {
    const response = await fetchExternalContent(manifestUrl);
    if (!response.ok) {
      return failed(`Could not download the manifest (HTTP ${response.status}).`);
    }
    downloaded = await response.json();
  } catch (error) {
    return failed(`Could not download the manifest: ${errorMessage(error)}`);
  }

  const result = checkManifest(downloaded);
  if (!result.valid) {
    return {status: 'failed', errors: result.errors};
  }
  return saveAndRegister(manifestUrl, result.manifest, undefined, confirmInstall);
}

// Saves an extension and registers its panels, after the user confirmed it
async function saveAndRegister(
  manifestUrl: string,
  manifest: ExtensionManifest,
  codeSha256: string | undefined,
  confirmInstall: ConfirmInstall
): Promise<InstallResult> {
  const existing = getInstalledExtension(manifest.id);
  const confirmed = await confirmInstall({
    manifest,
    ...(existing && {installed: existing.manifest}),
    newPermissions: findNewPermissions(manifest.permissions, existing?.manifest.permissions),
    verified: codeSha256 !== undefined,
  });
  if (!confirmed) {
    return {status: 'cancelled'};
  }

  const saved = updateInstalledExtensions(extensions => {
    const previous = extensions[manifest.id];
    extensions[manifest.id] = {
      manifestUrl,
      manifest,
      ...(codeSha256 !== undefined && {codeSha256}),
      // an update keeps the enabled flag and the extension's data
      enabled: previous?.enabled ?? true,
      installedAt: new Date().toISOString(),
      storage: previous?.storage ?? {},
    };
  });
  if (!saved) {
    return failed(
      'The extension could not be saved: the browser storage is full or not available.'
    );
  }

  if (existing) {
    unregisterPanels(existing.manifest);
  }
  refreshInstalledExtensions();
  if (getInstalledExtension(manifest.id)?.enabled) {
    checkAndRegister(manifest);
  }
  updateExtensionSettings();
  return {status: 'installed', manifest};
}

// Enables an extension after checking its stored manifest again; returns the problems
export function enableExtension(extensionId: string): string[] {
  const extension = getInstalledExtension(extensionId);
  if (!extension) {
    return [`The extension "${extensionId}" is not installed.`];
  }
  const result = checkManifest(extension.manifest);
  if (!result.valid) {
    extensionProblems[extensionId] = result.errors;
    return result.errors;
  }
  setEnabled(extensionId, true);
  checkAndRegister(extension.manifest);
  return [];
}

// Disables an extension: its panels are unregistered open panels show the "missing" placeholder
// its settings and data stay
export function disableExtension(extensionId: string): void {
  const extension = getInstalledExtension(extensionId);
  if (!extension) {
    return;
  }
  setEnabled(extensionId, false);
  unregisterPanels(extension.manifest);
  delete extensionProblems[extensionId];
}

// Removes an extension with its data and settings, and takes its panels out of the layout
export function removeExtension(extensionId: string): void {
  const extension = getInstalledExtension(extensionId);
  if (!extension) {
    return;
  }
  unregisterPanels(extension.manifest);
  updateInstalledExtensions(extensions => {
    delete extensions[extensionId];
  });
  delete extensionProblems[extensionId];
  refreshInstalledExtensions();
  removePanelsFromLayout(extensionId);
  updateExtensionSettings();
}

// Cleans settings.extensions of a settings object for the installed extensions
// used at startup, on reset and after uploading a settings file
export function applyExtensionSettings(settings: any): any {
  settings.extensions = normalizeExtensionSettings(settings.extensions, settingsManifests());
  return settings;
}

// Records a problem of a running extension, e.g. an error in its panel
export function reportExtensionProblem(extensionId: string, problem: string): void {
  const problems = extensionProblems[extensionId] ?? [];
  if (!problems.includes(problem)) {
    extensionProblems[extensionId] = [...problems, problem];
  }
}

export function getInstalledExtension(extensionId: string): InstalledExtension | undefined {
  return Object.prototype.hasOwnProperty.call(installedExtensions.value, extensionId)
    ? installedExtensions.value[extensionId]
    : undefined;
}

function refreshInstalledExtensions(): void {
  installedExtensions.value = loadInstalledExtensions();
}

function setEnabled(extensionId: string, enabled: boolean): void {
  updateInstalledExtensions(extensions => {
    if (extensions[extensionId]) {
      extensions[extensionId]!.enabled = enabled;
    }
  });
  refreshInstalledExtensions();
}

// Checks the manifest structure and compatibility and registers the panels if it passes
function checkAndRegister(manifest: ExtensionManifest): void {
  const result = checkManifest(manifest);
  if (!result.valid) {
    extensionProblems[manifest.id] = result.errors;
    return;
  }
  delete extensionProblems[manifest.id];
  for (const panel of manifest.panels) {
    const name = panelTypeName(manifest.id, panel.id);
    // a new component for every registration, so open panels restart after an update
    const component = defineComponent({
      name: 'ExtensionPanel',
      props: {sessionMode: {type: String, required: false}},
      setup: props => () =>
        h(ExtensionPanelHost, {
          sessionMode: props.sessionMode as SessionMode | undefined,
          extensionName: manifest.name,
          // the code is loaded only when the panel is shown for the first time
          loadComponent: () => getModule(manifest.id).then(module => module.panels[panel.id]!),
          createApi: (mode, scope) =>
            createPanelApi({manifest, mode, host: createPanelHost(manifest, mode), scope}),
          reportProblem: problem => reportExtensionProblem(manifest.id, problem),
        }),
    });
    panelTypeRegistry.registerPanelType(name, {
      getComponent: () => component,
      supportedModes: panel.modes as unknown as SessionMode[],
      label: panel.label,
      icon: panel.icon,
      name,
    });
  }
}

function unregisterPanels(manifest: ExtensionManifest): void {
  for (const panel of manifest.panels) {
    panelTypeRegistry.unregisterPanelType(panelTypeName(manifest.id, panel.id));
  }
  // an updated or re-enabled extension loads its code again
  loadedModules.delete(manifest.id);
}

function getModule(extensionId: string): Promise<ExtensionModule> {
  let module = loadedModules.get(extensionId);
  if (!module) {
    const extension = getInstalledExtension(extensionId);
    if (!extension) {
      return Promise.reject(new Error(`The extension "${extensionId}" is not installed.`));
    }
    module = loadExtensionModule(
      extension.manifestUrl,
      extension.manifest,
      extension.codeSha256
    ).then(
      loaded => {
        delete extensionProblems[extensionId];
        return loaded;
      },
      error => {
        // allow a new try the next time the panel is shown
        loadedModules.delete(extensionId);
        extensionProblems[extensionId] = [`Could not load the extension: ${errorMessage(error)}`];
        throw error;
      }
    );
    loadedModules.set(extensionId, module);
  }
  return module;
}

function removePanelsFromLayout(extensionId: string): void {
  const settingsData = getDataForMode(SessionMode.Settings);
  const panels = settingsData.data.value.panels;
  const isOwnPanel = (panelType: string) => panelType.startsWith(`ext:${extensionId}/`);
  for (const mode of Object.values(SessionMode)) {
    const modePanels: SettingsInterfacePanel[] = panels[mode] ?? [];
    if (modePanels.some(panel => isOwnPanel(panel.panelType))) {
      settingsData.setDataAt(
        ['panels', mode],
        modePanels.filter(panel => !isOwnPanel(panel.panelType))
      );
    }
  }
  const hidden: string[] = panels.hidden ?? [];
  if (hidden.some(isOwnPanel)) {
    settingsData.setDataAt(
      ['panels', 'hidden'],
      hidden.filter(panelType => !isOwnPanel(panelType))
    );
  }
}

// Updates the settings schema and settings.extensions after the installed extensions changed
function updateExtensionSettings(): void {
  updateSettingsSchema();
  const settingsData = getDataForMode(SessionMode.Settings);
  settingsData.setDataAt(
    ['extensions'],
    normalizeExtensionSettings(settingsData.data.value.extensions, settingsManifests())
  );
}

function updateSettingsSchema(): void {
  useSchemaSource().settingsSchemaData.value = withExtensionSettingsSchema(
    SETTINGS_SCHEMA,
    settingsManifests()
  );
}

// Manifests whose settings are used: all installed extensions (also disabled or incompatible ones)
// whose manifest is well-formed
function settingsManifests(): ExtensionManifest[] {
  return Object.values(installedExtensions.value)
    .map(extension => extension.manifest)
    .filter(manifest => validateManifest(manifest).valid);
}

function panelTypeName(extensionId: string, panelId: string): string {
  return `ext:${extensionId}/${panelId}`;
}

function failed(error: string): InstallResult {
  return {status: 'failed', errors: [error]};
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
