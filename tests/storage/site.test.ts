// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getSiteState, setSiteState } from '../../src/storage/site';
import type { SiteState } from '../../src/shared/types';
import { createChromeMock } from '../helpers/mockChrome';

let mock: ReturnType<typeof createChromeMock>;

beforeEach(() => {
  mock = createChromeMock();
  vi.stubGlobal('chrome', mock.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('site storage', () => {
  it('returns a default SiteState when missing', async () => {
    const state = await getSiteState('https://a.example');
    expect(state).toEqual({ schemaVersion: 1, blurs: [] });
  });

  it('round-trips a SiteState under the site:<origin> key', async () => {
    const state: SiteState = {
      schemaVersion: 1,
      blurs: [{ id: 'b1', kind: 'element', style: 'blur', strength: 5, createdAt: new Date().toISOString() }],
    };
    await setSiteState('https://a.example', state);
    expect(mock.store.has('site:https://a.example')).toBe(true);
    const loaded = await getSiteState('https://a.example');
    expect(loaded.blurs).toHaveLength(1);
    expect(loaded.blurs[0]?.id).toBe('b1');
  });

  it('normalizes a corrupt stored value', async () => {
    mock.store.set('site:https://a.example', 'garbage');
    expect(await getSiteState('https://a.example')).toEqual({ schemaVersion: 1, blurs: [] });
  });

  it('drops malformed blur records and non-boolean overrides', async () => {
    mock.store.set('site:https://a.example', {
      schemaVersion: 1,
      autoDetect: 'yes',
      shareDetection: 1,
      blurs: [
        { id: 'ok', kind: 'text', style: 'blur', strength: 5, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'bad-kind', kind: 'neon', style: 'blur', strength: 5, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'bad-style', kind: 'text', style: 'neon', strength: 5, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'bad-strength', kind: 'text', style: 'blur', strength: '5', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'infinite-strength', kind: 'text', style: 'blur', strength: Number.POSITIVE_INFINITY, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'bad-rect', kind: 'region', style: 'blur', strength: 5, rect: { x: 0, y: 0, width: '1', height: 1 }, createdAt: '2026-01-01T00:00:00.000Z' },
        'garbage',
      ],
    });
    const state = await getSiteState('https://a.example');
    expect(state.blurs.map((blur) => blur.id)).toEqual(['ok']);
    expect(state).not.toHaveProperty('autoDetect');
    expect(state).not.toHaveProperty('shareDetection');
  });

  it('keeps boolean overrides and valid rects', async () => {
    mock.store.set('site:https://a.example', {
      schemaVersion: 1,
      autoDetect: false,
      shareDetection: true,
      blurs: [
        { id: 'r1', kind: 'region', style: 'redact', strength: 7, rect: { x: 1, y: 2, width: 3, height: 4 }, createdAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const state = await getSiteState('https://a.example');
    expect(state.autoDetect).toBe(false);
    expect(state.shareDetection).toBe(true);
    expect(state.blurs[0]?.rect).toEqual({ x: 1, y: 2, width: 3, height: 4 });
  });
});

describe('newer schema versions', () => {
  it('refuses to read or overwrite site data saved by a newer version', async () => {
    const newer = { schemaVersion: 2, blurs: [] };
    mock.store.set('site:https://a.example', newer);
    await expect(getSiteState('https://a.example')).rejects.toThrow(/newer version/);
    await expect(setSiteState('https://a.example', { schemaVersion: 1, blurs: [] })).rejects.toThrow(/newer version/);
    expect(mock.store.get('site:https://a.example')).toEqual(newer);
  });
});
