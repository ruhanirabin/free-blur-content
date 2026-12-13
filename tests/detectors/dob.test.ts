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
  it('matches born with a day-first date', () => {
    const m = dobDetector.detect('Born 14 June 1988');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('Born 14 June 1988');
  });
  it('matches a day-first date in its own value cell', () => {
    const m = dobDetector.detect('14 June 1988');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('14 June 1988');
  });
  it('matches a birthday label with a day-first date', () => {
    expect(dobDetector.detect('Birthday: 14th June, 1988')).toHaveLength(1);
  });
  it('does not match a date inside a sentence', () => {
    expect(dobDetector.detect('The meeting is on 14 June 1988 at noon')).toHaveLength(0);
  });
  it('rejects an unlabeled date', () => {
    expect(dobDetector.detect('met on 1990-05-21 at noon')).toHaveLength(0);
  });
});
