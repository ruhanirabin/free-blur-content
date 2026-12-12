// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ibanDetector } from '../../src/detectors/iban';

describe('ibanDetector', () => {
  it('matches the spaced GB test IBAN', () => {
    const m = ibanDetector.detect('pay to GB82 WEST 1234 5698 7654 32 today');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('GB82 WEST 1234 5698 7654 32');
  });
  it('matches the compact form', () => {
    expect(ibanDetector.detect('GB82WEST12345698765432')).toHaveLength(1);
  });
  it('matches DE and FR IBANs', () => {
    expect(ibanDetector.detect('DE89370400440532013000')).toHaveLength(1);
    expect(ibanDetector.detect('FR1420041010050500013M02606')).toHaveLength(1);
  });
  it('rejects a bad checksum', () => {
    expect(ibanDetector.detect('GB82 WEST 1234 5698 7654 31')).toHaveLength(0);
  });
  it('rejects an unknown country code', () => {
    expect(ibanDetector.detect('ZZ82WEST12345698765432')).toHaveLength(0);
  });
  it('rejects wrong length for the country', () => {
    expect(ibanDetector.detect('DE8937040044053201300')).toHaveLength(0);
  });
});
