// SPDX-License-Identifier: AGPL-3.0-or-later
import { setCountBadge } from './badge';

const tabs = new Map<number, Map<number, number>>();

function clampCount(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.floor(num));
}

export function frameCountTotal(tabId: number): number {
  const frames = tabs.get(tabId);
  if (!frames) return 0;
  let total = 0;
  for (const count of frames.values()) total += count;
  return total;
}

export async function reportFrameCount(tabId: number, frameId: number, count: number): Promise<void> {
  if (!Number.isFinite(tabId)) return;
  const frame = Number.isFinite(frameId) ? Math.max(0, Math.floor(frameId)) : 0;
  const safeCount = clampCount(count);
  let frames = tabs.get(tabId);
  if (safeCount === 0) {
    if (frames) {
      frames.delete(frame);
      if (frames.size === 0) tabs.delete(tabId);
    }
  } else {
    if (!frames) {
      frames = new Map();
      tabs.set(tabId, frames);
    }
    frames.set(frame, safeCount);
  }
  await setCountBadge(tabId, frameCountTotal(tabId));
}

export function clearFrameCounts(tabId: number): void {
  tabs.delete(tabId);
}
