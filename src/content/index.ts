// SPDX-License-Identifier: AGPL-3.0-or-later
import { createBlurEngine, recordsFingerprint, type BlurEngine } from './engine';
import { initShareBridge, stopShareBridge } from './share/bridge';
import { createEditLayer, type EditLayerHandle } from './edit';
import { createToolbar, type ToolbarHandle } from './toolbar';
import { countRenderedBlurs, RENDERED_BLUR_SELECTOR } from './dom';
import { sanitizeSiteState } from './validate';
import { cloakDocument, uncloakDocument } from './cloak';
import { siteKey } from '../shared/constants';
import { sendMessage, type Message } from '../shared/messages';
import type { ApiResult, ScanResult, Settings, SiteState } from '../shared/types';
import { isHostExcluded } from '../shared/exclusions';
import { getSettings } from '../storage/settings';
import { getSiteState, setSiteState } from '../storage/site';

const EXCLUDED_ERROR = 'This site is excluded from Free Blur Content.';
const STATS_DELAY_MS = 200;
const COUNT_HEARTBEAT_MS = 15_000;

interface ContentGuardScope {
  __fbcContent?: boolean;
  __fbcAlive?: () => boolean;
}

const guardScope = globalThis as ContentGuardScope;

function currentRuntimeId(): string | undefined {
  try {
    return chrome.runtime?.id;
  } catch {
    return undefined;
  }
}

function previousContentAlive(): boolean {
  const probe = guardScope.__fbcAlive;
  if (typeof probe !== 'function') return false;
  try {
    return probe() === true;
  } catch {
    return false;
  }
}

function installGuard(): void {
  guardScope.__fbcContent = true;
  guardScope.__fbcAlive = () => currentRuntimeId() !== undefined;
}

cloakDocument();

if (!guardScope.__fbcContent || !previousContentAlive()) {
  installGuard();
  boot();
} else {
  uncloakDocument();
}

function siteAutoDetect(value: unknown): boolean | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const autoDetect = (value as { autoDetect?: unknown }).autoDetect;
  return typeof autoDetect === 'boolean' ? autoDetect : undefined;
}

function opaqueOrigin(): boolean {
  return location.origin === 'null' || location.origin === '';
}

interface MessageHooks {
  isExcluded?: () => boolean;
  onCleared?: () => void;
  onChanged?: () => void;
  showToolbar?: () => ApiResult<unknown>;
}

function boot(): void {
  let refreshCountRef = (): void => undefined;
  const engine = createBlurEngine({ onRenderedChange: () => refreshCountRef() });
  let settings: Settings | null = null;
  let excluded = false;
  let engineStarted = false;
  let engineStartPending = false;
  let shareBridgeStarted = false;
  let lastEffectiveAutoDetect: boolean | undefined;
  let effectiveAutoDetect = true;
  let lastReportedCount = -1;
  let statsTimer: number | undefined;
  let heartbeatTimer: number | undefined;
  let countObserver: MutationObserver | null = null;
  let editLayer: EditLayerHandle | null = null;
  let preloadedSettings: Settings | undefined;
  let preloadedSite: SiteState | undefined;

  const reportScanFailure = (): void => {
    console.error('Free Blur Content: scan failed');
  };

  const readSiteState = async (): Promise<SiteState> => {
    if (opaqueOrigin()) return { schemaVersion: 1, blurs: [] };
    try {
      return sanitizeSiteState(await getSiteState(location.origin));
    } catch {
      return { schemaVersion: 1, blurs: [] };
    }
  };

  const currentCount = (): number => (excluded ? 0 : countRenderedBlurs(document));

  const sendStats = (): void => {
    statsTimer = undefined;
    const count = currentCount();
    if (count === lastReportedCount) return;
    lastReportedCount = count;
    void sendMessage({ type: 'blur:stats', count });
  };

  const refreshCount = (): void => {
    const count = currentCount();
    toolbar.setCount(count);
    if (editLayer?.active()) editLayer.refresh();
    if (statsTimer === undefined) statsTimer = window.setTimeout(sendStats, STATS_DELAY_MS);
  };

  refreshCountRef = refreshCount;

  const hasRenderedBlur = (node: Node): boolean => {
    if (!(node instanceof Element)) return false;
    return node.matches(RENDERED_BLUR_SELECTOR) || node.querySelector(RENDERED_BLUR_SELECTOR) !== null;
  };

  const hasRelevantAttributeChange = (mutation: MutationRecord): boolean => {
    if (mutation.type !== 'attributes' || !(mutation.target instanceof Element)) return false;
    if (mutation.attributeName === 'class') {
      const oldClass = mutation.oldValue ?? '';
      return oldClass.split(/\\s+/).includes('fbc-region') || mutation.target.classList.contains('fbc-region');
    }
    return mutation.oldValue !== null || mutation.target.hasAttribute(mutation.attributeName ?? '');
  };

  const observeCountChanges = (): void => {
    if (typeof MutationObserver === 'undefined') return;
    const root = document.documentElement ?? document;
    countObserver = new MutationObserver((mutations) => {
      const changed = mutations.some((mutation) =>
        mutation.type === 'attributes'
          ? hasRelevantAttributeChange(mutation)
          : [...mutation.addedNodes, ...mutation.removedNodes].some(hasRenderedBlur),
      );
      if (changed) refreshCount();
    });
    countObserver.observe(root, {
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ['data-fbc', 'data-fbc-element', 'data-fbc-auto-control', 'class'],
      childList: true,
      subtree: true,
    });
  };

  const sendHeartbeat = (): void => {
    if (excluded) {
      lastReportedCount = 0;
      void sendMessage({ type: 'blur:stats', count: 0 });
      return;
    }
    if (lastReportedCount < 0) {
      refreshCount();
      return;
    }
    void sendMessage({ type: 'blur:stats', count: lastReportedCount });
  };

  const stopHeartbeat = (): void => {
    if (heartbeatTimer === undefined) return;
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = undefined;
  };

  const startHeartbeat = (): void => {
    if (heartbeatTimer !== undefined) return;
    heartbeatTimer = window.setInterval(sendHeartbeat, COUNT_HEARTBEAT_MS);
  };

  const setAutoDetect = async (next: boolean): Promise<void> => {
    effectiveAutoDetect = next;
    lastEffectiveAutoDetect = next;
    toolbar.setAutoDetect(next);
    if (next) engine.enable();
    else engine.disable();
    refreshCount();
    if (opaqueOrigin()) return;
    try {
      const site = sanitizeSiteState(await getSiteState(location.origin));
      await setSiteState(location.origin, { ...site, autoDetect: next });
    } catch {
      toolbar.setStatus('Could not save the site setting.');
    }
  };

  const removeById = (id: string): void => {
    if (!id) return;
    engine.remove(id).then(refreshCount, () => {
      toolbar.setStatus('Could not remove that blur.');
    });
  };

  const toolbar: ToolbarHandle = createToolbar({
    onToggleAutoDetect: (next) => {
      void setAutoDetect(next);
    },
    onBlurElement: () => {
      engine.pick('element');
      toolbar.setStatus('Click the element to blur. Press Escape to cancel.');
    },
    onBlurRegion: () => {
      engine.pick('region');
      toolbar.setStatus('Drag a box over the area to blur. Press Escape to cancel.');
    },
    onBlurSelection: () => {
      const selection = window.getSelection()?.toString().trim() ?? '';
      if (!selection) {
        toolbar.setStatus('Select some text first.');
        return;
      }
      const style = settings?.style ?? 'blur';
      const strength = settings?.strength ?? 5;
      engine
        .add({ kind: 'text', style, strength, fingerprint: selection })
        .then(
          () => {
            refreshCount();
            toolbar.setStatus('Selection blurred.');
          },
          () => {
            toolbar.setStatus('Could not blur the selection.');
          },
        );
    },
    onScanNow: () => {
      engine.scan().then(
        (result) => {
          refreshCount();
          toolbar.setStatus(`Scan done: ${result.applied} applied, ${result.skipped} skipped.`);
        },
        () => {
          toolbar.setStatus('Scan failed.');
        },
      );
    },
    onNextProfile: () => {
      void sendMessage({ type: 'profile:cycle' }).then((result) => {
        if (!result.ok) {
          toolbar.setStatus(result.error);
          return;
        }
        if (!result.data) {
          toolbar.setStatus('No profiles to cycle.');
          return;
        }
        toolbar.setStatus(`Applied "${result.data.name}".`);
        engine.scan().then(refreshCount, reportScanFailure);
      });
    },
    onRemoveAll: () => {
      void sendMessage({ type: 'blur:clear' }).then((result) => {
        if (!result.ok) {
          toolbar.setStatus(result.error);
          return;
        }
        refreshCount();
        toolbar.setStatus('All blur removed from this page.');
      });
    },
    onClose: () => {
      hideToolbar();
    },
  });

  const showToolbar = (): void => {
    if (excluded) return;
    toolbar.setCount(currentCount());
    toolbar.setAutoDetect(effectiveAutoDetect);
    toolbar.show();
    if (!editLayer) editLayer = createEditLayer({ onRemove: removeById });
    editLayer.start();
  };

  const hideToolbar = (): void => {
    engine.cancelPick();
    editLayer?.stop();
    toolbar.hide();
  };

  const applyEffectiveAutoDetect = (effective: boolean): void => {
    effectiveAutoDetect = effective;
    toolbar.setAutoDetect(effective);
    if (lastEffectiveAutoDetect === effective) return;
    lastEffectiveAutoDetect = effective;
    if (effective) {
      engine.enable();
      engine.scan().catch(reportScanFailure);
    } else {
      engine.disable();
    }
  };

  const refreshEffectiveAutoDetect = (preset?: Settings, presetSite?: SiteState): void => {
    const settingsPromise = preset ? Promise.resolve(preset) : getSettings();
    const sitePromise = presetSite ? Promise.resolve(presetSite) : readSiteState();
    Promise.all([settingsPromise, sitePromise]).then(
      ([loaded, site]: [Settings, SiteState]) => {
        if (excluded) return;
        settings = loaded;
        const effective = site.autoDetect ?? loaded.autoDetect;
        if (lastEffectiveAutoDetect === undefined) {
          lastEffectiveAutoDetect = effective;
          effectiveAutoDetect = effective;
          toolbar.setAutoDetect(effective);
          return;
        }
        applyEffectiveAutoDetect(effective);
      },
      () => {
        console.error('Free Blur Content: failed to read settings');
      },
    );
  };

  const startEngine = (): void => {
    engineStartPending = false;
    if (excluded || engineStarted) {
      preloadedSettings = undefined;
      preloadedSite = undefined;
      uncloakDocument();
      return;
    }
    engineStarted = true;
    const preloaded = { settings: preloadedSettings, site: preloadedSite };
    preloadedSettings = undefined;
    preloadedSite = undefined;
    engine.start(preloaded).then(
      () => uncloakDocument(),
      () => {
        engineStarted = false;
        console.error('Free Blur Content: failed to start');
        uncloakDocument();
      },
    );
  };

  const startRuntime = (loaded?: Settings, site?: SiteState): void => {
    if (excluded) {
      uncloakDocument();
      return;
    }
    preloadedSettings = loaded;
    preloadedSite = site;
    startHeartbeat();
    if (loaded) settings = loaded;
    observeCountChanges();
    if (!shareBridgeStarted) {
      initShareBridge(engine);
      shareBridgeStarted = true;
    }
    refreshEffectiveAutoDetect(loaded, site);
    if (!engineStarted && !engineStartPending) {
      if (document.readyState === 'loading') {
        engineStartPending = true;
        document.addEventListener('DOMContentLoaded', startEngine, { once: true });
      } else {
        startEngine();
      }
    }
    if (loaded?.showToolbar && window.top === window) showToolbar();
  };

  const recheckExclusion = async (): Promise<boolean> => {
    let loaded: Settings;
    try {
      loaded = await getSettings();
    } catch {
      return excluded;
    }
    settings = loaded;
    const nextExcluded = isHostExcluded(location.hostname, loaded.excludedHosts);
    if (nextExcluded === excluded) return excluded;
    excluded = nextExcluded;
    if (excluded) {
      uncloakDocument();
      hideToolbar();
      stopHeartbeat();
      if (shareBridgeStarted) {
        stopShareBridge();
        shareBridgeStarted = false;
      }
      countObserver?.disconnect();
      countObserver = null;
      engine.suspend();
      engineStarted = false;
      refreshCount();
    } else {
      startRuntime(loaded);
    }
    return excluded;
  };

  const initialize = async (): Promise<void> => {
    const [loaded, site] = await Promise.all([getSettings().catch(() => undefined), readSiteState()]);
    if (loaded) settings = loaded;
    if (loaded && isHostExcluded(location.hostname, loaded.excludedHosts)) {
      excluded = true;
      engine.suspend();
      refreshCount();
      uncloakDocument();
      return;
    }
    excluded = false;
    startRuntime(loaded, site);
  };

  chrome.runtime.onMessage.addListener(
    (message: unknown, _sender: unknown, sendResponse: (response: ApiResult<unknown>) => void): boolean => {
      handleMessage(engine, message as Message, {
        isExcluded: () => excluded,
        onCleared: () => {
          lastEffectiveAutoDetect = false;
          effectiveAutoDetect = false;
          toolbar.setAutoDetect(false);
          refreshCount();
        },
        onChanged: refreshCount,
        showToolbar: () => {
          if (excluded) return { ok: false, error: EXCLUDED_ERROR };
          showToolbar();
          return { ok: true, data: {} };
        },
      })
        .then(sendResponse)
        .catch((error: unknown) => {
          sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
        });
      return true;
    },
  );

  chrome.storage.onChanged.addListener(
    (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => {
      if (areaName !== 'local') return;
      const key = siteKey(location.origin);
      const change = changes[key];
      const settingsChanged = changes.settings !== undefined;
      const siteAutoChanged = siteAutoDetect(change?.oldValue) !== siteAutoDetect(change?.newValue);
      if (settingsChanged) {
        void recheckExclusion().then((nowExcluded) => {
          if (nowExcluded) return;
          refreshEffectiveAutoDetect();
          if (effectiveAutoDetect) {
            engine.scan().then(refreshCount, reportScanFailure);
          }
        });
      } else if (siteAutoChanged && !excluded) {
        refreshEffectiveAutoDetect();
      }
      if (!change) return;
      const incoming = sanitizeSiteState(change.newValue).blurs;
      if (!excluded && recordsFingerprint(incoming) !== recordsFingerprint(engine.list())) {
        engine.scan().then(refreshCount, reportScanFailure);
      }
    },
  );

  window.addEventListener('pagehide', () => {
    void sendMessage({ type: 'blur:stats', count: 0 });
    stopHeartbeat();
    if (statsTimer !== undefined) window.clearTimeout(statsTimer);
    countObserver?.disconnect();
    hideToolbar();
  });

  void initialize().catch(() => {
    uncloakDocument();
    console.error('Free Blur Content: failed to initialize');
  });
}

async function handleMessage(
  engine: BlurEngine,
  message: Message,
  hooks: MessageHooks = {},
): Promise<ApiResult<unknown>> {
  try {
    if (hooks.isExcluded?.()) return { ok: false, error: EXCLUDED_ERROR };
    switch (message.type) {
      case 'blur:add': {
        const blur = message.blur;
        if (blur.kind === 'text' && !blur.fingerprint) {
          const selection = window.getSelection()?.toString().trim() ?? '';
          if (!selection) {
            return { ok: false, error: 'No selection to blur' };
          }
          const record = await engine.add({ ...blur, fingerprint: selection });
          hooks.onChanged?.();
          return { ok: true, data: record };
        }
        const record = await engine.add(blur);
        hooks.onChanged?.();
        return { ok: true, data: record };
      }
      case 'blur:pick': {
        engine.pick(message.mode);
        return { ok: true, data: {} };
      }
      case 'blur:remove': {
        await engine.remove(message.id);
        hooks.onChanged?.();
        return { ok: true, data: {} };
      }
      case 'blur:clear': {
        await engine.clear();
        hooks.onCleared?.();
        return { ok: true, data: {} };
      }
      case 'scan:run': {
        const result: ScanResult = await engine.scan();
        hooks.onChanged?.();
        return { ok: true, data: result };
      }
      case 'toolbar:show': {
        if (!hooks.showToolbar) return { ok: false, error: 'The toolbar is unavailable on this page.' };
        return hooks.showToolbar();
      }
      default:
        return { ok: false, error: 'unsupported' };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
