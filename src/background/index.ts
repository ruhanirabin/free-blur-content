// SPDX-License-Identifier: AGPL-3.0-or-later
import { handleMessage } from './router';
import { syncContentScripts } from './registration';
import {
  handleCommand,
  handleContextMenuClick,
  handleStorageChanged,
  handleTabRemoved,
  handleTabUpdated,
  OPEN_TOOLBAR_MENU_ID,
} from './actions';

const CONTEXT_MENU_ERROR = 'Free Blur Content could not update its context menus.';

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
    chrome.contextMenus.create(
      { id: OPEN_TOOLBAR_MENU_ID, title: 'Open toolbar', contexts: ['page'] },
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

chrome.storage.onChanged.addListener((changes, areaName) => {
  void handleStorageChanged(changes as Record<string, unknown>, areaName);
});

chrome.contextMenus.onClicked.addListener((info) => {
  void handleContextMenuClick(info);
});

chrome.commands.onCommand.addListener((command) => {
  void handleCommand(command);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  handleTabRemoved(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  handleTabUpdated(tabId, changeInfo);
});
