// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach } from 'vitest';
import { countRenderedBlurs } from '../../src/content/dom';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('countRenderedBlurs', () => {
  it('counts auto spans, text spans, element blurs, and regions', () => {
    const auto = document.createElement('span');
    auto.setAttribute('data-fbc', 'auto');
    const text = document.createElement('span');
    text.setAttribute('data-fbc', 'text');
    const element = document.createElement('div');
    element.setAttribute('data-fbc-element', 'el-1');
    const region = document.createElement('div');
    region.className = 'fbc-region';
    document.body.append(auto, text, element, region);
    expect(countRenderedBlurs(document)).toBe(4);
  });

  it('counts a node only once when it matches multiple blur selectors', () => {
    const span = document.createElement('span');
    span.setAttribute('data-fbc', 'text');
    span.setAttribute('data-fbc-element', 'el-1');
    document.body.appendChild(span);
    expect(countRenderedBlurs(document)).toBe(1);
  });

  it('returns zero on a clean page and ignores unrelated nodes', () => {
    expect(countRenderedBlurs(document)).toBe(0);
    document.body.innerHTML = '<p>plain text</p><span data-fbc-other="x"></span>';
    expect(countRenderedBlurs(document)).toBe(0);
  });

  it('can be scoped to a subtree', () => {
    const wrap = document.createElement('div');
    const span = document.createElement('span');
    span.setAttribute('data-fbc', 'text');
    wrap.appendChild(span);
    document.body.append(wrap);
    expect(countRenderedBlurs(wrap)).toBe(1);
  });
});
