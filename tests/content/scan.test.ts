// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';

beforeEach(resetStorage);

describe('scan serialization', () => {
  it('returns identical counts for overlapping scans without duplicate wrapping', async () => {
    document.body.innerHTML = '<p>token one</p><div>token two token three</div>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'token', style: 'blur', strength: 5 });

    const [first, second] = await Promise.all([engine.scan(), engine.scan()]);

    expect(first).toEqual({ applied: 1, skipped: 0 });
    expect(second).toEqual(first);
    expect(document.body.querySelectorAll('[data-fbc="text"]').length).toBe(3);
  });

  it('returns identical counts for back-to-back scans over the same state', async () => {
    document.body.innerHTML = '<p>alpha beta gamma</p><p>no match here</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'beta', style: 'blur', strength: 5 });

    const first = await engine.scan();
    const second = await engine.scan();

    expect(first).toEqual({ applied: 1, skipped: 0 });
    expect(second).toEqual(first);
    expect(document.body.querySelectorAll('[data-fbc="text"]').length).toBe(1);
  });
});
