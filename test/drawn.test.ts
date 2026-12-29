import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/coinfenla-widget';
import type { Coin } from '../src/api';
import type { Carrier, Drawing, Host } from '../src/late';
import { freshBase, mount, only, part, parts, queries, respond, screen, scroll, settle, state, stubFetch, useWidgetSetup, wait } from './helpers';

useWidgetSetup();

/** The files the widgets asked for: a browser would load them, here each test says what comes of it. */
let asked: Carrier[] = [];
beforeEach(() => {
  asked = [];
  vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
    asked.push(...(nodes as Carrier[]));
  });
});

/** Every drawing that was made, with what it was given. */
interface Drawn {
  host: Host;
  paints: [coins: Coin[] | null, again: boolean][];
  fits: boolean[];
}
let drawn: Drawn[] = [];
beforeEach(() => {
  drawn = [];
});
const draw = (host: Host): Drawing => {
  const made: Drawn = { host, paints: [], fits: [] };
  drawn.push(made);
  host.kit.add(host.main, 'p', 'cfh-drawn');
  return { paint: (coins, again) => void made.paints.push([coins, again]), fit: (afresh) => void made.fits.push(afresh) };
};
async function comes(script: Carrier | undefined): Promise<void> {
  if (!script) throw new Error('nothing was asked for');
  script.draw = draw;
  script.onload?.(new Event('load'));
  await settle();
}
async function fails(script: Carrier | undefined): Promise<void> {
  if (!script) throw new Error('nothing was asked for');
  script.onerror?.('refused');
  await settle();
}
const prices = () => stubFetch((url) => (url.searchParams.has('ids') ? only(['coins-2-top', 'coins-2-list'], url) : respond(url.searchParams.get('show') === 'losers' ? 'coins-2-losers' : 'coins-2-gainers')));
const kinds = (element: Element): string => part(element, '.cfh-card').className;

describe('a chart', () => {
  it('asks for its file once a page, only when it is on screen, from CoinFenla and pinned by its hash', async () => {
    prices();
    screen.on = false;
    const api = freshBase();
    const charts = [await mount('coinfenla-chart', { coin: 'bitcoin', api }), await mount('coinfenla-chart', { coin: 'ethereum', api })];
    expect(asked).toEqual([]);
    // Its place is kept from the first moment
    expect(charts.map(kinds)).toEqual(Array.from({ length: 2 }, () => expect.stringMatching(/cfh-late cfh-chart/) as string));
    for (const chart of charts) scroll(chart, true);
    await settle();
    expect(asked.map(({ src, integrity, crossOrigin }) => [src, integrity, crossOrigin])).toEqual([['https://widgets.coinfenla.com/test-chart.js', 'sha384-chart', 'anonymous']]);
    // With its prices but without its drawing it still loads
    expect(charts.map(state)).toEqual(['loading', 'loading']);
    await comes(asked[0]);
    expect(charts.map(state)).toEqual(['data', 'data']);
    expect(drawn).toHaveLength(2);
    expect(asked).toHaveLength(1);
  });

  it('is painted by its file: first with the prices, then with each refresh, and told when the page changes', async () => {
    const mock = prices();
    const chart = await mount('coinfenla-chart', { coin: 'bitcoin', mode: 'Advanced', period: '1Y', hide: 'logo, cents', api: freshBase() });
    const [one] = drawn;
    // The file was there before the prices: it is told that there are none yet
    expect(one?.paints.map(([coins, again]) => [coins?.[0]?.slug, again])).toEqual([[undefined, false], ['bitcoin', false]]);
    one?.paints.splice(0, 1);
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD&detail=1']);
    // Its own places, and nothing of the plain card left in them
    expect(one?.host.main.children).toHaveLength(1);
    expect(kinds(chart)).toBe('cfh-card cfh-late cfh-chart');
    expect([one?.host.choice('mode', ['simple', 'advanced']), one?.host.choice('period', ['24h', '1y']), one?.host.hides('logo'), one?.host.hides('symbol'), one?.host.whole()]).toEqual(['advanced', '1y', true, false, 100]);
    await wait(60_000);
    expect(one?.paints.map(([coins, again]) => [coins?.length, again])).toEqual([[1, false], [1, true]]);
    chart.setAttribute('period', 'all');
    expect(one?.paints).toHaveLength(3);
    expect(queries(mock)).toHaveLength(2);
    // Another coin: loading again, in the same drawing
    chart.setAttribute('coin', 'ethereum');
    expect(state(chart)).toBe('loading');
    await settle();
    expect(one?.paints.slice(3).map(([coins, again]) => [coins?.[0]?.slug ?? null, again])).toEqual([[null, false], ['ethereum', false]]);
    expect(drawn).toHaveLength(1);
  });

  it('says what is wrong with its prices as every widget does', async () => {
    stubFetch(() => respond('error-unknown-coin'));
    const chart = await mount('coinfenla-chart', { coin: 'nobody', api: freshBase() });
    expect([state(chart), part(chart, '.cfh-status').textContent]).toEqual(['error', "There's no page for this coin."]);
  });
});

describe('the coins in 3D', () => {
  it('are the plain price card and the plain list as long as their file is refused, and ask again with the next prices', async () => {
    const mock = prices();
    const api = freshBase();
    const coin = await mount('coinfenla-price', { coin: 'bitcoin', size: 'coin', api });
    const movers = await mount('coinfenla-movers', { api });
    expect(asked.map(({ src }) => src)).toEqual(['https://widgets.coinfenla.com/test-coin.js']);
    expect([coin, movers].map(kinds)).toEqual([expect.stringContaining('cfh-late cfh-spin') as string, expect.stringContaining('cfh-late cfh-movers') as string]);
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD&detail=1', 'top=1&show=gainers&currency=USD&spark=7d&detail=1', 'top=1&show=losers&currency=USD&spark=7d&detail=1']);
    await fails(asked[0]);
    // At once: nobody waits for what doesn't come
    expect([coin, movers].map(state)).toEqual(['data', 'data']);
    expect([coin, movers].map((widget) => kinds(widget).split(' ').slice(0, 2))).toEqual([['cfh-card', 'cfh-one'], ['cfh-card', 'cfh-list']]);
    expect([coin, movers].some((widget) => kinds(widget).includes('cfh-late'))).toBe(false);
    expect(part(coin, '.cfh-fig').textContent).toBe('$48,658.04');
    expect(parts(movers, '.cfh-title').map((node) => node.textContent)).toEqual(['Venice Token', 'Starknet']);
    await wait(60_000);
    expect(asked).toHaveLength(2);
    // This time it comes
    await comes(asked[1]);
    expect(drawn).toHaveLength(2);
    expect(kinds(coin)).toBe('cfh-card cfh-late cfh-spin');
    expect(coin.shadowRoot?.querySelector('.cfh-title')).toBeNull();
    // The site changes its mind: the plain card again, whole, and back, with nothing asked for
    coin.removeAttribute('size');
    expect([kinds(coin), part(coin, '.cfh-fig').textContent, parts(coin, '.cfh-stops li')]).toEqual(['cfh-card cfh-one', '$48,658.04', expect.any(Array) as HTMLElement[]]);
    expect(coin.shadowRoot?.querySelector('.cfh-drawn')).toBeNull();
    coin.setAttribute('size', 'coin');
    await settle();
    expect([kinds(coin), state(coin), drawn.length, asked.length]).toEqual(['cfh-card cfh-late cfh-spin', 'data', 3, 2]);
  });
});
