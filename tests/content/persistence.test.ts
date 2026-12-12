// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage, siteWrites, storageFlags, storedSite } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';

const ORIGIN = window.location.origin;

beforeEach(resetStorage);

describe('persist before mutate', () => {
  it('leaves memory and DOM untouched when add cannot persist', async () => {
    document.body.innerHTML = '<p>secret once</p>';
    const engine = createBlurEngine({ detect: () => [] });
    storageFlags.failSiteWrites = true;

    await expect(
      engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 }),
    ).rejects.toThrow('Could not save blurs');

    expect(engine.list()).toEqual([]);
    expect(document.querySelectorAll('[data-fbc]').length).toBe(0);
    expect(storedSite(ORIGIN).blurs).toEqual([]);
  });

  it('keeps records and DOM when clear cannot persist', async () => {
    document.body.innerHTML = '<p>secret once</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    storageFlags.failSiteWrites = true;

    await expect(engine.clear()).rejects.toThrow('Could not save blurs');

    expect(engine.list().length).toBe(1);
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);
    expect(storedSite(ORIGIN).blurs.length).toBe(1);
  });

  it('keeps records and DOM when remove cannot persist', async () => {
    document.body.innerHTML = '<p>secret once</p>';
    const engine = createBlurEngine({ detect: () => [] });
    const record = await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    storageFlags.failSiteWrites = true;

    await expect(engine.remove(record.id)).rejects.toThrow('Could not save blurs');

    expect(engine.list().length).toBe(1);
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);
  });
});

describe('opaque origins', () => {
  it('applies session-only records without writing storage', async () => {
    document.body.innerHTML = '<p>secret once</p>';
    const engine = createBlurEngine({ detect: () => [], origin: () => 'null' });

    const record = await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    expect(record.id.length).toBeGreaterThan(0);
    expect(siteWrites.length).toBe(0);
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);

    const result = await engine.scan();
    expect(result).toEqual({ applied: 1, skipped: 0 });
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);
    expect(engine.list().length).toBe(1);

    await engine.clear();
    expect(engine.list()).toEqual([]);
    expect(document.querySelectorAll('[data-fbc]').length).toBe(0);
    expect(siteWrites.length).toBe(0);
  });
});
