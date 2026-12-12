// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createChromeMock } from '../helpers/mockChrome';

vi.mock('../../src/background/registration', () => ({
  syncContentScripts: vi.fn(async () => undefined),
}));

import { syncContentScripts } from '../../src/background/registration';
import {
  handleCommand,
  handleContextMenuClick,
  handleStorageChanged,
  handleTabRemoved,
  handleTabUpdated,
  OPEN_TOOLBAR_MENU_ID,
} from '../../src/background/actions';
import { reportFrameCount, frameCountTotal } from '../../src/background/frameCounts';

let mock: ReturnType<typeof createChromeMock>;
let nextTabId = 5000;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
  vi.mocked(syncContentScripts).mockClear();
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

describe('open toolbar actions', () => {
  it('handleCommand("open-toolbar") sends toolbar:show to the active tab frame 0', async () => {
    const sendMessage = (mock.chrome.tabs as { sendMessage: ReturnType<typeof vi.fn> }).sendMessage;
    sendMessage.mockResolvedValue({ ok: true, data: {} });
    await handleCommand('open-toolbar');
    const calls = sendMessage.mock.calls.filter(([, msg]) => (msg as { type?: string }).type === 'toolbar:show');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toBe(1);
    expect(calls[0]?.[2]).toEqual({ frameId: 0 });
  });

  it('handleContextMenuClick routes the open-toolbar menu id', async () => {
    const sendMessage = (mock.chrome.tabs as { sendMessage: ReturnType<typeof vi.fn> }).sendMessage;
    sendMessage.mockResolvedValue({ ok: true, data: {} });
    await handleContextMenuClick({ menuItemId: OPEN_TOOLBAR_MENU_ID });
    const calls = sendMessage.mock.calls.filter(([, msg]) => (msg as { type?: string }).type === 'toolbar:show');
    expect(calls).toHaveLength(1);
  });

  it('ignores unknown commands and menu ids', async () => {
    const sendMessage = (mock.chrome.tabs as { sendMessage: ReturnType<typeof vi.fn> }).sendMessage;
    await handleCommand('nope');
    await handleContextMenuClick({ menuItemId: 'nope' });
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

describe('tab lifecycle', () => {
  it('handleTabRemoved clears frame counts and the badge', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, 3);
    expect(frameCountTotal(id)).toBe(3);
    handleTabRemoved(id);
    expect(frameCountTotal(id)).toBe(0);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });

  it('handleTabUpdated clears state only when the URL changed', async () => {
    const id = tabId();
    await reportFrameCount(id, 0, 2);
    handleTabUpdated(id, {});
    expect(frameCountTotal(id)).toBe(2);
    handleTabUpdated(id, { url: 'https://example.com/other' });
    expect(frameCountTotal(id)).toBe(0);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });
});

describe('storage changes', () => {
  it('re-syncs content scripts when settings change in local storage', async () => {
    await handleStorageChanged({ settings: {} }, 'local');
    expect(syncContentScripts).toHaveBeenCalledTimes(1);
  });

  it('ignores changes outside local storage or without a settings key', async () => {
    await handleStorageChanged({ settings: {} }, 'sync');
    await handleStorageChanged({ profiles: {} }, 'local');
    expect(syncContentScripts).not.toHaveBeenCalled();
  });

  it('ignores settings changes that leave the excluded host list untouched', async () => {
    const before = { excludedHosts: ['Example.com'] };
    const after = { excludedHosts: ['example.com'] };
    await handleStorageChanged({ settings: { oldValue: before, newValue: after } }, 'local');
    expect(syncContentScripts).not.toHaveBeenCalled();
    await handleStorageChanged(
      { settings: { oldValue: before, newValue: { excludedHosts: ['example.com', 'figma.com'] } } },
      'local',
    );
    expect(syncContentScripts).toHaveBeenCalledTimes(1);
  });

  it('serializes concurrent settings syncs', async () => {
    await Promise.all([
      handleStorageChanged({ settings: {} }, 'local'),
      handleStorageChanged({ settings: {} }, 'local'),
      handleStorageChanged({ settings: {} }, 'local'),
    ]);
    expect(syncContentScripts).toHaveBeenCalledTimes(3);
  });

  it('clears the active tab badge and counts when its host becomes excluded', async () => {
    const id = 1;
    await reportFrameCount(id, 0, 4);
    mock.store.set('settings', {
      schemaVersion: 1,
      autoDetect: true,
      style: 'blur',
      strength: 5,
      categories: {},
      holdOnShare: true,
      shareDetection: true,
      showToolbar: false,
      excludedHosts: ['example.com'],
    });
    await handleStorageChanged({ settings: {} }, 'local');
    expect(frameCountTotal(id)).toBe(0);
    expect(badgeText()).toHaveBeenLastCalledWith({ tabId: id, text: '' });
  });
});
