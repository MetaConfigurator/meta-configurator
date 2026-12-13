import {EXTENSION_ID_PATTERN} from '@/extensions/extensionPanelType';
import {
  EXTENSION_PANEL_MODES,
  EXTENSION_PERMISSIONS,
  EXTENSION_SETTING_TYPES,
} from '@/extensions/manifest/extensionManifest';

// Allowed form of a setting name: starts with a letter, then letters, digits or '_'
export const EXTENSION_SETTING_NAME_PATTERN = '^[a-zA-Z][a-zA-Z0-9_]*$';


//  JSON Schema of the extension manifest (manifest.json)
//  It checks the structure only
 
export const EXTENSION_MANIFEST_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://metaconfigurator.github.io/schemas/extension-manifest.json',
  title: 'MetaConfigurator extension manifest',
  type: 'object',
  additionalProperties: false,
  required: ['id', 'name', 'version', 'engines', 'main', 'permissions', 'panels'],
  properties: {
    id: {
      type: 'string',
      description: 'Unique id of the extension, used in panel type names: ext:<id>/<panelId>.',
      pattern: `^${EXTENSION_ID_PATTERN}$`,
      maxLength: 64,
    },
    name: {
      type: 'string',
      description: 'Name shown to the user.',
      minLength: 1,
      maxLength: 100,
    },
    version: {
      type: 'string',
      description: 'Version of the extension (semantic version, e.g. 1.0.0).',
    },
    description: {
      type: 'string',
      description: 'Short description shown to the user.',
      maxLength: 500,
    },
    engines: {
      type: 'object',
      description: 'Version ranges the extension needs.',
      additionalProperties: false,
      required: ['metaConfiguratorApi', 'vue'],
      properties: {
        metaConfiguratorApi: {
          type: 'string',
          description: 'Required extension API version range, e.g. ^0.1.0.',
        },
        vue: {
          type: 'string',
          description: 'Required Vue version range, e.g. ^3.5.0.',
        },
      },
    },
    main: {
      type: 'string',
      description: 'Path of the JavaScript module, relative to the manifest (e.g. index.js).',
      // relative path ending in .js or .mjs: no URL scheme (like https:), no leading '/'
      pattern: '^(?![a-zA-Z][a-zA-Z0-9+.-]*:)(?!/)[^?#]+\\.m?js$',
    },
    permissions: {
      type: 'array',
      description: 'Panel API permissions the extension needs. Use [] for none.',
      uniqueItems: true,
      items: {
        type: 'string',
        enum: [...EXTENSION_PERMISSIONS],
      },
    },
    panels: {
      type: 'array',
      description: 'Panels the extension adds.',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'icon', 'modes'],
        properties: {
          id: {
            type: 'string',
            description: 'Id of the panel, unique within the extension.',
            pattern: `^${EXTENSION_ID_PATTERN}$`,
            maxLength: 64,
          },
          label: {
            type: 'string',
            description: 'Label shown in the toolbar.',
            minLength: 1,
            maxLength: 50,
          },
          icon: {
            type: 'string',
            description: 'PrimeIcons (pi pi-box) or Font Awesome (fa-solid fa-code) icon.',
            pattern: '^(pi pi-[a-z0-9-]+|fa-(solid|regular|brands) fa-[a-z0-9-]+)$',
          },
          modes: {
            type: 'array',
            description: 'Modes in which the panel can be shown.',
            minItems: 1,
            uniqueItems: true,
            items: {
              type: 'string',
              enum: [...EXTENSION_PANEL_MODES],
            },
          },
        },
      },
    },
    settings: {
      type: 'object',
      description: 'Settings the user can change in the Settings editor, by setting name.',
      propertyNames: {
        description: 'A setting name starts with a letter and contains only letters, digits and _.',
        pattern: EXTENSION_SETTING_NAME_PATTERN,
        maxLength: 64,
      },
      additionalProperties: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'default'],
        properties: {
          type: {
            type: 'string',
            description: 'Type of the setting.',
            enum: [...EXTENSION_SETTING_TYPES],
          },
          default: {
            // its type is checked against "type" in validateManifest.ts
            description: 'Value used on install and on reset. Must have the declared type.',
          },
          description: {
            type: 'string',
            description: 'Explanation shown in the Settings editor.',
            maxLength: 500,
          },
          enum: {
            type: 'array',
            description: 'Allowed values, only for settings of type string.',
            minItems: 1,
            uniqueItems: true,
            items: {type: 'string'},
          },
        },
      },
    },
  },
} as const;
