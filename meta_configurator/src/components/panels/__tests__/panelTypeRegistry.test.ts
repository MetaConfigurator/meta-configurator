import {describe, expect, it} from 'vitest';
import {computed} from 'vue';
import {PanelTypeRegistry} from '@/components/panels/panelTypeRegistry';
import type {PanelTypeDefinition} from '@/components/panels/panelTypeDefinition';
import {SessionMode} from '@/store/sessionMode';
import MissingExtensionPanel from '@/components/panels/missing-extension/MissingExtensionPanel.vue';

function definition(name: string): PanelTypeDefinition {
  const component = {name: `${name}Component`};
  return {
    getComponent: () => component,
    supportedModes: [SessionMode.DataEditor],
    label: name,
    icon: 'pi pi-box',
    name,
  };
}

describe('PanelTypeRegistry', () => {
  it('unregisters panel types', () => {
    const registry = new PanelTypeRegistry();
    registry.registerPanelType('textEditor', definition('textEditor'));
    registry.registerPanelType('ext:demo/viewer', definition('ext:demo/viewer'));

    expect(registry.unregisterPanelType('ext:demo/viewer')).toBe(true);
    expect(registry.getPanelTypeNames()).toEqual(['textEditor']);
    // removing it a second time does nothing
    expect(registry.unregisterPanelType('ext:demo/viewer')).toBe(false);
  });

  it('returns a placeholder for panels of extensions that are not installed', () => {
    const registry = new PanelTypeRegistry();
    registry.registerPanelType('textEditor', definition('textEditor'));

    const missing = registry.getPanelTypeDefinition('ext:demo/viewer');
    expect(missing.getComponent()).toBe(MissingExtensionPanel);
    expect(missing.name).toBe('ext:demo/viewer');
    // the placeholder is not registered, so it never gets a toolbar button
    expect(registry.getPanelTypeNames()).toEqual(['textEditor']);
  });

  it('returns the registered definition of an installed extension panel', () => {
    const registry = new PanelTypeRegistry();
    const extensionPanel = definition('ext:demo/viewer');
    registry.registerPanelType('ext:demo/viewer', extensionPanel);

    expect(registry.getPanelTypeDefinition('ext:demo/viewer')).toBe(extensionPanel);
  });

  it('keeps the text editor fallback for unknown built-in panel types', () => {
    const registry = new PanelTypeRegistry();
    const textEditor = definition('textEditor');
    registry.registerPanelType('textEditor', textEditor);

    expect(registry.getPanelTypeDefinition('unknownPanel')).toBe(textEditor);
  });

  it('notifies readers when panel types are registered or unregistered', () => {
    const registry = new PanelTypeRegistry();
    // the toolbar reads the registry inside a computed, like this one
    const names = computed(() => registry.getPanelTypeNames());
    expect(names.value).toEqual([]);

    registry.registerPanelType('ext:demo/viewer', definition('ext:demo/viewer'));
    expect(names.value).toEqual(['ext:demo/viewer']);

    registry.unregisterPanelType('ext:demo/viewer');
    expect(names.value).toEqual([]);
  });
});
