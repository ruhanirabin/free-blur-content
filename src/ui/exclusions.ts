// SPDX-License-Identifier: AGPL-3.0-or-later
import { normalizeHost } from '../shared/exclusions';

export function hostFromOrigin(origin: string | null): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = normalizeHost(url.hostname);
    return host;
  } catch {
    return null;
  }
}

export function toggleExcludedHost(list: readonly string[], host: string, excluded: boolean): string[] {
  const normalized = normalizeHost(host);
  if (!normalized) return [...list];
  const rest = list.filter((entry) => normalizeHost(entry) !== normalized);
  if (excluded) {
    return [...rest, normalized];
  }
  return rest;
}

export function excludedCountLabel(list: readonly string[]): string {
  if (list.length === 0) return 'No sites excluded';
  if (list.length === 1) return '1 site excluded';
  return `${list.length} sites excluded`;
}

export function parseExcludedHostsText(text: string): { hosts: string[]; invalid: string[] } {
  const hosts: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const host = normalizeHost(line);
    if (!host) {
      invalid.push(line);
      continue;
    }
    if (seen.has(host)) continue;
    seen.add(host);
    hosts.push(host);
  }
  return { hosts, invalid };
}
