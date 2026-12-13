// SPDX-License-Identifier: AGPL-3.0-or-later
import { CATEGORIES } from '../shared/types';
import type { Category, CategoryToggles, Settings } from '../shared/types';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../shared/constants';
import { normalizeHost, normalizeHosts } from '../shared/exclusions';
import { MAX_KEYWORD_LENGTH, MAX_KEYWORDS, normalizeKeywords } from '../shared/keywords';
import { get, set } from './chromeStorage';
import { withLock } from './lock';
import { assertWritableSchema } from './schema';

const PATCHABLE_KEYS = [
  'autoDetect',
  'style',
  'strength',
  'categories',
  'holdOnShare',
  'shareDetection',
  'showToolbar',
  'excludedHosts',
  'keywords',
] as const;
const STYLES = ['blur', 'redact', 'transparent'] as const;
const SETTINGS_LOCK = 'settings';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampStrength(value: number): number {
  return Math.min(10, Math.max(1, Math.round(value)));
}

function mergeCategories(stored: unknown): CategoryToggles {
  const merged: CategoryToggles = { ...DEFAULT_SETTINGS.categories };
  if (!isRecord(stored)) return merged;
  for (const category of CATEGORIES) {
    const value = stored[category];
    if (typeof value === 'boolean') merged[category] = value;
  }
  return merged;
}

export async function getSettings(): Promise<Settings> {
  const stored = await get<unknown>(STORAGE_KEYS.settings);
  if (isRecord(stored)) assertWritableSchema(stored);
  const raw = isRecord(stored) ? stored : {};
  const style = typeof raw.style === 'string' && (STYLES as readonly string[]).includes(raw.style)
    ? (raw.style as Settings['style'])
    : DEFAULT_SETTINGS.style;
  const strength = typeof raw.strength === 'number' && Number.isFinite(raw.strength)
    ? clampStrength(raw.strength)
    : DEFAULT_SETTINGS.strength;
  return {
    schemaVersion: 1,
    autoDetect: typeof raw.autoDetect === 'boolean' ? raw.autoDetect : DEFAULT_SETTINGS.autoDetect,
    style,
    strength,
    categories: mergeCategories(raw.categories),
    holdOnShare: typeof raw.holdOnShare === 'boolean' ? raw.holdOnShare : DEFAULT_SETTINGS.holdOnShare,
    shareDetection: typeof raw.shareDetection === 'boolean' ? raw.shareDetection : DEFAULT_SETTINGS.shareDetection,
    showToolbar: typeof raw.showToolbar === 'boolean' ? raw.showToolbar : DEFAULT_SETTINGS.showToolbar,
    excludedHosts: normalizeHosts(raw.excludedHosts),
    keywords: normalizeKeywords(raw.keywords),
  };
}

export async function setSettings(patch: Partial<Settings>): Promise<Settings> {
  if (!isRecord(patch)) throw new Error('Settings patch must be an object.');
  for (const key of Object.keys(patch)) {
    if (!(PATCHABLE_KEYS as readonly string[]).includes(key)) {
      throw new Error(`Unknown setting: ${key}`);
    }
  }
  return withLock(SETTINGS_LOCK, async () => {
    const current = await getSettings();
    const next: Settings = { ...current, categories: { ...current.categories } };
    if (patch.autoDetect !== undefined) {
      if (typeof patch.autoDetect !== 'boolean') throw new Error('autoDetect must be a boolean.');
      next.autoDetect = patch.autoDetect;
    }
    if (patch.holdOnShare !== undefined) {
      if (typeof patch.holdOnShare !== 'boolean') throw new Error('holdOnShare must be a boolean.');
      next.holdOnShare = patch.holdOnShare;
    }
    if (patch.shareDetection !== undefined) {
      if (typeof patch.shareDetection !== 'boolean') throw new Error('shareDetection must be a boolean.');
      next.shareDetection = patch.shareDetection;
    }
    if (patch.showToolbar !== undefined) {
      if (typeof patch.showToolbar !== 'boolean') throw new Error('showToolbar must be a boolean.');
      next.showToolbar = patch.showToolbar;
    }
    if (patch.excludedHosts !== undefined) {
      if (!Array.isArray(patch.excludedHosts)) throw new Error('excludedHosts must be an array of hostnames.');
      for (const entry of patch.excludedHosts) {
        if (typeof entry !== 'string' || normalizeHost(entry) === null) {
          throw new Error(`Invalid excluded hostname: ${String(entry)}`);
        }
      }
      next.excludedHosts = normalizeHosts(patch.excludedHosts);
    }
    if (patch.keywords !== undefined) {
      if (!Array.isArray(patch.keywords)) throw new Error('keywords must be an array of strings.');
      if (patch.keywords.length > MAX_KEYWORDS) throw new Error(`keywords must have at most ${MAX_KEYWORDS} entries.`);
      for (const entry of patch.keywords) {
        if (typeof entry !== 'string') throw new Error('keywords must be strings.');
        if (entry.trim().length > MAX_KEYWORD_LENGTH) {
          throw new Error(`each keyword must be at most ${MAX_KEYWORD_LENGTH} characters.`);
        }
      }
      next.keywords = normalizeKeywords(patch.keywords);
    }
    if (patch.style !== undefined) {
      if (typeof patch.style !== 'string' || !(STYLES as readonly string[]).includes(patch.style)) {
        throw new Error('style must be one of blur, redact, transparent.');
      }
      next.style = patch.style;
    }
    if (patch.strength !== undefined) {
      if (typeof patch.strength !== 'number' || !Number.isFinite(patch.strength)) {
        throw new Error('strength must be a finite number.');
      }
      next.strength = clampStrength(patch.strength);
    }
    if (patch.categories !== undefined) {
      if (!isRecord(patch.categories)) throw new Error('categories must be an object.');
      const merged: CategoryToggles = { ...current.categories };
      for (const [key, value] of Object.entries(patch.categories)) {
        if (!(CATEGORIES as readonly string[]).includes(key)) {
          throw new Error(`Unknown category: ${key}`);
        }
        if (typeof value !== 'boolean') {
          throw new Error(`Category ${key} must be a boolean.`);
        }
        merged[key as Category] = value;
      }
      next.categories = merged;
    }
    await set({ [STORAGE_KEYS.settings]: next });
    return next;
  });
}
