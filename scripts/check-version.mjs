// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkVersionState } from './lib/release.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(join(root, name), 'utf8');
const distPath = join(root, 'dist', 'manifest.json');

const problems = checkVersionState({
  packageJson: JSON.parse(read('package.json')),
  packageLock: JSON.parse(read('package-lock.json')),
  manifestText: read('manifest.json'),
  distManifestText: existsSync(distPath) ? readFileSync(distPath, 'utf8') : null,
  changelogText: read('CHANGELOG.md'),
});

if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`FAIL ${problem}`);
  }
  process.exit(1);
}
const version = JSON.parse(read('package.json')).version;
console.log(`PASS version ${version} is consistent across package.json, package-lock.json, manifest.json, and CHANGELOG.md`);
