// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import { ExtensionSession } from './helpers/session';

const RESCAN_BUDGET_MS = 1000;

let session: ExtensionSession | undefined;

test.beforeAll(async () => {
  session = await ExtensionSession.start();
});

test.afterAll(async () => {
  if (!session) return;
  session.assertNoExternalRequests();
  await session.close();
});

test.beforeEach(async () => {
  await session?.resetState();
  await session?.enableAutoDetect();
});

test('an email inserted after load is blurred within one second without a reload', async () => {
  if (!session) throw new Error('Session was not started.');
  const page = await session.open('spa.html');
  await expect(page.locator('span[data-fbc]')).toHaveCount(0);

  const started = Date.now();
  await page.click('#add');
  await page.waitForFunction(
    () => document.querySelector('span[data-fbc="auto"][data-fbc-category="email"]') !== null,
    null,
    { timeout: RESCAN_BUDGET_MS, polling: 25 },
  );
  const elapsed = Date.now() - started;
  expect(elapsed).toBeLessThan(RESCAN_BUDGET_MS);

  const inserted = page.locator('p.spa-item span[data-fbc="auto"]');
  await expect(inserted).toHaveText('priya.sharma@example.net');
  await expect(inserted).toHaveCSS('filter', 'blur(7.5px)');
  await expect(page.locator('main > p').first()).toHaveText('Initial status update with nothing sensitive.');
  await expect(page.locator('main > p').first().locator('span')).toHaveCount(0);
});
