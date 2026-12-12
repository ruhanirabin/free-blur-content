// SPDX-License-Identifier: AGPL-3.0-or-later
import { CATEGORIES } from '../shared/types';
import type { BlurRecord, BlurStyle, BlurKind, Category, Profile, ProfileEntry, ProfileStore, Rect } from '../shared/types';
import { STORAGE_KEYS } from '../shared/constants';
import { get, set } from './chromeStorage';
import { withLock } from './lock';
import { assertWritableSchema } from './schema';

export const MAX_IMPORT_BYTES = 1_048_576;
const PROFILE_LOCK = 'profiles';
const KINDS: readonly BlurKind[] = ['element', 'region', 'text', 'auto'];
const STYLES: readonly BlurStyle[] = ['blur', 'redact', 'transparent'];
const TOP_LEVEL_KEYS = new Set(['schemaVersion', 'id', 'name', 'createdAt', 'updatedAt', 'origin', 'entries']);
const ENTRY_KEYS = new Set(['kind', 'category', 'style', 'strength', 'selector', 'fingerprint', 'rect']);
const RECT_KEYS = new Set(['x', 'y', 'width', 'height']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nowIso(): string {
  return new Date().toISOString();
}

export function withProfileLock<T>(task: () => Promise<T>): Promise<T> {
  return withLock(PROFILE_LOCK, task);
}

export function validateProfileName(name: unknown): string {
  if (typeof name !== 'string') throw new Error('Profile name must be a string.');
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 60) {
    throw new Error('Profile name must be between 1 and 60 characters.');
  }
  return trimmed;
}

export function createProfile(name: string, entries: ProfileEntry[], origin?: string): Profile {
  const trimmed = validateProfileName(name);
  const now = nowIso();
  const profile: Profile = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: trimmed,
    createdAt: now,
    updatedAt: now,
    entries,
  };
  if (origin !== undefined) profile.origin = origin;
  return profile;
}

export function renameProfile(profile: Profile, name: string): Profile;
export function renameProfile(id: string, name: string): Promise<Profile>;
export function renameProfile(arg: Profile | string, name: string): Profile | Promise<Profile> {
  const trimmed = validateProfileName(name);
  if (typeof arg !== 'string') {
    return { ...arg, name: trimmed, updatedAt: nowIso() };
  }
  return renameProfileById(arg, trimmed);
}

export function deleteProfile(store: ProfileStore, id: string): ProfileStore;
export function deleteProfile(id: string): Promise<void>;
export function deleteProfile(arg: ProfileStore | string, id?: string): ProfileStore | Promise<void> {
  if (typeof arg !== 'string') {
    if (id === undefined) throw new Error('A profile id is required.');
    return removeFromStore(arg, id);
  }
  return deleteProfileById(arg);
}

export function snapshotToProfile(name: string, blurs: BlurRecord[], origin?: string): Profile {
  const entries: ProfileEntry[] = blurs.map((blur) => {
    const entry: ProfileEntry = {
      kind: blur.kind,
      style: blur.style,
      strength: blur.strength,
    };
    if (blur.category !== undefined) entry.category = blur.category;
    if (blur.selector !== undefined) entry.selector = blur.selector;
    if (blur.fingerprint !== undefined) entry.fingerprint = blur.fingerprint;
    if (blur.rect !== undefined) entry.rect = { ...blur.rect };
    return entry;
  });
  return createProfile(name, entries, origin);
}

export function profileToBlurs(profile: Profile): BlurRecord[] {
  const now = nowIso();
  return profile.entries.map((entry) => {
    const blur: BlurRecord = {
      id: crypto.randomUUID(),
      kind: entry.kind,
      style: entry.style,
      strength: entry.strength,
      createdAt: now,
    };
    if (entry.category !== undefined) blur.category = entry.category;
    if (entry.selector !== undefined) blur.selector = entry.selector;
    if (entry.fingerprint !== undefined) blur.fingerprint = entry.fingerprint;
    if (entry.rect !== undefined) blur.rect = { ...entry.rect };
    return blur;
  });
}

function parseRect(value: unknown): Rect {
  if (!isRecord(value)) throw new Error('Entry rect must be an object.');
  for (const key of Object.keys(value)) {
    if (!RECT_KEYS.has(key)) throw new Error(`Unknown rect key: ${key}`);
  }
  const { x, y, width, height } = value;
  for (const [key, num] of Object.entries({ x, y, width, height })) {
    if (typeof num !== 'number' || !Number.isFinite(num)) {
      throw new Error(`Entry rect.${key} must be a finite number.`);
    }
  }
  return { x: x as number, y: y as number, width: width as number, height: height as number };
}

function parseEntry(value: unknown, index: number): ProfileEntry {
  if (!isRecord(value)) throw new Error(`Entry ${index} must be an object.`);
  for (const key of Object.keys(value)) {
    if (!ENTRY_KEYS.has(key)) throw new Error(`Entry ${index} has unknown key: ${key}`);
  }
  if (typeof value.kind !== 'string' || !(KINDS as readonly string[]).includes(value.kind)) {
    throw new Error(`Entry ${index} kind must be one of element, region, text, auto.`);
  }
  if (typeof value.style !== 'string' || !(STYLES as readonly string[]).includes(value.style)) {
    throw new Error(`Entry ${index} style must be one of blur, redact, transparent.`);
  }
  if (typeof value.strength !== 'number' || !Number.isInteger(value.strength) || value.strength < 1 || value.strength > 10) {
    throw new Error(`Entry ${index} strength must be an integer between 1 and 10.`);
  }
  const entry: ProfileEntry = {
    kind: value.kind as BlurKind,
    style: value.style as BlurStyle,
    strength: value.strength,
  };
  if (value.category !== undefined) {
    if (typeof value.category !== 'string' || !(CATEGORIES as readonly string[]).includes(value.category)) {
      throw new Error(`Entry ${index} category is not a known category.`);
    }
    entry.category = value.category as Category;
  }
  if (value.selector !== undefined) {
    if (typeof value.selector !== 'string') throw new Error(`Entry ${index} selector must be a string.`);
    entry.selector = value.selector;
  }
  if (value.fingerprint !== undefined) {
    if (typeof value.fingerprint !== 'string') throw new Error(`Entry ${index} fingerprint must be a string.`);
    entry.fingerprint = value.fingerprint;
  }
  if (value.rect !== undefined) {
    entry.rect = parseRect(value.rect);
  }
  return entry;
}

function parseStoredProfile(value: unknown): Profile | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.name !== 'string') return null;
  if (!Array.isArray(value.entries)) return null;
  let entries: ProfileEntry[];
  try {
    entries = value.entries.map((entry, index) => parseEntry(entry, index));
  } catch {
    return null;
  }
  const now = nowIso();
  const profile: Profile = {
    schemaVersion: 1,
    id: value.id,
    name: value.name,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : now,
    entries,
  };
  if (typeof value.origin === 'string') profile.origin = value.origin;
  return profile;
}

export function parseImport(json: string): Profile {
  if (typeof json !== 'string') throw new Error('Import payload must be a string.');
  if (new TextEncoder().encode(json).length > MAX_IMPORT_BYTES) {
    throw new Error('Import exceeds the 1 MB size limit.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Import is not valid JSON.');
  }
  if (!isRecord(parsed)) throw new Error('Import must be a JSON object.');
  for (const key of Object.keys(parsed)) {
    if (!TOP_LEVEL_KEYS.has(key)) throw new Error(`Unknown profile key: ${key}`);
  }
  if (parsed.schemaVersion !== 1) throw new Error('Unsupported schemaVersion; expected 1.');
  if (!Array.isArray(parsed.entries)) throw new Error('Profile entries must be an array.');
  const entries = parsed.entries.map((entry, index) => parseEntry(entry, index));
  let name = 'Imported profile';
  if (parsed.name !== undefined) {
    name = validateProfileName(parsed.name);
  }
  let origin: string | undefined;
  if (parsed.origin !== undefined) {
    if (typeof parsed.origin !== 'string' || parsed.origin.trim().length === 0) {
      throw new Error('Profile origin must be a non-empty string.');
    }
    origin = parsed.origin;
  }
  const now = nowIso();
  const createdAt = typeof parsed.createdAt === 'string' ? parsed.createdAt : now;
  const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : now;
  const profile: Profile = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name,
    createdAt,
    updatedAt,
    entries,
  };
  if (origin !== undefined) profile.origin = origin;
  return profile;
}

export function exportProfile(profile: Profile): string;
export function exportProfile(id: string): Promise<string>;
export function exportProfile(arg: Profile | string): string | Promise<string> {
  if (typeof arg !== 'string') {
    return JSON.stringify(arg, null, 2);
  }
  return exportProfileById(arg);
}

export function nextProfile(store: ProfileStore, origin?: string): Profile | null {
  const eligible = store.profiles.filter((profile) => !profile.origin || profile.origin === origin);
  if (eligible.length === 0) return null;
  const lastIndex = store.lastAppliedId
    ? eligible.findIndex((profile) => profile.id === store.lastAppliedId)
    : -1;
  const nextIndex = lastIndex === -1 ? 0 : (lastIndex + 1) % eligible.length;
  return eligible[nextIndex] ?? null;
}

function scopeKey(origin?: string): string {
  return origin ?? '';
}

function findNameClash(profiles: Profile[], name: string, origin: string | undefined, excludeId?: string): boolean {
  const wanted = name.toLowerCase();
  return profiles.some(
    (profile) =>
      profile.id !== excludeId &&
      scopeKey(profile.origin) === scopeKey(origin) &&
      profile.name.toLowerCase() === wanted,
  );
}

export async function readProfileStore(): Promise<ProfileStore> {
  const stored = await get<unknown>(STORAGE_KEYS.profiles);
  if (!isRecord(stored)) {
    return { schemaVersion: 1, profiles: [] };
  }
  assertWritableSchema(stored);
  const profiles: Profile[] = [];
  if (Array.isArray(stored.profiles)) {
    for (const candidate of stored.profiles) {
      const profile = parseStoredProfile(candidate);
      if (profile) profiles.push(profile);
    }
  }
  const store: ProfileStore = { schemaVersion: 1, profiles };
  if (typeof stored.lastAppliedId === 'string') store.lastAppliedId = stored.lastAppliedId;
  return store;
}

export async function writeProfileStore(store: ProfileStore): Promise<void> {
  const stored = await get<unknown>(STORAGE_KEYS.profiles);
  if (isRecord(stored)) assertWritableSchema(stored);
  await set({ [STORAGE_KEYS.profiles]: store });
}

function removeFromStore(store: ProfileStore, id: string): ProfileStore {
  const profiles = store.profiles.filter((profile) => profile.id !== id);
  const next: ProfileStore = { schemaVersion: 1, profiles };
  if (store.lastAppliedId && store.lastAppliedId !== id) next.lastAppliedId = store.lastAppliedId;
  return next;
}

async function deleteProfileById(id: string): Promise<void> {
  await withProfileLock(async () => {
    const store = await readProfileStore();
    await writeProfileStore(removeFromStore(store, id));
  });
}

async function renameProfileById(id: string, name: string): Promise<Profile> {
  return withProfileLock(async () => {
    const store = await readProfileStore();
    const index = store.profiles.findIndex((profile) => profile.id === id);
    if (index === -1) throw new Error(`Profile not found: ${id}`);
    const existing = store.profiles[index] as Profile;
    if (findNameClash(store.profiles, name, existing.origin, id)) {
      throw new Error(`A profile named "${name}" already exists for this origin.`);
    }
    const renamed: Profile = { ...existing, name, updatedAt: nowIso() };
    store.profiles[index] = renamed;
    await writeProfileStore(store);
    return renamed;
  });
}

async function exportProfileById(id: string): Promise<string> {
  const store = await readProfileStore();
  const profile = store.profiles.find((candidate) => candidate.id === id);
  if (!profile) throw new Error(`Profile not found: ${id}`);
  return JSON.stringify(profile, null, 2);
}

export async function getProfile(id: string): Promise<Profile> {
  const store = await readProfileStore();
  const profile = store.profiles.find((candidate) => candidate.id === id);
  if (!profile) throw new Error(`Profile not found: ${id}`);
  return profile;
}

export async function setLastApplied(id: string): Promise<void> {
  await withProfileLock(async () => {
    const store = await readProfileStore();
    store.lastAppliedId = id;
    await writeProfileStore(store);
  });
}

export async function listProfiles(): Promise<Profile[]> {
  const store = await readProfileStore();
  return store.profiles;
}

export async function saveProfile(name: string, origin: string | undefined, blurs: BlurRecord[]): Promise<Profile> {
  const trimmed = validateProfileName(name);
  return withProfileLock(async () => {
    const store = await readProfileStore();
    if (findNameClash(store.profiles, trimmed, origin)) {
      throw new Error(`A profile named "${trimmed}" already exists for this origin.`);
    }
    const profile = snapshotToProfile(trimmed, blurs, origin);
    store.profiles.push(profile);
    await writeProfileStore(store);
    return profile;
  });
}

export async function importProfile(json: string): Promise<Profile> {
  const parsed = parseImport(json);
  return withProfileLock(async () => {
    const store = await readProfileStore();
    let name = parsed.name;
    if (findNameClash(store.profiles, name, parsed.origin)) {
      let suffix = 2;
      while (findNameClash(store.profiles, `${parsed.name} (${suffix})`, parsed.origin)) {
        suffix += 1;
        if (suffix > 1000) throw new Error('Could not find a free profile name.');
      }
      name = `${parsed.name} (${suffix})`;
    }
    const profile: Profile = { ...parsed, name };
    store.profiles.push(profile);
    await writeProfileStore(store);
    return profile;
  });
}

export async function cycleProfile(origin?: string): Promise<Profile | null> {
  return withProfileLock(async () => {
    const store = await readProfileStore();
    const next = nextProfile(store, origin);
    if (!next) return null;
    store.lastAppliedId = next.id;
    await writeProfileStore(store);
    return next;
  });
}
