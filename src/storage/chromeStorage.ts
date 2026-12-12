// SPDX-License-Identifier: AGPL-3.0-or-later
export async function get<T>(key: string): Promise<T | undefined> {
  const result = await chrome.storage.local.get(key);
  return result[key] as T | undefined;
}

export async function set(items: Record<string, unknown>): Promise<void> {
  await chrome.storage.local.set(items);
}
