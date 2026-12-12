// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const DOB_RE = /(?:DOB|D\.O\.B\.?|Date of birth|date of birth|Born on|born on|Birth date|Birthdate)\s*[:-]?\s*(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4})/g;

export const dobDetector: Detector = {
  id: 'dob',
  categories: ['dob'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(DOB_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      matches.push({ category: 'dob', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
