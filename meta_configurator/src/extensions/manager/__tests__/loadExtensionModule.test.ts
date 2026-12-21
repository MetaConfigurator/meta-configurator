import {describe, expect, it} from 'vitest';
import {checkExtensionModule, getCodeUrl} from '@/extensions/manager/loadExtensionModule';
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
    // GitHub links stay GitHub links; fetchExternalContentText turns them into raw links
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
      'The extension "demo" must have a default export of the form {panels: {...}}.'
    );
    expect(() => checkExtensionModule({default: {panels: {}}}, manifest)).toThrow(
      'The extension "demo" does not provide the panel "main".'
    );
  });
});
