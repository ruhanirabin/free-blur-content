// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { resetStorage } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';

beforeEach(() => {
  resetStorage();
  vi.restoreAllMocks();
});

describe('password inputs', () => {
  it('blurs password inputs without ever reading their value', async () => {
    const valueGetter = vi.spyOn(HTMLInputElement.prototype, 'value', 'get');
    document.body.innerHTML = '<form><input type="password" id="pw" value="supersecret"><input type="text" value="visible"></form>';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.start();
    const pw = document.getElementById('pw') as HTMLInputElement;
    expect(pw.style.filter).toContain('blur');
    const text = document.querySelector('input[type="text"]') as HTMLInputElement;
    expect(text.style.filter).toBe('');
    expect(valueGetter).not.toHaveBeenCalled();
  });

  it('blur applies even when auto-detect is disabled', async () => {
    document.body.innerHTML = '<input type="password" id="pw2">';
    const engine = createBlurEngine({ detect: () => [] });
    await engine.start();
    expect((document.getElementById('pw2') as HTMLInputElement).style.filter).toContain('blur');
  });
});
