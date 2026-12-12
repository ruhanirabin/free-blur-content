// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const ADDRESS_RE = /(?<![A-Za-z0-9])\d{1,6}\s+(?:[A-Za-z0-9.'-]+\s+){0,3}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Way|Court|Ct|Place|Pl|Terrace|Ter)(?![A-Za-z])\.?/g;

export const addressDetector: Detector = {
  id: 'address',
  categories: ['address'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(ADDRESS_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      matches.push({ category: 'address', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
