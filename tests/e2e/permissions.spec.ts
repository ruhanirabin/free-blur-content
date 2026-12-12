// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { DIST_DIR, MANIFEST_PATH } from './helpers/paths';
import { ExtensionSession } from './helpers/session';

const APPROVED_PERMISSIONS = ['storage', 'activeTab', 'scripting', 'contextMenus', 'commands'];
const APPROVED_OPTIONAL_HOSTS = ['http://*/*', 'https://*/*'];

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

test('runtime manifest declares exactly the approved permissions and no all-sites host', async () => {
  const worker = await active().worker();
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.permissions).toEqual(APPROVED_PERMISSIONS);
  expect(manifest.optional_host_permissions).toEqual(APPROVED_OPTIONAL_HOSTS);
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.content_scripts).toBeUndefined();
  expect(JSON.stringify(manifest)).not.toContain('<all_urls>');
});

test('built and source manifests agree and carry no all-sites host token', async () => {
  const source = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as Record<string, unknown>;
  const built = JSON.parse(readFileSync(join(DIST_DIR, 'manifest.json'), 'utf8')) as Record<string, unknown>;
  expect(built.permissions).toEqual(source.permissions);
  expect(built.optional_host_permissions).toEqual(source.optional_host_permissions);
  expect(JSON.stringify(built)).not.toContain('<all_urls>');
  expect(JSON.stringify(source)).not.toContain('<all_urls>');
});

test('granted permissions stay within the manifest set and the optional host pair', async () => {
  const worker = await active().worker();
  const granted = await worker.evaluate(() => chrome.permissions.getAll());
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  for (const permission of granted.permissions ?? []) {
    expect(manifest.permissions).toContain(permission);
  }
  for (const origin of granted.origins ?? []) {
    expect(APPROVED_OPTIONAL_HOSTS).toContain(origin);
  }
});
