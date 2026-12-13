// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { domainDetector } from '../../src/detectors/domain';

describe('domain detector', () => {
  it('matches bare domains', () => {
    const m = domainDetector.detect('visit example.com today');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('example.com');
  });

  it('matches subdomains and multi-part TLDs', () => {
    const m = domainDetector.detect('see mail.example.co.uk now');
    expect(m.map((x) => x.text)).toEqual(['mail.example.co.uk']);
  });

  it('ignores numeric tails that look like versions or IPs', () => {
    expect(domainDetector.detect('version v1.2.3 released')).toHaveLength(0);
    expect(domainDetector.detect('host 192.168.100.200 here')).toHaveLength(0);
  });

  it('ignores single labels and TLD-like words', () => {
    expect(domainDetector.detect('localhost')).toHaveLength(0);
    expect(domainDetector.detect('hello world')).toHaveLength(0);
  });

  it('does not match a trailing hyphen label edge', () => {
    expect(domainDetector.detect('a-.com is not valid')).toHaveLength(0);
  });
});

describe('domain + email interaction', () => {
  const input = 'write to alex@example.com or visit example.com';

  it('domain on, email off: blurs only the domain parts, not the local part', async () => {
    const { detectAll } = await import('../../src/detectors');
    const m = detectAll(input, { domain: true });
    expect(m.map((x) => x.text)).toEqual(['example.com', 'example.com']);
    expect(m.every((x) => x.category === 'domain')).toBe(true);
  });

  it('email on, domain off: blurs the whole email and nothing else', async () => {
    const { detectAll } = await import('../../src/detectors');
    const m = detectAll(input, { email: true });
    expect(m.map((x) => x.text)).toEqual(['alex@example.com']);
  });

  it('both on: blurs the email and the standalone domain', async () => {
    const { detectAll } = await import('../../src/detectors');
    const m = detectAll(input, { email: true, domain: true });
    expect(m.map((x) => [x.category, x.text])).toEqual([
      ['email', 'alex@example.com'],
      ['domain', 'example.com'],
    ]);
  });

  it('both on: the email match wins over the domain inside it', async () => {
    const { detectAll } = await import('../../src/detectors');
    const m = detectAll('alex@example.com', { email: true, domain: true });
    expect(m.map((x) => x.category)).toEqual(['email']);
  });
});
