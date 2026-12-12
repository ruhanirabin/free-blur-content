// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkVersionState, planRelease } from '../../scripts/lib/release.mjs';

const root = join(__dirname, '..', '..');
const read = (name: string): string => readFileSync(join(root, name), 'utf8');

const changelogWith = (unreleasedBody: string): string =>
  `# Changelog\n\n## [Unreleased]\n\n${unreleasedBody}\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n`;

const packageJson = { version: '0.1.0' };
const manifest = '{\n  "manifest_version": 3,\n  "version": "0.1.0"\n}\n';
const lock = { version: '0.1.0', packages: { '': { version: '0.1.0' } } };

describe('checkVersionState', () => {
  it('passes when every source agrees', () => {
    expect(checkVersionState({ packageJson, packageLock: lock, manifestText: manifest, changelogText: changelogWith('') })).toEqual([]);
  });

  it('reports drift in the lock file, the manifest, and the built manifest', () => {
    const problems = checkVersionState({
      packageJson,
      packageLock: { version: '0.0.9', packages: { '': { version: '0.0.9' } } },
      manifestText: manifest.replace('0.1.0', '0.2.0'),
      distManifestText: '{"version":"0.0.1"}',
      changelogText: changelogWith(''),
    });
    expect(problems.join('\n')).toContain('package-lock.json root version');
    expect(problems.join('\n')).toContain('manifest.json version is "0.2.0"');
    expect(problems.join('\n')).toContain('dist/manifest.json version is "0.0.1"');
  });

  it('requires the latest changelog release to match package.json', () => {
    const text = '## [Unreleased]\n\n## [0.3.0] - 2026-02-02\n\n### Added\n\n- Newer.\n\n## [0.1.0] - 2026-01-01\n\n### Added\n\n- Start.\n';
    expect(checkVersionState({ packageJson, packageLock: lock, manifestText: manifest, changelogText: text }).join('\n')).toContain('latest release is "0.3.0"');
  });

  it('reports a package version that Chrome cannot use', () => {
    const problems = checkVersionState({ packageJson: { version: '0.1.0-rc.1' }, manifestText: manifest, changelogText: changelogWith('') });
    expect(problems.join('\n')).toContain('package.json version');
  });

  it('passes on the real repository files', () => {
    const problems = checkVersionState({
      packageJson: JSON.parse(read('package.json')),
      packageLock: JSON.parse(read('package-lock.json')),
      manifestText: read('manifest.json'),
      changelogText: read('CHANGELOG.md'),
    });
    expect(problems).toEqual([]);
  });
});

describe('planRelease', () => {
  it('plans a minor release when Added entries are present', () => {
    const plan = planRelease({ currentVersion: '0.1.0', changelogText: changelogWith('### Added\n\n- New.\n'), request: 'minor', date: '2026-03-03' });
    expect(plan.ok).toBe(true);
    expect(plan.nextVersion).toBe('0.2.0');
    expect(plan.changelogText).toContain('## [0.2.0] - 2026-03-03');
  });

  it('refuses a bump smaller than the entries require', () => {
    const plan = planRelease({ currentVersion: '0.1.0', changelogText: changelogWith('### Added\n\n- New.\n'), request: 'patch', date: '2026-03-03' });
    expect(plan.ok).toBe(false);
    expect(plan.errors.join(' ')).toContain('needs a minor bump or larger');
  });

  it('accepts a larger bump than required', () => {
    const plan = planRelease({ currentVersion: '0.1.0', changelogText: changelogWith('### Fixed\n\n- Fix.\n'), request: 'minor', date: '2026-03-03' });
    expect(plan.ok).toBe(true);
    expect(plan.nextVersion).toBe('0.2.0');
  });

  it('accepts an explicit version and checks that it is newer', () => {
    const body = '### Fixed\n\n- Fix.\n';
    expect(planRelease({ currentVersion: '0.1.0', changelogText: changelogWith(body), request: '0.1.1', date: '2026-03-03' }).ok).toBe(true);
    expect(planRelease({ currentVersion: '0.1.0', changelogText: changelogWith(body), request: '0.1.0', date: '2026-03-03' }).errors.join(' ')).toContain('not newer');
    expect(planRelease({ currentVersion: '0.1.0', changelogText: changelogWith(body), request: 'banana', date: '2026-03-03' }).errors.join(' ')).toContain('not major, minor, patch');
  });

  it('refuses to release with nothing in Unreleased', () => {
    const plan = planRelease({ currentVersion: '0.1.0', changelogText: changelogWith(''), request: 'patch', date: '2026-03-03' });
    expect(plan.ok).toBe(false);
    expect(plan.errors.join(' ')).toContain('nothing to release');
  });

  it('treats a breaking entry as a minor bump while the major version is 0', () => {
    const plan = planRelease({ currentVersion: '0.1.0', changelogText: changelogWith('### Fixed\n\n- **BREAKING:** Storage moved.\n'), request: 'minor', date: '2026-03-03' });
    expect(plan.ok).toBe(true);
    expect(plan.required).toBe('minor');
  });
});
