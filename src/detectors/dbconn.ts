// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const DBCONN_RE = /(?<![A-Za-z0-9+.-])(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?|mssql|sqlserver):\/\/[^\s/:@]{1,256}:[^\s/@]{1,512}@[^\s/?#]{1,255}/g;

export const dbconnDetector: Detector = {
  id: 'dbconn',
  categories: ['dbconn'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(DBCONN_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      matches.push({ category: 'dbconn', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
