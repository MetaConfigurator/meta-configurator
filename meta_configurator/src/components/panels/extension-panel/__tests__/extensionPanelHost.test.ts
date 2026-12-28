import {afterEach, describe, expect, it, vi} from 'vitest';
import {flushPromises, mount} from '@vue/test-utils';
import {defineComponent, h, nextTick, ref, type EffectScope} from 'vue';
import ExtensionPanelHost from '@/components/panels/extension-panel/ExtensionPanelHost.vue';
import {SessionMode} from '@/store/sessionMode';
import type {PanelApi} from '@/extensions/api/panelApi';

// the host only passes the api on, so a marker object is enough here
const fakeApi = {extensionId: 'demo'} as unknown as PanelApi;

function mountHost(component: any, options: Record<string, unknown> = {}) {
  const createApi = vi.fn(() => fakeApi);
  const reportProblem = vi.fn();
  const loadComponent = vi.fn(async () => component);
  const wrapper = mount(ExtensionPanelHost, {
    props: {
      sessionMode: SessionMode.SchemaEditor,
      extensionName: 'Demo',
      loadComponent,
      createApi,
      reportProblem,
      ...options,
    },
  });
  return {wrapper, createApi, reportProblem, loadComponent};
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ExtensionPanelHost', () => {
  it('shows a loading text, then the panel with its api and mode', async () => {
    const panel = {
      props: ['api', 'sessionMode'],
      render(this: any) {
        return h('div', `${this.api.extensionId} in ${this.sessionMode}`);
      },
    };
    const {wrapper, createApi} = mountHost(panel);
    expect(wrapper.text()).toBe('Loading Demo...');

    await flushPromises();

    expect(wrapper.text()).toBe('demo in schemaEditor');
    expect(createApi).toHaveBeenCalledWith('schemaEditor', expect.anything());
  });

  it('passes only the props a panel declares, so nothing ends up as an HTML attribute', async () => {
    const {wrapper} = mountHost({render: () => h('div', {class: 'old-panel'}, 'API 0.1 panel')});
    await flushPromises();
    const element = wrapper.find('.old-panel');
    expect(element.text()).toBe('API 0.1 panel');
    expect(element.attributes('api')).toBeUndefined();
  });

  it('shows the load error inside the panel; "Try again" loads again', async () => {
    const loadComponent = vi
      .fn()
      .mockRejectedValueOnce(new Error('HTTP 404'))
      .mockResolvedValue({render: () => h('div', 'loaded')});
    const {wrapper, reportProblem} = mountHost(undefined, {loadComponent});
    await flushPromises();

    expect(wrapper.find('[data-testid="extension-panel-error"]').text()).toContain(
      'Could not load the extension: HTTP 404'
    );
    // the loader records load problems itself
    expect(reportProblem).not.toHaveBeenCalled();

    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toBe('loaded');
  });

  it('keeps an error of the panel inside the panel and reports it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const appErrorHandler = vi.fn();
    const broken = ref(false);
    const panel = {
      render: () => {
        if (broken.value) {
          throw new Error('the panel broke');
        }
        return h('div', 'working');
      },
    };
    const {wrapper, reportProblem} = mountHost(panel);
    wrapper.vm.$.appContext.config.errorHandler = appErrorHandler;
    await flushPromises();
    expect(wrapper.text()).toBe('working');

    broken.value = true;
    await flushPromises();

    const message = 'The panel stopped because of an error: the panel broke';
    expect(wrapper.find('[data-testid="extension-panel-error"]').text()).toContain(message);
    expect(reportProblem).toHaveBeenCalledWith(message);
    expect(appErrorHandler).not.toHaveBeenCalled();

    broken.value = false;
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toBe('working');
  });

  it('also catches errors in event handlers of the panel', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const panel = defineComponent({
      setup: () => () =>
        h(
          'button',
          {
            onClick: () => {
              throw new Error('click failed');
            },
          },
          'Do it'
        ),
    });
    const {wrapper, reportProblem} = mountHost(panel);
    await flushPromises();

    await wrapper.find('button').trigger('click');
    await nextTick();

    expect(reportProblem).toHaveBeenCalledWith(
      'The panel stopped because of an error: click failed'
    );
  });

  it('stops the watchers of the panel when it is closed', async () => {
    let scope: EffectScope | undefined;
    const createApi = (_mode: string, panelScope: EffectScope) => {
      scope = panelScope;
      return fakeApi;
    };
    const {wrapper} = mountHost({render: () => h('div')}, {createApi});
    await flushPromises();
    expect(scope!.active).toBe(true);

    wrapper.unmount();

    expect(scope!.active).toBe(false);
  });
});
