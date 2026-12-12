// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Profile, ScanResult } from '../shared/types';
import { getSiteState, setSiteState } from '../storage/site';
import {
  nextProfile,
  profileToBlurs,
  readProfileStore,
  writeProfileStore,
  withProfileLock,
} from '../storage/profiles';
import { asScanResult, ensureContent, sendToTab } from './tabMessaging';

async function writeSiteStateFromProfile(tabId: number, origin: string, profile: Profile): Promise<void> {
  await ensureContent(tabId);
  const state = await getSiteState(origin);
  await setSiteState(origin, { ...state, schemaVersion: 1, blurs: profileToBlurs(profile) });
}

async function persistLastApplied(id: string): Promise<void> {
  const store = await readProfileStore();
  store.lastAppliedId = id;
  await writeProfileStore(store);
}

async function scanTopFrame(tabId: number): Promise<ScanResult> {
  return asScanResult(await sendToTab(tabId, { type: 'scan:run' }, 0));
}

export function applyProfileToTab(tabId: number, origin: string, profile: Profile): Promise<ScanResult> {
  return withProfileLock(async () => {
    await writeSiteStateFromProfile(tabId, origin, profile);
    await persistLastApplied(profile.id);
    return scanTopFrame(tabId);
  });
}

export interface ProfileCycleOutcome {
  profile: Profile;
  result: ScanResult;
}

export function cycleProfileToTab(tabId: number, origin: string): Promise<ProfileCycleOutcome | null> {
  return withProfileLock(async () => {
    const store = await readProfileStore();
    const profile = nextProfile(store, origin);
    if (!profile) return null;
    await writeSiteStateFromProfile(tabId, origin, profile);
    const result = await scanTopFrame(tabId);
    await persistLastApplied(profile.id);
    return { profile, result };
  });
}
