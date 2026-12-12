// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { resetStorage, settingsState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import type { Match } from '../../src/shared/types';

beforeEach(() => {
  resetStorage();
  document.body.innerHTML = '';
  settingsState().autoDetect = true;
});

describe('render change notifications', () => {
  it('notifies after initial scan and debounced page mutations', async () => {
    document.body.innerHTML = '<p>secret one</p>';
    const onRenderedChange = vi.fn();
    const detect = (text: string): Match[] => {
      const start = text.indexOf('secret');
      return start < 0 ? [] : [{ category: 'email', start, end: start + 6, text: 'secret' }];
    };
    const engine = createBlurEngine({ detect, onRenderedChange });
    await engine.start();
    expect(onRenderedChange).toHaveBeenCalled();

    onRenderedChange.mockClear();
    const added = document.createElement('p');
    added.textContent = 'secret two';
    document.body.appendChild(added);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(onRenderedChange).toHaveBeenCalled();
    expect(document.querySelectorAll('[data-fbc="auto"]')).toHaveLength(2);
  });

  it('notifies when auto blurs are disabled or all blurs are cleared', async () => {
    document.body.innerHTML = '<p>secret one</p>';
    const onRenderedChange = vi.fn();
    const detect = (text: string): Match[] => {
      const start = text.indexOf('secret');
      return start < 0 ? [] : [{ category: 'email', start, end: start + 6, text: 'secret' }];
    };
    const engine = createBlurEngine({ detect, onRenderedChange });
    await engine.start();
    onRenderedChange.mockClear();

    engine.disable();
    expect(onRenderedChange).toHaveBeenCalled();
    onRenderedChange.mockClear();
    await engine.clear();
    expect(onRenderedChange).toHaveBeenCalled();
  });
});
