// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest';
import {
  hostFromOrigin,
  toggleExcludedHost,
  excludedCountLabel,
  parseExcludedHostsText,
} from '../../src/ui/exclusions';

describe('hostFromOrigin', () => {
  it('returns the hostname for http origins', () => {
    expect(hostFromOrigin('https://example.com')).toBe('example.com');
    expect(hostFromOrigin('http://sub.example.co.uk:8080')).toBe('sub.example.co.uk');
  });

  it('returns null for null input', () => {
    expect(hostFromOrigin(null)).toBeNull();
  });

  it('returns null for non-http(s) origins', () => {
    expect(hostFromOrigin('chrome://extensions')).toBeNull();
    expect(hostFromOrigin('file:///tmp/x.html')).toBeNull();
  });

  it('returns null for invalid origins', () => {
    expect(hostFromOrigin('not a url')).toBeNull();
    expect(hostFromOrigin('')).toBeNull();
  });

  it('lowercases the hostname', () => {
    expect(hostFromOrigin('https://EXAMPLE.COM')).toBe('example.com');
  });
});

describe('toggleExcludedHost', () => {
  it('adds a host when excluded is true', () => {
    expect(toggleExcludedHost([], 'example.com', true)).toEqual(['example.com']);
  });

  it('does not duplicate an existing host', () => {
    expect(toggleExcludedHost(['example.com'], 'example.com', true)).toEqual(['example.com']);
  });

  it('dedupes case-insensitively', () => {
    expect(toggleExcludedHost(['EXAMPLE.com'], 'example.com', true)).toEqual(['example.com']);
  });

  it('removes a host when excluded is false', () => {
    expect(toggleExcludedHost(['a.com', 'b.com'], 'a.com', false)).toEqual(['b.com']);
  });

  it('remove is case-insensitive', () => {
    expect(toggleExcludedHost(['A.com'], 'a.com', false)).toEqual([]);
  });

  it('returns a new array and does not mutate the input', () => {
    const input = ['a.com'];
    const out = toggleExcludedHost(input, 'b.com', true);
    expect(out).toEqual(['a.com', 'b.com']);
    expect(input).toEqual(['a.com']);
  });

  it('returns a copy when the host is invalid', () => {
    const input = ['a.com'];
    const out = toggleExcludedHost(input, '???', true);
    expect(out).toEqual(['a.com']);
    expect(out).not.toBe(input);
  });
});

describe('excludedCountLabel', () => {
  it('labels an empty list', () => {
    expect(excludedCountLabel([])).toBe('No sites excluded');
  });

  it('uses singular for one site', () => {
    expect(excludedCountLabel(['a.com'])).toBe('1 site excluded');
  });

  it('uses plural for many sites', () => {
    expect(excludedCountLabel(['a.com', 'b.com', 'c.com'])).toBe('3 sites excluded');
  });
});

describe('parseExcludedHostsText', () => {
  it('parses one host per line', () => {
    expect(parseExcludedHostsText('a.com\nb.com')).toEqual({ hosts: ['a.com', 'b.com'], invalid: [] });
  });

  it('trims whitespace and skips empty lines', () => {
    expect(parseExcludedHostsText('  a.com  \n\n   \nb.com\n')).toEqual({
      hosts: ['a.com', 'b.com'],
      invalid: [],
    });
  });

  it('collects invalid lines verbatim', () => {
    expect(parseExcludedHostsText('a.com\nnot a host\nb.com\nalso bad!')).toEqual({
      hosts: ['a.com', 'b.com'],
      invalid: ['not a host', 'also bad!'],
    });
  });

  it('dedupes hosts case-insensitively', () => {
    expect(parseExcludedHostsText('A.com\na.com\nB.com')).toEqual({
      hosts: ['a.com', 'b.com'],
      invalid: [],
    });
  });

  it('returns empty results for empty input', () => {
    expect(parseExcludedHostsText('')).toEqual({ hosts: [], invalid: [] });
    expect(parseExcludedHostsText('\n\n  \n')).toEqual({ hosts: [], invalid: [] });
  });

  it('normalizes URLs down to their host', () => {
    expect(parseExcludedHostsText('https://Example.com/path?q=1')).toEqual({
      hosts: ['example.com'],
      invalid: [],
    });
  });
});
