// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const PHONE_RE = /(?<![A-Za-z0-9+])[+(0-9][0-9(). -]{8,}/g;
const DATE_LIKE_RE = /^(\d{4}[-.]\d{2}[-.]\d{2}|\d{2}[-.]\d{2}[-.]\d{4}|\d{2}[-.]\d{2}[-.]\d{2})$/;
const TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?$/;
const DOTTED_QUAD_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const DOTTED_RE = /^\d+(?:\.\d+)+$/;

function isDottedAddressOrVersion(input: string, start: number, end: number, value: string): boolean {
  if (!DOTTED_RE.test(value)) return false;
  if (DOTTED_QUAD_RE.test(value)) return true;
  if (input.charAt(start - 1) === '.' || input.charAt(end) === '.') return true;
  return value.split('.').length >= 4;
}

export const phoneDetector: Detector = {
  id: 'phone',
  categories: ['phone'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(PHONE_RE)) {
      const start = m.index ?? 0;
      let end = start + m[0].length;
      while (end > start && !/[0-9)]/.test(input.charAt(end - 1))) end -= 1;
      if (end === start) continue;
      while (end > start && /[A-Za-z0-9]/.test(input.charAt(end)) && input.charAt(end - 1) === ')') end -= 1;
      if (/[A-Za-z0-9]/.test(input.charAt(end))) continue;
      const raw = input.slice(start, end);
      const trimmed = raw.trim();
      const digits = raw.replace(/[^0-9]/g, '');
      if (digits.length < 10 || digits.length > 15) continue;
      if (DATE_LIKE_RE.test(trimmed) || TIME_RE.test(trimmed)) continue;
      if (/^\d{4}[-.]\d{2}[-.]\d{2}/.test(trimmed)) continue;
      if (isDottedAddressOrVersion(input, start, end, trimmed)) continue;
      const hasPlus = raw.startsWith('+');
      const hasSeparator = /[(). -]/.test(raw);
      if (!hasPlus && !hasSeparator && digits.length !== 10 && digits.length !== 11) continue;
      if (digits.length === 15 && !hasPlus) continue;
      matches.push({ category: 'phone', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
