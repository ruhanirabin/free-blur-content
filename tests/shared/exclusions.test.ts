// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest';
import { exclusionMatches, isHostExcluded, normalizeHost, normalizeHosts } from '../../src/shared/exclusions';

describe('normalizeHost', () => {
  it('lowercases and trims a plain hostname', () => {
    expect(normalizeHost('  Example.COM ')).toBe('example.com');
  });

  it('strips scheme, credentials, port, path, query, and fragment', () => {
    expect(normalizeHost('https://user:pass@mail.google.com:443/inbox?q=1#top')).toBe('mail.google.com');
    expect(normalizeHost('http://localhost:3000/app')).toBe('localhost');
  });

  it('rejects empty and malformed values', () => {
    expect(normalizeHost('')).toBeNull();
    expect(normalizeHost('   ')).toBeNull();
    expect(normalizeHost('not a host')).toBeNull();
    expect(normalizeHost('-bad.example.com')).toBeNull();
    expect(normalizeHost('a..b')).toBeNull();
    expect(normalizeHost('https://')).toBeNull();
    expect(normalizeHost(`${'a'.repeat(250)}.com`)).toBeNull();
  });

  it('accepts IPv4 hosts', () => {
    expect(normalizeHost('http://192.168.0.10:8080/')).toBe('192.168.0.10');
  });
});

describe('normalizeHosts', () => {
  it('drops invalid entries, dedupes, and keeps order', () => {
    expect(normalizeHosts(['B.example.com', 'bad host', 'a.example.com', 'b.example.com', 42])).toEqual([
      'b.example.com',
      'a.example.com',
    ]);
  });

  it('returns an empty list for non-arrays', () => {
    expect(normalizeHosts(undefined)).toEqual([]);
    expect(normalizeHosts('example.com')).toEqual([]);
  });
});

describe('isHostExcluded', () => {
  it('matches exact hosts only, so subdomains stay separate', () => {
    const excluded = ['figma.com'];
    expect(isHostExcluded('figma.com', excluded)).toBe(true);
    expect(isHostExcluded('www.figma.com', excluded)).toBe(false);
    expect(isHostExcluded('FIGMA.COM', excluded)).toBe(true);
    expect(isHostExcluded('notfigma.com', excluded)).toBe(false);
  });
});

describe('exclusionMatches', () => {
  it('builds match patterns for content script exclusions', () => {
    expect(exclusionMatches(['example.com', 'figma.com'])).toEqual([
      '*://example.com/*',
      '*://figma.com/*',
    ]);
  });
});
