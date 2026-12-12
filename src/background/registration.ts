// SPDX-License-Identifier: AGPL-3.0-or-later
const SCRIPT_IDS = ['fbc-content', 'fbc-share-main'] as const;
const MATCHES = ['http://*/*', 'https://*/*'];
const SYNC_ERROR = 'Free Blur Content could not update its content script registration.';

function scriptDefinitions(): chrome.scripting.RegisteredContentScript[] {
  const base = {
    matches: [...MATCHES],
    allFrames: true,
    persistAcrossSessions: true,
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
    const definitions = scriptDefinitions();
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
