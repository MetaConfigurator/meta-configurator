<!--
Shows the panel of an extension. It loads the extension's code, gives the panel its Panel API
(prop "api") and keeps errors of the panel inside the panel, so they do not break MetaConfigurator.
-->
<script setup lang="ts">
import {
  computed,
  effectScope,
  onErrorCaptured,
  onUnmounted,
  shallowRef,
  type Component,
  type EffectScope,
} from 'vue';
import Button from 'primevue/button';
import {SessionMode} from '@/store/sessionMode';
import {componentDeclaresProp} from '@/components/panels/panelProps';
import type {ExtensionPanelMode} from '@/extensions/manifest/extensionManifest';
import type {PanelApi} from '@/extensions/api/panelApi';

const props = defineProps<{
  sessionMode?: SessionMode;
  extensionName: string;
  loadComponent: () => Promise<Component>;
  createApi: (mode: ExtensionPanelMode, scope: EffectScope) => PanelApi;
  // called with errors of the running panel; errors while loading are reported by the loader
  reportProblem?: (message: string) => void;
}>();

type State =
  | {status: 'loading'}
  | {status: 'ready'; component: Component; api: PanelApi}
  | {status: 'failed'; message: string};

const state = shallowRef<State>({status: 'loading'});
const mode = computed(() => (props.sessionMode ?? SessionMode.DataEditor) as ExtensionPanelMode);
// watchers the extension started; stopped when the panel is closed or restarted
let scope: EffectScope | undefined;

async function start() {
  stopScope();
  state.value = {status: 'loading'};
  try {
    const component = await props.loadComponent();
    scope = effectScope(true);
    const api = props.createApi(mode.value, scope);
    state.value = {status: 'ready', component, api};
  } catch (error) {
    state.value = {status: 'failed', message: `Could not load the extension: ${message(error)}`};
  }
}

const panelProps = computed(() => {
  if (state.value.status !== 'ready') {
    return {};
  }
  const {component, api} = state.value;
  // functional components get all props; others only the props they declare
  const passAll = typeof component === 'function';
  const result: Record<string, unknown> = {};
  if (passAll || componentDeclaresProp(component, 'api')) {
    result.api = api;
  }
  if (passAll || componentDeclaresProp(component, 'sessionMode')) {
    result.sessionMode = mode.value;
  }
  return result;
});

onErrorCaptured(error => {
  const text = `The panel stopped because of an error: ${message(error)}`;
  console.error(`Error in the extension "${props.extensionName}":`, error);
  stopScope();
  state.value = {status: 'failed', message: text};
  props.reportProblem?.(text);
  // handled here: the error does not reach MetaConfigurator's error handler
  return false;
});

onUnmounted(stopScope);

function stopScope() {
  scope?.stop();
  scope = undefined;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

start();
</script>

<template>
  <div
    v-if="state.status === 'loading'"
    class="p-4 text-sm text-gray-500"
    data-testid="extension-panel-loading">
    Loading {{ props.extensionName }}...
  </div>
  <div
    v-else-if="state.status === 'failed'"
    class="p-5 h-full flex flex-col items-center justify-center text-center gap-2"
    data-testid="extension-panel-error">
    <i class="pi pi-exclamation-triangle text-2xl text-orange-500" />
    <p class="font-semibold">{{ props.extensionName }}</p>
    <p class="text-sm break-all">{{ state.message }}</p>
    <Button label="Try again" size="small" severity="secondary" @click="start" />
  </div>
  <component :is="state.component" v-else v-bind="panelProps" />
</template>
