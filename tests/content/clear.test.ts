// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage, siteWrites, storageState, storedSite } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';

const ORIGIN = window.location.origin;

beforeEach(resetStorage);

describe('clear()', () => {
  it('removes DOM effects and persisted records without writing an auto-detect override', async () => {
    document.body.innerHTML = '<p>secret secret secret</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    expect(document.body.querySelectorAll('[data-fbc]').length).toBeGreaterThan(0);
    expect(storedSite(ORIGIN).blurs.length).toBe(1);

    await engine.clear();

    expect(document.body.querySelectorAll('[data-fbc]').length).toBe(0);
    const state = storedSite(ORIGIN);
    expect(state.blurs).toEqual([]);
    expect('autoDetect' in state).toBe(false);
    expect(engine.list()).toEqual([]);

    const lastWrite = siteWrites[siteWrites.length - 1];
    expect(lastWrite?.origin).toBe(ORIGIN);
    expect(lastWrite?.state).toEqual({ schemaVersion: 1, blurs: [] });
    expect(lastWrite && 'autoDetect' in lastWrite.state).toBe(false);
  });

  it('pauses auto-detect for this page only until the next load', async () => {
    storageState.site.set(ORIGIN, { schemaVersion: 1, autoDetect: true, blurs: [] });
    document.body.innerHTML = '<p>contact someone@example.com now</p>';
    const detect = (input: string) => {
      const start = input.indexOf('someone@example.com');
      return start === -1
        ? []
        : [{ category: 'email' as const, start, end: start + 'someone@example.com'.length, text: 'someone@example.com' }];
    };
    const engine = createBlurEngine({ detect });
    await engine.clear();
    const result = await engine.scan();
    expect(result).toEqual({ applied: 0, skipped: 0 });
    expect(document.body.querySelectorAll('[data-fbc="auto"]').length).toBe(0);
    expect(storedSite(ORIGIN).autoDetect).toBe(true);
  });

  it('keeps other SiteState fields when clearing', async () => {
    storageState.site.set(ORIGIN, { schemaVersion: 1, autoDetect: true, shareDetection: false, blurs: [] });
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    await engine.clear();
    const state = storedSite(ORIGIN);
    expect(state.schemaVersion).toBe(1);
    expect(state.autoDetect).toBe(true);
    expect(state.shareDetection).toBe(false);
  });
});
