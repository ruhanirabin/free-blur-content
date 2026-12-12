// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage, settingsState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import { fingerprintOf, selectorFor } from '../../src/content/dom';
import type { Match } from '../../src/shared/types';

beforeEach(resetStorage);

describe('incremental scan', () => {
  it('keeps the same span and text node identities across repeated scans', async () => {
    document.body.innerHTML = '<p>secret one and secret two</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });

    const before = Array.from(document.querySelectorAll<HTMLSpanElement>('[data-fbc="text"]'));
    const textNodes = before.map((span) => span.firstChild);
    expect(before.length).toBe(2);

    await engine.scan();
    await engine.scan();

    const after = Array.from(document.querySelectorAll<HTMLSpanElement>('[data-fbc="text"]'));
    expect(after.length).toBe(2);
    after.forEach((span, index) => {
      expect(span).toBe(before[index]);
      expect(span.firstChild).toBe(textNodes[index]);
    });
  });

  it('recomputes matches when the page replaces the text node', async () => {
    document.body.innerHTML = '<p>no match yet</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    const paragraph = document.querySelector('p') as HTMLParagraphElement;
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(0);

    paragraph.textContent = 'a secret appears';
    await engine.scan();
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);

    paragraph.textContent = 'nothing here now';
    const cleared = await engine.scan();
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(0);
    expect(cleared.skipped).toBe(1);

    paragraph.textContent = 'secret returns';
    await engine.scan();
    expect(document.querySelectorAll('[data-fbc="text"]').length).toBe(1);
  });

  it('leaves unrelated spans wrapped when one span becomes stale', async () => {
    document.body.innerHTML = '<p id="one">alpha</p><p id="two">beta</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'alpha', style: 'blur', strength: 5 });
    await engine.add({ kind: 'text', fingerprint: 'beta', style: 'blur', strength: 5 });
    const betaSpan = document.querySelector('#two [data-fbc="text"]');
    expect(betaSpan).not.toBeNull();

    const one = document.getElementById('one') as HTMLParagraphElement;
    one.textContent = 'changed';
    await engine.scan();

    expect(document.querySelector('#one [data-fbc="text"]')).toBeNull();
    expect(document.querySelector('#two [data-fbc="text"]')).toBe(betaSpan);
  });

  it('keeps the round-trip DOM byte-identical when scans run between add and remove', async () => {
    document.body.innerHTML = '<p>alpha beta gamma beta delta</p>';
    const original = document.body.innerHTML;
    const engine = createBlurEngine({ detect: () => [] });
    const record = await engine.add({ kind: 'text', fingerprint: 'beta', style: 'blur', strength: 5 });
    await engine.scan();
    await engine.scan();
    await engine.remove(record.id);
    expect(document.body.innerHTML).toBe(original);
  });

  it('keeps auto spans when repeated scans detect the same text', async () => {
    settingsState().autoDetect = true;
    document.body.innerHTML = '<p>contact someone@example.com now</p>';
    const detect = (input: string): Match[] => {
      const needle = 'someone@example.com';
      const start = input.indexOf(needle);
      return start === -1
        ? []
        : [{ category: 'email', start, end: start + needle.length, text: needle }];
    };
    const engine = createBlurEngine({ detect });
    await engine.start();
    const span = document.querySelector('[data-fbc="auto"]');
    expect(span).not.toBeNull();

    await engine.scan();
    await engine.scan();

    expect(document.querySelectorAll('[data-fbc="auto"]').length).toBe(1);
    expect(document.querySelector('[data-fbc="auto"]')).toBe(span);
  });

  it('clears element visuals when the element text no longer matches', async () => {
    document.body.innerHTML = '<section><p id="target">stable content</p></section>';
    const target = document.getElementById('target') as HTMLElement;
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({
      kind: 'element',
      selector: selectorFor(target),
      fingerprint: fingerprintOf(target.textContent ?? ''),
      style: 'blur',
      strength: 5,
    });
    expect(target.style.filter).toContain('blur');

    target.textContent = 'changed content entirely';
    const result = await engine.scan();

    expect(result.skipped).toBe(1);
    expect(target.style.filter).toBe('');
    expect(target.hasAttribute('data-fbc-element')).toBe(false);
  });

  it('re-applies element records idempotently without rewriting matching styles', async () => {
    document.body.innerHTML = '<section><p id="target">stable content</p></section>';
    const target = document.getElementById('target') as HTMLElement;
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({
      kind: 'element',
      selector: selectorFor(target),
      fingerprint: fingerprintOf(target.textContent ?? ''),
      style: 'blur',
      strength: 5,
    });
    const styleBefore = target.getAttribute('style');
    const applied = await engine.scan();
    expect(applied).toEqual({ applied: 1, skipped: 0 });
    expect(target.getAttribute('style')).toBe(styleBefore);
  });
});
