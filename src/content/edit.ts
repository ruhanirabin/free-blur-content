// SPDX-License-Identifier: AGPL-3.0-or-later
import { RENDERED_BLUR_SELECTOR, renderedBlurId } from './dom';

export interface EditLayerCallbacks {
  onRemove: (id: string) => void;
}

export interface EditLayerHandle {
  start: () => void;
  stop: () => void;
  refresh: () => void;
  active: () => boolean;
}

const HOST_TAG = 'fbc-edit-layer';
const REFRESH_INTERVAL_MS = 500;
const SHEET_CSS = [
  ':host{all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none}',
  '.box{position:absolute;top:0;left:0;border:2px dashed #fbbf24;border-radius:4px;box-sizing:border-box;pointer-events:none}',
  '.remove{position:absolute;top:-11px;right:-11px;width:22px;height:22px;border-radius:9999px;border:1px solid rgba(0,0,0,0.45);background:#f59e0b;color:#1c1917;font:700 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer;pointer-events:auto;padding:0;display:flex;align-items:center;justify-content:center}',
  '.remove:hover{background:#fbbf24}',
  '.remove:focus-visible{outline:2px solid #ffffff;outline-offset:1px}',
].join('');
const INLINE_HOST = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none';
const INLINE_BOX = 'position:absolute;top:0;left:0;border:2px dashed #fbbf24;border-radius:4px;box-sizing:border-box;pointer-events:none';
const INLINE_REMOVE = 'position:absolute;top:-11px;right:-11px;width:22px;height:22px;border-radius:9999px;border:1px solid rgba(0,0,0,0.45);background:#f59e0b;color:#1c1917;font:700 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer;pointer-events:auto;padding:0;display:flex;align-items:center;justify-content:center';

interface Target {
  el: Element;
  id: string;
}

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

function collectTargets(): Target[] {
  const out: Target[] = [];
  document.querySelectorAll(RENDERED_BLUR_SELECTOR).forEach((el) => {
    const id = renderedBlurId(el);
    if (id) out.push({ el, id });
  });
  return out;
}

export function createEditLayer(callbacks: EditLayerCallbacks): EditLayerHandle {
  let host: HTMLElement | null = null;
  let shadow: ShadowRoot | null = null;
  let useInline = false;
  let running = false;
  let rafId: number | null = null;
  let intervalId: number | undefined;
  const boxes = new Map<Element, HTMLDivElement>();

  const ensureHost = (): ShadowRoot => {
    if (host && shadow && host.isConnected) return shadow;
    const nextHost = document.createElement(HOST_TAG);
    nextHost.style.cssText = INLINE_HOST;
    const nextShadow = nextHost.attachShadow({ mode: 'open' });
    useInline = !adoptSheet(nextShadow);
    document.documentElement.appendChild(nextHost);
    host = nextHost;
    shadow = nextShadow;
    return nextShadow;
  };

  const createBox = (root: ShadowRoot, id: string): HTMLDivElement => {
    const box = document.createElement('div');
    box.className = 'box';
    if (useInline) box.style.cssText = INLINE_BOX;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '×';
    remove.dataset.id = id;
    remove.setAttribute('aria-label', 'Remove blur');
    if (useInline) remove.style.cssText = INLINE_REMOVE;
    remove.addEventListener('click', (event) => {
      if (!event.isTrusted) return;
      event.preventDefault();
      event.stopPropagation();
      callbacks.onRemove(remove.dataset.id ?? '');
    });
    box.appendChild(remove);
    root.appendChild(box);
    return box;
  };

  const render = (): void => {
    if (!running) return;
    const root = ensureHost();
    const positioned = collectTargets().map((target) => ({
      ...target,
      rect: target.el.getBoundingClientRect(),
    }));
    const seen = new Set<Element>();
    for (const { el, id, rect } of positioned) {
      if (rect.width <= 0 && rect.height <= 0) continue;
      seen.add(el);
      let box = boxes.get(el);
      if (!box) {
        box = createBox(root, id);
        boxes.set(el, box);
      } else {
        const remove = box.firstElementChild as HTMLButtonElement | null;
        if (remove && remove.dataset.id !== id) remove.dataset.id = id;
      }
      const transform = `translate(${Math.round(rect.left)}px, ${Math.round(rect.top)}px)`;
      const width = `${Math.round(rect.width)}px`;
      const height = `${Math.round(rect.height)}px`;
      if (box.style.transform !== transform) box.style.transform = transform;
      if (box.style.width !== width) box.style.width = width;
      if (box.style.height !== height) box.style.height = height;
    }
    for (const [el, box] of [...boxes]) {
      if (!seen.has(el) || !el.isConnected) {
        box.remove();
        boxes.delete(el);
      }
    }
  };

  const scheduleRender = (): void => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      render();
    });
  };

  const onScroll = (): void => {
    scheduleRender();
  };

  const onResize = (): void => {
    scheduleRender();
  };

  const onVisibility = (): void => {
    if (!document.hidden) render();
  };

  const start = (): void => {
    if (running) {
      render();
      return;
    }
    running = true;
    ensureHost();
    render();
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    intervalId = window.setInterval(() => {
      if (!document.hidden) render();
    }, REFRESH_INTERVAL_MS);
  };

  const stop = (): void => {
    running = false;
    window.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (intervalId !== undefined) {
      window.clearInterval(intervalId);
      intervalId = undefined;
    }
    boxes.clear();
    if (host) host.remove();
    host = null;
    shadow = null;
  };

  return {
    start,
    stop,
    refresh: render,
    active: () => running,
  };
}
