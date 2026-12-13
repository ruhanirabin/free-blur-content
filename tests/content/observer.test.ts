// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { resetStorage, settingsState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import type { Match } from '../../src/shared/types';

const detect = vi.fn((input: string): Match[] => {
  const needle = 'secret';
  const start = input.indexOf(needle);
  return start === -1 ? [] : [{ category: 'email', start, end: start + needle.length, text: needle }];
});

let engine: ReturnType<typeof createBlurEngine>;

function appendParagraph(text: string): HTMLParagraphElement {
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  document.body.appendChild(paragraph);
  return paragraph;
}

function autoSpans(): number {
  return document.querySelectorAll('[data-fbc="auto"]').length;
}

beforeAll(async () => {
  vi.useFakeTimers();
  resetStorage();
  settingsState().autoDetect = true;
  document.body.innerHTML = '';
  engine = createBlurEngine({ detect });
  await engine.start();
});

beforeEach(() => {
  resetStorage();
  settingsState().autoDetect = true;
  document.body.innerHTML = '';
  detect.mockClear();
});

afterEach(() => {
  vi.clearAllTimers();
});

async function flushMutations(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(0);
}

describe('mutation observer batches', () => {
  it('processes added nodes without a debounce delay', async () => {
    const paragraph = appendParagraph('a secret appears');
    await flushMutations();

    expect(detect).toHaveBeenCalled();
    expect(paragraph.querySelectorAll('[data-fbc="auto"]').length).toBe(1);
  });

  it('does not re-scan because of its own wrapping mutations', async () => {
    appendParagraph('a secret appears');
    await flushMutations();
    expect(autoSpans()).toBe(1);
    const callsAfterWrap = detect.mock.calls.length;

    await vi.advanceTimersByTimeAsync(1000);
    expect(detect.mock.calls.length).toBe(callsAfterWrap);
    expect(autoSpans()).toBe(1);
  });

  it('drops queued nodes that are no longer connected', async () => {
    const paragraph = appendParagraph('secret removed');
    paragraph.remove();
    await flushMutations();

    expect(detect).not.toHaveBeenCalled();
    expect(autoSpans()).toBe(0);
  });

  it('processes a large batch of added nodes completely', async () => {
    for (let index = 0; index < 20; index += 1) {
      appendParagraph(`secret number ${index}`);
    }
    await vi.runAllTimersAsync();
    expect(autoSpans()).toBe(20);
  });
});
