// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach } from 'vitest';
import { resetStorage, settingsState } from './mock-storage';
import { createBlurEngine } from '../../src/content/engine';
import type { Match } from '../../src/shared/types';

beforeEach(resetStorage);

describe('scan performance', () => {
  it('scans a 5,000-node document quickly', async () => {
    settingsState().autoDetect = true;
    const container = document.createElement('main');
    const chunks: string[] = [];
    for (let i = 0; i < 5000; i += 1) {
      chunks.push(`<p class="row">Row ${i} contains ordinary filler copy for scanning purposes.</p>`);
    }
    container.innerHTML = chunks.join('');
    document.body.appendChild(container);

    const detect = (input: string): Match[] => {
      const needle = 'Row 42';
      const index = input.indexOf(needle);
      return index === -1
        ? []
        : [{ category: 'email', start: index, end: index + needle.length, text: needle }];
    };

    const engine = createBlurEngine({ detect });
    const start = performance.now();
    const result = await engine.scan();
    const elapsed = performance.now() - start;
    console.log(`jsdom 5000-node scan took ${elapsed.toFixed(1)}ms`);
    expect(result.applied).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1000);
  });
});
