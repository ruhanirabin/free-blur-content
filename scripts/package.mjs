// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectZipEntries, createZip } from './lib/zip.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const outputDirectory = join(root, 'release');

const artifacts = [
  { label: 'Chrome', dist: 'dist', archiveName: (version) => `free-blur-content-${version}.zip` },
  { label: 'Firefox', dist: 'dist-firefox', archiveName: (version) => `free-blur-content-firefox-${version}.zip` },
];

const missing = artifacts.filter((artifact) => !existsSync(join(root, artifact.dist, 'manifest.json')));
if (missing.length > 0) {
  for (const artifact of missing) {
    console.error(`FAIL ${artifact.dist}/manifest.json is missing (${artifact.label}).`);
  }
  console.error('Run npm run build (Chrome) and npm run build:firefox (Firefox) before npm run package.');
  process.exit(1);
}

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const archives = artifacts.map((artifact) => {
  const entries = collectZipEntries(join(root, artifact.dist));
  const archive = createZip(entries);
  return { ...artifact, entries, archive, archivePath: join(outputDirectory, artifact.archiveName(version)) };
});

rmSync(outputDirectory, { recursive: true, force: true });
mkdirSync(outputDirectory, { recursive: true });

for (const { label, entries, archive, archivePath } of archives) {
  writeFileSync(archivePath, archive);
  console.log(`PASS packaged ${label} ${entries.length} files into ${archivePath} (${archive.length} bytes)`);
}
