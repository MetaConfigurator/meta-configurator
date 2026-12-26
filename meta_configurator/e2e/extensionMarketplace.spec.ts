import {createHash} from 'node:crypto';
import {expect, test, type Page} from '@playwright/test';
import {openApp} from '../../tests/shared/utils';

const ID = 'background_demo';

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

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

// A marketplace whose files are served by the test. `files` can be changed while the test runs.
class FakeMarketplace {
  files: Record<string, string> = {};
  private versions: object[] = [];

  publish(version: string, color: string) {
    const folder = `extensions/${ID}/${version}`;
    const engines = {metaConfiguratorApi: '^0.1.0', vue: '^3.5.0'};
    const manifest = JSON.stringify({
      id: ID,
      name: 'Background Demo',
      version,
      engines,
      main: 'index.js',
      permissions: [],
      panels: [{id: 'main', label: 'Demo', icon: 'pi pi-palette', modes: ['dataEditor']}],
    });
    this.files[`${folder}/manifest.json`] = manifest;
    this.files[`${folder}/index.js`] = code(color);
    this.versions.unshift({
      version,
      manifestPath: `${folder}/manifest.json`,
      manifestSha256: sha256(manifest),
      codeSha256: sha256(code(color)),
      publishedAt: '2026-12-21T10:00:00Z',
      engines,
    });
    this.files['index.json'] = JSON.stringify({
      schemaVersion: 1,
      extensions: [{id: ID, name: 'Background Demo', versions: this.versions}],
    });
  }

  async serve(page: Page) {
    await page.route('**/extension-marketplace/**', route => {
      const path = new URL(route.request().url()).pathname.split('/extension-marketplace/')[1]!;
      const body = this.files[path];
      const headers = {'access-control-allow-origin': '*'};
      return body === undefined
        ? route.fulfill({status: 404, headers})
        : route.fulfill({body, headers});
    });
  }
}

async function startApp(page: Page) {
  await openApp(page);
  await expect(page.getByText('Select a Schema')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Select a Schema')).toBeHidden();
}

async function openExtensions(page: Page) {
  await page.getByTestId('extensions-button').click();
  await expect(page.getByTestId(`marketplace-${ID}`)).toBeVisible();
}

async function closeExtensions(page: Page) {
  const dialog = page.getByRole('dialog', {name: 'Extensions'});
  await dialog.getByRole('button', {name: 'Close'}).last().click();
  await expect(dialog).toBeHidden();
}

async function showPanel(page: Page) {
  await page.locator('button:has(.pi-palette)').click();
}

test('the same version always has the same code; new code needs an update', async ({page}) => {
  const marketplace = new FakeMarketplace();
  marketplace.publish('1.0.0', 'yellow');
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
  marketplace.publish('1.0.1', 'blue');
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
  await page.getByRole('button', {name: 'Yes'}).click();
  await expect(page.getByText('Demo panel yellow')).toBeVisible();

  // removing the extension also removes its panel
  await page.getByRole('tab', {name: /Installed/}).click();
  await page.getByTestId(`installed-${ID}`).getByRole('button', {name: 'Remove'}).click();
  await page.getByRole('button', {name: 'Yes'}).click();
  await expect(page.getByText('No extensions are installed.')).toBeVisible();
  await expect(page.getByText('Demo panel yellow')).toHaveCount(0);
});
