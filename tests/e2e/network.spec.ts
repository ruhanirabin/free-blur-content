// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import type { BlurRecord } from '../../src/shared/types';
import { selectText } from './helpers/page';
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

test('a full scenario run issues only extension-origin and fixture-server requests', async () => {
  const s = active();
  const auto = await s.open('auto-detect.html');
  await expect(auto.locator('span[data-fbc="auto"]')).toHaveCount(4);

  const spa = await s.open('spa.html');
  await spa.click('#add');
  await expect(spa.locator('p.spa-item span[data-fbc="auto"]')).toHaveCount(1);

  const manual = await s.open('manual-blur.html');
  await selectText(manual, '#target', 'Project Nightingale');
  const record = expectOk(await s.sendToTab<BlurRecord>(manual, { type: 'blur:add', blur: { kind: 'text', style: 'blur', strength: 5, fingerprint: '' } }, 0));
  expectOk(await s.sendToTab(manual, { type: 'blur:remove', id: record.id }));

  const share = await s.open('share.html');
  await share.click('#share');
  await share.waitForFunction(() => (window as unknown as { __share?: { status: string } }).__share?.status === 'granted', null, { timeout: 15_000 });
  await share.evaluate(() => {
    const handle = (window as unknown as { __share: { stream: MediaStream } }).__share;
    handle.stream.getVideoTracks()[0]?.stop();
  });

  expect(s.network.total()).toBeGreaterThan(0);
  s.assertNoExternalRequests();
});

test('control: the recorder flags a request to a non-fixture origin', async () => {
  const s = active();
  const page = await s.open('auto-detect.html');
  await page.evaluate(() => fetch('http://127.0.0.1:9/control', { mode: 'no-cors' }).catch(() => undefined));
  await expect.poll(() => s.network.disallowed(s.extensionId, s.fixtureOrigin).length).toBeGreaterThan(0);
  const flagged = s.network.disallowed(s.extensionId, s.fixtureOrigin);
  expect(flagged.some((url) => url.startsWith('http://127.0.0.1:9/'))).toBe(true);
  s.network.clear();
});
