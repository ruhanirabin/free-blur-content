// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { clearBadge, clearLiveBadge, flashBadge, setCountBadge, setLiveBadge } from '../../src/background/badge';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;
let nextTabId = 1;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function tabId(): number {
  const id = nextTabId;
  nextTabId += 1;
  return id;
}

function badgeText(): { setBadgeText: ReturnType<typeof vi.fn> } {
  return mock.chrome.action as unknown as { setBadgeText: ReturnType<typeof vi.fn> };
}

describe('badge timers', () => {
  it('does not let an old flash timer clear a newer LIVE badge', async () => {
    const id = tabId();
    await flashBadge(id, 'Work', 2000);
    await setLiveBadge(id);
    await vi.advanceTimersByTimeAsync(2000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'LIVE' });
  });

  it('does not let an older flash clear a newer flash', async () => {
    const id = tabId();
    await flashBadge(id, 'AAAA', 1000);
    await flashBadge(id, 'BBBB', 2000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'BBBB' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });

  it('clears its own flash after the duration', async () => {
    const id = tabId();
    await flashBadge(id, '!', 3000, '#c00');
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '!' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });

  it('clears the badge explicitly', async () => {
    const id = tabId();
    await setLiveBadge(id);
    await clearBadge(id);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });
});

describe('blur count badge', () => {
  it('shows the count and caps it at 9+', async () => {
    const id = tabId();
    await setCountBadge(id, 3);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '3' });
    await setCountBadge(id, 12);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '9+' });
  });

  it('clears the text when the count drops to zero', async () => {
    const id = tabId();
    await setCountBadge(id, 2);
    await setCountBadge(id, 0);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });

  it('lets LIVE win and restores the count when the share ends', async () => {
    const id = tabId();
    await setCountBadge(id, 4);
    await setLiveBadge(id);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'LIVE' });
    await setCountBadge(id, 5);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'LIVE' });
    await clearLiveBadge(id);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '5' });
  });

  it('does not replace LIVE with a flash during a share', async () => {
    const id = tabId();
    await setLiveBadge(id);
    await flashBadge(id, 'Prof', 1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'LIVE' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'LIVE' });
  });

  it('clears an orphaned LIVE badge after a worker restart', async () => {
    const id = tabId();
    await setLiveBadge(id);
    vi.resetModules();
    const restartedBadge = await import('../../src/background/badge');
    await restartedBadge.clearLiveBadge(id);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });

  it('restores the count after a flash expires', async () => {
    const id = tabId();
    await setCountBadge(id, 2);
    await flashBadge(id, 'Work', 1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: 'Work' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '2' });
  });

  it('does not paint a count while a flash is active', async () => {
    const id = tabId();
    await flashBadge(id, '!', 1000);
    await setCountBadge(id, 7);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '!' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeText().setBadgeText).toHaveBeenLastCalledWith({ tabId: id, text: '7' });
  });
});
