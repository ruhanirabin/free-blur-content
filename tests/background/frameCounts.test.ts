// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { reportFrameCount, clearFrameCounts, frameCountTotal } from '../../src/background/frameCounts';
import { setLiveBadge, clearLiveBadge } from '../../src/background/badge';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;
let nextTabId = 1000;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function tabId(): number {
  nextTabId += 1;
  return nextTabId;
}

function badgeText(): ReturnType<typeof vi.fn> {
  return (mock.chrome.action as { setBadgeText: ReturnType<typeof vi.fn> }).setBadgeText;
}

describe('frameCounts', () => {
  it('sums counts across frames', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, 2);
    await reportFrameCount(id, 1, 3);
    expect(frameCountTotal(id)).toBe(5);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '5' });
  });

  it('updates the total when a frame drops to zero and prunes the entry', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, 4);
    await reportFrameCount(id, 1, 3);
    await reportFrameCount(id, 1, 0);
    expect(frameCountTotal(id)).toBe(4);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '4' });
    await reportFrameCount(id, 0, 0);
    expect(frameCountTotal(id)).toBe(0);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });

  it('clamps negative, fractional and NaN counts', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, -5);
    expect(frameCountTotal(id)).toBe(0);
    await reportFrameCount(id, 0, 2.9);
    expect(frameCountTotal(id)).toBe(2);
    await reportFrameCount(id, 1, Number.NaN);
    expect(frameCountTotal(id)).toBe(2);
    await reportFrameCount(id, 0, Number.POSITIVE_INFINITY);
    expect(frameCountTotal(id)).toBe(0);
  });

  it('clears counts on demand', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, 7);
    clearFrameCounts(id);
    expect(frameCountTotal(id)).toBe(0);
  });

  it('keeps LIVE ahead of the summed count and restores it after the share ends', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, 3);
    await setLiveBadge(id);
    await reportFrameCount(id, 1, 2);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: 'LIVE' });
    await clearLiveBadge(id);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '5' });
  });
});
