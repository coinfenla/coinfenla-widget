/** What both files of browser tests use: other people's pages, and the mock of the endpoint. */
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

// The pages are served from localhost and the mock API from 127.0.0.1 (servers.mjs): every request the widgets make here is
// cross-origin, as on other people's sites.
export const API = `http://127.0.0.1:${process.env.CFH_API_PORT ?? '4174'}`;
export const TAGS = 'coinfenla-price, coinfenla-chart, coinfenla-ticker, coinfenla-list, coinfenla-movers, coinfenla-converter';
export const LINK = '<a href="https://www.coinfenla.com/">CoinFenla</a>';

/** A path segment of its own under the mock API: its calls are counted apart, and its first word picks a scenario. */
export const unique = (prefix: string): string => `${API}/${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** The queries the widgets sent to one such address. */
export async function calls(request: APIRequestContext, api: string): Promise<string[]> {
  const response = await request.get(`${API}/__calls?ns=${api.slice(API.length + 1)}`);
  return (await response.json()) as string[];
}

// No request leaves this machine: the live endpoint, the logos and the site itself are refused, unless a test answers them.
export const offline = (page: Page): Promise<unknown> => page.route(/^https:\/\/([^/]+\.)?coinfenla\.com\//, (route) => route.abort());

/** Any script error, console error or refused policy on the page. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Browsers log every 4xx or 5xx answer and every refused logo, Firefox in words of its own; the error answers are part of these tests.
    const text = message.text();
    if (message.type() === 'error' && !text.startsWith('Failed to load resource') && !/Cross-Origin Request Blocked: .*\/coin-logos\//.test(text)) errors.push(text);
  });
  page.on('dialog', (dialog) => {
    errors.push(`dialog: ${dialog.message()}`);
    void dialog.dismiss();
  });
  return errors;
}

/** Someone's page, written whole as a site would send it, with the script in its head (`head`: and what else stands there). */
export async function site(page: Page, body: string, css = '', until: 'load' | 'commit' = 'load', head = ''): Promise<void> {
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>A site</title>' +
    `<link rel="icon" href="data:,"><style>body{margin:0;font:16px/1.5 Georgia,serif}${css}</style>${head}` +
    `<script async src="/dist/coinfenla-widget.js"></script></head><body><main>${body}</main></body></html>`;
  const path = `/site/${Math.random().toString(36).slice(2)}.html`;
  await page.request.put(path, { data: html, headers: { 'content-type': 'text/html' } });
  await page.goto(path, { waitUntil: until });
}

/** Every widget has come on screen once and shows its prices (or what the test says). */
export async function ready(page: Page, state = 'data'): Promise<void> {
  for (const widget of await page.locator(TAGS).all()) {
    // Not scrollIntoViewIfNeeded, which first waits for each to stand still: slow, with fifty on a page.
    await widget.evaluate((node) => {
      node.scrollIntoView({ block: 'center' });
    });
    await expect(widget.locator('.cfh-card')).toHaveAttribute('data-state', state);
  }
  // And measured: its words are fitted with the next picture, which an engine without a graphics card draws slowly.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

export const box = async (locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not on the page');
  return found;
};
/** The key to the next control. Safari on a Mac passes over buttons and links with Tab alone, by a setting of its own, and stops at each with Option held. */
export const nextKey = (browserName: string): string => (browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');

export const style = (locator: Locator, property: string): Promise<string> =>
  locator.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);
