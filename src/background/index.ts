// SPDX-License-Identifier: AGPL-3.0-or-later
import { handleMessage } from './router';
import { syncContentScripts } from './registration';
import { clearBadge, flashBadge } from './badge';
import { getActiveTabContext, ensureContent, sendToTab } from './tabMessaging';
import { getSettings } from '../storage/settings';
import { cycleProfileToTab } from './applyProfile';

const CONTEXT_MENU_ERROR = 'Free Blur Content could not update its context menus.';
const COMMAND_ERROR_DURATION_MS = 3000;

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  void handleMessage(message, sender).then(sendResponse, () => undefined);
  return true;
});

function reportLastError(): void {
  if (chrome.runtime.lastError) console.error(CONTEXT_MENU_ERROR);
}

async function createContextMenus(): Promise<void> {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create(
      { id: 'fbc-blur-selection', title: 'Blur selection', contexts: ['selection'] },
      reportLastError,
    );
    chrome.contextMenus.create(
      { id: 'fbc-pick-element', title: 'Blur an element', contexts: ['page'] },
      reportLastError,
    );
  } catch {
    console.error(CONTEXT_MENU_ERROR);
  }
}

let contextMenuQueue: Promise<void> = Promise.resolve();

function recreateContextMenus(): Promise<void> {
  const run = contextMenuQueue.then(createContextMenus, createContextMenus);
  contextMenuQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function flashCommandError(): Promise<void> {
  try {
    const { tabId } = await getActiveTabContext();
    await flashBadge(tabId, '!', COMMAND_ERROR_DURATION_MS, '#c00');
  } catch {
    return;
  }
}

async function blurSelectionOnActiveTab(): Promise<void> {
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

async function pickElementOnActiveTab(): Promise<void> {
  try {
    const { tabId } = await getActiveTabContext();
    await ensureContent(tabId);
    await sendToTab(tabId, { type: 'blur:pick', mode: 'element' }, 0);
  } catch {
    return;
  }
}

async function cycleProfileOnActiveTab(): Promise<void> {
  try {
    const { tabId, origin } = await getActiveTabContext();
    const outcome = await cycleProfileToTab(tabId, origin);
    if (!outcome) return;
    await flashBadge(tabId, outcome.profile.name.slice(0, 4), 2000);
  } catch {
    await flashCommandError();
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void syncContentScripts();
  void recreateContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  void syncContentScripts();
  void recreateContextMenus();
});

chrome.permissions.onAdded.addListener(() => {
  void syncContentScripts();
});

chrome.permissions.onRemoved.addListener(() => {
  void syncContentScripts();
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'fbc-blur-selection') {
    void blurSelectionOnActiveTab();
  } else if (info.menuItemId === 'fbc-pick-element') {
    void pickElementOnActiveTab();
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'blur-selection') {
    void blurSelectionOnActiveTab();
  } else if (command === 'cycle-profile') {
    void cycleProfileOnActiveTab();
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void clearBadge(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url !== undefined) {
    void clearBadge(tabId);
  }
});
