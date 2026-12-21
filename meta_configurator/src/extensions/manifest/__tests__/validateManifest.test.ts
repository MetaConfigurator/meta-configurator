import {describe, expect, it} from 'vitest';
import {validateManifest} from '@/extensions/manifest/validateManifest';

function validManifest(): any {
  return {
    id: 'molecule-viewer',
    name: 'Molecule Viewer',
    version: '1.0.0',
    description: 'Shows molecules from SMILES strings.',
    engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
    main: 'index.js',
    permissions: ['data:read', 'selection:read'],
    panels: [{id: 'viewer', label: 'Molecule', icon: 'pi pi-box', modes: ['dataEditor']}],
  };
}

function errorsOf(manifest: unknown): string[] {
  const result = validateManifest(manifest);
  return result.valid ? [] : result.errors;
}

describe('validateManifest', () => {
  it('accepts a valid manifest and returns it typed', () => {
    const result = validateManifest(validManifest());
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.manifest.panels[0]!.id).toBe('viewer');
    }
  });

  it('accepts a manifest without the optional description and with empty permissions', () => {
    const manifest = validManifest();
    delete manifest.description;
    manifest.permissions = [];
    expect(errorsOf(manifest)).toEqual([]);
  });

  it('accepts .mjs modules in sub folders', () => {
    const manifest = validManifest();
    manifest.main = 'dist/extension.mjs';
    expect(errorsOf(manifest)).toEqual([]);
  });

  it('accepts only PrimeIcons icons', () => {
    const manifest = validManifest();
    manifest.panels[0].icon = 'fa-solid fa-flask';
    expect(errorsOf(manifest)).toEqual([
      'panels[0].icon: invalid value. PrimeIcons icon, e.g. pi pi-box.',
    ]);
  });

  it('rejects input that is not an object', () => {
    for (const input of [null, 'text', 42, []]) {
      expect(errorsOf(input), JSON.stringify(input)).toEqual(['manifest: must be of type object']);
    }
  });

  it('reports every missing required field at once', () => {
    const errors = errorsOf({});
    for (const field of ['id', 'name', 'version', 'engines', 'main', 'permissions', 'panels']) {
      expect(errors).toContain(`manifest: missing required field "${field}"`);
    }
  });

  it('reports unknown fields, also inside panels and engines', () => {
    const manifest = validManifest();
    manifest.author = 'Someone';
    manifest.engines.node = '>=18';
    manifest.panels[0].color = 'red';
    expect(errorsOf(manifest)).toEqual([
      'manifest: unknown field "author"',
      'engines: unknown field "node"',
      'panels[0]: unknown field "color"',
    ]);
  });

  it('rejects invalid ids', () => {
    for (const id of ['Molecule', 'molecule viewer', '-viewer', 'a/b', '']) {
      const manifest = validManifest();
      manifest.id = id;
      expect(errorsOf(manifest)[0], id).toMatch(/^id: invalid value/);
    }
  });

  it('rejects unknown permissions and duplicate permissions', () => {
    const manifest = validManifest();
    manifest.permissions = ['data:read', 'network'];
    expect(errorsOf(manifest)[0]).toMatch(
      /^permissions\[1\]: must be one of data:read, data:write/
    );

    manifest.permissions = ['data:read', 'data:read'];
    expect(errorsOf(manifest)[0]).toMatch(/^permissions: must NOT have duplicate items/);
  });

  it('rejects a main path that is not a relative JavaScript file', () => {
    for (const main of [
      'https://example.org/index.js',
      '//example.org/index.js',
      '/index.js',
      'data:text/javascript,alert(1)',
      'index.ts',
      'index.js?v=1',
    ]) {
      const manifest = validManifest();
      manifest.main = main;
      expect(errorsOf(manifest)[0], main).toMatch(/^main: invalid value/);
    }
  });

  it('checks the panels', () => {
    const manifest = validManifest();
    manifest.panels = [];
    expect(errorsOf(manifest)).toEqual(['panels: must NOT have fewer than 1 items']);

    const panelManifest = validManifest();
    panelManifest.panels[0].icon = 'fa fa-flask';
    panelManifest.panels[0].modes = ['dataEditor', 'preview'];
    expect(errorsOf(panelManifest)).toEqual([
      'panels[0].icon: invalid value. PrimeIcons icon, e.g. pi pi-box.',
      'panels[0].modes[1]: must be one of dataEditor, schemaEditor, settings',
    ]);
  });

  it('rejects duplicate panel ids', () => {
    const manifest = validManifest();
    manifest.panels.push({id: 'viewer', label: 'Second', icon: 'pi pi-box', modes: ['settings']});
    expect(errorsOf(manifest)).toEqual([
      'panels[1].id: the panel id "viewer" is used more than once',
    ]);
  });

  it('rejects invalid versions and version ranges', () => {
    const manifest = validManifest();
    manifest.version = '1.0';
    manifest.engines = {metaConfiguratorApi: 'latest', vue: '^3.5.0'};
    expect(errorsOf(manifest)).toEqual([
      'version: "1.0" is not a valid semantic version (e.g. 1.0.0)',
      'engines.metaConfiguratorApi: "latest" is not a valid version range (e.g. ^1.0.0)',
    ]);
  });
});

describe('validateManifest: extension settings', () => {
  it('accepts boolean, number and string settings, also with enum', () => {
    const manifest = validManifest();
    manifest.settings = {
      setting_a: {type: 'boolean', default: true, description: 'Show hydrogens'},
      zoom: {type: 'number', default: 1.5},
      style: {type: 'string', default: 'balls', enum: ['balls', 'sticks']},
    };
    expect(errorsOf(manifest)).toEqual([]);
  });

  it('rejects invalid setting names, unknown types and unknown fields', () => {
    const manifest = validManifest();
    manifest.settings = {
      '1bad': {type: 'boolean', default: true},
      size: {type: 'colour', default: 1, unit: 'px'},
      noDefault: {type: 'boolean'},
    };
    expect(errorsOf(manifest)).toEqual([
      'settings: invalid name "1bad". A setting name starts with a letter and contains only letters, digits and _.',
      'settings.size: unknown field "unit"',
      'settings.size.type: must be one of boolean, number, string',
      'settings.noDefault: missing required field "default"',
    ]);
  });

  it('rejects a default value that does not fit the type or the enum', () => {
    const manifest = validManifest();
    manifest.settings = {
      flag: {type: 'boolean', default: 'yes'},
      zoom: {type: 'number', default: '2'},
      style: {type: 'string', default: 'cartoon', enum: ['balls', 'sticks']},
      level: {type: 'number', default: 1, enum: ['1', '2']},
    };
    expect(errorsOf(manifest)).toEqual([
      'settings.flag.default: must be of type boolean',
      'settings.zoom.default: must be of type number',
      'settings.style.default: must be one of balls, sticks',
      'settings.level.enum: is only allowed for settings of type string',
    ]);
  });
});
