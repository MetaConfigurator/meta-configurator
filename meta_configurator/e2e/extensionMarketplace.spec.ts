import {expect, test, type Page} from '@playwright/test';
import {
  closeExtensions,
  FakeMarketplace,
  openExtensions as openExtensionsDialog,
  startApp,
} from './fakeMarketplace';

// an extension written for API 0.1: it must keep working with API 0.2
const ID = 'background_demo';

const openExtensions = (page: Page) => openExtensionsDialog(page, ID);

function code(color: string): string {
  return `export default {panels: {main: {
    props: ['sessionMode'],
    render: () => '',
    mounted() {
      this.box = document.createElement('div');
      this.box.textContent = 'Demo panel ${color}';
      this.$el.after(this.box);
    },
    unmounted() { this.box.remove(); },
  }}};`;
}

function publish(marketplace: FakeMarketplace, version: string, color: string) {
  marketplace.publish(
    {
      id: ID,
      name: 'Background Demo',
      version,
      engines: {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'},
      permissions: [],
      panels: [{id: 'main', label: 'Demo', icon: 'pi pi-palette', modes: ['dataEditor']}],
    },
    code(color)
  );
}

async function showPanel(page: Page) {
  await page.locator('button:has(.pi-palette)').click();
}

test('the same version always has the same code; new code needs an update', async ({page}) => {
  const marketplace = new FakeMarketplace();
  publish(marketplace, '1.0.0', 'yellow');
  await marketplace.serve(page);

  await startApp(page);
  await openExtensions(page);
  await page.getByTestId(`marketplace-${ID}`).getByRole('button', {name: 'Install'}).click();
  await expect(page.getByText('Background Demo 1.0.0 is installed')).toBeVisible();
  await closeExtensions(page);
  await showPanel(page);
  await expect(page.getByText('Demo panel yellow')).toBeVisible();

  // the code of 1.0.0 is changed on the server without a new version: it is not run
  const yellow = marketplace.files[`extensions/${ID}/1.0.0/index.js`]!;
  marketplace.files[`extensions/${ID}/1.0.0/index.js`] = code('blue');
  await startApp(page);
  await showPanel(page);
  await openExtensions(page);
  await page.getByRole('tab', {name: /Installed/}).click();
  await expect(page.getByTestId(`installed-${ID}`)).toContainText('differs from the one published');
  await expect(page.getByText('Demo panel blue')).toHaveCount(0);

  // 1.0.1 is published: the user keeps yellow until the update is installed
  marketplace.files[`extensions/${ID}/1.0.0/index.js`] = yellow;
  publish(marketplace, '1.0.1', 'blue');
  await startApp(page);
  await showPanel(page);
  await expect(page.getByText('Demo panel yellow')).toBeVisible();
  await openExtensions(page);
  await page.getByRole('tab', {name: /Updates \(1\)/}).click();
  await page.getByRole('button', {name: 'Update to 1.0.1'}).click();
  await expect(page.getByText('Demo panel blue')).toBeVisible();
  await expect(page.getByText('Demo panel yellow')).toHaveCount(0);

  // 1.0.0 can still be installed and is still yellow
  await page.getByRole('tab', {name: 'Browse'}).click();
  await page.getByTestId(`marketplace-${ID}`).getByRole('combobox').click();
  await page.getByRole('option', {name: '1.0.0'}).click();
  await page.getByTestId(`marketplace-${ID}`).getByRole('button', {name: 'Install'}).click();
  await expect(page.getByTestId('extension-confirm-dialog')).toContainText(
    'It needs no permissions.'
  );
  await page.getByTestId('extension-confirm-install').click();
  await expect(page.getByText('Demo panel yellow')).toBeVisible();

  // removing the extension also removes its panel
  await page.getByRole('tab', {name: /Installed/}).click();
  await page.getByTestId(`installed-${ID}`).getByRole('button', {name: 'Remove'}).click();
  await page.getByRole('button', {name: 'Yes'}).click();
  await expect(page.getByText('No extensions are installed.')).toBeVisible();
  await expect(page.getByText('Demo panel yellow')).toHaveCount(0);
});
