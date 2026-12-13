// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';
import { ExtensionSession } from './helpers/session';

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

function probeInitScript(): void {
  const needles = ['alex.ruiz@example.org', 'priya.sharma@example.net'];
  const state = { violations: 0, samples: 0, first: '' };
  (window as unknown as { __fbcProbe: typeof state }).__fbcProbe = state;
  const check = (): void => {
    state.samples += 1;
    if (!document.documentElement.classList.contains('fbc-cloak') && document.body) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.nodeValue ?? '';
        if (!needles.some((needle) => text.includes(needle))) continue;
        const host = (node as Text).parentElement;
        if (host && host.closest('script,style,noscript,textarea,select,option')) continue;
        if (host && !host.closest('[data-fbc]')) { state.violations += 1; if (!state.first) state.first = (host.outerHTML || '').slice(0, 200) + ' || cloak=' + document.documentElement.className; }
      }
    }
    requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

async function probeResult(page: Page): Promise<{ violations: number; samples: number; first: string }> {
  return page.evaluate(
    () => (window as unknown as { __fbcProbe: { violations: number; samples: number; first: string } }).__fbcProbe,
  );
}

test('sensitive text is never painted unblurred on reload', async () => {
  if (!session) throw new Error('Session was not started.');
  const page = await session.open('auto-detect.html', probeInitScript);
  await expect(page.locator('span[data-fbc="auto"][data-fbc-category="email"]')).toHaveCount(1);
  await page.waitForTimeout(200);
  const probe = await probeResult(page);
  expect(probe.samples).toBeGreaterThan(0);
  expect(probe.violations, probe.first).toBe(0);
});

test('sensitive text inserted after load is never painted unblurred', async () => {
  if (!session) throw new Error('Session was not started.');
  const page = await session.open('spa.html', probeInitScript);
  await page.click('#add');
  await expect(page.locator('p.spa-item span[data-fbc="auto"]')).toHaveCount(1);
  await page.waitForTimeout(200);
  const probe = await probeResult(page);
  expect(probe.samples).toBeGreaterThan(0);
  expect(probe.violations, probe.first).toBe(0);
});
