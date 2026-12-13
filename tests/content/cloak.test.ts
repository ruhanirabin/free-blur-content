// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOAK_FAILSAFE_MS, cloakActive, cloakDocument, uncloakDocument } from '../../src/content/cloak';

const STYLE_ID = 'fbc-cloak-style';

beforeEach(() => {
  vi.useFakeTimers();
  document.documentElement.classList.remove('fbc-cloak');
  document.getElementById(STYLE_ID)?.remove();
});

afterEach(() => {
  uncloakDocument();
  vi.useRealTimers();
});

describe('document cloak', () => {
  it('hides the page with a class and an injected style without removing layout', () => {
    cloakDocument();
    expect(cloakActive()).toBe(true);
    const style = document.getElementById(STYLE_ID);
    expect(style?.textContent).toContain('opacity:0');
    expect(style?.textContent).not.toContain('display');
  });

  it('is idempotent', () => {
    cloakDocument();
    cloakDocument();
    expect(document.querySelectorAll(`#${STYLE_ID}`)).toHaveLength(1);
  });

  it('releases the cloak and clears the failsafe timer', () => {
    cloakDocument();
    uncloakDocument();
    expect(cloakActive()).toBe(false);
    expect(document.getElementById(STYLE_ID)).toBeNull();
    vi.advanceTimersByTime(CLOAK_FAILSAFE_MS + 1);
    expect(cloakActive()).toBe(false);
  });

  it('releases the cloak after the failsafe bound even if never told to', () => {
    cloakDocument();
    expect(cloakActive()).toBe(true);
    vi.advanceTimersByTime(CLOAK_FAILSAFE_MS);
    expect(cloakActive()).toBe(false);
    expect(document.getElementById(STYLE_ID)).toBeNull();
  });
});
