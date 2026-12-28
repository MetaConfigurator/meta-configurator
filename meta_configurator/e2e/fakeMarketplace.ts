import {createHash} from 'node:crypto';
import {expect, type Page} from '@playwright/test';
import {openApp} from '../../tests/shared/utils';

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

interface Manifest {
  id: string;
  name: string;
  version: string;
  engines: {metaConfiguratorApi: string; vue: string};
  [field: string]: unknown;
}

// A marketplace whose files are served by the test. `files` can be changed while the test runs.
export class FakeMarketplace {
  files: Record<string, string> = {};
  private versions: Record<string, object[]> = {};
  private names: Record<string, string> = {};

  publish(manifest: Manifest, code: string) {
    const folder = `extensions/${manifest.id}/${manifest.version}`;
    const manifestText = JSON.stringify({main: 'index.js', ...manifest});
    this.files[`${folder}/manifest.json`] = manifestText;
    this.files[`${folder}/index.js`] = code;
    (this.versions[manifest.id] ??= []).unshift({
      version: manifest.version,
      manifestPath: `${folder}/manifest.json`,
      manifestSha256: sha256(manifestText),
      codeSha256: sha256(code),
      publishedAt: '2026-12-21T10:00:00Z',
      engines: manifest.engines,
    });
    this.names[manifest.id] = manifest.name;
    this.files['index.json'] = JSON.stringify({
      schemaVersion: 1,
      extensions: Object.entries(this.versions).map(([id, versions]) => ({
        id,
        name: this.names[id],
        versions,
      })),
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

export async function startApp(page: Page) {
  await openApp(page);
  await expect(page.getByText('Select a Schema')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Select a Schema')).toBeHidden();
}

export async function openExtensions(page: Page, id: string) {
  await page.getByTestId('extensions-button').click();
  await expect(page.getByTestId(`marketplace-${id}`)).toBeVisible();
}

export async function closeExtensions(page: Page) {
  const dialog = page.getByRole('dialog', {name: 'Extensions'});
  await dialog.getByRole('button', {name: 'Close'}).last().click();
  await expect(dialog).toBeHidden();
}
