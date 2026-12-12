// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest';
import type { Profile } from '../../src/shared/types';
import { eligibleProfiles, nextDeleteConfirm } from '../../src/ui/profiles';

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    schemaVersion: 1,
    id: 'p1',
    name: 'Profile',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    entries: [],
    ...overrides,
  };
}

describe('eligibleProfiles', () => {
  const global = makeProfile({ id: 'global', name: 'Global' });
  const matching = makeProfile({ id: 'match', name: 'Site', origin: 'https://a.example' });
  const other = makeProfile({ id: 'other', name: 'Other', origin: 'https://b.example' });
  const profiles = [global, matching, other];

  it('returns global and origin-matching profiles', () => {
    expect(eligibleProfiles(profiles, 'https://a.example').map((p) => p.id)).toEqual(['global', 'match']);
  });

  it('returns only global profiles for a null origin', () => {
    expect(eligibleProfiles(profiles, null).map((p) => p.id)).toEqual(['global']);
  });

  it('returns only global profiles when nothing matches', () => {
    expect(eligibleProfiles(profiles, 'https://c.example').map((p) => p.id)).toEqual(['global']);
  });

  it('returns an empty list when there are no profiles', () => {
    expect(eligibleProfiles([], 'https://a.example')).toEqual([]);
  });
});

describe('nextDeleteConfirm', () => {
  it('arms on first click', () => {
    expect(nextDeleteConfirm(null, 'a')).toEqual({ armedId: 'a', confirmed: false });
  });

  it('confirms on second click for the same id', () => {
    expect(nextDeleteConfirm('a', 'a')).toEqual({ armedId: null, confirmed: true });
  });

  it('re-arms when a different id is clicked', () => {
    expect(nextDeleteConfirm('a', 'b')).toEqual({ armedId: 'b', confirmed: false });
  });
});
