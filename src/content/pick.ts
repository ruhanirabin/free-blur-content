// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Rect } from '../shared/types';
import { selectorFor, fingerprintOf } from './dom';

export interface PickResult {
  kind: 'element' | 'region';
  selector?: string;
  fingerprint?: string;
  rect?: Rect;
}

const PICK_TIMEOUT_MS = 60_000;

export function startPick(mode: 'element' | 'region', onDone: (result: PickResult | null) => void): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'fbc-pick-overlay';
  overlay.style.position = 'fixed';
  overlay.style.inset = '0';
  overlay.style.zIndex = '2147483647';
  overlay.style.cursor = 'crosshair';
  overlay.style.background = 'transparent';
  overlay.style.pointerEvents = 'auto';

  const highlight = document.createElement('div');
  highlight.style.position = 'fixed';
  highlight.style.pointerEvents = 'none';
  highlight.style.border = '2px solid #e5484d';
  highlight.style.background = 'rgba(229, 72, 77, 0.15)';
  highlight.style.zIndex = '2147483647';
  highlight.style.display = 'none';

  const host = document.documentElement;
  overlay.appendChild(highlight);
  const toolbar = host.querySelector('fbc-toolbar');
  if (toolbar) host.insertBefore(overlay, toolbar);
  else host.appendChild(overlay);

  let finished = false;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let timer: number | undefined;

  const cleanup = (): void => {
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timer = undefined;
    }
    overlay.remove();
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.removeEventListener('pointercancel', resetDrag);
    window.removeEventListener('blur', resetDrag);
    window.removeEventListener('pagehide', onPageHide);
  };

  const finish = (result: PickResult | null): void => {
    if (finished) return;
    finished = true;
    cleanup();
    onDone(result);
  };

  const resetDrag = (): void => {
    dragging = false;
    highlight.style.display = 'none';
  };

  const onPageHide = (): void => {
    finish(null);
  };

  const isOverlayNode = (node: EventTarget | null): boolean =>
    node instanceof Node && overlay.contains(node);

  const elementAt = (x: number, y: number): Element | null => {
    const stack = document.elementsFromPoint(x, y);
    for (const el of stack) {
      if (isOverlayNode(el)) continue;
      return el;
    }
    return null;
  };

  const moveHighlightToRect = (left: number, top: number, width: number, height: number): void => {
    highlight.style.display = 'block';
    highlight.style.left = `${left}px`;
    highlight.style.top = `${top}px`;
    highlight.style.width = `${width}px`;
    highlight.style.height = `${height}px`;
  };

  const onMouseMove = (event: MouseEvent): void => {
    event.preventDefault();
    if (mode === 'element') {
      const target = elementAt(event.clientX, event.clientY);
      if (target) {
        const rect = target.getBoundingClientRect();
        moveHighlightToRect(rect.left, rect.top, rect.width, rect.height);
      }
      return;
    }
    if (dragging) {
      const left = Math.min(startX, event.clientX);
      const top = Math.min(startY, event.clientY);
      moveHighlightToRect(left, top, Math.abs(event.clientX - startX), Math.abs(event.clientY - startY));
    }
  };

  const onMouseDown = (event: MouseEvent): void => {
    if (mode !== 'region') return;
    event.preventDefault();
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
  };

  const onMouseUp = (event: MouseEvent): void => {
    if (mode !== 'region' || !dragging) return;
    event.preventDefault();
    dragging = false;
    const x = Math.min(startX, event.clientX) + window.scrollX;
    const y = Math.min(startY, event.clientY) + window.scrollY;
    const width = Math.abs(event.clientX - startX);
    const height = Math.abs(event.clientY - startY);
    if (width < 2 || height < 2) {
      finish(null);
      return;
    }
    const docWidth = Math.max(document.documentElement.scrollWidth, window.innerWidth);
    const docHeight = Math.max(document.documentElement.scrollHeight, window.innerHeight);
    const rect: Rect = {
      x: Math.max(0, Math.min(x, docWidth)),
      y: Math.max(0, Math.min(y, docHeight)),
      width: Math.min(width, docWidth),
      height: Math.min(height, docHeight),
    };
    finish({ kind: 'region', rect });
  };

  const onClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    if (mode !== 'element') return;
    const target = elementAt(event.clientX, event.clientY);
    if (!target) {
      finish(null);
      return;
    }
    finish({
      kind: 'element',
      selector: selectorFor(target),
      fingerprint: fingerprintOf(target.textContent ?? ''),
    });
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    }
  };

  timer = window.setTimeout(() => finish(null), PICK_TIMEOUT_MS);
  overlay.addEventListener('pointercancel', resetDrag);
  window.addEventListener('blur', resetDrag);
  window.addEventListener('pagehide', onPageHide);
  overlay.addEventListener('mousemove', onMouseMove);
  overlay.addEventListener('mousedown', onMouseDown);
  overlay.addEventListener('mouseup', onMouseUp);
  overlay.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKeyDown, true);

  return () => finish(null);
}
