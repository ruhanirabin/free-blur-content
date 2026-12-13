// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const ADDRESS_RE = /(?<![A-Za-z0-9])\d{1,6}\s+(?:[A-Za-z0-9.'-]+\s+){0,3}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Way|Court|Ct|Place|Pl|Terrace|Ter)(?![A-Za-z])\.?/g;
const LABELED_RE = /(?:billing|shipping|mailing|postal|delivery|home|work|office|residential|street)?\s*address(?:\s+is)?\s*[:#-]?\s*([0-9][^.!?;\n]{2,80})/gi;

function labeledValue(raw: string): string | null {
  const value = raw.trim().replace(/[,\s-]+$/, '');
  if (!value.includes(',')) return null;
  if (!/[A-Za-z]/.test(value)) return null;
  return value;
}

function overlaps(a: Match, b: Match): boolean {
  return a.start < b.end && b.start < a.end;
}

export const addressDetector: Detector = {
  id: 'address',
  categories: ['address'],
  detect(input: string): Match[] {
    const street: Match[] = [];
    for (const m of input.matchAll(ADDRESS_RE)) {
      const start = m.index ?? 0;
      street.push({ category: 'address', start, end: start + m[0].length, text: m[0] });
    }
    const labeled: Match[] = [];
    for (const m of input.matchAll(LABELED_RE)) {
      const captured = m[1];
      if (!captured) continue;
      const value = labeledValue(captured);
      if (!value) continue;
      const start = (m.index ?? 0) + m[0].length - captured.length;
      labeled.push({ category: 'address', start, end: start + value.length, text: value });
    }
    const kept: Match[] = [];
    for (const match of [...labeled, ...street].sort((a, b) => (b.end - b.start) - (a.end - a.start))) {
      if (kept.some((existing) => overlaps(match, existing))) continue;
      kept.push(match);
    }
    return kept.sort((a, b) => a.start - b.start);
  },
};
