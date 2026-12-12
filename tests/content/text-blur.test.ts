// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage, settingsState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import { fingerprintOf, selectorFor } from '../../src/content/dom';

beforeEach(resetStorage);

describe('text blur', () => {
  it('wraps every occurrence of a literal string', async () => {
    document.body.innerHTML = '<p>secret one</p><div>secret two secret three</div><p>nothing here</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'secret', style: 'blur', strength: 5 });
    expect(document.body.querySelectorAll('[data-fbc="text"]').length).toBe(3);
  });

  it('counts a text record as applied only when at least one occurrence wraps', async () => {
    document.body.innerHTML = '<p>nothing matches</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'absent-phrase', style: 'blur', strength: 5 });
    const result = await engine.scan();
    expect(result.skipped).toBe(1);
    expect(result.applied).toBe(0);
  });

  it('counts a text record as applied when occurrences exist', async () => {
    document.body.innerHTML = '<p>present and accounted for</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'text', fingerprint: 'present', style: 'blur', strength: 5 });
    const result = await engine.scan();
    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(0);
  });
});

describe('element blur', () => {
  it('applies when the fingerprint matches and skips when it does not', async () => {
    document.body.innerHTML = '<section><p id="target">stable content here</p></section>';
    const target = document.getElementById('target') as HTMLElement;
    const selector = selectorFor(target);
    const fingerprint = fingerprintOf(target.textContent ?? '');

    const good = createBlurEngine({ detect: () => [] });
    await good.add({ kind: 'element', selector, fingerprint, style: 'blur', strength: 4 });
    const goodResult = await good.scan();
    expect(goodResult.applied).toBe(1);
    expect(goodResult.skipped).toBe(0);
    expect(target.style.filter).toContain('blur');

    await good.clear();

    document.body.innerHTML = '<section><p id="target">CHANGED CONTENT ENTIRELY</p></section>';
    const bad = createBlurEngine({ detect: () => [] });
    await bad.add({ kind: 'element', selector, fingerprint, style: 'blur', strength: 4 });
    const badResult = await bad.scan();
    expect(badResult.applied).toBe(0);
    expect(badResult.skipped).toBe(1);
  });

  it('skips element records whose selector does not resolve', async () => {
    document.body.innerHTML = '<p>no target</p>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.add({ kind: 'element', selector: 'html>body>div:nth-of-type(99)', fingerprint: 'abc12345', style: 'blur', strength: 4 });
    const result = await engine.scan();
    expect(result.skipped).toBe(1);
    expect(result.applied).toBe(0);
  });
});

describe('auto detect', () => {
  it('wraps matches from the injected detector when enabled', async () => {
    settingsState().autoDetect = true;
    document.body.innerHTML = '<p>contact me at someone@example.com please</p>';
    const detect = (input: string) =>
      input.includes('@')
        ? [{ category: 'email' as const, start: input.indexOf('someone'), end: input.indexOf('someone') + 'someone@example.com'.length, text: 'someone@example.com' }]
        : [];
    const engine = createBlurEngine({ detect });
    await engine.start();
    expect(document.body.querySelectorAll('[data-fbc="auto"]').length).toBe(1);
    expect(engine.isScanned()).toBe(true);
  });
});
