// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { BlurRecord, Profile, ProfileStore } from '../../src/shared/types';
import {
  createProfile,
  snapshotToProfile,
  profileToBlurs,
  parseImport,
  exportProfile,
  nextProfile,
  listProfiles,
  saveProfile,
  renameProfile,
  deleteProfile,
  importProfile,
  cycleProfile,
  MAX_IMPORT_BYTES,
} from '../../src/storage/profiles';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function makeBlur(overrides: Partial<BlurRecord> = {}): BlurRecord {
  return {
    id: 'blur-1',
    kind: 'element',
    style: 'blur',
    strength: 5,
    selector: 'main > div:nth-of-type(2)',
    fingerprint: 'fp-abc',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeStore(profiles: Profile[], lastAppliedId?: string): ProfileStore {
  const store: ProfileStore = { schemaVersion: 1, profiles };
  if (lastAppliedId) store.lastAppliedId = lastAppliedId;
  return store;
}

function makeProfile(name: string, origin?: string, id?: string): Profile {
  const profile = createProfile(name, [], origin);
  if (id) profile.id = id;
  return profile;
}

describe('profile save and list', () => {
  it('saves a profile scoped to the origin and lists it', async () => {
    const saved = await saveProfile('Work', 'https://app.example.com', [makeBlur()]);
    expect(saved.origin).toBe('https://app.example.com');
    expect(saved.entries).toHaveLength(1);
    expect(saved.entries[0]?.selector).toBe('main > div:nth-of-type(2)');
    expect(saved.entries[0]).not.toHaveProperty('id');
    expect(saved.entries[0]).not.toHaveProperty('createdAt');
    const all = await listProfiles();
    expect(all.map((p) => p.name)).toEqual(['Work']);
  });

  it('trims names and rejects empty or overlong names', async () => {
    await expect(saveProfile('   ', 'https://a.example', [])).rejects.toThrow();
    await expect(saveProfile('x'.repeat(61), 'https://a.example', [])).rejects.toThrow();
    const saved = await saveProfile('  Padded  ', 'https://a.example', []);
    expect(saved.name).toBe('Padded');
  });

  it('rejects duplicate names within the same origin but allows them across origins', async () => {
    await saveProfile('Work', 'https://a.example', []);
    await expect(saveProfile('Work', 'https://a.example', [])).rejects.toThrow(/already exists/i);
    await expect(saveProfile('work', 'https://a.example', [])).rejects.toThrow(/already exists/i);
    await expect(saveProfile('Work', 'https://b.example', [])).resolves.toBeDefined();
  });
});

describe('snapshot and restore', () => {
  it('strips id and createdAt on snapshot and regenerates them on apply', async () => {
    const blur = makeBlur();
    const profile = snapshotToProfile('Snap', [blur], 'https://a.example');
    expect(profile.entries[0]).not.toHaveProperty('id');
    expect(profile.entries[0]).not.toHaveProperty('createdAt');
    const restored = profileToBlurs(profile);
    expect(restored[0]?.id).toBeTruthy();
    expect(restored[0]?.id).not.toBe(blur.id);
    expect(restored[0]?.createdAt).not.toBe(blur.createdAt);
    expect(restored[0]?.fingerprint).toBe('fp-abc');
  });
});

describe('export/import round trip', () => {
  it('round-trips a saved profile with fresh ids', async () => {
    const saved = await saveProfile('Round Trip', 'https://a.example', [makeBlur(), makeBlur({ id: 'blur-2', kind: 'region', fingerprint: undefined, rect: { x: 1, y: 2, width: 30, height: 40 } })]);
    const json = await exportProfile(saved.id);
    const restored = parseImport(json);
    expect(restored.entries).toHaveLength(2);
    expect(restored.entries[0]?.selector).toBe('main > div:nth-of-type(2)');
    expect(restored.entries[1]?.rect).toEqual({ x: 1, y: 2, width: 30, height: 40 });
    expect(restored.id).not.toBe(saved.id);
    const imported = await importProfile(json);
    expect(imported.id).not.toBe(saved.id);
    expect(imported.name).toBe('Round Trip (2)');
    expect(imported.entries).toHaveLength(2);
  });

  it('gives a numeric suffix when the imported name clashes', async () => {
    await saveProfile('Work', 'https://a.example', []);
    const first = await importProfile(JSON.stringify({ schemaVersion: 1, name: 'Work', origin: 'https://a.example', entries: [] }));
    expect(first.name).toBe('Work (2)');
    const second = await importProfile(JSON.stringify({ schemaVersion: 1, name: 'Work', origin: 'https://a.example', entries: [] }));
    expect(second.name).toBe('Work (3)');
  });
});

describe('parseImport validation', () => {
  const valid = { schemaVersion: 1 as const, name: 'X', entries: [{ kind: 'text', style: 'blur', strength: 5 }] };

  it('rejects invalid JSON', () => {
    expect(() => parseImport('{nope')).toThrow(/JSON/);
  });

  it('rejects schemaVersion 2', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, schemaVersion: 2 }))).toThrow(/schemaVersion/);
  });

  it('rejects unknown top-level keys', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, backdoor: true }))).toThrow(/Unknown profile key/);
  });

  it('rejects unknown entry keys', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'text', style: 'blur', strength: 5, nope: 1 }] }))).toThrow(/unknown key/);
  });

  it('rejects an invalid kind', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'bogus', style: 'blur', strength: 5 }] }))).toThrow(/kind/);
  });

  it('rejects an invalid style', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'text', style: 'invisible', strength: 5 }] }))).toThrow(/style/);
  });

  it.each([0, 11, 2.5, Number.NaN])('rejects out-of-range strength %s', (strength) => {
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'text', style: 'blur', strength }] }))).toThrow(/strength/);
  });

  it('rejects an unknown category', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'text', style: 'blur', strength: 5, category: 'nope' }] }))).toThrow(/category/);
  });

  it('rejects non-string selector and fingerprint', () => {
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'element', style: 'blur', strength: 5, selector: 42 }] }))).toThrow(/selector/);
    expect(() => parseImport(JSON.stringify({ ...valid, entries: [{ kind: 'element', style: 'blur', strength: 5, fingerprint: false }] }))).toThrow(/fingerprint/);
  });

  it('rejects non-numeric rect values', () => {
    const bad = { ...valid, entries: [{ kind: 'region', style: 'blur', strength: 5, rect: { x: '0', y: 0, width: 10, height: 10 } }] };
    expect(() => parseImport(JSON.stringify(bad))).toThrow(/rect/);
  });

  it('rejects oversize input', () => {
    const big = JSON.stringify({ ...valid, padding: 'x'.repeat(MAX_IMPORT_BYTES) });
    expect(() => parseImport(big)).toThrow(/1 MB/);
  });
});

describe('nextProfile', () => {
  const a = makeProfile('A', undefined, 'id-a');
  const b = makeProfile('B', 'https://x.example', 'id-b');
  const c = makeProfile('C', 'https://y.example', 'id-c');

  it('returns profiles in list order and wraps around', () => {
    const store = makeStore([a, b], 'id-b');
    expect(nextProfile(store, 'https://x.example')?.id).toBe('id-a');
  });

  it('starts at the first eligible profile when lastAppliedId is unknown', () => {
    const store = makeStore([a, b], 'missing');
    expect(nextProfile(store, 'https://x.example')?.id).toBe('id-a');
  });

  it('filters by origin, keeping global profiles eligible everywhere', () => {
    const store = makeStore([a, b, c]);
    expect(nextProfile(store, 'https://x.example')?.id).toBe('id-a');
    expect(nextProfile(store, 'https://z.example')?.id).toBe('id-a');
    const onlyForY = makeStore([b, c]);
    expect(nextProfile(onlyForY, 'https://y.example')?.id).toBe('id-c');
  });

  it('returns null when no profile is eligible', () => {
    expect(nextProfile(makeStore([], undefined), 'https://x.example')).toBeNull();
    expect(nextProfile(makeStore([b]), 'https://y.example')).toBeNull();
  });
});

describe('cycleProfile', () => {
  it('advances through eligible profiles and records lastAppliedId', async () => {
    await saveProfile('One', 'https://x.example', []);
    await saveProfile('Two', 'https://x.example', []);
    const first = await cycleProfile('https://x.example');
    expect(first?.name).toBe('One');
    const second = await cycleProfile('https://x.example');
    expect(second?.name).toBe('Two');
    const third = await cycleProfile('https://x.example');
    expect(third?.name).toBe('One');
  });

  it('returns null when nothing is eligible', async () => {
    expect(await cycleProfile('https://nowhere.example')).toBeNull();
  });
});

describe('rename and delete', () => {
  it('renames a profile and enforces name uniqueness', async () => {
    const a = await saveProfile('Alpha', 'https://x.example', []);
    await saveProfile('Beta', 'https://x.example', []);
    const renamed = await renameProfile(a.id, 'Gamma');
    expect(renamed.name).toBe('Gamma');
    await expect(renameProfile(a.id, 'Beta')).rejects.toThrow(/already exists/);
  });

  it('deletes a profile and clears lastAppliedId', async () => {
    const a = await saveProfile('Alpha', 'https://x.example', []);
    await cycleProfile('https://x.example');
    await deleteProfile(a.id);
    expect(await listProfiles()).toHaveLength(0);
    const store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBeUndefined();
  });
});

describe('serialized mutations', () => {
  it('keeps both profiles when two saves run concurrently', async () => {
    await Promise.all([
      saveProfile('First', 'https://a.example', []),
      saveProfile('Second', 'https://a.example', []),
    ]);
    const names = (await listProfiles()).map((profile) => profile.name).sort();
    expect(names).toEqual(['First', 'Second']);
  });

  it('keeps concurrent imports without losing a profile', async () => {
    const first = JSON.stringify({ schemaVersion: 1, name: 'One', entries: [] });
    const second = JSON.stringify({ schemaVersion: 1, name: 'Two', entries: [] });
    await Promise.all([importProfile(first), importProfile(second)]);
    const names = (await listProfiles()).map((profile) => profile.name).sort();
    expect(names).toEqual(['One', 'Two']);
  });
});

describe('stored profile validation', () => {
  it('drops invalid stored profiles and keeps valid ones', async () => {
    const valid = createProfile('Valid', []);
    mock.store.set('profiles', {
      schemaVersion: 1,
      lastAppliedId: valid.id,
      profiles: [
        valid,
        null,
        'garbage',
        { id: 7, name: 'Bad id', entries: [] },
        { id: 'no-name', entries: [] },
        { id: 'no-entries', name: 'No entries' },
        { id: 'entries-not-array', name: 'Entries not array', entries: 'nope' },
        { id: 'bad-entry', name: 'Bad entry', entries: [{ kind: 'bogus', style: 'blur', strength: 5 }] },
        { id: 'bad-strength', name: 'Bad strength', entries: [{ kind: 'text', style: 'blur', strength: 0 }] },
        { id: 'bad-style', name: 'Bad style', entries: [{ kind: 'text', style: 'neon', strength: 5 }] },
      ],
    });
    const profiles = await listProfiles();
    expect(profiles.map((profile) => profile.name)).toEqual(['Valid']);
    const store = mock.store.get('profiles') as ProfileStore;
    expect(store.lastAppliedId).toBe(valid.id);
  });

  it('does not crash when the profiles key holds a non-object', async () => {
    mock.store.set('profiles', 'garbage');
    await expect(listProfiles()).resolves.toEqual([]);
  });
});

describe('newer schema versions', () => {
  it('refuses to read or overwrite data saved by a newer version', async () => {
    const newer = { schemaVersion: 2, profiles: [] };
    mock.store.set('profiles', newer);
    await expect(listProfiles()).rejects.toThrow(/newer version/);
    await expect(saveProfile('Blocked', 'https://a.example', [])).rejects.toThrow(/newer version/);
    await expect(renameProfile('missing', 'Name')).rejects.toThrow(/newer version/);
    await expect(cycleProfile('https://a.example')).rejects.toThrow(/newer version/);
    expect(mock.store.get('profiles')).toEqual(newer);
  });
});
