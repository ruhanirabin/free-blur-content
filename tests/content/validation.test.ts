// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { resetStorage, storageState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import type { BlurRecord, Match } from '../../src/shared/types';

const ORIGIN = window.location.origin;
const BASE = new Date().toISOString();

function record(overrides: Partial<BlurRecord>): BlurRecord {
  return {
    id: 'base',
    kind: 'text',
    style: 'blur',
    strength: 5,
    fingerprint: 'secret',
    createdAt: BASE,
    ...overrides,
  };
}

beforeEach(resetStorage);

describe('site state validation', () => {
  it('drops invalid records and clamps valid strengths', async () => {
    document.body.innerHTML = '<p>secret</p>';
    const raw = [
      record({ id: 'good' }),
      record({ id: 'weak', strength: 0.2 }),
      record({ id: 'strong', strength: 99 }),
      record({ id: 'bad-kind', kind: 'sticker' as BlurRecord['kind'] }),
      record({ id: 'bad-style', style: 'sparkle' as BlurRecord['style'] }),
      record({ id: 'nan-strength', strength: Number.NaN }),
      record({ id: 'inf-strength', strength: Number.POSITIVE_INFINITY }),
      record({
        id: 'negative-rect',
        kind: 'region',
        rect: { x: -1, y: 0, width: 10, height: 10 },
      }),
      record({
        id: 'infinite-rect',
        kind: 'region',
        rect: { x: 0, y: Number.POSITIVE_INFINITY, width: 10, height: 10 },
      }),
      record({ id: 'bad-selector', kind: 'element', selector: 42 as unknown as string }),
      record({ id: 'bad-fingerprint', fingerprint: null as unknown as string }),
    ];
    storageState.site.set(ORIGIN, { schemaVersion: 1, blurs: raw });

    const engine = createBlurEngine({ detect: () => [] });
    await engine.start();

    const ids = engine.list().map((entry) => entry.id);
    expect(ids).toEqual(['good', 'weak', 'strong']);
    expect(engine.list().map((entry) => entry.strength)).toEqual([5, 1, 10]);
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);
  });

  it('treats non-boolean autoDetect as undefined and falls back to settings', async () => {
    document.body.innerHTML = '<p>contact someone@example.com now</p>';
    const detect = vi.fn((input: string): Match[] => {
      const needle = 'someone@example.com';
      const start = input.indexOf(needle);
      return start === -1
        ? []
        : [{ category: 'email', start, end: start + needle.length, text: needle }];
    });
    storageState.site.set(ORIGIN, {
      schemaVersion: 1,
      blurs: [],
      autoDetect: 'yes' as unknown as boolean,
    });

    const engine = createBlurEngine({ detect });
    await engine.start();

    expect(detect).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-fbc="auto"]').length).toBe(0);
    expect(engine.list()).toEqual([]);
  });

  it('accepts boolean autoDetect overrides', async () => {
    document.body.innerHTML = '<p>contact someone@example.com now</p>';
    storageState.site.set(ORIGIN, { schemaVersion: 1, blurs: [], autoDetect: true });
    const detect = (input: string): Match[] => {
      const needle = 'someone@example.com';
      const start = input.indexOf(needle);
      return start === -1
        ? []
        : [{ category: 'email', start, end: start + needle.length, text: needle }];
    };

    const engine = createBlurEngine({ detect });
    await engine.start();

    expect(document.querySelectorAll('[data-fbc="auto"]').length).toBe(1);
  });
});
