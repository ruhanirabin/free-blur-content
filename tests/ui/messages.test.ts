// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, afterEach, vi } from 'vitest';
import { sendMessage } from '../../src/shared/messages';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sendMessage', () => {
  it('returns the response from the extension', async () => {
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(async () => ({ ok: true, data: { strength: 5 } })) },
    });
    await expect(sendMessage({ type: 'settings:get' })).resolves.toEqual({ ok: true, data: { strength: 5 } });
  });

  it('normalizes an undefined response into an error result', async () => {
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(async () => undefined) },
    });
    await expect(sendMessage({ type: 'settings:get' })).resolves.toEqual({
      ok: false,
      error: 'No response from the extension. Reload the page.',
    });
  });

  it('turns a rejected send into an error result', async () => {
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(async () => Promise.reject(new Error('boom'))) },
    });
    await expect(sendMessage({ type: 'settings:get' })).resolves.toEqual({ ok: false, error: 'boom' });
  });

  it('resolves an error result after 15 seconds without a response', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(() => new Promise(() => undefined)) },
    });
    const pending = sendMessage({ type: 'settings:get' });
    await vi.advanceTimersByTimeAsync(14999);
    const settled = vi.fn();
    void pending.then(settled);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toEqual({
      ok: false,
      error: 'The extension did not respond in time. Reload the page and try again.',
    });
    expect(settled).toHaveBeenCalledTimes(1);
  });
});
