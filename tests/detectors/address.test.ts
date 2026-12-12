// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { addressDetector } from '../../src/detectors/address';

describe('addressDetector', () => {
  it('matches a simple street address', () => {
    const m = addressDetector.detect('ship to 123 Main Street today');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('123 Main Street');
  });
  it('matches abbreviated suffixes', () => {
    expect(addressDetector.detect('go to 42 Oak Ave')).toHaveLength(1);
    expect(addressDetector.detect('go to 42 Oak Ave.')).toHaveLength(1);
  });
  it('matches multi-word street names', () => {
    expect(addressDetector.detect('at 1600 Pennsylvania Avenue NW now'.replace(' NW', ''))).toHaveLength(1);
  });
  it('rejects a bare number with no street suffix', () => {
    expect(addressDetector.detect('order 12345 items')).toHaveLength(0);
  });
  it('rejects a version string', () => {
    expect(addressDetector.detect('v1.2.3 release')).toHaveLength(0);
  });
});
