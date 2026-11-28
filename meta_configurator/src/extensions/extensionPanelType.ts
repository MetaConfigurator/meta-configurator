export const EXTENSION_PANEL_TYPE_PATTERN = 'ext:[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*';

const EXTENSION_PANEL_TYPE_REGEX = new RegExp(`^${EXTENSION_PANEL_TYPE_PATTERN}$`);

/**
 * Checks whether the given panel type name belongs to an extension panel.
 * @param panelType the panel type name, e.g. 'ext:molecule-viewer/viewer'
 */
export function isExtensionPanelType(panelType: unknown): panelType is string {
  return typeof panelType === 'string' && EXTENSION_PANEL_TYPE_REGEX.test(panelType);
}

/**
 * Splits an extension panel type name into the extension id and the panel id.
 * @param panelType the panel type name, e.g. 'ext:molecule-viewer/viewer'
 * @return the ids, or undefined if the name is not a valid extension panel type
 */
export function parseExtensionPanelType(
  panelType: string
): {extensionId: string; panelId: string} | undefined {
  if (!isExtensionPanelType(panelType)) {
    return undefined;
  }
  const [extensionId, panelId] = panelType.slice('ext:'.length).split('/');
  return {extensionId: extensionId!, panelId: panelId!};
}
