// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const PATTERNS: readonly RegExp[] = [
  /(?<![A-Za-z0-9])AKIA[0-9A-Z]{16}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9_])ghp_[A-Za-z0-9]{36}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{82}(?![A-Za-z0-9_])/g,
  /(?<![A-Za-z0-9_])sk_live_[0-9a-zA-Z]{24,}(?![0-9a-zA-Z])/g,
  /(?<![A-Za-z0-9_])sk_test_[0-9a-zA-Z]{24,}(?![0-9a-zA-Z])/g,
  /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z\-_]{35}(?![0-9A-Za-z\-_])/g,
  /(?<![A-Za-z0-9_-])xox[abprs]-[0-9A-Za-z-]{10,}(?![0-9A-Za-z-])/g,
];

export const apikeyDetector: Detector = {
  id: 'apikey',
  categories: ['apikey'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const re of PATTERNS) {
      re.lastIndex = 0;
      for (const m of input.matchAll(re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        matches.push({ category: 'apikey', start, end, text: input.slice(start, end) });
      }
    }
    return matches;
  },
};
