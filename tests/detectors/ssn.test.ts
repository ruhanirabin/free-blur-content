// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ssnDetector } from '../../src/detectors/ssn';

describe('ssnDetector', () => {
  it('matches an SSN', () => {
    expect(ssnDetector.detect('ssn 123-45-6789')).toHaveLength(1);
  });
  it('matches dashed test and sample numbers', () => {
    expect(ssnDetector.detect('999-54-3210')).toHaveLength(1);
    expect(ssnDetector.detect('000-12-3456')).toHaveLength(1);
    expect(ssnDetector.detect('666-12-3456')).toHaveLength(1);
  });
  it('matches repeated SSNs in one string', () => {
    expect(ssnDetector.detect('999-54-3210 and 123-45-6789')).toHaveLength(2);
  });
  it('rejects non-dashed form', () => {
    expect(ssnDetector.detect('123456789')).toHaveLength(0);
  });
  it('rejects longer digit runs', () => {
    expect(ssnDetector.detect('123-45-67890')).toHaveLength(0);
    expect(ssnDetector.detect('9123-45-6789')).toHaveLength(0);
  });
});
