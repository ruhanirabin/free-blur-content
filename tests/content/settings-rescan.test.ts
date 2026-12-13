// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { CategoryToggles } from '../../src/shared/types';

type ChangedListener = (
  changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  areaName: string,
) => void;

interface StoredSettings {
  schemaVersion: number;
  autoDetect: boolean;
  style: 'blur';
  strength: number;
  categories: CategoryToggles;
  holdOnShare: boolean;
  shareDetection: boolean;
  showToolbar: boolean;
  excludedHosts: string[];
  keywords: string[];
}

const changedListeners: ChangedListener[] = [];
let storedSettings: StoredSettings;

function categoryToggles(overrides: Partial<CategoryToggles> = {}): CategoryToggles {
  return {
    email: true, card: true, iban: true, ssn: true, license: true, phone: true, apikey: true,
    jwt: true, privatekey: true, dbconn: true, crypto: true, password: true,
    money: false, dob: false, address: false, domain: false, keyword: false, ip: false,
    ...overrides,
  };
}

function defaultSettings(): StoredSettings {
  return {
    schemaVersion: 1,
    autoDetect: true,
    style: 'blur',
    strength: 5,
    categories: categoryToggles(),
    holdOnShare: true,
    shareDetection: true,
    showToolbar: false,
    excludedHosts: [],
    keywords: [],
  };
}

function stubChrome(): void {
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'settings-rescan-runtime',
      onMessage: { addListener: () => undefined },
      sendMessage: vi.fn(async () => ({ ok: true, data: {} })),
    },
    storage: {
      local: {
        get: vi.fn(async (key?: string) =>
          key === 'settings' ? { settings: structuredClone(storedSettings) } : {},
        ),
        set: vi.fn(async () => undefined),
      },
      onChanged: {
        addListener: (listener: ChangedListener) => {
          changedListeners.push(listener);
        },
      },
    },
  });
}

async function waitFor(check: () => boolean, timeout = 2000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeout) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function emitSettingsChange(oldValue: unknown, newValue: unknown): void {
  for (const listener of changedListeners) {
    listener({ settings: { oldValue, newValue } }, 'local');
  }
}

beforeAll(async () => {
  storedSettings = defaultSettings();
  stubChrome();
  await import('../../src/content/index');
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  storedSettings = defaultSettings();
  document.body.innerHTML = '<p>server log-upload-os.hoyoverse.com responded</p>';
});

describe('settings changes rescans open pages', () => {
  it('blurs a domain after the Domain category is turned on without a reload', async () => {
    await waitFor(() => document.querySelectorAll('[data-fbc="auto"]').length === 0);

    const oldValue = structuredClone(storedSettings);
    storedSettings.categories = categoryToggles({ domain: true });
    emitSettingsChange(oldValue, structuredClone(storedSettings));

    await waitFor(() => document.querySelectorAll('[data-fbc="auto"]').length === 1);
    const span = document.querySelector('[data-fbc="auto"]');
    expect(span?.textContent).toBe('log-upload-os.hoyoverse.com');
    expect(span?.getAttribute('data-fbc-category')).toBe('domain');
  });

  it('blurs new keywords after they are added without a reload', async () => {
    document.body.innerHTML = '<p>project falcon is shipping</p>';
    await waitFor(() => document.querySelectorAll('[data-fbc="auto"]').length === 0);

    const oldValue = structuredClone(storedSettings);
    storedSettings.keywords = ['project falcon'];
    storedSettings.categories = categoryToggles({ keyword: true });
    emitSettingsChange(oldValue, structuredClone(storedSettings));

    await waitFor(() => document.querySelectorAll('[data-fbc="auto"]').length === 1);
    expect(document.querySelector('[data-fbc="auto"]')?.textContent).toBe('project falcon');
  });
});
