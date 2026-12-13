// SPDX-License-Identifier: AGPL-3.0-or-later
import { sendMessage } from '../src/shared/messages';
import type { ApiResult, BlurStyle, Category, CategoryToggles, Profile, Settings } from '../src/shared/types';
import { CATEGORIES } from '../src/shared/types';
import { DONATION_URL } from '../src/shared/constants';
import { getSettings, setSettings } from '../src/storage/settings';
import { MAX_IMPORT_BYTES } from '../src/storage/profiles';
import { byId } from '../src/ui/dom';
import { formatTime, formatError } from '../src/ui/format';
import { nextDeleteConfirm } from '../src/ui/profiles';
import { excludedCountLabel, parseExcludedHostsText } from '../src/ui/exclusions';
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH, parseKeywordsText } from '../src/shared/keywords';

const CATEGORY_META: Record<Category, { label: string; description: string; heuristic: boolean }> = {
  email: { label: 'Email addresses', description: 'Standard email addresses.', heuristic: false },
  card: { label: 'Payment cards', description: 'Card numbers that pass the Luhn check.', heuristic: false },
  iban: { label: 'IBANs', description: 'International bank account numbers with mod-97 validation.', heuristic: false },
  ssn: { label: 'US SSNs', description: 'Social Security numbers in dashed form.', heuristic: false },
  license: { label: 'License numbers', description: "Driver's license numbers, such as QX-7319-4402, and numbers after a license label.", heuristic: false },
  phone: { label: 'Phone numbers', description: 'Phone numbers with a minimum digit count.', heuristic: false },
  apikey: { label: 'API keys', description: 'Known key prefixes from AWS, GitHub, Stripe, Google, and Slack.', heuristic: false },
  jwt: { label: 'JSON Web Tokens', description: 'Three base64url segments with an alg header.', heuristic: false },
  privatekey: { label: 'Private keys', description: 'PEM private key blocks.', heuristic: false },
  dbconn: { label: 'Database connections', description: 'Connection strings with embedded credentials.', heuristic: false },
  crypto: { label: 'Crypto addresses', description: 'Bitcoin and Ethereum addresses.', heuristic: false },
  password: { label: 'Password fields', description: 'Values in password input fields.', heuristic: false },
  money: { label: 'Amounts', description: 'Currency amounts. Off by default; heuristic.', heuristic: true },
  dob: { label: 'Dates of birth', description: 'Dates that look like birth dates, including day-first dates in their own field. Off by default; heuristic.', heuristic: true },
  address: { label: 'Addresses', description: 'Postal addresses, including values after a billing or shipping address label. Off by default; heuristic.', heuristic: true },
  domain: { label: 'Domain names', description: 'Bare domain names such as example.com. Off by default; heuristic.', heuristic: true },
  keyword: { label: 'Keywords', description: 'Your own list of words or phrases to blur. Case-insensitive. Off by default.', heuristic: false },
  ip: { label: 'IP addresses', description: 'IPv4 and IPv6 addresses such as 192.168.0.1 or 2606:4700::1111. Off by default.', heuristic: false },
};

const autoDetect = byId<HTMLInputElement>('auto-detect');
const shareDetection = byId<HTMLInputElement>('share-detection');
const holdOnShare = byId<HTMLInputElement>('hold-on-share');
const showToolbar = byId<HTMLInputElement>('show-toolbar');
const excludedHosts = byId<HTMLTextAreaElement>('excluded-hosts');
const saveExcludedHosts = byId<HTMLButtonElement>('save-excluded-hosts');
const excludedCount = byId<HTMLParagraphElement>('excluded-count');
const keywordsField = byId<HTMLTextAreaElement>('keywords');
const saveKeywordsButton = byId<HTMLButtonElement>('save-keywords');
const keywordsCount = byId<HTMLParagraphElement>('keywords-count');
const styleSelect = byId<HTMLSelectElement>('style-select');
const strengthRange = byId<HTMLInputElement>('strength-range');
const strengthValue = byId<HTMLOutputElement>('strength-value');
const categoriesContainer = byId<HTMLDivElement>('categories');
const profileList = byId<HTMLDivElement>('profile-list');
const profilesEmpty = byId<HTMLParagraphElement>('profiles-empty');
const importFile = byId<HTMLInputElement>('import-file');
const donationLink = byId<HTMLAnchorElement>('donation-link');
const toastEl = byId<HTMLDivElement>('toast');
const versionLabel = byId<HTMLParagraphElement>('version');

let settings: Settings | null = null;
let armedDeleteId: string | null = null;

function icon(templateId: string): SVGElement {
  const template = byId<HTMLTemplateElement>(templateId);
  const svg = template.content.firstElementChild;
  if (!(svg instanceof SVGElement)) throw new Error(`Missing icon: ${templateId}`);
  return svg.cloneNode(true) as SVGElement;
}

function iconButton(label: string, templateId: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.classList.add('button-with-icon');
  button.append(icon(templateId), document.createTextNode(label));
  return button;
}

function errorText(error: unknown): string {
  return error instanceof Error && error.message.length > 0 ? error.message : 'Something went wrong.';
}

function keywordCountLabel(keywords: string[]): string {
  if (keywords.length === 0) return 'No keywords';
  return `${keywords.length} keyword${keywords.length === 1 ? '' : 's'}`;
}

let toastTimer: number | undefined;

function showToast(message: string, kind: 'info' | 'success' | 'error' = 'info'): void {
  toastEl.textContent = message;
  toastEl.dataset.kind = kind;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('visible'));
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('visible');
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 200);
  }, 4000);
}

function showError(error: unknown): void {
  showToast(errorText(error), 'error');
}

function run(task: () => Promise<void>): void {
  void task().catch(showError);
}

function reportError(result: ApiResult<unknown>): void {
  showToast(formatError(result) || 'Something went wrong.', 'error');
}

async function savePatch(patch: Parameters<typeof setSettings>[0]): Promise<void> {
  try {
    settings = await setSettings(patch);
    showToast('Saved.', 'success');
  } catch (error) {
    showError(error);
  }
}

function renderCategories(): void {
  if (!settings) return;
  categoriesContainer.replaceChildren();
  for (const category of CATEGORIES) {
    const meta = CATEGORY_META[category];
    const row = document.createElement('div');
    row.className = 'category';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `category-${category}`;
    checkbox.checked = settings.categories[category];

    const labelWrap = document.createElement('label');
    labelWrap.htmlFor = checkbox.id;

    const labelText = document.createElement('span');
    labelText.textContent = meta.label;
    if (meta.heuristic) {
      const badge = document.createElement('span');
      badge.className = 'heuristic-badge';
      badge.textContent = 'heuristic';
      labelText.append(badge);
    }
    const desc = document.createElement('span');
    desc.className = 'category-desc';
    desc.textContent = meta.description;

    labelWrap.append(labelText, document.createElement('br'), desc);
    row.append(checkbox, labelWrap);

    checkbox.addEventListener('change', () => {
      void savePatch({ categories: { [category]: checkbox.checked } as CategoryToggles });
    });

    categoriesContainer.append(row);
  }
}

function renderProfiles(profiles: Profile[]): void {
  profileList.replaceChildren();
  profilesEmpty.hidden = profiles.length > 0;
  armedDeleteId = null;

  for (const profile of profiles) {
    const row = document.createElement('div');
    row.className = 'profile-row';

    const nameSpan = document.createElement('span');
    nameSpan.textContent = profile.name;

    const meta = document.createElement('span');
    meta.className = 'profile-meta';
    const scope = profile.origin ?? 'Global';
    const entryWord = profile.entries.length === 1 ? 'entry' : 'entries';
    meta.textContent = `${scope} · ${profile.entries.length} ${entryWord} · updated ${formatTime(profile.updatedAt)}`;

    const renameButton = iconButton('Rename', 'icon-rename');

    const renameInput = document.createElement('input');
    renameInput.type = 'text';
    renameInput.maxLength = 60;
    renameInput.className = 'profile-name-input';
    renameInput.value = profile.name;
    renameInput.hidden = true;

    const renameSave = iconButton('Save', 'icon-save');
    renameSave.hidden = true;

    renameButton.addEventListener('click', () => {
      renameInput.hidden = false;
      renameSave.hidden = false;
      renameButton.hidden = true;
      renameInput.focus();
      renameInput.select();
    });

    renameSave.addEventListener('click', () => {
      run(async () => {
        const name = renameInput.value.trim();
        if (!name) {
          showToast('Profile name cannot be empty.', 'error');
          return;
        }
        const result = await sendMessage({ type: 'profile:rename', profileId: profile.id, name });
        if (!result.ok) {
          reportError(result);
          return;
        }
        showToast(`Renamed to "${result.data.name}".`, 'success');
        await refreshProfiles();
      });
    });

    const exportButton = iconButton('Export', 'icon-export');
    exportButton.addEventListener('click', () => {
      run(async () => {
        const result = await sendMessage({ type: 'profile:export', profileId: profile.id });
        if (!result.ok) {
          reportError(result);
          return;
        }
        const blob = new Blob([result.data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${profile.name.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'profile'}.json`;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        showToast(`Exported "${profile.name}".`, 'success');
      });
    });

    const deleteButton = iconButton('Delete', 'icon-delete');
    deleteButton.classList.add('danger');
    deleteButton.addEventListener('click', () => {
      run(async () => {
        const next = nextDeleteConfirm(armedDeleteId, profile.id);
        armedDeleteId = next.armedId;
        if (!next.confirmed) {
          deleteButton.replaceChildren(icon('icon-delete'), document.createTextNode('Confirm delete'));
          showToast(`Click again to delete "${profile.name}".`, 'info');
          return;
        }
        const result = await sendMessage({ type: 'profile:delete', profileId: profile.id });
        if (!result.ok) {
          reportError(result);
          return;
        }
        showToast(`Deleted "${profile.name}".`, 'success');
        await refreshProfiles();
      });
    });

    row.append(nameSpan, renameButton, renameInput, renameSave, exportButton, deleteButton, meta);
    profileList.append(row);
  }
}

async function refreshProfiles(): Promise<void> {
  const result = await sendMessage({ type: 'profile:list' });
  if (!result.ok) {
    reportError(result);
    return;
  }
  renderProfiles(result.data);
}

async function loadSettings(): Promise<void> {
  settings = await getSettings();
  autoDetect.checked = settings.autoDetect;
  shareDetection.checked = settings.shareDetection;
  holdOnShare.checked = settings.holdOnShare;
  showToolbar.checked = settings.showToolbar;
  excludedHosts.value = settings.excludedHosts.join('\n');
  excludedCount.textContent = excludedCountLabel(settings.excludedHosts);
  keywordsField.value = settings.keywords.join('\n');
  keywordsCount.textContent = keywordCountLabel(settings.keywords);
  styleSelect.value = settings.style;
  strengthRange.value = String(settings.strength);
  strengthValue.value = String(settings.strength);
  renderCategories();
}

async function init(): Promise<void> {
  versionLabel.textContent = `Version ${chrome.runtime.getManifest().version}`;
  donationLink.href = DONATION_URL;
  donationLink.target = '_blank';
  donationLink.rel = 'noopener noreferrer';

  await loadSettings();
  await refreshProfiles();
}

autoDetect.addEventListener('change', () => {
  void savePatch({ autoDetect: autoDetect.checked });
});
shareDetection.addEventListener('change', () => {
  void savePatch({ shareDetection: shareDetection.checked });
});
holdOnShare.addEventListener('change', () => {
  void savePatch({ holdOnShare: holdOnShare.checked });
});
showToolbar.addEventListener('change', () => {
  void savePatch({ showToolbar: showToolbar.checked });
});

excludedHosts.addEventListener('input', () => {
  const parsed = parseExcludedHostsText(excludedHosts.value);
  excludedCount.textContent = excludedCountLabel(parsed.hosts);
});

keywordsField.addEventListener('input', () => {
  const parsed = parseKeywordsText(keywordsField.value);
  keywordsCount.textContent = keywordCountLabel(parsed);
});

saveKeywordsButton.addEventListener('click', () => {
  run(async () => {
    const rawLines = keywordsField.value.split('\n').map((line) => line.trim()).filter(Boolean);
    if (rawLines.length > MAX_KEYWORDS) {
      showToast(`Too many keywords. Keep at most ${MAX_KEYWORDS}.`, 'error');
      return;
    }
    const tooLong = rawLines.find((line) => line.length > MAX_KEYWORD_LENGTH);
    if (tooLong) {
      showToast(`Keyword exceeds ${MAX_KEYWORD_LENGTH} characters: ${tooLong.slice(0, 40)}…`, 'error');
      return;
    }
    const parsed = parseKeywordsText(keywordsField.value);
    try {
      settings = await setSettings({ keywords: parsed });
      keywordsField.value = settings.keywords.join('\n');
      keywordsCount.textContent = keywordCountLabel(settings.keywords);
      showToast('Saved.', 'success');
    } catch (error) {
      showError(error);
    }
  });
});

saveExcludedHosts.addEventListener('click', () => {
  run(async () => {
    const parsed = parseExcludedHostsText(excludedHosts.value);
    if (parsed.invalid.length > 0) {
      showToast(`Invalid host: ${parsed.invalid[0]}`, 'error');
      return;
    }
    try {
      settings = await setSettings({ excludedHosts: parsed.hosts });
      excludedHosts.value = settings.excludedHosts.join('\n');
      excludedCount.textContent = excludedCountLabel(settings.excludedHosts);
      showToast('Saved.', 'success');
    } catch (error) {
      showError(error);
    }
  });
});
styleSelect.addEventListener('change', () => {
  void savePatch({ style: styleSelect.value as BlurStyle });
});
strengthRange.addEventListener('input', () => {
  strengthValue.value = strengthRange.value;
});
strengthRange.addEventListener('change', () => {
  void savePatch({ strength: Number.parseInt(strengthRange.value, 10) });
});

importFile.addEventListener('change', () => {
  run(async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) {
        showToast('Import exceeds the 1 MB size limit.', 'error');
        return;
      }
      let json: string;
      try {
        json = await file.text();
      } catch {
        showToast('Could not read the selected file.', 'error');
        return;
      }
      const result = await sendMessage({ type: 'profile:import', json });
      if (!result.ok) {
        reportError(result);
        return;
      }
      showToast(`Imported "${result.data.name}".`, 'success');
      await refreshProfiles();
    } finally {
      importFile.value = '';
    }
  });
});

chrome.storage.onChanged?.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.settings) {
    run(async () => {
      await loadSettings();
    });
  }
  if (changes.profiles) {
    run(async () => {
      await refreshProfiles();
    });
  }
});

run(init);
