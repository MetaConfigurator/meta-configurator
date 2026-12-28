import {expect, test, type Page} from '@playwright/test';
import {closeExtensions, FakeMarketplace, openExtensions, startApp} from './fakeMarketplace';

const ID = 'api_demo';

// An extension written for API 0.2: Vue comes from MetaConfigurator, the panel gets "api"
const CODE = `export default function ({vue}) {
  const {computed, h, ref} = vue;
  const panel = {
    props: ['api'],
    setup(props) {
      const api = props.api;
      const name = computed(() => api.data.get(['name']) ?? 'none');
      const visits = (api.storage.get('visits') ?? 0) + 1;
      api.storage.set('visits', visits);
      const broken = ref(false);
      return () => {
        if (broken.value) {
          api.schema.get(); // not allowed: the manifest has no schema:read
        }
        return h('div', {'data-testid': 'api-demo'}, [
          h('p', 'Name: ' + name.value),
          h('p', 'Visits: ' + visits),
          h('button', {onClick: () => {
            api.data.set(['name'], 'Set by extension');
            api.notify({summary: 'Name changed', severity: 'success'});
          }}, 'Set name'),
          h('button', {onClick: () => (broken.value = true)}, 'Read schema'),
        ]);
      };
    },
  };
  return {panels: {main: panel}};
}`;

function publish(marketplace: FakeMarketplace) {
  marketplace.publish(
    {
      id: ID,
      name: 'API Demo',
      version: '1.0.0',
      engines: {metaConfiguratorApi: '^0.2.0', vue: '^3.5.0'},
      permissions: ['data:read', 'data:write', 'storage', 'notifications'],
      panels: [{id: 'main', label: 'API Demo', icon: 'pi pi-bolt', modes: ['dataEditor']}],
    },
    CODE
  );
}

async function showPanel(page: Page) {
  await page.locator('button:has(.pi-bolt)').click();
  await expect(page.getByTestId('api-demo')).toBeVisible();
}

test('an extension panel works with the document through the Panel API', async ({page}) => {
  const marketplace = new FakeMarketplace();
  publish(marketplace);
  await marketplace.serve(page);
  await startApp(page);

  // the user sees the permissions before anything is installed
  await openExtensions(page, ID);
  await page.getByTestId(`marketplace-${ID}`).getByRole('button', {name: 'Install'}).click();
  const confirmation = page.getByTestId('extension-confirm-dialog');
  await expect(confirmation.getByTestId('extension-permissions')).toContainText(
    'Change the document you are editing'
  );
  await expect(confirmation.getByTestId('extension-permissions').locator('li')).toHaveCount(4);
  await page.getByTestId('extension-confirm-install').click();
  await expect(page.getByText('API Demo 1.0.0 is installed')).toBeVisible();
  await closeExtensions(page);

  // reading and changing the document; the panel follows the change
  await showPanel(page);
  const panel = page.getByTestId('api-demo');
  await expect(panel).toContainText('Name: none');
  await expect(panel).toContainText('Visits: 1');
  await panel.getByRole('button', {name: 'Set name'}).click();
  await expect(panel).toContainText('Name: Set by extension');
  await expect(page.locator('.ace_content').first()).toContainText('Set by extension');
  await expect(page.getByText('API Demo: Name changed')).toBeVisible();

  // api.storage keeps its data across page loads; the open panel is part of the saved layout
  await startApp(page);
  await expect(page.getByTestId('api-demo')).toContainText('Visits: 2');

  // a call without permission stops only this panel; MetaConfigurator keeps working
  await page.getByTestId('api-demo').getByRole('button', {name: 'Read schema'}).click();
  const error = page.getByTestId('extension-panel-error');
  await expect(error).toContainText('needs the permission "schema:read" for api.schema.get()');
  await openExtensions(page, ID);
  await page.getByRole('tab', {name: /Installed/}).click();
  await expect(page.getByTestId(`installed-${ID}`)).toContainText(
    'Permissions: data:read, data:write, storage, notifications'
  );
  await expect(page.getByTestId(`installed-${ID}`)).toContainText('needs the permission');
});
