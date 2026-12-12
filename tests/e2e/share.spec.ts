// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';
import { ExtensionSession } from './helpers/session';

const LIVE_BADGE = 'LIVE';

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

async function watchVeil(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scope = window as unknown as { __veilSeen: boolean };
    scope.__veilSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('fbc-share-veil')) scope.__veilSeen = true;
    }).observe(document, { childList: true, subtree: true });
  });
}

async function badgeOf(page: Page): Promise<string> {
  const s = active();
  const tabId = await s.tabIdOf(page);
  const worker = await s.worker();
  return worker.evaluate((id: number) => chrome.action.getBadgeText({ tabId: id }), tabId);
}

test('a page share hides behind the veil, blurs content, shows LIVE, and clears on track.stop()', async () => {
  const s = active();
  await s.setSiteState({ schemaVersion: 1, blurs: [], autoDetect: false });
  const page = await s.open('share.html');
  const email = page.locator('span[data-fbc="auto"]');
  await expect(email).toHaveCount(0);
  await watchVeil(page);

  await page.click('#share');
  await page.waitForFunction(() => (window as unknown as { __share?: { status: string } }).__share?.status === 'granted', null, { timeout: 15_000 });
  await expect(email).toHaveCount(1);
  await expect(email).toHaveText('jordan.kim@example.com');
  await expect(email).toHaveCSS('filter', 'blur(7.5px)');
  await expect.poll(() => badgeOf(page)).toBe(LIVE_BADGE);
  expect(await page.evaluate(() => (window as unknown as { __veilSeen: boolean }).__veilSeen)).toBe(true);
  await expect(page.locator('fbc-share-veil')).toHaveCount(0);

  await page.evaluate(() => {
    const share = (window as unknown as { __share: { stream: MediaStream } }).__share;
    share.stream.getVideoTracks()[0]?.stop();
  });
  await expect.poll(() => badgeOf(page)).toBe('');
  await expect(email).toHaveCount(0);
});

test('a denied getDisplayMedia keeps the native rejection, starts no share, and leaves the veil and badge clear', async () => {
  const s = active();
  const page = await s.open('share-denied.html');
  await watchVeil(page);

  await page.click('#share');
  await page.waitForFunction(() => (window as unknown as { __share?: { status: string } }).__share?.status === 'rejected', null, { timeout: 15_000 });
  const outcome = await page.evaluate(() => (window as unknown as { __share: { name: string; message: string; isDOMException: boolean } }).__share);
  expect(outcome.name).toBe('NotAllowedError');
  expect(outcome.isDOMException).toBe(true);
  expect(outcome.message).toContain('display-capture');
  await expect(page.locator('fbc-share-veil')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __veilSeen: boolean }).__veilSeen)).toBe(false);
  expect(await badgeOf(page)).toBe('');
});
