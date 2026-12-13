// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Category } from '../shared/types';

export const RENDERED_BLUR_SELECTOR = '[data-fbc],[data-fbc-element],[data-fbc-auto-control],.fbc-region';

export const FNV_OFFSET = 0x811c9dc5;
export const FNV_PRIME = 0x01000193;

export function collapseWhitespace(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

export function fnv1a(input: string): string {
  let hash = FNV_OFFSET;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function fingerprintOf(text: string): string {
  return fnv1a(collapseWhitespace(text).slice(0, 200));
}

export function selectorFor(el: Element): string {
  const segments: string[] = [];
  let current: Element | null = el;
  while (current) {
    const tag = current.tagName.toLowerCase();
    if (tag === 'html') {
      segments.unshift('html');
      break;
    }
    const parent: Element | null = current.parentElement;
    if (!parent) {
      segments.unshift(tag);
      break;
    }
    let index = 1;
    let sibling = current.previousElementSibling;
    while (sibling) {
      if (sibling.tagName === current.tagName) index += 1;
      sibling = sibling.previousElementSibling;
    }
    segments.unshift(`${tag}:nth-of-type(${index})`);
    current = parent;
  }
  return segments.join('>');
}

export const SKIP_SELECTOR =
  'script,style,noscript,textarea,input,select,option,svg,[contenteditable]:not([contenteditable="false"]),[data-fbc],fbc-overlay';

export function isInSkipZone(node: Node): boolean {
  const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
  return !!el && !!el.closest(SKIP_SELECTOR);
}

export function collectTextNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      if (isInSkipZone(node)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const out: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    out.push(current as Text);
    current = walker.nextNode();
  }
  return out;
}

export interface WrapOptions {
  kind: string;
  id: string;
  style: string;
  strength: number;
  category?: Category;
}

export function clampStrength(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 5;
  return Math.min(10, Math.max(1, Math.round(n)));
}

export function wrapRange(node: Text, start: number, end: number, opts: WrapOptions): HTMLSpanElement | null {
  if (start < 0 || end > node.data.length || start >= end) return null;
  if (end < node.data.length) node.splitText(end);
  const mid = node.splitText(start);
  const parent = mid.parentNode;
  if (!parent) return null;
  const span = document.createElement('span');
  span.className = 'fbc-blur';
  span.dataset.fbc = opts.kind;
  span.dataset.fbcId = opts.id;
  span.dataset.fbcStyle = opts.style;
  span.style.setProperty('--fbc-strength', `${clampStrength(opts.strength) * 1.5}px`);
  if (opts.category) span.dataset.fbcCategory = opts.category;
  parent.insertBefore(span, mid);
  span.appendChild(mid);
  return span;
}

export function unwrapElement(span: Element): void {
  const parent = span.parentNode;
  if (!parent) return;
  while (span.firstChild) {
    parent.insertBefore(span.firstChild, span);
  }
  parent.removeChild(span);
  parent.normalize();
}

export function unwrapAll(spans: Iterable<Element>): void {
  const parents = new Set<Node>();
  const ordered = [...spans].reverse();
  for (const span of ordered) {
    const parent = span.parentNode;
    if (!parent) continue;
    parents.add(parent);
    while (span.firstChild) {
      parent.insertBefore(span.firstChild, span);
    }
    parent.removeChild(span);
  }
  for (const parent of parents) {
    if (!parent.isConnected) continue;
    parent.normalize();
  }
}

export function unwrapAllWithin(root: ParentNode): void {
  unwrapAll(root.querySelectorAll('[data-fbc]'));
}

export function renderedBlurId(element: Element): string | null {
  if (element.hasAttribute('data-fbc')) return element.getAttribute('data-fbc-id');
  if (element.hasAttribute('data-fbc-element')) return element.getAttribute('data-fbc-element');
  if (element.classList.contains('fbc-region')) return element.getAttribute('data-fbc-id');
  return null;
}

export function countRenderedBlurs(root: ParentNode = document): number {
  return root.querySelectorAll(RENDERED_BLUR_SELECTOR).length;
}
