// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { resetStorage } from './mock-storage';
import { collectTextNodes, unwrapElement, wrapRange } from '../../src/content/dom';
import { createBlurEngine } from '../../src/content/engine';

describe('wrap/unwrap round trip', () => {
  it('restores innerHTML byte-identically when wrapping matches', () => {
    document.body.innerHTML = '<div><p>Hello <b>brave new</b> world, hello again</p><span>plain</span></div>';
    const original = document.body.innerHTML;
    const nodes = collectTextNodes(document.body);
    const target = nodes.find((n) => n.data.includes('hello again'));
    expect(target).toBeDefined();
    const idx = target!.data.indexOf('hello again');
    const span = wrapRange(target!, idx, idx + 'hello again'.length, {
      kind: 'text',
      id: 'rec1',
      style: 'blur',
      strength: 5,
    });
    expect(span).not.toBeNull();
    expect(document.body.querySelectorAll('[data-fbc]').length).toBe(1);
    document.querySelectorAll('[data-fbc]').forEach((el) => unwrapElement(el));
    expect(document.body.innerHTML).toBe(original);
  });

  it('restores innerHTML byte-identically with no matches', () => {
    document.body.innerHTML = '<main><h1>Title</h1><p>Some <em>emphasized</em> copy.</p></main>';
    const original = document.body.innerHTML;
    const nodes = collectTextNodes(document.body);
    for (const node of nodes) {
      wrapRange(node, 0, node.data.length, { kind: 'text', id: 'rec2', style: 'redact', strength: 3 });
    }
    document.querySelectorAll('[data-fbc]').forEach((el) => unwrapElement(el));
    expect(document.body.innerHTML).toBe(original);
  });

  it('restores innerHTML after an engine text blur is added and removed', async () => {
    resetStorage();
    document.body.innerHTML = '<p>alpha beta gamma beta delta</p>';
    const original = document.body.innerHTML;
    const engine = createBlurEngine({ detect: () => [] });
    const record = await engine.add({ kind: 'text', fingerprint: 'beta', style: 'blur', strength: 5 });
    expect(document.body.querySelectorAll('[data-fbc="text"]').length).toBe(2);
    await engine.remove(record.id);
    expect(document.body.innerHTML).toBe(original);
  });
});
