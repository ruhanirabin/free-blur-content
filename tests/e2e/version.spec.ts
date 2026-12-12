// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { DIST_DIR, MANIFEST_PATH } from './helpers/paths';
import { ExtensionSession } from './helpers/session';

const ROOT = join(DIST_DIR, '..');

let session: ExtensionSession | undefined;

test.beforeAll(async () => {
  session = await ExtensionSession.start();
});

test.afterAll(async () => {
  if (!session) return;
  session.assertNoExternalRequests();
  await session.close();
});

function active(): ExtensionSession {
  if (!session) throw new Error('Session was not started.');
  return session;
}

test('the version in package.json, the source and built manifests, and the runtime manifest are identical', async () => {
  const packageVersion = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  const sourceVersion = (JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as { version: string }).version;
  const builtVersion = (JSON.parse(readFileSync(join(DIST_DIR, 'manifest.json'), 'utf8')) as { version: string }).version;
  const worker = await active().worker();
  const runtimeVersion = await worker.evaluate(() => chrome.runtime.getManifest().version);
  expect(sourceVersion).toBe(packageVersion);
  expect(builtVersion).toBe(packageVersion);
  expect(runtimeVersion).toBe(packageVersion);
});

test('the options page footer shows the installed version', async () => {
  const packageVersion = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  const page = await active().context.newPage();
  await page.goto(`chrome-extension://${active().extensionId}/options.html`);
  await expect(page.locator('#version')).toHaveText(`Version ${packageVersion}`);
});
