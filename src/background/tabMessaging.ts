// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Message } from '../shared/messages';

export const UNREACHABLE_PAGE_ERROR = 'Could not reach the page. Reload the page and try again.';

const RESTRICTED_HOSTS = new Set(['chromewebstore.google.com']);

export interface ActiveTabContext {
  tabId: number;
  origin: string;
  url: string;
}

export function originOf(url: string | undefined): string {
  if (!url) throw new Error('This tab has no URL.');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('This tab has an invalid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Free Blur Content cannot run on this page. Open a regular website and try again.');
  }
  if (RESTRICTED_HOSTS.has(parsed.hostname) || (parsed.hostname === 'chrome.google.com' && parsed.pathname.startsWith('/webstore'))) {
    throw new Error('Free Blur Content cannot run on the Chrome Web Store. Open a regular website and try again.');
  }
  return parsed.origin;
}

export async function getActiveTabContext(): Promise<ActiveTabContext> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || tab.id === undefined) throw new Error('No active tab found.');
  return { tabId: tab.id, origin: originOf(tab.url), url: tab.url ?? '' };
}

async function assertUsableTab(tabId: number): Promise<chrome.tabs.Tab> {
  const tab = await chrome.tabs.get(tabId);
  originOf(tab?.url);
  if (tab.discarded) throw new Error('This tab is discarded. Reload the tab and try again.');
  return tab;
}

async function injectContent(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({ target: { tabId, allFrames: false }, files: ['content.js'] });
}

async function sendWithRetry(tabId: number, message: Message, frameId?: number): Promise<unknown> {
  const options = frameId === undefined ? undefined : { frameId };
  try {
    return await chrome.tabs.sendMessage(tabId, message, options);
  } catch {
    await injectContent(tabId);
    return chrome.tabs.sendMessage(tabId, message, options);
  }
}

export async function ensureContent(tabId: number): Promise<unknown> {
  await assertUsableTab(tabId);
  return sendWithRetry(tabId, { type: 'scan:run' }, 0);
}

export async function sendToTab(tabId: number, message: Message, frameId?: number): Promise<unknown> {
  return sendWithRetry(tabId, message, frameId);
}

export function unwrapTabResponse(raw: unknown): unknown {
  if (raw !== null && typeof raw === 'object' && 'ok' in raw) {
    const envelope = raw as { ok: unknown; data?: unknown; error?: unknown };
    if (envelope.ok === true) return envelope.data;
    throw new Error(typeof envelope.error === 'string' ? envelope.error : 'Content script reported an error.');
  }
  return raw;
}

export function asScanResult(raw: unknown): { applied: number; skipped: number } {
  const value = unwrapTabResponse(raw);
  if (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { applied?: unknown }).applied === 'number' &&
    typeof (value as { skipped?: unknown }).skipped === 'number'
  ) {
    const { applied, skipped } = value as { applied: number; skipped: number };
    return { applied, skipped };
  }
  throw new Error('Invalid scan:run response from the content script.');
}

export async function broadcastToTab(tabId: number, message: Message): Promise<unknown> {
  await assertUsableTab(tabId);
  try {
    return await sendWithRetry(tabId, message);
  } catch {
    return undefined;
  }
}
