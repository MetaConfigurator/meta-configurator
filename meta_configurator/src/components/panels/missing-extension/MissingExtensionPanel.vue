<script setup lang="ts">
import {computed} from 'vue';
import type {SessionMode} from '@/store/sessionMode';
import {parseExtensionPanelType} from '@/extensions/extensionPanelType';

const props = defineProps<{
  sessionMode: SessionMode;
  panelType: string;
}>();

const ids = computed(() => parseExtensionPanelType(props.panelType));
</script>

<template>
  <div class="p-5 h-full flex flex-col items-center justify-center text-center gap-2">
    <i class="pi pi-exclamation-triangle text-2xl text-orange-500" />
    <p class="font-semibold">Extension not installed</p>
    <p v-if="ids" class="text-sm text-gray-600">
      The panel <code>{{ ids.panelId }}</code> of the extension
      <code>{{ ids.extensionId }}</code> is part of this layout, but the extension is not installed.
    </p>
    <p v-else class="text-sm text-gray-600">
      The panel <code>{{ props.panelType }}</code> is not available.
    </p>
  </div>
</template>
