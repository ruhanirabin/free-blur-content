// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { expectOk, ExtensionSession } from './helpers/session';

const PASSWORD_BLUR = 'blur(6px)';
const PASSWORD_SELECTOR = '#pw';

const SPY_INSTALL = `(() => {
  globalThis.__fbcValueReads = 0;
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  if (!descriptor || !descriptor.get) throw new Error('value descriptor is missing');
  const originalGet = descriptor.get;
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    configurable: true,
    enumerable: descriptor.enumerable,
    get() {
      if (this.type === 'password') globalThis.__fbcValueReads += 1;
      return originalGet.call(this);
    },
    set: descriptor.set,
  });
  return true;
})()`;

const READ_COUNT = 'globalThis.__fbcValueReads';

let session: ExtensionSession | undefined;

test.beforeAll(async () => {
  session = await ExtensionSession.start();
});

test.afterAll(async () => {
  if (!session) return;
  session.assertNoExternalRequests();
  await session.close();
});

test.beforeEach(async () => {
  await session?.resetState();
});

type ExecutionContext = { id: number; origin: string; auxData?: { type?: string; frameId?: string } };

async function findExtensionWorldContextId(cdp: CDPSession, page: Page, extensionId: string): Promise<number> {
  const contexts: ExecutionContext[] = [];
  cdp.on('Runtime.executionContextCreated', (event: { context: ExecutionContext }) => {
    contexts.push(event.context);
  });
  const { frameTree } = await cdp.send('Page.getFrameTree');
  await cdp.send('Runtime.enable');
  const mainFrameId = frameTree.frame.id;
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const match = contexts.find(
      (context) =>
        context.origin === `chrome-extension://${extensionId}` &&
        context.auxData?.type === 'isolated' &&
        context.auxData.frameId === mainFrameId,
    );
    if (match) return match.id;
    await page.waitForTimeout(50);
  }
  throw new Error('Extension isolated world was not found on the page.');
}

test('password input is blurred and its value is never read by the content script (isolated-world spy with positive control)', async () => {
  if (!session) throw new Error('Session was not started.');
  const s = session;
  const page = await s.open('password.html');
  const input = page.locator(PASSWORD_SELECTOR);
  await expect(input).toHaveAttribute('data-fbc-password', '1');
  await expect(input).toHaveCSS('filter', PASSWORD_BLUR);
  await expect(input).toHaveAttribute('type', 'password');
  await expect(page.locator('p span')).toHaveCount(0);

  const cdp = await s.context.newCDPSession(page);
  const contextId = await findExtensionWorldContextId(cdp, page, s.extensionId);
  await cdp.send('Runtime.evaluate', { contextId, expression: SPY_INSTALL, returnByValue: true });

  expectOk(await s.sendToTab(page, { type: 'scan:run' }, 0));
  const scanReads = await cdp.send('Runtime.evaluate', { contextId, expression: READ_COUNT, returnByValue: true });
  expect(scanReads.result.value).toBe(0);

  await cdp.send('Runtime.evaluate', {
    contextId,
    expression: `document.querySelector('${PASSWORD_SELECTOR}').value`,
    returnByValue: true,
  });
  const controlReads = await cdp.send('Runtime.evaluate', { contextId, expression: READ_COUNT, returnByValue: true });
  expect(controlReads.result.value).toBe(1);

  expect(await input.getAttribute('value')).toBe('hunter2');
});
