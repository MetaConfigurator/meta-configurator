import type {Component} from 'vue';
import {fetchExternalContent} from '@/utility/fetchExternalContent';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {isObject} from '@/extensions/storage/installedExtensions';
import {sha256Hex} from '@/extensions/manager/hashCode';

// What the JavaScript module of an extension must export as default:
// export default {panels: {<panelId>: <Vue component>}}
export interface ExtensionModule {
  panels: Record<string, Component>;
}

// URL of the extension code: "main" resolved relative to the manifest URL
export function getCodeUrl(manifestUrl: string, main: string): string {
  return new URL(main, manifestUrl).href;
}

// Downloads the code, imports it and checks that it provides every panel of the manifest.
// Code of a marketplace extension is only imported if it has the expected hash.
export async function loadExtensionModule(
  manifestUrl: string,
  manifest: ExtensionManifest,
  codeSha256?: string
): Promise<ExtensionModule> {
  const code = await downloadFile(getCodeUrl(manifestUrl, manifest.main), codeSha256);
  return checkExtensionModule(await importCode(code), manifest);
}

// Downloads a file as raw bytes. If a hash is given, a file with another hash is refused.
export async function downloadFile(
  url: string,
  expectedSha256?: string
): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetchExternalContent(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}, url: ${url}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (expectedSha256 !== undefined && sha256Hex(bytes) !== expectedSha256) {
    throw new Error(
      `The file differs from the one published in the marketplace and is not used, url: ${url}`
    );
  }
  return bytes;
}

// Imports JavaScript code through a Blob URL, so it works with any host that allows CORS
export async function importCode(code: BlobPart): Promise<unknown> {
  const url = URL.createObjectURL(new Blob([code], {type: 'text/javascript'}));
  try {
    return await import(/* @vite-ignore */ url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function checkExtensionModule(
  module: unknown,
  manifest: ExtensionManifest
): ExtensionModule {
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
