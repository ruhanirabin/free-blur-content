// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkVersionState, planRelease } from './lib/release.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(join(root, name), 'utf8');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const request = args.find((arg) => !arg.startsWith('--'));
const usage = 'Usage: npm run release -- <major|minor|patch|X.Y.Z> [--dry-run]';

if (!request) {
  console.error(usage);
  process.exit(2);
}

const packageJson = JSON.parse(read('package.json'));
const changelogPath = join(root, 'CHANGELOG.md');
const changelogText = read('CHANGELOG.md');
const today = new Date().toISOString().slice(0, 10);
const plan = planRelease({ currentVersion: packageJson.version, changelogText, request, date: today });

if (!plan.ok) {
  for (const error of plan.errors) {
    console.error(`FAIL ${error}`);
  }
  process.exit(1);
}

console.log(`Release ${packageJson.version} -> ${plan.nextVersion} (${plan.required} bump, dated ${today})`);
if (dryRun) {
  console.log('Dry run: no files were changed.');
  process.exit(0);
}

execFileSync('npm', ['version', plan.nextVersion, '--no-git-tag-version'], { cwd: root, stdio: 'inherit' });
writeFileSync(changelogPath, plan.changelogText);

const problems = checkVersionState({
  packageJson: JSON.parse(read('package.json')),
  packageLock: JSON.parse(read('package-lock.json')),
  manifestText: read('manifest.json'),
  changelogText: read('CHANGELOG.md'),
});
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`FAIL ${problem}`);
  }
  process.exit(1);
}

console.log(`PASS released ${plan.nextVersion}. Review the diff, run npm run check, then commit and tag v${plan.nextVersion}.`);
