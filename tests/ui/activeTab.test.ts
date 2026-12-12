// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, afterEach, vi } from 'vitest';
import { getActiveTabOrigin } from '../../src/ui/activeTab';

function stubTabs(url: string | undefined): void {
  vi.stubGlobal('chrome', {
    tabs: {
      query: vi.fn().mockResolvedValue(url === undefined ? [] : [{ url }]),
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getActiveTabOrigin', () => {
  it('returns the origin for an https tab', async () => {
    stubTabs('https://example.com/some/path?q=1');
    await expect(getActiveTabOrigin()).resolves.toBe('https://example.com');
  });

  it('returns the origin for an http tab with a port', async () => {
    stubTabs('http://localhost:8080/page');
    await expect(getActiveTabOrigin()).resolves.toBe('http://localhost:8080');
  });

  it('returns null for chrome:// pages', async () => {
    stubTabs('chrome://extensions');
    await expect(getActiveTabOrigin()).resolves.toBeNull();
  });

  it('returns null for chrome-extension:// pages', async () => {
    stubTabs('chrome-extension://abc123/popup.html');
    await expect(getActiveTabOrigin()).resolves.toBeNull();
  });

  it('returns null when there is no active tab', async () => {
    stubTabs(undefined);
    await expect(getActiveTabOrigin()).resolves.toBeNull();
  });

  it('returns null when the url is not parseable', async () => {
    stubTabs('not a url');
    await expect(getActiveTabOrigin()).resolves.toBeNull();
  });
});
