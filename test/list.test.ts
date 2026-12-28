import { describe, expect, it, vi } from 'vitest';
import '../src/coinfenla-widget';
import { fixture, freshBase, mount, only, part, parts, queries, respond, settle, shown, state, statusText, stubFetch, useWidgetSetup, wait } from './helpers';

useWidgetSetup();

const MINUTE = 60_000;
const LIST = ['coins-2-list', 'coins-2-top', 'coins-usd'];
/** Lists by rank from their own fixtures, coins by name from all. */
const answers = () =>
  stubFetch((url) => {
    const show = url.searchParams.get('show') ?? (url.searchParams.has('top') ? 'top' : '');
    if (!show) return only(LIST, url);
    const body = fixture(`coins-2-${show}`);
    return new Response(JSON.stringify({ ...body, coins: (body.coins as unknown[]).slice(0, Number(url.searchParams.get('top'))) }));
  });
const list = (attributes: Record<string, string>) => mount('coinfenla-list', { api: freshBase(), ...attributes });
const names = (element: Element) => parts(element, '.cfh-title').map((node) => node.textContent);
const items = (element: Element) => parts(element, '.cfh-item');

describe('the rows', () => {
  it('are the coins asked for, in that order; a coin CoinFenla does not know is left out', async () => {
    const mock = answers();
    const element = await list({ coins: ' Bitcoin, no-such-coin,XRP ,bitcoin' });
    expect(queries(mock)).toEqual(['ids=bitcoin,no-such-coin,xrp&currency=USD&spark=7d&detail=1']);
    expect(names(element)).toEqual(['Bitcoin', 'XRP']);
    expect(items(element)[1]?.textContent).toBe('XXRPXRP$0.7601▼−5.12% 24h');
    expect(part(element, '.cfh-card').getAttribute('aria-label')).toBe('Coin prices');
  });

  it('are the top 5 by default, or as many as top says, from 1 to 20', async () => {
    const mock = answers();
    await list({});
    for (const top of ['3', '0', '99', 'many']) await list({ top });
    expect(queries(mock).map((query) => query.split('&')[0])).toEqual(['top=5', 'top=3', 'top=5', 'top=20', 'top=5']);
  });

  it("are the day's gainers or losers with show", async () => {
    const mock = answers();
    const element = await list({ show: 'Gainers', top: '3' });
    expect(names(element)).toEqual(['Venice Token', 'OKB', 'JUST']);
    element.setAttribute('show', 'losers');
    await settle();
    expect(names(element)).toEqual(['Starknet', 'LayerZero', 'Arbitrum']);
    expect(queries(mock).map((query) => query.split('&currency')[0])).toEqual(['top=3&show=gainers', 'top=3&show=losers']);
  });

  it('say it when none of the largest coins rose', async () => {
    stubFetch(() => new Response(JSON.stringify({ currency: 'USD', coins: [], missing: [] })));
    const element = await list({ show: 'gainers' });
    expect(state(element)).toBe('none');
    expect(statusText(element)).toBe('None of the largest coins is up today.');
  });

  it('take coins over show and top, and at most 20', async () => {
    const mock = answers();
    await list({ coins: Array.from({ length: 25 }, (_, i) => `coin-${i}`).join(','), show: 'gainers', top: '3' });
    expect(queries(mock)[0]?.split('&')[0]?.split(',')).toHaveLength(20);
  });

  it('leave out names that are not well-formed, without asking for them, and an unreadable coin', async () => {
    const mock = stubFetch((url) => {
      const ids = url.searchParams.get('ids')?.split(',') ?? [];
      const body = fixture('coins-2-list') as { coins: { slug: string; price?: number }[] };
      for (const coin of body.coins) if (coin.slug === 'xrp') delete coin.price;
      return new Response(JSON.stringify({ ...body, coins: body.coins.filter((coin) => ids.includes(coin.slug)) }));
    });
    const element = await list({ coins: 'bitcoin,Bit Coin,xrp,-x,tether' });
    expect(queries(mock)[0]?.split('&')[0]).toBe('ids=bitcoin,xrp,tether');
    expect(names(element)).toEqual(['Bitcoin', 'Tether']);
  });

  it('keep their places while they load, and when nothing comes', async () => {
    stubFetch(() => new Promise<Response>(() => undefined));
    expect(items(await list({ top: '7' }))).toHaveLength(7);
    expect(items(await list({ coins: 'bitcoin,xrp,tether' }))).toHaveLength(3);
    stubFetch(() => respond('error-prices-unavailable'));
    const failed = await list({ top: '4' });
    expect(state(failed)).toBe('error');
    expect(statusText(failed)).toBe('Prices unavailable right now.');
    expect(items(failed)).toHaveLength(4);
    expect(parts(failed, 'button')).toHaveLength(0);
  });

  it('put a note in the place of a change that says nothing', async () => {
    answers();
    const element = await list({ coins: 'quietcoin,haltcoin,bitcoin' });
    expect(parts(element, '.cfh-num .cfh-chg').map((node) => [node.textContent, node.className])).toEqual([
      ['Little trading 24h', 'cfh-chg cfh-flat'],
      ['No trades 24h', 'cfh-chg cfh-flat'],
      ['▼−2.55% 24h', 'cfh-chg cfh-down'],
    ]);
    expect(parts(element, '.cfh-num .cfh-per').map(shown)).toEqual([false, false, true]);
  });

  it('hide the parts that hide names; without the 7-day line it is not asked for', async () => {
    const mock = answers();
    const element = await list({ coins: 'bitcoin', hide: 'week,logo,symbol,change' });
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD&detail=1']);
    expect(part(element, '.cfh-week').hasAttribute('hidden')).toBe(true);
    expect(['.cfh-logo', '.cfh-sym', '.cfh-num .cfh-chg'].map((selector) => shown(part(element, selector)))).toEqual([false, false, false]);
  });
});

describe('a tap on a row', () => {
  it('opens the coin there: its day and its line with stops, and closes it again', async () => {
    const mock = answers();
    const element = await list({ coins: 'bitcoin,xrp' });
    const [bitcoin, xrp] = items(element);
    expect(bitcoin?.localName).toBe('button');
    expect(bitcoin?.getAttribute('aria-expanded')).toBe('false');
    expect(parts(element, '.cfh-more')).toHaveLength(0);
    xrp?.click();
    expect(xrp?.getAttribute('aria-expanded')).toBe('true');
    const more = part(element, '.cfh-more');
    expect(xrp?.getAttribute('aria-controls')).toBe(more.id);
    expect(more.querySelector('.cfh-say')?.textContent).toBe('Is that a lot? Yes. It falls this much about once a month.');
    expect([...more.querySelectorAll('li')].map((stop) => stop.textContent)).toEqual(['1 year▼−59.3%', '30 days▼−19.0%', '7 days▲+1.3%', 'Now']);
    xrp?.click();
    expect(shown(more)).toBe(false);
    expect(xrp?.getAttribute('aria-expanded')).toBe('false');
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('opens a coin without a past with a word, not an empty space', async () => {
    stubFetch(() => {
      const body = fixture('coins-2-card') as { coins: Record<string, unknown>[] };
      for (const field of ['change7d', 'change30d', 'change1y', 'day']) Reflect.deleteProperty(body.coins[0] ?? {}, field);
      return new Response(JSON.stringify(body));
    });
    const element = await list({ coins: 'bitcoin' });
    items(element)[0]?.click();
    expect(part(element, '.cfh-more .cfh-say').textContent).toBe('Nothing to compare with yet.');
    expect(shown(part(element, '.cfh-more .cfh-say'))).toBe(true);
    expect(part(element, '.cfh-stops').classList).toContain('cfh-none');
  });

  it('does nothing when there is nothing to open', async () => {
    const mock = answers();
    const element = await list({ coins: 'bitcoin', hide: 'sentence,line' });
    expect(items(element)[0]?.localName).toBe('div');
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD&spark=7d']);
    element.setAttribute('hide', 'sentence');
    await settle();
    expect(items(element)[0]?.localName).toBe('button');
  });

  it('leaves an open coin open through a refresh, with its new figures', async () => {
    let change = -2;
    stubFetch(() => {
      const body = fixture('coins-2-card') as { coins: Record<string, unknown>[] };
      Object.assign(body.coins[0] ?? {}, { change30d: change });
      return new Response(JSON.stringify(body));
    });
    const element = await list({ coins: 'bitcoin' });
    items(element)[0]?.click();
    change = 5;
    await wait(MINUTE);
    await settle();
    expect(shown(part(element, '.cfh-more'))).toBe(true);
    expect(parts(element, '.cfh-more li')[1]?.textContent).toBe('30 days▲+5.0%');
  });

  it("goes to the site's own page with link, the coin's name in it, and asks for no details", async () => {
    const mock = answers();
    const element = await list({ coins: 'bitcoin,xrp', link: '/coins/{coin}?from={coin}' });
    expect(queries(mock)).toEqual(['ids=bitcoin,xrp&currency=USD&spark=7d']);
    expect(items(element).map((item) => [item.localName, item.getAttribute('href')])).toEqual([
      ['a', '/coins/bitcoin?from=bitcoin'],
      ['a', '/coins/xrp?from=xrp'],
    ]);
    // The site's own links: no target and no rel of ours.
    expect(items(element)[0]?.getAttributeNames().sort()).toEqual(['class', 'href']);
  });

  it('opens the coin when link is no web address', async () => {
    answers();
    for (const link of ['javascript:alert(1)', 'data:text/html,x', '']) {
      expect(items(await list({ coins: 'bitcoin', link }))[0]?.localName, link).toBe('button');
    }
  });

  it('does nothing with tap="none", and changes with the attribute', async () => {
    answers();
    const element = await list({ coins: 'bitcoin', tap: 'none' });
    expect(items(element)[0]?.localName).toBe('div');
    expect(parts(element, '.cfh-more-mark')).toHaveLength(0);
    element.removeAttribute('tap');
    await settle();
    expect(items(element)[0]?.localName).toBe('button');
  });
});

describe('a refresh', () => {
  it('keeps the rows and their logos, and the focus on a coin whose place moves', async () => {
    let order = ['bitcoin', 'xrp', 'tether'];
    stubFetch(() => {
      const coins = (fixture('coins-2-list') as { coins: { slug: string }[] }).coins;
      return new Response(JSON.stringify({ currency: 'USD', coins: order.map((slug) => coins.find((coin) => coin.slug === slug)) }));
    });
    const element = await list({ top: '3' });
    const [bitcoin, xrp, tether] = items(element);
    const image = part(element, '.cfh-logo img');
    xrp?.focus();
    order = ['tether', 'xrp', 'bitcoin'];
    await wait(MINUTE);
    await settle();
    expect(names(element)).toEqual(['Tether', 'XRP', 'Bitcoin']);
    expect(items(element)).toEqual([tether, xrp, bitcoin]);
    expect(element.shadowRoot?.activeElement).toBe(xrp);
    expect(part(element, '.cfh-logo img')).toBe(image);
  });

  it('takes the colour on a price it changed, and stays still for visitors who ask for less motion', async () => {
    let factor = 1;
    stubFetch(() => {
      const body = fixture('coins-2-card') as { coins: { price: number }[] };
      for (const coin of body.coins) coin.price *= factor;
      return new Response(JSON.stringify(body));
    });
    const element = await list({ coins: 'bitcoin' });
    const price = () => part(element, '.cfh-num .cfh-p');
    factor = 1.01;
    await wait(MINUTE);
    await settle();
    expect(price().className).toBe('cfh-p cfh-rise');
    price().dispatchEvent(new Event('animationend'));
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined }));
    factor = 1.02;
    await wait(MINUTE);
    await settle();
    expect(price().className).toBe('cfh-p');
  });
});
