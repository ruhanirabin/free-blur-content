// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const CANDIDATE_RE = /(?<![A-Za-z0-9-])[A-Za-z0-9][A-Za-z0-9-]{0,62}(?:\.[A-Za-z0-9][A-Za-z0-9-]{0,62})+(?![A-Za-z0-9-])/g;

function isValidDomain(text: string): boolean {
  const labels = text.split('.');
  const tld = labels[labels.length - 1];
  if (!/^[A-Za-z]{2,63}$/.test(tld ?? '')) return false;
  for (const label of labels) {
    if (label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
  }
  return true;
}

export const domainDetector: Detector = {
  id: 'domain',
  categories: ['domain'],
  detect(input: string): Match[] {
    if (!input.includes('.')) return [];
    const matches: Match[] = [];
    for (const m of input.matchAll(CANDIDATE_RE)) {
      const text = m[0];
      if (!isValidDomain(text)) continue;
      const start = m.index ?? 0;
      matches.push({ category: 'domain', start, end: start + text.length, text });
    }
    return matches;
  },
};
