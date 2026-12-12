// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

type Listener = (message: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean | void;

interface GuardScope {
  __fbcContent?: boolean;
  __fbcAlive?: () => boolean;
}

const scope = globalThis as GuardScope;
let listeners: Listener[] = [];

function stubChrome(runtimeId: string | undefined): void {
  listeners = [];
  vi.stubGlobal('chrome', {
    runtime: {
      id: runtimeId,
      onMessage: {
        addListener: (listener: Listener) => {
          listeners.push(listener);
        },
      },
      sendMessage: vi.fn(async () => ({ ok: true, data: {} })),
    },
    storage: {
      local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => undefined),
      },
      onChanged: { addListener: vi.fn() },
    },
  });
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  vi.resetModules();
  delete scope.__fbcContent;
  delete scope.__fbcAlive;
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete scope.__fbcContent;
  delete scope.__fbcAlive;
});

describe('content script guard', () => {
  it('boots when no guard exists and records a live probe', async () => {
    stubChrome('runtime-a');
    await import('../../src/content/index');
    await flush();

    expect(listeners.length).toBe(1);
    expect(scope.__fbcContent).toBe(true);
    expect(scope.__fbcAlive?.()).toBe(true);
  });

  it('skips boot while the previous script runtime is alive', async () => {
    scope.__fbcContent = true;
    scope.__fbcAlive = () => true;
    stubChrome('runtime-a');
    await import('../../src/content/index');
    await flush();

    expect(listeners.length).toBe(0);
  });

  it('takes over when the previous script runtime is gone', async () => {
    scope.__fbcContent = true;
    scope.__fbcAlive = () => false;
    stubChrome('runtime-b');
    await import('../../src/content/index');
    await flush();

    expect(listeners.length).toBe(1);
    expect(scope.__fbcAlive?.()).toBe(true);
  });
});
