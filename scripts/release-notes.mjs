// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractReleaseNotes } from './lib/changelog.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const extractMode = args[0] === '--extract';
const tagOrVersion = extractMode ? args[2] : args[0];
const usage = 'Usage: node scripts/release-notes.mjs <tag> | --extract <CHANGELOG.md> <version>';

if (!tagOrVersion) {
  console.error(usage);
  process.exit(2);
}

const version = tagOrVersion.replace(/^v/, '');
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`FAIL "${tagOrVersion}" is not a v-prefixed MAJOR.MINOR.PATCH tag.`);
  process.exit(1);
}

const changelogPath = extractMode ? args[1] : join(root, 'CHANGELOG.md');
if (!changelogPath) {
  console.error(usage);
  process.exit(2);
}

if (!extractMode) {
  const packageVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  if (packageVersion !== version) {
    console.error(`FAIL tag ${tagOrVersion} does not match package.json version ${packageVersion}.`);
    process.exit(1);
  }
}

let notes;
try {
  notes = extractReleaseNotes(readFileSync(changelogPath, 'utf8'), version);
} catch (error) {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
if (extractMode) {
  process.stdout.write(notes);
  process.exit(0);
}

if (notes.trim() === '') {
  console.error(`FAIL release ${version} has no notes in CHANGELOG.md.`);
  process.exit(1);
}

const outputDirectory = join(root, 'release');
mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, 'notes.md'), notes);
console.log(`PASS wrote release notes for ${version} to ${join(outputDirectory, 'notes.md')}`);
