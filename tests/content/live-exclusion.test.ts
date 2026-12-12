// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { SHARE_STARTED_EVENT } from '../../src/shared/constants';
import { resetStorage, storageState } from './mock-storage';

type MessageListener = (msg: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean | void;
type ChangedListener = (changes: Record<string, unknown>, areaName: string) => void;

const messageListeners: MessageListener[] = [];
const changedListeners: ChangedListener[] = [];
const extensionMessages = vi.fn(async (message: { type: string; origin?: string; count?: number }) => ({
  ok: true,
  data: { type: message.type },
}));

vi.stubGlobal('chrome', {
  runtime: {
    id: 'runtime-live-exclusion',
    onMessage: {
      addListener: (listener: MessageListener) => {
        messageListeners.push(listener);
      },
    },
    sendMessage: extensionMessages,
  },
  storage: {
    local: {
      get: vi.fn(async () => ({})),
      set: vi.fn(async () => undefined),
    },
    onChanged: {
      addListener: (listener: ChangedListener) => {
        changedListeners.push(listener);
      },
    },
  },
});

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 25));
}

async function waitFor(check: () => boolean, timeout = 2000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeout) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function send(msg: unknown): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const listener = messageListeners[messageListeners.length - 1];
    if (!listener) throw new Error('no listener registered');
    listener(msg, {}, (response: unknown) => resolve(response as { ok: boolean; error?: string }));
  });
}

beforeAll(async () => {
  resetStorage();
  storageState.settings.autoDetect = true;
  document.body.innerHTML = '<p id="target">mail alex@example.org now</p>';
  await import('../../src/content/index');
  await waitFor(() => document.querySelectorAll('[data-fbc="auto"]').length === 1);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('live exclusion change', () => {
  it('stops detection without deleting saved blur records, refuses the toolbar, and removes visible blurs', async () => {
    const add = await send({
      type: 'blur:add',
      blur: { kind: 'text', fingerprint: 'mail', style: 'blur', strength: 5 },
    });
    expect(add.error).toBeUndefined();
    await waitFor(() => document.querySelectorAll('[data-fbc="text"]').length === 1);
    window.dispatchEvent(new CustomEvent(SHARE_STARTED_EVENT, { detail: { v: 1 } }));
    await waitFor(() => extensionMessages.mock.calls.some(([message]) => message.type === 'share:started'));

    const next = { ...storageState.settings, excludedHosts: ['localhost'] };
    storageState.settings.excludedHosts = ['localhost'];
    for (const listener of changedListeners) {
      listener({ settings: { oldValue: { excludedHosts: [] }, newValue: next } }, 'local');
    }
    await flush();
    await waitFor(() => document.querySelectorAll('[data-fbc]').length === 0);
    expect(document.querySelector('fbc-share-veil')).toBeNull();
    expect(extensionMessages.mock.calls.some(([message]) => message.type === 'share:ended')).toBe(true);

    const stored = storageState.site.get(location.origin);
    expect(stored?.blurs).toHaveLength(1);
    const response = await send({ type: 'toolbar:show' });
    expect(response.ok).toBe(false);
    expect(response.error).toContain('excluded');
  });
});
