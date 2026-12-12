// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { cardDetector } from '../../src/detectors/card';

describe('cardDetector', () => {
  it('matches a Luhn-valid Visa with spaces', () => {
    const m = cardDetector.detect('card: 4111 1111 1111 1111');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('4111 1111 1111 1111');
  });
  it('matches a Luhn-valid number with dashes', () => {
    expect(cardDetector.detect('pay with 4242-4242-4242-4242 now')).toHaveLength(1);
  });
  it('matches a compact 15-digit Amex', () => {
    expect(cardDetector.detect('378282246310005')).toHaveLength(1);
  });
  it('rejects a Luhn-invalid number', () => {
    expect(cardDetector.detect('4111 1111 1111 1112')).toHaveLength(0);
  });
  it('rejects all-same-digit runs', () => {
    expect(cardDetector.detect('0000 0000 0000 0000')).toHaveLength(0);
  });
  it('rejects 13-digit order numbers that fail Luhn', () => {
    expect(cardDetector.detect('Order #1234567890123')).toHaveLength(0);
  });
  it('matches standard brand test numbers in separated form', () => {
    expect(cardDetector.detect('4111 1111 1111 1111')).toHaveLength(1);
    expect(cardDetector.detect('5555 5555 5555 4444')).toHaveLength(1);
    expect(cardDetector.detect('2221000000000009')).toHaveLength(1);
    expect(cardDetector.detect('3782 822463 10005')).toHaveLength(1);
    expect(cardDetector.detect('6011 1111 1111 1117')).toHaveLength(1);
  });
  it('rejects a Luhn-valid 19-digit X status id', () => {
    expect(cardDetector.detect('https://x.com/user/status/1234567890123456785')).toHaveLength(0);
  });
  it('rejects a Luhn-valid 19-digit timestamp', () => {
    expect(cardDetector.detect('ts 1720000000000000002')).toHaveLength(0);
  });
  it('matches 19-digit Visa and UnionPay numbers', () => {
    expect(cardDetector.detect('4111111111111111110')).toHaveLength(1);
    expect(cardDetector.detect('6211111111111111116')).toHaveLength(1);
  });
  it('rejects a 19-digit Mastercard length', () => {
    expect(cardDetector.detect('5555555555555555556')).toHaveLength(0);
  });
});
