
export const EXTENSION_ID_PATTERN = '[a-z0-9][a-z0-9._-]*';

export const EXTENSION_PANEL_TYPE_PATTERN = `ext:${EXTENSION_ID_PATTERN}/${EXTENSION_ID_PATTERN}`;

const EXTENSION_PANEL_TYPE_REGEX = new RegExp(`^${EXTENSION_PANEL_TYPE_PATTERN}$`);


//  Checks whether the given panel type name belongs to an extension panel.

export function isExtensionPanelType(panelType: unknown): panelType is string {
  return typeof panelType === 'string' && EXTENSION_PANEL_TYPE_REGEX.test(panelType);
}


//  Splits an extension panel type name into the extension id and the panel id.

export function parseExtensionPanelType(
  panelType: string
): {extensionId: string; panelId: string} | undefined {
  if (!isExtensionPanelType(panelType)) {
    return undefined;
  }
  const [extensionId, panelId] = panelType.slice('ext:'.length).split('/');
  return {extensionId: extensionId!, panelId: panelId!};
}
