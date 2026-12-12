// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const CARD_RE = /(?<![A-Za-z0-9])(?:[0-9][- ]?){12,18}[0-9](?![A-Za-z0-9])/g;

function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

function brandValid(digits: string): boolean {
  const length = digits.length;
  if (length < 13 || length > 19) return false;
  if (digits.charAt(0) === '4') return length === 13 || length === 16 || length === 19;
  if (digits.startsWith('62')) return length >= 16;
  if (length !== 16 && length !== 15) return false;
  const first2 = Number(digits.slice(0, 2));
  const first3 = Number(digits.slice(0, 3));
  const first4 = Number(digits.slice(0, 4));
  if (length === 15) return first2 === 34 || first2 === 37;
  if (first2 >= 51 && first2 <= 55) return true;
  if (first4 >= 2221 && first4 <= 2720) return true;
  return digits.startsWith('6011') || first2 === 65 || (first3 >= 644 && first3 <= 649);
}

export const cardDetector: Detector = {
  id: 'card',
  categories: ['card'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(CARD_RE)) {
      const start = m.index ?? 0;
      const raw = m[0];
      const digits = raw.replace(/[- ]/g, '');
      if (digits.length < 13 || digits.length > 19) continue;
      if (/^(\d)\1+$/.test(digits)) continue;
      if (!brandValid(digits)) continue;
      if (!luhnValid(digits)) continue;
      const end = start + raw.length;
      matches.push({ category: 'card', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
