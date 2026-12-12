// SPDX-License-Identifier: AGPL-3.0-or-later
const STABLE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const CHROME_PART_MAX = 65535;
const MANIFEST_VERSION_LINE = /^(\s*)"version"(\s*:\s*)"[^"]*"/m;

export const BUMP_RANK = { patch: 1, minor: 2, major: 3 };

export function parseStable(text) {
  if (typeof text !== 'string') {
    return null;
  }
  const match = STABLE.exec(text);
  if (!match) {
    return null;
  }
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function formatStable({ major, minor, patch }) {
  return `${major}.${minor}.${patch}`;
}

export function compareStable(left, right) {
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) {
      return left[key] < right[key] ? -1 : 1;
    }
  }
  return 0;
}

export function bump(version, level) {
  const parsed = parseStable(version);
  if (!parsed) {
    throw new Error(`Cannot bump "${version}": use MAJOR.MINOR.PATCH with no pre-release or build tags.`);
  }
  if (level === 'major') {
    return formatStable({ major: parsed.major + 1, minor: 0, patch: 0 });
  }
  if (level === 'minor') {
    return formatStable({ major: parsed.major, minor: parsed.minor + 1, patch: 0 });
  }
  if (level === 'patch') {
    return formatStable({ major: parsed.major, minor: parsed.minor, patch: parsed.patch + 1 });
  }
  throw new Error(`Unknown bump level "${level}". Use major, minor, or patch.`);
}

export function inferBump(from, to) {
  const before = parseStable(from);
  const after = parseStable(to);
  if (!before || !after || compareStable(after, before) <= 0) {
    return null;
  }
  if (after.major !== before.major) {
    return 'major';
  }
  if (after.minor !== before.minor) {
    return 'minor';
  }
  return 'patch';
}

export function chromeVersionProblem(text) {
  const parsed = parseStable(text);
  if (!parsed) {
    return 'must look like MAJOR.MINOR.PATCH with no pre-release or build tags (for example 1.2.3). Chrome rejects other forms.';
  }
  const parts = [parsed.major, parsed.minor, parsed.patch];
  if (parts.some((part) => part > CHROME_PART_MAX)) {
    return `each number must be ${CHROME_PART_MAX} or less for Chrome.`;
  }
  if (parts.every((part) => part === 0)) {
    return '0.0.0 is not a valid version for Chrome.';
  }
  return null;
}

export function syncManifestVersion(manifestText, version) {
  const manifest = JSON.parse(manifestText);
  if (typeof manifest !== 'object' || manifest === null || !('version' in manifest)) {
    throw new Error('manifest.json has no top-level "version" field to sync.');
  }
  if (!MANIFEST_VERSION_LINE.test(manifestText)) {
    throw new Error('manifest.json "version" field is not on its own line. Keep the standard layout so it can be synced.');
  }
  return manifestText.replace(MANIFEST_VERSION_LINE, (_match, indent, separator) => `${indent}"version"${separator}"${version}"`);
}
