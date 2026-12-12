// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { resetStorage, storageState } from './mock-storage';

type Listener = (msg: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean | void;
type ChangedListener = (changes: Record<string, unknown>, areaName: string) => void;

const listeners: Listener[] = [];
const changedListeners: ChangedListener[] = [];

vi.stubGlobal('chrome', {
  runtime: {
    id: 'runtime-excluded',
    onMessage: {
      addListener: (fn: Listener) => {
        listeners.push(fn);
      },
    },
    sendMessage: vi.fn(async () => ({ ok: true, data: {} })),
  },
  storage: {
    onChanged: {
      addListener: (fn: ChangedListener) => {
        changedListeners.push(fn);
      },
    },
    local: {},
  },
});

interface TestResponse {
  ok: boolean;
  error?: string;
}

function send(msg: unknown): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const listener = listeners[listeners.length - 1];
    if (!listener) {
      reject(new Error('no listener registered'));
      return;
    }
    listener(msg, {}, (response: unknown) => resolve(response as TestResponse));
  });
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

beforeAll(async () => {
  resetStorage();
  storageState.settings.excludedHosts = ['localhost'];
  storageState.settings.autoDetect = true;
  document.body.innerHTML = '<p>contact someone@example.com now</p>';
  await import('../../src/content/index');
  await flush();
});

beforeEach(() => {
  document.querySelectorAll('fbc-toolbar').forEach((el) => el.remove());
});

describe('excluded host gate', () => {
  it('does not scan or render any blur on an excluded host', () => {
    expect(document.querySelectorAll('[data-fbc]')).toHaveLength(0);
  });

  it('does not mount the toolbar', () => {
    expect(document.querySelector('fbc-toolbar')).toBeNull();
  });

  it('refuses toolbar and scan requests with a fixed error', async () => {
    const toolbarResponse = await send({ type: 'toolbar:show' });
    expect(toolbarResponse.ok).toBe(false);
    expect(toolbarResponse.error).toContain('excluded');
    const scanResponse = await send({ type: 'scan:run' });
    expect(scanResponse.ok).toBe(false);
    expect(document.querySelectorAll('[data-fbc]')).toHaveLength(0);
  });

  it('restarts detection when an injected excluded page becomes allowed', async () => {
    storageState.settings.excludedHosts = [];
    for (const listener of changedListeners) {
      listener(
        { settings: { oldValue: { excludedHosts: ['localhost'] }, newValue: { excludedHosts: [] } } },
        'local',
      );
    }
    await flush();
    await expect.poll(() => document.querySelectorAll('[data-fbc="auto"]').length).toBe(1);
  });
});
