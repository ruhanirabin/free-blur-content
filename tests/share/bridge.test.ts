// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { SHARE_ENDED_EVENT, SHARE_STARTED_EVENT } from '../../src/shared/constants';
import type { Settings, SiteState } from '../../src/shared/types';
import type { BlurEngine } from '../../src/content/engine';

const sendMessageMock = vi.fn(async (message: { type: string }) => ({ ok: true as const, data: { type: message.type } }));

vi.mock('../../src/storage/settings', () => ({
  getSettings: vi.fn(),
}));
vi.mock('../../src/storage/site', () => ({
  getSiteState: vi.fn(),
  setSiteState: vi.fn(async () => undefined),
}));

import { getSettings } from '../../src/storage/settings';
import { getSiteState } from '../../src/storage/site';
import { initShareBridge, stopShareBridge } from '../../src/content/share/bridge';

const getSettingsMock = vi.mocked(getSettings);
const getSiteStateMock = vi.mocked(getSiteState);

const BASE_SETTINGS: Settings = {
  schemaVersion: 1,
  autoDetect: true,
  style: 'blur',
  strength: 5,
  categories: {
    email: true, card: true, iban: true, ssn: true, license: true, phone: true, apikey: true,
    jwt: true, privatekey: true, dbconn: true, crypto: true, password: true,
    money: false, dob: false, address: false,
    domain: false, keyword: false, ip: false,
  },
  holdOnShare: true,
  keywords: [],
  shareDetection: true,
  showToolbar: false,
  excludedHosts: [],
};

const BASE_SITE: SiteState = { schemaVersion: 1, blurs: [] };

interface EngineMocks {
  engine: BlurEngine;
  enable: ReturnType<typeof vi.fn>;
  disable: ReturnType<typeof vi.fn>;
  scan: ReturnType<typeof vi.fn>;
}

function makeEngine(): EngineMocks {
  const enable = vi.fn();
  const disable = vi.fn();
  const scan = vi.fn(async () => ({ applied: 0, skipped: 0 }));
  const engine = { enable, disable, scan } as unknown as BlurEngine;
  return { engine, enable, disable, scan };
}

function mockStorage(settings: Partial<Settings>, site: Partial<SiteState>): void {
  getSettingsMock.mockResolvedValue({ ...BASE_SETTINGS, ...settings });
  getSiteStateMock.mockResolvedValue({ ...BASE_SITE, ...site });
}

function veilCount(): number {
  return document.querySelectorAll('fbc-share-veil').length;
}

function startedCount(): number {
  return sendMessageMock.mock.calls.filter(([message]) => message.type === 'share:started').length;
}

function dispatchStarted(): void {
  window.dispatchEvent(new CustomEvent(SHARE_STARTED_EVENT, { detail: { v: 1 } }));
}

function dispatchEnded(): void {
  window.dispatchEvent(new CustomEvent(SHARE_ENDED_EVENT, { detail: { v: 1 } }));
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('chrome', { runtime: { sendMessage: sendMessageMock } });
  sendMessageMock.mockClear();
  getSettingsMock.mockReset();
  getSiteStateMock.mockReset();
  document.querySelectorAll('fbc-share-veil').forEach((el) => el.remove());
  document.body.innerHTML = '';
});

afterEach(() => {
  stopShareBridge();
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('share bridge forged events', () => {
  it('ignores started events without the detail marker', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true }, {});
    const { engine, enable, scan } = makeEngine();
    initShareBridge(engine);

    window.dispatchEvent(new Event(SHARE_STARTED_EVENT));
    await flush();

    expect(enable).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();
    expect(sendMessageMock).not.toHaveBeenCalled();
    expect(veilCount()).toBe(0);
  });

  it('does not disable auto-detect when ended arrives without an active session', async () => {
    mockStorage({ autoDetect: false }, {});
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchEnded();
    await flush();

    expect(disable).not.toHaveBeenCalled();
    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it('does not disable after a session that share detection ignored', async () => {
    mockStorage({ autoDetect: true, shareDetection: false }, {});
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchEnded();
    await flush();

    expect(disable).not.toHaveBeenCalled();
  });
});

describe('share bridge started', () => {
  it('sends share:started, enables the engine, and scans when holdOnShare is set', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true }, {});
    const { engine, enable, scan } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();

    expect(sendMessageMock).toHaveBeenCalledWith({ type: 'share:started', origin: location.origin });
    expect(enable).toHaveBeenCalledTimes(1);
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('refreshes the background LIVE state during a long share and stops after share end', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false }, {});
    const { engine } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(startedCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(startedCount()).toBe(2);

    dispatchEnded();
    await flush();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(startedCount()).toBe(2);
  });

  it('ends the badge session and stops heartbeats when the bridge is suspended', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false }, {});
    const { engine } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(startedCount()).toBe(1);

    stopShareBridge();
    expect(sendMessageMock).toHaveBeenCalledWith({ type: 'share:ended', origin: location.origin });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(startedCount()).toBe(1);
  });

  it('shows the veil while scanning and removes it once scan resolves', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true }, {});
    let resolveScan: (() => void) | undefined;
    const { engine, scan } = makeEngine();
    scan.mockImplementation(() => new Promise<{ applied: number; skipped: number }>((resolve) => {
      resolveScan = () => resolve({ applied: 2, skipped: 0 });
    }));
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(1);

    resolveScan?.();
    await flush();
    expect(veilCount()).toBe(0);
  });

  it('releases the veil via the 3000ms failsafe when scan never resolves', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true }, {});
    const { engine, scan } = makeEngine();
    scan.mockImplementation(() => new Promise<{ applied: number; skipped: number }>(() => undefined));
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(3000);
    expect(veilCount()).toBe(0);
  });

  it('keeps the veil until the failsafe when scan rejects', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true }, {});
    const { engine, scan } = makeEngine();
    scan.mockRejectedValue(new Error('scan failed'));
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(2999);
    expect(veilCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(veilCount()).toBe(0);
  });

  it('keeps a single veil and a single notification when a second share starts during a hold', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true }, {});
    const { engine, enable, scan } = makeEngine();
    scan.mockImplementation(() => new Promise<{ applied: number; skipped: number }>(() => undefined));
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchStarted();
    await flush();

    expect(veilCount()).toBe(1);
    expect(startedCount()).toBe(1);
    expect(enable).toHaveBeenCalledTimes(1);
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('shows the veil and enables auto-detect when storage reads reject', async () => {
    getSettingsMock.mockRejectedValue(new Error('settings failed'));
    getSiteStateMock.mockRejectedValue(new Error('site failed'));
    const { engine, enable, disable, scan } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();

    expect(veilCount()).toBe(1);
    expect(enable).toHaveBeenCalledTimes(1);
    expect(disable).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2999);
    expect(veilCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(veilCount()).toBe(0);
    expect(enable).toHaveBeenCalledTimes(1);
    expect(disable).not.toHaveBeenCalled();
  });

  it('ignores shares on an excluded host and drops the veil', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true, excludedHosts: ['localhost'] }, {});
    const { engine, disable, scan } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();

    expect(veilCount()).toBe(0);
    expect(startedCount()).toBe(0);
    expect(disable).toHaveBeenCalledTimes(1);
    expect(scan).not.toHaveBeenCalled();
  });

  it('ends the session when shareDetection is disabled per site', async () => {
    mockStorage({ shareDetection: true }, { shareDetection: false });
    const { engine, scan } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();

    expect(sendMessageMock).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();
    expect(veilCount()).toBe(0);
  });

  it('ends the session when shareDetection is disabled globally', async () => {
    mockStorage({ shareDetection: false }, {});
    const { engine, scan } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();

    expect(sendMessageMock).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();
    expect(veilCount()).toBe(0);
  });

  it('site override enables share detection when global is off', async () => {
    mockStorage({ shareDetection: false }, { shareDetection: true });
    const { engine, enable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();

    expect(sendMessageMock).toHaveBeenCalledWith({ type: 'share:started', origin: location.origin });
    expect(enable).toHaveBeenCalledTimes(1);
  });
});

describe('share bridge ended', () => {
  it('disables auto-detect when the session was active and the effective value is false', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false, autoDetect: false }, {});
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchEnded();
    await flush();

    expect(sendMessageMock).toHaveBeenCalledWith({ type: 'share:ended', origin: location.origin });
    expect(disable).toHaveBeenCalledTimes(1);
  });

  it('leaves auto-detect enabled when the effective value is true', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false, autoDetect: true }, {});
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchEnded();
    await flush();

    expect(sendMessageMock).toHaveBeenCalledWith({ type: 'share:ended', origin: location.origin });
    expect(disable).not.toHaveBeenCalled();
  });

  it('site override true wins over global false', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false, autoDetect: false }, { autoDetect: true });
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchEnded();
    await flush();

    expect(disable).not.toHaveBeenCalled();
  });

  it('site override false wins over global true', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false, autoDetect: true }, { autoDetect: false });
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchEnded();
    await flush();

    expect(disable).toHaveBeenCalledTimes(1);
  });

  it('releases a shown veil on ended', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true, autoDetect: true }, {});
    const { engine, scan } = makeEngine();
    scan.mockImplementation(() => new Promise<{ applied: number; skipped: number }>(() => undefined));
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(1);

    dispatchEnded();
    await flush();
    expect(veilCount()).toBe(0);
  });

  it('disables auto-detect when storage reads reject on ended and the session enabled it', async () => {
    mockStorage({ shareDetection: true, holdOnShare: false, autoDetect: true }, {});
    getSettingsMock.mockResolvedValueOnce({ ...BASE_SETTINGS, shareDetection: true, holdOnShare: false, autoDetect: true }).mockRejectedValue(new Error('settings failed'));
    getSiteStateMock.mockResolvedValueOnce({ ...BASE_SITE }).mockRejectedValue(new Error('site failed'));
    const { engine, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    dispatchEnded();
    await flush();

    expect(disable).toHaveBeenCalledTimes(1);
  });
});

describe('share bridge sequencing', () => {
  it('ignores started events for 10 seconds after the veil is released', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true, autoDetect: true }, {});
    const { engine, scan } = makeEngine();
    scan.mockImplementation(() => new Promise<{ applied: number; skipped: number }>(() => undefined));
    initShareBridge(engine);

    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(1);

    dispatchEnded();
    await flush();
    expect(veilCount()).toBe(0);

    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(0);
    expect(startedCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(9999);
    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(0);
    expect(startedCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    dispatchStarted();
    await flush();
    expect(veilCount()).toBe(1);
    expect(startedCount()).toBe(2);
  });

  it('processes started before a following ended event', async () => {
    mockStorage({ shareDetection: true, holdOnShare: true, autoDetect: false }, {});
    const pending = deferred<Settings>();
    getSettingsMock.mockReturnValueOnce(pending.promise);
    const { engine, enable, disable } = makeEngine();
    initShareBridge(engine);

    dispatchStarted();
    dispatchEnded();
    await flush();

    expect(enable).toHaveBeenCalledTimes(1);
    expect(disable).not.toHaveBeenCalled();

    pending.resolve({ ...BASE_SETTINGS, shareDetection: true, holdOnShare: true, autoDetect: false });
    await flush();

    expect(disable).toHaveBeenCalledTimes(1);
    expect(enable.mock.invocationCallOrder[0] ?? 0).toBeLessThan(disable.mock.invocationCallOrder[0] ?? 0);
    expect(sendMessageMock.mock.calls.map(([message]) => message.type)).toEqual(['share:started', 'share:ended']);
  });
});
