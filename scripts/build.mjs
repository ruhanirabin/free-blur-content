// SPDX-License-Identifier: AGPL-3.0-or-later
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { toFirefoxManifestText } from './lib/firefox.mjs';
import { chromeVersionProblem, syncManifestVersion } from './lib/version.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const targets = {
  chrome: { outDirName: 'dist', deriveManifest: (manifestText) => manifestText },
  firefox: { outDirName: 'dist-firefox', deriveManifest: toFirefoxManifestText },
};

const targetName = process.argv[2] ?? 'chrome';
if (!Object.hasOwn(targets, targetName)) {
  throw new Error(`Unknown build target "${targetName}". Use chrome or firefox.`);
}
const { outDirName, deriveManifest } = targets[targetName];
const outDir = join(root, outDirName);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: {
    background: 'src/background/index.ts',
    content: 'src/content/index.ts',
    'share-main': 'src/content/share/main-world.ts',
    popup: 'popup/popup.ts',
    options: 'options/options.ts',
  },
  outdir: outDir,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'chrome110',
  minify: false,
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info',
});

const copies = ['popup/popup.html', 'popup/popup.css', 'options/options.html', 'options/options.css'];
for (const file of copies) {
  copyFileSync(join(root, file), join(outDir, file.split('/').pop() ?? file));
}

mkdirSync(join(outDir, 'icons'), { recursive: true });
for (const size of [16, 32, 48, 128]) {
  copyFileSync(join(root, 'assets', 'icons', `icon-${size}.png`), join(outDir, 'icons', `icon-${size}.png`));
}

const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const versionProblem = chromeVersionProblem(packageJson.version);
if (versionProblem) {
  throw new Error(`package.json version "${packageJson.version}" ${versionProblem}`);
}
const manifestText = readFileSync(join(root, 'manifest.json'), 'utf8');
writeFileSync(join(outDir, 'manifest.json'), deriveManifest(syncManifestVersion(manifestText, packageJson.version)));
console.log(`PASS built ${targetName} into ${outDirName}/`);
