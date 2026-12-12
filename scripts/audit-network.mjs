// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALL_URLS = '<all' + '_urls>';
const REQUIRED_PERMISSIONS = ['storage', 'activeTab', 'scripting', 'contextMenus', 'commands'];
const REQUIRED_OPTIONAL_HOSTS = ['http://*/*', 'https://*/*'];
const FORBIDDEN_IN_MANIFEST = ['host_permissions', 'content_scripts'];

const FORBIDDEN_PATTERNS = [
  { name: 'fetch()', pattern: /\bfetch\s*\(/ },
  { name: 'XMLHttpRequest', pattern: /\bXMLHttpRequest\b/ },
  { name: 'WebSocket', pattern: /\bWebSocket\b/ },
  { name: 'sendBeacon', pattern: /\bsendBeacon\b/ },
  { name: 'EventSource', pattern: /\bEventSource\b/ },
  { name: 'importScripts', pattern: /\bimportScripts\b/ },
  { name: 'Worker with remote URL', pattern: /new\s+Worker\s*\(\s*['"`]https?:/ },
  { name: 'chrome.storage.sync', pattern: /\bstorage\.sync\b/ },
  { name: 'all-sites host token', pattern: new RegExp(ALL_URLS.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) },
  { name: 'dynamic import of URL', pattern: /\bimport\s*\(\s*['"`]https?:/ },
];

const URL_PATTERN = /https?:\/\/[^\s'"`<>)\\]+/g;
const SOURCE_DIRS = ['src', 'popup', 'options'];
const SOURCE_EXTENSIONS = new Set(['.ts', '.js', '.mjs', '.html', '.json']);
const DIST_EXTENSIONS = new Set(['.js', '.html', '.json', '.css']);

const failures = [];
const passes = [];

function walk(dir, extensions) {
  const files = [];
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walk(full, extensions));
    } else if (extensions.has(extname(full))) {
      files.push(full);
    }
  }
  return files;
}

function rel(file) {
  return relative(root, file);
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function scanTokens(file, text) {
  for (const { name, pattern } of FORBIDDEN_PATTERNS) {
    const globalPattern = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
    for (const match of text.matchAll(globalPattern)) {
      failures.push(`${rel(file)}:${lineOf(text, match.index ?? 0)} forbidden token: ${name}`);
    }
  }
}

function readDonationUrl() {
  const text = readFileSync(join(root, 'src/shared/constants.ts'), 'utf8');
  const match = /export const DONATION_URL = '([^']+)'/.exec(text);
  if (!match || !match[1]) {
    failures.push('src/shared/constants.ts: DONATION_URL not found');
    return null;
  }
  return match[1];
}

function validateManifest(file) {
  const text = readFileSync(file, 'utf8');
  const label = rel(file);
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch (error) {
    failures.push(`${label}:1 invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  if (manifest.manifest_version !== 3) {
    failures.push(`${label}: manifest_version must be 3`);
  }
  if (JSON.stringify(manifest.permissions) !== JSON.stringify(REQUIRED_PERMISSIONS)) {
    failures.push(`${label}: permissions must equal ${JSON.stringify(REQUIRED_PERMISSIONS)}`);
  }
  if (JSON.stringify(manifest.optional_host_permissions) !== JSON.stringify(REQUIRED_OPTIONAL_HOSTS)) {
    failures.push(`${label}: optional_host_permissions must equal ${JSON.stringify(REQUIRED_OPTIONAL_HOSTS)}`);
  }
  for (const key of FORBIDDEN_IN_MANIFEST) {
    if (key in manifest) {
      failures.push(`${label}: key "${key}" is not allowed`);
    }
  }
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (line.includes(ALL_URLS)) {
      failures.push(`${label}:${index + 1} forbidden all-sites host token`);
    }
  });
}

function auditSources() {
  const files = [join(root, 'manifest.json')];
  for (const dir of SOURCE_DIRS) {
    files.push(...walk(join(root, dir), SOURCE_EXTENSIONS));
  }
  for (const file of files) {
    scanTokens(file, readFileSync(file, 'utf8'));
  }
  validateManifest(join(root, 'manifest.json'));
  passes.push(`source scan (${files.length} files): forbidden tokens and manifest rules checked`);
}

function auditDist(donationUrl) {
  const distDir = join(root, 'dist');
  if (!existsSync(distDir)) {
    failures.push('dist/ is missing: run npm run build before npm run audit:network');
    return;
  }
  const files = walk(distDir, DIST_EXTENSIONS);
  const allowedUrls = new Set([donationUrl, ...REQUIRED_OPTIONAL_HOSTS].filter(Boolean));
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    scanTokens(file, text);
    if (file.endsWith('manifest.json')) {
      continue;
    }
    for (const match of text.matchAll(URL_PATTERN)) {
      if (!allowedUrls.has(match[0])) {
        failures.push(`${rel(file)}:${lineOf(text, match.index ?? 0)} remote URL in shipped code: ${match[0]}`);
      }
    }
  }
  validateManifest(join(distDir, 'manifest.json'));
  passes.push(`dist scan (${files.length} files): forbidden tokens and remote URLs checked`);
}

const donationUrl = readDonationUrl();
auditSources();
auditDist(donationUrl);

if (failures.length === 0) {
  for (const line of passes) {
    console.log(`PASS ${line}`);
  }
  console.log('PASS network audit');
  process.exit(0);
}

for (const line of failures) {
  console.log(`FAIL ${line}`);
}
console.log('FAIL network audit');
process.exit(1);
