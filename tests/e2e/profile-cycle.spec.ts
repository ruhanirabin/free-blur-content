// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';
import type { BlurRecord, Profile } from '../../src/shared/types';
import { selectText } from './helpers/page';
import { expectOk, ExtensionSession } from './helpers/session';

const ALPHA_TEXT = 'Bluebird';
const BETA_TEXT = 'Ada Lovelace';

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

async function saveTextProfile(page: Page, text: string, name: string): Promise<Profile> {
  const s = active();
  await selectText(page, 'main', text);
  expectOk(await s.sendToTab<BlurRecord>(page, { type: 'blur:add', blur: { kind: 'text', style: 'blur', strength: 5, fingerprint: '' } }, 0));
  const saved = expectOk(await s.send<Profile>(page, { type: 'profile:save', name }));
  expectOk(await s.sendToTab(page, { type: 'blur:clear' }));
  return saved;
}

async function lastAppliedId(): Promise<string | undefined> {
  const worker = await active().worker();
  return worker.evaluate(async () => {
    const stored = await chrome.storage.local.get('profiles');
    const store = stored.profiles as { lastAppliedId?: string } | undefined;
    return store?.lastAppliedId;
  });
}

test('profile:cycle (stands in for Alt+Shift+P, which Playwright cannot dispatch) advances through saved profiles', async () => {
  const s = active();
  const page = await s.open('profiles.html');
  const alpha = await saveTextProfile(page, ALPHA_TEXT, 'Alpha');
  const beta = await saveTextProfile(page, BETA_TEXT, 'Beta');
  expect(await lastAppliedId()).toBeUndefined();

  const first = expectOk(await s.send<{ profileId: string; name: string; applied: number; skipped: number } | null>(page, { type: 'profile:cycle' }));
  expect(first?.profileId).toBe(alpha.id);
  expect(await lastAppliedId()).toBe(alpha.id);
  await expect(page.locator('span[data-fbc="text"]')).toHaveText(ALPHA_TEXT);

  const second = expectOk(await s.send<{ profileId: string; name: string; applied: number; skipped: number } | null>(page, { type: 'profile:cycle' }));
  expect(second?.profileId).toBe(beta.id);
  expect(await lastAppliedId()).toBe(beta.id);
  await expect(page.locator('span[data-fbc="text"]')).toHaveText(BETA_TEXT);
  await expect(page.locator('span[data-fbc="text"]')).toHaveCount(1);

  const third = expectOk(await s.send<{ profileId: string; name: string; applied: number; skipped: number } | null>(page, { type: 'profile:cycle' }));
  expect(third?.profileId).toBe(alpha.id);
  expect(await lastAppliedId()).toBe(alpha.id);
});

test('the cycle-profile command is declared with the Alt+Shift+P suggested key and registered at runtime', async () => {
  const worker = await active().worker();
  const suggestedKey = await worker.evaluate(() => {
    const suggested = chrome.runtime.getManifest().commands?.['cycle-profile']?.suggested_key;
    return typeof suggested === 'string' ? suggested : suggested?.default;
  });
  expect(suggestedKey).toBe('Alt+Shift+P');
  const commands = await worker.evaluate(() => chrome.commands.getAll());
  expect(commands.map((command) => command.name)).toContain('cycle-profile');
});
