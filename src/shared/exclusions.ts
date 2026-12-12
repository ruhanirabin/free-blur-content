// SPDX-License-Identifier: AGPL-3.0-or-later
const MAX_HOST_LENGTH = 253;
const MAX_EXCLUDED_HOSTS = 200;
const HOST_PATTERN =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function normalizeHost(value: string): string | null {
  let host = value.trim().toLowerCase();
  if (!host) return null;
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  host = host.split('/')[0] ?? '';
  host = host.split('?')[0] ?? '';
  host = host.split('#')[0] ?? '';
  host = host.split('@').pop() ?? '';
  host = host.replace(/:\d+$/, '');
  host = host.endsWith('.') ? host.slice(0, -1) : host;
  if (host.length === 0) return null;
  if (host.length > MAX_HOST_LENGTH) return null;
  if (!HOST_PATTERN.test(host)) return null;
  return host;
}

export function normalizeHosts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const host = normalizeHost(entry);
    if (!host || seen.has(host)) continue;
    seen.add(host);
    out.push(host);
    if (out.length >= MAX_EXCLUDED_HOSTS) break;
  }
  return out;
}

export function isHostExcluded(hostname: string, excluded: readonly string[]): boolean {
  const host = normalizeHost(hostname);
  return host !== null && excluded.includes(host);
}

export function exclusionMatches(hosts: readonly string[]): string[] {
  return hosts.map((host) => `*://${host}/*`);
}
