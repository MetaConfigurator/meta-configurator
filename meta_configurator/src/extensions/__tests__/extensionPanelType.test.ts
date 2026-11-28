import {describe, expect, it} from 'vitest';
import {isExtensionPanelType, parseExtensionPanelType} from '@/extensions/extensionPanelType';

describe('extension panel type names', () => {
  it('recognizes valid extension panel types', () => {
    expect(isExtensionPanelType('ext:molecule-viewer/viewer')).toBe(true);
    expect(isExtensionPanelType('ext:precice.topology/graph_1')).toBe(true);
  });

  it('rejects built-in and malformed panel types', () => {
    for (const name of [
      'guiEditor',
      'ext:',
      'ext:no-panel',
      'ext:/panel',
      'ext:Upper/Case',
      'ext:a/b/c',
      ' ext:a/b',
      undefined,
      42,
    ]) {
      expect(isExtensionPanelType(name), String(name)).toBe(false);
    }
  });

  it('splits an extension panel type into extension id and panel id', () => {
    expect(parseExtensionPanelType('ext:molecule-viewer/viewer')).toEqual({
      extensionId: 'molecule-viewer',
      panelId: 'viewer',
    });
    expect(parseExtensionPanelType('guiEditor')).toBeUndefined();
  });
});
