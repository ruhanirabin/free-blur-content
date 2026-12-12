// SPDX-License-Identifier: AGPL-3.0-or-later
export interface ToolbarCallbacks {
  onToggleAutoDetect: (next: boolean) => void;
  onBlurElement: () => void;
  onBlurRegion: () => void;
  onBlurSelection: () => void;
  onScanNow: () => void;
  onNextProfile: () => void;
  onRemoveAll: () => void;
  onClose: () => void;
}

export interface ToolbarHandle {
  show: () => void;
  hide: () => void;
  isOpen: () => boolean;
  setCount: (count: number) => void;
  setAutoDetect: (enabled: boolean) => void;
  setStatus: (message: string) => void;
}

const HOST_TAG = 'fbc-toolbar';
const STATUS_CLEAR_MS = 4000;
const SHEET_CSS = [
  ':host{all:initial;position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483647;max-width:96vw}',
  '.wrap{display:flex;flex-direction:column;align-items:center;gap:6px}',
  '.bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;padding:7px 10px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(24,24,27,0.96);box-shadow:0 8px 24px rgba(0,0,0,0.35);color:#f4f4f5;font:500 12px/1.3 system-ui,-apple-system,sans-serif}',
  '.count{font-variant-numeric:tabular-nums;background:#27272a;border-radius:9999px;padding:4px 10px;white-space:nowrap}',
  '.btn{appearance:none;background:#27272a;color:#e4e4e7;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:5px 9px;font:inherit;cursor:pointer;white-space:nowrap}',
  '.btn:hover{background:#3f3f46}',
  '.btn:focus-visible{outline:2px solid #7dd3fc;outline-offset:1px}',
  '.toggle[aria-pressed="true"]{background:#14532d;border-color:#22c55e;color:#bbf7d0}',
  '.danger:hover{background:#7f1d1d;border-color:#ef4444}',
  '.close{padding:5px 8px;font-size:14px;line-height:1}',
  '.status{margin:0;max-width:100%;padding:4px 12px;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:rgba(24,24,27,0.96);color:#e4e4e7;font:400 11px/1.4 system-ui,-apple-system,sans-serif;text-align:center}',
  '.status[hidden]{display:none}',
].join('');

const INLINE_BAR = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;padding:7px 10px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(24,24,27,0.96);box-shadow:0 8px 24px rgba(0,0,0,0.35);color:#f4f4f5;font:500 12px/1.3 system-ui,-apple-system,sans-serif';
const INLINE_WRAP = 'display:flex;flex-direction:column;align-items:center;gap:6px';
const INLINE_COUNT = 'font-variant-numeric:tabular-nums;background:#27272a;border-radius:9999px;padding:4px 10px;white-space:nowrap';
const INLINE_BTN = 'appearance:none;background:#27272a;color:#e4e4e7;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:5px 9px;font:inherit;cursor:pointer;white-space:nowrap';
const INLINE_TOGGLE_ON = 'background:#14532d;border-color:#22c55e;color:#bbf7d0;';
const INLINE_STATUS = 'margin:0;max-width:100%;padding:4px 12px;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:rgba(24,24,27,0.96);color:#e4e4e7;font:400 11px/1.4 system-ui,-apple-system,sans-serif;text-align:center';

function adoptSheet(shadow: ShadowRoot): boolean {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(SHEET_CSS);
    if (Array.isArray((shadow as ShadowRoot & { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets)) {
      (shadow as ShadowRoot & { adoptedStyleSheets: CSSStyleSheet[] }).adoptedStyleSheets = [sheet];
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function createToolbar(callbacks: ToolbarCallbacks): ToolbarHandle {
  let host: HTMLElement | null = null;
  let countEl: HTMLSpanElement | null = null;
  let toggleBtn: HTMLButtonElement | null = null;
  let statusEl: HTMLParagraphElement | null = null;
  let statusTimer: number | undefined;
  let count = 0;
  let autoDetect = false;
  let statusMessage = '';

  const applyInline = (el: HTMLElement, css: string): void => {
    el.style.cssText = css;
  };

  const build = (): HTMLElement => {
    const nextHost = document.createElement(HOST_TAG);
    nextHost.style.position = 'fixed';
    nextHost.style.left = '50%';
    nextHost.style.bottom = '12px';
    nextHost.style.transform = 'translateX(-50%)';
    nextHost.style.zIndex = '2147483647';
    const shadow = nextHost.attachShadow({ mode: 'open' });
    const useInline = !adoptSheet(shadow);

    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    if (useInline) applyInline(wrap, INLINE_WRAP);

    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Free Blur Content toolbar');
    if (useInline) applyInline(bar, INLINE_BAR);

    const countSpan = document.createElement('span');
    countSpan.className = 'count';
    countSpan.setAttribute('aria-live', 'polite');
    if (useInline) applyInline(countSpan, INLINE_COUNT);

    const makeButton = (label: string, action: string, extraClass = ''): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = extraClass ? `btn ${extraClass}` : 'btn';
      button.textContent = label;
      button.dataset.action = action;
      if (useInline) applyInline(button, INLINE_BTN);
      return button;
    };

    const toggle = makeButton('Auto-detect', 'toggle', 'toggle');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-label', 'Toggle auto-detect for this site');

    const elementBtn = makeButton('Blur element', 'element');
    const regionBtn = makeButton('Blur region', 'region');
    const selectionBtn = makeButton('Blur selection', 'selection');
    const scanBtn = makeButton('Scan now', 'scan');
    const profileBtn = makeButton('Next profile', 'profile');
    const clearBtn = makeButton('Remove all', 'clear', 'danger');

    const closeBtn = makeButton('×', 'close', 'close');
    closeBtn.setAttribute('aria-label', 'Close toolbar');

    const status = document.createElement('p');
    status.className = 'status';
    status.setAttribute('role', 'status');
    status.hidden = true;
    if (useInline) applyInline(status, `${INLINE_STATUS};display:none`);

    const onTrustedClick = (button: HTMLButtonElement, action: () => void): void => {
      button.addEventListener('click', (event) => {
        if (!event.isTrusted) return;
        action();
      });
    };

    onTrustedClick(toggle, () => callbacks.onToggleAutoDetect(!autoDetect));
    onTrustedClick(elementBtn, callbacks.onBlurElement);
    onTrustedClick(regionBtn, callbacks.onBlurRegion);
    onTrustedClick(selectionBtn, callbacks.onBlurSelection);
    onTrustedClick(scanBtn, callbacks.onScanNow);
    onTrustedClick(profileBtn, callbacks.onNextProfile);
    onTrustedClick(clearBtn, callbacks.onRemoveAll);
    onTrustedClick(closeBtn, callbacks.onClose);

    bar.append(countSpan, toggle, elementBtn, regionBtn, selectionBtn, scanBtn, profileBtn, clearBtn, closeBtn);
    wrap.append(bar, status);
    shadow.append(wrap);

    countEl = countSpan;
    toggleBtn = toggle;
    statusEl = status;
    return nextHost;
  };

  const paintCount = (): void => {
    if (countEl) countEl.textContent = `${count} ${count === 1 ? 'blur' : 'blurs'}`;
  };

  const paintToggle = (): void => {
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', autoDetect ? 'true' : 'false');
    if (toggleBtn.style.cssText) {
      toggleBtn.style.cssText = `${INLINE_BTN};${autoDetect ? INLINE_TOGGLE_ON : ''}`;
    }
  };

  const paintStatus = (): void => {
    if (!statusEl) return;
    if (statusMessage) {
      statusEl.textContent = statusMessage;
      statusEl.hidden = false;
      if (statusEl.style.cssText) statusEl.style.cssText = INLINE_STATUS;
    } else {
      statusEl.textContent = '';
      statusEl.hidden = true;
      if (statusEl.style.cssText) statusEl.style.cssText = `${INLINE_STATUS};display:none`;
    }
  };

  const show = (): void => {
    if (host?.isConnected) return;
    host = build();
    document.documentElement.appendChild(host);
    paintCount();
    paintToggle();
    paintStatus();
  };

  const hide = (): void => {
    if (statusTimer !== undefined) {
      window.clearTimeout(statusTimer);
      statusTimer = undefined;
    }
    if (host) host.remove();
    host = null;
    countEl = null;
    toggleBtn = null;
    statusEl = null;
  };

  const setCount = (value: number): void => {
    count = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    paintCount();
  };

  const setAutoDetect = (enabled: boolean): void => {
    autoDetect = enabled;
    paintToggle();
  };

  const setStatus = (message: string): void => {
    statusMessage = message;
    if (statusTimer !== undefined) {
      window.clearTimeout(statusTimer);
      statusTimer = undefined;
    }
    paintStatus();
    if (message) {
      statusTimer = window.setTimeout(() => {
        statusTimer = undefined;
        statusMessage = '';
        paintStatus();
      }, STATUS_CLEAR_MS);
    }
  };

  return {
    show,
    hide,
    isOpen: () => host !== null && host.isConnected,
    setCount,
    setAutoDetect,
    setStatus,
  };
}
