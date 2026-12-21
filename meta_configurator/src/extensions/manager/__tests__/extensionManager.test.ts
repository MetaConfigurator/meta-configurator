import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {flushPromises, mount} from '@vue/test-utils';
import _ from 'lodash';
import {h} from 'vue';

// settings data and settings schema are replaced by simple objects
vi.mock('@/data/useDataLink', () => {
  const settingsData = {
    data: {value: {} as any},
    setDataAt(path: string[], value: unknown) {
      const parent = path.slice(0, -1).reduce((object, key) => object[key], settingsData.data.value);
      parent[path[path.length - 1]!] = value;
    },
  };
  return {getDataForMode: () => settingsData};
});
vi.mock('@/data/dataSource', () => {
  const schemaSource = {settingsSchemaData: {value: undefined as any}};
  return {useSchemaSource: () => schemaSource};
});
// downloading and importing code needs a real browser; here the module is provided directly
vi.mock('@/extensions/manager/loadExtensionModule', () => ({loadExtensionModule: vi.fn()}));

import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {
  INSTALLED_EXTENSIONS_STORAGE_KEY,
  loadInstalledExtensions,
  saveInstalledExtensions,
} from '@/extensions/storage/installedExtensions';
import {loadExtensionModule} from '@/extensions/manager/loadExtensionModule';
import {getDataForMode} from '@/data/useDataLink';
import {useSchemaSource} from '@/data/dataSource';
import {SessionMode} from '@/store/sessionMode';
import * as manager from '@/extensions/manager/extensionManager';
import {panelTypeRegistry} from '@/components/panels/panelTypeRegistry';

const settingsData = getDataForMode(SessionMode.Settings) as any;
const schemaSource = useSchemaSource() as any;

const URL_A = 'https://example.org/molecule/manifest.json';

function manifest(overrides: Partial<ExtensionManifest> = {}): ExtensionManifest {
  return {
    id: 'molecule_extension',
    name: 'Molecule',
    version: '1.0.0',
    engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
    main: 'index.js',
    permissions: ['data:read'],
    panels: [{id: 'viewer', label: 'Molecule', icon: 'pi pi-box', modes: ['dataEditor']}],
    settings: {setting_a: {type: 'boolean', default: true}},
    ...overrides,
  };
}

// the manifest the fake server returns for each URL
let served: Record<string, unknown>;

async function load() {
  return {...manager, panelTypeRegistry};
}

function extensionPanels(registry: {getPanelTypeNames(): string[]}): string[] {
  return registry.getPanelTypeNames().filter(name => name.startsWith('ext:'));
}

const confirmYes = async () => true;
const confirmNo = async () => false;

beforeEach(() => {
  window.localStorage.clear();
  manager.initExtensions(); // starts with no installed extensions
  settingsData.data.value = {
    panels: {dataEditor: [], schemaEditor: [], settings: [], hidden: []},
    extensions: {},
  };
  schemaSource.settingsSchemaData.value = undefined;
  served = {[URL_A]: manifest()};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url in served
        ? {ok: true, status: 200, json: async () => structuredClone(served[url])}
        : {ok: false, status: 404, json: async () => ({})}
    )
  );
});

afterEach(() => {
  // remove everything a test installed (also unregisters its panels and forgets its loaded code)
  manager.initExtensions();
  for (const id of Object.keys(manager.installedExtensions.value)) {
    manager.removeExtension(id);
  }
  for (const id of Object.keys(manager.extensionProblems)) {
    delete manager.extensionProblems[id];
  }
  vi.unstubAllGlobals();
  vi.mocked(loadExtensionModule).mockReset();
  vi.restoreAllMocks();
});

describe('installExtension', () => {
  it('downloads, checks, stores and registers an extension', async () => {
    const {installExtension, panelTypeRegistry, installedExtensions} = await load();

    const result = await installExtension(URL_A, confirmYes);

    expect(result).toEqual({status: 'installed', manifest: manifest()});
    const stored = loadInstalledExtensions().molecule_extension!;
    expect(stored).toMatchObject({manifestUrl: URL_A, enabled: true, storage: {}});
    expect(installedExtensions.value.molecule_extension).toEqual(stored);

    const panel = panelTypeRegistry.getPanelTypeDefinition('ext:molecule_extension/viewer');
    expect(panel).toMatchObject({label: 'Molecule', icon: 'pi pi-box', supportedModes: ['dataEditor']});
    // no panel is opened automatically
    expect(settingsData.data.value.panels.dataEditor).toEqual([]);
  });

  it('writes the default settings and adds them to the settings schema', async () => {
    const {installExtension} = await load();
    await installExtension(URL_A, confirmYes);

    expect(settingsData.data.value.extensions).toEqual({molecule_extension: {setting_a: true}});
    expect(
      schemaSource.settingsSchemaData.value.properties.extensions.properties.molecule_extension
    ).toBeDefined();
  });

  it('reports an invalid or incompatible manifest and stores nothing', async () => {
    served[URL_A] = manifest({engines: {metaConfiguratorApi: '^9.0.0', vue: '^3.5.0'}});
    const {installExtension} = await load();

    const result = await installExtension(URL_A, confirmYes);

    expect(result.status).toBe('failed');
    expect((result as any).errors[0]).toContain('needs extension API ^9.0.0');
    expect(window.localStorage.getItem(INSTALLED_EXTENSIONS_STORAGE_KEY)).toBeNull();
  });

  it('reports a manifest that cannot be downloaded', async () => {
    const {installExtension} = await load();
    expect(await installExtension('https://example.org/missing.json', confirmYes)).toEqual({
      status: 'failed',
      errors: ['Could not download the manifest (HTTP 404).'],
    });
  });

  it('asks before replacing an installed extension; "no" keeps the old one', async () => {
    const {installExtension} = await load();
    await installExtension(URL_A, confirmYes);
    served[URL_A] = manifest({version: '2.0.0'});

    const confirm = vi.fn(confirmNo);
    expect(await installExtension(URL_A, confirm)).toEqual({status: 'cancelled'});
    expect(confirm).toHaveBeenCalledWith(manifest({version: '2.0.0'}));
    expect(loadInstalledExtensions().molecule_extension!.manifest.version).toBe('1.0.0');
  });

  it('"yes" replaces the manifest and keeps the enabled flag, data and settings', async () => {
    const {installExtension, disableExtension} = await load();
    await installExtension(URL_A, confirmYes);
    disableExtension('molecule_extension');
    const stored = loadInstalledExtensions();
    stored.molecule_extension!.storage = {lastSmiles: 'CCO'};
    saveInstalledExtensions(stored);
    settingsData.data.value.extensions.molecule_extension.setting_a = false;

    served[URL_A] = manifest({version: '2.0.0'});
    expect((await installExtension(URL_A, confirmYes)).status).toBe('installed');

    const updated = loadInstalledExtensions().molecule_extension!;
    expect(updated.manifest.version).toBe('2.0.0');
    expect(updated.enabled).toBe(false);
    expect(updated.storage).toEqual({lastSmiles: 'CCO'});
    expect(settingsData.data.value.extensions).toEqual({molecule_extension: {setting_a: false}});
  });
});

describe('enable, disable and remove', () => {
  it('disable unregisters the panels and keeps the settings; enable registers them again', async () => {
    const {installExtension, disableExtension, enableExtension, panelTypeRegistry} = await load();
    await installExtension(URL_A, confirmYes);

    disableExtension('molecule_extension');
    expect(extensionPanels(panelTypeRegistry)).toEqual([]);
    expect(loadInstalledExtensions().molecule_extension!.enabled).toBe(false);
    expect(settingsData.data.value.extensions.molecule_extension).toEqual({setting_a: true});

    expect(enableExtension('molecule_extension')).toEqual([]);
    expect(extensionPanels(panelTypeRegistry)).toEqual(['ext:molecule_extension/viewer']);
    expect(loadInstalledExtensions().molecule_extension!.enabled).toBe(true);
  });

  it('enable re-checks the stored manifest and refuses an incompatible one', async () => {
    const {installExtension, disableExtension, enableExtension, extensionProblems, panelTypeRegistry} =
      await load();
    await installExtension(URL_A, confirmYes);
    disableExtension('molecule_extension');
    const stored = loadInstalledExtensions();
    stored.molecule_extension!.manifest.engines.metaConfiguratorApi = '^9.0.0';
    saveInstalledExtensions(stored);
    const {initExtensions} = await load();
    initExtensions(); // reload the changed stored list

    const errors = enableExtension('molecule_extension');

    expect(errors[0]).toContain('needs extension API ^9.0.0');
    expect(extensionProblems.molecule_extension).toEqual(errors);
    expect(loadInstalledExtensions().molecule_extension!.enabled).toBe(false);
    expect(extensionPanels(panelTypeRegistry)).toEqual([]);
  });

  it('remove deletes the entry, its settings and its panels in the layout', async () => {
    const {installExtension, removeExtension, panelTypeRegistry, installedExtensions} = await load();
    await installExtension(URL_A, confirmYes);
    settingsData.data.value.panels.dataEditor = [
      {panelType: 'guiEditor', mode: 'dataEditor', size: 50},
      {panelType: 'ext:molecule_extension/viewer', mode: 'dataEditor', size: 50},
    ];
    settingsData.data.value.panels.hidden = ['ext:molecule_extension/viewer', 'debug'];

    removeExtension('molecule_extension');

    expect(loadInstalledExtensions()).toEqual({});
    expect(installedExtensions.value).toEqual({});
    expect(extensionPanels(panelTypeRegistry)).toEqual([]);
    expect(settingsData.data.value.extensions).toEqual({});
    expect(settingsData.data.value.panels.dataEditor).toEqual([
      {panelType: 'guiEditor', mode: 'dataEditor', size: 50},
    ]);
    expect(settingsData.data.value.panels.hidden).toEqual(['debug']);
  });
});

describe('startup', () => {
  function store(entries: Record<string, {manifest: ExtensionManifest; enabled: boolean}>) {
    saveInstalledExtensions(
      _.mapValues(entries, entry => ({
        ...entry,
        manifestUrl: `https://example.org/${entry.manifest.id}/manifest.json`,
        installedAt: '2026-12-13T10:00:00.000Z',
        storage: {},
      }))
    );
  }

  it('registers enabled, compatible extensions and keeps the problem of incompatible ones', async () => {
    store({
      good: {manifest: manifest({id: 'good'}), enabled: true},
      off: {manifest: manifest({id: 'off'}), enabled: false},
      old: {
        manifest: manifest({id: 'old', engines: {metaConfiguratorApi: '^9.0.0', vue: '^3.5.0'}}),
        enabled: true,
      },
    });
    const {initExtensions, panelTypeRegistry, extensionProblems} = await load();

    initExtensions();

    expect(extensionPanels(panelTypeRegistry)).toEqual(['ext:good/viewer']);
    expect(Object.keys(extensionProblems)).toEqual(['old']);
    // the incompatible extension stays installed and enabled
    expect(loadInstalledExtensions().old!.enabled).toBe(true);
    // all installed extensions keep their settings
    expect(
      Object.keys(schemaSource.settingsSchemaData.value.properties.extensions.properties)
    ).toEqual(['good', 'off', 'old']);
  });

  it('applyExtensionSettings fills defaults and drops settings of extensions that are not installed', async () => {
    store({good: {manifest: manifest({id: 'good'}), enabled: true}});
    const {initExtensions, applyExtensionSettings} = await load();
    initExtensions();

    const settings = applyExtensionSettings({extensions: {removed: {x: 1}}});

    expect(settings.extensions).toEqual({good: {setting_a: true}});
  });
});

// shows a panel component inside a parent, like the editor layout does
function showPanel(component: any, options: Record<string, unknown> = {}) {
  return mount({render: () => h(component)}, options);
}

describe('loading the code', () => {
  it('loads the code once, when a panel is shown for the first time', async () => {
    const {installExtension, panelTypeRegistry} = await load();
    vi.mocked(loadExtensionModule).mockResolvedValue({
      panels: {viewer: {render: () => h('div', 'Hello from the extension')}},
    });
    await installExtension(URL_A, confirmYes);
    expect(loadExtensionModule).not.toHaveBeenCalled();

    const panel = panelTypeRegistry.getPanelTypeDefinition('ext:molecule_extension/viewer');
    const first = showPanel(panel.getComponent());
    const second = showPanel(panel.getComponent());
    await flushPromises();

    expect(first.text()).toBe('Hello from the extension');
    expect(second.text()).toBe('Hello from the extension');
    expect(loadExtensionModule).toHaveBeenCalledTimes(1);
    expect(loadExtensionModule).toHaveBeenCalledWith(URL_A, manifest());
  });

  it('records a problem when the code cannot be loaded, and tries again next time', async () => {
    const {installExtension, panelTypeRegistry, extensionProblems} = await load();
    vi.mocked(loadExtensionModule).mockRejectedValueOnce(new Error('HTTP 404'));
    await installExtension(URL_A, confirmYes);
    const panel = panelTypeRegistry.getPanelTypeDefinition('ext:molecule_extension/viewer');
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    showPanel(panel.getComponent(), {global: {config: {errorHandler: () => {}}}});
    await flushPromises();
    expect(extensionProblems.molecule_extension).toEqual(['Could not load the extension: HTTP 404']);

    vi.mocked(loadExtensionModule).mockResolvedValue({panels: {viewer: {render: () => 'ok'}}});
    const again = showPanel(panel.getComponent());
    await flushPromises();
    expect(again.text()).toBe('ok');
    expect(extensionProblems.molecule_extension).toBeUndefined();
  });
});
