import Ajv2020 from 'ajv/dist/2020';
import type {ErrorObject, ValidateFunction} from 'ajv';
import valid from 'semver/functions/valid';
import validRange from 'semver/ranges/valid';
import {EXTENSION_MANIFEST_SCHEMA} from '@/extensions/manifest/manifestSchema';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';

 // Result of a manifest check: either the typed manifest, or a list of readable errors

export type ManifestCheckResult =
  | {valid: true; manifest: ExtensionManifest}
  | {valid: false; errors: string[]};

let validateFunction: ValidateFunction | undefined;

function getValidateFunction(): ValidateFunction {
  if (!validateFunction) {
    // allErrors: report every problem at once instead of stopping at the first one
    // verbose: gives access to the field's description for readable messages
    const ajv = new Ajv2020({allErrors: true, verbose: true});
    validateFunction = ajv.compile(EXTENSION_MANIFEST_SCHEMA);
  }
  return validateFunction;
}

//  Checks the structure of a manifest.

export function validateManifest(manifest: unknown): ManifestCheckResult {
  const validate = getValidateFunction();
  if (!validate(manifest)) {
    return {valid: false, errors: (validate.errors ?? []).map(formatSchemaError)};
  }


  const typedManifest = manifest as ExtensionManifest;
  const errors: string[] = [];

  if (valid(typedManifest.version) === null) {
    errors.push(`version: "${typedManifest.version}" is not a valid semantic version (e.g. 1.0.0)`);
  }
  for (const engine of ['metaConfiguratorApi', 'vue'] as const) {
    const range = typedManifest.engines[engine];
    if (validRange(range) === null) {
      errors.push(`engines.${engine}: "${range}" is not a valid version range (e.g. ^1.0.0)`);
    }
  }

  const seenPanelIds = new Set<string>();
  typedManifest.panels.forEach((panel, index) => {
    if (seenPanelIds.has(panel.id)) {
      errors.push(`panels[${index}].id: the panel id "${panel.id}" is used more than once`);
    }
    seenPanelIds.add(panel.id);
  });

  if (errors.length > 0) {
    return {valid: false, errors};
  }
  return {valid: true, manifest: typedManifest};
}

//  Converts an ajv error into a message a user can act on, e.g. panels[0].icon: invalid value.

function formatSchemaError(error: ErrorObject): string {
  const path = toReadablePath(error.instancePath);
  const params = error.params as Record<string, any>;
  switch (error.keyword) {
    case 'required':
      return `${path}: missing required field "${params.missingProperty}"`;
    case 'additionalProperties':
      return `${path}: unknown field "${params.additionalProperty}"`;
    case 'type':
      return `${path}: must be of type ${params.type}`;
    case 'enum':
      return `${path}: must be one of ${(params.allowedValues as string[]).join(', ')}`;
    case 'pattern': {
      const description = (error.parentSchema as {description?: string} | undefined)?.description;
      return `${path}: invalid value${description ? `. ${description}` : ''}`;
    }
    default:
      return `${path}: ${error.message}`;
  }
}

// Converts a JSON pointer like '/panels/0/icon' to 'panels[0].icon'.

function toReadablePath(instancePath: string): string {
  if (instancePath === '') {
    return 'manifest';
  }
  return instancePath
    .split('/')
    .slice(1)
    .map(segment => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce(
      (path, segment) =>
        /^\d+$/.test(segment) ? `${path}[${segment}]` : path ? `${path}.${segment}` : segment,
      ''
    );
}
