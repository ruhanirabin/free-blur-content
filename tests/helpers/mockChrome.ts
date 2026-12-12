// SPDX-License-Identifier: AGPL-3.0-or-later
import { vi } from 'vitest';

export interface ChromeMock {
  store: Map<string, unknown>;
  chrome: Record<string, unknown>;
}

export function createChromeMock(): ChromeMock {
  const store = new Map<string, unknown>();
  const storageLocal = {
    get: vi.fn(async (key?: string | string[] | Record<string, unknown> | null) => {
      if (key === undefined || key === null) return Object.fromEntries(store);
      if (typeof key === 'string') {
        return store.has(key) ? { [key]: store.get(key) } : {};
      }
      if (Array.isArray(key)) {
        const out: Record<string, unknown> = {};
        for (const k of key) if (store.has(k)) out[k] = store.get(k);
        return out;
      }
      const out: Record<string, unknown> = {};
      for (const [k, fallback] of Object.entries(key)) out[k] = store.has(k) ? store.get(k) : fallback;
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(items)) store.set(k, structuredClone(v));
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    }),
    clear: vi.fn(async () => {
      store.clear();
    }),
  };
  const chrome = {
    storage: { local: storageLocal, onChanged: { addListener: vi.fn() } },
    permissions: {
      contains: vi.fn(async () => false),
      onAdded: { addListener: vi.fn() },
      onRemoved: { addListener: vi.fn() },
    },
    scripting: {
      registerContentScripts: vi.fn(async () => undefined),
      updateContentScripts: vi.fn(async () => undefined),
      unregisterContentScripts: vi.fn(async () => undefined),
      getRegisteredContentScripts: vi.fn(async () => [] as Array<{ id: string }>),
      executeScript: vi.fn(async () => [{}]),
    },
    tabs: {
      query: vi.fn(async () => [{ id: 1, url: 'https://example.com/page' }]),
      get: vi.fn(async () => ({ id: 1, url: 'https://example.com/page' })),
      sendMessage: vi.fn(async () => ({})),
      onRemoved: { addListener: vi.fn() },
      onUpdated: { addListener: vi.fn() },
    },
    runtime: {
      onMessage: { addListener: vi.fn() },
      onInstalled: { addListener: vi.fn() },
      onStartup: { addListener: vi.fn() },
      sendMessage: vi.fn(async () => ({ ok: true, data: {} })),
    },
    contextMenus: {
      create: vi.fn(),
      removeAll: vi.fn(async () => undefined),
      onClicked: { addListener: vi.fn() },
    },
    commands: {
      onCommand: { addListener: vi.fn() },
    },
    action: {
      setBadgeText: vi.fn(async () => undefined),
      setBadgeBackgroundColor: vi.fn(async () => undefined),
      setBadgeTextColor: vi.fn(async () => undefined),
    },
  };
  return { store, chrome };
}
