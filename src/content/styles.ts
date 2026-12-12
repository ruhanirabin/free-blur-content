// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BlurStyle } from '../shared/types';
import { clampStrength } from './dom';

const SHEET_CSS = `
.fbc-blur { border-radius: 2px; }
.fbc-blur[data-fbc-style="blur"] { filter: blur(var(--fbc-strength, 7.5px)); }
.fbc-blur[data-fbc-style="redact"] { color: transparent; background-color: currentColor; border-radius: 2px; }
.fbc-blur[data-fbc-style="transparent"] { color: transparent; }
.fbc-region { position: absolute; pointer-events: none; border-radius: 4px; background: rgba(64, 64, 64, 0.35); backdrop-filter: blur(var(--fbc-region-strength, 7.5px)); -webkit-backdrop-filter: blur(var(--fbc-region-strength, 7.5px)); }
.fbc-overlay { position: absolute; top: 0; left: 0; width: 0; height: 0; overflow: visible; z-index: 2147483647; pointer-events: none; }
`;

let sheet: CSSStyleSheet | null = null;

interface OriginalStyle {
  attribute: string | null;
  cssText: string;
}

const originalStyle = new WeakMap<HTMLElement, OriginalStyle>();
const appliedProps = new WeakMap<HTMLElement, Set<string>>();

export function rememberStyleAttribute(el: HTMLElement): void {
  if (!originalStyle.has(el)) {
    originalStyle.set(el, { attribute: el.getAttribute('style'), cssText: el.style.cssText });
  }
}

function adoptedSheetsAvailable(): boolean {
  return (
    typeof CSSStyleSheet !== 'undefined' &&
    'replaceSync' in CSSStyleSheet.prototype &&
    Array.isArray(document.adoptedStyleSheets)
  );
}

export function ensureStyles(): void {
  if (!adoptedSheetsAvailable()) return;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(SHEET_CSS);
  }
  if (!document.adoptedStyleSheets.includes(sheet)) {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
}

export function stylesViaAdopted(): boolean {
  return adoptedSheetsAvailable();
}

function propertyMatches(el: HTMLElement, property: string, value: string): boolean {
  return el.style.getPropertyValue(property).trim().toLowerCase() === value.toLowerCase();
}

export function applyElementVisual(el: HTMLElement, style: BlurStyle, strength: number): void {
  const s = clampStrength(strength);
  const props = appliedProps.get(el) ?? new Set<string>();
  const setIfDifferent = (property: string, value: string): void => {
    if (propertyMatches(el, property, value)) return;
    el.style.setProperty(property, value);
    props.add(property);
  };
  if (style === 'blur') {
    setIfDifferent('filter', `blur(${s * 1.5}px)`);
  } else if (style === 'redact') {
    setIfDifferent('color', 'transparent');
    setIfDifferent('background-color', 'currentColor');
    setIfDifferent('border-radius', '2px');
  } else {
    setIfDifferent('color', 'transparent');
  }
  appliedProps.set(el, props);
}

export function applySpanVisual(span: HTMLElement, style: BlurStyle, strength: number): void {
  const s = clampStrength(strength);
  span.dataset.fbcStyle = style;
  span.style.setProperty('--fbc-strength', `${s * 1.5}px`);
  if (stylesViaAdopted()) return;
  if (style === 'blur') {
    span.style.filter = `blur(${s * 1.5}px)`;
    span.style.color = '';
    span.style.backgroundColor = '';
    span.style.borderRadius = '';
  } else if (style === 'redact') {
    span.style.filter = '';
    span.style.color = 'transparent';
    span.style.backgroundColor = 'currentColor';
    span.style.borderRadius = '2px';
  } else {
    span.style.filter = '';
    span.style.color = 'transparent';
    span.style.backgroundColor = '';
    span.style.borderRadius = '';
  }
}

export function clearElementVisual(el: HTMLElement): void {
  const props = appliedProps.get(el);
  appliedProps.delete(el);
  if (props) {
    for (const property of props) el.style.removeProperty(property);
  } else {
    el.style.removeProperty('filter');
    el.style.removeProperty('color');
    el.style.removeProperty('background-color');
    el.style.removeProperty('border-radius');
  }
  const original = originalStyle.get(el);
  originalStyle.delete(el);
  if (!original) return;
  if (el.style.cssText === original.cssText) {
    if (original.attribute === null) {
      if (el.hasAttribute('style')) el.removeAttribute('style');
    } else {
      el.setAttribute('style', original.attribute);
    }
    return;
  }
  if (original.attribute === null && el.style.length === 0 && el.hasAttribute('style')) {
    el.removeAttribute('style');
  }
}
