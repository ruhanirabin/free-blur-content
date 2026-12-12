// SPDX-License-Identifier: AGPL-3.0-or-later
import { SHARE_ENDED_EVENT, SHARE_STARTED_EVENT } from '../../shared/constants';
import { sendMessage } from '../../shared/messages';
import type { Settings, SiteState } from '../../shared/types';
import { isHostExcluded } from '../../shared/exclusions';
import type { BlurEngine } from '../engine';
import { getSettings } from '../../storage/settings';
import { getSiteState } from '../../storage/site';

const VEIL_TAG = 'fbc-share-veil';
const VEIL_LABEL = 'Protecting sensitive content';
const VEIL_FAILSAFE_MS = 3000;
const VEIL_COOLDOWN_MS = 10000;
const SHARE_HEARTBEAT_MS = 15_000;
const HANDLER_ERROR = 'Free Blur Content: share bridge handler failed.';
const SHEET_CSS = ':host{background:rgba(9,9,11,0.82)}.label{color:#f5f5f4;font:500 15px/1.4 system-ui,-apple-system,sans-serif;letter-spacing:0.01em;padding:12px 22px;border-radius:10px;background:rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.18)}';
const LABEL_INLINE_CSS = 'color:#f5f5f4;font:500 15px/1.4 system-ui,-apple-system,sans-serif;letter-spacing:0.01em;padding:12px 22px;border-radius:10px;background:rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.18)';

interface ShareEventDetail {
  v: 1;
}

function isShareEvent(event: Event): event is CustomEvent<ShareEventDetail> {
  if (!(event instanceof CustomEvent)) return false;
  const detail: unknown = event.detail;
  return typeof detail === 'object' && detail !== null && (detail as { v?: unknown }).v === 1;
}

let teardown: (() => void) | null = null;

export function initShareBridge(engine: BlurEngine): void {
  teardown?.();

  let veil: HTMLElement | null = null;
  let veilTimer: number | undefined;
  let cooldownTimer: number | undefined;
  let cooldownActive = false;
  let sessionActive = false;
  let sessionId = 0;
  let shareEnabledAutoDetect = false;
  let holdOnShareKnown: boolean | null = null;
  let shareHeartbeatTimer: number | undefined;
  let disposed = false;
  let queue: Promise<void> = Promise.resolve();

  const releaseVeil = (): void => {
    if (veilTimer !== undefined) {
      window.clearTimeout(veilTimer);
      veilTimer = undefined;
    }
    if (!veil) return;
    veil.remove();
    veil = null;
    cooldownActive = true;
    if (cooldownTimer !== undefined) window.clearTimeout(cooldownTimer);
    cooldownTimer = window.setTimeout(() => {
      cooldownActive = false;
      cooldownTimer = undefined;
    }, VEIL_COOLDOWN_MS);
  };

  const showVeil = (): void => {
    if (veil) return;
    const host = document.createElement(VEIL_TAG);
    host.setAttribute('id', VEIL_TAG);
    host.style.position = 'fixed';
    host.style.inset = '0';
    host.style.zIndex = '2147483647';
    host.style.pointerEvents = 'auto';
    host.style.display = 'flex';
    host.style.alignItems = 'center';
    host.style.justifyContent = 'center';
    const shadow = host.attachShadow({ mode: 'open' });
    const label = document.createElement('div');
    label.textContent = VEIL_LABEL;
    let styled = false;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(SHEET_CSS);
      shadow.adoptedStyleSheets = [sheet];
      label.className = 'label';
      styled = true;
    } catch (error) {
      void error;
    }
    if (!styled) {
      host.style.background = 'rgba(9,9,11,0.82)';
      label.setAttribute('style', LABEL_INLINE_CSS);
    }
    shadow.appendChild(label);
    document.documentElement.appendChild(host);
    veil = host;
    veilTimer = window.setTimeout(releaseVeil, VEIL_FAILSAFE_MS);
  };

  const stopShareHeartbeat = (): void => {
    if (shareHeartbeatTimer === undefined) return;
    window.clearInterval(shareHeartbeatTimer);
    shareHeartbeatTimer = undefined;
  };

  const reportShareStarted = (): void => {
    void sendMessage({ type: 'share:started', origin: location.origin });
    if (shareHeartbeatTimer !== undefined) return;
    shareHeartbeatTimer = window.setInterval(() => {
      if (!sessionActive) {
        stopShareHeartbeat();
        return;
      }
      void sendMessage({ type: 'share:started', origin: location.origin });
    }, SHARE_HEARTBEAT_MS);
  };

  const reportShareEnded = (): void => {
    stopShareHeartbeat();
    void sendMessage({ type: 'share:ended', origin: location.origin });
  };

  const scanAndRelease = (token: number): void => {
    engine.scan().then(
      () => {
        if (disposed || !sessionActive || token !== sessionId) return;
        releaseVeil();
      },
      () => undefined,
    );
  };

  const handleStarted = async (): Promise<void> => {
    if (disposed || sessionActive || cooldownActive) return;
    sessionActive = true;
    sessionId += 1;
    const token = sessionId;
    shareEnabledAutoDetect = true;
    const origin = location.origin;
    if (holdOnShareKnown !== false) showVeil();
    engine.enable();
    let loaded: [SiteState, Settings];
    try {
      loaded = await Promise.all([getSiteState(origin), getSettings()]);
    } catch {
      holdOnShareKnown = null;
      showVeil();
      reportShareStarted();
      return;
    }
    if (disposed) return;
    const [site, settings] = loaded;
    holdOnShareKnown = settings.holdOnShare;
    if (isHostExcluded(location.hostname, settings.excludedHosts)) {
      sessionActive = false;
      shareEnabledAutoDetect = false;
      releaseVeil();
      engine.disable();
      return;
    }
    const shareDetection = site.shareDetection ?? settings.shareDetection;
    if (!shareDetection) {
      sessionActive = false;
      shareEnabledAutoDetect = false;
      releaseVeil();
      if ((site.autoDetect ?? settings.autoDetect) === false) engine.disable();
      return;
    }
    shareEnabledAutoDetect = true;
    reportShareStarted();
    if (!settings.holdOnShare) {
      releaseVeil();
      return;
    }
    showVeil();
    scanAndRelease(token);
  };

  const handleEnded = async (): Promise<void> => {
    if (disposed) return;
    if (!sessionActive) {
      releaseVeil();
      return;
    }
    const enabledBySession = shareEnabledAutoDetect;
    sessionActive = false;
    shareEnabledAutoDetect = false;
    releaseVeil();
    const origin = location.origin;
    reportShareEnded();
    let loaded: [SiteState, Settings];
    try {
      loaded = await Promise.all([getSiteState(origin), getSettings()]);
    } catch {
      if (enabledBySession) engine.disable();
      return;
    }
    if (disposed) return;
    const [site, settings] = loaded;
    if ((site.autoDetect ?? settings.autoDetect) === false) engine.disable();
  };

  const enqueue = (task: () => Promise<void>): void => {
    queue = queue.then(task).catch(() => {
      console.error(HANDLER_ERROR);
    });
  };

  const onStarted = (event: Event): void => {
    if (!isShareEvent(event)) return;
    enqueue(handleStarted);
  };

  const onEnded = (event: Event): void => {
    if (!isShareEvent(event)) return;
    enqueue(handleEnded);
  };

  window.addEventListener(SHARE_STARTED_EVENT, onStarted);
  window.addEventListener(SHARE_ENDED_EVENT, onEnded);

  teardown = () => {
    disposed = true;
    if (shareHeartbeatTimer !== undefined) reportShareEnded();
    sessionActive = false;
    shareEnabledAutoDetect = false;
    window.removeEventListener(SHARE_STARTED_EVENT, onStarted);
    window.removeEventListener(SHARE_ENDED_EVENT, onEnded);
    if (veilTimer !== undefined) {
      window.clearTimeout(veilTimer);
      veilTimer = undefined;
    }
    if (cooldownTimer !== undefined) {
      window.clearTimeout(cooldownTimer);
      cooldownTimer = undefined;
    }
    cooldownActive = false;
    if (veil) {
      veil.remove();
      veil = null;
    }
    queue = Promise.resolve();
  };
}

export function stopShareBridge(): void {
  teardown?.();
  teardown = null;
}
