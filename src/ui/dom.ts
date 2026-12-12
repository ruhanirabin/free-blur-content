// SPDX-License-Identifier: AGPL-3.0-or-later
export function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element: #${id}`);
  return el as T;
}

export type StatusKind = 'info' | 'success' | 'error';

export function setStatus(el: HTMLElement, text: string, kind: StatusKind = 'info'): void {
  el.textContent = text;
  el.dataset.kind = kind;
}
