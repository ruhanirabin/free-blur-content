// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { licenseDetector } from '../../src/detectors/license';

describe('licenseDetector', () => {
  it('matches a grouped license number without a label', () => {
    const matches = licenseDetector.detect('Licence QX-7319-4402');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.text).toBe('QX-7319-4402');
  });
  it('matches a value after a license label', () => {
    const matches = licenseDetector.detect("Driver's License No: D12345678");
    expect(matches).toHaveLength(1);
    expect(matches[0]?.text).toBe('D12345678');
  });
  it('matches a DL label', () => {
    const matches = licenseDetector.detect('DL: 12345678');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.text).toBe('12345678');
  });
  it('blurs only the value, not the label', () => {
    const input = 'Driving licence number: AB12-3456';
    const matches = licenseDetector.detect(input);
    expect(matches).toHaveLength(1);
    const match = matches[0]!;
    expect(match.text).toBe('AB12-3456');
    expect(match.text).toBe(input.slice(match.start, match.end));
  });
  it('leaves prose about licenses alone', () => {
    expect(licenseDetector.detect('This software is released under the MIT License.')).toHaveLength(0);
    expect(licenseDetector.detect('The license is valid for five years.')).toHaveLength(0);
    expect(licenseDetector.detect('License plate: ABC')).toHaveLength(0);
  });
  it('keeps a consistent slice', () => {
    const input = 'The card shows Licence QX-7319-4402 for Jordan.';
    for (const match of licenseDetector.detect(input)) {
      expect(match.text).toBe(input.slice(match.start, match.end));
    }
  });
});
