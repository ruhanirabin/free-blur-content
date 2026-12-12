// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import { fingerprintOf, selectorFor } from '../../src/content/dom';

beforeEach(resetStorage);

async function applyThenRemove(html: string): Promise<{ before: string; after: string }> {
  document.body.innerHTML = html;
  const target = document.body.firstElementChild as HTMLElement;
  const before = target.outerHTML;
  const engine = createBlurEngine({ detect: () => [] });
  const record = await engine.add({
    kind: 'element',
    selector: selectorFor(target),
    fingerprint: fingerprintOf(target.textContent ?? ''),
    style: 'blur',
    strength: 5,
  });
  expect(target.style.filter).toContain('blur');
  await engine.remove(record.id);
  return { before, after: target.outerHTML };
}

describe('element blur restore', () => {
  it('restores outerHTML exactly when the element had no style attribute', async () => {
    const { before, after } = await applyThenRemove('<p id="target">stable content</p>');
    expect(after).toBe(before);
  });

  it('restores outerHTML exactly when the element had an existing style attribute', async () => {
    const { before, after } = await applyThenRemove('<p id="target" style="color: red">stable content</p>');
    expect(after).toBe(before);
  });
});

describe('element style restore with page changes', () => {
  it('keeps a page style change made after apply when the blur is removed', async () => {
    document.body.innerHTML = '<p id="target">stable content</p>';
    const target = document.getElementById('target') as HTMLElement;
    const engine = createBlurEngine({ detect: () => [] });
    const record = await engine.add({
      kind: 'element',
      selector: selectorFor(target),
      fingerprint: fingerprintOf(target.textContent ?? ''),
      style: 'blur',
      strength: 5,
    });
    target.style.color = 'blue';

    await engine.remove(record.id);

    expect(target.style.color).toBe('blue');
    expect(target.style.filter).toBe('');
  });
});
