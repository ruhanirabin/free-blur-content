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

test('auto-detect wraps dashed sample SSNs and licence numbers', async () => {
  if (!session) throw new Error('Session was not started.');
  const page = await session.open('license.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(2);

  const spans = await autoSpans(page);
  expect(spans).toEqual([
    { category: 'ssn', text: '900-45-6738', filter: BLURRED_STYLE, kind: 'auto' },
    { category: 'license', text: 'NB-4471-0923', filter: BLURRED_STYLE, kind: 'auto' },
  ]);
});

test('auto-detect wraps a labeled address when the address category is on', async () => {
  if (!session) throw new Error('Session was not started.');
  const worker = await session.worker();
  await worker.evaluate(() =>
    chrome.storage.local.set({ settings: { schemaVersion: 1, autoDetect: true, categories: { address: true } } }),
  );
  const page = await session.open('address.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(1);

  const spans = await autoSpans(page);
  expect(spans).toEqual([
    { category: 'address', text: '3-1 Umeda, Kita-ku, Osaka', filter: BLURRED_STYLE, kind: 'auto' },
  ]);
  await expect(page.locator('#plain span')).toHaveCount(0);
});

test('auto-detect wraps a day-first birth date in its own cell when the DOB category is on', async () => {
  if (!session) throw new Error('Session was not started.');
  const worker = await session.worker();
  await worker.evaluate(() =>
    chrome.storage.local.set({ settings: { schemaVersion: 1, autoDetect: true, categories: { dob: true } } }),
  );
  const page = await session.open('dob.html');
  await expect(page.locator('span[data-fbc="auto"]')).toHaveCount(1);

  const spans = await autoSpans(page);
  expect(spans).toEqual([
    { category: 'dob', text: '14 June 1988', filter: BLURRED_STYLE, kind: 'auto' },
  ]);
  await expect(page.locator('#plain span')).toHaveCount(0);
});

test('auto-detect blurs a whole text field or text area whose value has a match', async () => {
  if (!session) throw new Error('Session was not started.');
  const page = await session.open('form-controls.html');
  await expect(page.locator('#email')).toHaveAttribute('data-fbc-auto-control', '1');
  await expect(page.locator('#msg')).toHaveAttribute('data-fbc-auto-control', '1');
  await expect(page.locator('#plain')).not.toHaveAttribute('data-fbc-auto-control', '1');
  expect(await page.inputValue('#email')).toBe('nadia.brennan@example.com');
  expect(await page.inputValue('#msg')).toBe('Hi Nadia, call us on (415) 555-0132 with any questions.');
  expect(await page.locator('#email').evaluate((el) => getComputedStyle(el).filter)).not.toBe('none');
  expect(await page.locator('#plain').evaluate((el) => getComputedStyle(el).filter)).toBe('none');
});
