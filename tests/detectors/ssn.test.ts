// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ssnDetector } from '../../src/detectors/ssn';

describe('ssnDetector', () => {
  it('matches a valid SSN', () => {
    expect(ssnDetector.detect('ssn 123-45-6789')).toHaveLength(1);
  });
  it('rejects area 000', () => {
    expect(ssnDetector.detect('000-12-3456')).toHaveLength(0);
  });
  it('rejects area 666', () => {
    expect(ssnDetector.detect('666-12-3456')).toHaveLength(0);
  });
  it('rejects area 900-999', () => {
    expect(ssnDetector.detect('900-12-3456')).toHaveLength(0);
  });
  it('rejects group 00', () => {
    expect(ssnDetector.detect('123-00-6789')).toHaveLength(0);
  });
  it('rejects serial 0000', () => {
    expect(ssnDetector.detect('123-45-0000')).toHaveLength(0);
  });
  it('rejects non-dashed form', () => {
    expect(ssnDetector.detect('123456789')).toHaveLength(0);
  });
});
