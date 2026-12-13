// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { detectAll, detectors } from '../../src/detectors';
import type { Category } from '../../src/shared/types';

const ALL_ON: Partial<Record<Category, boolean>> = {
  email: true, card: true, iban: true, ssn: true, license: true, phone: true, apikey: true,
  jwt: true, privatekey: true, dbconn: true, crypto: true, password: true,
  money: true, dob: true, address: true,
};

describe('detectAll', () => {
  it('returns nothing when all categories are disabled', () => {
    expect(detectAll('email me at a@b.co', {})).toHaveLength(0);
  });
  it('detects an email when only email is enabled', () => {
    const m = detectAll('mail a@b.co', { email: true });
    expect(m).toHaveLength(1);
    expect(m[0]?.category).toBe('email');
  });
  it('keeps text slice consistent with input', () => {
    const input = 'reach a@b.co or 555-123-4567 please';
    for (const m of detectAll(input, ALL_ON)) {
      expect(m.text).toBe(input.slice(m.start, m.end));
    }
  });
  it('returns matches sorted by start with no overlaps', () => {
    const input = 'a@b.co and 555-123-4567 and 4111 1111 1111 1111';
    const m = detectAll(input, ALL_ON);
    for (let i = 1; i < m.length; i += 1) {
      const prev = m[i - 1]!;
      const cur = m[i]!;
      expect(cur.start).toBeGreaterThanOrEqual(prev.end);
    }
    const starts = m.map((x) => x.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });
  it('respects disabled categories', () => {
    const m = detectAll('a@b.co 555-123-4567', { email: true, phone: false });
    expect(m.every((x) => x.category === 'email')).toBe(true);
  });
  it('prefers the longer match on overlap and never overlaps output', () => {
    const input = '4111 1111 1111 1111';
    const m = detectAll(input, ALL_ON);
    const total = m.reduce((acc, x) => acc + (x.end - x.start), 0);
    expect(total).toBe(input.length);
    expect(m[0]?.category).toBe('card');
  });
  it('ignores the password category since no detector exists for it', () => {
    const m = detectAll('secretpassword123', { password: true });
    expect(m).toHaveLength(0);
  });
  it('exposes a stable detector ordering', () => {
    expect(detectors.length).toBe(16);
    expect(new Set(detectors.map((d) => d.id)).size).toBe(16);
  });
  it('detects an SSN-shaped sample and a licence number', () => {
    const m = detectAll('SSN 999-54-3210, licence QX-7319-4402', ALL_ON);
    expect(m.map((x) => [x.category, x.text])).toEqual([
      ['ssn', '999-54-3210'],
      ['license', 'QX-7319-4402'],
    ]);
  });
  it('detects false-positive bait without matches', () => {
    expect(detectAll('Order #1234567890123', ALL_ON)).toHaveLength(0);
    expect(detectAll('uuid 123e4567-e89b-12d3-a456-426614174000', ALL_ON)).toHaveLength(0);
    expect(detectAll('git sha de305d54af4f9b186f3ef5a4428f1e5c0bcb33f8', ALL_ON)).toHaveLength(0);
    expect(detectAll('version v1.2.3', ALL_ON)).toHaveLength(0);
    expect(detectAll('at 2026-12-12T08:41:53Z', ALL_ON)).toHaveLength(0);
    expect(detectAll('git clone git@github.com:org/repo.git', ALL_ON)).toHaveLength(0);
    expect(detectAll('open https://user@host.com', ALL_ON)).toHaveLength(0);
    expect(detectAll('host 192.168.100.200', ALL_ON)).toHaveLength(0);
    expect(detectAll('build 1.234.567.8901', ALL_ON)).toHaveLength(0);
    expect(detectAll('https://x.com/user/status/1234567890123456785', ALL_ON)).toHaveLength(0);
  });
});
