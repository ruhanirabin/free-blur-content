// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { resetStorage } from './mock-storage';

const sendMessage = vi.fn(async () => ({ ok: true, data: {} }));

vi.stubGlobal('chrome', {
  runtime: {
    id: 'runtime-stats-heartbeat',
    onMessage: { addListener: vi.fn() },
    sendMessage,
  },
  storage: {
    local: {},
    onChanged: { addListener: vi.fn() },
  },
});

beforeAll(async () => {
  vi.useFakeTimers();
  resetStorage();
  document.body.innerHTML = '<p>plain page</p>';
  await import('../../src/content/index');
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(250);
});

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('blur count heartbeat', () => {
  it('re-sends an unchanged count so the service worker can rebuild its frame map', async () => {
    sendMessage.mockClear();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(sendMessage).toHaveBeenCalledWith({ type: 'blur:stats', count: 0 });
  });
});
