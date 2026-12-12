// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { startPick } from '../../src/content/pick';

let cancel: (() => void) | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
  document.documentElement.querySelectorAll('.fbc-pick-overlay').forEach((el) => el.remove());
});

afterEach(() => {
  if (cancel) {
    cancel();
    cancel = null;
  }
  vi.useRealTimers();
});

describe('pick mode', () => {
  it('auto-cancels after 60 seconds', async () => {
    const done = vi.fn();
    cancel = startPick('element', done);
    const overlay = document.querySelector('.fbc-pick-overlay');
    expect(overlay).not.toBeNull();

    await vi.advanceTimersByTimeAsync(59_000);
    expect(done).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(done).toHaveBeenCalledWith(null);
    expect(document.querySelector('.fbc-pick-overlay')).toBeNull();
  });

  it('cancels on pagehide', () => {
    const done = vi.fn();
    cancel = startPick('element', done);

    window.dispatchEvent(new Event('pagehide'));

    expect(done).toHaveBeenCalledWith(null);
    expect(document.querySelector('.fbc-pick-overlay')).toBeNull();
  });

  it('resets the region drag state on window blur', () => {
    const done = vi.fn();
    cancel = startPick('region', done);
    const overlay = document.querySelector('.fbc-pick-overlay') as HTMLElement;

    overlay.dispatchEvent(new MouseEvent('mousedown', { clientX: 10, clientY: 10, bubbles: true }));
    window.dispatchEvent(new Event('blur'));
    overlay.dispatchEvent(new MouseEvent('mouseup', { clientX: 60, clientY: 60, bubbles: true }));

    expect(done).not.toHaveBeenCalled();
  });

  it('resets the region drag state on pointercancel', () => {
    const done = vi.fn();
    cancel = startPick('region', done);
    const overlay = document.querySelector('.fbc-pick-overlay') as HTMLElement;

    overlay.dispatchEvent(new MouseEvent('mousedown', { clientX: 10, clientY: 10, bubbles: true }));
    overlay.dispatchEvent(new Event('pointercancel'));
    overlay.dispatchEvent(new MouseEvent('mouseup', { clientX: 60, clientY: 60, bubbles: true }));

    expect(done).not.toHaveBeenCalled();
  });
});
