// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createToolbar } from '../../src/content/toolbar';

function makeCallbacks(): {
  callbacks: Parameters<typeof createToolbar>[0];
  calls: string[];
} {
  const calls: string[] = [];
  const record = (name: string): void => {
    calls.push(name);
  };
  return {
    calls,
    callbacks: {
      onToggleAutoDetect: (next) => record(`toggle:${next}`),
      onBlurElement: () => record('element'),
      onBlurRegion: () => record('region'),
      onBlurSelection: () => record('selection'),
      onScanNow: () => record('scan'),
      onNextProfile: () => record('profile'),
      onRemoveAll: () => record('clear'),
      onClose: () => record('close'),
    },
  };
}

function host(): HTMLElement | null {
  return document.querySelector('fbc-toolbar');
}

function shadowCount(): HTMLElement {
  const el = host()?.shadowRoot?.querySelector<HTMLElement>('.count');
  if (!el) throw new Error('missing count');
  return el;
}

function shadowButton(action: string): HTMLButtonElement {
  const root = host()?.shadowRoot;
  const button = root?.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`);
  if (!button) throw new Error(`missing button ${action}`);
  return button;
}

beforeEach(() => {
  document.documentElement.querySelectorAll('fbc-toolbar').forEach((el) => el.remove());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('toolbar lifecycle', () => {
  it('has no DOM until shown', () => {
    const { callbacks } = makeCallbacks();
    createToolbar(callbacks);
    expect(host()).toBeNull();
  });

  it('mounts a shadow-root host on show and removes it on hide', () => {
    const { callbacks } = makeCallbacks();
    const toolbar = createToolbar(callbacks);
    toolbar.show();
    const mounted = host();
    expect(mounted).not.toBeNull();
    expect(mounted?.shadowRoot).not.toBeNull();
    expect(mounted?.style.position).toBe('fixed');
    toolbar.hide();
    expect(host()).toBeNull();
  });

  it('paints the count with correct pluralization', () => {
    const toolbar = createToolbar(makeCallbacks().callbacks);
    toolbar.show();
    const count = shadowCount();
    expect(count.textContent).toBe('0 blurs');
    toolbar.setCount(1);
    expect(count.textContent).toBe('1 blur');
    toolbar.setCount(4);
    expect(count.textContent).toBe('4 blurs');
    toolbar.setCount(-2);
    expect(count.textContent).toBe('0 blurs');
  });

  it('marks the count when there are blurs', () => {
    const toolbar = createToolbar(makeCallbacks().callbacks);
    toolbar.show();
    const count = shadowCount();
    expect(count.dataset.hasBlurs).toBe('false');
    toolbar.setCount(2);
    expect(count.dataset.hasBlurs).toBe('true');
    toolbar.setCount(0);
    expect(count.dataset.hasBlurs).toBe('false');
  });

  it('gives every action a named hover tip with an icon', () => {
    const toolbar = createToolbar(makeCallbacks().callbacks);
    toolbar.show();
    for (const action of ['toggle', 'element', 'region', 'selection', 'scan', 'profile', 'clear', 'close']) {
      const button = shadowButton(action);
      expect(button.querySelector('svg')).not.toBeNull();
      const tip = button.querySelector('.tip');
      expect(tip?.textContent?.trim().length).toBeGreaterThan(0);
      expect(button.getAttribute('aria-label')).toBe(tip?.textContent?.replace(/\s*Alt\+Shift\+[A-Z]$/, '').trim());
    }
    expect(shadowButton('selection').querySelector('.tip kbd')?.textContent).toBe('Alt+Shift+B');
  });

  it('names the auto-detect state in the toggle label', () => {
    const toolbar = createToolbar(makeCallbacks().callbacks);
    toolbar.show();
    const toggle = shadowButton('toggle');
    expect(toggle.textContent).toContain('Auto-detect');
    toolbar.setAutoDetect(true);
    expect(toggle.textContent).toContain('Scanning');
  });

  it('reflects auto-detect state on the toggle', () => {
    const toolbar = createToolbar(makeCallbacks().callbacks);
    toolbar.show();
    const toggle = shadowButton('toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    toolbar.setAutoDetect(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('ignores page-script clicks on every action', () => {
    const { callbacks, calls } = makeCallbacks();
    const toolbar = createToolbar(callbacks);
    toolbar.show();
    for (const action of ['element', 'region', 'selection', 'scan', 'profile', 'clear', 'toggle', 'close']) {
      shadowButton(action).click();
    }
    expect(calls).toEqual([]);
  });

  it('shows a status message and clears it after the timeout', () => {
    vi.useFakeTimers();
    const toolbar = createToolbar(makeCallbacks().callbacks);
    toolbar.show();
    const status = host()?.shadowRoot?.querySelector('.status') as HTMLElement;
    toolbar.setStatus('Selection blurred.');
    expect(status.hidden).toBe(false);
    expect(status.textContent).toBe('Selection blurred.');
    vi.advanceTimersByTime(4000);
    expect(status.hidden).toBe(true);
    expect(status.textContent).toBe('');
  });
});
