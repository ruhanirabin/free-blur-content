// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { apikeyDetector } from '../../src/detectors/apikey';

describe('apikeyDetector', () => {
  it('matches an AWS access key id', () => {
    expect(apikeyDetector.detect('key AKIAIOSFODNN7EXAMPLE')).toHaveLength(1);
  });
  it('matches a GitHub classic token', () => {
    expect(apikeyDetector.detect(`ghp_${'a1'.repeat(18)}`)).toHaveLength(1);
  });
  it('matches a GitHub fine-grained token', () => {
    expect(apikeyDetector.detect(`github_pat_${'a1'.repeat(41)}`)).toHaveLength(1);
  });
  it('matches Stripe live and test keys', () => {
    expect(apikeyDetector.detect(`sk_live_${'a1'.repeat(12)}`)).toHaveLength(1);
    expect(apikeyDetector.detect(`sk_test_${'b2'.repeat(12)}`)).toHaveLength(1);
  });
  it('matches a short Stripe sample key', () => {
    expect(apikeyDetector.detect('sk_live_7Q2mNv8Kp4Rt6Xy0Za')).toHaveLength(1);
  });
  it('rejects a Stripe prefix with too few characters', () => {
    expect(apikeyDetector.detect('sk_live_shortkey')).toHaveLength(0);
  });
  it('matches a Google API key', () => {
    expect(apikeyDetector.detect(`AIza${'A1'.repeat(17)}a`)).toHaveLength(1);
  });
  it('matches a Slack token', () => {
    expect(apikeyDetector.detect('xoxb-1234567890-abcdefghij')).toHaveLength(1);
  });
  it('rejects keys embedded in a longer identifier', () => {
    expect(apikeyDetector.detect(`prefixAKIAIOSFODNN7EXAMPLEsuffix`)).toHaveLength(0);
  });
  it('rejects a short lookalike', () => {
    expect(apikeyDetector.detect('AKIA123')).toHaveLength(0);
  });
});
