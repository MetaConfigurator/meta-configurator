import type {ExtensionPermission} from '@/extensions/manifest/extensionManifest';

// What each permission allows, in the words shown to the user before installing an extension
export const PERMISSION_DESCRIPTIONS: Record<ExtensionPermission, string> = {
  'data:read': 'Read the document you are editing',
  'data:write': 'Change the document you are editing',
  'schema:read': 'Read the schema',
  'schema:write': 'Change the schema',
  'selection:read': 'See which element you have selected',
  'selection:write': 'Select elements in the editor',
  'validation:read': 'Read the validation errors',
  storage: 'Store its own data in this browser',
  notifications: 'Show notifications',
};

// Permissions of the new manifest that the installed version did not have
export function findNewPermissions(
  permissions: readonly ExtensionPermission[],
  installedPermissions: readonly ExtensionPermission[] = []
): ExtensionPermission[] {
  return permissions.filter(permission => !installedPermissions.includes(permission));
}
