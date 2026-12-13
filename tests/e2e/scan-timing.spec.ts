// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import { PERF_ROW_COUNT } from './helpers/server';
import { ExtensionSession } from './helpers/session';

const SCAN_BUDGET_MS = 100;
const WARMUP_RUNS = 1;
const MEASURED_RUNS = 7;
const EMAIL_ROWS = PERF_ROW_COUNT / 250;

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

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2 : (sorted[middle] ?? 0);
}

test(`full scan pass on a ${PERF_ROW_COUNT}-row page meets the ${SCAN_BUDGET_MS} ms budget`, async () => {
  if (!session) throw new Error('Session was not started.');
  const s = session;
  const page = await s.open('perf.html');
  await expect(page.locator('.row')).toHaveCount(PERF_ROW_COUNT);
  await expect(page.locator('span[data-fbc="auto"][data-fbc-category="email"]')).toHaveCount(EMAIL_ROWS);

  const nodes = await page.evaluate(() => ({
    rows: document.querySelectorAll('.row').length,
    elements: document.getElementsByTagName('*').length,
  }));
  const tabId = await s.tabIdOf(page);
  const worker = await s.worker();

  const samples: number[] = [];
  for (let run = 0; run < WARMUP_RUNS + MEASURED_RUNS; run += 1) {
    const sample = await worker.evaluate(async (id: number) => {
      const started = performance.now();
      const response = await chrome.tabs.sendMessage(id, { type: 'scan:run' }, { frameId: 0 });
      return { ms: performance.now() - started, response };
    }, tabId);
    expect(sample.response).toEqual({ ok: true, data: { applied: EMAIL_ROWS, skipped: 0 } });
    if (run >= WARMUP_RUNS) samples.push(sample.ms);
  }

  const report = {
    budgetMs: SCAN_BUDGET_MS,
    rows: nodes.rows,
    elements: nodes.elements,
    warmupRuns: WARMUP_RUNS,
    samplesMs: samples.map((ms) => Math.round(ms * 10) / 10),
    medianMs: Math.round(median(samples) * 10) / 10,
    maxMs: Math.round(Math.max(...samples) * 10) / 10,
    measuredWith: 'service worker performance.now() around chrome.tabs.sendMessage(scan:run, frameId 0); includes one message round trip',
  };
  await test.info().attach('scan-timing.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });

  expect(nodes.rows).toBe(PERF_ROW_COUNT);
  expect(median(samples)).toBeLessThan(SCAN_BUDGET_MS);
});
