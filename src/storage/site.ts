// SPDX-License-Identifier: AGPL-3.0-or-later
import { CATEGORIES } from '../shared/types';
import type { BlurKind, BlurRecord, BlurStyle, Category, Rect, SiteState } from '../shared/types';
import { siteKey } from '../shared/constants';
import { get, set } from './chromeStorage';
import { withLock } from './lock';
import { assertWritableSchema } from './schema';

const KINDS: readonly string[] = ['element', 'region', 'text', 'auto'];
const STYLES: readonly string[] = ['blur', 'redact', 'transparent'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRect(value: unknown): Rect | null {
  if (!isRecord(value)) return null;
  const { x, y, width, height } = value;
  for (const num of [x, y, width, height]) {
    if (typeof num !== 'number' || !Number.isFinite(num)) return null;
  }
  return { x: x as number, y: y as number, width: width as number, height: height as number };
}

function normalizeBlur(value: unknown): BlurRecord | null {
  if (!isRecord(value)) return null;
  const { kind, style, strength } = value;
  if (typeof kind !== 'string' || !KINDS.includes(kind)) return null;
  if (typeof style !== 'string' || !STYLES.includes(style)) return null;
  if (typeof strength !== 'number' || !Number.isFinite(strength)) return null;
  let rect: Rect | undefined;
  if (value.rect !== undefined) {
    const parsed = parseRect(value.rect);
    if (!parsed) return null;
    rect = parsed;
  }
  const record: BlurRecord = {
    id: typeof value.id === 'string' && value.id.length > 0 ? value.id : crypto.randomUUID(),
    kind: kind as BlurKind,
    style: style as BlurStyle,
    strength,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
  };
  if (typeof value.category === 'string' && (CATEGORIES as readonly string[]).includes(value.category)) {
    record.category = value.category as Category;
  }
  if (typeof value.selector === 'string') record.selector = value.selector;
  if (typeof value.fingerprint === 'string') record.fingerprint = value.fingerprint;
  if (rect) record.rect = rect;
  return record;
}

export async function getSiteState(origin: string): Promise<SiteState> {
  const stored = await get<unknown>(siteKey(origin));
  if (!isRecord(stored)) {
    return { schemaVersion: 1, blurs: [] };
  }
  assertWritableSchema(stored);
  const state: SiteState = {
    schemaVersion: 1,
    blurs: Array.isArray(stored.blurs)
      ? stored.blurs.map(normalizeBlur).filter((blur): blur is BlurRecord => blur !== null)
      : [],
  };
  if (typeof stored.autoDetect === 'boolean') state.autoDetect = stored.autoDetect;
  if (typeof stored.shareDetection === 'boolean') state.shareDetection = stored.shareDetection;
  return state;
}

export async function setSiteState(origin: string, state: SiteState): Promise<void> {
  const key = siteKey(origin);
  await withLock(key, async () => {
    const stored = await get<unknown>(key);
    if (isRecord(stored)) assertWritableSchema(stored);
    await set({ [key]: { ...state, schemaVersion: 1 } });
  });
}
