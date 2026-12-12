// SPDX-License-Identifier: AGPL-3.0-or-later
import { BUMP_RANK, bump, chromeVersionProblem, inferBump, parseStable } from './version.mjs';
import { parseChangelog, renderRelease, requiredBump } from './changelog.mjs';

export function checkVersionState({ packageJson, packageLock, manifestText, distManifestText, changelogText }) {
  const problems = [];
  const version = packageJson.version;
  const chromeProblem = chromeVersionProblem(version);
  if (chromeProblem) {
    problems.push(`package.json version "${version}" ${chromeProblem}`);
  }
  if (packageLock) {
    if (packageLock.version !== version) {
      problems.push(`package-lock.json root version is "${packageLock.version}", expected "${version}". Run npm install --package-lock-only.`);
    }
    const rootEntry = packageLock.packages?.[''];
    if (rootEntry && rootEntry.version !== version) {
      problems.push(`package-lock.json packages[""].version is "${rootEntry.version}", expected "${version}".`);
    }
  }
  const sources = [['manifest.json', manifestText]];
  if (distManifestText !== undefined && distManifestText !== null) {
    sources.push(['dist/manifest.json', distManifestText]);
  }
  for (const [label, text] of sources) {
    let manifestVersion;
    try {
      manifestVersion = JSON.parse(text).version;
    } catch {
      problems.push(`${label} is not valid JSON.`);
      continue;
    }
    if (manifestVersion !== version) {
      problems.push(`${label} version is "${manifestVersion}", expected "${version}". Run npm run version or npm run build.`);
    }
  }
  const parsed = parseChangelog(changelogText);
  for (const error of parsed.errors) {
    problems.push(`CHANGELOG.md ${error}`);
  }
  const latest = parsed.releases[0];
  if (!latest) {
    problems.push('CHANGELOG.md has no released version.');
  } else if (latest.version !== version) {
    problems.push(`CHANGELOG.md latest release is "${latest.version}", but package.json is "${version}". Use npm run release to publish a version.`);
  }
  return problems;
}

export function planRelease({ currentVersion, changelogText, request, date }) {
  const errors = [];
  const parsed = parseChangelog(changelogText);
  for (const error of parsed.errors) {
    errors.push(`CHANGELOG.md ${error}`);
  }
  if (!parseStable(currentVersion)) {
    errors.push(`package.json version "${currentVersion}" is not MAJOR.MINOR.PATCH.`);
  }
  const latest = parsed.releases[0];
  if (latest && latest.version !== currentVersion) {
    errors.push(`latest CHANGELOG release "${latest.version}" does not match package.json "${currentVersion}".`);
  }
  if (!parsed.unreleased) {
    return { ok: false, errors, nextVersion: null, required: null, changelogText: null };
  }
  const required = requiredBump(parsed.unreleased, currentVersion);
  if (required === null) {
    errors.push('[Unreleased] has no entries, so there is nothing to release.');
  }
  let nextVersion = null;
  let level = null;
  if (['major', 'minor', 'patch'].includes(request)) {
    nextVersion = bump(currentVersion, request);
    level = request;
  } else if (parseStable(request)) {
    nextVersion = request;
    level = inferBump(currentVersion, request);
    if (level === null) {
      errors.push(`${request} is not newer than ${currentVersion}.`);
    }
  } else {
    errors.push(`"${request}" is not major, minor, patch, or a MAJOR.MINOR.PATCH version.`);
  }
  if (level !== null && required !== null && BUMP_RANK[level] < BUMP_RANK[required]) {
    errors.push(`[Unreleased] contains ${required} changes, so the release needs a ${required} bump or larger. Requested: ${level}.`);
  }
  if (nextVersion !== null && parsed.releases.some((item) => item.version === nextVersion)) {
    errors.push(`release ${nextVersion} already exists in CHANGELOG.md.`);
  }
  if (errors.length > 0) {
    return { ok: false, errors, nextVersion, required, changelogText: null };
  }
  const rendered = renderRelease(changelogText, nextVersion, date);
  const reparsed = parseChangelog(rendered);
  if (reparsed.errors.length > 0) {
    return { ok: false, errors: reparsed.errors, nextVersion, required, changelogText: null };
  }
  return { ok: true, errors: [], nextVersion, required, changelogText: rendered };
}
