import type {Component} from 'vue';
import {fetchExternalContentText} from '@/utility/fetchExternalContent';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {isObject} from '@/extensions/storage/installedExtensions';

// What the JavaScript module of an extension must export as default:
// export default {panels: {<panelId>: <Vue component>}}
export interface ExtensionModule {
  panels: Record<string, Component>;
}

// URL of the extension code: "main" resolved relative to the manifest URL
export function getCodeUrl(manifestUrl: string, main: string): string {
  return new URL(main, manifestUrl).href;
}

// Downloads the code, imports it and checks that it provides every panel of the manifest
export async function loadExtensionModule(
  manifestUrl: string,
  manifest: ExtensionManifest
): Promise<ExtensionModule> {
  const code = await fetchExternalContentText(getCodeUrl(manifestUrl, manifest.main));
  return checkExtensionModule(await importCode(code), manifest);
}

// Imports JavaScript code through a Blob URL, so it works with any host that allows CORS
export async function importCode(code: string): Promise<unknown> {
  const url = URL.createObjectURL(new Blob([code], {type: 'text/javascript'}));
  try {
    return await import(/* @vite-ignore */ url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function checkExtensionModule(module: unknown, manifest: ExtensionManifest): ExtensionModule {
  const definition = isObject(module) ? module.default : undefined;
  if (!isObject(definition) || !isObject(definition.panels)) {
    throw new Error(
      `The extension "${manifest.id}" must have a default export of the form {panels: {...}}.`
    );
  }
  for (const panel of manifest.panels) {
    const component = definition.panels[panel.id];
    if (!isObject(component) && typeof component !== 'function') {
      throw new Error(`The extension "${manifest.id}" does not provide the panel "${panel.id}".`);
    }
  }
  return definition as ExtensionModule;
}
