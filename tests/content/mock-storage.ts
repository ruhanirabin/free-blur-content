// SPDX-License-Identifier: AGPL-3.0-or-later
import { vi } from 'vitest';
import type { SiteState, Settings } from '../../src/shared/types';

export const storageState = {
  site: new Map<string, SiteState>(),
  settings: {
    schemaVersion: 1,
    autoDetect: false,
    style: 'blur' as const,
    strength: 5,
    categories: {
      email: true, card: true, iban: true, ssn: true, license: true, phone: true, apikey: true,
      jwt: true, privatekey: true, dbconn: true, crypto: true, password: true,
      money: false, dob: false, address: false,
      domain: false, keyword: false, ip: false,
    },
    holdOnShare: true,
    shareDetection: true,
    showToolbar: false,
    excludedHosts: [],
    keywords: [],
  } as Settings,
};

export interface SiteWrite {
  origin: string;
  state: SiteState;
}

export const siteWrites: SiteWrite[] = [];

export const storageFlags = {
  failSiteWrites: false,
};

vi.mock('../../src/storage/settings', () => ({
  getSettings: async (): Promise<Settings> => ({
    ...storageState.settings,
    categories: { ...storageState.settings.categories },
  }),
  setSettings: async (patch: Partial<Settings>): Promise<Settings> => {
    Object.assign(storageState.settings, patch);
    return { ...storageState.settings, categories: { ...storageState.settings.categories } };
  },
}));

vi.mock('../../src/storage/site', () => ({
  getSiteState: async (origin: string): Promise<SiteState> =>
    storageState.site.get(origin) ?? { schemaVersion: 1, blurs: [] },
  setSiteState: async (origin: string, state: SiteState): Promise<void> => {
    if (storageFlags.failSiteWrites) throw new Error('storage unavailable');
    siteWrites.push({ origin, state: structuredClone(state) });
    storageState.site.set(origin, structuredClone(state));
  },
}));

export function resetStorage(): void {
  siteWrites.length = 0;
  storageFlags.failSiteWrites = false;
  storageState.site.clear();
  storageState.settings.autoDetect = false;
  storageState.settings.style = 'blur';
  storageState.settings.strength = 5;
}

export function storedSite(origin: string): SiteState {
  return storageState.site.get(origin) ?? { schemaVersion: 1, blurs: [] };
}

export function settingsState(): typeof storageState.settings {
  return storageState.settings;
}
