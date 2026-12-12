// SPDX-License-Identifier: AGPL-3.0-or-later
import { BUMP_RANK, parseStable, compareStable } from './version.mjs';

export const SECTION_ORDER = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];

const LEVEL_BY_SECTION = {
  Added: 'minor',
  Changed: 'minor',
  Deprecated: 'minor',
  Removed: 'major',
  Fixed: 'patch',
  Security: 'patch',
};

const UNRELEASED_HEADING = /^## \[Unreleased\]\s*$/;
const RELEASE_HEADING = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2})\s*$/;
const SECTION_HEADING = /^### (\S+)\s*$/;
const BULLET = /^- (.+)$/;
const CONTINUATION = /^\s{2,}\S/;
const BREAKING_MARK = /^(\*\*BREAKING:\*\*|BREAKING:)\s/;
const LINK_DEFINITION = /^\[[^\]]+\]:\s+\S+\s*$/;
const UNRELEASED_LINK = /^\[Unreleased\]:\s+(\S+?)\/compare\/(\S+)\.\.\.HEAD\s*$/;

function isCalendarDate(text) {
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

export function parseChangelog(text) {
  const errors = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let block = null;
  let section = null;
  let lastBullet = null;

  lines.forEach((line, index) => {
    const where = `line ${index + 1}`;
    if (line.startsWith('## ')) {
      block = null;
      section = null;
      lastBullet = null;
      if (UNRELEASED_HEADING.test(line)) {
        if (blocks.length > 0) {
          errors.push(`${where}: [Unreleased] must be the first version heading`);
        }
        if (blocks.some((item) => item.kind === 'unreleased')) {
          errors.push(`${where}: duplicate [Unreleased] heading`);
        }
        block = { kind: 'unreleased', line: index + 1, groups: [] };
      } else {
        const match = RELEASE_HEADING.exec(line);
        if (!match) {
          errors.push(`${where}: version heading must look like "## [1.2.3] - YYYY-MM-DD" or "## [Unreleased]"`);
          block = { kind: 'invalid', line: index + 1, groups: [] };
        } else {
          const [, version, date] = match;
          if (!parseStable(version)) {
            errors.push(`${where}: version "${version}" is not MAJOR.MINOR.PATCH`);
          }
          if (!isCalendarDate(date)) {
            errors.push(`${where}: release date "${date}" is not a real calendar date`);
          }
          block = { kind: 'release', version, date, line: index + 1, groups: [] };
        }
      }
      blocks.push(block);
      return;
    }
    if (line.startsWith('### ')) {
      if (block === null) {
        errors.push(`${where}: section heading is outside a version`);
        section = null;
        return;
      }
      const match = SECTION_HEADING.exec(line);
      const name = match ? match[1] : '';
      if (!SECTION_ORDER.includes(name)) {
        errors.push(`${where}: section "${name}" must be one of ${SECTION_ORDER.join(', ')}`);
        section = null;
        return;
      }
      if (block.groups.some((group) => group.name === name)) {
        errors.push(`${where}: section "${name}" appears twice in one version`);
      }
      const previous = block.groups.at(-1);
      if (previous && SECTION_ORDER.indexOf(previous.name) > SECTION_ORDER.indexOf(name)) {
        errors.push(`${where}: section "${name}" is out of order; use ${SECTION_ORDER.join(', ')}`);
      }
      section = { name, bullets: [], line: index + 1 };
      block.groups.push(section);
      lastBullet = null;
      return;
    }
    if (line.trim() === '' || line.startsWith('# ')) {
      return;
    }
    if (LINK_DEFINITION.test(line)) {
      return;
    }
    if (block === null) {
      return;
    }
    const bulletMatch = BULLET.exec(line);
    if (bulletMatch) {
      if (section === null) {
        errors.push(`${where}: entry must sit under a section heading such as ### Added`);
        return;
      }
      const body = bulletMatch[1].trim();
      if (body.length === 0) {
        errors.push(`${where}: entry text is empty`);
        return;
      }
      lastBullet = { text: body, breaking: BREAKING_MARK.test(body), line: index + 1 };
      section.bullets.push(lastBullet);
      return;
    }
    if (CONTINUATION.test(line) && lastBullet !== null) {
      lastBullet.text = `${lastBullet.text} ${line.trim()}`;
      return;
    }
    errors.push(`${where}: unexpected text "${line.slice(0, 60)}"`);
  });

  const unreleased = blocks.find((item) => item.kind === 'unreleased') ?? null;
  const releases = blocks.filter((item) => item.kind === 'release');

  if (unreleased === null) {
    errors.push('missing "## [Unreleased]" heading at the top of the version list');
  }

  for (const item of blocks) {
    if (item.kind === 'invalid') {
      continue;
    }
    if (item.kind === 'release' && item.groups.length === 0) {
      errors.push(`line ${item.line}: release ${item.version} has no entries`);
    }
    for (const group of item.groups) {
      if (group.bullets.length === 0) {
        errors.push(`line ${group.line}: section "${group.name}" has no entries`);
      }
    }
  }

  for (let index = 1; index < releases.length; index += 1) {
    const newer = parseStable(releases[index - 1].version);
    const older = parseStable(releases[index].version);
    if (newer && older && compareStable(newer, older) <= 0) {
      errors.push(`line ${releases[index].line}: release ${releases[index].version} must be older than ${releases[index - 1].version}`);
    }
  }

  const seen = new Set();
  for (const item of releases) {
    if (seen.has(item.version)) {
      errors.push(`line ${item.line}: release ${item.version} appears twice`);
    }
    seen.add(item.version);
  }

  return { errors, unreleased, releases };
}

export function requiredBump(unreleasedBlock, currentVersion) {
  let level = null;
  for (const group of unreleasedBlock.groups) {
    for (const bullet of group.bullets) {
      const needed = bullet.breaking ? 'major' : LEVEL_BY_SECTION[group.name];
      if (level === null || BUMP_RANK[needed] > BUMP_RANK[level]) {
        level = needed;
      }
    }
  }
  if (level === null) {
    return null;
  }
  const current = parseStable(currentVersion);
  if (level === 'major' && current !== null && current.major === 0) {
    return 'minor';
  }
  return level;
}

export function extractReleaseNotes(text, version) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const parsed = parseChangelog(text);
  const release = parsed.releases.find((item) => item.version === version);
  if (!release) {
    throw new Error(`CHANGELOG.md has no release section for ${version}.`);
  }
  const start = release.line - 1;
  let end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  if (end === -1) end = lines.length;
  const body = lines.slice(start + 1, end);
  while (body.length > 0 && body[0].trim() === '') body.shift();
  while (body.length > 0 && body.at(-1).trim() === '') body.pop();
  return body.length > 0 ? `${body.join('\n')}\n` : '';
}

export function renderRelease(text, version, date) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => /^## \[Unreleased\]\s*$/.test(line));
  if (start === -1) {
    throw new Error('CHANGELOG.md has no "## [Unreleased]" heading.');
  }
  let end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  if (end === -1) {
    end = lines.length;
  }
  const body = lines.slice(start + 1, end);
  while (body.length > 0 && body[0].trim() === '') {
    body.shift();
  }
  while (body.length > 0 && body.at(-1).trim() === '') {
    body.pop();
  }
  if (body.length === 0) {
    throw new Error('[Unreleased] has no entries, so there is nothing to release.');
  }
  const rest = lines.slice(end);
  while (rest.length > 0 && rest[0].trim() === '') {
    rest.shift();
  }
  const linkIndex = rest.findIndex((line) => UNRELEASED_LINK.test(line));
  if (linkIndex !== -1) {
    const [, base, previousTag] = UNRELEASED_LINK.exec(rest[linkIndex]);
    const tag = `v${version}`;
    rest[linkIndex] = `[Unreleased]: ${base}/compare/${tag}...HEAD`;
    rest.splice(linkIndex + 1, 0, `[${version}]: ${base}/compare/${previousTag}...${tag}`);
  }
  const out = [
    ...lines.slice(0, start),
    '## [Unreleased]',
    '',
    `## [${version}] - ${date}`,
    '',
    ...body,
    '',
    ...rest,
  ];
  return `${out.join('\n').replace(/\n*$/, '')}\n`;
}
