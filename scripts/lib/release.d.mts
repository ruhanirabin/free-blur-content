import type { BumpLevel } from './version.mjs';

export interface VersionStateInput {
  packageJson: { version: string };
  packageLock?: { version?: string; packages?: Record<string, { version?: string }> } | null;
  manifestText: string;
  distManifestText?: string | null;
  changelogText: string;
}

export interface ReleasePlan {
  ok: boolean;
  errors: string[];
  nextVersion: string | null;
  required: BumpLevel | null;
  changelogText: string | null;
}

export declare function checkVersionState(input: VersionStateInput): string[];
export declare function planRelease(input: {
  currentVersion: string;
  changelogText: string;
  request: string;
  date: string;
}): ReleasePlan;
