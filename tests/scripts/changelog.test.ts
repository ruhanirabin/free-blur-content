// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { parseChangelog, renderRelease, requiredBump, extractReleaseNotes } from '../../scripts/lib/changelog.mjs';

const valid = [
  '# Changelog',
  '',
  'Intro text.',
  '',
  '## [Unreleased]',
  '',
  '### Fixed',
  '',
  '- Scans no longer drop nodes.',
  '',
  '## [0.2.0] - 2026-02-01',
  '',
  '### Added',
  '',
  '- Profiles can be sorted.',
  '  The list keeps the order you choose.',
  '',
  '### Removed',
  '',
  '- **BREAKING:** The old export format is gone.',
  '',
  '## [0.1.0] - 2026-01-01',
  '',
  '### Added',
  '',
  '- First release.',
  '',
].join('\n');

describe('parseChangelog', () => {
  it('accepts a well-formed changelog and reads its sections', () => {
    const parsed = parseChangelog(valid);
    expect(parsed.errors).toEqual([]);
    expect(parsed.unreleased?.groups).toEqual([
      expect.objectContaining({ name: 'Fixed' }),
    ]);
    expect(parsed.releases.map((item) => item.version)).toEqual(['0.2.0', '0.1.0']);
    expect(parsed.releases[0]?.groups[0]?.bullets[0]?.text).toBe('Profiles can be sorted. The list keeps the order you choose.');
    expect(parsed.releases[0]?.groups[1]?.bullets[0]?.breaking).toBe(true);
  });

  it('accepts an empty Unreleased section', () => {
    expect(parseChangelog('## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n').errors).toEqual([]);
  });

  it('reports a missing Unreleased heading', () => {
    expect(parseChangelog('## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n').errors.join(' ')).toContain('Unreleased');
  });

  it('reports releases that are out of order or duplicated', () => {
    const text = '## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- A.\n\n## [0.2.0] - 2026-02-01\n\n### Added\n\n- B.\n';
    expect(parseChangelog(text).errors.join(' ')).toContain('must be older');
    const twice = '## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- A.\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- A.\n';
    expect(parseChangelog(twice).errors.join(' ')).toContain('appears twice');
  });

  it('reports invalid dates and invalid version headings', () => {
    expect(parseChangelog('## [Unreleased]\n\n## [0.1.0] - 2026-02-30\n\n### Added\n\n- A.\n').errors.join(' ')).toContain('not a real calendar date');
    expect(parseChangelog('## [Unreleased]\n\n## [0.1] - 2026-01-01\n\n### Added\n\n- A.\n').errors.join(' ')).toContain('not MAJOR.MINOR.PATCH');
    expect(parseChangelog('## [Unreleased]\n\n## Version 0.1.0\n').errors.join(' ')).toContain('version heading must look like');
  });

  it('reports unknown or out-of-order sections and entries outside a section', () => {
    expect(parseChangelog('## [Unreleased]\n\n### Improved\n\n- A.\n').errors.join(' ')).toContain('must be one of');
    expect(parseChangelog('## [Unreleased]\n\n### Fixed\n\n- A.\n\n### Added\n\n- B.\n').errors.join(' ')).toContain('out of order');
    expect(parseChangelog('## [Unreleased]\n\n- Loose entry.\n').errors.join(' ')).toContain('must sit under a section heading');
  });

  it('reports empty sections, empty releases, and stray text', () => {
    expect(parseChangelog('## [Unreleased]\n\n### Fixed\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- A.\n').errors.join(' ')).toContain('has no entries');
    expect(parseChangelog('## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n').errors.join(' ')).toContain('has no entries');
    expect(parseChangelog('## [Unreleased]\n\n### Fixed\n\nRandom sentence.\n').errors.join(' ')).toContain('unexpected text');
  });
});

describe('requiredBump', () => {
  const bumpFor = (body: string, version = '1.4.0') => requiredBump(parseChangelog(`## [Unreleased]\n\n${body}`).unreleased!, version);

  it('maps sections to the smallest bump that fits', () => {
    expect(bumpFor('### Fixed\n\n- A.\n')).toBe('patch');
    expect(bumpFor('### Security\n\n- A.\n')).toBe('patch');
    expect(bumpFor('### Fixed\n\n- A.\n\n### Added\n\n- B.\n')).toBe('minor');
    expect(bumpFor('### Changed\n\n- A.\n')).toBe('minor');
    expect(bumpFor('### Deprecated\n\n- A.\n')).toBe('minor');
    expect(bumpFor('### Removed\n\n- A.\n')).toBe('major');
  });

  it('treats BREAKING entries as major, but 0.x releases use minor for breaking changes', () => {
    expect(bumpFor('### Fixed\n\n- **BREAKING:** Export format changed.\n')).toBe('major');
    expect(bumpFor('### Removed\n\n- A.\n', '0.3.0')).toBe('minor');
    expect(bumpFor('### Fixed\n\n- BREAKING: Changed.\n', '0.3.0')).toBe('minor');
  });

  it('returns null when there is nothing to release', () => {
    expect(requiredBump(parseChangelog('## [Unreleased]\n').unreleased!, '1.0.0')).toBeNull();
  });
});

describe('link definitions', () => {
  it('accepts compare and release links at the bottom of the file', () => {
    const text = '## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- A.\n\n[Unreleased]: https://example.com/r/compare/v0.1.0...HEAD\n[0.1.0]: https://example.com/r/releases/tag/v0.1.0\n';
    expect(parseChangelog(text).errors).toEqual([]);
  });

  it('moves the Unreleased link and adds a compare link when a release is rendered', () => {
    const text = '## [Unreleased]\n\n### Fixed\n\n- A fix.\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n\n[Unreleased]: https://example.com/r/compare/v0.1.0...HEAD\n[0.1.0]: https://example.com/r/releases/tag/v0.1.0\n';
    const rendered = renderRelease(text, '0.1.1', '2026-03-03');
    expect(rendered.endsWith('[Unreleased]: https://example.com/r/compare/v0.1.1...HEAD\n[0.1.1]: https://example.com/r/compare/v0.1.0...v0.1.1\n[0.1.0]: https://example.com/r/releases/tag/v0.1.0\n')).toBe(true);
    expect(parseChangelog(rendered).errors).toEqual([]);
  });
});

describe('extractReleaseNotes', () => {
  it('returns only the requested version section without the heading', () => {
    const notes = extractReleaseNotes(valid, '0.2.0');
    expect(notes).toBe('### Added\n\n- Profiles can be sorted.\n  The list keeps the order you choose.\n\n### Removed\n\n- **BREAKING:** The old export format is gone.\n');
  });

  it('rejects a version that is not in the changelog', () => {
    expect(() => extractReleaseNotes(valid, '9.9.9')).toThrow('no release section');
  });
});

describe('renderRelease', () => {
  it('moves Unreleased entries under the new version and leaves an empty Unreleased heading', () => {
    const text = '# Changelog\n\n## [Unreleased]\n\n### Fixed\n\n- A fix.\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n';
    const rendered = renderRelease(text, '0.1.1', '2026-03-03');
    expect(rendered).toBe('# Changelog\n\n## [Unreleased]\n\n## [0.1.1] - 2026-03-03\n\n### Fixed\n\n- A fix.\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n');
    expect(parseChangelog(rendered).errors).toEqual([]);
  });

  it('refuses to release an empty Unreleased section', () => {
    expect(() => renderRelease('## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- A.\n', '0.2.0', '2026-02-02')).toThrow('nothing to release');
  });
});
