// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { SHARE_ENDED_EVENT, SHARE_STARTED_EVENT } from '../../src/shared/constants';

class FakeMediaStreamTrack extends EventTarget {
  readonly kind: string;
  readyState: 'live' | 'ended' = 'live';

  constructor(kind = 'video') {
    super();
    this.kind = kind;
  }

  stop(): void {
    this.readyState = 'ended';
  }
}

interface FakeStream {
  getVideoTracks: () => FakeMediaStreamTrack[];
}

function installMediaDevices(getDisplayMedia: unknown): void {
  Object.defineProperty(window.navigator, 'mediaDevices', {
    value: { getDisplayMedia },
    configurable: true,
    writable: true,
  });
}

function makeVideoTracks(count: number): FakeMediaStreamTrack[] {
  return Array.from({ length: count }, () => new FakeMediaStreamTrack('video'));
}

async function importHook(): Promise<void> {
  await import('../../src/content/share/main-world');
}

beforeEach(() => {
  vi.resetModules();
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('fbc-share-hooked')];
  vi.stubGlobal('MediaStreamTrack', FakeMediaStreamTrack);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('main-world getDisplayMedia hook', () => {
  it('resolves with the identical stream object and dispatches share-started once', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    const getDisplayMedia = vi.fn(function getDisplayMedia(this: unknown) {
      return Promise.resolve(stream);
    });
    installMediaDevices(getDisplayMedia);
    const started = vi.fn();
    window.addEventListener(SHARE_STARTED_EVENT, started);

    await importHook();
    const result = await window.navigator.mediaDevices.getDisplayMedia({ video: true });

    expect(result).toBe(stream);
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('preserves the this binding of the original call', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    class FakeMediaDevices {
      seen: unknown;
      getDisplayMedia(): Promise<FakeStream> {
        this.seen = this;
        return Promise.resolve(stream);
      }
    }
    const mediaDevices = new FakeMediaDevices();
    Object.defineProperty(window.navigator, 'mediaDevices', {
      value: mediaDevices,
      configurable: true,
      writable: true,
    });

    await importHook();
    await window.navigator.mediaDevices.getDisplayMedia({ video: true });

    expect(mediaDevices.seen).toBe(mediaDevices);
  });

  it('passes a rejection through with the identical reason and dispatches nothing', async () => {
    const reason = new DOMException('Permission denied', 'NotAllowedError');
    installMediaDevices(vi.fn(() => Promise.reject(reason)));
    const started = vi.fn();
    window.addEventListener(SHARE_STARTED_EVENT, started);

    await importHook();
    const call = window.navigator.mediaDevices.getDisplayMedia({ video: true });

    await expect(call).rejects.toBe(reason);
    expect(started).not.toHaveBeenCalled();
  });

  it('passes a generic rejection reason through unchanged', async () => {
    const reason = new Error('boom');
    installMediaDevices(vi.fn(() => Promise.reject(reason)));

    await importHook();
    const call = window.navigator.mediaDevices.getDisplayMedia({ video: true });

    await expect(call).rejects.toBe(reason);
  });

  it('dispatches share-ended once when the track stop() is called', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    installMediaDevices(vi.fn(() => Promise.resolve(stream)));
    const ended = vi.fn();
    window.addEventListener(SHARE_ENDED_EVENT, ended);

    await importHook();
    await window.navigator.mediaDevices.getDisplayMedia({ video: true });
    tracks[0]?.stop();

    expect(ended).toHaveBeenCalledTimes(1);
    tracks[0]?.stop();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('dispatches share-ended once when the track fires an ended event', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    installMediaDevices(vi.fn(() => Promise.resolve(stream)));
    const ended = vi.fn();
    window.addEventListener(SHARE_ENDED_EVENT, ended);

    await importHook();
    await window.navigator.mediaDevices.getDisplayMedia({ video: true });
    tracks[0]?.dispatchEvent(new Event('ended'));

    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('waits for the last live video track before dispatching share-ended', async () => {
    const tracks = makeVideoTracks(2);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    installMediaDevices(vi.fn(() => Promise.resolve(stream)));
    const ended = vi.fn();
    window.addEventListener(SHARE_ENDED_EVENT, ended);

    await importHook();
    await window.navigator.mediaDevices.getDisplayMedia({ video: true });
    tracks[0]?.dispatchEvent(new Event('ended'));
    expect(ended).not.toHaveBeenCalled();
    tracks[1]?.stop();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('is idempotent when loaded twice', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    installMediaDevices(vi.fn(() => Promise.resolve(stream)));

    await importHook();
    const wrapped = window.navigator.mediaDevices.getDisplayMedia;
    vi.resetModules();
    await import('../../src/content/share/main-world');

    expect(window.navigator.mediaDevices.getDisplayMedia).toBe(wrapped);

    const started = vi.fn();
    window.addEventListener(SHARE_STARTED_EVENT, started);
    await window.navigator.mediaDevices.getDisplayMedia({ video: true });
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('dispatches share events with the detail marker', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    installMediaDevices(vi.fn(() => Promise.resolve(stream)));
    const details: unknown[] = [];
    const record = (event: Event): void => {
      details.push((event as CustomEvent<{ v: number }>).detail);
    };
    window.addEventListener(SHARE_STARTED_EVENT, record);
    window.addEventListener(SHARE_ENDED_EVENT, record);

    await importHook();
    await window.navigator.mediaDevices.getDisplayMedia({ video: true });
    tracks[0]?.stop();

    expect(details).toEqual([{ v: 1 }, { v: 1 }]);
  });

  it('preserves the wrapper name and length', async () => {
    const tracks = makeVideoTracks(1);
    const stream: FakeStream = { getVideoTracks: () => tracks };
    const original = function getDisplayMedia(constraints?: unknown): Promise<FakeStream> {
      void constraints;
      return Promise.resolve(stream);
    };
    installMediaDevices(original);

    await importHook();
    const wrapped = window.navigator.mediaDevices.getDisplayMedia;

    expect(wrapped.name).toBe('getDisplayMedia');
    expect(wrapped.length).toBe(original.length);
  });

  it('does nothing when mediaDevices is unavailable', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    await expect(importHook()).resolves.toBeUndefined();
  });
});
