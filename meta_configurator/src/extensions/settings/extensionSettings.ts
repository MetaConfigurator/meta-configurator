import type {
  ExtensionManifest,
  ExtensionSettingField,
} from '@/extensions/manifest/extensionManifest';
import {hasSettingType} from '@/extensions/manifest/validateManifest';
import type {JsonSchemaObjectType, TopLevelSchema} from '@/schema/jsonSchemaType';
import type {SettingsInterfaceExtensions} from '@/settings/settingsTypes';

// Settings of the installed extensions live in the MetaConfigurator settings under
// settings.extensions.<extensionId>.<settingName>. Each extension declares them in its manifest.

type SettingValue = boolean | number | string;

// Default values of one extension's settings; {} if it has none
export function getExtensionSettingsDefaults(manifest: ExtensionManifest): Record<string, SettingValue> {
  const defaults: Record<string, SettingValue> = {};
  for (const [name, field] of Object.entries(manifest.settings ?? {})) {
    defaults[name] = field.default;
  }
  return defaults;
}

// Returns settings.extensions cleaned up for the installed extensions:
// only installed extensions that declare settings get an entry (others are dropped)
// only declared settings are kept; a missing or invalid value gets its default
// Used on install (adds the defaults), on reset (pass {}) and after a settings upload.
export function normalizeExtensionSettings(
  current: unknown,
  manifests: ExtensionManifest[]
): SettingsInterfaceExtensions {
  const result: SettingsInterfaceExtensions = {};
  for (const manifest of manifests) {
    const fields = Object.entries(manifest.settings ?? {});
    if (fields.length === 0) {
      continue;
    }
    const currentValues = getOwn(current, manifest.id);
    const values: Record<string, SettingValue> = {};
    for (const [name, field] of fields) {
      const value = getOwn(currentValues, name);
      values[name] = isValidValue(value, field) ? (value as SettingValue) : field.default;
    }
    result[manifest.id] = values;
  }
  return result;
}

// JSON Schema of settings.extensions for the installed extensions
export function buildExtensionSettingsSchema(manifests: ExtensionManifest[]): JsonSchemaObjectType {
  const properties: Record<string, JsonSchemaObjectType> = {};
  for (const manifest of manifests) {
    const fields = Object.entries(manifest.settings ?? {});
    if (fields.length === 0) {
      continue;
    }
    properties[manifest.id] = {
      type: 'object',
      title: manifest.name,
      ...(manifest.description ? {description: manifest.description} : {}),
      additionalProperties: false,
      required: fields.map(([name]) => name),
      properties: Object.fromEntries(fields.map(([name, field]) => [name, fieldSchema(field)])),
    };
  }
  return {
    type: 'object',
    title: 'Extensions',
    description: 'Settings of the installed extensions.',
    default: {},
    additionalProperties: false,
    properties,
  };
}

// The settings schema with settings.extensions defined by the installed extensions
export function withExtensionSettingsSchema(
  settingsSchema: TopLevelSchema,
  manifests: ExtensionManifest[]
): TopLevelSchema {
  const schema = settingsSchema as JsonSchemaObjectType;
  return {
    ...schema,
    properties: {...schema.properties, extensions: buildExtensionSettingsSchema(manifests)},
  } as TopLevelSchema;
}

function fieldSchema(field: ExtensionSettingField): JsonSchemaObjectType {
  return {
    type: field.type,
    default: field.default,
    ...(field.description ? {description: field.description} : {}),
    ...(field.enum ? {enum: [...field.enum]} : {}),
  };
}

function isValidValue(value: unknown, field: ExtensionSettingField): boolean {
  return (
    hasSettingType(value, field.type) &&
    (field.enum === undefined || field.enum.includes(value as string))
  );
}

function getOwn(object: unknown, key: string): unknown {
  return object !== null &&
    typeof object === 'object' &&
    !Array.isArray(object) &&
    Object.prototype.hasOwnProperty.call(object, key)
    ? (object as Record<string, unknown>)[key]
    : undefined;
}
