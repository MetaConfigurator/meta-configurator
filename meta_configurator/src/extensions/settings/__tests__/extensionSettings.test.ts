import {describe, expect, it} from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {
  buildExtensionSettingsSchema,
  getExtensionSettingsDefaults,
  normalizeExtensionSettings,
  withExtensionSettingsSchema,
} from '@/extensions/settings/extensionSettings';
import {SETTINGS_SCHEMA} from '@/settings/settingsSchema';
import {SETTINGS_DATA_DEFAULT} from '@/settings/defaultSettingsData';

function manifest(id: string, settings?: ExtensionManifest['settings']): ExtensionManifest {
  return {
    id,
    name: `Name of ${id}`,
    version: '1.0.0',
    engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
    main: 'index.js',
    permissions: [],
    panels: [{id: 'main', label: id, icon: 'pi pi-box', modes: ['dataEditor']}],
    ...(settings ? {settings} : {}),
  };
}

const molecule = manifest('molecule_extension', {
  setting_a: {type: 'boolean', default: true, description: 'Show hydrogens'},
  zoom: {type: 'number', default: 1.5},
  style: {type: 'string', default: 'balls', enum: ['balls', 'sticks']},
});
const noSettings = manifest('no-settings');

describe('extension settings', () => {
  it('reads the default values from the manifest', () => {
    expect(getExtensionSettingsDefaults(molecule)).toEqual({
      setting_a: true,
      zoom: 1.5,
      style: 'balls',
    });
    expect(getExtensionSettingsDefaults(noSettings)).toEqual({});
  });

  it('gives the defaults for an empty start (install and reset)', () => {
    expect(normalizeExtensionSettings({}, [molecule, noSettings])).toEqual({
      molecule_extension: {setting_a: true, zoom: 1.5, style: 'balls'},
    });
  });

  it('keeps valid values and replaces invalid or missing ones by the default', () => {
    const current = {
      molecule_extension: {setting_a: false, zoom: 'big', style: 'cartoon', unknownSetting: 1},
    };
    expect(normalizeExtensionSettings(current, [molecule])).toEqual({
      molecule_extension: {setting_a: false, zoom: 1.5, style: 'balls'},
    });
  });

  it('drops settings of extensions that are not installed', () => {
    const current = {
      molecule_extension: {setting_a: false},
      'not-installed': {x: true},
    };
    expect(Object.keys(normalizeExtensionSettings(current, [molecule]))).toEqual([
      'molecule_extension',
    ]);
  });

  it('handles broken input', () => {
    for (const current of [undefined, null, 'text', [], {molecule_extension: 'text'}]) {
      expect(normalizeExtensionSettings(current, [molecule])).toEqual({
        molecule_extension: {setting_a: true, zoom: 1.5, style: 'balls'},
      });
    }
  });

  it('builds the schema of settings.extensions from the manifests', () => {
    expect(buildExtensionSettingsSchema([molecule, noSettings])).toEqual({
      type: 'object',
      title: 'Extensions',
      description: 'Settings of the installed extensions.',
      default: {},
      additionalProperties: false,
      properties: {
        molecule_extension: {
          type: 'object',
          title: 'Name of molecule_extension',
          additionalProperties: false,
          required: ['setting_a', 'zoom', 'style'],
          properties: {
            setting_a: {type: 'boolean', default: true, description: 'Show hydrogens'},
            zoom: {type: 'number', default: 1.5},
            style: {type: 'string', default: 'balls', enum: ['balls', 'sticks']},
          },
        },
      },
    });
  });

  it('the full settings schema with extensions validates the normalized settings', () => {
    const schema = withExtensionSettingsSchema(SETTINGS_SCHEMA, [molecule]);
    const validate = new Ajv2020({strict: false}).compile(schema as object);

    const settings: any = structuredClone(SETTINGS_DATA_DEFAULT);
    settings.extensions = normalizeExtensionSettings({}, [molecule]);
    expect(validate(settings), JSON.stringify(validate.errors)).toBe(true);

    settings.extensions.molecule_extension.style = 'cartoon';
    expect(validate(settings)).toBe(false);

    // the original settings schema is not changed
    expect((SETTINGS_SCHEMA as any).properties.extensions.properties).toBeUndefined();
  });

  it('the static settings schema accepts the default settings and the example from the design', () => {
    const validate = new Ajv2020({strict: false}).compile(SETTINGS_SCHEMA as object);
    const settings: any = structuredClone(SETTINGS_DATA_DEFAULT);
    expect(validate(settings), JSON.stringify(validate.errors)).toBe(true);
    settings.extensions = {molecule_extension: {setting_a: true}};
    expect(validate(settings), JSON.stringify(validate.errors)).toBe(true);
    settings.extensions = {molecule_extension: {setting_a: {nested: true}}};
    expect(validate(settings)).toBe(false);
  });
});
