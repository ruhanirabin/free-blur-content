// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage, siteWrites, storedSite } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';

const ORIGIN = window.location.origin;

beforeEach(resetStorage);

describe('clear frame scope', () => {
  it('does not persist or write storage from non-top frames', async () => {
    document.body.innerHTML = '<p>secret once</p>';
    const engine = createBlurEngine({ detect: () => [], isTopFrame: () => false });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);
    expect(storedSite(ORIGIN).blurs.length).toBe(1);
    const writesBeforeClear = siteWrites.length;

    await engine.clear();

    expect(document.querySelectorAll('[data-fbc]').length).toBe(0);
    expect(engine.list()).toEqual([]);
    expect(siteWrites.length).toBe(writesBeforeClear);
    expect(storedSite(ORIGIN).blurs.length).toBe(1);
  });

  it('persists the empty state from the top frame', async () => {
    document.body.innerHTML = '<p>secret once</p>';
    const engine = createBlurEngine({ detect: () => [], isTopFrame: () => true });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });

    await engine.clear();

    expect(storedSite(ORIGIN).blurs).toEqual([]);
    expect(siteWrites[siteWrites.length - 1]?.origin).toBe(ORIGIN);
  });
});
