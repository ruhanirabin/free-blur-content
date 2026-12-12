// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createEditLayer } from '../../src/content/edit';

function size(el: Element, left: number, top: number, width: number, height: number): void {
  el.getBoundingClientRect = () =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
}

function autoSpan(id: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.setAttribute('data-fbc', 'auto');
  span.setAttribute('data-fbc-id', id);
  span.textContent = 'secret';
  document.body.appendChild(span);
  size(span, 10, 20, 100, 16);
  return span;
}

function elementBlur(id: string): HTMLDivElement {
  const div = document.createElement('div');
  div.setAttribute('data-fbc-element', id);
  document.body.appendChild(div);
  size(div, 30, 40, 50, 60);
  return div;
}

function regionBlur(id: string): HTMLDivElement {
  const div = document.createElement('div');
  div.className = 'fbc-region';
  div.setAttribute('data-fbc-id', id);
  document.body.appendChild(div);
  size(div, 5, 6, 70, 80);
  return div;
}

function layer(): HTMLElement | null {
  return document.querySelector('fbc-edit-layer');
}

function removeButtons(): HTMLButtonElement[] {
  const root = layer()?.shadowRoot;
  return root ? [...root.querySelectorAll<HTMLButtonElement>('button.remove')] : [];
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.querySelectorAll('fbc-edit-layer').forEach((el) => el.remove());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('edit layer', () => {
  it('draws an outline for each rendered blur kind', () => {
    autoSpan('auto:email');
    elementBlur('el-1');
    regionBlur('region-1');
    const editLayer = createEditLayer({ onRemove: () => undefined });
    editLayer.start();
    expect(layer()).not.toBeNull();
    expect(removeButtons()).toHaveLength(3);
    editLayer.stop();
  });

  it('ignores page-script clicks on blur removal controls', () => {
    autoSpan('auto:email');
    elementBlur('el-1');
    const onRemove = vi.fn();
    const editLayer = createEditLayer({ onRemove });
    editLayer.start();
    removeButtons()[1]?.click();
    expect(onRemove).not.toHaveBeenCalled();
    editLayer.stop();
  });

  it('reads every target rectangle before writing any overlay boxes', () => {
    const first = autoSpan('auto:email');
    const second = elementBlur('el-1');
    const boxesAtRead: number[] = [];
    first.getBoundingClientRect = () => {
      boxesAtRead.push(layer()?.shadowRoot?.querySelectorAll('.box').length ?? 0);
      return ({ left: 1, top: 2, width: 30, height: 10, right: 31, bottom: 12 }) as DOMRect;
    };
    second.getBoundingClientRect = () => {
      boxesAtRead.push(layer()?.shadowRoot?.querySelectorAll('.box').length ?? 0);
      return ({ left: 3, top: 4, width: 40, height: 12, right: 43, bottom: 16 }) as DOMRect;
    };
    const editLayer = createEditLayer({ onRemove: () => undefined });
    editLayer.start();
    expect(boxesAtRead).toEqual([0, 0]);
    editLayer.stop();
  });

  it('drops the outline when a blur is removed from the page', () => {
    const span = autoSpan('auto:email');
    const editLayer = createEditLayer({ onRemove: () => undefined });
    editLayer.start();
    expect(removeButtons()).toHaveLength(1);
    span.remove();
    editLayer.refresh();
    expect(removeButtons()).toHaveLength(0);
    editLayer.stop();
  });

  it('ignores zero-size targets', () => {
    const span = autoSpan('auto:email');
    size(span, 0, 0, 0, 0);
    const editLayer = createEditLayer({ onRemove: () => undefined });
    editLayer.start();
    expect(removeButtons()).toHaveLength(0);
    editLayer.stop();
  });

  it('stop removes the layer and its listeners', () => {
    autoSpan('auto:email');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const editLayer = createEditLayer({ onRemove: () => undefined });
    editLayer.start();
    expect(editLayer.active()).toBe(true);
    editLayer.stop();
    expect(editLayer.active()).toBe(false);
    expect(layer()).toBeNull();
    expect(removeSpy.mock.calls.some(([type]) => type === 'scroll')).toBe(true);
    removeSpy.mockRestore();
  });
});
