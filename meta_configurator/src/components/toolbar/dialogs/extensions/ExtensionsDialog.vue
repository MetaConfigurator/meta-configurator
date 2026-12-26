<!--
Dialog to browse the extension marketplace and to manage the installed extensions.
-->
<script setup lang="ts">
import {computed, ref} from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import Tag from 'primevue/tag';
import ToggleSwitch from 'primevue/toggleswitch';
import {confirmationService} from '@/utility/confirmationService';
import {
  disableExtension,
  enableExtension,
  extensionProblems,
  getInstalledExtension,
  installedExtensions,
  installExtension,
  installFromMarketplace,
  removeExtension,
  type InstallResult,
} from '@/extensions/manager/extensionManager';
import {
  fetchMarketplaceIndex,
  findNewestVersion,
  findUpdate,
  findWithdrawnReason,
  isInstallable,
  type MarketplaceExtension,
  type MarketplaceVersion,
} from '@/extensions/marketplace/marketplaceIndex';
import type {ExtensionManifest} from '@/extensions/manifest/extensionManifest';

const visible = ref(false);
const activeTab = ref('browse');

const marketplace = ref<MarketplaceExtension[]>([]);
const isLoadingMarketplace = ref(false);
const marketplaceError = ref('');

const searchText = ref('');
// versions the user picked in the Browse tab, by extension id
const pickedVersions = ref<Record<string, string>>({});
const manifestUrl = ref('');

const isInstalling = ref(false);
const errors = ref<string[]>([]);
const successMessage = ref('');

const installedList = computed(() =>
  Object.values(installedExtensions.value).sort((a, b) =>
    a.manifest.name.localeCompare(b.manifest.name)
  )
);

const foundExtensions = computed(() => {
  const text = searchText.value.trim().toLowerCase();
  return marketplace.value.filter(extension =>
    [extension.id, extension.name, extension.description ?? ''].some(value =>
      value.toLowerCase().includes(text)
    )
  );
});

const updates = computed(() =>
  installedList.value.flatMap(installed => {
    const version = findUpdate(installed, marketplace.value);
    return version ? [{installed, version}] : [];
  })
);

function show() {
  clearMessages();
  visible.value = true;
  loadMarketplace();
}

async function loadMarketplace() {
  isLoadingMarketplace.value = true;
  marketplaceError.value = '';
  try {
    marketplace.value = await fetchMarketplaceIndex();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    marketplaceError.value = `The marketplace could not be loaded: ${reason}`;
  } finally {
    isLoadingMarketplace.value = false;
  }
}

function getSelectedVersion(extension: MarketplaceExtension): MarketplaceVersion {
  const picked = extension.versions.find(
    ({version}) => version === pickedVersions.value[extension.id]
  );
  return picked ?? findNewestVersion(extension) ?? extension.versions[0]!;
}

function getVersionOptions(extension: MarketplaceExtension) {
  return extension.versions.map(version => ({
    label: version.withdrawn !== undefined ? `${version.version} (withdrawn)` : version.version,
    value: version.version,
    disabled: !isInstallable(version),
  }));
}

function isSelectedVersionInstalled(extension: MarketplaceExtension): boolean {
  const installed = getInstalledExtension(extension.id);
  return (
    installed?.codeSha256 !== undefined &&
    installed.manifest.version === getSelectedVersion(extension).version
  );
}

function getInstalledLabel(extension: MarketplaceExtension): string {
  const installed = getInstalledExtension(extension.id);
  if (!installed) {
    return '';
  }
  const source = installed.codeSha256 === undefined ? ' from URL' : '';
  return `Installed${source}: ${installed.manifest.version}`;
}

async function install(action: () => Promise<InstallResult>): Promise<boolean> {
  clearMessages();
  isInstalling.value = true;
  try {
    const result = await action();
    if (result.status === 'failed') {
      errors.value = result.errors;
    } else if (result.status === 'installed') {
      const {name, version} = result.manifest;
      successMessage.value = `${name} ${version} is installed. Open its panel with the button in the toolbar.`;
      return true;
    }
    return false;
  } finally {
    isInstalling.value = false;
  }
}

function installSelectedVersion(extension: MarketplaceExtension) {
  return install(() =>
    installFromMarketplace(extension.id, getSelectedVersion(extension), confirmReplace)
  );
}

function update(extensionId: string, version: MarketplaceVersion) {
  return install(() => installFromMarketplace(extensionId, version, async () => true));
}

async function installFromUrl() {
  if (await install(() => installExtension(manifestUrl.value.trim(), confirmReplace))) {
    manifestUrl.value = '';
  }
}

function confirmReplace(manifest: ExtensionManifest): Promise<boolean> {
  const installedVersion = getInstalledExtension(manifest.id)?.manifest.version;
  return confirm(
    'Replace extension',
    `"${manifest.name}" is already installed (${installedVersion}). ` +
      `Replace it with version ${manifest.version}?`
  );
}

function setEnabled(extensionId: string, enabled: boolean) {
  clearMessages();
  if (enabled) {
    enableExtension(extensionId);
  } else {
    disableExtension(extensionId);
  }
}

async function remove(manifest: ExtensionManifest) {
  clearMessages();
  const confirmed = await confirm(
    'Remove extension',
    `Remove "${manifest.name}" together with its settings and stored data?`
  );
  if (confirmed) {
    removeExtension(manifest.id);
  }
}

function confirm(header: string, message: string): Promise<boolean> {
  return new Promise(resolve => {
    confirmationService.require({
      header,
      message,
      icon: 'pi pi-exclamation-triangle',
      accept: () => resolve(true),
      reject: () => resolve(false),
      onHide: () => resolve(false),
    });
  });
}

function clearMessages() {
  errors.value = [];
  successMessage.value = '';
}

defineExpose({show});
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Extensions"
    modal
    :style="{width: '48rem', maxWidth: '95vw'}"
    data-testid="extensions-dialog">
    <Message v-for="error in errors" :key="error" severity="error" class="mb-2">{{
      error
    }}</Message>
    <Message v-if="successMessage" severity="success" class="mb-2">{{ successMessage }}</Message>
    <Message v-if="marketplaceError" severity="warn" class="mb-2">
      {{ marketplaceError }}
      <Button label="Try again" link size="small" @click="loadMarketplace" />
    </Message>

    <Tabs v-model:value="activeTab">
      <TabList>
        <Tab value="browse">Browse</Tab>
        <Tab value="installed">Installed ({{ installedList.length }})</Tab>
        <Tab value="updates">Updates ({{ updates.length }})</Tab>
      </TabList>

      <TabPanels>
        <TabPanel value="browse">
          <InputText
            v-model="searchText"
            placeholder="Search extensions"
            aria-label="Search extensions"
            class="w-full mb-2" />

          <p v-if="isLoadingMarketplace" class="hint">Loading the marketplace...</p>
          <p v-else-if="foundExtensions.length === 0 && !marketplaceError" class="hint">
            No extensions found.
          </p>

          <div
            v-for="extension in foundExtensions"
            :key="extension.id"
            class="extension-row"
            :data-testid="`marketplace-${extension.id}`">
            <div class="flex-1 min-w-0">
              <p class="font-semibold">{{ extension.name }}</p>
              <p class="hint">{{ extension.description }}</p>
              <p v-if="getInstalledLabel(extension)" class="hint">
                {{ getInstalledLabel(extension) }}
              </p>
            </div>
            <Select
              :model-value="getSelectedVersion(extension).version"
              :options="getVersionOptions(extension)"
              option-label="label"
              option-value="value"
              option-disabled="disabled"
              size="small"
              :aria-label="`Version of ${extension.name}`"
              @update:model-value="version => (pickedVersions[extension.id] = version)" />
            <Button
              v-if="isInstallable(getSelectedVersion(extension))"
              :label="isSelectedVersionInstalled(extension) ? 'Installed' : 'Install'"
              size="small"
              :disabled="isInstalling || isSelectedVersionInstalled(extension)"
              @click="installSelectedVersion(extension)" />
            <Tag v-else severity="warn" value="Not available" />
          </div>

          <form class="mt-6" @submit.prevent="installFromUrl">
            <label for="extension-manifest-url" class="font-semibold">
              Install from URL <Tag severity="warn" value="Unverified" class="ml-1" />
            </label>
            <p class="hint">
              For developing extensions. The code behind a URL can change at any time without a new
              version. Only install extensions you trust.
            </p>
            <div class="flex gap-2 mt-1">
              <InputText
                id="extension-manifest-url"
                v-model="manifestUrl"
                placeholder="https://example.org/my-extension/manifest.json"
                class="flex-1" />
              <Button
                type="submit"
                label="Install from URL"
                severity="secondary"
                :disabled="isInstalling || manifestUrl.trim() === ''" />
            </div>
          </form>
        </TabPanel>

        <TabPanel value="installed">
          <p v-if="installedList.length === 0" class="hint">No extensions are installed.</p>
          <div
            v-for="installed in installedList"
            :key="installed.manifest.id"
            class="extension-row"
            :data-testid="`installed-${installed.manifest.id}`">
            <div class="flex-1 min-w-0">
              <p class="font-semibold">
                {{ installed.manifest.name }} {{ installed.manifest.version }}
                <Tag v-if="installed.codeSha256" severity="success" value="Marketplace" />
                <Tag v-else severity="warn" value="Unverified" />
              </p>
              <p class="hint">{{ installed.manifest.description }}</p>
              <p v-if="findWithdrawnReason(installed, marketplace) !== undefined" class="problem">
                This version was withdrawn: {{ findWithdrawnReason(installed, marketplace) }}
              </p>
              <p
                v-for="problem in extensionProblems[installed.manifest.id] ?? []"
                :key="problem"
                class="problem">
                {{ problem }}
              </p>
            </div>
            <ToggleSwitch
              :model-value="installed.enabled"
              :aria-label="`Enable ${installed.manifest.name}`"
              @update:model-value="enabled => setEnabled(installed.manifest.id, enabled)" />
            <Button
              label="Remove"
              size="small"
              severity="danger"
              text
              @click="remove(installed.manifest)" />
          </div>
        </TabPanel>

        <TabPanel value="updates">
          <p v-if="updates.length === 0" class="hint">
            No updates available. Extensions installed from a URL are not checked.
          </p>
          <div
            v-for="{installed, version} in updates"
            :key="installed.manifest.id"
            class="extension-row"
            :data-testid="`update-${installed.manifest.id}`">
            <div class="flex-1 min-w-0">
              <p class="font-semibold">{{ installed.manifest.name }}</p>
              <p class="hint">{{ installed.manifest.version }} → {{ version.version }}</p>
            </div>
            <Button
              :label="`Update to ${version.version}`"
              size="small"
              :disabled="isInstalling"
              @click="update(installed.manifest.id, version)" />
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </Dialog>
</template>

<style scoped>
.extension-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}

.hint {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.problem {
  font-size: 0.875rem;
  color: var(--p-orange-700);
  overflow-wrap: anywhere;
}
</style>
