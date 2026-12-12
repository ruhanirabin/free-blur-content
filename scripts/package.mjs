// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectZipEntries, createZip } from './lib/zip.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const outputDirectory = join(root, 'release');
const manifestPath = join(dist, 'manifest.json');

if (!existsSync(manifestPath)) {
  console.error('FAIL dist/manifest.json is missing. Run npm run build first.');
  process.exit(1);
}

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const entries = collectZipEntries(dist);
const archive = createZip(entries);
const archivePath = join(outputDirectory, `free-blur-content-${version}.zip`);

rmSync(outputDirectory, { recursive: true, force: true });
mkdirSync(outputDirectory, { recursive: true });
writeFileSync(archivePath, archive);

console.log(`PASS packaged ${entries.length} files into ${archivePath} (${archive.length} bytes)`);
