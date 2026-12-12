// SPDX-License-Identifier: AGPL-3.0-or-later
import { createBlurEngine, recordsFingerprint, type BlurEngine } from './engine';
import { initShareBridge } from './share/bridge';
import { sanitizeSiteState } from './validate';
import { siteKey } from '../shared/constants';
import type { Message } from '../shared/messages';
import type { ApiResult, ScanResult, Settings, SiteState } from '../shared/types';
import { getSettings } from '../storage/settings';
import { getSiteState } from '../storage/site';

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

if (!guardScope.__fbcContent || !previousContentAlive()) {
  installGuard();
  boot();
}

function siteAutoDetect(value: unknown): boolean | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const autoDetect = (value as { autoDetect?: unknown }).autoDetect;
  return typeof autoDetect === 'boolean' ? autoDetect : undefined;
}

function opaqueOrigin(): boolean {
  return location.origin === 'null' || location.origin === '';
}

function boot(): void {
  const engine = createBlurEngine();
  initShareBridge(engine);
  let lastEffectiveAutoDetect: boolean | undefined;
  const reportScanFailure = (): void => {
    console.error('Free Blur Content: scan failed');
  };
  const applyEffectiveAutoDetect = (effective: boolean): void => {
    if (lastEffectiveAutoDetect === effective) return;
    lastEffectiveAutoDetect = effective;
    if (effective) {
      engine.enable();
      engine.scan().catch(reportScanFailure);
    } else {
      engine.disable();
    }
  };
  const readSiteState = async (): Promise<SiteState> => {
    if (opaqueOrigin()) return { schemaVersion: 1, blurs: [] };
    return sanitizeSiteState(await getSiteState(location.origin));
  };
  const refreshEffectiveAutoDetect = (): void => {
    Promise.all([getSettings(), readSiteState()]).then(
      ([settings, site]: [Settings, SiteState]) => {
        const effective = site.autoDetect ?? settings.autoDetect;
        if (lastEffectiveAutoDetect === undefined) {
          lastEffectiveAutoDetect = effective;
          return;
        }
        applyEffectiveAutoDetect(effective);
      },
      () => {
        console.error('Free Blur Content: failed to read settings');
      },
    );
  };
  refreshEffectiveAutoDetect();
  const start = (): void => {
    engine.start().catch(() => {
      console.error('Free Blur Content: failed to start');
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  chrome.runtime.onMessage.addListener(
    (message: unknown, _sender: unknown, sendResponse: (response: ApiResult<unknown>) => void): boolean => {
      handleMessage(engine, message as Message, () => {
        lastEffectiveAutoDetect = false;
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
      if (settingsChanged || siteAutoChanged) refreshEffectiveAutoDetect();
      if (!change) return;
      const incoming = sanitizeSiteState(change.newValue).blurs;
      if (recordsFingerprint(incoming) !== recordsFingerprint(engine.list())) {
        engine.scan().catch(reportScanFailure);
      }
    },
  );
}

async function handleMessage(
  engine: BlurEngine,
  message: Message,
  onCleared?: () => void,
): Promise<ApiResult<unknown>> {
  try {
    switch (message.type) {
      case 'blur:add': {
        const blur = message.blur;
        if (blur.kind === 'text' && !blur.fingerprint) {
          const selection = window.getSelection()?.toString().trim() ?? '';
          if (!selection) {
            return { ok: false, error: 'No selection to blur' };
          }
          const record = await engine.add({ ...blur, fingerprint: selection });
          return { ok: true, data: record };
        }
        const record = await engine.add(blur);
        return { ok: true, data: record };
      }
      case 'blur:pick': {
        engine.pick(message.mode);
        return { ok: true, data: {} };
      }
      case 'blur:remove': {
        await engine.remove(message.id);
        return { ok: true, data: {} };
      }
      case 'blur:clear': {
        await engine.clear();
        onCleared?.();
        return { ok: true, data: {} };
      }
      case 'scan:run': {
        const result: ScanResult = await engine.scan();
        return { ok: true, data: result };
      }
      default:
        return { ok: false, error: 'unsupported' };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
