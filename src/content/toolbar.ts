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

const ICONS: Record<string, string> = {
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  element: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>',
  region:
    '<path d="M6.13 1L6 16a2 2 0 0 0 2 2h15"/><path d="M1 6.13L16 6a2 2 0 0 1 2 2v15"/>',
  selection:
    '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
  scan: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  profile:
    '<polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/>',
  trash:
    '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  close:
    '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
};

const ICON_ATTRS =
  'viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="icon"';

let iconCache: Map<string, Element> | null = null;

function iconElement(name: string): Element {
  if (!iconCache) {
    const cache = new Map<string, Element>();
    const markup = Object.entries(ICONS)
      .map(([key, body]) => `<svg ${ICON_ATTRS} data-icon="${key}">${body}</svg>`)
      .join('');
    const parsed = new DOMParser().parseFromString(markup, 'text/html');
    for (const el of parsed.body.querySelectorAll('svg[data-icon]')) {
      cache.set(el.getAttribute('data-icon') ?? '', el);
    }
    iconCache = cache;
  }
  const source = iconCache.get(name) ?? iconCache.values().next().value;
  if (!source) return document.createElement('span');
  return document.importNode(source, true);
}

const SHEET_CSS = [
  ':host{all:initial;position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483647;width:max-content;max-width:96vw}',
  '.wrap{display:flex;flex-direction:column;align-items:center;gap:8px;font:500 12px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#f4f4f5}',
  '.bar{display:flex;align-items:center;gap:2px;flex-wrap:wrap;justify-content:center;padding:5px;border-radius:14px;border:1px solid rgba(255,255,255,0.12);background:rgba(24,24,27,0.97);box-shadow:0 1px 2px rgba(0,0,0,0.3),0 8px 28px rgba(0,0,0,0.45)}',
  '.count{display:inline-flex;align-items:center;gap:6px;margin:0 4px 0 6px;padding:4px 4px;font-variant-numeric:tabular-nums;white-space:nowrap;color:#d4d4d8}',
  '.count .dot{width:7px;height:7px;border-radius:50%;background:#71717a}',
  '.count[data-has-blurs="true"] .dot{background:#34d399;box-shadow:0 0 0 3px rgba(52,211,153,0.18)}',
  '.sep{width:1px;height:20px;margin:0 3px;background:rgba(255,255,255,0.12)}',
  '.btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;appearance:none;margin:0;padding:7px 8px;min-width:32px;min-height:32px;border:1px solid transparent;border-radius:9px;background:transparent;color:#d4d4d8;font:inherit;cursor:pointer;white-space:nowrap;transition:background 120ms ease,color 120ms ease,border-color 120ms ease}',
  '.btn .icon{flex:none;opacity:0.9}',
  '.btn:hover:not(:disabled){background:rgba(255,255,255,0.1);color:#fafafa}',
  '.btn:hover:not(:disabled) .icon,.btn:focus-visible .icon{opacity:1}',
  '.btn:active:not(:disabled){background:rgba(255,255,255,0.16)}',
  '.btn:disabled{opacity:0.4;cursor:not-allowed}',
  '.btn:focus-visible{outline:2px solid #7dd3fc;outline-offset:1px}',
  '.btn.toggle{padding:7px 10px}',
  '.btn.toggle[aria-pressed="true"]{background:rgba(34,197,94,0.16);border-color:rgba(34,197,94,0.55);color:#bbf7d0}',
  '.btn.toggle[aria-pressed="true"] .icon{opacity:1}',
  '.btn.danger:hover:not(:disabled){background:rgba(239,68,68,0.18);border-color:rgba(239,68,68,0.55);color:#fecaca}',
  '.btn.close{margin-left:2px}',
  '.tip{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translate(-50%,2px);display:flex;align-items:center;gap:6px;padding:5px 9px;border-radius:7px;background:#0b0b0d;border:1px solid rgba(255,255,255,0.14);color:#f4f4f5;font:500 11px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.45);opacity:0;pointer-events:none;transition:opacity 120ms ease,transform 120ms ease;z-index:1}',
  '.btn:hover:not(:disabled) .tip,.btn:focus-visible .tip{opacity:1;transform:translate(-50%,0)}',
  '.tip kbd{padding:1px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#a1a1aa;font:500 10px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace}',
  '.status{margin:0;max-width:min(420px,92vw);padding:6px 12px;border-radius:9px;border:1px solid rgba(255,255,255,0.12);background:rgba(24,24,27,0.97);color:#e4e4e7;font:400 11px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,0.4)}',
  '.status[hidden]{display:none}',
  '@media (prefers-reduced-motion:reduce){.btn,.tip{transition:none}}',
].join('');

const INLINE_BASE = 'appearance:none;margin:0;border:1px solid transparent;background:transparent;color:#d4d4d8;font:500 12px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;white-space:nowrap';
const INLINE_BTN = `${INLINE_BASE};display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 8px;min-width:32px;min-height:32px;border-radius:9px`;
const INLINE_TOGGLE = `${INLINE_BTN};padding:7px 10px`;
const INLINE_TOGGLE_ON = 'background:rgba(34,197,94,0.16);border-color:rgba(34,197,94,0.55);color:#bbf7d0';
const INLINE_CLOSE = `${INLINE_BTN};margin-left:2px`;
const INLINE_STATUS = 'margin:0;max-width:min(420px,92vw);padding:6px 12px;border-radius:9px;border:1px solid rgba(255,255,255,0.12);background:rgba(24,24,27,0.97);color:#e4e4e7;font:400 11px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,0.4)';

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
  let toggleLabel: HTMLSpanElement | null = null;
  let statusEl: HTMLParagraphElement | null = null;
  let statusTimer: number | undefined;
  let count = 0;
  let autoDetect = false;
  let statusMessage = '';

  const applyInline = (el: HTMLElement, css: string): void => {
    el.style.cssText = css;
  };

  const buildTip = (text: string, shortcut: string): HTMLSpanElement => {
    const tip = document.createElement('span');
    tip.className = 'tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.textContent = text;
    if (shortcut) {
      const key = document.createElement('kbd');
      key.textContent = shortcut;
      tip.append(key);
    }
    return tip;
  };

  const build = (): HTMLElement => {
    const nextHost = document.createElement(HOST_TAG);
    nextHost.style.position = 'fixed';
    nextHost.style.left = '50%';
    nextHost.style.bottom = '12px';
    nextHost.style.transform = 'translateX(-50%)';
    nextHost.style.zIndex = '2147483647';
    nextHost.style.width = 'max-content';
    nextHost.style.maxWidth = '96vw';
    const shadow = nextHost.attachShadow({ mode: 'open' });
    const useInline = !adoptSheet(shadow);

    const wrap = document.createElement('div');
    wrap.className = 'wrap';

    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Free Blur Content toolbar');

    const countSpan = document.createElement('span');
    countSpan.className = 'count';
    countSpan.setAttribute('aria-live', 'polite');
    const dot = document.createElement('span');
    dot.className = 'dot';
    const countText = document.createElement('span');
    countSpan.append(dot, countText);

    const separator = document.createElement('span');
    separator.className = 'sep';
    separator.setAttribute('aria-hidden', 'true');

    const makeButton = (
      iconName: string,
      label: string,
      action: string,
      tooltip: string,
      shortcut: string,
      inlineCss: string,
      extraClass = '',
    ): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = extraClass ? `btn ${extraClass}` : 'btn';
      button.dataset.action = action;
      button.setAttribute('aria-label', tooltip);
      if (useInline) applyInline(button, inlineCss);
      button.append(iconElement(iconName));
      if (label) {
        const text = document.createElement('span');
        text.textContent = label;
        if (action === 'toggle') toggleLabel = text;
        button.append(text);
      }
      button.append(buildTip(tooltip, shortcut));
      return button;
    };

    const toggle = makeButton(
      'eye',
      'Auto-detect',
      'toggle',
      'Toggle auto-detect for this site',
      '',
      INLINE_TOGGLE,
      'toggle',
    );
    toggle.setAttribute('aria-pressed', 'false');

    const elementBtn = makeButton('element', 'Element', 'element', 'Blur an element', '', INLINE_BTN);
    const regionBtn = makeButton('region', 'Region', 'region', 'Blur a region', '', INLINE_BTN);
    const selectionBtn = makeButton('selection', 'Selection', 'selection', 'Blur the selection', 'Alt+Shift+B', INLINE_BTN);
    const scanBtn = makeButton('scan', '', 'scan', 'Scan the page now', '', INLINE_BTN);
    const profileBtn = makeButton('profile', '', 'profile', 'Apply the next profile', 'Alt+Shift+P', INLINE_BTN);
    const clearBtn = makeButton('trash', '', 'clear', 'Remove all blur on this page', '', INLINE_BTN, 'danger');
    const closeBtn = makeButton('close', '', 'close', 'Close the toolbar', '', INLINE_CLOSE, 'close');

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

    bar.append(countSpan, separator, toggle, elementBtn, regionBtn, selectionBtn, scanBtn, profileBtn, clearBtn, closeBtn);

    const status = document.createElement('p');
    status.className = 'status';
    status.setAttribute('role', 'status');
    status.hidden = true;
    if (useInline) applyInline(status, `${INLINE_STATUS};display:none`);

    wrap.append(bar, status);
    shadow.append(wrap);

    countEl = countSpan;
    toggleBtn = toggle;
    statusEl = status;
    return nextHost;
  };

  const paintCount = (): void => {
    if (!countEl) return;
    countEl.dataset.hasBlurs = count > 0 ? 'true' : 'false';
    const text = countEl.querySelector('span:last-child');
    if (text) text.textContent = `${count} ${count === 1 ? 'blur' : 'blurs'}`;
  };

  const paintToggle = (): void => {
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', autoDetect ? 'true' : 'false');
    if (toggleLabel) toggleLabel.textContent = autoDetect ? 'Scanning' : 'Auto-detect';
    if (toggleBtn.style.cssText) {
      toggleBtn.style.cssText = autoDetect ? `${INLINE_TOGGLE_ON}` : INLINE_TOGGLE;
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
    toggleLabel = null;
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
