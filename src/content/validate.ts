// SPDX-License-Identifier: AGPL-3.0-or-later
import { CATEGORIES } from '../shared/types';
import type { BlurKind, BlurRecord, BlurStyle, Category, Rect, SiteState } from '../shared/types';
import { clampStrength } from './dom';

const KINDS: readonly BlurKind[] = ['text', 'element', 'region', 'auto'];
const STYLES: readonly BlurStyle[] = ['blur', 'redact', 'transparent'];

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeRect(value: unknown): Rect | null {
  if (!isRecordObject(value)) return null;
  const { x, y, width, height } = value;
  for (const number of [x, y, width, height]) {
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) return null;
  }
  return { x: x as number, y: y as number, width: width as number, height: height as number };
}

export function sanitizeBlurRecord(value: unknown): BlurRecord | null {
  if (!isRecordObject(value)) return null;
  const { id, kind, style, strength, selector, fingerprint, rect, category, createdAt } = value;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) return null;
  if (typeof style !== 'string' || !(STYLES as readonly string[]).includes(style)) return null;
  if (typeof strength !== 'number' || !Number.isFinite(strength)) return null;
  if (selector !== undefined && typeof selector !== 'string') return null;
  if (fingerprint !== undefined && typeof fingerprint !== 'string') return null;
  let cleanCategory: Category | undefined;
  if (category !== undefined) {
    if (typeof category !== 'string' || !(CATEGORIES as readonly string[]).includes(category)) return null;
    cleanCategory = category as Category;
  }
  let cleanRect: Rect | undefined;
  if (rect !== undefined) {
    const parsed = sanitizeRect(rect);
    if (!parsed) return null;
    cleanRect = parsed;
  }
  const record: BlurRecord = {
    id,
    kind: kind as BlurKind,
    style: style as BlurStyle,
    strength: clampStrength(strength),
    createdAt: typeof createdAt === 'string' ? createdAt : '',
  };
  if (cleanCategory !== undefined) record.category = cleanCategory;
  if (selector !== undefined) record.selector = selector as string;
  if (fingerprint !== undefined) record.fingerprint = fingerprint as string;
  if (cleanRect !== undefined) record.rect = cleanRect;
  return record;
}

export function sanitizeSiteState(value: unknown): SiteState {
  const raw = isRecordObject(value) ? value : {};
  const blurs = Array.isArray(raw.blurs)
    ? raw.blurs.map((entry) => sanitizeBlurRecord(entry)).filter((entry): entry is BlurRecord => entry !== null)
    : [];
  const state: SiteState = { schemaVersion: 1, blurs };
  if (typeof raw.autoDetect === 'boolean') state.autoDetect = raw.autoDetect;
  if (typeof raw.shareDetection === 'boolean') state.shareDetection = raw.shareDetection;
  return state;
}
