import {describe, expect, it} from 'vitest';
import {defineComponent} from 'vue';
import {buildPanelProps} from '@/components/panels/panelProps';
import {SessionMode} from '@/store/sessionMode';
import MissingExtensionPanel from '@/components/panels/missing-extension/MissingExtensionPanel.vue';

describe('buildPanelProps', () => {
  it('passes the panel type to panels that declare it', () => {
    expect(
      buildPanelProps(MissingExtensionPanel, SessionMode.DataEditor, 'ext:demo/viewer')
    ).toEqual({sessionMode: SessionMode.DataEditor, panelType: 'ext:demo/viewer'});

    const arrayPropsPanel = defineComponent({props: ['sessionMode', 'panelType']});
    expect(buildPanelProps(arrayPropsPanel, SessionMode.DataEditor, 'ext:demo/viewer')).toEqual({
      sessionMode: SessionMode.DataEditor,
      panelType: 'ext:demo/viewer',
    });
  });

  it('passes only the session mode to panels that do not declare the panel type', () => {
    const builtInPanel = defineComponent({props: {sessionMode: {type: String, required: true}}});
    expect(buildPanelProps(builtInPanel, SessionMode.SchemaEditor, 'guiEditor')).toEqual({
      sessionMode: SessionMode.SchemaEditor,
    });
    expect(buildPanelProps(undefined, SessionMode.SchemaEditor, 'guiEditor')).toEqual({
      sessionMode: SessionMode.SchemaEditor,
    });
  });
});
