// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { clearBadge, flashBadge, setLiveBadge } from '../../src/background/badge';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function badgeText(): { setBadgeText: ReturnType<typeof vi.fn> } {
  return mock.chrome.action as unknown as { setBadgeText: ReturnType<typeof vi.fn> };
}

describe('badge timers', () => {
  it('does not let an old flash timer clear a newer LIVE badge', async () => {
    await flashBadge(1, 'Work', 2000);
    await setLiveBadge(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: 1, text: 'LIVE' });
  });

  it('does not let an older flash clear a newer flash', async () => {
    await flashBadge(1, 'AAAA', 1000);
    await flashBadge(1, 'BBBB', 2000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: 1, text: 'BBBB' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: 1, text: '' });
  });

  it('clears its own flash after the duration', async () => {
    await flashBadge(1, '!', 3000, '#c00');
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: 1, text: '!' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: 1, text: '' });
  });

  it('clears the badge explicitly', async () => {
    await setLiveBadge(1);
    await clearBadge(1);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: 1, text: '' });
  });
});
