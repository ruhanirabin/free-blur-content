// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const DAY = '(?:0?[1-9]|[12][0-9]|3[01])(?:st|nd|rd|th)?';
const YEAR = '(?:18|19|20)[0-9]{2}';
const NUMERIC_DATE = '(?:[0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2}|[0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4})';
const NAMED_DATE = `(?:${MONTH}\\s+${DAY},?\\s+${YEAR}|${DAY}\\s+${MONTH},?\\s+${YEAR})`;
const LABELED_RE = new RegExp(`\\b(?:DOB|D\\.O\\.B\\.?|date of birth|born(?:\\s+on)?|birth\\s*date|birthday)\\s*[:-]?\\s*(?:${NUMERIC_DATE}|${NAMED_DATE})`, 'gi');
const VALUE_ONLY_RE = new RegExp(`^\\s*(${DAY}\\s+${MONTH},?\\s+${YEAR})\\s*$`, 'i');

export const dobDetector: Detector = {
  id: 'dob',
  categories: ['dob'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(LABELED_RE)) {
      const start = m.index ?? 0;
      matches.push({ category: 'dob', start, end: start + m[0].length, text: m[0] });
    }
    const valueOnly = VALUE_ONLY_RE.exec(input);
    if (valueOnly?.[1]) {
      const text = valueOnly[1];
      const start = valueOnly[0].indexOf(text);
      matches.push({ category: 'dob', start, end: start + text.length, text });
    }
    return matches.sort((a, b) => a.start - b.start);
  },
};
