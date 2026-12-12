// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const MONEY_RE = /(?:[$€£]\s?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|[$€£]\s?\d+(?:\.\d{1,2})?|(?:USD|EUR|GBP|JPY|CHF|CAD|AUD|INR)\s?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|(?:USD|EUR|GBP|JPY|CHF|CAD|AUD|INR)\s?\d+\.\d{2})/g;

export const moneyDetector: Detector = {
  id: 'money',
  categories: ['money'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(MONEY_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      matches.push({ category: 'money', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
