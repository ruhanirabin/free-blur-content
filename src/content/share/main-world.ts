// SPDX-License-Identifier: AGPL-3.0-or-later
import { SHARE_ENDED_EVENT, SHARE_STARTED_EVENT } from '../../shared/constants';

type GetDisplayMedia = MediaDevices['getDisplayMedia'];

const HOOK_KEY = Symbol.for('fbc-share-hooked');
const globalScope = globalThis as unknown as Record<symbol, unknown>;

function dispatchShareEvent(type: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(type, { detail: { v: 1 } }));
}

function install(): void {
  if (typeof navigator === 'undefined') return;
  const mediaDevices = navigator.mediaDevices;
  if (!mediaDevices || typeof mediaDevices.getDisplayMedia !== 'function') return;

  const tracked = new Set<MediaStreamTrack>();
  let shareOpen = false;

  const trackEnded = (track: MediaStreamTrack): void => {
    if (!tracked.delete(track)) return;
    if (tracked.size === 0 && shareOpen) {
      shareOpen = false;
      dispatchShareEvent(SHARE_ENDED_EVENT);
    }
  };

  const original = mediaDevices.getDisplayMedia;

  const wrapped = function wrapped(this: unknown, ...args: Parameters<GetDisplayMedia>): Promise<MediaStream> {
    const result = Reflect.apply(original, this, args) as Promise<MediaStream>;
    return result.then((stream) => {
      shareOpen = true;
      for (const track of stream.getVideoTracks()) {
        tracked.add(track);
        track.addEventListener('ended', () => trackEnded(track), { once: true });
      }
      dispatchShareEvent(SHARE_STARTED_EVENT);
      return stream;
    });
  };

  try {
    Object.defineProperty(wrapped, 'name', { value: original.name, configurable: true });
    Object.defineProperty(wrapped, 'length', { value: original.length, configurable: true });
  } catch (error) {
    void error;
  }

  mediaDevices.getDisplayMedia = wrapped as GetDisplayMedia;

  const trackCtor = typeof MediaStreamTrack === 'undefined' ? undefined : MediaStreamTrack;
  if (trackCtor && typeof trackCtor.prototype.stop === 'function') {
    const originalStop = trackCtor.prototype.stop;
    const patchedStop = function patchedStop(this: MediaStreamTrack): void {
      originalStop.call(this);
      trackEnded(this);
    };
    trackCtor.prototype.stop = patchedStop;
  }
}

if (globalScope[HOOK_KEY] !== true) {
  globalScope[HOOK_KEY] = true;
  install();
}
