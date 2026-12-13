// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';
import type { ApiResult, BlurRecord, Profile, ScanResult } from '../../src/shared/types';
import { elementCenter, selectText } from './helpers/page';
import { expectOk, ExtensionSession } from './helpers/session';

const SECRET = 'Bluebird';
const SECRET_SENTENCE = 'Internal codename Bluebird is not for release.';
const CARD_BLOCK = '#card-block';
const CARD_BLOCK_TEXT = 'Ticket 4417 owner Ada Lovelace.';
const CHANGED_CARD_TEXT = 'Ticket 9999 reassigned to the payments team.';
const STALE_IMPORT = {
  schemaVersion: 1,
  name: 'Stale selector',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  entries: [
    {
      kind: 'element',
      style: 'blur',
      strength: 5,
      selector: 'html>body:nth-of-type(1)>main:nth-of-type(1)>p:nth-of-type(77)',
      fingerprint: '00000000',
    },
  ],
};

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

async function addTextBlur(page: Page, text: string): Promise<BlurRecord> {
  await selectText(page, '#secret', text);
  return expectOk(
    await active().sendToTab<BlurRecord>(page, { type: 'blur:add', blur: { kind: 'text', style: 'blur', strength: 5, fingerprint: '' } }, 0),
  );
}

async function addElementBlurByPicking(page: Page): Promise<void> {
  expectOk(await active().sendToTab(page, { type: 'blur:pick', mode: 'element' }, 0));
  const point = await elementCenter(page, CARD_BLOCK);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('[data-fbc-element]')).toHaveCount(1);
}

test('profile save, clear, apply and reload restore text and element blurs', async () => {
  const s = active();
  const page = await s.open('profiles.html');

  await addTextBlur(page, SECRET);
  await addElementBlurByPicking(page);
  await expect(page.locator('span[data-fbc="text"]')).toHaveText(SECRET);

  const saved = expectOk(await s.send<Profile>(page, { type: 'profile:save', name: 'Launch review' }));
  expect(saved.entries.map((entry) => entry.kind).sort()).toEqual(['element', 'text']);

  expectOk(await s.sendToTab(page, { type: 'blur:clear' }));
  await expect(page.locator('[data-fbc], [data-fbc-element]')).toHaveCount(0);
  await expect(page.locator(CARD_BLOCK)).toHaveCSS('filter', 'none');
  await expect(page.locator('#secret')).toHaveText(SECRET_SENTENCE);

  expectOk(await s.send<ScanResult>(page, { type: 'profile:apply', profileId: saved.id }));
  await expect(page.locator('span[data-fbc="text"]')).toHaveText(SECRET);
  await expect(page.locator(CARD_BLOCK)).toHaveAttribute('data-fbc-element', /.+/);

  await page.reload();
  await expect(page.locator('span[data-fbc="text"]')).toHaveText(SECRET);
  await expect(page.locator('span[data-fbc="text"]')).toHaveCSS('filter', 'blur(7.5px)');
  await expect(page.locator(CARD_BLOCK)).toHaveAttribute('data-fbc-element', /.+/);
});

test('profile apply reports one skipped entry when an element fingerprint no longer matches', async () => {
  const s = active();
  const page = await s.open('profiles.html');
  await addElementBlurByPicking(page);
  const saved = expectOk(await s.send<Profile>(page, { type: 'profile:save', name: 'Element fingerprint' }));
  expect(saved.entries.map((entry) => entry.kind)).toEqual(['element']);

  expectOk(await s.sendToTab(page, { type: 'blur:clear' }));
  await page.locator(CARD_BLOCK).evaluate((el, text) => {
    el.textContent = text;
  }, CHANGED_CARD_TEXT);
  const result = expectOk(await s.send<ScanResult>(page, { type: 'profile:apply', profileId: saved.id }));
  expect(result).toEqual({ applied: 0, skipped: 1 });
  await expect(page.locator('[data-fbc-element]')).toHaveCount(0);
});

test('profile apply reports one skipped entry when a stored selector no longer matches', async () => {
  const s = active();
  const page = await s.open('profiles.html');
  const imported = expectOk(await s.send<Profile>(page, { type: 'profile:import', json: JSON.stringify(STALE_IMPORT) }));
  const result = expectOk(await s.send<ScanResult>(page, { type: 'profile:apply', profileId: imported.id }));
  expect(result).toEqual({ applied: 0, skipped: 1 });
  await expect(page.locator('[data-fbc-element]')).toHaveCount(0);
  await expect(page.locator(CARD_BLOCK)).toHaveText(CARD_BLOCK_TEXT);
});

test('two concurrent scan:run messages report the same counts for an unchanged page', async () => {
  const s = active();
  const page = await s.open('profiles.html');
  await addTextBlur(page, SECRET);
  const worker = await s.worker();
  const tabId = await s.tabIdOf(page);
  const [first, second] = (await worker.evaluate(
    (id: number) =>
      Promise.all([
        chrome.tabs.sendMessage(id, { type: 'scan:run' }, { frameId: 0 }),
        chrome.tabs.sendMessage(id, { type: 'scan:run' }, { frameId: 0 }),
      ]),
    tabId,
  )) as [ApiResult<ScanResult>, ApiResult<ScanResult>];
  expect(expectOk(first)).toEqual({ applied: 1, skipped: 0 });
  expect(expectOk(second)).toEqual({ applied: 1, skipped: 0 });
  await expect(page.locator('span[data-fbc="text"]')).toHaveText(SECRET);
});

test('removing an element blur restores the original markup', async () => {
  const s = active();
  const page = await s.open('profiles.html');
  const original = await page.locator(CARD_BLOCK).evaluate((el) => el.outerHTML);
  await addElementBlurByPicking(page);
  expectOk(await s.sendToTab(page, { type: 'blur:clear' }));
  expect(await page.locator(CARD_BLOCK).evaluate((el) => el.outerHTML)).toBe(original);
});

test('blur:clear keeps site auto-detect on', async () => {
  const s = active();
  await s.enableAutoDetect();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  expectOk(await s.sendToTab(page, { type: 'blur:clear' }));
  await page.reload();
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
});
