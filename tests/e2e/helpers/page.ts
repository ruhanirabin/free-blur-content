// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Page } from '@playwright/test';

export async function selectText(page: Page, selector: string, text: string): Promise<void> {
  await page.evaluate(
    ({ selector, text }) => {
      const host = document.querySelector(selector);
      if (!host) throw new Error(`No element matches ${selector}`);
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
      let node: Node | null = walker.nextNode();
      while (node !== null) {
        const data = (node as Text).data;
        const index = data.indexOf(text);
        if (index !== -1) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + text.length);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          return;
        }
        node = walker.nextNode();
      }
      throw new Error(`"${text}" not found under ${selector}`);
    },
    { selector, text },
  );
}

export async function elementCenter(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`No bounding box for ${selector}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
