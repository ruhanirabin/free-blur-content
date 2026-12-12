// SPDX-License-Identifier: AGPL-3.0-or-later
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const ROOT = resolve(here, '..', '..', '..');
export const DIST_DIR = join(ROOT, 'dist');
export const MANIFEST_PATH = join(ROOT, 'manifest.json');
export const FIXTURES_DIR = join(here, '..', 'fixtures');
