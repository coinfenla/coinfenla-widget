import { describe, expect, it, vi } from 'vitest';
import '../src/coinfenla-widget';
import {
  fixture,
  footText,
  freshBase,
  link,
  mount,
  only,
  part,
  parts,
  queries,
  respond,
  settle,
  shown,
  state,
  statusText,
  stubFetch,
  useWidgetSetup,
  wait,
} from './helpers';

useWidgetSetup();

const names = (element: HTMLElement, item = '.cfh-item') =>
  parts(element, `${item} .cfh-name`).map((name) => name.textContent);
/** Each coin's link (its name and symbol), in order. */
const coinLinks = (element: HTMLElement, item = '.cfh-item') => parts(element, `${item} a.cfh-id`) as HTMLAnchorElement[];
const top = () => stubFetch(() => respond('coins-top'));
const byIds = (...fixtures: string[]) => stubFetch((url) => only(fixtures, url));

describe('<coinfenla-list>', () => {
  it('shows rows of coins in the order asked, and leaves out coins CoinFenla does not know', async () => {
    const mock = byIds('coins-usd');
    const element = await mount('coinfenla-list', { coins: 'ethereum, no-such-coin,Bitcoin,ethereum,haltcoin', api: freshBase() });
    expect(queries(mock)).toEqual(['ids=ethereum,no-such-coin,bitcoin,haltcoin&currency=USD']);
    expect(state(element)).toBe('data');
    expect(part(element, '.cfh-card').getAttribute('aria-label')).toBe('Coin prices');
    expect(names(element)).toEqual(['Ethereum', 'Bitcoin', 'Haltcoin']);
    const [ethereum, , halted] = parts(element, '.cfh-item');
    expect(ethereum?.tagName).toBe('LI');
    expect(ethereum?.querySelector('.cfh-sym')?.textContent).toBe('ETH');
    expect(ethereum?.querySelector('.cfh-price')?.textContent).toBe('$2,714.91');
    expect(ethereum?.querySelector('.cfh-chg')?.textContent).toBe('▼ −0.01% 24h');
    expect(halted?.querySelector('.cfh-badge')?.textContent).toBe('No trades since 1 Oct 2026');
    expect((halted?.querySelector('.cfh-chg') as HTMLElement | null)?.hidden).toBe(true);
    expect(link(element).href).toBe('https://www.coinfenla.com/');
  });

  it('shows the top 5 by default, or as many as top says, from 1 to 20, all cut from one call', async () => {
    const mock = top();
    const api = freshBase();
    const ranked = (fixture('coins-top').coins as unknown[]).length;
    const five = await mount('coinfenla-list', { api });
    const three = await mount('coinfenla-list', { top: '3', api });
    const fifty = await mount('coinfenla-list', { top: '50', api });
    const many = await mount('coinfenla-list', { top: 'many', api });
    const none = await mount('coinfenla-list', { top: '0', api });
    expect(queries(mock)).toEqual(['top=20&currency=USD']);
    expect([five, three, fifty, many, none].map((list) => names(list).length)).toEqual([
      Math.min(5, ranked),
      3,
      Math.min(20, ranked),
      Math.min(5, ranked),
      Math.min(5, ranked),
    ]);
  });

  it('leaves out slugs that are not well-formed, without asking for them', async () => {
    const mock = byIds('coins-usd');
    const element = await mount('coinfenla-list', { coins: 'bitcoin, bad slug!, top=3, ethereum', api: freshBase() });
    expect(queries(mock)).toEqual(['ids=bitcoin,ethereum&currency=USD']);
    expect(names(element)).toEqual(['Bitcoin', 'Ethereum']);
    const none = await mount('coinfenla-list', { coins: 'bad slug!', api: freshBase() });
    expect(statusText(none)).toBe("That isn't a coin name. Use the end of the coin's page address, such as bitcoin.");
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('leaves out a coin that came back unreadable, and shows the rest', async () => {
    stubFetch((url) => {
      const body = JSON.parse(JSON.stringify(fixture('coins-usd'))) as { coins: { slug: string; price?: number }[] };
      const ethereum = body.coins.find((coin) => coin.slug === 'ethereum');
      if (ethereum) delete ethereum.price;
      const ids = url.searchParams.get('ids')?.split(',') ?? [];
      return new Response(JSON.stringify({ ...body, coins: body.coins.filter((coin) => ids.includes(coin.slug)) }));
    });
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum,tether', api: freshBase() });
    expect(state(element)).toBe('data');
    expect(names(element)).toEqual(['Bitcoin', 'Tether']);
  });

  it('takes coins over top, and at most 20 of them', async () => {
    const mock = byIds('coins-top');
    const coins = Array.from({ length: 25 }, (_, i) => `coin-${String(i)}`);
    await mount('coinfenla-list', { coins: `bitcoin,${coins.join(',')}`, top: '3', api: freshBase() });
    expect(queries(mock)).toEqual([`ids=bitcoin,${coins.slice(0, 19).join(',')}&currency=USD`]);
  });

  it('marks a logo shown as an image, so its circle has no tint behind it', async () => {
    // A logo address of its own, so marking it as failed never touches other tests.
    stubFetch((url) => {
      const body = only(['coins-top'], url);
      return body.json().then((json: { coins: { logo: string | null }[] }) => {
        const [first] = json.coins;
        if (first) first.logo = 'https://www.coinfinhub.com/coin-logos/small/bitcoin.png?v=tint';
        return new Response(JSON.stringify(json));
      });
    });
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum', api: freshBase() });
    const [bitcoin, ethereum] = parts(element, '.cfh-logo');
    expect(bitcoin?.className).toBe('cfh-logo cfh-pic');
    expect(bitcoin?.querySelector('img')?.getAttribute('src')).toBe('https://cdn.coinfenla.com/coin-logos/small/bitcoin.png?v=tint');
    expect(ethereum?.className).toBe('cfh-logo');
    bitcoin?.querySelector('img')?.dispatchEvent(new Event('error'));
    expect(bitcoin?.className).toBe('cfh-logo');
  });

  it("shows a logo from either name's hosts as cdn.coinfenla.com's, and the letter for any other", async () => {
    // Addresses of their own (?v=…), so no other test's failed logo is among them.
    const logos: Record<string, string> = {
      bitcoin: 'https://cdn.coinfinhub.com/coin-logos/small/bitcoin.png?v=old-host',
      ethereum: 'https://cdn.coinfenla.com/coin-logos/small/ethereum.png?v=new-host',
      tether: 'https://cdn.coinfinhub.com.evil.example/coin-logos/small/tether.png?v=lookalike',
      quietcoin: 'https://img.example.com/coin-logos/small/quietcoin.png?v=other',
    };
    stubFetch((url) =>
      only(['coins-usd'], url)
        .json()
        .then((json: { coins: { slug: string; logo: string | null }[] }) => {
          for (const coin of json.coins) coin.logo = logos[coin.slug] ?? null;
          return new Response(JSON.stringify(json));
        }),
    );
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum,tether,quietcoin', api: freshBase() });
    expect(
      parts(element, '.cfh-logo').map((logo) => logo.querySelector('img')?.getAttribute('src') ?? `letter ${logo.textContent}`),
    ).toEqual([
      'https://cdn.coinfenla.com/coin-logos/small/bitcoin.png?v=old-host',
      'https://cdn.coinfenla.com/coin-logos/small/ethereum.png?v=new-host',
      'letter U',
      'letter Q',
    ]);
  });

  it('keeps its rows and logos between refreshes', async () => {
    byIds('coins-top');
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum', api: freshBase() });
    const [row, image] = [part(element, '.cfh-item'), part(element, '.cfh-item img')];
    await wait(61_000);
    await settle();
    expect(part(element, '.cfh-item')).toBe(row);
    expect(part(element, '.cfh-item img')).toBe(image);
  });

  it.each([
    ['rows', 'coinfenla-list', 'rows', '.cfh-item'],
    ['the strip', 'coinfenla-list', 'strip', '.cfh-item'],
    ["the ticker's first run", 'coinfenla-ticker', '', '.cfh-run:first-child .cfh-tick'],
  ])('keeps the focus on a coin across a refresh, in %s, without moving a row', async (_name, tag, layout, item) => {
    byIds('coins-usd');
    const element = await mount(tag, { coins: 'bitcoin,ethereum', ...(layout ? { layout } : {}), api: freshBase() });
    const ethereum = coinLinks(element, item)[1];
    ethereum?.focus();
    expect(element.shadowRoot?.activeElement).toBe(ethereum);
    const moved: MutationRecord[] = [];
    for (const list of parts(element, 'ul')) new MutationObserver((records) => moved.push(...records)).observe(list, { childList: true });
    await wait(61_000);
    await settle();
    expect(element.shadowRoot?.activeElement).toBe(ethereum);
    expect(moved).toEqual([]);
  });

  it('keeps the focus on a coin whose rank moves: the other rows move round it', async () => {
    let call = 0;
    stubFetch(() => {
      const body = fixture('coins-top') as { coins: unknown[] };
      // Every second answer, Bitcoin and Ethereum swap places.
      if (call++ % 2) body.coins.splice(0, 2, body.coins[1], body.coins[0]);
      return new Response(JSON.stringify(body));
    });
    const element = await mount('coinfenla-list', { top: '3', api: freshBase() });
    expect(names(element)).toEqual(['Bitcoin', 'Ethereum', 'BNB']);
    const [bitcoin, ethereum] = coinLinks(element);
    bitcoin?.focus();
    await wait(61_000);
    await settle();
    expect(names(element)).toEqual(['Ethereum', 'Bitcoin', 'BNB']);
    expect(element.shadowRoot?.activeElement).toBe(bitcoin);
    // And back, with the focus on the coin that moves down.
    ethereum?.focus();
    await wait(61_000);
    await settle();
    expect(names(element)).toEqual(['Bitcoin', 'Ethereum', 'BNB']);
    expect(element.shadowRoot?.activeElement).toBe(ethereum);
  });

  it('carries the rate label', async () => {
    stubFetch(() => respond('coins-inr'));
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum', currency: 'INR', api: freshBase() });
    expect(parts(element, '.cfh-price').map((price) => price.textContent)).toEqual([
      '₹82,99,733.90',
      '₹2,61,732.08',
    ]);
    expect(footText(element)).toBe('');
  });

  it('switches to the strip with layout="strip", without asking again', async () => {
    const mock = top();
    const element = await mount('coinfenla-list', { api: freshBase() });
    const row = part(element, '.cfh-item');
    element.setAttribute('layout', 'strip');
    await settle();
    expect(mock).toHaveBeenCalledTimes(1);
    expect(part(element, '.cfh-item')).toBe(row);
  });

  it('speaks of prices, plural, while loading and on errors', async () => {
    stubFetch(() => new Promise<Response>(() => undefined));
    const loading = await mount('coinfenla-list', { api: freshBase() });
    expect(statusText(loading)).toBe('Loading prices…');
    expect(shown(part(loading, '.cfh-main'))).toBe(false);
    stubFetch(() => respond('error-prices-unavailable'));
    const down = await mount('coinfenla-list', { api: freshBase() });
    expect(statusText(down)).toBe('Prices unavailable right now.');
    expect(link(down).href).toBe('https://www.coinfenla.com/');
  });

  it('says so when it knows none of the coins', async () => {
    byIds('coins-top');
    const element = await mount('coinfenla-list', { coins: 'no-such-coin,other-coin', api: freshBase() });
    expect(state(element)).toBe('error');
    expect(statusText(element)).toBe("There's no page for these coins.");
  });

  it('writes text only', async () => {
    byIds('coins-hostile');
    const element = await mount('coinfenla-list', { coins: 'hostile', api: freshBase() });
    expect(element.shadowRoot?.querySelector('img, script, style, b, i, em')).toBeNull();
    expect([...(element.shadowRoot?.querySelectorAll('svg') ?? [])].map((node) => node.getAttribute('class'))).toEqual(['cfh-mark']);
    expect(names(element)).toEqual(['<img src=x onerror=alert(1)>']);
    // Its link goes to CoinFenla, whatever the answer said (javascript:…).
    expect(coinLinks(element).map((a) => a.getAttribute('href'))).toEqual(['https://www.coinfenla.com/price/hostile']);
  });

  it.each(['rows', 'strip'])("opens each coin's page in a new tab, nofollow, in %s", async (layout) => {
    byIds('coins-usd');
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum', layout, api: freshBase() });
    const links = coinLinks(element);
    expect(links.map((a) => a.href)).toEqual(['https://www.coinfenla.com/price/bitcoin', 'https://www.coinfenla.com/price/ethereum']);
    for (const a of links) {
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('nofollow noopener');
      expect(a.tabIndex).toBe(0);
      // The link is the coin's name and symbol, inside its row; the price and change stay beside it.
      expect(a.textContent).toMatch(/^(Bitcoin BTC|Ethereum ETH) $/);
    }
    // The credit is the one followed link, and the only link that isn't a coin's.
    expect(link(element).rel).toBe('noopener');
    expect(parts(element, 'a')).toHaveLength(3);
  });

  it("keeps a coin as a plain row when its page can't be known", async () => {
    stubFetch(() => {
      const body = fixture('coins-top') as { coins: { slug: string; url: string }[] };
      const [first] = body.coins;
      if (first) Object.assign(first, { slug: 'Not A Slug', url: 'https://example.com/price/bitcoin' });
      return new Response(JSON.stringify(body));
    });
    const element = await mount('coinfenla-list', { top: '2', api: freshBase() });
    const [plain, linked] = coinLinks(element);
    expect(plain?.hasAttribute('href')).toBe(false);
    expect(plain?.textContent).toContain('Bitcoin');
    expect(linked?.getAttribute('href')).toBe('https://www.coinfenla.com/price/ethereum');
  });
});

describe('a price that changes', () => {
  /** coins-usd (or coins-inr), with Bitcoin's and Ethereum's prices moved by these factors from the second answer on. */
  function moving(bitcoin: number, ethereum: number) {
    let call = 0;
    return stubFetch((url) => {
      const body = fixture(url.searchParams.get('currency') === 'INR' ? 'coins-inr' : 'coins-usd') as {
        coins: { slug: string; price: number }[];
      };
      const factor = (slug: string): number => (slug === 'bitcoin' ? bitcoin : slug === 'ethereum' ? ethereum : 1);
      if (call++) for (const coin of body.coins) coin.price *= factor(coin.slug);
      const ids = url.searchParams.get('ids')?.split(',') ?? [];
      return new Response(JSON.stringify({ ...body, coins: body.coins.filter((coin) => ids.includes(coin.slug)) }));
    });
  }
  /** The flash class on each price: cfh-rise, cfh-fall, or ''. */
  const flashes = (element: HTMLElement, item = '.cfh-item') =>
    parts(element, `${item} .cfh-price`).map((price) => price.className.replace('cfh-price', '').trim());

  it('takes its colour on a refresh that changes it, never on the first paint, and only the price', async () => {
    moving(1.01, 0.99);
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum,tether', api: freshBase() });
    expect(flashes(element)).toEqual(['', '', '']);
    await wait(61_000);
    await settle();
    expect(parts(element, '.cfh-price').map((price) => price.textContent)).toEqual(['$86,952.89', '$2,687.76', '$1.00']);
    expect(flashes(element)).toEqual(['cfh-rise', 'cfh-fall', '']);
    // Colour only: the change keeps its own class, and nothing else changes.
    expect(parts(element, '.cfh-chg').map((change) => change.className)).toEqual(['cfh-chg cfh-down', 'cfh-chg cfh-down', 'cfh-chg cfh-up']);
    // Nothing is announced: no price is in a live region.
    expect(element.shadowRoot?.querySelector('[aria-live] .cfh-price, [role="status"] .cfh-price')).toBeNull();
    // The colour goes once its animation ends or is cut short, so the next change can show it again.
    parts(element, '.cfh-price')[0]?.dispatchEvent(new Event('animationend'));
    parts(element, '.cfh-price')[1]?.dispatchEvent(new Event('animationcancel'));
    expect(flashes(element)).toEqual(['', '', '']);
    // The same prices again: nothing.
    await wait(61_000);
    await settle();
    expect(flashes(element)).toEqual(['', '', '']);
  });

  it('stays still with reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    moving(1.01, 0.99);
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum', api: freshBase() });
    await wait(61_000);
    await settle();
    expect(parts(element, '.cfh-price')[0]?.textContent).toBe('$86,952.89');
    expect(flashes(element)).toEqual(['', '']);
  });

  it('is not shown for prices in another currency', async () => {
    moving(1.01, 0.99);
    const element = await mount('coinfenla-list', { coins: 'bitcoin,ethereum', api: freshBase() });
    element.setAttribute('currency', 'INR');
    await settle();
    expect(parts(element, '.cfh-price')[0]?.textContent).toMatch(/^₹/);
    expect(flashes(element)).toEqual(['', '']);
  });

  it('shows in every copy of the ticker at once', async () => {
    moving(1.01, 0.99);
    const element = await mount('coinfenla-ticker', { coins: 'bitcoin,ethereum', api: freshBase() });
    expect(flashes(element, '.cfh-tick')).toEqual(['', '', '', '']);
    await wait(61_000);
    await settle();
    expect(flashes(element, '.cfh-tick')).toEqual(['cfh-rise', 'cfh-fall', 'cfh-rise', 'cfh-fall']);
  });
});

describe('<coinfenla-ticker>', () => {
  it('shows the top 10 by default, twice: the copy for the loop hidden, and never a tab stop', async () => {
    const mock = top();
    const element = await mount('coinfenla-ticker', { api: freshBase() });
    expect(queries(mock)).toEqual(['top=20&currency=USD']);
    const [run, copy] = parts(element, '.cfh-run');
    expect(run?.getAttribute('aria-hidden')).toBeNull();
    expect(copy?.getAttribute('aria-hidden')).toBe('true');
    // Not inert: a click on a coin of the copy opens its page too.
    expect(copy?.inert).toBe(false);
    const linksOf = (list: HTMLElement | undefined) => [...(list?.querySelectorAll<HTMLAnchorElement>('a.cfh-id') ?? [])];
    expect(linksOf(run).map((a) => [a.getAttribute('href'), a.tabIndex, a.rel])).toEqual(
      linksOf(copy).map((a) => [a.getAttribute('href'), 0, a.rel]),
    );
    expect(linksOf(copy).every((a) => a.tabIndex === -1 && a.target === '_blank' && a.rel === 'nofollow noopener')).toBe(true);
    expect(linksOf(run)[0]?.href).toBe('https://www.coinfenla.com/price/bitcoin');
    expect(names(element, '.cfh-run:first-child .cfh-tick')).toEqual(names(element, '.cfh-run:last-child .cfh-tick'));
    expect(names(element, '.cfh-run:first-child .cfh-tick')).toHaveLength((fixture('coins-top').coins as unknown[]).length);
    expect(part(element, '.cfh-tick .cfh-sym').textContent).toBe('BTC');
    expect(link(element).href).toBe('https://www.coinfenla.com/');
  });

  it('can be focused, to pause it or scroll it', async () => {
    top();
    const element = await mount('coinfenla-ticker', { api: freshBase() });
    expect(part(element, '.cfh-view').tabIndex).toBe(0);
    expect(part(element, '.cfh-card').getAttribute('aria-label')).toBe('Coin prices');
  });

  it('goes back to its own place in the loop once the focus leaves its coins, unless it stands still', async () => {
    top();
    const element = await mount('coinfenla-ticker', { api: freshBase() });
    const view = part(element, '.cfh-view');
    const next = parts(element, '.cfh-run:first-child a.cfh-id')[1] ?? null;
    const leave = (to: Element | null): number => {
      view.scrollLeft = 120;
      view.dispatchEvent(new FocusEvent('focusout', { relatedTarget: to }));
      return view.scrollLeft;
    };
    // From one coin to the next, the browser scrolls the view to it: kept.
    expect(next).not.toBeNull();
    expect(leave(next)).toBe(120);
    expect(leave(null)).toBe(0);
    expect(leave(document.body)).toBe(0);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    expect(leave(null)).toBe(120);
  });

  it("stands at the start of its loop while its coins have the keyboard's focus, never for a pointer's", async () => {
    top();
    const element = await mount('coinfenla-ticker', { api: freshBase() });
    const view = part(element, '.cfh-view');
    const held = () => part(element, '.cfh-track').classList.contains('cfh-hold');
    const [first, second] = parts(element, '.cfh-run:first-child a.cfh-id');
    // happy-dom has no :focus-visible: the test says whether the focus came from the keyboard.
    let keyboard = false;
    for (const coin of [first, second]) {
      if (coin) Object.defineProperty(coin, 'matches', { value: (selector: string) => selector === ':focus-visible' && keyboard });
    }
    const enter = (coin: HTMLElement | undefined) => coin?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const leave = (coin: HTMLElement | undefined, to: Element | null) => coin?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));
    // A click's focus: the coin stays under the pointer.
    enter(first);
    expect(held()).toBe(false);
    keyboard = true;
    enter(first);
    expect(held()).toBe(true);
    // From coin to coin it stays at its start; back on the view, or out of the ticker, it goes on.
    leave(first, second ?? null);
    enter(second);
    expect(held()).toBe(true);
    leave(second, view);
    expect(held()).toBe(false);
    enter(first);
    leave(first, null);
    expect(held()).toBe(false);
  });

  it("never takes the focus into a copy on a click, though the copy's coin opens its page", async () => {
    top();
    const element = await mount('coinfenla-ticker', { api: freshBase() });
    /** A press of the mouse button on a coin: whether its default (the focus) is prevented. */
    const press = (coin: HTMLElement): boolean => {
      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      coin.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(parts(element, '.cfh-run:first-child a.cfh-id').map(press)).toEqual(Array(5).fill(false));
    expect(parts(element, '.cfh-run[aria-hidden="true"] a.cfh-id').map(press)).toEqual(Array(5).fill(true));
  });

  it('repeats the run until half the track covers the view, and moves at the same speed however wide', async () => {
    // A ResizeObserver the test drives, and sizes the test sets: happy-dom lays nothing out.
    let resized: () => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(): void {
          // The test calls resized() itself.
        }
      },
    );
    byIds('coins-usd');
    const ticker = await mount('coinfenla-ticker', { coins: 'bitcoin,ethereum', api: freshBase() });
    const view = part(ticker, '.cfh-view');
    const size = (viewWidth: number, runWidth: number): void => {
      Object.defineProperty(view, 'clientWidth', { configurable: true, value: viewWidth });
      for (const run of parts(ticker, '.cfh-run')) Object.defineProperty(run, 'offsetWidth', { configurable: true, value: runWidth });
      resized();
    };
    const runs = () => parts(ticker, '.cfh-run');
    // In the widget's own sheet, never an inline style (WebKit refuses those under a strict CSP).
    const duration = () => {
      const own = [...(ticker.shadowRoot?.adoptedStyleSheets[1]?.cssRules ?? [])].map((rule) => rule.cssText).join('');
      expect(part(ticker, '.cfh-track').getAttribute('style')).toBeNull();
      return /animation-duration:\s*(\d+s)/.exec(own)?.[1];
    };

    // Two coins, 300 px, in a 1,000 px view: 4 runs make the half that covers it, 8 in all; 1,200 px at 45 px/s.
    size(1000, 300);
    expect(runs()).toHaveLength(8);
    expect(duration()).toBe('27s');
    for (const copy of runs().slice(1)) {
      expect(copy.getAttribute('aria-hidden')).toBe('true');
      expect([...copy.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.tabIndex)).toEqual([-1, -1]);
    }
    expect(runs()[0]?.getAttribute('aria-hidden')).toBeNull();
    expect(runs().every((run) => run.querySelectorAll('.cfh-tick').length === 2)).toBe(true);
    // A price a digit longer keeps the duration, so the strip never jumps.
    size(1000, 310);
    expect(duration()).toBe('27s');
    // A narrower view needs fewer copies, and the same speed: 2 × 600 px in 27 s.
    size(500, 600);
    expect(runs()).toHaveLength(2);
    expect(duration()).toBe('13s');
  });

  it('takes coins, and top from 1 to 20', async () => {
    const mock = stubFetch((url) => (url.searchParams.has('top') ? respond('coins-top') : only(['coins-top'], url)));
    const api = freshBase();
    await mount('coinfenla-ticker', { coins: 'bitcoin,ethereum', api });
    const four = await mount('coinfenla-ticker', { top: '4', api });
    expect(queries(mock)).toEqual(['ids=bitcoin,ethereum&currency=USD', 'top=20&currency=USD']);
    expect(names(four, '.cfh-run:first-child .cfh-tick')).toHaveLength(4);
  });
});
