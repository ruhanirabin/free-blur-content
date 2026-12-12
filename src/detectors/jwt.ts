// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';
import { base64UrlDecodeToString } from './util/encoding';

const JWT_RE = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?![A-Za-z0-9_-])/g;

export const jwtDetector: Detector = {
  id: 'jwt',
  categories: ['jwt'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(JWT_RE)) {
      const start = m.index ?? 0;
      const raw = m[0];
      const firstDot = raw.indexOf('.');
      const headerJson = base64UrlDecodeToString(raw.slice(0, firstDot));
      if (headerJson === null) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(headerJson);
      } catch {
        continue;
      }
      if (typeof parsed !== 'object' || parsed === null) continue;
      const alg = (parsed as Record<string, unknown>).alg;
      if (typeof alg !== 'string' || alg.length === 0) continue;
      const end = start + raw.length;
      matches.push({ category: 'jwt', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
