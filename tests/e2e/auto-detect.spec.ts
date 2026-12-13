// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';
import { ExtensionSession } from './helpers/session';

const PLAIN_HTML = '<p id="plain">The quick brown fox jumps over the lazy dog.</p>';
const BLURRED_STYLE = 'blur(7.5px)';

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

async function autoSpans(page: Page): Promise<Array<{ category: string | null; text: string; filter: string; kind: string | null }>> {
  return page.locator('span[data-fbc="auto"]').evaluateAll((spans) =>
    spans.map((span) => ({
      category: span.getAttribute('data-fbc-category'),
      text: span.textContent ?? '',
      filter: getComputedStyle(span).filter,
      kind: span.getAttribute('data-fbc'),
    })),
  );
}

test('auto-detect wraps email, card, SSN and AWS key matches and leaves plain text untouched', async () => {
  if (!session) throw new Error('Session was not started.');
  const page = await session.open('auto-detect.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(4);

  const spans = await autoSpans(page);
  expect(spans).toEqual([
    { category: 'email', text: 'alex.ruiz@example.org', filter: BLURRED_STYLE, kind: 'auto' },
    { category: 'card', text: '4111 1111 1111 1111', filter: BLURRED_STYLE, kind: 'auto' },
    { category: 'ssn', text: '123-45-6789', filter: BLURRED_STYLE, kind: 'auto' },
    { category: 'apikey', text: 'AKIAIOSFODNN7EXAMPLE', filter: BLURRED_STYLE, kind: 'auto' },
  ]);

  const plainOuter = await page.locator('#plain').evaluate((el) => el.outerHTML);
  expect(plainOuter).toBe(PLAIN_HTML);
  await expect(page.locator('#plain span')).toHaveCount(0);
});
