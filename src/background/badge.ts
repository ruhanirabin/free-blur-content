// SPDX-License-Identifier: AGPL-3.0-or-later
const generations = new Map<number, number>();

function ignore(): void {
  return undefined;
}

function nextGeneration(tabId: number): number {
  const next = (generations.get(tabId) ?? 0) + 1;
  generations.set(tabId, next);
  return next;
}

export async function setLiveBadge(tabId: number): Promise<void> {
  nextGeneration(tabId);
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#c00' });
    await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' }).catch(ignore);
    await chrome.action.setBadgeText({ tabId, text: 'LIVE' });
  } catch {
    ignore();
  }
}

export async function clearBadge(tabId: number): Promise<void> {
  generations.delete(tabId);
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
  } catch {
    ignore();
  }
}

export async function flashBadge(tabId: number, text: string, durationMs = 2000, color = '#1f6feb'): Promise<void> {
  const generation = nextGeneration(tabId);
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' }).catch(ignore);
    await chrome.action.setBadgeText({ tabId, text: text.slice(0, 4) });
  } catch {
    return;
  }
  setTimeout(() => {
    if (generations.get(tabId) !== generation) return;
    void clearBadge(tabId);
  }, durationMs);
}
