// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const EMAIL_RE = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}/g;
const SCHEME_USERINFO_RE = /[A-Za-z][A-Za-z0-9+.-]{0,31}:\/\/[^\s/?#]{0,64}$/;

function isSchemeUserinfo(input: string, start: number): boolean {
  const previous = input.charAt(start - 1);
  if (previous !== ':' && previous !== '/') return false;
  return SCHEME_USERINFO_RE.test(input.slice(Math.max(0, start - 128), start));
}

function isSshClone(input: string, start: number, end: number, local: string): boolean {
  if (local === 'git' && input.charAt(end) === ':' && end + 1 < input.length && !/\s/.test(input.charAt(end + 1))) return true;
  return input.slice(Math.max(0, start - 4), start) === 'git ';
}

export const emailDetector: Detector = {
  id: 'email',
  categories: ['email'],
  detect(input: string): Match[] {
    if (!input.includes('@')) return [];
    const matches: Match[] = [];
    for (const m of input.matchAll(EMAIL_RE)) {
      const start = m.index ?? 0;
      const text = m[0];
      const end = start + text.length;
      if (/[A-Za-z0-9-]/.test(input.charAt(end))) continue;
      if (isSchemeUserinfo(input, start)) continue;
      if (isSshClone(input, start, end, text.slice(0, text.indexOf('@')))) continue;
      matches.push({ category: 'email', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
