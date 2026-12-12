// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const SSN_RE = /(?<![0-9])(?!000|666|9[0-9][0-9])[0-9]{3}-(?!00)[0-9]{2}-(?!0000)[0-9]{4}(?![0-9])/g;

export const ssnDetector: Detector = {
  id: 'ssn',
  categories: ['ssn'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(SSN_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      matches.push({ category: 'ssn', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
