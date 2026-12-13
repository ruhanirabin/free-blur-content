// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetStorage, settingsState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import { detectAll } from '../../src/detectors/index';

const detect = (input: string, categories: Parameters<typeof detectAll>[1]): ReturnType<typeof detectAll> =>
  detectAll(input, categories, { keywords: [] });

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  resetStorage();
  vi.restoreAllMocks();
});

describe('auto-detected form controls', () => {
  it('blurs a field whole when its value has a match, without changing the value', async () => {
    settingsState().autoDetect = true;
    document.body.innerHTML = [
      '<input id="email" type="email" value="nadia.brennan@example.com">',
      '<textarea id="msg">Call us on (415) 555-0132.</textarea>',
      '<input id="plain" type="text" value="hello world">',
    ].join('');
    const engine = createBlurEngine({ detect });
    await engine.start();

    const email = document.getElementById('email') as HTMLInputElement;
    const msg = document.getElementById('msg') as HTMLTextAreaElement;
    const plain = document.getElementById('plain') as HTMLInputElement;
    expect(email.value).toBe('nadia.brennan@example.com');
    expect(msg.value).toBe('Call us on (415) 555-0132.');
    expect(email.style.filter).toContain('blur');
    expect(msg.style.filter).toContain('blur');
    expect(email.hasAttribute('data-fbc-auto-control')).toBe(true);
    expect(msg.hasAttribute('data-fbc-auto-control')).toBe(true);
    expect(plain.style.filter).toBe('');
    expect(plain.hasAttribute('data-fbc-auto-control')).toBe(false);
  });

  it('removes the blur when the value no longer matches', async () => {
    settingsState().autoDetect = true;
    document.body.innerHTML = '<textarea id="msg">Call us on (415) 555-0132.</textarea>';
    const engine = createBlurEngine({ detect });
    await engine.start();

    const msg = document.getElementById('msg') as HTMLTextAreaElement;
    expect(msg.style.filter).toContain('blur');
    msg.value = 'Thanks, all set.';
    msg.dispatchEvent(new Event('input', { bubbles: true }));
    expect(msg.style.filter).toBe('');
    expect(msg.hasAttribute('data-fbc-auto-control')).toBe(false);
  });

  it('blurs a field added after load', async () => {
    settingsState().autoDetect = true;
    document.body.innerHTML = '';
    const engine = createBlurEngine({ detect });
    await engine.start();

    const input = document.createElement('input');
    input.type = 'email';
    input.value = 'late@example.com';
    document.body.appendChild(input);
    await flush();
    expect(input.style.filter).toContain('blur');
  });

  it('leaves controls alone while auto-detect is off', async () => {
    document.body.innerHTML = '<input id="email" type="email" value="nadia.brennan@example.com">';
    const engine = createBlurEngine({ detect });
    await engine.start();
    const email = document.getElementById('email') as HTMLInputElement;
    expect(email.style.filter).toBe('');
    expect(email.hasAttribute('data-fbc-auto-control')).toBe(false);
  });

  it('does not read password values', async () => {
    settingsState().autoDetect = true;
    document.body.innerHTML = '<input id="pw" type="password" value="supersecret">';
    const valueGetter = vi.spyOn(HTMLInputElement.prototype, 'value', 'get');
    const engine = createBlurEngine({ detect });
    await engine.start();
    expect(valueGetter).not.toHaveBeenCalled();
    expect((document.getElementById('pw') as HTMLInputElement).style.filter).toContain('blur');
  });
});
