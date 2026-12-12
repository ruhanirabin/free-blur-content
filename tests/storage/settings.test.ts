// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { getSettings, setSettings } from '../../src/storage/settings';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getSettings', () => {
  it('returns defaults when nothing is stored', async () => {
    const settings = await getSettings();
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });

  it('merges stored values and keeps missing categories at defaults', async () => {
    mock.store.set('settings', { schemaVersion: 1, strength: 8, categories: { email: false, card: false } });
    const settings = await getSettings();
    expect(settings.strength).toBe(8);
    expect(settings.categories.email).toBe(false);
    expect(settings.categories.card).toBe(false);
    expect(settings.categories.ssn).toBe(DEFAULT_SETTINGS.categories.ssn);
    expect(settings.style).toBe(DEFAULT_SETTINGS.style);
  });

  it('falls back to defaults for invalid stored values', async () => {
    mock.store.set('settings', { schemaVersion: 1, strength: 999, style: 'neon', autoDetect: 'yes' });
    const settings = await getSettings();
    expect(settings.strength).toBe(10);
    expect(settings.style).toBe('blur');
    expect(settings.autoDetect).toBe(true);
  });
});

describe('setSettings', () => {
  it('persists merged settings and returns them', async () => {
    const next = await setSettings({ strength: 7, categories: { email: false } as never });
    expect(next.strength).toBe(7);
    expect(next.categories.email).toBe(false);
    expect(next.categories.card).toBe(true);
    const stored = mock.store.get('settings') as { strength: number };
    expect(stored.strength).toBe(7);
  });

  it('clamps strength into the 1..10 range and rounds to an integer', async () => {
    expect((await setSettings({ strength: 42 })).strength).toBe(10);
    expect((await setSettings({ strength: -3 })).strength).toBe(1);
    expect((await setSettings({ strength: 4.6 })).strength).toBe(5);
  });

  it('rejects a non-numeric strength', async () => {
    await expect(setSettings({ strength: 'high' as unknown as number })).rejects.toThrow();
  });

  it('rejects unknown top-level keys', async () => {
    await expect(setSettings({ bogus: true } as never)).rejects.toThrow(/Unknown setting/);
    await expect(setSettings({ schemaVersion: 1 } as never)).rejects.toThrow(/Unknown setting/);
  });

  it('rejects unknown category keys and non-boolean values', async () => {
    await expect(setSettings({ categories: { bogus: true } as never })).rejects.toThrow(/Unknown category/);
    await expect(setSettings({ categories: { email: 'yes' } as never })).rejects.toThrow(/boolean/);
  });

  it('serializes concurrent patches so neither is lost', async () => {
    await Promise.all([
      setSettings({ style: 'redact' }),
      setSettings({ strength: 9 }),
    ]);
    const settings = await getSettings();
    expect(settings.style).toBe('redact');
    expect(settings.strength).toBe(9);
  });
});

describe('newer schema versions', () => {
  it('refuses to read or overwrite settings saved by a newer version', async () => {
    const newer = { schemaVersion: 2, style: 'redact', strength: 9 };
    mock.store.set('settings', newer);
    await expect(getSettings()).rejects.toThrow(/newer version/);
    await expect(setSettings({ strength: 4 })).rejects.toThrow(/newer version/);
    expect(mock.store.get('settings')).toEqual(newer);
  });
});
