// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'assets', 'icon.svg');
const outDir = join(root, 'assets', 'icons');
const sizes = [16, 32, 48, 128];

mkdirSync(outDir, { recursive: true });

for (const size of sizes) {
  execFileSync('magick', [
    '-background',
    'none',
    source,
    '-resize',
    `${size}x${size}`,
    '-define',
    'png:color-type=6',
    join(outDir, `icon-${size}.png`),
  ]);
}
