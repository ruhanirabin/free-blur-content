// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

type MessageListener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => boolean | void;

type ChangedListener = (
  changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  areaName: string,
) => void;

interface TestResponse {
  ok: boolean;
  data?: unknown;
  error?: string;
}

let messageListeners: MessageListener[] = [];
let changedListeners: ChangedListener[] = [];

function stubChrome(): void {
  messageListeners = [];
  changedListeners = [];
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'automation-runtime',
      onMessage: {
        addListener: (listener: MessageListener) => {
          messageListeners.push(listener);
        },
      },
      sendMessage: vi.fn(async () => ({ ok: true, data: {} })),
    },
    storage: {
      local: {
        get: vi.fn(async (key?: string) =>
          key === 'settings' ? { settings: { schemaVersion: 1, autoDetect: true } } : {}),
        set: vi.fn(async () => undefined),
      },
      onChanged: {
        addListener: (listener: ChangedListener) => {
          changedListeners.push(listener);
        },
      },
    },
  });
}

function send(message: unknown): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const listener = messageListeners[0];
    if (!listener) {
      reject(new Error('no listener registered'));
      return;
    }
    listener(message, {}, (response: unknown) => resolve(response as TestResponse));
  });
}

async function waitFor(check: () => boolean, timeout = 2000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeout) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function autoSpans(): number {
  return document.querySelectorAll('[data-fbc="auto"]').length;
}

beforeEach(() => {
  vi.unstubAllGlobals();
  stubChrome();
  document.body.innerHTML = '<p>contact someone@example.com now</p>';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('auto-detect cache after clear', () => {
  it('re-enables scanning when a settings change arrives after clear', async () => {
    await import('../../src/content/index');
    await waitFor(() => autoSpans() === 1);

    const response = await send({ type: 'blur:clear' });
    expect(response).toEqual({ ok: true, data: {} });
    expect(autoSpans()).toBe(0);

    for (const listener of changedListeners) {
      listener({ settings: { oldValue: { autoDetect: true }, newValue: { autoDetect: true } } }, 'local');
    }
    await waitFor(() => autoSpans() === 1);
  });
});
