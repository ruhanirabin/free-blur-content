// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const IPV4_CANDIDATE_RE = /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?!\d|\.\d)/g;
const IPV6_CANDIDATE_RE = /(?<![0-9A-Fa-f:.])(?=[0-9A-Fa-f:.]*:[0-9A-Fa-f:.]*:)[0-9A-Fa-f:.]{2,}(?![0-9A-Fa-f:.])/g;
const IPV6_MAX_LENGTH = 45;
const HEX_GROUP_RE = /^[0-9A-Fa-f]{1,4}$/;

function isValidIpv4(text: string): boolean {
  const parts = text.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (part.length > 1 && part.startsWith('0')) return false;
    const value = Number(part);
    if (value > 255) return false;
  }
  return true;
}

function hasValidIpv6Groups(text: string): boolean {
  if (text.length > IPV6_MAX_LENGTH) return false;
  const doubleColons = (text.match(/::/g) ?? []).length;
  if (doubleColons > 1) return false;
  if (doubleColons === 1) {
    const [left, right] = text.split('::');
    const groups = [...(left ? left.split(':') : []), ...(right ? right.split(':') : [])];
    return groups.length > 0 && groups.length <= 7 && groups.every((group) => HEX_GROUP_RE.test(group));
  }
  const groups = text.split(':');
  return groups.length === 8 && groups.every((group) => HEX_GROUP_RE.test(group));
}

function isValidIpv6(text: string): boolean {
  const lastColon = text.lastIndexOf(':');
  const tail = text.slice(lastColon + 1);
  if (tail.includes('.')) {
    if (!isValidIpv4(tail)) return false;
    return hasValidIpv6Groups(`${text.slice(0, lastColon)}:0:0`);
  }
  return hasValidIpv6Groups(text);
}

function pushMatches(input: string, re: RegExp, category: 'ip', test: (text: string) => boolean, matches: Match[]): void {
  for (const m of input.matchAll(re)) {
    let start = m.index ?? 0;
    let text = m[0];
    const leadingDots = /^\.+/.exec(text)?.[0].length ?? 0;
    if (leadingDots > 0) {
      start += leadingDots;
      text = text.slice(leadingDots);
    }
    text = text.replace(/\.+$/, '');
    if (!test(text)) continue;
    matches.push({ category, start, end: start + text.length, text });
  }
}

export const ipDetector: Detector = {
  id: 'ip',
  categories: ['ip'],
  detect(input: string): Match[] {
    const ipv6: Match[] = [];
    if (input.includes(':')) pushMatches(input, IPV6_CANDIDATE_RE, 'ip', isValidIpv6, ipv6);
    const ipv4: Match[] = [];
    if (input.includes('.')) pushMatches(input, IPV4_CANDIDATE_RE, 'ip', isValidIpv4, ipv4);
    const merged = [...ipv6, ...ipv4.filter((v4) => !ipv6.some((v6) => v6.start <= v4.start && v6.end >= v4.end))];
    return merged.sort((a, b) => a.start - b.start);
  },
};
