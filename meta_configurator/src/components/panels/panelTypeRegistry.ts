import {shallowReactive} from 'vue';
import type {PanelTypeDefinition} from '@/components/panels/panelTypeDefinition';
import {SessionMode} from '@/store/sessionMode';
import {isExtensionPanelType} from '@/extensions/extensionPanelType';
import MissingExtensionPanel from '@/components/panels/missing-extension/MissingExtensionPanel.vue';

/**
 * The panel type registry serves as a central place to register and retrieve panel types,
 * which contain the required information to load a panel type and which modes can use a certain panel type.
 *
 * @see DataFormatDefinition
 */
export class PanelTypeRegistry {

  private readonly types: Map<string, PanelTypeDefinition> = shallowReactive(new Map());

  public registerPanelType(name: string, definition: PanelTypeDefinition): void {
    this.types.set(name, definition);
  }

  public unregisterPanelType(name: string): boolean {
    return this.types.delete(name);
  }

  /**
   * Returns the panel type definition for the given panel type name.
   * @param name the name of the panel type
   * @return the panel type definition. If the panel type is not registered, a placeholder is returned
   */
  public getPanelTypeDefinition(name: string): PanelTypeDefinition {
    const type = this.types.get(name);
    if (type !== undefined) {
      return type;
    }
    if (isExtensionPanelType(name)) {
      return missingExtensionPanelDefinition(name);
    }
    return this.types.get('textEditor')!; // we use textEditor as fallback to avoid errors
  }

  public getPanelTypeNames(): string[] {
    return Array.from(this.types.keys());
  }
}

function missingExtensionPanelDefinition(name: string): PanelTypeDefinition {
  return {
    getComponent: () => MissingExtensionPanel,
    supportedModes: [SessionMode.DataEditor, SessionMode.SchemaEditor, SessionMode.Settings],
    label: 'Missing extension',
    icon: '',
    name: name,
  };
}

/**
 * The global panel type definition registry.
 * This is used to register and retrieve data formats.
 */
export const panelTypeRegistry = new PanelTypeRegistry();
