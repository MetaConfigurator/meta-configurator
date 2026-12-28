import * as Vue from 'vue';
import type {Component} from 'vue';
import {fetchExternalContent} from '@/utility/fetchExternalContent';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';
import {isObject} from '@/extensions/storage/installedExtensions';
import {sha256Hex} from '@/extensions/manager/hashCode';
import {EXTENSION_API_VERSION} from '@/extensions/extensionApiVersion';

// What the JavaScript module of an extension exports as default, either
// - a function that gets the ExtensionContext and returns {panels: {...}} (API 0.2), or
// - the object {panels: {<panelId>: <Vue component>}} itself (API 0.1, still supported)
export interface ExtensionModule {
  panels: Record<string, Component>;
}

// What MetaConfigurator gives the default export function of an extension
export interface ExtensionContext {
  // MetaConfigurator's own Vue: extensions use it instead of bundling or importing Vue
  vue: typeof Vue;
  apiVersion: string;
}

export const EXTENSION_CONTEXT: ExtensionContext = Object.freeze({
  vue: Vue,
  apiVersion: EXTENSION_API_VERSION,
});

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
  manifest: ExtensionManifest,
  context: ExtensionContext = EXTENSION_CONTEXT
): ExtensionModule {
  let definition = isObject(module) ? module.default : undefined;
  if (typeof definition === 'function') {
    try {
      definition = definition(context);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`The default export function of "${manifest.id}" failed: ${reason}`);
    }
  }
  if (!isObject(definition) || !isObject(definition.panels)) {
    throw new Error(
      `The extension "${manifest.id}" must have a default export of the form {panels: {...}}, ` +
        'or a function that returns it.'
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
