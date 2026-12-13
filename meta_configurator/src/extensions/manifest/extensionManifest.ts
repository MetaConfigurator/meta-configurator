
// Permissions an extension can request, Every Panel API call checks one of them

export const EXTENSION_PERMISSIONS = [
  'data:read',
  'data:write',
  'schema:read',
  'schema:write',
  'selection:read',
  'selection:write',
  'validation:read',
  'storage',
  'notifications',
] as const;

export type ExtensionPermission = (typeof EXTENSION_PERMISSIONS)[number];


// Modes in which an extension panel can be shown

export const EXTENSION_PANEL_MODES = ['dataEditor', 'schemaEditor', 'settings'] as const;

export type ExtensionPanelMode = (typeof EXTENSION_PANEL_MODES)[number];

export interface ExtensionPanelManifest {
  id: string;
  label: string;
  //  PrimeIcons ('pi pi-box') or Font Awesome ('fa-solid fa-code') class names
  icon: string;
  modes: ExtensionPanelMode[];
}

// Types a setting of an extension can have

export const EXTENSION_SETTING_TYPES = ['boolean', 'number', 'string'] as const;

export type ExtensionSettingType = (typeof EXTENSION_SETTING_TYPES)[number];

// One setting of an extension, shown and edited in the Settings editor

export interface ExtensionSettingField {
  type: ExtensionSettingType;
  default: boolean | number | string;
  description?: string;
  //  allowed values, only for type 'string'
  enum?: string[];
}

export interface ExtensionManifest {
  id: string;
  name: string;
  //  version of the extension itself semantic version '1.0.0'
  version: string;
  description?: string;
  engines: {
    //  required extension API version range, '^0.1.0'
    metaConfiguratorApi: string;
    //  required Vue version range, '^3.5.0'
    vue: string;
  };
  //  path of the extension's JavaScript module, relative to the manifest
  main: string;
  permissions: ExtensionPermission[];
  panels: ExtensionPanelManifest[];
  settings?: Record<string, ExtensionSettingField>;
}
