import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { codeOf, type Choice } from '../../docs/code.js';
import { API, offline, ready, site, TAGS, watchErrors } from './pages';

test.beforeEach(({ page }) => offline(page));

test('the demo shows every widget and state, with no errors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?api=${API}`);
  await expect(page.locator('#cfh-demo-source')).toHaveText(`Every widget on this page asks ${API}.`);
  for (const widget of await page.locator(TAGS).all()) await widget.scrollIntoViewIfNeeded();
  const paper = page.locator('.cfh-demo-sites .cfh-demo-paper');
  await expect(paper.locator('.cfh-fig')).toHaveText(['$48,658.04', '$48,658.04']);
  await expect(paper.locator('.cfh-line')).toBeVisible();
  await expect(page.locator('.cfh-demo-night .cfh-title')).toHaveText(['Starknet', 'LayerZero', 'Arbitrum', 'XRP', 'Starknet', 'Ethereum']);
  await expect(page.locator('.cfh-demo-night .cfh-body')).toHaveCount(2);
  await expect(page.locator('.cfh-demo-sites .cfh-disc')).toHaveCount(3);
  await expect(page.locator('.cfh-demo-clay .cfh-in').nth(1)).toHaveValue('45,49,323.94');
  const state = (caption: string) => page.locator('figure').filter({ has: page.locator('figcaption', { hasText: caption }) });
  await expect(state('Before the prices').locator('.cfh-card')).toHaveAttribute('data-state', 'loading');
  await expect(state('No prices right now').locator('.cfh-status')).toHaveText('Price unavailable right now.');
  await expect(state('a few minutes old').locator('.cfh-note')).toHaveText('Updated 4 min ago');
  await expect(state('No rate').locator('.cfh-note')).toHaveText('In US dollars');
  await expect(state('hardly trades').locator('.cfh-say')).toHaveText('Little trading: the price may be off.');
  await expect(state('stopped trading').locator('.cfh-say')).toHaveText('No trades since 1 Oct 2026.');
  await expect(state('at a dollar').locator('.cfh-say')).toHaveText('Close to a dollar all week.');
  await expect(state('nobody knows').locator('.cfh-status')).toHaveText("There's no page for this coin.");
  await expect(state('none of the largest').locator('.cfh-status')).toHaveText('None of the largest coins is up today.');
  expect(errors).toEqual([]);
});

test('the builder shows what its code says, and names only what was changed', async ({ page }) => {
  await page.goto(`/?api=${API}`);
  const code = page.locator('#cfh-demo-snippet');
  const shown = page.locator('#cfh-demo-live');
  const field = (name: string, value = '') => page.locator(`#cfh-demo-form [name="${name}"]${value && `[value="${value}"]`}`);
  const written = async (): Promise<string> => ((await code.textContent()) ?? '').split('\n')[1] ?? '';
  await shown.scrollIntoViewIfNeeded();
  await expect(shown.locator('.cfh-fig')).toHaveText('$48,658.04');
  await expect(shown.locator('a')).toBeVisible();
  expect(await code.textContent()).toBe(codeOf({ widget: 'price', coin: 'bitcoin' }));
  await field('coin').fill('ethereum');
  await field('currency').selectOption('INR');
  await field('part', 'cents').uncheck();
  await field('part', 'sentence').uncheck();
  await expect(shown.locator('.cfh-title')).toHaveText('Ethereum');
  await expect(shown.locator('.cfh-say')).toBeHidden();
  expect(await written()).toContain('<coinfenla-price coin="ethereum" currency="INR" hide="cents,sentence" style="display:block;min-height:228px">');
  await field('widget').selectOption('list');
  await field('which').selectOption('own');
  await field('coins').fill('xrp, Bitcoin <b>');
  await field('tap').selectOption('link');
  await expect(shown.locator('.cfh-title')).toHaveText(['XRP', 'Bitcoin']);
  expect(await written()).toContain('<coinfenla-list coins="xrp,bitcoin" currency="INR" hide="cents,sentence" link="https://example.com/coins/{coin}" style=');
  await field('widget').selectOption('ticker');
  await field('which').selectOption('losers');
  await field('blocks').check();
  await expect(shown.locator('.cfh-cut').first()).toHaveText('STRK');
  expect(await written()).toContain('<coinfenla-ticker show="losers" currency="INR" hide="cents" look="blocks" style=');
  await field('widget').selectOption('chart');
  await field('mode').selectOption('advanced');
  await field('period').selectOption('1y');
  await expect(shown.locator('.cfh-say')).toHaveText(/^Down 47\.6% in a year\./);
  expect(await written()).toContain('<coinfenla-chart coin="ethereum" mode="advanced" period="1y" currency="INR" hide="cents" style="display:block;min-height:430px">');
  await field('widget').selectOption('coin');
  await expect(shown.locator('.cfh-words')).toHaveText('24 hours−3.2%');
  expect(await written()).toContain('<coinfenla-price coin="ethereum" size="coin" currency="INR" hide="cents,sentence" style="display:block;min-height:200px">');
  await field('widget').selectOption('movers');
  await expect(shown.locator('.cfh-about b')).toHaveText(['Venice Token', 'Starknet']);
  expect(await written()).toContain('<coinfenla-movers currency="INR" style="display:block;min-height:300px">Data by <a href="https://www.coinfenla.com/"');
  // The site's own colours: touching one chooses it, and one that is hard to read is named.
  await page.getByText('My own colours, corners and font').click();
  await field('ink').fill('#dddddd');
  await expect(page.locator('#cfh-demo-hard')).toHaveText('Hard to read on this page: the text.');
  expect(await written()).toContain(';--coinfenla-ink:#dddddd"');
  await page.locator('#cfh-demo-ground').selectOption('night');
  await expect(page.locator('#cfh-demo-hard')).toBeEmpty();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect.poll(() => code.textContent()).toBe(codeOf({ widget: 'price', coin: 'bitcoin' }));
});

test('asks no other host that a link to the page may name', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === 'attacker.example') asked.push(request.url());
  });
  await page.goto('/?api=https://attacker.example');
  await expect(page.locator('#cfh-demo-source')).toHaveText(/sample prices/);
  expect(await page.locator('[api*="attacker.example"]').count()).toBe(0);
  await page.locator('#cfh-demo-live').scrollIntoViewIfNeeded();
  await expect(page.locator('#cfh-demo-live .cfh-card')).toHaveAttribute('data-state', 'data');
  expect(asked).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the demo has no accessibility violations (axe), ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto(`/?api=${API}`);
    for (const widget of await page.locator(TAGS).all()) await widget.scrollIntoViewIfNeeded();
    await expect(page.locator('#cfh-demo-live .cfh-card')).toHaveAttribute('data-state', 'data');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html).slice(0, 3)])).toEqual([]);
  });
}

const CHOICES: Choice[] = (['', 'outline', 'filled'] as const).flatMap((box) => [
  { widget: 'price', coin: 'bitcoin', box },
  { widget: 'price', coin: 'tinycoin', hide: ['line'], box },
  { widget: 'price', coin: 'xrp', hide: ['sentence', 'change'], box },
  { widget: 'price', coin: 'bitcoin', hide: ['sentence', 'line', 'change', 'logo'], box },
  { widget: 'price', size: 'row', coin: 'bitcoin', box },
  { widget: 'price', size: 'row', coin: 'longcoin', width: 300, box },
  { widget: 'ticker', box },
  { widget: 'ticker', move: 'scroll', box },
  { widget: 'ticker', look: 'blocks', width: 320, box },
  { widget: 'list', box },
  { widget: 'list', coins: ['bitcoin', 'xrp', 'tether'], hide: ['logo', 'symbol'], box },
  { widget: 'converter', coin: 'bitcoin', box },
  { widget: 'price', size: 'coin', coin: 'bitcoin', box },
  { widget: 'chart', coin: 'bitcoin', mode: 'advanced', period: '7d', box },
  { widget: 'movers', box },
]);

// A phone's page has 16 px beside its text; 362 and 363, 472 and 473 are the widths where a ticker and a row change.
for (const width of [320, 362, 363, 390, 472, 473, 1280]) {
  test(`the pasted code keeps exactly the place the widget takes, on a screen of ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 4000 });
    const code = CHOICES.map((choice) => codeOf(choice).split('\n')[1] ?? '').join('\n').replace(/<coinfenla-\w+/g, `$& api="${API}"`);
    await site(page, code, 'main { padding: 16px }');
    await ready(page);
    const places = await page.locator(TAGS).evaluateAll((all) =>
      all.map((node) => [node.outerHTML.replace(/ api=.*?" | style=.*/g, ' '), getComputedStyle(node).minHeight, `${String(Math.round((node.shadowRoot?.querySelector('.cfh-frame')?.getBoundingClientRect().height ?? 0) * 10) / 10)}px`]),
    );
    expect(places.filter(([, kept, taken]) => kept !== taken)).toEqual([]);
    expect(places).toHaveLength(CHOICES.length);
  });
}
