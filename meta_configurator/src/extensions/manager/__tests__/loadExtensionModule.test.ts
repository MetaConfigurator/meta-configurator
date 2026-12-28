import {afterEach, describe, expect, it, vi} from 'vitest';
import {h} from 'vue';
import {EXTENSION_API_VERSION} from '@/extensions/extensionApiVersion';
import {
  checkExtensionModule,
  EXTENSION_CONTEXT,
  downloadFile,
  getCodeUrl,
  loadExtensionModule,
} from '@/extensions/manager/loadExtensionModule';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';

const manifest: ExtensionManifest = {
  id: 'demo',
  name: 'Demo',
  version: '1.0.0',
  engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
  main: 'dist/index.js',
  permissions: [],
  panels: [{id: 'main', label: 'Demo', icon: 'pi pi-box', modes: ['dataEditor']}],
};

// importCode (Blob URL + import) needs a real browser and is checked there
describe('loadExtensionModule helpers', () => {
  it('resolves "main" relative to the manifest URL', () => {
    expect(getCodeUrl('https://example.org/demo/manifest.json', 'dist/index.js')).toBe(
      'https://example.org/demo/dist/index.js'
    );
    // GitHub links stay GitHub links; fetchExternalContent turns them into raw links
    expect(
      getCodeUrl('https://github.com/user/repo/blob/main/demo/manifest.json', 'index.js')
    ).toBe('https://github.com/user/repo/blob/main/demo/index.js');
  });

  it('accepts a module that provides every panel', () => {
    const module = {default: {panels: {main: {render: () => 'x'}}}};
    expect(checkExtensionModule(module, manifest)).toBe(module.default);
  });

  it('rejects a module without the expected default export or with a missing panel', () => {
    expect(() => checkExtensionModule({}, manifest)).toThrow(
      'The extension "demo" must have a default export of the form {panels: {...}}, ' +
        'or a function that returns it.'
    );
    expect(() => checkExtensionModule({default: {panels: {}}}, manifest)).toThrow(
      'The extension "demo" does not provide the panel "main".'
    );
  });

  it("calls a default export function with MetaConfigurator's Vue and the API version", () => {
    const activate = vi.fn((context: any) => ({
      panels: {main: {render: () => context.vue.h('div', 'x')}},
    }));

    const result = checkExtensionModule({default: activate}, manifest);

    expect(activate).toHaveBeenCalledWith(EXTENSION_CONTEXT);
    expect(EXTENSION_CONTEXT.vue.h).toBe(h);
    expect(EXTENSION_CONTEXT.apiVersion).toBe(EXTENSION_API_VERSION);
    expect(Object.keys(result.panels)).toEqual(['main']);
  });

  it('reports a default export function that fails or returns no panels', () => {
    const failing = () => {
      throw new Error('boom');
    };
    expect(() => checkExtensionModule({default: failing}, manifest)).toThrow(
      'The default export function of "demo" failed: boom'
    );
    expect(() => checkExtensionModule({default: () => ({})}, manifest)).toThrow(
      'must have a default export of the form {panels: {...}}'
    );
  });
});

describe('downloading files', () => {
  // SHA-256 of 'abc' (test vector of the standard)
  const ABC_HASH = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const URL = 'https://example.org/index.js';

  function serve(text: string) {
    const arrayBuffer = async () => new TextEncoder().encode(text).buffer;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ok: true, status: 200, arrayBuffer}))
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns a file with the expected hash and refuses any other', async () => {
    serve('abc');
    expect(new TextDecoder().decode(await downloadFile(URL, ABC_HASH))).toBe('abc');

    serve('abd');
    await expect(downloadFile(URL, ABC_HASH)).rejects.toThrow('differs from the one published');
    // without a hash (installed from a URL) everything is accepted
    expect(new TextDecoder().decode(await downloadFile(URL))).toBe('abd');
  });

  it('never imports changed code of a marketplace extension', async () => {
    serve('globalThis.changedCodeWasRun = true; export default {panels: {}};');
    await expect(
      loadExtensionModule('https://example.org/manifest.json', manifest, ABC_HASH)
    ).rejects.toThrow('differs from the one published');
    expect((globalThis as any).changedCodeWasRun).toBeUndefined();
  });

  it('reports a file that cannot be downloaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ok: false, status: 404}))
    );
    await expect(downloadFile(URL)).rejects.toThrow('HTTP 404');
  });
});
