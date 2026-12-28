// Version of the extension API that this MetaConfigurator build provides.
// Extensions declare the range they need in their manifest (engines.metaConfiguratorApi, e.g. '^0.2.0').

// Increase it following semantic versioning when the Panel API changes:
// - patch: bug fixes only
// - minor: new, backwards compatible functions
// - major: breaking changes (while below 1.0.0, a minor increase counts as breaking)
// 0.2.0 added the Panel API ("api" prop), the default export function and the permission checks.
export const EXTENSION_API_VERSION = '0.2.0';

// Every API version this build can still run. Extensions written for an older version keep
// working as long as it is listed here; a version is only removed with a breaking change.
// 0.1.0 extensions run unchanged: they ignore the "api" prop and export the {panels} object.
export const SUPPORTED_EXTENSION_API_VERSIONS: readonly string[] = ['0.1.0', EXTENSION_API_VERSION];
