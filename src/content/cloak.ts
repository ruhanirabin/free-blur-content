// SPDX-License-Identifier: AGPL-3.0-or-later
const CLOAK_CLASS = 'fbc-cloak';
const STYLE_ID = 'fbc-cloak-style';
const CLOAK_CSS = 'html.fbc-cloak{opacity:0 !important}';

// Upper bound for how long the page may stay hidden if anything below fails to release the cloak.
export const CLOAK_FAILSAFE_MS = 3000;

let failsafeTimer: number | undefined;

export function cloakDocument(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!root) return;
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CLOAK_CSS;
    root.appendChild(style);
  }
  root.classList.add(CLOAK_CLASS);
  if (failsafeTimer === undefined && typeof window !== 'undefined') {
    failsafeTimer = window.setTimeout(uncloakDocument, CLOAK_FAILSAFE_MS);
  }
}

export function uncloakDocument(): void {
  if (failsafeTimer !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(failsafeTimer);
    failsafeTimer = undefined;
  }
  if (typeof document === 'undefined') return;
  document.documentElement?.classList.remove(CLOAK_CLASS);
  document.getElementById(STYLE_ID)?.remove();
}

export function cloakActive(): boolean {
  return typeof document !== 'undefined' && document.documentElement?.classList.contains(CLOAK_CLASS) === true;
}
