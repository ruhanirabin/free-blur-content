// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { detectAll, detectors } from '../../src/detectors';
import { emailDetector } from '../../src/detectors/email';
import type { Category } from '../../src/shared/types';

const SIZE = 200_000;
const BUDGET_MS = 500;
const ALL_ON: Partial<Record<Category, boolean>> = {
  email: true, card: true, iban: true, ssn: true, license: true, phone: true, apikey: true,
  jwt: true, privatekey: true, dbconn: true, crypto: true, password: true,
  money: true, dob: true, address: true, domain: true, keyword: true, ip: true,
};

function build(unit: string): string {
  return unit.repeat(Math.ceil(SIZE / unit.length)).slice(0, SIZE);
}

const MIX_UNIT = 'a7-.+/=1234 a.0xeyJ-----BEGIN://a:xox';

const CASES: readonly { name: string; text: string }[] = [
  { name: 'letters', text: build('a') },
  { name: 'digits', text: build('7') },
  { name: 'hyphens', text: build('-') },
  { name: 'dots', text: build('.') },
  { name: 'pluses', text: build('+') },
  { name: 'slashes', text: build('/') },
  { name: 'equals', text: build('=') },
  { name: 'base64', text: build('QUJDREVGR0grLz0=') },
  { name: 'hex', text: build('deadbeef') },
  { name: 'repeated 1234', text: build('1234 ') },
  { name: 'a dot', text: build('a.') },
  { name: 'zero x', text: build('0x') },
  { name: 'eyJ', text: build('eyJ') },
  { name: 'pem begin', text: build('-----BEGIN') },
  { name: 'url colon', text: build('://a:') },
  { name: 'xox', text: build('xox') },
  { name: 'mix', text: build(MIX_UNIT) },
];

function elapsed(fn: () => void): number {
  const started = performance.now();
  fn();
  return performance.now() - started;
}

describe('detector performance on adversarial input', () => {
  for (const { name, text } of CASES) {
    it(`keeps detectAll under budget for ${name}`, () => {
      expect(text.length).toBe(SIZE);
      expect(elapsed(() => { detectAll(text, ALL_ON); })).toBeLessThan(BUDGET_MS);
    }, 30_000);
    it(`keeps every detector under budget for ${name}`, () => {
      for (const detector of detectors) {
        expect(elapsed(() => { detector.detect(text); }), detector.id).toBeLessThan(BUDGET_MS);
      }
    }, 30_000);
  }
  it('keeps the email ReDoS fixture under budget', () => {
    const fixture = 'a'.repeat(SIZE);
    expect(elapsed(() => { emailDetector.detect(fixture); })).toBeLessThan(BUDGET_MS);
  }, 30_000);
});
