// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeVersionProblem, syncManifestVersion } from './lib/version.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const problem = chromeVersionProblem(packageJson.version);
if (problem) {
  console.error(`FAIL package.json version "${packageJson.version}" ${problem}`);
  process.exit(1);
}
const manifestPath = join(root, 'manifest.json');
const manifestText = readFileSync(manifestPath, 'utf8');
const nextText = syncManifestVersion(manifestText, packageJson.version);
if (nextText !== manifestText) {
  writeFileSync(manifestPath, nextText);
}
console.log(`PASS manifest.json version is ${packageJson.version}`);
