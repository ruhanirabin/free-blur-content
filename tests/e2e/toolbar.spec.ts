// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import { expectOk, ExtensionSession } from './helpers/session';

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

function active(): ExtensionSession {
  if (!session) throw new Error('Session was not started.');
  return session;
}

async function badgeText(s: ExtensionSession, page: Parameters<ExtensionSession['tabIdOf']>[0]): Promise<string> {
  const worker = await s.worker();
  const tabId = await s.tabIdOf(page);
  return worker.evaluate(
    async (id) => (await chrome.action.getBadgeText({ tabId: id })) ?? '',
    tabId,
  );
}

test('removing the last excluded host clears registered content-script exclusions', async () => {
  const s = active();
  const worker = await s.worker();
  const hostPattern = '*://127.0.0.1/*';
  expectOk(await s.send(s.control, { type: 'settings:set', patch: { excludedHosts: ['127.0.0.1'] } }));
  await expect.poll(async () =>
    worker.evaluate(async (pattern) => {
      const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: ['fbc-content', 'fbc-share-main'] });
      return scripts.every((script) => script.excludeMatches?.includes(pattern));
    }, hostPattern),
  ).toBe(true);

  expectOk(await s.send(s.control, { type: 'settings:set', patch: { excludedHosts: [] } }));
  await expect.poll(async () =>
    worker.evaluate(async (pattern) => {
      const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: ['fbc-content', 'fbc-share-main'] });
      return scripts.every((script) => !script.excludeMatches?.includes(pattern));
    }, hostPattern),
  ).toBe(true);
});

test('the open-toolbar command is declared with the Alt+Shift+T suggested key and registered at runtime', async () => {
  const worker = await active().worker();
  const suggestedKey = await worker.evaluate(() => {
    const suggested = chrome.runtime.getManifest().commands?.['open-toolbar']?.suggested_key;
    return typeof suggested === 'string' ? suggested : suggested?.default;
  });
  expect(suggestedKey).toBe('Alt+Shift+T');
  const commands = await worker.evaluate(() => chrome.commands.getAll());
  expect(commands.map((command) => command.name)).toContain('open-toolbar');
});

test('toolbar opens on demand, counts blurs, and X closes it without removing blurs', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  await expect(page.locator('fbc-toolbar')).toHaveCount(0);

  expectOk(await s.sendToTab(page, { type: 'toolbar:show' }, 0));
  await expect(page.locator('fbc-toolbar')).toHaveCount(1);
  await expect(page.locator('fbc-toolbar .count')).toHaveText('4 blurs');
  await expect(page.locator('fbc-edit-layer button.remove')).toHaveCount(4);

  await page.locator('fbc-toolbar button[data-action="close"]').click();
  await expect(page.locator('fbc-toolbar')).toHaveCount(0);
  await expect(page.locator('fbc-edit-layer')).toHaveCount(0);
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
});

test('page-script clicks cannot trigger toolbar actions', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  expectOk(await s.sendToTab(page, { type: 'toolbar:show' }, 0));

  await page.evaluate(() => {
    const button = document.querySelector('fbc-toolbar')?.shadowRoot?.querySelector<HTMLButtonElement>('button[data-action="clear"]');
    button?.click();
  });
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);

  await page.locator('fbc-toolbar button[data-action="clear"]').click();
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(0);
});

test('closing during picking cancels the picker and keeps X reachable', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  expectOk(await s.sendToTab(page, { type: 'toolbar:show' }, 0));
  await page.locator('fbc-toolbar button[data-action="element"]').click();
  await expect(page.locator('.fbc-pick-overlay')).toHaveCount(1);
  await page.locator('fbc-toolbar button[data-action="close"]').click();
  await expect(page.locator('.fbc-pick-overlay')).toHaveCount(0);
  await expect(page.locator('fbc-toolbar')).toHaveCount(0);
  await page.locator('body').click({ position: { x: 10, y: 10 } });
  await expect(page.locator('[data-fbc-element]')).toHaveCount(0);
});

test('Remove all clears blurs in every frame while preserving top-frame storage scope', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.src = location.href;
    document.body.append(frame);
  });
  const child = page.frames().find((frame) => frame !== page.mainFrame());
  if (!child) throw new Error('child frame was not created');
  await expect(child.locator('span[data-fbc="auto"]')).toHaveCount(4);
  expectOk(await s.sendToTab(page, { type: 'toolbar:show' }, 0));
  await page.locator('fbc-toolbar button[data-action="clear"]').click();
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(0);
  await expect(child.locator('span[data-fbc="auto"]')).toHaveCount(0);
});

test('automatic toolbar appears only in the top frame', async () => {
  const s = active();
  expectOk(await s.send(s.control, { type: 'settings:set', patch: { showToolbar: true } }));
  const page = await s.open('auto-detect.html');
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.src = location.href;
    document.body.append(frame);
  });
  const child = page.frames().find((frame) => frame !== page.mainFrame());
  if (!child) throw new Error('child frame was not created');
  await expect(page.locator('fbc-toolbar')).toHaveCount(1);
  await expect(child.locator('fbc-toolbar')).toHaveCount(0);
});

test('Remove all updates the auto-detect toggle and lets the user turn scanning back on', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  expectOk(await s.sendToTab(page, { type: 'toolbar:show' }, 0));
  const toggle = page.locator('fbc-toolbar button[data-action="toggle"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  expectOk(await s.sendToTab(page, { type: 'blur:clear' }, 0));
  await expect(page.locator('[data-fbc]')).toHaveCount(0);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
});

test('the count badge drops a removed iframe frame', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.src = location.href;
    document.body.append(frame);
  });
  const child = page.frames().find((frame) => frame !== page.mainFrame());
  if (!child) throw new Error('child frame was not created');
  await expect(child.locator('span[data-fbc="auto"]')).toHaveCount(4);
  await expect.poll(() => badgeText(s, page)).toBe('8');

  await page.locator('iframe').evaluate((frame) => frame.remove());
  await expect.poll(() => badgeText(s, page)).toBe('4');
});

test('the badge shows the active blur count and clears when the blurs are gone', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);
  await expect.poll(() => badgeText(s, page)).toBe('4');

  expectOk(await s.sendToTab(page, { type: 'blur:clear' }, 0));
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(0);
  await expect.poll(() => badgeText(s, page)).toBe('');
});
