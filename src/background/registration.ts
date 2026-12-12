// SPDX-License-Identifier: AGPL-3.0-or-later
import { exclusionMatches } from '../shared/exclusions';
import { getSettings } from '../storage/settings';

const SCRIPT_IDS = ['fbc-content', 'fbc-share-main'] as const;
const MATCHES = ['http://*/*', 'https://*/*'];
const SYNC_ERROR = 'Free Blur Content could not update its content script registration.';

async function readExclusions(): Promise<string[]> {
  const settings = await getSettings();
  return exclusionMatches(settings.excludedHosts);
}

function scriptDefinitions(excludeMatches: string[]): chrome.scripting.RegisteredContentScript[] {
  const base = {
    matches: [...MATCHES],
    allFrames: true,
    persistAcrossSessions: true,
    excludeMatches: [...excludeMatches],
  };
  return [
    { id: 'fbc-content', js: ['content.js'], runAt: 'document_start', ...base },
    { id: 'fbc-share-main', js: ['share-main.js'], world: 'MAIN', runAt: 'document_start', ...base },
  ];
}

export async function syncContentScripts(): Promise<void> {
  try {
    const granted = await chrome.permissions.contains({ origins: [...MATCHES] });
    if (!granted) {
      await chrome.scripting.unregisterContentScripts({ ids: [...SCRIPT_IDS] });
      return;
    }
    const excludeMatches = await readExclusions();
    const definitions = scriptDefinitions(excludeMatches);
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [...SCRIPT_IDS] });
    const existingIds = new Set(existing.map((script) => script.id));
    const toRegister = definitions.filter((definition) => !existingIds.has(definition.id));
    const toUpdate = definitions.filter((definition) => existingIds.has(definition.id));
    if (toUpdate.length > 0) {
      await chrome.scripting.updateContentScripts(toUpdate);
    }
    if (toRegister.length > 0) {
      await chrome.scripting.registerContentScripts(toRegister);
    }
  } catch {
    console.error(SYNC_ERROR);
  }
}

export const CONTENT_SCRIPT_IDS = SCRIPT_IDS;
