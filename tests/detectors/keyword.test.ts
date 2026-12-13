// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { detectAll } from '../../src/detectors';
import { createKeywordDetector } from '../../src/detectors/keyword';
import { normalizeKeywords, parseKeywordsText, MAX_KEYWORD_LENGTH } from '../../src/shared/keywords';

describe('keyword detector', () => {
  it('matches whole words case-insensitively', () => {
    const detector = createKeywordDetector(['Project Falcon']);
    expect(detector).not.toBeNull();
    const matches = detector?.detect('Project FALCON shipped, then project falcon again') ?? [];
    expect(matches.map((m) => m.text)).toEqual(['Project FALCON', 'project falcon']);
  });

  it('does not match inside a larger word', () => {
    const detector = createKeywordDetector(['acme']);
    expect(detector?.detect('acmecorp acme').map((m) => m.text)).toEqual(['acme']);
  });

  it('escapes regex metacharacters in keywords', () => {
    const detector = createKeywordDetector(['a.b (test)']);
    expect(detector?.detect('a.b (test)')).toHaveLength(1);
    expect(detector?.detect('axb (test)')).toHaveLength(0);
  });

  it('returns null when no usable keywords are given', () => {
    expect(createKeywordDetector([])).toBeNull();
    expect(createKeywordDetector(['   '])).toBeNull();
  });

  it('detectAll wires keyword matches through the keyword category', () => {
    const matches = detectAll('the codename is Bluefin', { keyword: true }, { keywords: ['bluefin'] });
    expect(matches).toHaveLength(1);
    expect(matches[0]?.category).toBe('keyword');
  });

  it('detectAll ignores the keyword category when keywords are absent', () => {
    expect(detectAll('the codename is Bluefin', { keyword: true }, { keywords: [] })).toHaveLength(0);
    expect(detectAll('the codename is Bluefin', { keyword: true })).toHaveLength(0);
  });
});

describe('keyword parsing', () => {
  it('normalizes case, whitespace, and duplicates', () => {
    expect(normalizeKeywords([' Acme ', 'acme', 'Project  Falcon', ''])).toEqual(['Acme', 'Project Falcon']);
  });

  it('drops entries longer than the limit', () => {
    expect(normalizeKeywords(['x'.repeat(MAX_KEYWORD_LENGTH + 1)])).toEqual([]);
  });

  it('parses one keyword per line', () => {
    expect(parseKeywordsText('one\n\n two \nthree')).toEqual(['one', 'two', 'three']);
  });
});
