// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const LABELED_RE = /(?<![A-Za-z])(?:driver'?s?\s+licen[cs]e|driving\s+licen[cs]e|licen[cs]e|DLN?)\b\s*(?:no\.?|number|#)?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9-]{4,})(?![A-Za-z0-9-])/gi;
const SHAPED_RE = /(?<![A-Za-z0-9-])[A-Z]{1,3}-[0-9]{4}-[0-9]{4}(?![A-Za-z0-9-])/g;

function digitCount(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 48 && code <= 57) count += 1;
  }
  return count;
}

export const licenseDetector: Detector = {
  id: 'license',
  categories: ['license'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(LABELED_RE)) {
      const captured = m[1];
      if (!captured) continue;
      let value = captured;
      while (value.endsWith('-')) value = value.slice(0, -1);
      if (value.length < 5 || digitCount(value) < 2) continue;
      const start = (m.index ?? 0) + m[0].length - captured.length;
      matches.push({ category: 'license', start, end: start + value.length, text: value });
    }
    for (const m of input.matchAll(SHAPED_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (matches.some((existing) => start < existing.end && existing.start < end)) continue;
      matches.push({ category: 'license', start, end, text: m[0] });
    }
    return matches;
  },
};
