import satisfies from 'semver/functions/satisfies';
import {version as vueVersion} from 'vue';
import {SUPPORTED_EXTENSION_API_VERSIONS} from '@/extensions/extensionApiVersion';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {validateManifest, type ManifestCheckResult} from '@/extensions/manifest/validateManifest';

// Versions provided by this MetaConfigurator build.

export interface HostVersions {
  // the extension API versions this build can run, the newest last
  metaConfiguratorApi: readonly string[];
  vue: string;
}

export const CURRENT_HOST_VERSIONS: HostVersions = {
  metaConfiguratorApi: SUPPORTED_EXTENSION_API_VERSIONS,
  vue: vueVersion,
};

// Checks whether an extension can run in this MetaConfigurator
// one of the supported extension API versions and the Vue version must be in the ranges the
// manifest declares

export function checkCompatibility(
  manifest: Pick<ExtensionManifest, 'engines'>,
  host: HostVersions = CURRENT_HOST_VERSIONS
): string[] {
  const errors: string[] = [];
  const {metaConfiguratorApi, vue} = manifest.engines;

  if (!host.metaConfiguratorApi.some(version => satisfies(version, metaConfiguratorApi))) {
    errors.push(
      `The extension needs extension API ${metaConfiguratorApi}, ` +
        `but this MetaConfigurator supports ${host.metaConfiguratorApi.join(', ')}.`
    );
  }
  if (!satisfies(host.vue, vue)) {
    errors.push(`The extension needs Vue ${vue}, but this MetaConfigurator uses Vue ${host.vue}.`);
  }
  return errors;
}

// Runs both manifest checks in the order then compatibility
// Compatibility is only checked for a structurally valid manifest
// Used by the extension manager on install and again on every page load

export function checkManifest(
  manifest: unknown,
  host: HostVersions = CURRENT_HOST_VERSIONS
): ManifestCheckResult {
  const structureResult = validateManifest(manifest);
  if (!structureResult.valid) {
    return structureResult;
  }
  const compatibilityErrors = checkCompatibility(structureResult.manifest, host);
  if (compatibilityErrors.length > 0) {
    return {valid: false, errors: compatibilityErrors};
  }
  return structureResult;
}
