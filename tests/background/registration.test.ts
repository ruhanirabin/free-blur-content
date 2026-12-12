// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { syncContentScripts } from '../../src/background/registration';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;

type Scripting = {
  registerContentScripts: ReturnType<typeof vi.fn>;
  updateContentScripts: ReturnType<typeof vi.fn>;
  unregisterContentScripts: ReturnType<typeof vi.fn>;
  getRegisteredContentScripts: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function scripting(): Scripting {
  return mock.chrome.scripting as unknown as Scripting;
}

describe('syncContentScripts', () => {
  it('registers both scripts when permission is granted and nothing is registered', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(true);
    scripting().getRegisteredContentScripts.mockResolvedValue([]);
    await syncContentScripts();
    expect(scripting().registerContentScripts).toHaveBeenCalledTimes(1);
    const arg = scripting().registerContentScripts.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
    expect(arg).toHaveLength(2);
    const ids = arg.map((s) => s.id);
    expect(ids).toEqual(['fbc-content', 'fbc-share-main']);
    for (const script of arg) {
      expect(script.allFrames).toBe(true);
      expect(script.runAt).toBe('document_start');
      expect(script.matches).toEqual(['http://*/*', 'https://*/*']);
      expect(script.persistAcrossSessions).toBe(true);
    }
    expect(arg.find((s) => s.id === 'fbc-share-main')?.world).toBe('MAIN');
  });

  it('is idempotent: a second call updates instead of re-registering', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(true);
    scripting().getRegisteredContentScripts.mockResolvedValue([]);
    await syncContentScripts();
    scripting().getRegisteredContentScripts.mockResolvedValue([{ id: 'fbc-content' }, { id: 'fbc-share-main' }]);
    await syncContentScripts();
    expect(scripting().registerContentScripts).toHaveBeenCalledTimes(1);
    expect(scripting().updateContentScripts).toHaveBeenCalledTimes(1);
    const updated = scripting().updateContentScripts.mock.calls[0]?.[0] as Array<{ id: string }>;
    expect(updated.map((s) => s.id).sort()).toEqual(['fbc-content', 'fbc-share-main']);
  });

  it('applies excludeMatches from the excluded hosts setting', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(true);
    mock.store.set('settings', { schemaVersion: 1, excludedHosts: ['mail.google.com', 'bad host'] });
    scripting().getRegisteredContentScripts.mockResolvedValue([]);
    await syncContentScripts();
    const arg = scripting().registerContentScripts.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
    expect(arg).toHaveLength(2);
    for (const script of arg) {
      expect(script.excludeMatches).toEqual(['*://mail.google.com/*']);
    }
  });

  it('clears excludeMatches when the last excluded host is removed', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(true);
    mock.store.set('settings', { schemaVersion: 1, excludedHosts: [] });
    scripting().getRegisteredContentScripts.mockResolvedValue([{ id: 'fbc-content' }, { id: 'fbc-share-main' }]);
    await syncContentScripts();
    const updated = scripting().updateContentScripts.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
    expect(updated).toHaveLength(2);
    for (const script of updated) expect(script.excludeMatches).toEqual([]);
  });

  it('does not register scripts when settings cannot be read', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(true);
    (mock.chrome.storage as { local: { get: ReturnType<typeof vi.fn> } }).local.get.mockRejectedValue(
      new Error('storage unavailable'),
    );
    scripting().getRegisteredContentScripts.mockResolvedValue([]);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await syncContentScripts();
    expect(scripting().registerContentScripts).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('Free Blur Content could not update its content script registration.');
    error.mockRestore();
  });

  it('unregisters both scripts when permission is missing', async () => {    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(false);
    await syncContentScripts();
    expect(scripting().unregisterContentScripts).toHaveBeenCalledWith({ ids: ['fbc-content', 'fbc-share-main'] });
    expect(scripting().registerContentScripts).not.toHaveBeenCalled();
  });

  it('reports registration failures with a fixed message and does not throw', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(true);
    scripting().getRegisteredContentScripts.mockRejectedValue(new Error('boom'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(syncContentScripts()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('Free Blur Content could not update its content script registration.');
    error.mockRestore();
  });

  it('reports unregister failures with the fixed message', async () => {
    (mock.chrome.permissions as { contains: ReturnType<typeof vi.fn> }).contains.mockResolvedValue(false);
    scripting().unregisterContentScripts.mockRejectedValue(new Error('boom'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(syncContentScripts()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('Free Blur Content could not update its content script registration.');
    error.mockRestore();
  });
});
