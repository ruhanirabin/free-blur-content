// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Message } from '../../src/shared/messages';
import type { BlurRecord, ProfileStore } from '../../src/shared/types';
import { handleMessage } from '../../src/background/router';
import { saveProfile } from '../../src/storage/profiles';
import { getSiteState } from '../../src/storage/site';
import { siteKey } from '../../src/shared/constants';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const sender = {} as chrome.runtime.MessageSender;

function makeBlur(selector: string): BlurRecord {
  return {
    id: crypto.randomUUID(),
    kind: 'element',
    style: 'blur',
    strength: 5,
    selector,
    fingerprint: `fp-${selector}`,
    createdAt: new Date().toISOString(),
  };
}

function tabsMock(): {
  query: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  sendMessage: ReturnType<typeof vi.fn>;
} {
  return mock.chrome.tabs as {
    query: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    sendMessage: ReturnType<typeof vi.fn>;
  };
}

function scanCalls(sendMessage: ReturnType<typeof vi.fn>): unknown[][] {
  return sendMessage.mock.calls.filter(([, msg]) => (msg as { type?: string }).type === 'scan:run');
}

describe('router', () => {
  it('returns an error result for an unknown message type and never throws', async () => {
    const result = await handleMessage({ type: 'nope:nope' } as unknown as Message, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/Unknown message type/);
  });

  it('returns an error result for non-object messages', async () => {
    const result = await handleMessage(42 as unknown as Message, sender);
    expect(result.ok).toBe(false);
  });

  it('serves settings:get with defaults', async () => {
    const result = await handleMessage({ type: 'settings:get' }, sender);
    expect(result.ok).toBe(true);
    if (result.ok && result.data !== null && typeof result.data === 'object' && !Array.isArray(result.data)) {
      expect(result.data).toMatchObject({ schemaVersion: 1, strength: 5 });
    }
  });

  it('applies settings:set and coerces strength', async () => {
    const result = await handleMessage({ type: 'settings:set', patch: { strength: 99 } }, sender);
    expect(result.ok).toBe(true);
    if (result.ok && result.data !== null && typeof result.data === 'object' && 'strength' in result.data) {
      expect((result.data as { strength: number }).strength).toBe(10);
    }
  });

  it('profile:apply replaces blurs and returns the skipped count from the top frame scan', async () => {
    const saved = await saveProfile('Work', 'https://example.com', [
      { id: 'b1', kind: 'element', style: 'blur', strength: 5, selector: 'main > div:nth-of-type(1)', fingerprint: 'fp', createdAt: new Date().toISOString() },
      { id: 'b2', kind: 'text', style: 'redact', strength: 7, createdAt: new Date().toISOString() },
    ]);
    (mock.chrome.tabs as { sendMessage: ReturnType<typeof vi.fn> }).sendMessage.mockImplementation(
      async (_tabId: number, msg: { type: string }, options?: { frameId?: number }) => {
        if (msg.type === 'scan:run' && options?.frameId === 0) {
          return { applied: 1, skipped: 1 };
        }
        return { applied: 2, skipped: 0 };
      },
    );
    const result = await handleMessage({ type: 'profile:apply', profileId: saved.id }, sender);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({ applied: 1, skipped: 1 });
    }
    const state = await getSiteState('https://example.com');
    expect(state.blurs).toHaveLength(2);
    expect(state.blurs[0]?.selector).toBe('main > div:nth-of-type(1)');
    expect(mock.store.has(siteKey('https://example.com'))).toBe(true);
  });

  it('profile:apply fails cleanly for a missing profile', async () => {
    const result = await handleMessage({ type: 'profile:apply', profileId: 'nope' }, sender);
    expect(result.ok).toBe(false);
  });

  it('profile:cycle returns null when no profiles exist', async () => {
    const result = await handleMessage({ type: 'profile:cycle' }, sender);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toBeNull();
  });

  it('profile:apply runs an ensure scan and then a top-frame scan for the result', async () => {
    const saved = await saveProfile('Work', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const { sendMessage } = tabsMock();
    sendMessage.mockResolvedValue({ applied: 1, skipped: 0 });
    const result = await handleMessage({ type: 'profile:apply', profileId: saved.id }, sender);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual({ applied: 1, skipped: 0 });
    const scans = scanCalls(sendMessage);
    expect(scans).toHaveLength(2);
    for (const scan of scans) {
      expect(scan[0]).toBe(1);
      expect(scan[2]).toEqual({ frameId: 0 });
    }
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('applies in order: ensure content, write site state, persist lastApplied, then scan', async () => {
    const saved = await saveProfile('Order', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const events: string[] = [];
    const { sendMessage } = tabsMock();
    sendMessage.mockImplementation(async (_tabId: number, msg: { type: string }) => {
      events.push(`message:${msg.type}`);
      return { applied: 1, skipped: 0 };
    });
    const storage = (mock.chrome.storage as { local: { set: ReturnType<typeof vi.fn> } }).local;
    const originalSet = storage.set.getMockImplementation() as (items: Record<string, unknown>) => Promise<void>;
    storage.set.mockImplementation(async (items: Record<string, unknown>) => {
      events.push(`write:${Object.keys(items).join(',')}`);
      await originalSet(items);
    });
    const result = await handleMessage({ type: 'profile:apply', profileId: saved.id }, sender);
    expect(result.ok).toBe(true);
    expect(events).toEqual([
      'message:scan:run',
      `write:${siteKey('https://example.com')}`,
      'write:profiles',
      'message:scan:run',
    ]);
  });

  it('leaves storage unchanged when the content script cannot be reached', async () => {
    const saved = await saveProfile('Unreachable', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const { sendMessage } = tabsMock();
    sendMessage.mockRejectedValue(new Error('Could not establish connection. Receiving end does not exist.'));
    const result = await handleMessage({ type: 'profile:apply', profileId: saved.id }, sender);
    expect(result.ok).toBe(false);
    expect(mock.store.has(siteKey('https://example.com'))).toBe(false);
    const store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBeUndefined();
    const scripting = mock.chrome.scripting as { executeScript: ReturnType<typeof vi.fn> };
    expect(scripting.executeScript).toHaveBeenCalledTimes(1);
  });

  it('serializes concurrent profile:apply calls without interleaving storage writes', async () => {
    const first = await saveProfile('First', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const second = await saveProfile('Second', 'https://example.com', [makeBlur('main > div:nth-of-type(2)')]);
    tabsMock().sendMessage.mockResolvedValue({ applied: 1, skipped: 0 });
    const storage = (mock.chrome.storage as { local: { set: ReturnType<typeof vi.fn> } }).local;
    const originalSet = storage.set.getMockImplementation() as (items: Record<string, unknown>) => Promise<void>;
    let activeWrites = 0;
    let maxActiveWrites = 0;
    storage.set.mockImplementation(async (items: Record<string, unknown>) => {
      activeWrites += 1;
      maxActiveWrites = Math.max(maxActiveWrites, activeWrites);
      await new Promise((resolve) => setTimeout(resolve, 5));
      try {
        await originalSet(items);
      } finally {
        activeWrites -= 1;
      }
    });
    const results = await Promise.all([
      handleMessage({ type: 'profile:apply', profileId: first.id }, sender),
      handleMessage({ type: 'profile:apply', profileId: second.id }, sender),
    ]);
    const [firstResult, secondResult] = results;
    expect(firstResult?.ok).toBe(true);
    expect(secondResult?.ok).toBe(true);
    if (!firstResult?.ok || !secondResult?.ok) throw new Error('Concurrent profile:apply failed.');
    expect(firstResult.data).toEqual({ applied: 1, skipped: 0 });
    expect(secondResult.data).toEqual({ applied: 1, skipped: 0 });
    expect(maxActiveWrites).toBe(1);
    const state = await getSiteState('https://example.com');
    expect(state.blurs.map((blur) => blur.selector)).toEqual(['main > div:nth-of-type(2)']);
    const store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBe(second.id);
  });

  it('profile:cycle runs an ensure scan and a top-frame scan and returns the applied counts', async () => {
    const saved = await saveProfile('Cycle', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const { sendMessage } = tabsMock();
    sendMessage.mockResolvedValue({ applied: 1, skipped: 0 });
    const result = await handleMessage({ type: 'profile:cycle' }, sender);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({ profileId: saved.id, name: 'Cycle', applied: 1, skipped: 0 });
    }
    const scans = scanCalls(sendMessage);
    expect(scans).toHaveLength(2);
    for (const scan of scans) {
      expect(scan[2]).toEqual({ frameId: 0 });
    }
  });

  it('cycle persists lastAppliedId only after a successful apply', async () => {
    const saved = await saveProfile('Cycle', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const { sendMessage } = tabsMock();
    sendMessage.mockRejectedValue(new Error('Could not establish connection. Receiving end does not exist.'));
    const failed = await handleMessage({ type: 'profile:cycle' }, sender);
    expect(failed.ok).toBe(false);
    let store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBeUndefined();
    sendMessage.mockResolvedValue({ applied: 1, skipped: 0 });
    const ok = await handleMessage({ type: 'profile:cycle' }, sender);
    expect(ok.ok).toBe(true);
    store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBe(saved.id);
  });

  it('cycle does not persist lastAppliedId when the final scan fails', async () => {
    await saveProfile('Cycle', 'https://example.com', [makeBlur('main > div:nth-of-type(1)')]);
    const { sendMessage } = tabsMock();
    let scans = 0;
    sendMessage.mockImplementation(async (_tabId: number, msg: { type: string }) => {
      if (msg.type === 'scan:run') {
        scans += 1;
        if (scans > 1) throw new Error('Scan failed.');
        return { applied: 0, skipped: 0 };
      }
      return {};
    });
    const result = await handleMessage({ type: 'profile:cycle' }, sender);
    expect(result.ok).toBe(false);
    const store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBeUndefined();
  });

  it('returns an error for blur:remove when the page could not be reached', async () => {
    const { sendMessage } = tabsMock();
    sendMessage.mockImplementation(async (_tabId: number, msg: { type: string }) => {
      if (msg.type === 'scan:run') return { applied: 0, skipped: 0 };
      throw new Error('Could not establish connection. Receiving end does not exist.');
    });
    const result = await handleMessage({ type: 'blur:remove', id: 'blur-1' }, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe('Could not reach the page. Reload the page and try again.');
  });

  it('returns an error for blur:clear when the page could not be reached', async () => {
    const { sendMessage } = tabsMock();
    sendMessage.mockImplementation(async (_tabId: number, msg: { type: string }) => {
      if (msg.type === 'scan:run') return { applied: 0, skipped: 0 };
      throw new Error('Could not establish connection. Receiving end does not exist.');
    });
    const result = await handleMessage({ type: 'blur:clear' }, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe('Could not reach the page. Reload the page and try again.');
  });

  it('returns an error for blur:clear when the broadcast gets no response', async () => {
    const { sendMessage } = tabsMock();
    sendMessage.mockImplementation(async (_tabId: number, msg: { type: string }) => {
      if (msg.type === 'scan:run') return { applied: 0, skipped: 0 };
      return undefined;
    });
    const result = await handleMessage({ type: 'blur:clear' }, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe('Could not reach the page. Reload the page and try again.');
  });

  it('treats a delivered blur:clear as success even without a data payload', async () => {
    const { sendMessage } = tabsMock();
    sendMessage.mockImplementation(async (_tabId: number, msg: { type: string }) => {
      if (msg.type === 'scan:run') return { applied: 0, skipped: 0 };
      return { ok: true, data: {} };
    });
    const result = await handleMessage({ type: 'blur:clear' }, sender);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual({});
  });

  it('returns a clear error for restricted tabs', async () => {
    (mock.chrome.tabs as { query: ReturnType<typeof vi.fn> }).query.mockResolvedValue([
      { id: 1, url: 'chrome://extensions' },
    ]);
    const result = await handleMessage({ type: 'scan:run' }, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/cannot run on this page/i);
  });

  it('returns a clear error for the Chrome Web Store', async () => {
    (mock.chrome.tabs as { query: ReturnType<typeof vi.fn> }).query.mockResolvedValue([
      { id: 1, url: 'https://chromewebstore.google.com/detail/abc' },
    ]);
    const result = await handleMessage({ type: 'scan:run' }, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/Chrome Web Store/);
  });

  it('returns a clear error for discarded tabs', async () => {
    (mock.chrome.tabs as { get: ReturnType<typeof vi.fn> }).get.mockResolvedValue({
      id: 1,
      url: 'https://example.com/page',
      discarded: true,
    });
    const result = await handleMessage({ type: 'scan:run' }, sender);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/discarded/i);
  });

  it('targets the active tab for requests sent from a tab-hosted extension page', async () => {
    const { sendMessage, get } = tabsMock();
    sendMessage.mockResolvedValue({ id: 'blur-1', kind: 'text', style: 'blur', strength: 5, fingerprint: 'fp', createdAt: new Date().toISOString() });
    const extensionSender = {
      tab: { id: 99 },
      url: 'chrome-extension://abcdefghijklmnop/options.html',
    } as chrome.runtime.MessageSender;
    const result = await handleMessage(
      { type: 'blur:add', blur: { kind: 'text', style: 'blur', strength: 5, fingerprint: 'fp' } },
      extensionSender,
    );
    expect(result.ok).toBe(true);
    const addCalls = sendMessage.mock.calls.filter(([, msg]) => (msg as { type?: string }).type === 'blur:add');
    expect(addCalls).toHaveLength(1);
    expect(addCalls[0]?.[0]).toBe(1);
    expect(addCalls[0]?.[2]).toEqual({ frameId: 0 });
    expect(get).toHaveBeenCalledWith(1);
    expect(sendMessage.mock.calls.every(([tabId]) => tabId === 1)).toBe(true);
  });

  it('share:started and share:ended drive the badge without a sender tab', async () => {
    const withTab = { tab: { id: 42 } } as chrome.runtime.MessageSender;
    const started = await handleMessage({ type: 'share:started', origin: 'https://example.com' }, withTab);
    expect(started.ok).toBe(true);
    const action = mock.chrome.action as { setBadgeText: ReturnType<typeof vi.fn> };
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: 'LIVE' });
    const ended = await handleMessage({ type: 'share:ended', origin: 'https://example.com' }, withTab);
    expect(ended.ok).toBe(true);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 42, text: '' });
  });
});

describe('router blur:stats and toolbar:show', () => {
  it('aggregates blur:stats counts across frames into the badge', async () => {
    const action = mock.chrome.action as { setBadgeText: ReturnType<typeof vi.fn> };
    const frameA = { tab: { id: 9001 }, frameId: 0 } as chrome.runtime.MessageSender;
    const frameB = { tab: { id: 9001 }, frameId: 2 } as chrome.runtime.MessageSender;
    await handleMessage({ type: 'blur:stats', count: 2 }, frameA);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 9001, text: '2' });
    await handleMessage({ type: 'blur:stats', count: 3 }, frameB);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 9001, text: '5' });
    await handleMessage({ type: 'blur:stats', count: 0 }, frameB);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 9001, text: '2' });
  });

  it('clamps invalid blur:stats payloads instead of throwing', async () => {
    const sender = { tab: { id: 9002 }, frameId: 0 } as chrome.runtime.MessageSender;
    const result = await handleMessage({ type: 'blur:stats', count: Number.NaN }, sender);
    expect(result.ok).toBe(true);
    const negative = await handleMessage({ type: 'blur:stats', count: -4 }, sender);
    expect(negative.ok).toBe(true);
  });

  it('toolbar:show forwards to the active tab frame 0 and returns {}', async () => {
    const { sendMessage } = tabsMock();
    sendMessage.mockResolvedValue({});
    const result = await handleMessage({ type: 'toolbar:show' }, sender);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual({});
    const calls = sendMessage.mock.calls.filter(([, msg]) => (msg as { type?: string }).type === 'toolbar:show');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toBe(1);
    expect(calls[0]?.[2]).toEqual({ frameId: 0 });
  });

  it('toolbar:show surfaces an error when the page cannot be reached', async () => {
    const { sendMessage } = tabsMock();
    sendMessage.mockRejectedValue(new Error('Could not establish connection. Receiving end does not exist.'));
    const result = await handleMessage({ type: 'toolbar:show' }, sender);
    expect(result.ok).toBe(false);
  });

  it('share:ended restores the aggregated count badge', async () => {
    const action = mock.chrome.action as { setBadgeText: ReturnType<typeof vi.fn> };
    const frame = { tab: { id: 9003 }, frameId: 0 } as chrome.runtime.MessageSender;
    await handleMessage({ type: 'blur:stats', count: 4 }, frame);
    await handleMessage({ type: 'share:started', origin: 'https://example.com' }, frame);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 9003, text: 'LIVE' });
    await handleMessage({ type: 'share:ended', origin: 'https://example.com' }, frame);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 9003, text: '4' });
  });
});
