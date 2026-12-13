// SPDX-License-Identifier: AGPL-3.0-or-later
export const MAX_KEYWORDS = 200;
export const MAX_KEYWORD_LENGTH = 100;

export function normalizeKeywords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().replace(/\s+/g, ' ');
    if (trimmed.length === 0 || trimmed.length > MAX_KEYWORD_LENGTH) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= MAX_KEYWORDS) break;
  }
  return out;
}

export function parseKeywordsText(text: string): string[] {
  return normalizeKeywords(text.split('\n'));
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildKeywordPattern(keywords: string[]): RegExp | null {
  const normalized = normalizeKeywords(keywords);
  if (normalized.length === 0) return null;
  const alternatives = [...normalized]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
}
