// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { dobDetector } from '../../src/detectors/dob';

describe('dobDetector', () => {
  it('matches a DOB label with ISO date', () => {
    const m = dobDetector.detect('DOB: 1990-05-21');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('DOB: 1990-05-21');
  });
  it('matches date of birth with slashes', () => {
    expect(dobDetector.detect('Date of birth: 05/21/1990')).toHaveLength(1);
  });
  it('matches born on with month name', () => {
    expect(dobDetector.detect('born on May 21, 1990')).toHaveLength(1);
  });
  it('rejects an unlabeled date', () => {
    expect(dobDetector.detect('met on 1990-05-21 at noon')).toHaveLength(0);
  });
});
