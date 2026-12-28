import type {SessionMode} from '@/store/sessionMode';

export function buildPanelProps(
  component: any,
  sessionMode: SessionMode,
  panelType: string
): Record<string, unknown> {
  const props: Record<string, unknown> = {sessionMode};
  if (componentDeclaresProp(component, 'panelType')) {
    props.panelType = panelType;
  }
  return props;
}

export function componentDeclaresProp(component: any, propName: string): boolean {
  const declaredProps = component?.props;
  if (Array.isArray(declaredProps)) {
    return declaredProps.includes(propName);
  }
  return declaredProps !== null && typeof declaredProps === 'object' && propName in declaredProps;
}
