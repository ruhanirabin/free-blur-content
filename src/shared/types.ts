// SPDX-License-Identifier: AGPL-3.0-or-later
export const CATEGORIES = ['email','card','iban','ssn','license','phone','apikey','jwt','privatekey','dbconn','crypto','password','money','dob','address','domain','keyword','ip'] as const;
export type Category = (typeof CATEGORIES)[number];
export interface Match { category: Category; start: number; end: number; text: string; }
export interface Detector { id: string; categories: readonly Category[]; detect(input: string): Match[]; }
export type BlurKind = 'text' | 'element' | 'region' | 'auto';
export type BlurStyle = 'blur' | 'redact' | 'transparent';
export interface Rect { x: number; y: number; width: number; height: number; }
export interface BlurRecord {
  id: string;
  kind: BlurKind;
  category?: Category;
  style: BlurStyle;
  strength: number;
  /** Element selector path: segments of `tag:nth-of-type(n)` joined by `>` from the document root. */
  selector?: string;
  fingerprint?: string;
  rect?: Rect;
  createdAt: string;
}
export type NewBlur = Omit<BlurRecord, 'id' | 'createdAt'>;
export type CategoryToggles = Record<Category, boolean>;
export interface Settings {
  schemaVersion: 1;
  autoDetect: boolean;
  style: BlurStyle;
  strength: number;
  categories: CategoryToggles;
  holdOnShare: boolean;
  shareDetection: boolean;
  showToolbar: boolean;
  excludedHosts: string[];
  keywords: string[];
}
export interface SiteState {
  schemaVersion: 1;
  autoDetect?: boolean;
  shareDetection?: boolean;
  blurs: BlurRecord[];
}
export interface ProfileEntry { kind: 'element' | 'region' | 'text' | 'auto'; category?: Category; style: BlurStyle; strength: number; selector?: string; fingerprint?: string; rect?: Rect; }
export interface Profile {
  schemaVersion: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  origin?: string;
  entries: ProfileEntry[];
}
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };
export interface ScanResult { applied: number; skipped: number; }
export interface ProfileSummary { id: string; name: string; origin?: string; entryCount: number; updatedAt: string; }
export interface ProfileStore { schemaVersion: 1; profiles: Profile[]; lastAppliedId?: string; }
