// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';
import { buildKeywordPattern, normalizeKeywords } from '../shared/keywords';

export function createKeywordDetector(keywords: string[]): Detector | null {
  const pattern = buildKeywordPattern(keywords);
  if (!pattern) return null;
  return {
    id: 'keyword',
    categories: ['keyword'],
    detect(input: string): Match[] {
      pattern.lastIndex = 0;
      const matches: Match[] = [];
      for (const m of input.matchAll(pattern)) {
        const start = m.index ?? 0;
        matches.push({ category: 'keyword', start, end: start + m[0].length, text: m[0] });
      }
      return matches;
    },
  };
}

export { normalizeKeywords };
