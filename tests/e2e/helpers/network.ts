// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BrowserContext } from '@playwright/test';

export function isAllowedRequest(url: string, extensionId: string, fixtureOrigin: string): boolean {
  if (url === 'about:blank') return true;
  if (url.startsWith(`chrome-extension://${extensionId}/`)) return true;
  try {
    return new URL(url).origin === fixtureOrigin;
  } catch {
    return false;
  }
}

export class NetworkRecorder {
  private readonly urls: string[] = [];

  attach(context: BrowserContext): void {
    context.on('request', (request) => {
      this.urls.push(request.url());
    });
  }

  total(): number {
    return this.urls.length;
  }

  clear(): void {
    this.urls.length = 0;
  }

  disallowed(extensionId: string, fixtureOrigin: string): string[] {
    return this.urls.filter((url) => !isAllowedRequest(url, extensionId, fixtureOrigin));
  }
}
