/** The kinds with a drawing of their own: the chart, and the coins in 3D (src/late.ts). */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';
import { API, box, calls, LINK, offline, ready, site, style, unique, watchErrors } from './pages';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const chart = (attributes: string, api = API): string => `<coinfenla-chart ${attributes} api="${api}">Data by ${LINK}</coinfenla-chart>`;
/** Its candles are drawn, not those of before. */
const drawnNow = (widget: Locator): Promise<void> => expect(widget.locator('.cfh-plot')).toHaveAttribute('aria-busy', 'false');
const press = (widget: Locator, name: string): Promise<void> => widget.getByRole('button', { name, exact: true }).click();

// Sizes are the same on any screen, and one pixel for one makes the largest pages here a quarter of the work.
test.use({ deviceScaleFactor: 1 });
test.beforeEach(({ page }) => offline(page));

for (const font of ['Georgia, serif', 'Verdana, sans-serif', '"Courier New", monospace']) {
  test(`a chart is 430 px high in every place, and nothing in it is cut, sticks out or lies over something else, in ${font}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1300, height: 9000 });
    const widths = [240, 300, 360, 480, 700, 1100];
    const coins = ['bitcoin', 'tinycoin', 'longcoin', 'flatcoin'];
    await site(page, widths.map((width) => `<div style="width: ${width}px">${coins.map((coin) => chart(`coin="${coin}"${coin === 'longcoin' ? ' currency="INR"' : ''}`)).join('')}</div>`).join(''), `body { font-family: ${font} }`);
    await ready(page);
    const faults = await page.evaluate(async () => {
      const found: string[] = [];
      const hosts = [...document.querySelectorAll('coinfenla-chart')];
      const roots = hosts.map((host) => host.shadowRoot).filter((root) => root !== null);
      const settled = async (): Promise<void> => {
        for (let i = 0; i < 100 && roots.some((root) => root.querySelector('.cfh-plot')?.getAttribute('aria-busy') !== 'false'); i++) await new Promise((resolve) => setTimeout(resolve, 50));
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      };
      for (const mode of ['Simple', 'Advanced']) {
        for (const period of ['24H', '7D', '1M', '1Y', 'ALL']) {
          for (const root of roots) for (const button of root.querySelectorAll('button')) if ([mode, period].includes(button.textContent)) button.click();
          await settled();
          hosts.forEach((host) => {
            const root = host.shadowRoot;
            const frame = host.getBoundingClientRect();
            const plot = root?.querySelector('.cfh-plot')?.getBoundingClientRect();
            const say = (what: string): void => void found.push(`${host.getAttribute('coin') ?? ''} ${Math.round(frame.width)} px, ${mode} ${period}: ${what}`);
            if (frame.height !== 430) say(`${frame.height} px high`);
            if (!plot || plot.height < 190) say(`a plot of ${plot?.height ?? 0} px`);
            const pressed = [...(root?.querySelectorAll('[aria-pressed="true"]') ?? [])].map((node) => node.textContent);
            if (pressed.join() !== `${mode},${period}`) say(`pressed: ${pressed.join()}`);
            const texts = [...(root?.querySelectorAll('.cfh-plot text') ?? [])].map((node) => [node.textContent, node.getBoundingClientRect()] as const);
            if (texts.length < 4) say(`${texts.length} words in the plot`);
            texts.forEach(([words, at], i) => {
              if (plot && (at.left < plot.left - 1 || at.right > plot.right + 1 || at.top < plot.top - 1 || at.bottom > plot.bottom + 2)) say(`"${words}" sticks out by ${[plot.left - at.left, at.right - plot.right, plot.top - at.top, at.bottom - plot.bottom].map((by) => by.toFixed(1)).join()}`);
              for (const [others, by] of texts.slice(i + 1)) {
                const over = [Math.min(at.right, by.right) - Math.max(at.left, by.left), Math.min(at.bottom, by.bottom) - Math.max(at.top, by.top)];
                // A line of letters is higher than its figures: a few pixels of that may meet
                if ((over[0] ?? 0) > 1 && (over[1] ?? 0) > 4) say(`"${words}" lies over "${others}"`);
              }
            });
            for (const node of root?.querySelectorAll<HTMLElement>('.cfh-fig, .cfh-chg, .cfh-say, .cfh-now, button') ?? []) {
              if (node.scrollWidth > node.clientWidth + 1 && node.clientWidth) say(`cut: ${node.textContent}`);
              if (node.getBoundingClientRect().right > frame.right + 0.6) say(`sticks out: ${node.textContent}`);
              if (node.matches('button') && node.getBoundingClientRect().height < 24) say(`too small to tap: ${node.textContent}`);
            }
          });
        }
      }
      return found;
    });
    expect(faults).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('a chart says its period in words, and the candle a visitor points at, by pointer and by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await site(page, chart('coin="bitcoin"'));
  await ready(page);
  const widget = page.locator('coinfenla-chart');
  const say = widget.locator('.cfh-say');
  await drawnNow(widget);
  await expect(widget.locator('.cfh-fig')).toHaveText('$48,658.04');
  await expect(widget.locator('.cfh-now .cfh-chg')).toHaveText('▼−2.55% 24h');
  await expect(say).toHaveText('Is that a lot? Not really. It falls this much about once a week.');
  await press(widget, '7D');
  await expect(say).toHaveText('Up 8.5% in 7 days.');
  await expect(widget.locator('.cfh-now .cfh-chg')).toHaveText('▲+8.46% 7d');
  await press(widget, 'Advanced');
  await expect(say).toHaveText('Up 8.5% in 7 days. Each candle covers 2 hours; the line is the average of the last ten.');
  await press(widget, 'ALL');
  await expect(say).toHaveText('From $92.50 in Mar 2013 to $48,658 now. Each candle covers a month; the line is the average of the last ten.');
  await press(widget, '1Y');
  await expect(say).toHaveText('Down 44.7% in a year. Each candle covers 3 days; the line is the average of the last ten.');
  // The first candle of the year, then the last, then back out
  const plot = widget.locator('.cfh-plot');
  const at = await box(plot);
  await page.mouse.move(at.x + 2, at.y + 100);
  await expect(say).toHaveText('29 Dec 2025: open $87,948, high $90,395, low $86,803, close $87,646');
  await expect(widget.locator('.cfh-cross')).toHaveAttribute('visibility', 'visible');
  await page.mouse.move(at.x + 2, at.y - 40);
  await expect(say).toHaveText(/^Down 44\.7%/);
  await plot.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(say).toHaveText(/^27 Dec 2026: open \$49,345, .* close \$48,658$/);
  await page.keyboard.press('ArrowLeft');
  await expect(say).toHaveText(/^24 Dec 2026: /);
  await page.keyboard.press('Home');
  await expect(say).toHaveText(/^29 Dec 2025: /);
  // The same for a screen reader, whole
  await expect(plot).toHaveAttribute('aria-valuetext', '29 Dec 2025: open $87,948, high $90,395, low $86,803, close $87,646');
  await expect(plot).toHaveAttribute('aria-label', "Bitcoin's price, the last year");
  await page.keyboard.press('Tab');
  await expect(say).toHaveText(/^Down 44\.7%/);
});

test('a chart asks once for each period, and once for two charts of the same coin', async ({ page, request }) => {
  const api = unique('t');
  await site(page, chart('coin="bitcoin"', api) + chart('coin="bitcoin" mode="advanced"', api));
  await ready(page);
  const widget = page.locator('coinfenla-chart').first();
  for (const period of ['7D', '1M', '24H', '7D']) {
    await press(widget, period);
    await drawnNow(widget);
  }
  expect((await calls(request, api)).filter((query) => query.includes('period'))).toEqual(['24h', '7d', '1m'].map((period) => `?coin=bitcoin&period=${period}&currency=USD`));
});

test('a chart without candles keeps its price and says so, and a young coin says since when', async ({ page }) => {
  await site(page, chart('coin="bitcoin" period="7d"', `${API}/nochart`) + chart('coin="bitcoin" period="1y"', `${API}/empty`) + chart('coin="ethereum" mode="advanced" period="1y"', `${API}/young`));
  await ready(page);
  const [none, empty, young] = [0, 1, 2].map((i) => page.locator('coinfenla-chart').nth(i)) as [Locator, Locator, Locator];
  await expect(none.locator('.cfh-say')).toHaveText("The chart isn't available right now.");
  await expect(none.locator('.cfh-now .cfh-chg')).toHaveText('▲+8.46% 7d');
  await expect(empty.locator('.cfh-say')).toHaveText('No chart of this coin yet.');
  await expect(empty.locator('.cfh-fig')).toHaveText('$48,658.04');
  await expect(young.locator('.cfh-say')).toHaveText(/^Down \d+\.\d% since 29 Aug 2026\. Each candle covers 3 days/);
  await expect(young.locator('.cfh-now .cfh-chg')).toHaveText(/ since 29 Aug 2026$/);
});

test("a drawing's file loads once, only when such a widget comes near the screen", async ({ page }) => {
  const files: string[] = [];
  page.on('request', (sent) => {
    const name = /\/dist\/(.*)$/.exec(sent.url())?.[1];
    if (name) files.push(name);
  });
  await site(page, `<coinfenla-price coin="bitcoin" api="${API}"></coinfenla-price><div style="height: 3000px"></div>${chart('coin="bitcoin"')}${chart('coin="ethereum"')}<div style="height: 3000px"></div><coinfenla-movers api="${API}"></coinfenla-movers><coinfenla-price coin="xrp" size="coin" api="${API}"></coinfenla-price>`);
  await expect(page.locator('coinfenla-price').first().locator('.cfh-card')).toHaveAttribute('data-state', 'data');
  expect(files).toEqual(['coinfenla-widget.js']);
  await ready(page);
  expect(files).toEqual(['coinfenla-widget.js', `${version}-chart.js`, `${version}-coin.js`]);
});

test("a file that isn't there comes from CoinFenla's own address; refused or changed, it leaves the price card and the list", async ({ page }) => {
  const errors = watchErrors(page);
  const widgets = chart('coin="bitcoin"') + `<coinfenla-movers api="${API}"></coinfenla-movers><coinfenla-price coin="xrp" size="coin" api="${API}"></coinfenla-price>`;
  await page.route(`**/dist/${version}-*.js`, (route) => route.abort());
  await page.route(`https://widgets.coinfenla.com/${version}-*.js`, (route) =>
    route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(`dist/${route.request().url().split('/').pop() ?? ''}`) }),
  );
  await site(page, widgets);
  await ready(page);
  await expect(page.locator('coinfenla-chart .cfh-plot')).toBeVisible();
  await expect(page.locator('coinfenla-movers .cfh-stage')).toHaveCount(2);
  // A file somebody has changed on its way: the browser refuses it by its hash
  await page.route(`https://widgets.coinfenla.com/${version}-*.js`, (route) => route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: 'document.title = "taken over"' }));
  await site(page, widgets);
  await ready(page);
  await expect(page.locator('coinfenla-chart .cfh-stops li')).toHaveCount(4);
  await expect(page.locator('coinfenla-chart .cfh-fig')).toHaveText('$48,658.04');
  await expect(page.locator('coinfenla-movers .cfh-title')).toHaveText(['Venice Token', 'Starknet']);
  await expect(page.locator('coinfenla-price .cfh-stops li')).toHaveCount(4);
  await expect(page).toHaveTitle('A site');
  expect(errors.filter((error) => !/integrity/i.test(error))).toEqual([]);
});

const FACES = 'coinfenla-movers, coinfenla-price';
const PLACES = [[240, 300, 330, 331], [400, 401, 440, 441], [520, 521, 700]];
for (const [font, widths] of ['Georgia, serif', 'Verdana, sans-serif', '"Courier New", monospace'].flatMap((name) => PLACES.map((some) => [name, some] as const))) {
  test(`the coins in 3D have one height whatever the coin, and their words fit, in ${font}, ${widths.join(', ')} px wide`, async ({ page }) => {
    // Many of them on one page: they stand still
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1000, height: 9000 });
    const coins = ['bitcoin', 'tinycoin', 'longcoin', 'quietcoin', 'haltcoin', 'tether'];
    await site(
      page,
      widths
        .map((width) => `<div style="width: ${width}px"><coinfenla-movers api="${API}/old">Data by ${LINK}</coinfenla-movers>${coins.map((coin) => `<coinfenla-price coin="${coin}" size="coin" api="${API}">Data by ${LINK}</coinfenla-price>`).join('')}</div>`)
        .join(''),
      `body { font-family: ${font} }`,
    );
    await ready(page);
    const faults = await page.locator(FACES).evaluateAll((hosts) =>
      hosts.flatMap((host) => {
        const frame = host.getBoundingClientRect();
        const found: string[] = [];
        const say = (what: string): void => void found.push(`${host.localName} ${host.getAttribute('coin') ?? ''} ${frame.width}: ${what}`);
        if (frame.height !== (host.localName === 'coinfenla-movers' ? 300 : 200)) say(`${frame.height} px high`);
        for (const node of host.shadowRoot?.querySelectorAll<HTMLElement>('.cfh-fig, .cfh-chg, .cfh-say, .cfh-hint, .cfh-about small, .cfh-about strong, .cfh-foot, .cfh-stage') ?? []) {
          const at = node.getBoundingClientRect();
          if (!at.width) continue;
          if (at.right > frame.right + 0.6 || at.left < frame.left - 0.6 || at.bottom > frame.bottom + 0.6 || at.top < frame.top - 0.6) say(`sticks out: ${node.className} ${node.textContent}`);
          if (node.scrollWidth > node.clientWidth + 1 && node.clientWidth && !node.matches('.cfh-stage')) say(`cut: ${node.textContent}`);
        }
        // The price is what is read first: never smaller than the name over it
        const [figure, title] = ['.cfh-fig', '.cfh-title'].map((part) => host.shadowRoot?.querySelector(part)).map((node) => (node ? parseFloat(getComputedStyle(node).fontSize) : 0)) as [number, number];
        if (host.getAttribute('coin') === 'bitcoin' && figure <= title) say(`a price of ${figure} px under a name of ${title} px`);
        return found;
      }),
    );
    expect(faults).toEqual([]);
  });
}

const turned = (widget: Locator): Promise<string> => widget.locator('.cfh-disc').first().evaluate((node) => (node as HTMLElement).style.transform);

test('a coin turns over at a press, a key and a pull, and has the change on its back', async ({ page }) => {
  await site(page, `<coinfenla-price coin="bitcoin" size="coin" api="${API}">Data by ${LINK}</coinfenla-price>`);
  await ready(page);
  const widget = page.locator('coinfenla-price');
  const coin = widget.getByRole('button', { name: 'Turn the Bitcoin coin over' });
  await expect(widget.locator('.cfh-words')).toHaveText('24 hours−2.6%');
  await expect.poll(() => turned(widget)).toBe('rotateY(-20deg)');
  await coin.click();
  expect(await turned(widget)).toBe('rotateY(160deg)');
  await coin.press('Enter');
  expect(await turned(widget)).toBe('rotateY(340deg)');
  // Pulled to the side it follows the pointer, and settles on the side it then shows
  const at = await box(coin);
  await page.mouse.move(at.x + 20, at.y + 80);
  await page.mouse.down();
  await page.mouse.move(at.x + 170, at.y + 80, { steps: 5 });
  expect(await turned(widget)).toBe('rotateY(475deg)');
  await page.mouse.up();
  expect(await turned(widget)).toBe('rotateY(520deg)');
  await coin.press('Space');
  expect(await turned(widget)).toBe('rotateY(700deg)');
});

test("the day's biggest rise stands and its biggest fall lies there, once it has been seen to fall", async ({ page }) => {
  // The logos as CoinFenla's own host sends them, in red
  const red = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#c80000"/></svg>';
  const asked: string[] = [];
  await page.route('https://widgets.coinfenla.com/coin-logos/**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: red });
  });
  await site(page, `<div style="height: 2000px"></div><coinfenla-movers api="${API}">Data by ${LINK}</coinfenla-movers><div style="height: 2000px"></div>`);
  const widget = page.locator('coinfenla-movers');
  const running = (): Promise<number> => widget.evaluate((node) => (node.shadowRoot?.getAnimations() ?? []).filter(({ playState }) => playState === 'running').length);
  await expect(widget.locator('.cfh-card')).toHaveClass(/cfh-late/);
  expect(await running()).toBe(0);
  await ready(page);
  await expect(widget.locator('.cfh-about')).toHaveText(['Biggest rise todayVenice Token+5.23%', 'Biggest fall todayStarknet−10.59%']);
  // It falls, then lies; the other one sways, and both catch the light
  const lies = widget.locator('.cfh-fallen .cfh-disc');
  await expect.poll(() => lies.evaluate((node) => node.getAnimations().length)).toBe(1);
  await expect.poll(() => lies.evaluate((node) => node.getAnimations().length), { timeout: 8_000 }).toBe(0);
  expect(await lies.evaluate((node) => (node as HTMLElement).style.transform)).toContain('rotateX(66deg)');
  expect(await running()).toBeGreaterThan(0);
  // Their logos large, and the edges in their colour
  expect(asked.map((url) => /coin-logos\/(.*?)\.png/.exec(url)?.[1])).toEqual(['large/venice-token', 'large/starknet']);
  await expect.poll(() => widget.locator('.cfh-stage').evaluateAll((all) => all.map((node) => (node as HTMLElement).style.getPropertyValue('--edge')))).toEqual(['rgb(196 0 0)', 'rgb(196 0 0)']);
  // Off the screen nothing moves
  await page.evaluate(() => {
    scrollTo(0, 0);
  });
  await expect.poll(running).toBe(0);
});

test('a coin has depth: lying there it is higher than a flat picture of it, by its edge', async ({ page, browserName }) => {
  // The tests' WebKit for Windows draws without depth; Safari, and WebKit on Linux and Macs, have it
  test.skip(browserName === 'webkit' && process.platform === 'win32', 'no depth in this engine');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await site(page, `<div style="width: 600px"><coinfenla-movers api="${API}">Data by ${LINK}</coinfenla-movers></div>`, 'body { background: #fff }');
  await ready(page);
  const stage = page.locator('coinfenla-movers .cfh-fallen');
  await stage.locator('.cfh-shadow').evaluate((node) => {
    node.remove();
  });
  const size = await stage.locator('.cfh-disc').evaluate((node) => (node as HTMLElement).offsetHeight);
  const picture = (await stage.screenshot()).toString('base64');
  // How many lines of the picture have something of the coin
  const lines = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixels = context?.getImageData(0, 0, image.width, image.height).data ?? [];
    return Array.from({ length: image.height }, (_, y) => y).filter((y) => Array.from({ length: image.width }, (_, x) => pixels[(y * image.width + x) * 4 + 1] ?? 255).some((green) => green < 200)).length;
  }, picture);
  const flat = size * Math.cos((66 * Math.PI) / 180);
  expect(lines).toBeGreaterThan(flat + 10);
  expect(lines).toBeLessThan(flat + 24);
});

test('for visitors who ask for less motion the coins stand still, and still turn over', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await site(page, `<coinfenla-movers api="${API}">Data by ${LINK}</coinfenla-movers><coinfenla-price coin="bitcoin" size="coin" api="${API}"></coinfenla-price>`);
  await ready(page);
  await page.waitForTimeout(300);
  expect(await page.locator(FACES).evaluateAll((all) => all.flatMap((node) => node.shadowRoot?.getAnimations() ?? []).length)).toBe(0);
  const widget = page.locator('coinfenla-price');
  expect(await turned(widget)).toBe('rotateY(-20deg)');
  await widget.getByRole('button').click();
  expect(await turned(widget)).toBe('rotateY(160deg)');
  expect(await style(widget.locator('.cfh-disc'), 'transition-duration')).toBe('0s');
});

test('on a day when no large coin rose, the fallen one lies there alone', async ({ page }) => {
  await site(page, `<coinfenla-movers api="${API}/falling">Data by ${LINK}</coinfenla-movers>`);
  await ready(page);
  await expect(page.locator('coinfenla-movers .cfh-half').first()).toBeHidden();
  await expect(page.locator('coinfenla-movers .cfh-about').nth(1)).toHaveText(/^Biggest fall todayStarknet/);
});

test('the chart and the coins work under the strictest policy, with no styles allowed at all', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/csp.html');
  await page.evaluate((api) => {
    for (const [tag, attributes] of [
      ['chart', { coin: 'bitcoin', mode: 'advanced' }],
      ['movers', {}],
      ['price', { coin: 'xrp', size: 'coin' }],
    ] as const) {
      const widget = document.createElement(`coinfenla-${tag}`);
      for (const [name, value] of Object.entries({ ...attributes, api })) widget.setAttribute(name, value);
      document.body.append(widget);
    }
  }, API);
  await ready(page);
  await expect(page.locator('coinfenla-chart .cfh-body')).toHaveCount(2);
  expect(await style(page.locator('coinfenla-movers .cfh-disc').first(), 'transform-style')).toBe('preserve-3d');
  expect((await box(page.locator('coinfenla-chart'))).height).toBe(430);
  expect(errors).toEqual([]);
});

for (const [name, css] of [
  ['white', 'body { background: #fff; color: #222 }'],
  ['dark', 'body { background: #0b0e13; color: #e9ebf1 }'],
] as const) {
  test(`the chart and the coins have no accessibility violations (axe) on a ${name} page`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await site(page, `<h1>A page</h1>${chart('coin="bitcoin"')}${chart('coin="ethereum" mode="advanced" period="1y"')}<coinfenla-movers api="${API}"></coinfenla-movers><coinfenla-price coin="bitcoin" size="coin" api="${API}"></coinfenla-price>`, css);
    await ready(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

test('a refresh keeps the candle a visitor points at, and the page stays as high as it was', async ({ page }) => {
  await page.clock.install();
  await site(page, `<div style="min-height: 430px">${chart('coin="bitcoin" period="7d"', `${API}/moving-${Math.random().toString(36).slice(2)}`)}</div><p id="after">After</p>`);
  await ready(page);
  const widget = page.locator('coinfenla-chart');
  await drawnNow(widget);
  const top = (await box(page.locator('#after'))).y;
  await widget.locator('.cfh-plot').focus();
  await page.keyboard.press('Home');
  const words = await widget.locator('.cfh-say').textContent();
  const price = await widget.locator('.cfh-fig').textContent();
  await page.clock.runFor(75_000);
  await expect(widget.locator('.cfh-fig')).not.toHaveText(price ?? '');
  await expect(widget.locator('.cfh-say')).toHaveText(words ?? '');
  expect((await box(page.locator('#after'))).y).toBe(top);
});
