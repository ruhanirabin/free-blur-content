// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { bump, chromeVersionProblem, compareStable, inferBump, parseStable, syncManifestVersion } from '../../scripts/lib/version.mjs';

describe('parseStable', () => {
  it('accepts plain MAJOR.MINOR.PATCH', () => {
    expect(parseStable('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 });
    expect(parseStable('0.0.1')).toEqual({ major: 0, minor: 0, patch: 1 });
  });

  it('rejects pre-release, build metadata, leading zeros, and partial versions', () => {
    for (const value of ['1.2.3-beta.1', '1.2.3+build.5', '01.2.3', '1.2', '1.2.3.4', 'v1.2.3', '', 'a.b.c']) {
      expect(parseStable(value)).toBeNull();
    }
    expect(parseStable(undefined)).toBeNull();
    expect(parseStable(123)).toBeNull();
  });
});

describe('bump', () => {
  it('resets lower parts when a higher part moves', () => {
    expect(bump('1.2.3', 'patch')).toBe('1.2.4');
    expect(bump('1.2.3', 'minor')).toBe('1.3.0');
    expect(bump('1.2.3', 'major')).toBe('2.0.0');
  });

  it('refuses invalid input and unknown levels', () => {
    expect(() => bump('1.2', 'patch')).toThrow();
    // @ts-expect-error an unknown level is rejected at runtime
    expect(() => bump('1.2.3', 'premajor')).toThrow();
  });
});

describe('compareStable and inferBump', () => {
  it('orders versions numerically, not as text', () => {
    expect(compareStable(parseStable('0.10.0')!, parseStable('0.9.0')!)).toBe(1);
    expect(compareStable(parseStable('1.0.0')!, parseStable('1.0.0')!)).toBe(0);
  });

  it('reports the bump level between two versions', () => {
    expect(inferBump('0.1.0', '0.1.1')).toBe('patch');
    expect(inferBump('0.1.0', '0.2.0')).toBe('minor');
    expect(inferBump('0.1.0', '1.0.0')).toBe('major');
    expect(inferBump('0.2.0', '0.1.9')).toBeNull();
    expect(inferBump('0.2.0', '0.2.0')).toBeNull();
  });
});

describe('chromeVersionProblem', () => {
  it('accepts versions Chrome can install', () => {
    expect(chromeVersionProblem('0.1.0')).toBeNull();
    expect(chromeVersionProblem('10.20.65535')).toBeNull();
  });

  it('rejects pre-release tags, numbers above 65535, and 0.0.0', () => {
    expect(chromeVersionProblem('1.0.0-beta.1')).toContain('MAJOR.MINOR.PATCH');
    expect(chromeVersionProblem('1.0.65536')).toContain('65535');
    expect(chromeVersionProblem('0.0.0')).toContain('0.0.0');
    expect(chromeVersionProblem('not-a-version')).not.toBeNull();
  });
});

describe('syncManifestVersion', () => {
  const manifest = [
    '{',
    '  "manifest_version": 3,',
    '  "name": "Free Blur Content",',
    '  "version": "0.1.0",',
    '  "minimum_chrome_version": "110"',
    '}',
    '',
  ].join('\n');

  it('replaces only the version value and keeps the layout', () => {
    const next = syncManifestVersion(manifest, '0.2.0');
    expect(next).toBe(manifest.replace('"version": "0.1.0"', '"version": "0.2.0"'));
    expect(JSON.parse(next).minimum_chrome_version).toBe('110');
  });

  it('is idempotent', () => {
    const once = syncManifestVersion(manifest, '0.2.0');
    expect(syncManifestVersion(once, '0.2.0')).toBe(once);
  });

  it('fails loudly when the version field is missing or not on its own line', () => {
    expect(() => syncManifestVersion('{"name":"x"}', '1.0.0')).toThrow();
    expect(() => syncManifestVersion('{"name":"x","version":"1.0.0"}', '1.0.1')).toThrow();
  });
});
