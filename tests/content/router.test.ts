// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { resetStorage } from './mock-storage';

type Listener = (msg: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean | void;

const listeners: Listener[] = [];

vi.stubGlobal('chrome', {
  runtime: {
    onMessage: {
      addListener: (fn: Listener) => {
        listeners.push(fn);
      },
    },
    sendMessage: vi.fn(),
  },
  storage: {
    onChanged: { addListener: vi.fn() },
    local: {},
  },
});

await import('../../src/content/index');

interface TestResponse {
  ok: boolean;
  error?: string;
  data?: unknown;
}

function send(msg: unknown): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const listener = listeners[listeners.length - 1];
    if (!listener) {
      reject(new Error('no listener registered'));
      return;
    }
    try {
      listener(msg, {}, (response: unknown) => resolve(response as TestResponse));
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

beforeEach(() => {
  resetStorage();
  document.body.innerHTML = '';
});

describe('message router', () => {
  it('registers exactly one onMessage listener', () => {
    expect(listeners.length).toBe(1);
  });

  it('returns unsupported for unknown message types and does not throw', async () => {
    const response = await send({ type: 'definitely:not-a-real-type' });
    expect(response).toEqual({ ok: false, error: 'unsupported' });
  });

  it('handles scan:run', async () => {
    const response = await send({ type: 'scan:run' });
    expect(response.ok).toBe(true);
    expect(response.data).toMatchObject({ applied: expect.any(Number), skipped: expect.any(Number) });
  });

  it('rejects blur:add text with empty fingerprint and no selection', async () => {
    const response = await send({ type: 'blur:add', blur: { kind: 'text', fingerprint: '', style: 'blur', strength: 5 } });
    expect(response.ok).toBe(false);
    expect(typeof response.error).toBe('string');
  });

  it('blur:clear returns ok', async () => {
    const response = await send({ type: 'blur:clear' });
    expect(response).toEqual({ ok: true, data: {} });
  });

  it('blur:remove returns ok for unknown ids', async () => {
    const response = await send({ type: 'blur:remove', id: 'does-not-exist' });
    expect(response).toEqual({ ok: true, data: {} });
  });

  it('blur:pick returns ok', async () => {
    const response = await send({ type: 'blur:pick', mode: 'element' });
    expect(response).toEqual({ ok: true, data: {} });
  });
});
