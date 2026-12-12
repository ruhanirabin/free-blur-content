// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Profile } from '../shared/types';

export function eligibleProfiles(profiles: Profile[], origin: string | null): Profile[] {
  return profiles.filter((profile) => !profile.origin || profile.origin === origin);
}

export interface DeleteConfirm {
  armedId: string | null;
  confirmed: boolean;
}

export function nextDeleteConfirm(armedId: string | null, id: string): DeleteConfirm {
  if (armedId === id) {
    return { armedId: null, confirmed: true };
  }
  return { armedId: id, confirmed: false };
}
