// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { moneyDetector } from '../../src/detectors/money';

describe('moneyDetector', () => {
  it('matches dollar amounts with grouping', () => {
    expect(moneyDetector.detect('total $1,234.56 due')).toHaveLength(1);
  });
  it('matches euro amount without decimals', () => {
    expect(moneyDetector.detect('only € 99 today')).toHaveLength(1);
  });
  it('matches ISO code amounts', () => {
    expect(moneyDetector.detect('USD 1200.00 transferred')).toHaveLength(1);
  });
  it('rejects bare numbers without currency', () => {
    expect(moneyDetector.detect('count 1234.56 items')).toHaveLength(0);
  });
  it('rejects a plain year', () => {
    expect(moneyDetector.detect('in 2026 we ship')).toHaveLength(0);
  });
});
