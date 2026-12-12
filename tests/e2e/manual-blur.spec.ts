// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import type { BlurRecord } from '../../src/shared/types';
import { expectOk, ExtensionSession } from './helpers/session';
import { selectText } from './helpers/page';

const SELECTED = 'Project Nightingale';
const BLUR_REQUEST = { type: 'blur:add', blur: { kind: 'text', style: 'blur', strength: 5, fingerprint: '' } } as const;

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
});

function active(): ExtensionSession {
  if (!session) throw new Error('Session was not started.');
  return session;
}

test('selected text blurs on a direct service worker message and unblurs with the DOM restored', async () => {
  const s = active();
  const page = await s.open('manual-blur.html');
  const before = await page.locator('body').innerHTML();

  await selectText(page, '#target', SELECTED);
  const record = expectOk(await s.sendToTab<BlurRecord>(page, BLUR_REQUEST, 0));
  expect(record.kind).toBe('text');
  expect(record.fingerprint).toBe(SELECTED);

  const span = page.locator('span[data-fbc="text"]');
  await expect(span).toHaveCount(1);
  await expect(span).toHaveText(SELECTED);
  await expect(span).toHaveCSS('filter', 'blur(7.5px)');

  expectOk(await s.sendToTab(page, { type: 'blur:remove', id: record.id }));
  await expect(span).toHaveCount(0);
  expect(await page.locator('body').innerHTML()).toBe(before);
});

test('blur:add without a selection is rejected and leaves the DOM unchanged', async () => {
  const s = active();
  const page = await s.open('manual-blur.html');
  const before = await page.locator('body').innerHTML();
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  const result = await s.sendToTab(page, BLUR_REQUEST, 0);
  expect(result.ok).toBe(false);
  expect(await page.locator('body').innerHTML()).toBe(before);
});
