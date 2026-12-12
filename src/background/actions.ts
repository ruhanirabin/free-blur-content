// SPDX-License-Identifier: AGPL-3.0-or-later
import { syncContentScripts } from './registration';
import { clearBadge, flashBadge } from './badge';
import { clearFrameCounts } from './frameCounts';
import { getActiveTabContext, ensureContent, sendToTab } from './tabMessaging';
import { getSettings } from '../storage/settings';
import { isHostExcluded, normalizeHosts } from '../shared/exclusions';
import { cycleProfileToTab } from './applyProfile';

export const OPEN_TOOLBAR_MENU_ID = 'fbc-open-toolbar';

const COMMAND_ERROR_DURATION_MS = 3000;

export async function flashCommandError(): Promise<void> {
  try {
    const { tabId } = await getActiveTabContext();
    await flashBadge(tabId, '!', COMMAND_ERROR_DURATION_MS, '#c00');
  } catch {
    return;
  }
}

export async function blurSelectionOnActiveTab(): Promise<void> {
  try {
    const { tabId } = await getActiveTabContext();
    const settings = await getSettings();
    await ensureContent(tabId);
    await sendToTab(tabId, {
      type: 'blur:add',
      blur: { kind: 'text', style: settings.style, strength: settings.strength, fingerprint: '' },
    }, 0);
  } catch {
    await flashCommandError();
  }
}

export async function pickElementOnActiveTab(): Promise<void> {
  try {
    const { tabId } = await getActiveTabContext();
    await ensureContent(tabId);
    await sendToTab(tabId, { type: 'blur:pick', mode: 'element' }, 0);
  } catch {
    return;
  }
}

export async function cycleProfileOnActiveTab(): Promise<void> {
  try {
    const { tabId, origin } = await getActiveTabContext();
    const outcome = await cycleProfileToTab(tabId, origin);
    if (!outcome) return;
    await flashBadge(tabId, outcome.profile.name.slice(0, 4), 2000);
  } catch {
    await flashCommandError();
  }
}

export async function openToolbarOnActiveTab(): Promise<void> {
  try {
    const { tabId } = await getActiveTabContext();
    await ensureContent(tabId);
    await sendToTab(tabId, { type: 'toolbar:show' }, 0);
  } catch {
    await flashCommandError();
  }
}

export async function handleContextMenuClick(info: { menuItemId: string | number }): Promise<void> {
  if (info.menuItemId === 'fbc-blur-selection') {
    await blurSelectionOnActiveTab();
  } else if (info.menuItemId === 'fbc-pick-element') {
    await pickElementOnActiveTab();
  } else if (info.menuItemId === OPEN_TOOLBAR_MENU_ID) {
    await openToolbarOnActiveTab();
  }
}

export async function handleCommand(command: string): Promise<void> {
  if (command === 'blur-selection') {
    await blurSelectionOnActiveTab();
  } else if (command === 'cycle-profile') {
    await cycleProfileOnActiveTab();
  } else if (command === 'open-toolbar') {
    await openToolbarOnActiveTab();
  }
}

export function handleTabRemoved(tabId: number): void {
  clearFrameCounts(tabId);
  void clearBadge(tabId);
}

export function handleTabUpdated(tabId: number, changeInfo: { url?: string }): void {
  if (changeInfo.url === undefined) return;
  clearFrameCounts(tabId);
  void clearBadge(tabId);
}

async function clearBadgeIfActiveTabExcluded(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab?.id || !tab.url) return;
    let host: string | null = null;
    try {
      host = new URL(tab.url).hostname;
    } catch {
      return;
    }
    if (!host) return;
    const settings = await getSettings();
    if (isHostExcluded(host, settings.excludedHosts)) {
      clearFrameCounts(tab.id);
      await clearBadge(tab.id);
    }
  } catch {
    return;
  }
}

async function runSettingsSync(): Promise<void> {
  await syncContentScripts();
  await clearBadgeIfActiveTabExcluded();
}

let settingsQueue: Promise<void> = Promise.resolve();

export function queueSettingsSync(): Promise<void> {
  const run = settingsQueue.then(runSettingsSync, runSettingsSync);
  settingsQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function excludedHostsList(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  return normalizeHosts((value as { excludedHosts?: unknown }).excludedHosts);
}

function excludedHostsChanged(change: unknown): boolean {
  if (typeof change !== 'object' || change === null) return true;
  const record = change as { oldValue?: unknown; newValue?: unknown };
  if (record.oldValue === undefined || record.newValue === undefined) return true;
  return JSON.stringify(excludedHostsList(record.oldValue)) !== JSON.stringify(excludedHostsList(record.newValue));
}

export function handleStorageChanged(changes: Record<string, unknown>, areaName: string): Promise<void> {
  if (areaName !== 'local') return Promise.resolve();
  if (!('settings' in changes)) return Promise.resolve();
  if (!excludedHostsChanged(changes.settings)) return Promise.resolve();
  return queueSettingsSync();
}
