import type { BumpLevel } from './version.mjs';

export interface ChangelogBullet {
  text: string;
  breaking: boolean;
  line: number;
}

export interface ChangelogSection {
  name: string;
  bullets: ChangelogBullet[];
  line: number;
}

export interface ChangelogBlock {
  kind: 'unreleased' | 'release' | 'invalid';
  version?: string;
  date?: string;
  line: number;
  groups: ChangelogSection[];
}

export interface ParsedChangelog {
  errors: string[];
  unreleased: ChangelogBlock | null;
  releases: ChangelogBlock[];
}

export declare const SECTION_ORDER: readonly string[];
export declare function parseChangelog(text: string): ParsedChangelog;
export declare function extractReleaseNotes(text: string, version: string): string;
export declare function requiredBump(unreleasedBlock: ChangelogBlock, currentVersion: string): BumpLevel | null;
export declare function renderRelease(text: string, version: string, date: string): string;
