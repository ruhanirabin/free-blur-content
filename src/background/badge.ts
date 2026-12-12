// SPDX-License-Identifier: AGPL-3.0-or-later
interface BadgeState {
  live: boolean;
  count: number;
}

const LIVE_COLOR = '#c00';
const COUNT_COLOR = '#1f6feb';
const states = new Map<number, BadgeState>();
const generations = new Map<number, number>();
const flashing = new Set<number>();

function ignore(): void {
  return undefined;
}

function nextGeneration(tabId: number): number {
  const next = (generations.get(tabId) ?? 0) + 1;
  generations.set(tabId, next);
  return next;
}

function stateFor(tabId: number): BadgeState {
  let state = states.get(tabId);
  if (!state) {
    state = { live: false, count: 0 };
    states.set(tabId, state);
  }
  return state;
}

async function paint(tabId: number, text: string, color: string): Promise<boolean> {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' }).catch(ignore);
    await chrome.action.setBadgeText({ tabId, text });
    return true;
  } catch {
    return false;
  }
}

async function render(tabId: number): Promise<void> {
  const state = states.get(tabId);
  if (!state || (!state.live && state.count === 0)) {
    try {
      await chrome.action.setBadgeText({ tabId, text: '' });
    } catch {
      ignore();
    }
    return;
  }
  if (state.live) {
    await paint(tabId, 'LIVE', LIVE_COLOR);
    return;
  }
  await paint(tabId, state.count > 9 ? '9+' : String(state.count), COUNT_COLOR);
}

export async function setLiveBadge(tabId: number): Promise<void> {
  const state = stateFor(tabId);
  if (state.live) return;
  nextGeneration(tabId);
  flashing.delete(tabId);
  state.live = true;
  await paint(tabId, 'LIVE', LIVE_COLOR);
}

export async function clearLiveBadge(tabId: number): Promise<void> {
  const state = states.get(tabId);
  if (!state) {
    try {
      await chrome.action.setBadgeText({ tabId, text: '' });
    } catch {
      ignore();
    }
    return;
  }
  state.live = false;
  if (flashing.has(tabId)) return;
  await render(tabId);
}

export async function setCountBadge(tabId: number, count: number): Promise<void> {
  const state = stateFor(tabId);
  state.count = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (state.live || flashing.has(tabId)) return;
  await render(tabId);
}

export async function clearBadge(tabId: number): Promise<void> {
  states.delete(tabId);
  generations.delete(tabId);
  flashing.delete(tabId);
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
  } catch {
    ignore();
  }
}

export async function flashBadge(tabId: number, text: string, durationMs = 2000, color = COUNT_COLOR): Promise<void> {
  if (states.get(tabId)?.live) return;
  const generation = nextGeneration(tabId);
  flashing.add(tabId);
  const painted = await paint(tabId, text.slice(0, 4), color);
  if (!painted) {
    flashing.delete(tabId);
    return;
  }
  setTimeout(() => {
    if (generations.get(tabId) !== generation) return;
    flashing.delete(tabId);
    void render(tabId);
  }, durationMs);
}
