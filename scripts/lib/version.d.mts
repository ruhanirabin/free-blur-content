export interface StableVersion {
  major: number;
  minor: number;
  patch: number;
}

export type BumpLevel = 'major' | 'minor' | 'patch';

export declare const BUMP_RANK: Record<BumpLevel, number>;
export declare function parseStable(text: unknown): StableVersion | null;
export declare function formatStable(version: StableVersion): string;
export declare function compareStable(left: StableVersion, right: StableVersion): number;
export declare function bump(version: string, level: BumpLevel): string;
export declare function inferBump(from: string, to: string): BumpLevel | null;
export declare function chromeVersionProblem(text: unknown): string | null;
export declare function syncManifestVersion(manifestText: string, version: string): string;
