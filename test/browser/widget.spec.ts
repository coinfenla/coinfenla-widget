import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { API, box, calls, LINK, nextKey, offline, ready, site, style, TAGS, unique, watchErrors } from './pages';

// A 1×1 PNG, standing in for a logo from widgets.coinfenla.com.
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test.beforeEach(({ page }) => offline(page));

test('the code a site pastes becomes the widgets, each asking no more than it shows', async ({ page, request }) => {
  const errors = watchErrors(page);
  const api = unique('t');
  await site(
    page,
    `<coinfenla-ticker top="5" api="${api}">Data by ${LINK}</coinfenla-ticker>
     <coinfenla-price coin="bitcoin" api="${api}"></coinfenla-price>
     <coinfenla-price coin="ethereum" size="row" api="${api}"></coinfenla-price>
     <coinfenla-list coins="bitcoin,xrp,tether" api="${api}"></coinfenla-list>
     <coinfenla-list show="losers" top="4" tap="none" hide="week" api="${api}"></coinfenla-list>
     <coinfenla-converter coin="bitcoin" currency="INR" api="${api}"></coinfenla-converter>`,
  );
  await ready(page);
  const card = page.locator('coinfenla-price').first();
  await expect(card.locator('.cfh-title')).toHaveText('Bitcoin');
  await expect(card.locator('.cfh-fig')).toHaveText('$48,658.04');
  await expect(card.locator('.cfh-main > .cfh-chg')).toHaveText('▼−2.55% 24h');
  await expect(card.locator('.cfh-say')).toHaveText('Is that a lot? Not really. It falls this much about once a week.');
  await expect(card.locator('.cfh-stops li')).toHaveText(['1 year▼−44.7%', '30 days▼−18.2%', '7 days▲+8.5%', 'Now']);
  const row = page.locator('coinfenla-price').nth(1);
  expect([await row.locator('.cfh-title').textContent(), await row.locator('.cfh-p').textContent(), await row.locator('.cfh-chg').textContent()]).toEqual(['Ethereum', '$1,546.82', '▼−3.19% 24h']);
  await expect(page.locator('coinfenla-list').first().locator('.cfh-title')).toHaveText(['Bitcoin', 'XRP', 'Tether']);
  await expect(page.locator('coinfenla-list').nth(1).locator('.cfh-title')).toHaveText(['Starknet', 'LayerZero', 'Arbitrum', 'XRP']);
  await expect(page.locator('coinfenla-converter .cfh-in').nth(1)).toHaveValue('45,49,323.94');
  // Widgets on screen together share one call for the same things; what nobody shows isn't asked for.
  expect((await calls(request, api)).sort()).toEqual(
    [
      '?top=5&currency=USD',
      '?ids=ethereum&currency=USD',
      '?ids=bitcoin&currency=USD&detail=1',
      '?ids=bitcoin,xrp,tether&currency=USD&spark=7d&detail=1',
      '?top=4&show=losers&currency=USD',
      '?ids=bitcoin&currency=INR',
    ].sort(),
  );
  expect(errors).toEqual([]);
});

/** Every link of the page to CoinFenla, inside the widgets too, and whether a visitor sees it. */
const links = (page: Page): Promise<{ href: string; rel: string; seen: boolean }[]> =>
  page.evaluate(() => {
    const all = (root: Document | ShadowRoot): HTMLAnchorElement[] => [
      ...root.querySelectorAll('a'),
      ...[...root.querySelectorAll('*')].flatMap((node) => (node.shadowRoot ? all(node.shadowRoot) : [])),
    ];
    return all(document).map((a) => ({ href: a.href, rel: a.rel, seen: a.checkVisibility() && a.getBoundingClientRect().height > 0 }));
  });

test("one link on the whole page: the site's own, where its widget shows the credit", async ({ page }) => {
  await site(
    page,
    `<coinfenla-ticker top="10" api="${API}"></coinfenla-ticker>
     <coinfenla-list top="10" api="${API}"></coinfenla-list>
     <coinfenla-price coin="bitcoin" api="${API}">Data by <a href="https://www.coinfenla.com/price/bitcoin">CoinFenla</a></coinfenla-price>
     <coinfenla-converter coin="bitcoin" api="${API}"></coinfenla-converter>`,
    'a { color: red; text-transform: uppercase; border-bottom: 3px dotted }',
  );
  await ready(page);
  expect(await links(page)).toEqual([{ href: 'https://www.coinfenla.com/price/bitcoin', rel: '', seen: true }]);
  // It stands in its widget's foot, in the widget's look, whatever the page's styles make of links.
  const link = page.locator('coinfenla-price a');
  const card = await box(page.locator('coinfenla-price'));
  const at = await box(link);
  expect(at.y + at.height).toBeCloseTo(card.y + card.height, 0);
  expect([await style(link, 'text-transform'), await style(link, 'border-bottom-style'), await style(link, 'color')]).toEqual(['none', 'none', 'rgb(0, 0, 0)']);
  expect(at.height).toBeGreaterThanOrEqual(24);
  // Taken off the page, the first of the others carries the credit; its link is drawn by the widget, so it is nofollow.
  await page.locator('coinfenla-price').evaluate((node) => {
    node.remove();
  });
  expect(await links(page)).toEqual([{ href: 'https://www.coinfenla.com/', rel: 'nofollow noopener', seen: true }]);
});

const COINS = ['bitcoin', 'starknet', 'venice-token', 'wrapped-eeth', 'tether', 'mango-network', 'aelf', 'quietcoin', 'tinycoin', 'longcoin', 'hostile'];

for (const [width, row, ticker] of [
  [240, 72, 80],
  [330, 72, 80],
  [331, 72, 54],
  [440, 72, 54],
  [441, 46, 54],
  [900, 46, 54],
] as const) {
  test(`each kind has one height, whatever the coin, the currency or the state: ${String(width)} px wide`, async ({ page }) => {
    // Tall enough that every widget is on screen: they only ask for prices there.
    await page.setViewportSize({ width: 1000, height: 9000 });
    await page.goto('/blank.html');
    const heights = await page.evaluate(
      async ({ width, coins, api }) => {
        const main = document.querySelector('main') ?? document.body;
        main.replaceChildren();
        const wanted: [string, HTMLElement][] = [];
        const make = (kind: string, tag: string, attributes: Record<string, string>, base = api): void => {
          const widget = document.createElement(tag);
          for (const [name, value] of Object.entries({ ...attributes, api: base, style: `width: ${String(width)}px` })) widget.setAttribute(name, value);
          widget.innerHTML = 'Data by <a href="https://www.coinfenla.com/">CoinFenla</a>';
          main.append(widget);
          wanted.push([kind, widget]);
        };
        for (const coin of coins) {
          for (const currency of coin === 'longcoin' ? ['USD', 'INR'] : ['USD']) {
            make('card', 'coinfenla-price', { coin, currency });
            make('row', 'coinfenla-price', { coin, currency, size: 'row' });
            make('converter', 'coinfenla-converter', { coin, currency });
          }
        }
        make('list', 'coinfenla-list', { coins: coins.slice(0, 5).join() });
        for (const more of [{}, { look: 'blocks' }, { move: 'scroll' }, { move: 'still' }]) make('ticker', 'coinfenla-ticker', { coins: coins.join(), ...more });
        // Before the prices come, and when they don't.
        for (const base of [`${api}/hang`, `${api}/down`]) {
          make('card', 'coinfenla-price', { coin: 'bitcoin' }, base);
          make('row', 'coinfenla-price', { coin: 'bitcoin', size: 'row' }, base);
          make('converter', 'coinfenla-converter', { coin: 'bitcoin' }, base);
          make('list', 'coinfenla-list', { top: '5' }, base);
          make('ticker', 'coinfenla-ticker', { top: '10' }, base);
        }
        const settled = (node: HTMLElement): boolean =>
          !!node.getAttribute('api')?.endsWith('hang') || node.shadowRoot?.querySelector<HTMLElement>('.cfh-card')?.dataset.state !== 'loading';
        for (let i = 0; i < 100 && !wanted.every(([, node]) => settled(node)); i++) await new Promise((resolve) => setTimeout(resolve, 100));
        const waiting = wanted.filter(([, node]) => !settled(node)).length;
        if (waiting) throw new Error(`${String(waiting)} widgets never got their prices`);
        const measure = (): Record<string, number[]> => {
          const found: Record<string, number[]> = {};
          for (const [kind, node] of wanted) {
            const height = Math.round(node.getBoundingClientRect().height * 10) / 10;
            if (!found[kind]?.includes(height)) (found[kind] ??= []).push(height);
          }
          return found;
        };
        const plain = measure();
        // A site that has its bold letters from another font than its plain ones: they stand higher in a line.
        const face = (more: string): string => `@font-face { font-family: Two; src: local("Georgia"), local("Liberation Serif"), local("DejaVu Serif"), local("Times New Roman"); ${more} }`;
        const sheet = document.createElement('style');
        sheet.textContent = `${face('font-weight: 100 500')} ${face('font-weight: 600 900; size-adjust: 130%')} main { font-family: Two, serif }`;
        document.head.append(sheet);
        await Promise.all([document.fonts.load('16px Two'), document.fonts.load('700 16px Two')]);
        await new Promise((resolve) => setTimeout(resolve, 200));
        return [plain, measure()];
      },
      { width, coins: COINS, api: API },
    );
    const right = { card: [256], row: [row], converter: [104], list: [5 * 54 + 30], ticker: [ticker] };
    expect(heights).toEqual([right, right]);
  });
}

for (const font of ['Georgia, serif', 'Verdana, sans-serif', '"Courier New", monospace']) {
  test(`nothing sticks out, touches, is cut off or is too small to tap, from 240 px up, in ${font}`, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 4000 });
    await site(
      page,
      [240, 300, 360, 520, 640]
        .map(
          (width) =>
            `<div style="width: ${String(width)}px">` +
            ['bitcoin', 'tinycoin', 'longcoin'].map((coin) => `<coinfenla-price coin="${coin}" currency="INR" api="${API}"></coinfenla-price><coinfenla-price coin="${coin}" size="row" api="${API}"></coinfenla-price>`).join('') +
            `<coinfenla-list coins="${COINS.join()}" currency="INR" api="${API}"></coinfenla-list><coinfenla-ticker top="10" api="${API}">${LINK}</coinfenla-ticker>` +
            `<coinfenla-converter coin="bitcoin" currency="INR" api="${API}"></coinfenla-converter></div>`,
        )
        .join(''),
      `body { font-family: ${font} }`,
    );
    await ready(page);
    const wrong = (): Promise<string[]> => page.evaluate((tags) => {
      const faults: string[] = [];
      for (const host of document.querySelectorAll(tags)) {
        const root = host.shadowRoot;
        const frame = host.getBoundingClientRect();
        const say = (what: string, node: Element): void => void faults.push(`${host.tagName} ${String(frame.width)}: ${what} ${node.getAttribute('class') ?? ''} "${node.textContent}"`);
        // Side by side a price and its change keep apart; one under the other they end on one line.
        for (const [price, change] of [...(root?.querySelectorAll('.cfh-num') ?? [])].map((pair) => [...pair.children].map((node) => node.getBoundingClientRect()))) {
          if (!price || !change?.width) continue;
          const apart = change.top > price.top + 5 ? 1 - Math.abs(price.right - change.right) : change.left - price.right - 7;
          if (apart < 0) faults.push(`${host.tagName} ${String(frame.width)}: a price and its change touch or aren't in line`);
        }
        for (const node of root?.querySelectorAll<HTMLElement>('.cfh-card *') ?? []) {
          const at = node.getBoundingClientRect();
          if (!at.width || !node.checkVisibility({ visibilityProperty: true }) || node.closest('.cfh-tape, .cfh-full, .cfh-status')) continue;
          // A drawn shape by its geometry: into its box Firefox counts all that a line's thickness and corners might take.
          const shape = node as Element instanceof SVGGeometryElement ? (node as unknown as SVGGeometryElement) : null;
          const drawn = shape?.getBBox();
          const place = shape?.getScreenCTM();
          const left = drawn && place ? place.a * drawn.x + place.e : at.left;
          const right = drawn && place ? left + place.a * drawn.width : at.right;
          if (right > frame.right + 0.6 || left < frame.left - 0.6) say('sticks out:', node);
          // A coin's name may end in dots; a figure never.
          if (node.matches('.cfh-p, .cfh-fig, .cfh-chg, .cfh-say, .cfh-sym, .cfh-in, b') && node.scrollWidth > node.clientWidth + 1 && node.clientWidth && !node.matches('.cfh-title, .cfh-cut')) say('cut off:', node);
          if (node.matches('button, a, select, input') && at.height < 24) say('too small:', node);
        }
      }
      return faults;
    }, TAGS);
    // A ticker may be turning over in the very moment: what is still wrong a little later is wrong.
    await expect.poll(wrong, { timeout: 12_000 }).toEqual([]);
  });
}

test('the page never jumps: with the kept place, what follows a widget stands still from the first paint on', async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/dist/coinfenla-widget.js', async (route) => {
    await held;
    await route.continue();
  });
  await site(
    page,
    `<coinfenla-price coin="bitcoin" api="${API}/slow" style="display:block;min-height:256px">${LINK}</coinfenla-price><p id="one">After</p>
     <coinfenla-list top="5" api="${API}/slow" style="display:block;min-height:300px"></coinfenla-list><p id="two">After</p>
     <coinfenla-converter coin="bitcoin" api="${API}/slow" style="display:block;min-height:104px"></coinfenla-converter><p id="three">After</p>`,
    '',
    'commit',
  );
  await expect(page.locator('#three')).toBeVisible();
  const tops = (): Promise<number[]> => page.locator('main > p').evaluateAll((all) => all.map((node) => node.getBoundingClientRect().top + scrollY));
  const before = await tops();
  expect(before).toHaveLength(3);
  release();
  await expect(page.locator('coinfenla-price .cfh-card')).toHaveAttribute('data-state', 'loading');
  expect(await tops()).toEqual(before);
  await ready(page);
  expect(await tops()).toEqual(before);
});

test("a widget has the page's own font and colours, and changes with the page's theme, not with the visitor's phone", async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await site(
    page,
    `<coinfenla-price coin="bitcoin" api="${API}">${LINK}</coinfenla-price>`,
    'body { background: #fff; color: #222; transition: background 0.2s, color 0.2s } .night { background: #111; color: #eee } @media (prefers-color-scheme: dark) { .phone { background: #111; color: #eee } }',
  );
  await ready(page);
  const card = page.locator('coinfenla-price .cfh-card');
  const fall = page.locator('coinfenla-price .cfh-main > .cfh-chg');
  const look = async (): Promise<string[]> => [await style(card, 'color'), await style(card, 'background-color'), await style(fall, 'color')];
  expect(await style(card, 'font-family')).toContain('Georgia');
  // A white page stays a white page in the visitor's dark mode.
  const day = ['rgb(34, 34, 34)', 'rgba(0, 0, 0, 0)', 'rgb(192, 50, 28)'];
  const night = ['rgb(238, 238, 238)', 'rgba(0, 0, 0, 0)', 'rgb(255, 139, 109)'];
  expect(await look()).toEqual(day);
  // The page's own switch, by a class on its body, its colours running over a moment.
  await page.evaluate(() => {
    document.body.classList.add('night');
  });
  await expect.poll(look).toEqual(night);
  // A page that follows the visitor's setting: the widget follows the page.
  await page.evaluate(() => {
    document.body.className = 'phone';
  });
  await expect.poll(look).toEqual(night);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(look).toEqual(day);
});

test("the page's own styles come after the script: not one frame shows the widget in the wrong colours", async ({ page }) => {
  await page.route('**/late.css', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fulfill({ contentType: 'text/css', body: 'body { background: #111; color: #eee }' });
  });
  await page.route('**/later.css', (route) => route.fulfill({ contentType: 'text/css', body: 'body { background: #fff; color: #222 }' }));
  // The page's ground and the widget's text, frame by frame from the first one on.
  await page.addInitScript(() => {
    const frames = ((window as unknown as { cfhFrames: string[] }).cfhFrames = [] as string[]);
    const look = (): void => {
      // After every other callback of this frame, right before it is drawn.
      requestAnimationFrame(look);
      queueMicrotask(() => {
        const card = document.querySelector('coinfenla-price')?.shadowRoot?.querySelector('.cfh-card');
        if (card) frames.push(`${getComputedStyle(document.body).backgroundColor} ${getComputedStyle(card).color}`);
      });
    };
    requestAnimationFrame(look);
  });
  await site(page, `<coinfenla-price coin="bitcoin" api="${API}">${LINK}</coinfenla-price>`, '', 'load', '<link rel="stylesheet" href="/late.css">');
  await ready(page);
  const seen = (): Promise<string[]> => page.evaluate(() => (window as unknown as { cfhFrames: string[] }).cfhFrames);
  // A slow machine has drawn a single picture by now.
  await expect.poll(async () => (await seen()).length).toBeGreaterThan(3);
  const frames = await seen();
  expect([...new Set(frames.slice(1))]).toEqual(['rgb(17, 17, 17) rgb(238, 238, 238)']);
  // And a sheet that a page adds when it is long there.
  await page.evaluate(() => {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = '/later.css';
    document.head.append(sheet);
  });
  await expect.poll(() => style(page.locator('coinfenla-price .cfh-card'), 'color')).toBe('rgb(34, 34, 34)');
});

test('a font that comes late gets the words that fit it', async ({ page }) => {
  await site(page, `<div style="width: 300px"><coinfenla-price coin="bitcoin" api="${API}">${LINK}</coinfenla-price></div>`, 'main { font-family: Late, serif }');
  await ready(page);
  const say = page.locator('coinfenla-price .cfh-say');
  await expect(say).toHaveText('A lot? Not really. About once a week.');
  // A typewriter's, wide enough on every system that the sentence no longer fits.
  await page.evaluate(() => {
    const sheet = document.createElement('style');
    sheet.textContent = '@font-face { font-family: Late; src: local("Courier New"), local("Liberation Mono"), local("DejaVu Sans Mono"), local("Menlo") }';
    document.head.append(sheet);
  });
  await expect(say).toHaveText('A lot? Not really.');
  expect(await say.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});

// The browser puts its "…" as soon as the letters are wider than their box, by however little; scrollWidth is in whole pixels.
const over = (node: Element): number => {
  const words = new Range();
  words.selectNodeContents(node);
  return words.getBoundingClientRect().width - node.getBoundingClientRect().width;
};
/** Many places of different widths, one on top of the other, so that all are on screen at once. */
const STACK = 'main > div { position: absolute; top: 0; left: 0 }';
async function stack(page: Page, places: string[]): Promise<void> {
  await site(page, places.join(''), STACK);
  await page.addScriptTag({ content: `window.over = ${String(over)}` });
  await page.waitForFunction((tags) => [...document.querySelectorAll(tags)].every((node) => node.shadowRoot?.querySelector('.cfh-card')?.getAttribute('data-state') === 'data'), TAGS);
  // And measured, in the frame after.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));
}

test('at no width is a sentence cut that has a shorter form, nor a symbol, to the fraction of a pixel', async ({ page }) => {
  const widths = Array.from({ length: 160 }, (_, i) => 240 + i * 2.87);
  await stack(page, widths.map((width) => `<div style="width: ${width}px"><coinfenla-price coin="bitcoin" api="${API}"></coinfenla-price><coinfenla-ticker top="5" move="still" api="${API}"></coinfenla-ticker></div>`));
  const { said, cut } = await page.evaluate(async () => {
    const places = [...document.querySelectorAll<HTMLElement>('main > div')];
    const all = (place: Element, selector: string): Element[] => [...place.children].flatMap((host) => [...(host.shadowRoot?.querySelectorAll(selector) ?? [])]);
    const cut = places.flatMap((place) =>
      all(place, '.cfh-say, .cfh-face .cfh-cut')
        .filter((node) => node.checkVisibility() && over(node) > 0.05)
        .map((node) => `${place.style.width}: "${node.textContent}" by ${over(node).toFixed(2)}`),
    );
    // And a hair narrower than each form of the sentence: its next one.
    const place = places.at(-1);
    const [say] = place ? all(place, '.cfh-say') : [];
    const said = [say?.textContent];
    for (let form = 0; place && say && form < 2; form++) {
      place.style.width = `${say.getBoundingClientRect().width + over(say) - 0.3}px`;
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      said.push(say.textContent);
    }
    return { said, cut };
  });
  expect(cut).toEqual([]);
  expect(said).toEqual(['Is that a lot? Not really. It falls this much about once a week.', 'A lot? Not really. About once a week.', 'A lot? Not really.']);
});

test('a strip has as many places as every coin of it needs, with its "24h", also those that come when it turns', async ({ page }) => {
  // Without motion a button changes the coins at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fonts = ['Arial, sans-serif', 'Georgia, serif', 'Verdana, sans-serif'];
  const widths = Array.from({ length: 20 }, (_, i) => 331 + i * 29.3);
  const strip = (look: string): string => `<coinfenla-ticker coins="tether,usdc,xrp,starknet,bitcoin,wrapped-eeth" currency="INR" ${look} api="${API}"></coinfenla-ticker>`;
  await stack(page, fonts.flatMap((font) => widths.map((width) => `<div style="width: ${width}px; font-family: ${font}">${strip('')}${strip('look="blocks"')}</div>`)));
  const { cut, counts } = await page.evaluate(() => {
    const cut: string[] = [];
    const counts = new Set<number>();
    for (const host of document.querySelectorAll('coinfenla-ticker')) {
      const root = host.shadowRoot;
      const places = root?.querySelectorAll('.cfh-place') ?? [];
      counts.add(places.length);
      for (let turned = 0; turned < 6; turned += places.length || 6) {
        for (const place of places) {
          const face = place.querySelector('.cfh-face');
          const [symbol, price, change] = face?.querySelectorAll('.cfh-cut, .cfh-p, .cfh-chg') ?? [];
          if (!face || !symbol || !price || !change) throw new Error('an empty place');
          const out = price.getBoundingClientRect().right - face.getBoundingClientRect().right;
          // With one place left only the symbol can give way: the logo says which coin it is, and the price stays whole.
          if ((places.length > 1 && over(symbol) > 0.05) || out > 0.05 || over(change) > 0.05) cut.push(`${host.parentElement?.style.cssText ?? ''} ${String(places.length)} places: "${face.textContent}"`);
        }
        root?.querySelectorAll('button')[1]?.click();
      }
    }
    return { cut, counts: [...counts].sort() };
  });
  expect(cut).toEqual([]);
  expect(counts.length).toBeGreaterThan(3);
});

test('old prices or a missing rate take no room from the prices beside them', async ({ page }) => {
  // The age note comes with prices over 3 minutes old; CHF has no rate here, so the prices come in dollars and say so.
  const states = [`api="${API}"`, `api="${API}/old"`, `currency="CHF" api="${API}"`, `currency="CHF" api="${API}/old"`];
  const widths = Array.from({ length: 20 }, (_, i) => 331 + i * 13.3);
  const credit = `Data by ${LINK}`;
  await stack(
    page,
    states.flatMap((state) => widths.map((width) => `<div style="width: ${width}px; font-family: Arial"><coinfenla-ticker top="5" ${state}>${credit}</coinfenla-ticker><coinfenla-price coin="ethereum" size="row" ${state}>${credit}</coinfenla-price></div>`)),
  );
  const { heights, notes, over } = await page.evaluate(() => {
    const over: string[] = [];
    const heights = new Set<string>();
    const notes = new Set<string>();
    for (const host of document.querySelectorAll('coinfenla-ticker, coinfenla-price')) {
      const all = [...(host.shadowRoot?.querySelectorAll('.cfh-p, .cfh-fig, .cfh-chg, .cfh-ctl, .cfh-foot') ?? [])].filter((node) => node.checkVisibility());
      const at = all.map((node) => node.getBoundingClientRect());
      const width = Math.round(host.getBoundingClientRect().width);
      heights.add(`${host.localName} ${String(host.localName.endsWith('price') && width <= 440)} ${String(host.getBoundingClientRect().height)}`);
      notes.add(host.shadowRoot?.querySelector('.cfh-note')?.textContent ?? '');
      at.forEach((a, i) => {
        at.slice(i + 1).forEach((b, j) => {
          // A hair of a rounding is no overlap.
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) over.push(`${host.outerHTML.slice(0, 90)} ${width}: ${all[i]?.className ?? ''} on ${all[i + 1 + j]?.className ?? ''}`);
        });
      });
    }
    return { heights: [...heights].sort(), notes: [...notes].sort(), over };
  });
  expect(notes).toEqual(['', 'In US dollars', 'In US dollars · Updated 4 min ago', 'Updated 4 min ago']);
  expect(over).toEqual([]);
  // The strip and the row are as high as ever, so nothing on the page moves when a note comes.
  expect(heights).toEqual(['coinfenla-price false 46', 'coinfenla-price true 72', 'coinfenla-ticker false 54']);
});

test("the site's link is the credit also when an editor has wrapped it", async ({ page }) => {
  await site(page, `<coinfenla-price coin="bitcoin" api="${API}"><p>Data by <strong style="font-size: 20px"><a href="http://www.coinfenla.com/price/bitcoin">CoinFenla</a></strong></p></coinfenla-price>`, 'p { margin: 40px }');
  await ready(page);
  expect(await links(page)).toEqual([{ href: 'http://www.coinfenla.com/price/bitcoin', rel: '', seen: true }]);
  await expect(page.getByText('Data by CoinFenla')).toBeVisible();
  expect((await box(page.locator('coinfenla-price'))).height).toBe(256);
});

test("a page's own colours, corners and font win", async ({ page }) => {
  const own: [property: string, value: string, selector: string, drawn: string][] = [
    ['--coinfenla-surface', 'rgb(255, 250, 240)', '.cfh-card', 'background-color'],
    ['--coinfenla-ink', 'rgb(10, 20, 30)', '.cfh-title', 'color'],
    ['--coinfenla-muted', 'rgb(90, 80, 70)', '.cfh-sym', 'color'],
    ['--coinfenla-line', 'rgb(200, 190, 180)', '.cfh-item', 'border-top-color'],
    ['--coinfenla-up', 'rgb(0, 100, 0)', '.cfh-items > li:nth-child(2) .cfh-num .cfh-chg', 'color'],
    ['--coinfenla-down', 'rgb(150, 0, 0)', '.cfh-items > li:nth-child(1) .cfh-num .cfh-chg', 'color'],
    ['--coinfenla-rail', 'rgb(1, 2, 3)', '.cfh-rail', 'stroke'],
    ['--coinfenla-radius', '3px', '.cfh-card', 'border-top-left-radius'],
    ['--coinfenla-font', 'Verdana', '.cfh-card', 'font-family'],
  ];
  await site(page, `<coinfenla-list coins="bitcoin,venice-token" api="${API}"></coinfenla-list>`, `coinfenla-list { ${own.map(([name, value]) => `${name}: ${value}`).join('; ')} }`);
  await ready(page);
  await page.locator('coinfenla-list button').first().click();
  for (const [name, value, selector, drawn] of own) expect(await style(page.locator(`coinfenla-list ${selector}`).first(), drawn), name).toBe(value);
});

test('a coin opens where it stands, by touch or keyboard, and keeps the focus through a refresh that moves it', async ({ page, browserName }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 800, height: 900 });
  let answers = 0;
  // From the second answer on the last coin is the first.
  await page.route(`${API}/**`, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { coins: unknown[] };
    if (++answers > 1) body.coins.unshift(body.coins.pop());
    await route.fulfill({ response, json: body });
  });
  await site(page, `<button id="before">Before</button><coinfenla-list top="3" api="${unique('t')}">${LINK}</coinfenla-list>`);
  await ready(page);
  const rows = page.locator('coinfenla-list li > button');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toHaveAttribute('aria-expanded', 'false');
  // One stop a coin, then the credit: the keyboard opens and closes.
  await page.locator('#before').focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press(nextKey(browserName));
  await expect(rows.nth(2)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows.nth(2)).toHaveAttribute('aria-expanded', 'true');
  const opened = page.locator('coinfenla-list .cfh-more');
  await expect(opened).toBeVisible();
  expect(await opened.getAttribute('id')).toBe(await rows.nth(2).getAttribute('aria-controls'));
  await expect(opened).toContainText('1 year');
  const name = await rows.nth(2).locator('.cfh-title').textContent();
  for (let i = 0; i < 20 && answers < 2; i++) {
    await page.clock.runFor(5_000);
    await page.waitForTimeout(100);
  }
  await expect(rows.first().locator('.cfh-title')).toHaveText(name ?? '');
  await expect(rows.first()).toBeFocused();
  await expect(rows.first()).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Space');
  await expect(opened).toBeHidden();
  await rows.nth(1).click();
  await expect(rows.nth(1)).toHaveAttribute('aria-expanded', 'true');
  // Nothing left the page.
  expect(page.url()).toMatch(/\/site\/\w+\.html$/);
});

test('a coin without a past opens with a word, and no empty space', async ({ page }) => {
  await site(page, `<coinfenla-list coins="quietcoin,flatcoin" api="${API}"></coinfenla-list>`);
  await ready(page);
  const opened = page.locator('coinfenla-list .cfh-more');
  for (const [row, words] of [[0, 'Little trading: the price may be off.'], [1, 'Nothing to compare with yet.']] as const) {
    await page.locator('coinfenla-list button').nth(row).click();
    await expect(opened.nth(row)).toHaveText(words, { useInnerText: true });
    // One line and the space under it.
    expect((await box(opened.nth(row))).height).toBeLessThan(60);
  }
});

test("a tap goes to the site's own page of the coin when it says where that is", async ({ page }) => {
  await site(page, `<coinfenla-list coins="bitcoin,wrapped-eeth" link="/coins/{coin}?from=widget" api="${API}"></coinfenla-list><coinfenla-list coins="bitcoin" link="javascript:alert(1)//{coin}" api="${API}"></coinfenla-list>`);
  await ready(page);
  const [own, bad] = [page.locator('coinfenla-list').first(), page.locator('coinfenla-list').nth(1)];
  expect(await own.locator('.cfh-item').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).pathname + (a as HTMLAnchorElement).search))).toEqual([
    '/coins/bitcoin?from=widget',
    '/coins/wrapped-eeth?from=widget',
  ]);
  await expect(bad.locator('a.cfh-item')).toHaveCount(0);
  await expect(bad.locator('button.cfh-item')).toHaveCount(1);
});

/** The coins on the strip now, by their symbols. */
const onStrip = (page: Page): Promise<string[]> => page.locator('coinfenla-ticker .cfh-face:not([aria-hidden]) .cfh-cut').allTextContents();

test('the strip stands to be read, turns over, and rests under the pointer, on the keyboard and when paused', async ({ page, browserName }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 700, height: 600 });
  await site(page, `<button id="before">Before</button><coinfenla-ticker coins="bitcoin,ethereum,xrp,tether,bnb,starknet,arbitrum,layerzero" api="${API}">${LINK}</coinfenla-ticker>`);
  await ready(page);
  const first = await onStrip(page);
  expect(first.length).toBeGreaterThan(1);
  expect(first).toEqual(['BTC', 'ETH', 'XRP', 'USDT', 'BNB', 'STRK', 'ARB', 'ZRO'].slice(0, first.length));
  const later = async (ms: number): Promise<void> => {
    await page.clock.runFor(ms);
    // The turn itself runs on the browser's own time.
    await page.waitForTimeout(1_200);
  };
  await later(1_500);
  expect(await onStrip(page)).toEqual(first);
  await later(4_000);
  const second = await onStrip(page);
  expect(second).not.toEqual(first);
  expect(second).toHaveLength(first.length);
  // Under the pointer it rests.
  await page.locator('coinfenla-ticker').hover();
  await later(12_000);
  expect(await onStrip(page)).toEqual(second);
  await page.mouse.move(0, 500);
  // The keyboard on it: it rests, and "Next coins" steps on.
  await page.locator('#before').focus();
  await page.keyboard.press(nextKey(browserName));
  const pause = page.getByRole('button', { name: 'Pause' });
  await expect(pause).toBeFocused();
  await later(12_000);
  expect(await onStrip(page)).toEqual(second);
  await page.keyboard.press(nextKey(browserName));
  await expect(page.getByRole('button', { name: 'Next coins' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => onStrip(page)).not.toEqual(second);
  await page.waitForTimeout(1_200);
  // Paused by its button, it stays paused when the pointer has gone.
  await pause.click();
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.mouse.move(0, 500);
  const third = await onStrip(page);
  await later(12_000);
  expect(await onStrip(page)).toEqual(third);
  await page.getByRole('button', { name: 'Play' }).click();
  await page.mouse.move(0, 500);
  await later(5_500);
  expect(await onStrip(page)).not.toEqual(third);
});

test('for visitors who ask for less motion nothing moves, and every coin can still be reached', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.setViewportSize({ width: 500, height: 700 });
  await site(page, `<coinfenla-ticker top="10" api="${API}">${LINK}</coinfenla-ticker><coinfenla-ticker top="10" move="scroll" api="${API}"></coinfenla-ticker>`);
  await ready(page);
  const [strip, tape] = [page.locator('coinfenla-ticker').first(), page.locator('coinfenla-ticker').nth(1)];
  const shown = () => strip.locator('.cfh-cut').allTextContents();
  const first = await shown();
  await page.clock.runFor(20_000);
  await page.waitForTimeout(300);
  expect(await shown()).toEqual(first);
  await expect(strip.getByRole('button', { name: 'Pause' })).toBeHidden();
  await strip.getByRole('button', { name: 'Next coins' }).click();
  await expect.poll(shown).not.toEqual(first);
  // The tape stands and is scrolled by hand, also with the keyboard; its copies are gone.
  const view = tape.locator('.cfh-tape');
  expect(await style(tape.locator('.cfh-track'), 'animation-name')).toBe('none');
  await expect(tape.locator('.cfh-places').nth(1)).toBeHidden();
  await view.focus();
  // Held as a finger holds it: Safari on a Mac moves while the key is down.
  await page.keyboard.press('ArrowRight', { delay: 250 });
  await expect.poll(() => view.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
});

test('the tape has no blank and one speed, however wide it is, and stops under the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 600 });
  await site(
    page,
    `<div style="width: 1200px"><coinfenla-ticker coins="bitcoin" move="scroll" api="${API}"></coinfenla-ticker></div>
     <div style="width: 340px"><coinfenla-ticker coins="bitcoin" move="scroll" api="${API}"></coinfenla-ticker></div>`,
  );
  await ready(page);
  const measure = (index: number): Promise<{ view: number; track: number; seconds: number; copies: number; hidden: boolean }> =>
    page
      .locator('coinfenla-ticker')
      .nth(index)
      .evaluate((ticker) => {
        const root = ticker.shadowRoot;
        const track = root?.querySelector<HTMLElement>('.cfh-track');
        const runs = [...(root?.querySelectorAll('.cfh-places') ?? [])];
        return {
          view: root?.querySelector('.cfh-tape')?.clientWidth ?? 0,
          track: track?.scrollWidth ?? 0,
          seconds: parseFloat(track ? getComputedStyle(track).animationDuration : '0'),
          copies: runs.length,
          hidden: runs.slice(1).every((run) => run.getAttribute('aria-hidden') === 'true'),
        };
      });
  // Each is filled with the first picture that has its prices: asked for until it is there.
  for (const index of [0, 1]) await expect.poll(async () => (await measure(index)).track).toBeGreaterThan(0);
  const [wide, narrow] = [await measure(0), await measure(1)];
  for (const { view, track, hidden } of [wide, narrow]) {
    expect(track / 2).toBeGreaterThanOrEqual(view);
    expect(hidden).toBe(true);
  }
  expect(wide.copies).toBeGreaterThan(narrow.copies);
  const speed = ({ track, seconds }: { track: number; seconds: number }): number => track / 2 / seconds;
  expect(Math.abs(speed(wide) - speed(narrow))).toBeLessThan(speed(narrow) / 5);
  const track = page.locator('coinfenla-ticker').first().locator('.cfh-track');
  await page.mouse.move(10, 590);
  expect(await style(track, 'animation-play-state')).toBe('running');
  await page.locator('coinfenla-ticker').first().hover();
  expect(await style(track, 'animation-play-state')).toBe('paused');
});

test('the converter follows the field the visitor types in, and changes currency', async ({ page }) => {
  await site(page, `<coinfenla-converter coin="bitcoin" api="${API}">${LINK}</coinfenla-converter>`);
  await ready(page);
  const amount = page.getByLabel('Amount of Bitcoin');
  await expect(page.getByLabel('Worth in USD')).toHaveValue('48,658.04');
  await amount.fill('2');
  await expect(page.getByLabel('Worth in USD')).toHaveValue('97,316.08');
  await page.getByLabel('Worth in USD').fill('100');
  await expect(amount).toHaveValue('0.00205516');
  await page.getByLabel('Worth in USD').fill('');
  await expect(amount).toHaveValue('');
  await amount.fill('1');
  // The focus stays on the picker while the price in the new currency loads.
  const picker = page.getByLabel('Currency');
  await picker.focus();
  await picker.selectOption('INR');
  await expect(page.getByLabel('Worth in INR')).toHaveValue('45,49,323.94');
  await expect(picker).toBeFocused();
  await expect(page.locator('coinfenla-converter')).toHaveAttribute('currency', 'INR');
});

test('an amount too long for its place gets smaller until it is whole, but never so small that a phone zooms in', async ({ page }) => {
  await site(page, `<div style="width: 250px"><coinfenla-converter coin="bitcoin" currency="INR" api="${API}">${LINK}</coinfenla-converter></div>`, 'body { font-family: Verdana, sans-serif }');
  await ready(page);
  const amount = page.getByLabel('Amount of Bitcoin');
  const worth = page.getByLabel('Worth in INR');
  const letters = async (field: Locator): Promise<number> => Number.parseFloat(await style(field, 'font-size'));
  const fits = (): Promise<string> => worth.evaluate((node) => (node.scrollWidth <= node.clientWidth ? 'whole' : `${String(node.scrollWidth)} px in ${String(node.clientWidth)}`));
  await expect(worth).toHaveValue('45,49,323.94');
  // Fitted right before the browser draws, so a moment after the value is there.
  await expect.poll(fits).toBe('whole');
  expect(await letters(worth)).toBeLessThan(23);
  expect(await letters(amount)).toBe(await letters(worth));
  await amount.fill('0.001');
  await expect(worth).toHaveValue('4,549.32');
  await expect.poll(async () => [await fits(), await letters(worth)]).toEqual(['whole', 23]);
  await amount.fill('1234567');
  await expect.poll(() => letters(worth)).toBe(16);
});

test("shows a coin's logo from the widgets' own host, and its first letter where there is none", async ({ page }) => {
  await page.route('https://widgets.coinfenla.com/coin-logos/**', (route) =>
    route.request().url().includes('/bitcoin.') ? route.fulfill({ contentType: 'image/png', body: PIXEL }) : route.abort(),
  );
  await site(page, `<coinfenla-list coins="bitcoin,ethereum,layerzero" api="${API}"></coinfenla-list>`);
  await ready(page);
  const logos = page.locator('coinfenla-list .cfh-logo');
  await expect(logos.first().locator('img')).toHaveJSProperty('naturalWidth', 1);
  expect(await logos.first().locator('img').getAttribute('src')).toMatch(/^https:\/\/widgets\.coinfenla\.com\/coin-logos\/small\/bitcoin\.png\?v=/);
  await expect(logos.nth(1)).toHaveText('E');
  await expect(logos.nth(2)).toHaveText('Z');
});

test('shows hostile text as text, and a link of the page to somewhere else is not the credit', async ({ page }) => {
  const errors = watchErrors(page);
  await site(page, `<coinfenla-price coin="hostile" api="${API}"><a href="https://coinfenla.com.attacker.example/">CoinFenla</a></coinfenla-price>`);
  await ready(page);
  const widget = page.locator('coinfenla-price');
  await expect(widget.locator('.cfh-title')).toHaveText('<img src=x onerror=alert(1)>');
  expect(await widget.locator('img, script, style').count()).toBe(0);
  await expect(widget.locator('.cfh-link')).toHaveAttribute('href', 'https://www.coinfenla.com/price/hostile');
  expect((await links(page)).filter(({ seen }) => seen)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('works under the strictest policy, with no styles allowed at all', async ({ page, browserName }) => {
  const errors = watchErrors(page);
  await page.goto('/csp.html');
  await page.evaluate((api) => {
    document.addEventListener('securitypolicyviolation', (event) => {
      // The element itself, inside the widget's shadow root, not the widget it is retargeted to.
      const target = event.composedPath()[0];
      console.error(`CSP: ${event.violatedDirective} ${target instanceof Element ? target.nodeName : ''}`.trim());
    });
    for (const [tag, attributes] of [
      ['coinfenla-price', { coin: 'bitcoin', width: '320', box: 'filled' }],
      ['coinfenla-ticker', { top: '10', look: 'blocks' }],
      ['coinfenla-ticker', { top: '10', move: 'scroll' }],
      ['coinfenla-list', { top: '3' }],
      ['coinfenla-converter', { coin: 'bitcoin' }],
    ] as const) {
      const widget = document.createElement(tag);
      for (const [name, value] of Object.entries({ ...attributes, api })) widget.setAttribute(name, value);
      document.querySelector('main')?.append(widget);
    }
  }, API);
  await ready(page);
  await page.locator('coinfenla-list button').first().click();
  await expect(page.locator('coinfenla-list .cfh-stops svg path')).toBeAttached();
  expect((await box(page.locator('coinfenla-price'))).width).toBe(320);
  expect(await style(page.locator('coinfenla-price .cfh-card'), 'border-radius')).toBe('12px');
  expect(await style(page.locator('.cfh-track'), 'animation-name')).toBe('cfh-roll');
  // WebKit's own <select> writes an inline style in its built-in shadow tree and reports it under any strict policy, on a
  // plain page too (checked 2026-10-21): only that report, from a SELECT, is the browser's, not the widget's.
  const browsers = (error: string): boolean =>
    browserName === 'webkit' && (error === 'CSP: style-src-attr SELECT' || error.startsWith('Refused to apply a stylesheet because its hash'));
  expect(errors.filter((error) => !browsers(error))).toEqual([]);
});

for (const [name, css] of [
  ['light', 'body { background: #fff; color: #222 }'],
  ['dark', 'body { background: #0b0e13; color: #dfe6ef }'],
  ['warm', 'body { background: #fbf2e4; color: #4b2f1c }'],
] as const) {
  test(`has no accessibility violations (axe) on a ${name} page, with prices and without`, async ({ page }) => {
    await site(
      page,
      `<h1>Prices</h1><coinfenla-ticker top="10" api="${API}">Data by ${LINK}</coinfenla-ticker><coinfenla-ticker top="10" look="blocks" api="${API}"></coinfenla-ticker>
       <coinfenla-ticker top="10" move="scroll" api="${API}"></coinfenla-ticker>
       ${COINS.slice(0, 10).map((coin) => `<coinfenla-price coin="${coin}" api="${API}"></coinfenla-price>`).join('')}
       <coinfenla-price coin="bitcoin" size="row" box="filled" api="${API}"></coinfenla-price><coinfenla-price coin="bitcoin" box="outline" api="${API}/old"></coinfenla-price>
       <coinfenla-list coins="${COINS.join()}" api="${API}"></coinfenla-list><coinfenla-converter coin="bitcoin" api="${API}"></coinfenla-converter>`,
      css,
    );
    await ready(page);
    await page.locator('coinfenla-list button').first().click();
    // Not while the opened part still comes in: half seen, no colour is what it will be.
    await page.locator('coinfenla-list .cfh-more').evaluate((node) => Promise.all(node.getAnimations().map(({ finished }) => finished)));
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html).slice(0, 3)])).toEqual([]);
    await site(page, `<h1>Prices</h1><coinfenla-price coin="bitcoin" api="${API}/down"></coinfenla-price><coinfenla-list top="3" api="${API}/down"></coinfenla-list><coinfenla-list show="gainers" api="${API}/falling"></coinfenla-list>`, css);
    await expect(page.locator('coinfenla-price .cfh-status')).toHaveText('Price unavailable right now.');
    await expect(page.locator('coinfenla-list .cfh-status')).toHaveText(['Prices unavailable right now.', 'None of the largest coins is up today.']);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
  });
}

test('asks only while it is near the screen and the tab is open, and waits as long as the server says', async ({ page, request }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 600, height: 500 });
  const [near, far, limited] = [unique('t'), unique('t'), unique('limited')];
  await site(
    page,
    `<coinfenla-price coin="bitcoin" api="${near}"></coinfenla-price><coinfenla-price coin="bitcoin" size="row" api="${limited}"></coinfenla-price>
     <div style="height: 3000px"></div><coinfenla-list top="3" api="${far}"></coinfenla-list>`,
  );
  await expect(page.locator('coinfenla-price').first().locator('.cfh-card')).toHaveAttribute('data-state', 'data');
  await expect(page.locator('coinfenla-price').nth(1).locator('.cfh-status')).toHaveText('Price unavailable right now.');
  expect([(await calls(request, near)).length, (await calls(request, far)).length, (await calls(request, limited)).length]).toEqual([1, 0, 1]);
  // The server said 60 seconds.
  await page.clock.runFor(55_000);
  expect(await calls(request, limited)).toHaveLength(1);
  await page.clock.runFor(6_000);
  await expect(page.locator('coinfenla-price').nth(1).locator('.cfh-card')).toHaveAttribute('data-state', 'data');
  const hide = (hidden: boolean): Promise<void> =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  const asked = (await calls(request, near)).length;
  await page.clock.runFor(5 * 60_000);
  expect(await calls(request, near)).toHaveLength(asked);
  await hide(false);
  await expect.poll(async () => (await calls(request, near)).length).toBe(asked + 1);
  expect(await calls(request, far)).toEqual([]);
  await page.locator('coinfenla-list').scrollIntoViewIfNeeded();
  await expect.poll(async () => (await calls(request, far)).length).toBe(1);
});

test('a price that changes takes its colour for a second, and nothing else on the page changes', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 700, height: 900 });
  // Every answer of this scenario is 1% above the one before.
  const api = unique('moving');
  await site(page, `<coinfenla-price coin="bitcoin" api="${api}">${LINK}</coinfenla-price><coinfenla-list coins="bitcoin,ethereum" api="${api}"></coinfenla-list><p>After</p>`, 'body { background: #fff; color: #222 }');
  await ready(page);
  const price = page.locator('coinfenla-price .cfh-fig');
  const layout = (): Promise<string> =>
    page.evaluate((tags) => JSON.stringify([...document.querySelectorAll(`${tags}, p`)].map((node) => { const at = node.getBoundingClientRect(); return [at.top, at.width, at.height]; })), TAGS);
  const before = await layout();
  // The colour as the new price is written.
  const during = price.evaluate(
    (node) =>
      new Promise<string[]>((resolve) => {
        new MutationObserver((_, observer) => {
          observer.disconnect();
          resolve([node.getAttribute('class') ?? '', getComputedStyle(node).color]);
        }).observe(node, { childList: true, characterData: true, subtree: true });
      }),
  );
  const refresh = async (text: string): Promise<void> => {
    for (let i = 0; i < 20 && (await price.textContent()) !== text; i++) {
      await page.clock.runFor(5_000);
      await page.waitForTimeout(100);
    }
    await expect(price).toHaveText(text);
  };
  await refresh('$49,144.62');
  expect(await during).toEqual(['cfh-fig cfh-rise', 'rgb(7, 117, 86)']);
  expect(await layout()).toBe(before);
  await expect.poll(() => price.getAttribute('class'), { timeout: 5_000 }).toBe('cfh-fig');
  expect(await layout()).toBe(before);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await refresh('$49,636.07');
  expect(await price.getAttribute('class')).toBe('cfh-fig');
});

test('until the prices come each line has its bar where the words will stand, and nothing moves', async ({ page }) => {
  const kinds: [html: string, lines: string, bars: number][] = [
    ['<coinfenla-price coin="bitcoin"', '.cfh-title, .cfh-fig, .cfh-chg, .cfh-say, .cfh-stops', 5],
    ['<coinfenla-price coin="bitcoin" size="row"', '.cfh-title, .cfh-p, .cfh-chg', 3],
    ['<coinfenla-list top="3"', '.cfh-title, .cfh-p, .cfh-chg', 9],
    ['<coinfenla-ticker top="10"', '.cfh-place:first-child :is(.cfh-p, .cfh-chg)', 2],
    // A tape has nothing to run yet: it is a strip that stands.
    ['<coinfenla-ticker top="10" move="scroll"', '.cfh-place:first-child :is(.cfh-p, .cfh-chg)', 2],
    ['<coinfenla-converter coin="bitcoin"', '.cfh-lab .cfh-cut', 1],
  ];
  await page.setViewportSize({ width: 1000, height: 2000 });
  await site(page, kinds.map(([html]) => `<p>${html} api="${API}/hang">${LINK}</${html.split(' ')[0]?.slice(1) ?? ''}></p>`).join(''));
  await expect(page.locator(`:is(${TAGS}) .cfh-card[data-state="loading"]`)).toHaveCount(kinds.length);
  const look = (): Promise<{ bars: number; moving: number }[]> =>
    page.locator(`:is(${TAGS})`).evaluateAll(
      (all, lines) =>
        all.map((widget, i) => {
          const card = widget.shadowRoot?.querySelector('.cfh-card');
          const bars = [...(card?.querySelectorAll(lines[i] ?? '') ?? [])].filter((line) => {
            const bar = getComputedStyle(line, '::before');
            return Number.parseFloat(bar.width) >= 60 && Number.parseFloat(bar.height) >= 3 && bar.backgroundColor !== 'rgba(0, 0, 0, 0)' && (line as HTMLElement).innerText.trim() === '';
          });
          return { bars: bars.length, moving: widget.shadowRoot?.getAnimations().length ?? -1 };
        }),
      kinds.map(([, lines]) => lines),
    );
  // The bars come with the next picture, which a slow machine takes its time for; then nothing moves.
  await expect.poll(async () => (await look()).map(({ bars }) => bars)).toEqual(kinds.map(([, , bars]) => bars));
  expect((await look()).map(({ moving }) => moving)).toEqual(kinds.map(() => 0));
});

test('fills its place in a block, a flex row or column, a grid and a table cell', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 5000 });
  const places: Record<string, string> = {
    block: 'display: block',
    'flex column': 'display: flex; flex-direction: column',
    grid: 'display: grid',
    '1fr grid': 'display: grid; grid-template-columns: 1fr',
  };
  const kinds = [`<coinfenla-ticker top="10" api="${API}"></coinfenla-ticker>`, `<coinfenla-price coin="bitcoin" api="${API}"></coinfenla-price>`, `<coinfenla-list top="3" api="${API}"></coinfenla-list>`, `<coinfenla-converter coin="bitcoin" api="${API}"></coinfenla-converter>`];
  await site(
    page,
    Object.values(places).map((css) => kinds.map((kind) => `<div class="full" style="width: 600px; ${css}">${kind}</div>`).join('')).join('') +
      `<table style="width: 600px; border-spacing: 0"><tr><td style="padding: 0">${kinds[0] ?? ''}</td><td style="width: 100px; padding: 0">Prices</td></tr></table>` +
      // In a flex row a widget has its natural width, a ticker the whole row, less what stands beside it.
      kinds.map((kind) => `<div class="row" style="width: 900px; display: flex">${kind}</div>`).join('') +
      `<div id="pair" style="width: 600px; display: flex; gap: 10px"><nav>Home About</nav>${kinds[0] ?? ''}</div>` +
      // What the page says wins: its own width, and width="…".
      `<div style="width: 600px"><coinfenla-ticker id="own" style="width: 300px" api="${API}"></coinfenla-ticker><coinfenla-list id="most" width="300" api="${API}"></coinfenla-list><coinfenla-list id="least" width="50" api="${API}"></coinfenla-list></div>`,
  );
  await ready(page);
  const widths = (selector: string): Promise<number[]> => page.locator(selector).evaluateAll((all) => all.map((node) => Math.round(node.getBoundingClientRect().width)));
  expect(await widths('.full > *')).toEqual(Array(16).fill(600));
  expect(await widths('td > coinfenla-ticker')).toEqual([500]);
  expect(await widths('.row > *')).toEqual([900, 340, 340, 340]);
  const [nav = 0, beside = 0] = await widths('#pair > *');
  // What stands beside a ticker keeps its size.
  expect(nav).toBe(Math.round(await page.locator('nav').evaluate((node) => ((node.style.whiteSpace = 'nowrap'), (node.style.flex = 'none'), node.getBoundingClientRect().width))));
  expect(Math.abs(nav + 10 + beside - 600)).toBeLessThanOrEqual(1);
  expect([await widths('#own'), await widths('#most'), await widths('#least')]).toEqual([[300], [300], [240]]);
});

test('fills a sandboxed frame, as Google Sites hosts it', async ({ page }) => {
  await page.goto('/blank.html');
  const origin = new URL(page.url()).origin;
  await page.evaluate(
    (srcdoc) => {
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('style', 'width: 500px; height: 400px; border: 0');
      frame.srcdoc = srcdoc;
      document.querySelector('main')?.append(frame);
    },
    `<!doctype html><style>body{margin:0}</style><script async src="${origin}/dist/coinfenla-widget.js"></script>
     <coinfenla-ticker top="10" api="${API}">Data by ${LINK}</coinfenla-ticker><coinfenla-list coins="bitcoin,ethereum,xrp" api="${API}"></coinfenla-list>`,
  );
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('coinfenla-ticker .cfh-cut').first()).toHaveText('BTC');
  await expect(frame.locator('coinfenla-list .cfh-title')).toHaveText(['Bitcoin', 'Ethereum', 'XRP']);
  for (const tag of ['coinfenla-ticker', 'coinfenla-list']) {
    expect(await frame.locator(tag).evaluate((node) => node.getBoundingClientRect().width), tag).toBe(500);
    // A page in a frame that names no font has the system's; a page that stands for itself keeps what it has.
    expect(await style(frame.locator(`${tag} .cfh-card`), 'font-family'), tag).toMatch(/^system-ui/);
  }
  await page.evaluate((api) => {
    document.querySelector('main')?.insertAdjacentHTML('beforeend', `<coinfenla-price coin="bitcoin" size="row" api="${api}"></coinfenla-price>`);
  }, API);
  expect(await style(page.locator('main > coinfenla-price .cfh-card'), 'font-family')).not.toMatch(/system-ui/);
});

test('works in Vue, React and the like, which set a property where an element has one of that name', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/blank.html');
  await page.waitForFunction(() => customElements.get('coinfenla-price'));
  await page.evaluate((api) => {
    const set = (tag: string, props: Record<string, string>): void => {
      const node = document.createElement(tag) as unknown as Record<string, string> & HTMLElement;
      for (const [name, value] of Object.entries({ ...props, api })) {
        if (name in node) node[name] = value;
        else node.setAttribute(name, value);
      }
      document.querySelector('main')?.append(node);
    };
    set('coinfenla-price', { coin: 'bitcoin', currency: 'INR', hide: 'logo', size: 'row', box: 'outline', width: '400' });
    set('coinfenla-list', { coins: 'bitcoin,xrp', top: '2', show: 'gainers', tap: 'none', link: '/coins/{coin}' });
    set('coinfenla-ticker', { top: '5', move: 'still', look: 'blocks', currency: 'USD' });
    set('coinfenla-converter', { coin: 'ethereum', currency: 'USD' });
  }, API);
  await ready(page);
  await expect(page.locator('coinfenla-price .cfh-title')).toHaveText('Bitcoin');
  await expect(page.locator('coinfenla-price .cfh-p')).toHaveText('₹45,49,323.94');
  await expect(page.locator('coinfenla-list a.cfh-item')).toHaveCount(2);
  await expect(page.getByLabel('Amount of Ethereum')).toHaveValue('1');
  expect(errors).toEqual([]);
});

test('a script that loads twice changes nothing', async ({ page }) => {
  const errors = watchErrors(page);
  await site(page, `<coinfenla-price coin="bitcoin" api="${API}">${LINK}</coinfenla-price>`);
  await page.addScriptTag({ url: '/dist/coinfenla-widget.js?again' });
  await ready(page);
  await expect(page.locator('coinfenla-price .cfh-fig')).toHaveText('$48,658.04');
  expect(errors).toEqual([]);
});

test('in a browser without what the widgets need the page keeps its plain link, and no error', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    // Safari before 16.4: no constructed sheets.
    Reflect.deleteProperty(Document.prototype, 'adoptedStyleSheets');
    window.CSSStyleSheet = function CSSStyleSheet() {
      throw new TypeError('Illegal constructor');
    } as unknown as typeof CSSStyleSheet;
  });
  await site(page, `<coinfenla-price coin="bitcoin" api="${API}">Data by ${LINK}</coinfenla-price>`);
  await page.waitForLoadState('load');
  expect(await page.evaluate(() => customElements.get('coinfenla-price'))).toBeUndefined();
  await expect(page.getByText('Data by CoinFenla')).toBeVisible();
  await expect(page.getByRole('link', { name: 'CoinFenla' })).toBeVisible();
  expect(errors).toEqual([]);
});
