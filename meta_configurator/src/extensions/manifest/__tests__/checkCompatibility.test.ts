import {describe, expect, it} from 'vitest';
import {version as vueVersion} from 'vue';
import {
  checkCompatibility,
  checkManifest,
  CURRENT_HOST_VERSIONS,
} from '@/extensions/manifest/checkCompatibility';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {
  EXTENSION_API_VERSION,
  SUPPORTED_EXTENSION_API_VERSIONS,
} from '@/extensions/extensionApiVersion';

function manifestWithEngines(metaConfiguratorApi: string, vue: string): ExtensionManifest {
  return {
    id: 'demo',
    name: 'Demo',
    version: '1.0.0',
    engines: {metaConfiguratorApi, vue},
    main: 'index.js',
    permissions: [],
    panels: [{id: 'main', label: 'Demo', icon: 'pi pi-box', modes: ['dataEditor']}],
  };
}

const host = {metaConfiguratorApi: ['0.1.0'], vue: '3.5.13'};

describe('checkCompatibility', () => {
  it('uses the API version and the Vue version of this build', () => {
    expect(CURRENT_HOST_VERSIONS).toEqual({
      metaConfiguratorApi: SUPPORTED_EXTENSION_API_VERSIONS,
      vue: vueVersion,
    });
    expect(SUPPORTED_EXTENSION_API_VERSIONS.at(-1)).toBe(EXTENSION_API_VERSION);
  });

  it('still runs extensions written for API 0.1 (like the published background_demo 1.0.0)', () => {
    expect(checkCompatibility(manifestWithEngines('^0.1.0', '^3.5.0'))).toEqual([]);
    expect(checkCompatibility(manifestWithEngines('^0.2.0', '^3.5.0'))).toEqual([]);
  });

  it('accepts matching ranges', () => {
    expect(checkCompatibility(manifestWithEngines('^0.1.0', '^3.5.0'), host)).toEqual([]);
    expect(checkCompatibility(manifestWithEngines('>=0.1.0 <1.0.0', '3.x'), host)).toEqual([]);
  });

  it('treats a minor API increase below 1.0.0 as incompatible (^0.1.0 does not match 0.2.0)', () => {
    expect(
      checkCompatibility(manifestWithEngines('^0.1.0', '^3.5.0'), {
        ...host,
        metaConfiguratorApi: ['0.2.0'],
      })
    ).toEqual([
      'The extension needs extension API ^0.1.0, but this MetaConfigurator supports 0.2.0.',
    ]);
  });

  it('reports an extension that needs a newer API or another Vue version', () => {
    expect(checkCompatibility(manifestWithEngines('^0.2.0', '^2.7.0'), host)).toEqual([
      'The extension needs extension API ^0.2.0, but this MetaConfigurator supports 0.1.0.',
      'The extension needs Vue ^2.7.0, but this MetaConfigurator uses Vue 3.5.13.',
    ]);
  });
});

describe('checkManifest', () => {
  it('returns the manifest when structure and compatibility are fine', () => {
    const result = checkManifest(manifestWithEngines('^0.1.0', '^3.5.0'), host);
    expect(result.valid).toBe(true);
  });

  it('checks the structure first and skips compatibility for an invalid manifest', () => {
    const manifest: any = manifestWithEngines('^9.0.0', '^3.5.0');
    delete manifest.name;
    expect(checkManifest(manifest, host)).toEqual({
      valid: false,
      errors: ['manifest: missing required field "name"'],
    });
  });

  it('reports compatibility problems for a structurally valid manifest', () => {
    expect(checkManifest(manifestWithEngines('^9.0.0', '^3.5.0'), host)).toEqual({
      valid: false,
      errors: [
        'The extension needs extension API ^9.0.0, but this MetaConfigurator supports 0.1.0.',
      ],
    });
  });
});
