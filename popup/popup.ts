// SPDX-License-Identifier: AGPL-3.0-or-later
import { sendMessage } from '../src/shared/messages';
import type { BlurStyle, Settings } from '../src/shared/types';
import { siteKey } from '../src/shared/constants';
import { DONATION_URL } from '../src/shared/constants';
import { getSiteState, setSiteState } from '../src/storage/site';
import { byId, setStatus } from '../src/ui/dom';
import { getActiveTabOrigin } from '../src/ui/activeTab';
import { eligibleProfiles } from '../src/ui/profiles';
import { hostFromOrigin, toggleExcludedHost } from '../src/ui/exclusions';
import { formatError } from '../src/ui/format';

const PERMISSION_ORIGINS = ['http://*/*', 'https://*/*'];

const originEl = byId<HTMLParagraphElement>('origin');
const versionEl = byId<HTMLParagraphElement>('version');
const openOptionsButton = byId<HTMLButtonElement>('open-options');
const donateLink = byId<HTMLAnchorElement>('donate-link');
const pageWarning = byId<HTMLParagraphElement>('page-warning');
const permissionStatus = byId<HTMLParagraphElement>('permission-status');
const permissionButton = byId<HTMLButtonElement>('permission-button');
const siteAutoDetect = byId<HTMLInputElement>('site-auto-detect');
const siteAutoDetectHint = byId<HTMLParagraphElement>('site-auto-detect-hint');
const siteShare = byId<HTMLInputElement>('site-share');
const siteShareHint = byId<HTMLParagraphElement>('site-share-hint');
const siteExcluded = byId<HTMLInputElement>('site-excluded');
const siteExcludedNote = byId<HTMLParagraphElement>('site-excluded-note');
const openToolbarButton = byId<HTMLButtonElement>('open-toolbar');
const styleSelect = byId<HTMLSelectElement>('style-select');
const strengthRange = byId<HTMLInputElement>('strength-range');
const strengthValue = byId<HTMLOutputElement>('strength-value');
const blurSelectionButton = byId<HTMLButtonElement>('blur-selection');
const blurElementButton = byId<HTMLButtonElement>('blur-element');
const blurRegionButton = byId<HTMLButtonElement>('blur-region');
const scanButton = byId<HTMLButtonElement>('scan-now');
const clearButton = byId<HTMLButtonElement>('clear-blurs');
const profileSelect = byId<HTMLSelectElement>('profile-select');
const applyProfileButton = byId<HTMLButtonElement>('apply-profile');
const profileNameInput = byId<HTMLInputElement>('profile-name');
const saveProfileButton = byId<HTMLButtonElement>('save-profile');
const nextProfileButton = byId<HTMLButtonElement>('next-profile');
const statusEl = byId<HTMLParagraphElement>('status');

let origin: string | null = null;
let settings: Settings | null = null;
let pageUsable = false;
let permissionGranted = false;

function errorText(error: unknown): string {
  return error instanceof Error && error.message.length > 0 ? error.message : 'Something went wrong.';
}

function showError(error: unknown): void {
  setStatus(statusEl, errorText(error), 'error');
}

function run(task: () => Promise<void>): void {
  void task().catch(showError);
}

function currentHost(): string | null {
  return hostFromOrigin(origin);
}

function isExcluded(): boolean {
  const host = currentHost();
  return host !== null && settings !== null && settings.excludedHosts.includes(host);
}

function applyInteractivity(): void {
  const excluded = isExcluded();
  const enabled = pageUsable && !excluded;
  for (const el of [
    blurSelectionButton,
    blurElementButton,
    blurRegionButton,
    scanButton,
    clearButton,
    applyProfileButton,
    saveProfileButton,
    nextProfileButton,
    profileSelect,
    profileNameInput,
    styleSelect,
    strengthRange,
    openToolbarButton,
  ]) {
    el.disabled = !enabled;
  }
  const togglesEnabled = permissionGranted && pageUsable && !excluded;
  siteAutoDetect.disabled = !togglesEnabled;
  siteShare.disabled = !togglesEnabled;
  if (excluded) {
    siteAutoDetect.checked = false;
    siteShare.checked = false;
    siteAutoDetectHint.hidden = true;
    siteShareHint.hidden = true;
  } else {
    siteAutoDetectHint.hidden = togglesEnabled;
    siteShareHint.hidden = togglesEnabled;
  }
  siteExcluded.checked = excluded;
  siteExcluded.disabled = !pageUsable || currentHost() === null;
  siteExcludedNote.hidden = !excluded;
}

async function refreshPermission(): Promise<boolean> {
  const granted = await chrome.permissions.contains({ origins: PERMISSION_ORIGINS });
  permissionStatus.textContent = granted
    ? 'Site access granted. Detection runs locally.'
    : 'Site access not granted. Auto-detect and share detection are off.';
  permissionButton.textContent = granted ? 'Remove site access' : 'Allow auto-detect on all sites';
  permissionGranted = granted;
  applyInteractivity();
  return granted;
}

function applySettings(next: Settings): void {
  settings = next;
  styleSelect.value = next.style;
  strengthRange.value = String(next.strength);
  strengthValue.value = String(next.strength);
}

async function loadSettings(): Promise<void> {
  const result = await sendMessage({ type: 'settings:get' });
  if (!result.ok) {
    settings = null;
    setStatus(statusEl, formatError(result), 'error');
    return;
  }
  applySettings(result.data);
  applyInteractivity();
}

async function refreshSiteToggles(): Promise<void> {
  if (!origin || !settings) return;
  const site = await getSiteState(origin);
  siteAutoDetect.checked = site.autoDetect ?? settings.autoDetect;
  siteShare.checked = site.shareDetection ?? settings.shareDetection;
  applyInteractivity();
}

async function updateSiteToggle(
  key: 'autoDetect' | 'shareDetection',
  value: boolean,
  input: HTMLInputElement,
): Promise<void> {
  if (!origin) return;
  try {
    const site = await getSiteState(origin);
    site[key] = value;
    await setSiteState(origin, site);
  } catch (error) {
    input.checked = !value;
    showError(error);
  }
}

async function refreshProfiles(): Promise<void> {
  const result = await sendMessage({ type: 'profile:list' });
  profileSelect.replaceChildren();
  if (!result.ok) {
    setStatus(statusEl, formatError(result), 'error');
    return;
  }
  const eligible = eligibleProfiles(result.data, origin);
  if (eligible.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No profiles for this site';
    profileSelect.append(option);
    applyProfileButton.disabled = true;
    return;
  }
  applyProfileButton.disabled = origin === null || isExcluded();
  for (const profile of eligible) {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = profile.origin ? `${profile.name} (${profile.origin})` : profile.name;
    profileSelect.append(option);
  }
}

async function init(): Promise<void> {
  versionEl.textContent = `v${chrome.runtime.getManifest().version}`;
  donateLink.href = DONATION_URL;
  origin = await getActiveTabOrigin();
  if (!origin) {
    originEl.textContent = 'No site';
    pageWarning.hidden = false;
    pageUsable = false;
    applyInteractivity();
  } else {
    originEl.textContent = origin;
    pageUsable = true;
  }

  await loadSettings();
  await refreshSiteToggles();
  await refreshPermission();
  await refreshProfiles();
}

permissionButton.addEventListener('click', () => {
  if (permissionGranted) {
    run(async () => {
      await chrome.permissions.remove({ origins: PERMISSION_ORIGINS });
      await refreshPermission();
    });
    return;
  }
  const requested = chrome.permissions.request({ origins: PERMISSION_ORIGINS });
  run(async () => {
    await requested;
    await refreshPermission();
  });
});

siteAutoDetect.addEventListener('change', () => {
  run(() => updateSiteToggle('autoDetect', siteAutoDetect.checked, siteAutoDetect));
});
siteShare.addEventListener('change', () => {
  run(() => updateSiteToggle('shareDetection', siteShare.checked, siteShare));
});

siteExcluded.addEventListener('change', () => {
  run(async () => {
    const host = currentHost();
    if (!host || !settings) {
      siteExcluded.checked = false;
      return;
    }
    const previous = settings.excludedHosts;
    const next = toggleExcludedHost(previous, host, siteExcluded.checked);
    const result = await sendMessage({ type: 'settings:set', patch: { excludedHosts: next } });
    if (!result.ok) {
      siteExcluded.checked = !siteExcluded.checked;
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    settings = result.data;
    applyInteractivity();
  });
});

openOptionsButton.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

openToolbarButton.addEventListener('click', () => {
  run(async () => {
    const result = await sendMessage({ type: 'toolbar:show' });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    window.close();
  });
});

styleSelect.addEventListener('change', () => {
  run(async () => {
    const result = await sendMessage({ type: 'settings:set', patch: { style: styleSelect.value as BlurStyle } });
    if (!result.ok) setStatus(statusEl, formatError(result), 'error');
  });
});

strengthRange.addEventListener('input', () => {
  strengthValue.value = strengthRange.value;
});
strengthRange.addEventListener('change', () => {
  run(async () => {
    const strength = Number.parseInt(strengthRange.value, 10);
    const result = await sendMessage({ type: 'settings:set', patch: { strength } });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
    } else {
      settings = result.data;
    }
  });
});

blurSelectionButton.addEventListener('click', () => {
  run(async () => {
    if (!settings) {
      setStatus(statusEl, 'Settings are unavailable.', 'error');
      return;
    }
    const result = await sendMessage({
      type: 'blur:add',
      blur: { kind: 'text', style: settings.style, strength: settings.strength, fingerprint: '' },
    });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    setStatus(statusEl, 'Selection blurred.', 'success');
  });
});

blurElementButton.addEventListener('click', () => {
  run(async () => {
    const result = await sendMessage({ type: 'blur:pick', mode: 'element' });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    window.close();
  });
});

blurRegionButton.addEventListener('click', () => {
  run(async () => {
    const result = await sendMessage({ type: 'blur:pick', mode: 'region' });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    window.close();
  });
});

scanButton.addEventListener('click', () => {
  run(async () => {
    const result = await sendMessage({ type: 'scan:run' });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    setStatus(statusEl, `Scan done: ${result.data.applied} applied, ${result.data.skipped} skipped`, 'success');
  });
});

clearButton.addEventListener('click', () => {
  run(async () => {
    const result = await sendMessage({ type: 'blur:clear' });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    setStatus(statusEl, 'All blur removed from this page.', 'success');
  });
});

applyProfileButton.addEventListener('click', () => {
  run(async () => {
    const profileId = profileSelect.value;
    if (!profileId) {
      setStatus(statusEl, 'Choose a profile first.', 'error');
      return;
    }
    const result = await sendMessage({ type: 'profile:apply', profileId });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    setStatus(statusEl, `Applied: ${result.data.applied}, skipped: ${result.data.skipped}`, 'success');
  });
});

saveProfileButton.addEventListener('click', () => {
  run(async () => {
    const name = profileNameInput.value.trim();
    if (!name) {
      setStatus(statusEl, 'Enter a profile name.', 'error');
      return;
    }
    const result = await sendMessage({ type: 'profile:save', name });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    profileNameInput.value = '';
    setStatus(statusEl, `Saved profile "${result.data.name}".`, 'success');
    await refreshProfiles();
  });
});

nextProfileButton.addEventListener('click', () => {
  run(async () => {
    const result = await sendMessage({ type: 'profile:cycle' });
    if (!result.ok) {
      setStatus(statusEl, formatError(result), 'error');
      return;
    }
    if (!result.data) {
      setStatus(statusEl, 'No profiles to cycle.', 'info');
      return;
    }
    setStatus(statusEl, `Applied "${result.data.name}": ${result.data.applied} applied, ${result.data.skipped} skipped`, 'success');
    await refreshProfiles();
  });
});

chrome.storage.onChanged?.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.settings) {
    run(async () => {
      await loadSettings();
      await refreshSiteToggles();
    });
  }
  if (changes.profiles) {
    run(() => refreshProfiles());
  }
  if (origin !== null && changes[siteKey(origin)]) {
    run(() => refreshSiteToggles());
  }
});

run(init);
