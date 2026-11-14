import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// The pages are served from localhost and the mock API from 127.0.0.1 (servers.mjs): every
// request the widgets make here is cross-origin, as on other people's sites.
const API = `http://127.0.0.1:${process.env.CFH_API_PORT ?? '4174'}`;

// Bitcoin's price in the fixtures (coins-usd, coins-inr), as the widgets write it.
const BITCOIN = '$86,091.97';
const BITCOIN_INR = '₹82,99,733.90';
// A 1×1 PNG, standing in for a logo from cdn.coinfenla.com.
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** A path segment of its own under the mock API: its calls are counted apart, and its first word picks a scenario. */
const unique = (prefix: string): string => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** The queries the widgets sent under one path segment. */
async function calls(request: APIRequestContext, ns: string): Promise<string[]> {
  const response = await request.get(`${API}/__calls?ns=${ns}`);
  return (await response.json()) as string[];
}

/** Adds widgets in one go, so they come on screen together. */
async function add(page: Page, widgets: [string, Record<string, string>][]): Promise<void> {
  await page.evaluate((list) => {
    for (const [tag, attributes] of list) {
      const widget = document.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) widget.setAttribute(name, value);
      document.querySelector('main')?.append(widget);
    }
  }, widgets);
}

/** Fails the test on any script error or console error on the page. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Browsers log every 4xx or 5xx answer and every refused logo; the error answers are part of these tests.
    const text = message.text();
    if (message.type() === 'error' && !text.startsWith('Failed to load resource')) errors.push(text);
  });
  page.on('dialog', (dialog) => {
    errors.push(`dialog: ${dialog.message()}`);
    void dialog.dismiss();
  });
  return errors;
}

/** Any host of the site under its name or its former one: coinfenla.com, coinfinhub.com and their subdomains. */
const OURS = /^https:\/\/([^/]+\.)?coin(fenla|finhub)\.com\//;
/** A host under the former name only. */
const FORMER = /^https:\/\/([^/]+\.)?coinfinhub\.com\//;

// No request leaves this machine: the live endpoint (widgets.), the logos (cdn.) and every other host of either
// name are refused, unless a test answers them itself.
test.beforeEach(async ({ page }) => {
  await page.route(OURS, (route) => route.abort());
});

/** Scrolls every widget into view once: they only ask for prices while on screen. */
async function showAll(page: Page): Promise<void> {
  for (const widget of await page.locator('coinfenla-price, coinfenla-list, coinfenla-ticker, coinfenla-converter').all()) {
    await widget.scrollIntoViewIfNeeded();
  }
}

test('the demo shows every widget and state from another origin, with no errors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?api=${API}`);
  await expect(page.locator('#cfh-demo-source')).toHaveText(`Every widget on this page asks ${API}.`);
  await showAll(page);
  const item = (heading: string) => page.locator('article').filter({ has: page.getByRole('heading', { name: heading }) });
  await expect(item('Price card').locator('.cfh-price')).toHaveText([BITCOIN, BITCOIN]);
  await expect(item('Price card').locator('.cfh-spark').first()).toBeVisible();
  await expect(item('List').first().locator('coinfenla-list').first().locator('.cfh-item')).toHaveCount(5);
  await expect(item('Headline strip').locator('coinfenla-list').first().locator('.cfh-item')).toHaveCount(4);
  await expect(item('Ticker').locator('coinfenla-ticker').first().locator('.cfh-run').first().locator('.cfh-tick')).toHaveCount(10);
  await expect(item('Converter').locator('.cfh-sum').first()).toHaveText(`1 BTC = ${BITCOIN}`);
  const figure = (caption: string) => page.locator('figure').filter({ has: page.locator('figcaption', { hasText: caption }) });
  await expect(figure('Loading').locator('.cfh-status')).toHaveText('Loading price…');
  await expect(figure('Prices unavailable').locator('.cfh-status')).toHaveText('Prices unavailable right now.');
  await expect(figure('A failed refresh').locator('.cfh-price')).toHaveText(BITCOIN);
  await expect(figure('Another currency').locator('.cfh-price')).toHaveText(BITCOIN_INR);
  await expect(figure('Another currency').locator('.cfh-foot')).not.toContainText('ECB');
  await expect(figure('No rate for a currency').locator('.cfh-note')).toHaveText('Shown in US dollars: no CHF rate right now.');
  await expect(figure('Little trading').locator('.cfh-badge')).toHaveText('Little trading');
  await expect(figure('No trades').locator('.cfh-badge')).toContainText('No trades since');
  await expect(figure('No trades').locator('.cfh-chg')).toBeHidden();
  await expect(figure("A coin CoinFenla doesn't know").locator('.cfh-name')).toHaveText(['Bitcoin', 'Ethereum']);
  await expect(figure('An unknown coin on its own').locator('.cfh-status')).toHaveText("There's no page for this coin.");
  await expect(figure('An older answer').locator('.cfh-foot')).toContainText('Updated 4 min ago');
  await expect(figure('Another currency').locator('.cfh-foot')).not.toContainText('Updated');
  expect(errors).toEqual([]);
});

test('the builder previews every choice live and writes only what differs from the defaults', async ({ page }) => {
  await page.goto('/');
  const form = page.locator('#cfh-demo-form');
  await expect(page.locator('#cfh-demo-source')).toContainText('sample data');
  const preview = page.locator('#cfh-demo-live');
  const snippet = page.locator('#cfh-demo-snippet');
  // Widgets only ask while on screen.
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.locator('.cfh-price')).toHaveText(BITCOIN);
  // The latest 1.x, which can't carry a hash: the file behind it changes.
  await expect(snippet).toContainText('src="https://cdn.coinfenla.com/widgets/1/coinfenla-widget.js"');
  await expect(snippet).not.toContainText('integrity=');
  await expect(snippet).toContainText('<coinfenla-price coin="bitcoin"><a href="https://www.coinfenla.com/price/bitcoin"');

  // The coin box: a combobox over the top coins, filtered as you type, used with the keyboard.
  const box = page.getByRole('combobox', { name: 'Coin', exact: true });
  const listbox = page.getByRole('listbox');
  await box.fill('eth');
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  await expect(listbox.getByRole('option')).toHaveCount(1);
  await expect(listbox.getByRole('option')).toContainText('Ethereum');
  await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', 'cfh-demo-option-ethereum');
  await box.press('Enter');
  await expect(box).toHaveValue('Ethereum (ETH)');
  await expect(box).toHaveAttribute('aria-expanded', 'false');
  await expect(snippet).toContainText('<coinfenla-price coin="ethereum"><a href="https://www.coinfenla.com/price/ethereum"');
  await expect(preview.locator('.cfh-name')).toHaveText('Ethereum');
  await box.fill('b');
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  await box.press('Escape');
  await expect(box).toHaveAttribute('aria-expanded', 'false');
  // A slug that isn't in the list is allowed; anything else says what a slug is.
  await box.fill('Not a slug!');
  await box.press('Enter');
  await expect(page.locator('#cfh-demo-coin-error')).toContainText("That isn't a coin's slug");
  await box.fill('some-coin');
  await box.press('Enter');
  await expect(snippet).toContainText('<coinfenla-price coin="some-coin">');
  await expect(page.locator('#cfh-demo-coin-hint')).toContainText('Find more coins on coinfenla.com/widgets');
  await box.fill('bitcoin');
  await box.press('Enter');

  // Currency, chart, width (never under the minimum), theme, background and outline.
  await expect(form.getByLabel('Currency').locator('option').first()).toHaveText('USD — US Dollar');
  await form.getByLabel('Currency').selectOption('INR');
  await form.getByLabel('Chart').selectOption('7d');
  await form.getByLabel('Width (px)').fill('120');
  await form.getByLabel('Theme').selectOption('dark');
  await form.getByLabel('Transparent background').check();
  await form.getByLabel('Outlined').uncheck();
  await expect(snippet).toContainText(
    '<coinfenla-price coin="bitcoin" chart="7d" currency="INR" theme="dark" width="200" background="transparent" border="none">',
  );
  await expect(preview.locator('.cfh-price')).toHaveText(BITCOIN_INR);
  await expect(preview.locator('coinfenla-price')).toHaveAttribute('background', 'transparent');

  // A list: the top coins, the default count left out, or coins chosen one by one as chips.
  await form.getByLabel('Widget').selectOption('list');
  await expect(box).toBeHidden();
  await expect(snippet).toContainText('<coinfenla-list currency="INR" theme="dark" width="200" background="transparent" border="none">');
  await form.getByLabel('How many (1 to 20)').fill('3');
  await expect(snippet).toContainText('<coinfenla-list top="3" currency="INR"');
  await expect(preview.locator('coinfenla-list .cfh-item')).toHaveCount(3);
  await form.getByLabel('Coins I choose').check();
  const adder = page.getByRole('combobox', { name: 'Add coins', exact: true });
  await adder.fill('sol');
  await adder.press('ArrowDown');
  await adder.press('Enter');
  await adder.fill('bnb');
  await adder.press('Enter');
  await expect(page.locator('#cfh-demo-chips li')).toHaveCount(2);
  await expect(snippet).toContainText('<coinfenla-list coins="solana,bnb" currency="INR"');
  await expect(preview.locator('coinfenla-list .cfh-name')).toHaveText(['Solana', 'BNB']);
  await page.getByRole('button', { name: 'Remove Solana' }).click();
  await expect(snippet).toContainText('<coinfenla-list coins="bnb" currency="INR"');

  // The ticker: its own default count, and its own minimum width.
  await form.getByLabel('Widget').selectOption('ticker');
  await form.getByLabel('Top coins').check();
  await expect(snippet).toContainText('<coinfenla-ticker currency="INR" theme="dark" width="240" background="transparent" border="none">');
});

test('the demo ignores ?api= naming another host: no request there, and its cards keep their own data', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === 'attacker.example') asked.push(request.url());
  });
  await page.goto('/?api=https://attacker.example');
  await expect(page.locator('#cfh-demo-source')).not.toContainText('attacker.example');
  expect(await page.locator('[api*="attacker.example"]').count()).toBe(0);
  await expect(page.locator('#cfh-demo-source')).not.toBeEmpty();
  expect(asked).toEqual([]);
});

test('has no accessibility violations (axe), in light and dark', async ({ page }) => {
  await page.goto(`/?api=${API}`);
  await showAll(page);
  await expect(page.locator('#cfh-demo-live .cfh-price')).toBeVisible();
  await expect(page.locator('.cfh-demo-grid .cfh-badge', { hasText: 'Little trading' })).toBeVisible();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, colorScheme).toEqual([]);
  }
});

test('widgets on screen together share one call, whatever they show', async ({ page, request }) => {
  await page.goto('/blank.html');
  const ns = unique('t');
  const api = `${API}/${ns}`;
  await add(page, [
    ['coinfenla-price', { coin: 'bitcoin', api }],
    ['coinfenla-price', { coin: 'ethereum', api }],
    ['coinfenla-list', { coins: 'bitcoin,tether', api }],
    ['coinfenla-converter', { coin: 'bitcoin', api }],
    ['coinfenla-ticker', { api }],
    ['coinfenla-price', { coin: 'bitcoin', currency: 'INR', api }],
  ]);
  await expect(page.locator('.cfh-price').first()).toHaveText(BITCOIN);
  await expect(page.locator('coinfenla-list .cfh-item')).toHaveCount(2);
  await expect(page.locator('coinfenla-ticker .cfh-run').first().locator('.cfh-tick')).toHaveCount(10);
  expect((await calls(request, ns)).sort()).toEqual(
    ['?ids=bitcoin,ethereum,tether&currency=USD', '?top=20&currency=USD', '?ids=bitcoin&currency=INR'].sort(),
  );
});

test('waits as retryAfter says', async ({ page, request }) => {
  await page.clock.install();
  await page.goto('/blank.html');
  const ns = unique('limited');
  await add(page, [['coinfenla-price', { coin: 'bitcoin', api: `${API}/${ns}` }]]);
  await expect(page.locator('coinfenla-price .cfh-status')).toHaveText('Price unavailable right now.');
  await page.clock.runFor(55_000);
  expect(await calls(request, ns)).toHaveLength(1);
  await page.clock.runFor(6_000);
  await expect(page.locator('coinfenla-price .cfh-price')).toHaveText(BITCOIN);
  expect(await calls(request, ns)).toHaveLength(2);
});

test('pauses while the tab is hidden', async ({ page, request }) => {
  await page.clock.install();
  await page.goto('/blank.html');
  const ns = unique('t');
  await add(page, [['coinfenla-list', { top: '3', api: `${API}/${ns}` }]]);
  await expect(page.locator('coinfenla-list .cfh-item').first()).toBeVisible();
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await page.clock.runFor(5 * 60_000);
  expect(await calls(request, ns)).toHaveLength(1);
  await setHidden(false);
  await expect.poll(async () => (await calls(request, ns)).length).toBe(2);
});

test("follows the host's text size, but never below 15 px", async ({ page }) => {
  await page.goto('/blank.html');
  await page.addStyleTag({ content: 'html { font-size: 10px } main { font-size: 1rem } .big { font-size: 20px }' });
  await add(page, [['coinfenla-list', { coins: 'bitcoin', api: API }]]);
  await page.evaluate((api) => {
    const big = document.createElement('div');
    big.className = 'big';
    const widget = document.createElement('coinfenla-converter');
    widget.setAttribute('coin', 'bitcoin');
    widget.setAttribute('api', api);
    big.append(widget);
    document.querySelector('main')?.append(big);
  }, API);
  const size = (selector: string) => page.locator(selector).evaluate((widget) => getComputedStyle(widget).fontSize);
  expect(await size('coinfenla-list')).toBe('15px');
  expect(await size('coinfenla-converter')).toBe('20px');
});

test('every widget fits 200 px without sideways overflow, with link targets at least 28 px tall', async ({ page }) => {
  await page.goto('/blank.html');
  const api = API;
  const style = 'width: 200px';
  await add(page, [
    ['coinfenla-price', { coin: 'bitcoin', currency: 'INR', chart: '7d', api, style }],
    ['coinfenla-list', { top: '5', api, style }],
    ['coinfenla-list', { top: '5', layout: 'strip', api, style }],
    ['coinfenla-ticker', { api, style }],
    ['coinfenla-converter', { coin: 'bitcoin', currency: 'INR', api, style }],
  ]);
  await expect(page.locator('coinfenla-price .cfh-price')).toHaveText(BITCOIN_INR);
  await expect(page.locator('coinfenla-converter .cfh-sum')).toBeVisible();
  await expect(page.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  for (const card of await page.locator('.cfh-card').all()) {
    expect(await card.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    const box = await card.locator('.cfh-link').boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(28);
  }
  for (const field of await page.locator('coinfenla-converter .cfh-in').all()) {
    expect((await field.boundingBox())?.height).toBeGreaterThanOrEqual(32);
  }
});

test('takes width, a transparent background and no outline, without asking again', async ({ page, request }) => {
  await page.goto('/blank.html');
  const ns = unique('t');
  const api = `${API}/${ns}`;
  await add(page, [
    ['coinfenla-price', { coin: 'bitcoin', width: '320', api }],
    ['coinfenla-ticker', { width: '100', api }],
  ]);
  const price = page.locator('coinfenla-price');
  await expect(price.locator('.cfh-price')).toHaveText(BITCOIN);
  await expect(page.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  const asked = (await calls(request, ns)).length;
  expect((await price.boundingBox())?.width).toBe(320);
  expect((await page.locator('coinfenla-ticker').boundingBox())?.width).toBe(240);
  const card = price.locator('.cfh-card');
  const look = () => card.evaluate((node) => [getComputedStyle(node).backgroundColor, getComputedStyle(node).borderTopColor]);
  expect(await look()).toEqual(['rgb(255, 255, 255)', 'rgb(232, 232, 239)']);
  await price.evaluate((node) => {
    node.setAttribute('background', 'transparent');
    node.setAttribute('border', 'none');
    node.setAttribute('width', '');
  });
  expect(await look()).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)']);
  expect((await price.boundingBox())?.width).toBeGreaterThan(320);
  // The text keeps its theme's colour on the page's own background.
  expect(await price.locator('.cfh-name').evaluate((node) => getComputedStyle(node).color)).toBe('rgb(19, 24, 64)');
  expect(await calls(request, ns)).toHaveLength(asked);
  expect(await price.getAttribute('style')).toBeNull();
});

test('switches theme with the attribute and the colour scheme', async ({ page }) => {
  await page.goto('/blank.html');
  await add(page, [['coinfenla-ticker', { api: API, theme: 'light' }]]);
  const widget = page.locator('coinfenla-ticker');
  const background = () => widget.locator('.cfh-card').evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(await background()).toBe('rgb(255, 255, 255)');
  await widget.evaluate((node) => {
    node.setAttribute('theme', 'dark');
  });
  expect(await background()).toBe('rgb(26, 25, 32)');
  await widget.evaluate((node) => {
    node.setAttribute('theme', 'auto');
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background()).toBe('rgb(26, 25, 32)');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await background()).toBe('rgb(255, 255, 255)');
});

test("works under a strict CSP with no 'unsafe-inline'", async ({ page, browserName }) => {
  const errors = watchErrors(page);
  await page.goto('/csp.html');
  await page.evaluate(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      // The element itself, inside the widget's shadow root, not the widget it is retargeted to.
      const target = event.composedPath()[0];
      console.error(`CSP: ${event.violatedDirective} ${target instanceof Element ? target.nodeName : ''}`.trim());
    });
  });
  await add(page, [
    ['coinfenla-price', { coin: 'bitcoin', chart: '7d', api: API, theme: 'light' }],
    ['coinfenla-ticker', { api: API }],
    ['coinfenla-converter', { coin: 'bitcoin', api: API }],
  ]);
  await expect(page.locator('coinfenla-price .cfh-price')).toHaveText(BITCOIN);
  await expect(page.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  await expect(page.locator('coinfenla-converter .cfh-sum')).toBeVisible();
  const background = await page.locator('coinfenla-price .cfh-card').evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(background).toBe('rgb(255, 255, 255)');
  expect(await page.locator('coinfenla-ticker .cfh-track').evaluate((node) => getComputedStyle(node).animationName)).toBe('cfh-roll');
  // WebKit's own <select> writes an inline style in its built-in shadow tree and reports it under any strict CSP,
  // on a plain page too (checked 2026-10-21): only that report, from a SELECT, is the browser's, not the widget's.
  const ours = errors.filter((error) => browserName !== 'webkit'
    || (error !== 'CSP: style-src-attr SELECT' && !error.startsWith('Refused to apply a stylesheet because its hash')));
  expect(ours).toEqual([]);
  expect(errors.filter((error) => error.startsWith('CSP:') && error !== 'CSP: style-src-attr SELECT')).toEqual([]);
});

test('the ticker loops, pauses on hover and focus, and stands still with reduced motion', async ({ page }) => {
  await page.goto('/blank.html');
  await add(page, [['coinfenla-ticker', { api: API, style: 'width: 400px' }]]);
  const ticker = page.locator('coinfenla-ticker');
  const track = ticker.locator('.cfh-track');
  const copy = ticker.locator('.cfh-run').nth(1);
  await expect(ticker.locator('.cfh-tick').first()).toBeVisible();
  const motion = () => track.evaluate((node) => [getComputedStyle(node).animationName, getComputedStyle(node).animationPlayState]);
  expect(await motion()).toEqual(['cfh-roll', 'running']);
  await expect(copy).toHaveAttribute('aria-hidden', 'true');
  // Not inert, so a click on one of its coins opens the coin's page; never a tab stop.
  expect(await copy.evaluate((node) => (node as HTMLElement).inert)).toBe(false);
  expect(await copy.locator('a').evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).tabIndex))).toEqual(Array(10).fill(-1));
  await ticker.locator('.cfh-view').hover();
  expect(await motion()).toEqual(['cfh-roll', 'paused']);
  await page.mouse.move(0, 0);
  await ticker.locator('.cfh-view').focus();
  expect(await motion()).toEqual(['cfh-roll', 'paused']);
  await ticker.locator('.cfh-view').blur();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await motion())[0]).toBe('none');
  await expect(copy).toBeHidden();
  const view = ticker.locator('.cfh-view');
  expect(await view.evaluate((node) => getComputedStyle(node).overflowX)).toBe('auto');
  expect(await view.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
  await view.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => view.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
});

test('the ticker repeats its coins to fill a wide view, at the same speed as a narrow one', async ({ page }) => {
  await page.goto('/blank.html');
  await add(page, [
    ['coinfenla-ticker', { coins: 'bitcoin', api: API, style: 'width: 1200px' }],
    ['coinfenla-ticker', { coins: 'bitcoin', api: API, style: 'width: 300px' }],
  ]);
  const tickers = page.locator('coinfenla-ticker');
  await expect(tickers.nth(1).locator('.cfh-tick').first()).toBeVisible();
  const measure = (index: number) =>
    tickers.nth(index).evaluate((ticker) => {
      const root = ticker.shadowRoot;
      const view = root?.querySelector<HTMLElement>('.cfh-view');
      const track = root?.querySelector<HTMLElement>('.cfh-track');
      const runs = [...(root?.querySelectorAll<HTMLElement>('.cfh-run') ?? [])];
      return {
        view: view?.clientWidth ?? 0,
        track: track?.scrollWidth ?? 0,
        run: runs[0]?.offsetWidth ?? 0,
        runs: runs.length,
        hidden: runs
          .slice(1)
          .every((run) => run.getAttribute('aria-hidden') === 'true' && [...run.querySelectorAll('a')].every((a) => a.tabIndex === -1)),
        seconds: parseFloat(track ? getComputedStyle(track).animationDuration : '0'),
      };
    });
  await expect.poll(async () => (await measure(0)).runs).toBeGreaterThan(2);
  const wide = await measure(0);
  const narrow = await measure(1);
  // Half the track always covers the view, so no blank band scrolls through.
  expect(wide.track / 2).toBeGreaterThanOrEqual(wide.view);
  expect(narrow.track / 2).toBeGreaterThanOrEqual(narrow.view);
  expect(wide.hidden && narrow.hidden).toBe(true);
  // The same speed in both: the half-track's width over the loop's duration.
  const speed = ({ track, seconds }: { track: number; seconds: number }) => track / 2 / seconds;
  expect(Math.abs(speed(wide) - speed(narrow))).toBeLessThan(speed(narrow) / 5);
});

test('the converter works out either field as the visitor types, and changes currency', async ({ page }) => {
  await page.goto('/blank.html');
  await add(page, [['coinfenla-converter', { coin: 'bitcoin', api: API }]]);
  const converter = page.locator('coinfenla-converter');
  const amount = converter.getByLabel('Amount (BTC)');
  const value = converter.getByLabel('Value (USD)');
  await expect(value).toHaveValue(BITCOIN.slice(1));
  await amount.fill('2');
  await expect(value).not.toHaveValue(BITCOIN.slice(1));
  await value.fill('');
  await expect(amount).toHaveValue('');
  await amount.fill('1');
  // Focus stays on the picker while the price in the new currency loads.
  await converter.getByLabel('Currency').focus();
  await converter.getByLabel('Currency').selectOption('INR');
  await expect(converter.getByLabel('Value (INR)')).toHaveValue(BITCOIN_INR.slice(1));
  await expect(converter.getByLabel('Currency')).toBeFocused();
  await expect(converter).toHaveAttribute('currency', 'INR');
});

test('shows logos from CoinFenla, and the letter when one fails', async ({ page }) => {
  // The mock names cdn.coinfinhub.com, as the endpoint does until its own rename: the widgets ask cdn.coinfenla.com.
  const former: string[] = [];
  page.on('request', (request) => {
    if (FORMER.test(request.url())) former.push(request.url());
  });
  await page.route('https://cdn.coinfenla.com/coin-logos/**', (route) =>
    route.request().url().includes('/bitcoin.') ? route.fulfill({ contentType: 'image/png', body: PIXEL }) : route.abort(),
  );
  await page.goto('/blank.html');
  await add(page, [['coinfenla-list', { coins: 'bitcoin,ethereum,solana', api: API }]]);
  const logos = page.locator('coinfenla-list .cfh-logo');
  await expect(logos.nth(0).locator('img')).toHaveJSProperty('complete', true);
  expect(await logos.nth(0).locator('img').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(1);
  expect(await logos.nth(0).locator('img').getAttribute('src')).toMatch(/^https:\/\/cdn\.coinfenla\.com\/coin-logos\/small\/bitcoin\.png\?v=/);
  await expect(logos.nth(1)).toHaveText('E');
  await expect(logos.nth(2)).toHaveText('S');
  // Every link on the coinfenla.com host too, the ones the endpoint names on coinfinhub.com included.
  expect(await page.locator('coinfenla-list a').evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href))).toEqual([
    'https://www.coinfenla.com/price/bitcoin',
    'https://www.coinfenla.com/price/ethereum',
    'https://www.coinfenla.com/price/solana',
    'https://www.coinfenla.com/',
  ]);
  expect(former).toEqual([]);
});

test('shows hostile text as text and keeps the link on CoinFenla', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/blank.html');
  await add(page, [['coinfenla-price', { coin: 'hostile', chart: '7d', api: API }]]);
  const widget = page.locator('coinfenla-price');
  await expect(widget.locator('.cfh-name')).toHaveText('<img src=x onerror=alert(1)>');
  expect(await widget.locator('img, script, style').count()).toBe(0);
  const link = widget.locator('.cfh-link');
  await expect(link).toHaveAttribute('href', 'https://www.coinfenla.com/price/hostile');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener');
  expect(errors).toEqual([]);
});

test('defines each widget once when the script loads twice', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/blank.html');
  await page.addScriptTag({ url: '/dist/coinfenla-widget.js?again', type: 'module' });
  await add(page, [['coinfenla-price', { coin: 'bitcoin', api: API }]]);
  await expect(page.locator('coinfenla-price .cfh-price')).toHaveText(BITCOIN);
  expect(errors).toEqual([]);
});

/** The focused element, inside the widgets' shadow roots too: its text. */
const focused = (page: Page) =>
  page.evaluate(() => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active?.textContent.trim();
  });

test("each coin opens its page in a new tab from anywhere on its row, also from the ticker's copies", async ({ page, context }) => {
  // The coins' pages are answered here: nothing leaves this machine.
  await context.route(OURS, (route) =>
    route.request().resourceType() === 'document' ? route.fulfill({ contentType: 'text/html', body: '<title>coin</title>' }) : route.abort(),
  );
  await page.goto('/blank.html');
  await add(page, [
    ['coinfenla-list', { coins: 'bitcoin,ethereum', api: API }],
    ['coinfenla-ticker', { coins: 'bitcoin', api: API, style: 'width: 800px' }],
  ]);
  const list = page.locator('coinfenla-list');
  const ticker = page.locator('coinfenla-ticker');
  await expect(list.locator('.cfh-item')).toHaveCount(2);
  await expect.poll(() => ticker.locator('.cfh-run').count()).toBeGreaterThan(2);

  // The keyboard, from the top of the page: each coin of the list is a tab stop, then its credit; then the ticker's
  // view (to pause or scroll it), its first run's one coin and its credit, with none of its copies in between.
  const stops: (string | undefined)[] = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    stops.push(await focused(page));
  }
  expect(stops.slice(0, 3)).toEqual(['Bitcoin BTC', 'Ethereum ETH', 'Powered by CoinFenla']);
  expect(stops.slice(4)).toEqual(['Bitcoin BTC', 'Powered by CoinFenla']);

  /** Clicks where the box's middle is (the pointer, not a node: the row's link lies over it), and the tab it opens. */
  const open = async (box: { x: number; y: number; width: number; height: number } | null) => {
    if (!box) throw new Error('nothing to click');
    const [tab] = await Promise.all([page.waitForEvent('popup'), page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)]);
    await tab.waitForLoadState();
    const seen = [tab.url(), await tab.evaluate(() => [document.referrer, window.opener === null])];
    await tab.close();
    return seen;
  };
  const referrer = new URL('/', page.url()).href;
  // The price, not the name: the whole row is the link's target. The referrer stays (no noreferrer), the opener goes.
  expect(await open(await list.locator('.cfh-item').nth(1).locator('.cfh-price').boundingBox())).toEqual([
    'https://www.coinfenla.com/price/ethereum',
    [referrer, true],
  ]);
  await expect(list.locator('a.cfh-id').first()).toHaveAttribute('rel', 'nofollow noopener');
  // A copy in the ticker, paused under the pointer: its coin opens too.
  await ticker.locator('.cfh-view').hover();
  const view = await ticker.locator('.cfh-view').boundingBox();
  const copies = await ticker.locator('.cfh-run[aria-hidden="true"] .cfh-tick').evaluateAll((ticks) =>
    ticks.map((tick) => {
      const box = tick.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width / 2, height: box.height };
    }),
  );
  const shown = copies.find((box) => view && box.x > view.x && box.x + box.width < view.x + view.width);
  expect(await open(shown ?? null)).toEqual(['https://www.coinfenla.com/price/bitcoin', [referrer, true]]);
  // The click left the focus out of the copy, which is hidden from screen readers.
  expect(
    await page.evaluate(() => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active?.closest('[aria-hidden="true"]') ? `${active.tagName} in a hidden copy` : 'outside the copies';
    }),
  ).toBe('outside the copies');
});

/** A ticker of the top 10 at 600 px, after a button to tab from: its first run's coins' names, as their links read. */
async function tabbable(page: Page): Promise<string[]> {
  await page.goto('/blank.html');
  await page.evaluate(() => {
    const before = document.createElement('button');
    before.id = 'before';
    before.textContent = 'Before';
    document.querySelector('main')?.append(before);
  });
  await add(page, [['coinfenla-ticker', { top: '10', api: API, style: 'width: 600px' }]]);
  const coins = page.locator('coinfenla-ticker .cfh-run').first().locator('a.cfh-id');
  await expect(coins).toHaveCount(10);
  return (await coins.allTextContents()).map((text) => text.trim());
}

/**
 * Puts the ticker's loop at this share of its cycle, as a visitor may find it, then tabs from the button before it to
 * its view and through its first run's coins (or from its credit back through them, with Shift). For each coin the
 * focus stops on: its name, and how much of its row and of its focus ring (the row's ::after) the view shows, 0 to 1.
 */
async function tabThrough(page: Page, phase: number, back = false): Promise<{ coin: string; row: number; ring: number }[]> {
  const ticker = page.locator('coinfenla-ticker');
  if (back) await ticker.locator('.cfh-link').focus();
  else await page.locator('#before').focus();
  await ticker.locator('.cfh-track').evaluate((track, at) => {
    const [loop] = track.getAnimations();
    if (!loop) throw new Error('the loop is not running');
    loop.currentTime = Number(loop.effect?.getComputedTiming().duration) * at;
  }, phase);
  if (!back) await page.keyboard.press('Tab');
  const stops: { coin: string; row: number; ring: number }[] = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    stops.push(
      await page.evaluate(() => {
        const root = document.querySelector('coinfenla-ticker')?.shadowRoot;
        const link = root?.activeElement;
        const row = link?.closest('li')?.getBoundingClientRect();
        const view = root?.querySelector('.cfh-view')?.getBoundingClientRect();
        if (!link || !row || !view) return { coin: link?.textContent.trim() ?? 'outside the ticker', row: 0, ring: 0 };
        const after = getComputedStyle(link, '::after');
        const ring = { left: row.left + parseFloat(after.left), right: row.right - parseFloat(after.right) };
        const share = ({ left, right }: { left: number; right: number }) =>
          Math.round((Math.max(0, Math.min(right, view.right) - Math.max(left, view.left)) / (right - left)) * 100) / 100;
        return { coin: link.textContent.trim(), row: share(row), ring: share(ring) };
      }),
    );
  }
  return stops;
}

test('tabbing into a ticker shows each coin it stops on, wherever the loop was, and the loop goes on after', async ({ page }) => {
  const coins = await tabbable(page);
  const ticker = page.locator('coinfenla-ticker');
  const motion = () =>
    ticker.locator('.cfh-track').evaluate((track) => [getComputedStyle(track).animationName, getComputedStyle(track).animationPlayState]);
  for (const phase of [0, 0.3, 0.6, 0.9]) {
    const stops = await tabThrough(page, phase);
    // Each coin the focus stops on is in the view, not left of it where a moving track had put it.
    expect(stops.map(({ coin, row }) => [coin, row > 0.5]), `phase ${String(phase)}`).toEqual(coins.map((coin) => [coin, true]));
    // The loop stands at its start while a coin has the focus.
    expect((await motion())[0], `phase ${String(phase)}`).toBe('none');
    // On to the credit: the loop goes on, from its start.
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('Powered by CoinFenla');
    expect(await motion()).toEqual(['cfh-roll', 'running']);
    expect(await ticker.locator('.cfh-view').evaluate((view) => view.scrollLeft)).toBe(0);
  }
});

test("a coin with the keyboard's focus shows its whole row and ring in the ticker, tabbing either way", async ({ page }) => {
  const coins = await tabbable(page);
  for (const phase of [0, 0.3, 0.6, 0.9]) {
    for (const back of [false, true]) {
      const stops = await tabThrough(page, phase, back);
      const expected = (back ? [...coins].reverse() : coins).map((coin) => [coin, 1, 1]);
      expect(stops.map(({ coin, row, ring }) => [coin, row, ring]), `phase ${String(phase)}${back ? ', back' : ''}`).toEqual(expected);
    }
  }
});

test('a refresh keeps the focus on its coin, in the list, the strip and the ticker, and the ticker stays still', async ({ page }) => {
  await page.clock.install();
  await page.goto('/blank.html');
  // Every answer of this scenario 1% above the one before.
  const api = `${API}/${unique('moving')}`;
  await add(page, [
    ['coinfenla-list', { coins: 'bitcoin,ethereum', api }],
    ['coinfenla-list', { coins: 'bitcoin,ethereum', layout: 'strip', api }],
    ['coinfenla-ticker', { coins: 'bitcoin,ethereum', api, style: 'width: 600px' }],
  ]);
  const price = page.locator('coinfenla-list').first().locator('.cfh-price').first();
  await expect(price).toHaveText(BITCOIN);
  await expect(page.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  /** Where the focus is: the widget, its layout, and the text of what has it inside. */
  const where = () =>
    page.evaluate(() => {
      const host = document.activeElement;
      return [host?.tagName.toLowerCase(), host?.getAttribute('layout') ?? '', host?.shadowRoot?.activeElement?.textContent.trim()];
    });
  /** Runs the clock to the next refresh: the page's beat is 60 to 70 s, and the fake clock drifts a little from it. */
  const refresh = async () => {
    const before = await price.textContent();
    for (let i = 0; i < 20 && (await price.textContent()) === before; i++) {
      await page.clock.runFor(5_000);
      await page.waitForTimeout(100);
    }
    await expect(price).not.toHaveText(before ?? '');
  };
  const tabs = async (count: number) => {
    for (let i = 0; i < count; i++) await page.keyboard.press('Tab');
  };

  await tabs(2);
  expect(await where()).toEqual(['coinfenla-list', '', 'Ethereum ETH']);
  await refresh();
  expect(await where()).toEqual(['coinfenla-list', '', 'Ethereum ETH']);
  // Past the list's credit, to the strip's second coin.
  await tabs(3);
  expect(await where()).toEqual(['coinfenla-list', 'strip', 'Ethereum ETH']);
  await refresh();
  expect(await where()).toEqual(['coinfenla-list', 'strip', 'Ethereum ETH']);
  // Past the strip's credit and the ticker's view, to the ticker's second coin: the loop stands at its start.
  await tabs(4);
  expect(await where()).toEqual(['coinfenla-ticker', '', 'Ethereum ETH']);
  await refresh();
  expect(await where()).toEqual(['coinfenla-ticker', '', 'Ethereum ETH']);
  expect(await page.locator('coinfenla-ticker .cfh-track').evaluate((track) => getComputedStyle(track).animationName)).toBe('none');
  // The next stop is the one after the coin, not the widget's first coin again.
  await tabs(1);
  expect(await focused(page)).toBe('Powered by CoinFenla');
});

test("a refresh that moves the focused coin keeps it whole in the ticker's view", async ({ page }) => {
  await page.clock.install();
  // From the second answer on, the 9th coin is 2nd: the coin with the focus moves to a new place in the run.
  let answers = 0;
  await page.route(`${API}/**`, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { coins: unknown[] };
    answers++;
    if (answers >= 2 && body.coins.length >= 9) body.coins.splice(1, 0, ...body.coins.splice(8, 1));
    await route.fulfill({ response, json: body });
  });
  await page.goto('/blank.html');
  await page.evaluate(() => {
    const before = document.createElement('button');
    before.id = 'before';
    before.textContent = 'Before';
    document.querySelector('main')?.append(before);
  });
  await add(page, [['coinfenla-ticker', { top: '10', api: `${API}/${unique('moves')}`, style: 'width: 600px' }]]);
  await expect(page.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  /** The focused coin: its name, its place in the first run, and how much of its row the view shows, 0 to 1. */
  const state = () =>
    page.evaluate(() => {
      const root = document.querySelector('coinfenla-ticker')?.shadowRoot;
      const row = root?.activeElement?.closest('li');
      const view = root?.querySelector('.cfh-view')?.getBoundingClientRect();
      if (!row || !view) return { coin: 'none', place: -1, row: 0 };
      const box = row.getBoundingClientRect();
      const shown = Math.max(0, Math.min(box.right, view.right) - Math.max(box.left, view.left)) / box.width;
      return { coin: row.querySelector('.cfh-name')?.textContent.trim() ?? '', place: [...(row.parentElement?.children ?? [])].indexOf(row), row: Math.round(shown * 100) / 100 };
    });
  // From the button before it: the view, then nine coins, to the 9th.
  await page.locator('#before').focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('Tab');
  const before = await state();
  expect(before.place).toBe(8);
  expect(before.row).toBe(1);
  for (let i = 0; i < 30 && answers < 2; i++) {
    await page.clock.runFor(5_000);
    await page.waitForTimeout(100);
  }
  expect(answers).toBeGreaterThanOrEqual(2);
  await expect.poll(async () => (await state()).place).toBe(1);
  // The same coin keeps the focus at its new place, and the view follows it there.
  expect(await state()).toEqual({ coin: before.coin, place: 1, row: 1 });
});

test('the ticker and the strip fill a flex parent, as they fill a block; the page’s own width still wins', async ({ page }) => {
  // Tall enough that every widget is on screen, so each draws its prices before it is measured.
  await page.setViewportSize({ width: 1100, height: 4000 });
  await page.goto('/blank.html');
  const contexts: Record<string, string> = {
    block: 'display: block',
    'flex row': 'display: flex',
    'flex row, items centred': 'display: flex; align-items: center',
    'flex column': 'display: flex; flex-direction: column',
    'flex column, items at the start': 'display: flex; flex-direction: column; align-items: flex-start',
    'plain grid': 'display: grid',
    '1fr grid': 'display: grid; grid-template-columns: 1fr',
  };
  const widths = await page.evaluate(
    async ({ contexts, api }) => {
      const main = document.querySelector('main');
      const make = (tag: string, attributes: Record<string, string>, style = ''): HTMLElement => {
        const widget = document.createElement(tag);
        for (const [name, value] of Object.entries({ ...attributes, api })) widget.setAttribute(name, value);
        if (style) widget.setAttribute('style', style);
        return widget;
      };
      const ticker = () => make('coinfenla-ticker', { top: '10' });
      const strip = () => make('coinfenla-list', { coins: 'bitcoin,ethereum,solana', layout: 'strip' });
      const holder = (style: string, ...children: Node[]): HTMLElement => {
        const div = document.createElement('div');
        div.setAttribute('style', `width: 600px; ${style}`);
        div.append(...children);
        main?.append(div);
        return div;
      };
      const measured: [string, HTMLElement][] = [];
      for (const [name, style] of Object.entries(contexts)) {
        measured.push([`ticker in a ${name}`, holder(style, ticker()).firstElementChild as HTMLElement]);
        measured.push([`strip in a ${name}`, holder(style, strip()).firstElementChild as HTMLElement]);
      }
      // A table cell beside another.
      const table = document.createElement('table');
      table.setAttribute('style', 'width: 600px; border-spacing: 0');
      table.innerHTML = '<tr><td style="padding: 0"></td><td style="padding: 0; width: 100px">Prices</td></tr>';
      const cell = table.querySelector('td');
      cell?.append(ticker());
      main?.append(table);
      measured.push(['ticker in a table cell', cell?.firstElementChild as HTMLElement]);
      // What the page sets wins: its own width, width="…", and a margin in a block.
      measured.push(['ticker with the page’s width: 300px', holder('display: flex', make('coinfenla-ticker', {}, 'width: 300px')).firstElementChild as HTMLElement]);
      measured.push(['ticker with width="300"', holder('display: flex', make('coinfenla-ticker', { width: '300' })).firstElementChild as HTMLElement]);
      measured.push(['ticker with a 20px margin', holder('display: block', make('coinfenla-ticker', {}, 'margin: 0 20px')).firstElementChild as HTMLElement]);
      // The others keep their size in a flex row: as narrow as 1.0.0 drew them there.
      measured.push(['price card in a flex row', holder('display: flex', make('coinfenla-price', { coin: 'bitcoin' })).firstElementChild as HTMLElement]);
      measured.push(['rows in a flex row', holder('display: flex', make('coinfenla-list', { coins: 'bitcoin' })).firstElementChild as HTMLElement]);
      measured.push(['converter in a flex row', holder('display: flex', make('coinfenla-converter', { coin: 'bitcoin' })).firstElementChild as HTMLElement]);
      // A neighbour in a flex row keeps its size; the ticker takes the rest.
      const nav = document.createElement('nav');
      nav.textContent = 'Home About';
      const pair = holder('display: flex; gap: 10px', nav, ticker());
      // A flex column of a fixed height: the widget is no taller, so what follows it stays put.
      const after = document.createElement('p');
      after.textContent = 'After';
      const tall = holder('display: flex; flex-direction: column; height: 500px', ticker(), after);
      const all = [...document.querySelectorAll('main *')].filter((node) => node.shadowRoot);
      for (let i = 0; i < 150 && !all.every((node) => node.shadowRoot?.querySelector<HTMLElement>('.cfh-card')?.dataset.state === 'data'); i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const width = (node: Element | null | undefined): number => node?.getBoundingClientRect().width ?? -1;
      const result: Record<string, number> = Object.fromEntries(measured.map(([name, node]) => [name, width(node)]));
      result['the neighbour'] = width(nav);
      result['ticker beside it'] = width(pair.lastElementChild);
      const tallTicker = tall.firstElementChild;
      const tallCard = tallTicker?.shadowRoot?.querySelector('.cfh-card')?.getBoundingClientRect();
      result['the ticker’s height in a fixed-height column, beyond its card'] = (tallTicker?.getBoundingClientRect().height ?? 0) - (tallCard?.height ?? 0);
      result['what follows it, below its card'] = after.getBoundingClientRect().top - (tallCard?.bottom ?? 0);
      return result;
    },
    { contexts, api: API },
  );
  console.log(`widths (${test.info().project.name}): ${JSON.stringify(widths)}`);
  for (const name of Object.keys(contexts)) {
    expect(widths[`ticker in a ${name}`], name).toBe(600);
    expect(widths[`strip in a ${name}`], name).toBe(600);
  }
  expect(widths['ticker in a table cell']).toBe(500);
  expect(widths['ticker with the page’s width: 300px']).toBe(300);
  expect(widths['ticker with width="300"']).toBe(300);
  expect(widths['ticker with a 20px margin']).toBe(560);
  expect([widths['price card in a flex row'], widths['rows in a flex row'], widths['converter in a flex row']]).toEqual([200, 200, 200]);
  expect((widths['the neighbour'] ?? 0) + 10 + (widths['ticker beside it'] ?? 0)).toBeCloseTo(600, 1);
  expect(widths['the neighbour']).toBeGreaterThan(50);
  expect(widths['the ticker’s height in a fixed-height column, beyond its card']).toBe(0);
  expect(widths['what follows it, below its card']).toBeGreaterThanOrEqual(0);
  expect(widths['what follows it, below its card']).toBeLessThan(40);
});

test('fills a sandboxed frame, as Google Sites hosts it', async ({ page }) => {
  await page.goto('/blank.html');
  const origin = new URL(page.url()).origin;
  const html =
    `<!doctype html><style>html,body{margin:0}</style><script type="module" src="${origin}/dist/coinfenla-widget.js" crossorigin="anonymous"></script>` +
    `<coinfenla-ticker top="10" theme="light" api="${API}"></coinfenla-ticker>` +
    `<coinfenla-list coins="bitcoin,ethereum,solana" layout="strip" theme="light" api="${API}"></coinfenla-list>`;
  await page.evaluate((srcdoc) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('style', 'width: 500px; height: 400px; border: 0');
    frame.srcdoc = srcdoc;
    document.querySelector('main')?.append(frame);
  }, html);
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  await expect(frame.locator('coinfenla-list .cfh-item')).toHaveCount(3);
  for (const tag of ['coinfenla-ticker', 'coinfenla-list']) {
    expect(await frame.locator(tag).evaluate((node) => node.getBoundingClientRect().width), tag).toBe(500);
  }
});

/**
 * The six codes of the Google Sites guide, where each widget sits in a box of fixed height: theme light, USD. Each
 * kind of widget, its tag after the coinfenla- prefix.
 */
const KIT: [string, string, Record<string, string>][] = [
  ['ticker', 'ticker', { top: '10' }],
  ['price card', 'price', { coin: 'bitcoin', chart: 'none' }],
  ['price card with the 7-day line', 'price', { coin: 'ethereum', chart: '7d' }],
  ['list, top 10', 'list', { top: '10', layout: 'rows' }],
  ['strip', 'list', { coins: 'bitcoin,ethereum,solana', layout: 'strip' }],
  ['converter', 'converter', { coin: 'bitcoin' }],
];

/**
 * Each of the kit's widgets' heights at 1000, 480 and 240 px: on a page with this build (blank), or on a page with
 * 1.0.0's build as released (baseline).
 */
async function heights(page: Page, path: string): Promise<{ ready: boolean; heights: Record<string, number> }> {
  // Tall enough that every widget is on screen at once: they only ask while seen.
  await page.setViewportSize({ width: 1100, height: 8000 });
  await page.goto(path);
  return page.evaluate(
    async ({ kit, api }) => {
      const main = document.querySelector('main');
      const widgets: [string, HTMLElement][] = [];
      for (const width of [1000, 480, 240]) {
        for (const [name, kind, attributes] of kit) {
          const box = document.createElement('div');
          box.setAttribute('style', `width: ${String(width)}px`);
          const widget = document.createElement(`coinfenla-${kind}`);
          for (const [key, value] of Object.entries({ ...attributes, currency: 'USD', theme: 'light', api })) widget.setAttribute(key, value);
          box.append(widget);
          main?.append(box);
          widgets.push([`${name} at ${String(width)}`, widget]);
        }
      }
      const ready = () => widgets.every(([, widget]) => widget.shadowRoot?.querySelector<HTMLElement>('.cfh-card')?.dataset.state === 'data');
      for (let i = 0; i < 150 && !ready(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
      // The logos are refused here: every coin shows its letter, in both builds alike.
      return { ready: ready(), heights: Object.fromEntries(widgets.map(([key, widget]) => [key, widget.getBoundingClientRect().height])) };
    },
    { kit: KIT, api: API },
  );
}

test('no widget is taller than 1.0.0 drew it, at 1000, 480 and 240 px wide (rule 1)', async ({ page }) => {
  // Each widget held to the height 1.0.0's own build (test/fixtures) draws it at, with the same settings.
  const before = await heights(page, '/baseline.html');
  const now = await heights(page, '/blank.html');
  expect([before.ready, now.ready]).toEqual([true, true]);
  const rounded = (values: Record<string, number>) => Object.values(values).map((value) => Math.round(value * 100) / 100);
  console.log(`heights (${test.info().project.name}), 1.0.0: ${JSON.stringify(rounded(before.heights))}; now: ${JSON.stringify(rounded(now.heights))}`);
  expect(Object.keys(now.heights)).toHaveLength(18);
  for (const [key, height] of Object.entries(now.heights)) expect(height, key).toBeLessThanOrEqual((before.heights[key] ?? 0) + 0.01);
});

test('the mark has a ring in the dark theme, on its card and on a dark page, and none in the light theme', async ({ page }) => {
  await page.goto('/blank.html');
  await page.addStyleTag({ content: 'body { background: #121212 }' });
  await add(page, [
    ['coinfenla-price', { coin: 'bitcoin', api: API, theme: 'light' }],
    ['coinfenla-price', { coin: 'bitcoin', api: API, theme: 'dark' }],
    ['coinfenla-price', { coin: 'bitcoin', api: API, theme: 'dark', background: 'transparent' }],
    ['coinfenla-price', { coin: 'bitcoin', api: API }],
  ]);
  await expect(page.locator('coinfenla-price .cfh-price')).toHaveCount(4);
  const ring = (index: number) => page.locator('coinfenla-price').nth(index).locator('.cfh-mark').evaluate((mark) => getComputedStyle(mark).boxShadow);
  // The dark theme's muted colour, 1 px round the tile.
  const MUTED_RING = /^rgb\(163, 156, 142\) 0px 0px 0px 1px$/;
  expect(await ring(0)).toBe('none');
  expect(await ring(1)).toMatch(MUTED_RING);
  expect(await ring(2)).toMatch(MUTED_RING);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await ring(3)).toMatch(MUTED_RING);
  expect(await ring(0)).toBe('none');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await ring(3)).toBe('none');
});

interface Layouts {
  cfhRead: () => string;
  cfhDuring?: string;
}

/**
 * Every widget's size, its card's, its first price's and that price's colour and class, read in the page. Sizes to
 * a hundredth of a pixel: the ticker's moving track adds float noise below that.
 */
function readLayouts(): string {
  const size = (node: Element | null | undefined): number[] => {
    const box = node?.getBoundingClientRect();
    return box ? [box.width, box.height].map((value) => Math.round(value * 100) / 100) : [];
  };
  return JSON.stringify(
    [...document.querySelectorAll('main > *')].map((widget) => {
      const root = widget.shadowRoot;
      const price = root?.querySelector('.cfh-price');
      const style = price ? getComputedStyle(price) : null;
      return {
        widget: size(widget),
        card: size(root?.querySelector('.cfh-card')),
        price: size(price),
        font: style?.fontSize,
        text: price?.textContent,
        color: style?.color,
        flash: price?.className,
      };
    }),
  );
}

test('a price that changes takes its colour for about a second, with nothing moving, and stays still with reduced motion', async ({ page }) => {
  await page.clock.install();
  await page.goto('/blank.html');
  // Every answer of this scenario 1% above the one before.
  const api = `${API}/${unique('moving')}`;
  await add(page, [
    ['coinfenla-price', { coin: 'bitcoin', api, theme: 'light' }],
    ['coinfenla-list', { coins: 'bitcoin,ethereum', api, theme: 'light' }],
    ['coinfenla-ticker', { coins: 'bitcoin,ethereum', api, theme: 'light', style: 'width: 600px' }],
  ]);
  const price = page.locator('coinfenla-price .cfh-price');
  await expect(price).toHaveText(BITCOIN);
  await expect(page.locator('coinfenla-ticker .cfh-tick').first()).toBeVisible();
  await page.evaluate(`window.cfhRead = ${readLayouts.toString()}`);
  const read = () => page.evaluate(() => JSON.parse((window as unknown as Layouts).cfhRead()) as Record<string, unknown>[]);
  /** Reads the layouts as the next refresh writes the price card's price: the colour as it starts. */
  const watch = () =>
    page.evaluate(() => {
      const layouts = window as unknown as Layouts;
      const node = document.querySelector('coinfenla-price')?.shadowRoot?.querySelector('.cfh-price');
      if (!node) throw new Error('no price');
      new MutationObserver((_, observer) => {
        observer.disconnect();
        layouts.cfhDuring = layouts.cfhRead();
      }).observe(node, { childList: true, characterData: true, subtree: true });
    });
  const during = () => page.evaluate(() => JSON.parse((window as unknown as Layouts).cfhDuring ?? '[]') as Record<string, unknown>[]);
  /** Runs the clock to the next refresh: the page's beat is 60 to 70 s, and the fake clock drifts a little from it. */
  const refresh = async (text: string) => {
    for (let i = 0; i < 20 && (await price.textContent()) !== text; i++) {
      await page.clock.runFor(5_000);
      await page.waitForTimeout(100);
    }
    await expect(price).toHaveText(text);
  };
  const INK = 'rgb(19, 24, 64)';
  const UP = 'rgb(7, 117, 86)';

  const before = await read();
  expect(before.map((widget) => [widget.color, widget.flash])).toEqual(Array(3).fill([INK, 'cfh-price']));
  await watch();
  await refresh('$86,952.89');
  const changed = await during();
  expect(changed.map((widget) => [widget.text, widget.color, widget.flash])).toEqual(Array(3).fill(['$86,952.89', UP, 'cfh-price cfh-rise']));
  // About a second later the colour is back, and the class gone with its animation.
  await expect.poll(() => price.getAttribute('class'), { timeout: 5_000 }).toBe('cfh-price');
  const after = await read();
  expect(after.map((widget) => [widget.color, widget.flash])).toEqual(Array(3).fill([INK, 'cfh-price']));
  // Before, during and after: the same sizes everywhere (the same number of digits, in tabular figures).
  const sizes = (layouts: Record<string, unknown>[]) => layouts.map(({ widget, card, price: shown, font }) => [widget, card, shown, font]);
  expect(sizes(changed)).toEqual(sizes(before));
  expect(sizes(after)).toEqual(sizes(before));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watch();
  await refresh('$87,822.42');
  expect((await during()).map((widget) => [widget.color, widget.flash])).toEqual(Array(3).fill([INK, 'cfh-price']));
});

test('takes the colours, the corner radius and the font a page sets, in either theme', async ({ page }) => {
  await page.goto('/blank.html');
  const chosen: Record<string, string> = {
    '--coinfenla-surface': 'rgb(255, 250, 240)',
    '--coinfenla-surface-2': 'rgb(250, 240, 230)',
    '--coinfenla-line': 'rgb(200, 190, 180)',
    '--coinfenla-ink': 'rgb(10, 20, 30)',
    '--coinfenla-ink-2': 'rgb(40, 50, 60)',
    '--coinfenla-muted': 'rgb(90, 80, 70)',
    '--coinfenla-accent': 'rgb(120, 30, 40)',
    '--coinfenla-accent-soft': 'rgb(240, 220, 225)',
    '--coinfenla-up': 'rgb(0, 100, 0)',
    '--coinfenla-down': 'rgb(150, 0, 0)',
    '--coinfenla-flat': 'rgb(100, 100, 120)',
    '--coinfenla-radius': '3px',
    '--coinfenla-font': 'Georgia, serif',
  };
  // In the page's own CSS, on the elements, as the README says.
  await page.addStyleTag({ content: `coinfenla-list { ${Object.entries(chosen).map(([name, value]) => `${name}: ${value}`).join('; ')} }` });
  await add(page, [
    ['coinfenla-list', { coins: 'bitcoin,tether,flatcoin,quietcoin', api: API, theme: 'light' }],
    ['coinfenla-list', { coins: 'bitcoin,tether,flatcoin,quietcoin', api: API, theme: 'dark' }],
    ['coinfenla-list', { coins: 'bitcoin,tether', layout: 'strip', api: API }],
  ]);
  await expect(page.locator('coinfenla-list .cfh-item')).toHaveCount(10);
  const drawn = (list: number, selector: string, property: string) =>
    page
      .locator('coinfenla-list')
      .nth(list)
      .locator(selector)
      .first()
      .evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);
  for (const list of [0, 1]) {
    const item = (n: number) => `.cfh-item:nth-child(${String(n)})`;
    expect(
      [
        await drawn(list, '.cfh-card', 'background-color'),
        await drawn(list, '.cfh-badge', 'background-color'),
        await drawn(list, '.cfh-card', 'border-top-color'),
        await drawn(list, '.cfh-name', 'color'),
        await drawn(list, '.cfh-badge', 'color'),
        await drawn(list, '.cfh-sym', 'color'),
        await drawn(list, `${item(4)} .cfh-logo`, 'color'),
        await drawn(list, `${item(4)} .cfh-logo`, 'background-color'),
        await drawn(list, `${item(2)} .cfh-chg`, 'color'),
        await drawn(list, `${item(1)} .cfh-chg`, 'color'),
        await drawn(list, `${item(3)} .cfh-chg`, 'color'),
        await drawn(list, '.cfh-card', 'border-top-left-radius'),
        await drawn(list, '.cfh-card', 'font-family'),
      ],
      list ? 'dark' : 'light',
    ).toEqual(Object.values(chosen));
  }
  // The corners inside the card follow its radius: the strip's cells at three quarters of it.
  expect(await drawn(2, '.cfh-item', 'background-color')).toBe(chosen['--coinfenla-surface-2']);
  expect(await drawn(2, '.cfh-item', 'border-top-left-radius')).toBe('2.25px');
});
