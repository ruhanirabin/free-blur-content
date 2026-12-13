// SPDX-License-Identifier: AGPL-3.0-or-later
import { chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApiResult } from '../../../src/shared/types';
import { DIST_DIR } from './paths';
import { NetworkRecorder } from './network';

type ServiceWorker = ReturnType<BrowserContext['serviceWorkers']>[number];

const HOST_ORIGINS = ['http://*/*', 'https://*/*'];
const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;

const LAUNCH_ARGS = [
  `--disable-extensions-except=${DIST_DIR}`,
  `--load-extension=${DIST_DIR}`,
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--auto-select-desktop-capture-source=Entire',
];

interface PermissionBucket {
  api?: string[];
  explicit_host?: string[];
  scriptable_host?: string[];
  manifest_permissions?: string[];
}

interface ExtensionPrefs {
  active_permissions?: PermissionBucket;
  granted_permissions?: PermissionBucket;
  [key: string]: unknown;
}

interface ProfilePreferences {
  extensions?: { settings?: Record<string, ExtensionPrefs> };
  [key: string]: unknown;
}

export function expectOk<T>(result: ApiResult<T>): T {
  if (!result.ok) throw new Error(`Message failed: ${result.error}`);
  return result.data;
}

function launch(userDataDir: string): Promise<BrowserContext> {
  const executablePath = process.env.FBC_BROWSER_PATH;
  return chromium.launchPersistentContext(userDataDir, {
    headless: true,
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    args: LAUNCH_ARGS,
  });
}

async function extensionIdOf(context: BrowserContext): Promise<string> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 30_000 }));
  const id = new URL(worker.url()).host;
  if (!EXTENSION_ID_PATTERN.test(id)) throw new Error(`Unexpected extension id: ${id}`);
  return id;
}

export function grantHostAccess(userDataDir: string, extensionId: string): void {
  const prefsPath = join(userDataDir, 'Default', 'Preferences');
  const prefs = JSON.parse(readFileSync(prefsPath, 'utf8')) as ProfilePreferences;
  const entry = prefs.extensions?.settings?.[extensionId];
  if (!entry) throw new Error(`No extension prefs entry for ${extensionId}`);
  for (const bucket of [entry.active_permissions, entry.granted_permissions]) {
    if (!bucket) throw new Error('Extension prefs are missing a permission bucket.');
    bucket.explicit_host = [...HOST_ORIGINS];
    bucket.scriptable_host = [...HOST_ORIGINS];
  }
  writeFileSync(prefsPath, JSON.stringify(prefs));
}

export class ExtensionSession {
  readonly network = new NetworkRecorder();
  private readonly opened: Page[] = [];

  private constructor(
    readonly context: BrowserContext,
    readonly extensionId: string,
    readonly fixtureOrigin: string,
    readonly control: Page,
    private readonly userDataDir: string,
  ) {}

  static async start(): Promise<ExtensionSession> {
    const port = process.env.FBC_FIXTURE_PORT;
    if (!port) throw new Error('FBC_FIXTURE_PORT is not set; the fixture server must run in globalSetup.');
    const userDataDir = mkdtempSync(join(tmpdir(), 'fbc-e2e-'));
    const bootstrap = await launch(userDataDir);
    const bootstrapId = await extensionIdOf(bootstrap);
    await bootstrap.close();
    grantHostAccess(userDataDir, bootstrapId);

    const context = await launch(userDataDir);
    const extensionId = await extensionIdOf(context);
    const control = await context.newPage();
    await control.goto(`chrome-extension://${extensionId}/popup.html`);
    const session = new ExtensionSession(context, extensionId, `http://127.0.0.1:${port}`, control, userDataDir);
    session.network.attach(context);
    const granted = await session.worker().then((sw) =>
      sw.evaluate(() => chrome.permissions.contains({ origins: ['http://*/*', 'https://*/*'] })),
    );
    if (!granted) throw new Error('Host permission pre-grant did not take effect.');
    return session;
  }

  async worker(): Promise<ServiceWorker> {
    const [existing] = this.context.serviceWorkers();
    if (existing) return existing;
    await this.control.evaluate(() => chrome.runtime.sendMessage({ type: 'settings:get' }));
    return this.context.waitForEvent('serviceworker', { timeout: 15_000 });
  }

  async open(path: string, initScript?: () => void): Promise<Page> {
    const page = await this.context.newPage();
    this.opened.push(page);
    if (initScript) await page.addInitScript(initScript);
    await page.goto(`${this.fixtureOrigin}/${path}`);
    await page.bringToFront();
    return page;
  }

  async send<T = unknown>(page: Page, message: object): Promise<ApiResult<T>> {
    await page.bringToFront();
    return this.control.evaluate((payload) => chrome.runtime.sendMessage(payload), message) as Promise<ApiResult<T>>;
  }

  async tabIdOf(page: Page): Promise<number> {
    const worker = await this.worker();
    const tabId = await worker.evaluate(async (target: string) => {
      const tabs = await chrome.tabs.query({});
      return tabs.find((tab) => tab.url === target)?.id ?? null;
    }, page.url());
    if (tabId === null) throw new Error(`No tab found for ${page.url()}`);
    return tabId;
  }

  async sendToTab<T = unknown>(page: Page, message: object, frameId?: number): Promise<ApiResult<T>> {
    const worker = await this.worker();
    const tabId = await this.tabIdOf(page);
    return worker.evaluate(
      ({ tabId, message, frameId }) => chrome.tabs.sendMessage(tabId, message, frameId === undefined ? undefined : { frameId }),
      { tabId, message, frameId },
    ) as Promise<ApiResult<T>>;
  }

  async setSiteState(state: Record<string, unknown>): Promise<void> {
    const worker = await this.worker();
    const key = `site:${this.fixtureOrigin}`;
    await worker.evaluate(
      ({ key, state }) => chrome.storage.local.set({ [key]: state }),
      { key, state },
    );
  }

  async enableAutoDetect(): Promise<void> {
    const worker = await this.worker();
    await worker.evaluate(() =>
      chrome.storage.local.set({ settings: { schemaVersion: 1, autoDetect: true } }),
    );
  }

  async resetState(): Promise<void> {
    for (const page of this.opened.splice(0)) {
      await page.close().catch(() => undefined);
    }
    const worker = await this.worker();
    await worker.evaluate(() => chrome.storage.local.clear());
  }

  assertNoExternalRequests(): void {
    const disallowed = this.network.disallowed(this.extensionId, this.fixtureOrigin);
    expect(disallowed, 'requests outside the extension origin and the fixture server').toEqual([]);
  }

  async close(): Promise<void> {
    await this.context.close();
    rmSync(this.userDataDir, { recursive: true, force: true });
  }
}
