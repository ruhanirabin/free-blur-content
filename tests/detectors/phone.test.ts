// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { phoneDetector } from '../../src/detectors/phone';

describe('phoneDetector', () => {
  it('matches a formatted US number', () => {
    expect(phoneDetector.detect('call +1 (555) 123-4567')).toHaveLength(1);
  });
  it('matches a dashed 10-digit number', () => {
    expect(phoneDetector.detect('call 555-123-4567')).toHaveLength(1);
  });
  it('matches an E.164 number', () => {
    expect(phoneDetector.detect('+14155552671')).toHaveLength(1);
  });
  it('rejects a 13-digit order number', () => {
    expect(phoneDetector.detect('Order #1234567890123')).toHaveLength(0);
  });
  it('rejects an ISO date', () => {
    expect(phoneDetector.detect('on 2026-12-12 we met')).toHaveLength(0);
  });
  it('rejects a colon-separated timestamp', () => {
    expect(phoneDetector.detect('at 12:30:45 daily')).toHaveLength(0);
  });
  it('rejects a dotted-quad IPv4 address', () => {
    expect(phoneDetector.detect('host 192.168.100.200 up')).toHaveLength(0);
    expect(phoneDetector.detect('open http://192.168.100.200/path')).toHaveLength(0);
  });
  it('rejects four-part version and build strings', () => {
    expect(phoneDetector.detect('build 1.234.567.8901 shipped')).toHaveLength(0);
    expect(phoneDetector.detect('release 1.2.3.4.5 shipped')).toHaveLength(0);
  });
  it('still matches a parenthesized US number', () => {
    expect(phoneDetector.detect('call (555) 123-4567')).toHaveLength(1);
  });
});
