import { expect, type Page } from '@playwright/test';

export async function expectPrintInvoked(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __printCalls: string[] }).__printCalls.length),
    )
    .toBeGreaterThan(0);
}

export async function installPrintSpy(page: Page) {
  await page.addInitScript(() => {
    const calls: string[] = [];
    (window as unknown as { __printCalls: string[] }).__printCalls = calls;
    window.print = () => calls.push('window');
    window.open = (url?: string | URL) =>
      ({
        focus: () => undefined,
        print: () => calls.push(`open:${String(url ?? '')}`),
      }) as unknown as Window;

    const origAppend = Node.prototype.appendChild;
    Node.prototype.appendChild = function <T extends Node>(node: T): T {
      const out = origAppend.call(this, node);
      if (node instanceof HTMLIFrameElement) {
        const hook = () => {
          try {
            if (node.contentWindow) {
              node.contentWindow.print = () => calls.push(`iframe:${node.src || 'html'}`);
            }
          } catch {
            // Ignore cross-origin frame access
          }
        };
        hook();
        node.addEventListener('load', hook);
      }
      return out;
    };
  });
}
