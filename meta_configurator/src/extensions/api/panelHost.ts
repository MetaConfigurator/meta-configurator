import {
  getDataForMode,
  getSchemaForMode,
  getSessionForMode,
  getValidationForMode,
} from '@/data/useDataLink';
import {SessionMode} from '@/store/sessionMode';
import {useSettings} from '@/settings/useSettings';
import {toastService} from '@/utility/toastService';
import {jsonPointerToPathTyped} from '@/utility/pathUtils';
import type {ExtensionManifest, ExtensionPanelMode} from '@/extensions/manifest/extensionManifest';
import {getExtensionSettingsDefaults} from '@/extensions/settings/extensionSettings';
import {createExtensionStorage, type ExtensionStorage} from '@/extensions/storage/extensionStorage';
import type {HostDocument, PanelHost} from '@/extensions/api/panelApi';

const NOTIFICATION_LIFE_MS = 5000;

// Connects the Panel API of one panel to MetaConfigurator's documents in the panel's mode.
// Everything is looked up when it is used, not when the panel is created.
export function createPanelHost(manifest: ExtensionManifest, mode: ExtensionPanelMode): PanelHost {
  const sessionMode = mode as SessionMode;
  let storage: ExtensionStorage | undefined;

  const data: HostDocument = {
    read: () => getDataForMode(sessionMode).data.value,
    source: () => getDataForMode(sessionMode).shallowDataRef,
    writer: {
      setAt: (path, value) => getDataForMode(sessionMode).setDataAt(path, value),
      removeAt: path => getDataForMode(sessionMode).removeDataAt(path),
    },
  };

  const schema: HostDocument = {
    read: () => getSchemaForMode(sessionMode).schemaRaw.value,
    source: () => getSchemaForMode(sessionMode).schemaRaw,
    // only the schema of the data editor is a document the user edits; the meta schema and the
    // settings schema are built by MetaConfigurator
    ...(sessionMode === SessionMode.DataEditor && {
      writer: {
        setAt: (path, value) => getDataForMode(SessionMode.SchemaEditor).setDataAt(path, value),
        removeAt: path => getDataForMode(SessionMode.SchemaEditor).removeDataAt(path),
      },
    }),
  };

  return {
    data,
    schema,
    selection: {
      read: () => getSessionForMode(sessionMode).currentSelectedElement.value,
      write: path => getSessionForMode(sessionMode).updateCurrentSelectedElement(path),
      source: () => getSessionForMode(sessionMode).currentSelectedElement,
    },
    validation: {
      read: () =>
        getValidationForMode(sessionMode).currentValidationResult.value.errors.map(error => ({
          path: jsonPointerToPathTyped(error.instancePath),
          message: error.message ?? '',
          keyword: error.keyword,
        })),
      source: () => getValidationForMode(sessionMode).currentValidationResult,
    },
    settings: {
      read: () => ({
        ...getExtensionSettingsDefaults(manifest),
        ...(useSettings().value.extensions?.[manifest.id] ?? {}),
      }),
      source: () => useSettings(),
    },
    storage: () => (storage ??= createExtensionStorage(manifest.id)),
    notify: ({summary, detail, severity}) =>
      toastService.add({summary, detail, severity, life: NOTIFICATION_LIFE_MS}),
  };
}
