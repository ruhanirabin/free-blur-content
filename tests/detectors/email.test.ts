// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { emailDetector } from '../../src/detectors/email';

describe('emailDetector', () => {
  it('matches a plain email', () => {
    const m = emailDetector.detect('contact jane.doe@example.com please');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('jane.doe@example.com');
  });
  it('matches plus addressing and subdomains', () => {
    expect(emailDetector.detect('a+b@mail.example.co.uk')).toHaveLength(1);
  });
  it('returns no matches for missing TLD', () => {
    expect(emailDetector.detect('nope@localhost')).toHaveLength(0);
  });
  it('returns no matches for missing local part', () => {
    expect(emailDetector.detect('@example.com')).toHaveLength(0);
  });
  it('rejects SSH clone syntax', () => {
    expect(emailDetector.detect('git clone git@github.com:org/repo.git')).toHaveLength(0);
  });
  it('rejects URL userinfo', () => {
    expect(emailDetector.detect('open https://user@host.com now')).toHaveLength(0);
    expect(emailDetector.detect('open https://user:pass@host.com now')).toHaveLength(0);
  });
});
