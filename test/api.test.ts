import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCoins, HOST, logoUrl, type Answer, type Ask, type Coin, type Failure, type Rank, type Want } from '../src/api';
import { coinOf, fixture, freshBase, offline, only, queries, respond, stubFetch } from './helpers';

const messageOf = (name: string): string => (fixture(name).error as { message: string }).message;

/** How a widget asks: US dollars, the price alone, unless a test says otherwise. */
const ask = (base: string, currency = 'USD', more: Partial<Ask> = {}): Ask => ({ base, currency, week: false, detail: false, ...more });
const top = (count: number, show: Rank['show'] = 'top'): Rank => ({ show, count });

async function answerFor(name: string, wants: Want[] = ['bitcoin'], currency = 'USD', more: Partial<Ask> = {}): Promise<Answer> {
  stubFetch(() => respond(name));
  return getCoins(ask(freshBase(), currency, more), wants);
}

async function coinsFor(name: string, wants?: Want[], currency?: string, more?: Partial<Ask>): Promise<Coin[]> {
  const answer = await answerFor(name, wants, currency, more);
  if (!answer.ok) throw new Error(`expected coins, got ${answer.code}`);
  return answer.coins;
}

async function failureFor(name: string, wants?: Want[], currency?: string): Promise<Failure> {
  const answer = await answerFor(name, wants, currency);
  if (answer.ok) throw new Error('expected a failure');
  return answer;
}

async function firstCoin(name: string, wants?: Want[], more?: Partial<Ask>): Promise<Coin> {
  const [coin] = await coinsFor(name, wants, 'USD', more);
  if (!coin) throw new Error('no coin');
  return coin;
}

/** An answer whose first coins a test has changed. */
function changed(name: string, change: (...coins: Record<string, unknown>[]) => void): void {
  stubFetch(() => {
    const body = fixture(name) as { coins: Record<string, unknown>[] };
    change(...body.coins);
    return new Response(JSON.stringify(body));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the request', () => {
  it('is a simple GET with no credentials and no custom headers', async () => {
    const mock = stubFetch(() => respond('coins-inr'));
    const base = freshBase();
    await getCoins(ask(base, 'INR'), ['bitcoin']);
    expect(mock).toHaveBeenCalledTimes(1);
    const [url, init] = mock.mock.calls[0] ?? [];
    expect(url).toBe(`${base}/v1/coins?ids=bitcoin&currency=INR`);
    expect(init?.credentials).toBe('omit');
    expect(init?.method).toBeUndefined();
    expect(init?.headers).toBeUndefined();
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('asks for the 7-day line, the details, and a list by rank only when a widget shows them', async () => {
    const mock = stubFetch(() => respond('coins-top'));
    const base = freshBase();
    await getCoins(ask(base, 'USD', { week: true }), ['bitcoin']);
    await getCoins(ask(base, 'EUR'), [top(10)]);
    await getCoins(ask(base, 'USD', { week: true, detail: true }), [top(5, 'gainers')]);
    await getCoins(ask(base, 'USD', { detail: true }), [top(3, 'losers')]);
    expect(queries(mock)).toEqual([
      'ids=bitcoin&currency=USD&spark=7d',
      'top=10&currency=EUR',
      'top=5&show=gainers&currency=USD&spark=7d&detail=1',
      'top=3&show=losers&currency=USD&detail=1',
    ]);
  });

  it('encodes a currency however it is written, and survives a lone surrogate', async () => {
    const mock = stubFetch(() => respond('error-invalid-currency'));
    const base = freshBase();
    for (const currency of ['U S', 'EUR&top=5', String.fromCharCode(0xd800)]) await getCoins(ask(base, currency), ['bitcoin']);
    expect(mock.mock.calls.map(([url]) => url)).toEqual([
      `${base}/v1/coins?ids=bitcoin&currency=U+S`,
      `${base}/v1/coins?ids=bitcoin&currency=EUR%26top%3D5`,
      `${base}/v1/coins?ids=bitcoin&currency=%EF%BF%BD`,
    ]);
  });
});

describe('merging', () => {
  it('asks once for the coins widgets want in the same tick, with the same currency and line', async () => {
    const mock = stubFetch((url) => only(['coins-usd'], url));
    const base = freshBase();
    const [one, two, three] = await Promise.all([
      getCoins(ask(base), ['bitcoin']),
      getCoins(ask(base), ['ethereum', 'bitcoin']),
      getCoins(ask(base), ['tether']),
    ]);
    expect(queries(mock)).toEqual(['ids=bitcoin,ethereum,tether&currency=USD']);
    expect(one.ok && one.coins.map((coin) => coin.slug)).toEqual(['bitcoin']);
    expect(two.ok && two.coins.map((coin) => coin.slug)).toEqual(['ethereum', 'bitcoin']);
    expect(three.ok && three.coins.map((coin) => coin.slug)).toEqual(['tether']);
  });

  it('keeps calls apart by API, currency and line', async () => {
    const mock = stubFetch((url) => only(['coins-top'], url));
    const base = freshBase();
    await Promise.all([
      getCoins(ask(base), ['bitcoin']),
      getCoins(ask(base, 'INR'), ['bitcoin']),
      getCoins(ask(base, 'USD', { week: true }), ['bitcoin']),
      getCoins(ask(freshBase()), ['bitcoin']),
    ]);
    expect(queries(mock)).toEqual([
      'ids=bitcoin&currency=USD',
      'ids=bitcoin&currency=INR',
      'ids=bitcoin&currency=USD&spark=7d',
      'ids=bitcoin&currency=USD',
    ]);
  });

  it('splits more than 20 coins into calls of 20', async () => {
    const mock = stubFetch((url) => only(['coins-top'], url));
    const base = freshBase();
    const slugs = Array.from({ length: 25 }, (_, i) => `coin-${String(i)}`);
    await Promise.all([getCoins(ask(base), slugs.slice(0, 15)), getCoins(ask(base), slugs.slice(10))]);
    expect(queries(mock)).toEqual([`ids=${slugs.slice(0, 20).join(',')}&currency=USD`, `ids=${slugs.slice(20).join(',')}&currency=USD`]);
  });

  it("asks for a list once, as long as the longest that is wanted, and cuts it to each widget's own", async () => {
    const mock = stubFetch((url) => (url.searchParams.has('top') ? respond('coins-top') : only(['coins-usd'], url)));
    const base = freshBase();
    const [five, three, tether, gainers] = await Promise.all([
      getCoins(ask(base), [top(5)]),
      getCoins(ask(base), [top(3)]),
      getCoins(ask(base), ['tether']),
      getCoins(ask(base), [top(2, 'gainers')]),
    ]);
    expect(queries(mock)).toEqual(['top=5&currency=USD', 'ids=tether&currency=USD', 'top=2&show=gainers&currency=USD']);
    expect(five.ok && five.coins.map((coin) => coin.slug)).toEqual((fixture('coins-top').coins as { slug: string }[]).map((coin) => coin.slug));
    expect(three.ok && three.coins.map((coin) => coin.slug)).toEqual(['bitcoin', 'ethereum', 'bnb']);
    expect(tether.ok && tether.coins.map((coin) => coin.slug)).toEqual(['tether']);
    expect(gainers.ok && gainers.coins).toHaveLength(2);
  });

  it('leaves an unreadable coin out of a list, while a widget that asked for it alone fails', async () => {
    stubFetch(() => {
      const body = fixture('coins-usd') as { coins: { slug: string; price?: number }[] };
      const ethereum = body.coins.find((coin) => coin.slug === 'ethereum');
      if (ethereum) delete ethereum.price;
      return new Response(JSON.stringify(body));
    });
    const base = freshBase();
    const [list, alone] = await Promise.all([
      getCoins(ask(base), ['bitcoin', 'ethereum', 'tether']),
      getCoins(ask(base), ['ethereum']),
    ]);
    expect(list.ok && list.coins.map((coin) => coin.slug)).toEqual(['bitcoin', 'tether']);
    expect(!alone.ok && alone.code).toBe('bad_response');
  });

  it('leaves an unreadable coin out of the ranked list', async () => {
    stubFetch(() => {
      const body = fixture('coins-top') as { coins: { price?: number }[] };
      delete body.coins[0]?.price;
      return new Response(JSON.stringify(body));
    });
    const answer = await getCoins(ask(freshBase()), [top(3)]);
    expect(answer.ok && answer.coins.map((coin) => coin.slug)).toEqual(['ethereum', 'bnb', 'xrp']);
  });

  it('fails every widget in a call that fails', async () => {
    stubFetch(() => respond('error-prices-unavailable'));
    const base = freshBase();
    const answers = await Promise.all([getCoins(ask(base), ['bitcoin']), getCoins(ask(base), ['ethereum'])]);
    expect(answers.map((answer) => !answer.ok && answer.code)).toEqual(['prices_unavailable', 'prices_unavailable']);
  });
});

describe('a 200 answer', () => {
  it('gives the coins of the contract example', async () => {
    expect(await coinsFor('coins-usd', ['bitcoin', 'ethereum'])).toEqual([
      {
        slug: 'bitcoin',
        name: 'Bitcoin',
        symbol: 'BTC',
        logo: `${HOST}/coin-logos/small/bitcoin.png?v=1791187200`,
        price: 86091.97,
        currency: 'USD',
        change: -0.009326364692217,
        trading: 'listed',
        stopped: null,
        updatedAt: Date.parse('2026-10-06T10:55:01Z'),
        week: null,
        longer: { year: null, month: null, week: null },
        dollar: false,
        day: null,
      },
      expect.objectContaining({ slug: 'ethereum', logo: null, price: 2714.91 }),
    ]);
  });

  it('reads the details: the longer changes, whether the day is a lot, and a dollar coin', async () => {
    const coins = await coinsFor('coins-2-list', ['bitcoin', 'tether', 'mango-network', 'aelf'], 'USD', { week: true, detail: true });
    expect(coins.map(({ slug, longer, dollar, day, week }) => [slug, longer, dollar, day, week?.length])).toEqual([
      ['bitcoin', { year: -44.671729005055624, month: -18.240747792134048, week: 8.458740552943416 }, false, { answer: 'notReally', often: 'week', days: 361 }, 57],
      ['tether', { year: -0.0320160080040118, month: -0.013008976193581021, week: expect.any(Number) as number }, true, null, 57],
      // Thirteen days old: no month, no year, and too few days to compare.
      ['mango-network', { year: null, month: null, week: expect.any(Number) as number }, false, null, 57],
      ['aelf', { year: null, month: null, week: null }, false, null, undefined],
    ]);
  });

  it('takes a day only with an answer, and does without the rest of it', async () => {
    const days: [unknown, unknown][] = [
      [{ answer: 'quiet', days: 361 }, { answer: 'quiet', often: '', days: 361 }],
      [{ answer: 'yes', often: 5 }, { answer: 'yes', often: '', days: 0 }],
      [{ often: 'week', days: 361 }, null],
      [{ answer: 7 }, null],
      [['yes'], null],
      ['yes', null],
      [null, null],
    ];
    for (const [sent, read] of days) {
      changed('coins-2-card', (bitcoin) => Object.assign(bitcoin, { day: sent }));
      expect(await getCoins(ask(freshBase()), ['bitcoin']), JSON.stringify(sent)).toMatchObject({ coins: [{ day: read }] });
    }
  });

  it("gives the day's gainers, and none on a day when no coin rose, which is an answer", async () => {
    expect((await coinsFor('coins-2-gainers', [top(5, 'gainers')])).map((coin) => coin.slug)).toEqual(['venice-token', 'okb', 'just']);
    stubFetch(() => new Response(JSON.stringify({ currency: 'USD', coins: [], missing: [] })));
    expect(await getCoins(ask(freshBase()), [top(5, 'gainers')])).toEqual({ ok: true, coins: [] });
  });

  it('is a failure when every coin of a list is unreadable', async () => {
    changed('coins-2-gainers', (...coins) => {
      for (const coin of coins) delete coin.price;
    });
    expect(await getCoins(ask(freshBase()), [top(5, 'gainers')])).toMatchObject({ ok: false, code: 'bad_response' });
  });

  it('never shows prices in another currency than asked', async () => {
    expect((await coinsFor('coins-inr', ['bitcoin'], 'INR'))[0]).toMatchObject({ currency: 'INR', price: 8299733.90394892 });
    expect((await failureFor('coins-usd', ['bitcoin'], 'EUR')).code).toBe('bad_response');
    expect((await coinsFor('coins-missing-fields', ['solana'], 'EUR'))[0]).toMatchObject({ currency: 'EUR', price: 162.08 });
  });

  it('keeps the order asked and leaves missing coins out', async () => {
    expect((await coinsFor('coins-missing', ['no-such-coin', 'bitcoin'])).map((coin) => coin.slug)).toEqual(['bitcoin']);
  });

  it('is unknown_coin when none of the coins asked for came back', async () => {
    expect(await failureFor('coins-missing', ['no-such-coin'])).toEqual({
      ok: false,
      code: 'unknown_coin',
      message: null,
      retryAfter: null,
    });
  });

  it('gives a coin asked for by its old name under that name', async () => {
    const mock = stubFetch(() => respond('coins-alias'));
    const base = freshBase();
    const [old, current, gone] = await Promise.all([
      getCoins(ask(base), ['binance-coin']),
      getCoins(ask(base), ['bnb']),
      getCoins(ask(base), ['old-deadcoin']),
    ]);
    expect(queries(mock)).toEqual(['ids=binance-coin,bnb,old-deadcoin&currency=USD']);
    expect([old, current].map((answer) => answer.ok && answer.coins.map(({ slug, name }) => [slug, name]))).toEqual([[['binance-coin', 'BNB']], [['bnb', 'BNB']]]);
    // An old name whose coin is gone comes back missing.
    expect(!gone.ok && gone.code).toBe('unknown_coin');
  });

  it('reads the 7-day line, in any currency as sent', async () => {
    expect((await firstCoin('coins-spark', ['bitcoin'], { week: true })).week).toEqual(coinOf('coins-spark', 'bitcoin').sparkline7d);
    const [ethereum] = await coinsFor('coins-spark-inr', ['ethereum'], 'INR', { week: true });
    expect(ethereum?.week).toEqual(coinOf('coins-spark-inr', 'ethereum').sparkline7d);
  });

  it('keeps only numbers from the line, at most 200 of them, and drops a line of one point', async () => {
    stubFetch(() => {
      const body = fixture('coins-spark') as { coins: { slug: string; sparkline7d: unknown[] }[] };
      const [bitcoin] = body.coins;
      if (!bitcoin) throw new Error('no bitcoin');
      body.coins.push({ ...bitcoin, slug: 'ethereum', sparkline7d: [1, 'x', null] });
      bitcoin.sparkline7d = Array.from({ length: 500 }, (_, i) => (i % 2 ? i : String(i)));
      return new Response(JSON.stringify(body));
    });
    const answer = await getCoins(ask(freshBase(), 'USD', { week: true }), ['bitcoin', 'ethereum']);
    if (!answer.ok) throw new Error('expected coins');
    expect(answer.coins[0]?.week).toHaveLength(200);
    expect(answer.coins[0]?.week?.every((n) => typeof n === 'number')).toBe(true);
    expect(answer.coins[1]?.week).toBeNull();
  });

  it('reads how a coin trades, and has no change for one that stopped, whatever the server sends', async () => {
    changed('coins-usd', (...coins) => {
      for (const coin of coins) if (coin.slug === 'haltcoin') coin.change24h = 1;
    });
    const answer = await getCoins(ask(freshBase()), ['tether', 'quietcoin', 'haltcoin']);
    expect(answer.ok && answer.coins.map(({ slug, trading, stopped, change }) => [slug, trading, stopped, change])).toEqual([
      ['tether', 'listed', null, 0.009999999999998899],
      ['quietcoin', 'low', null, -0.06772445820433864],
      ['haltcoin', 'stopped', '1 Oct 2026', null],
    ]);
  });

  it('has no day for a coin that stopped when the server names none', async () => {
    changed('coins-usd', (...coins) => {
      for (const coin of coins) coin.stoppedAt = 'yesterday';
    });
    expect(await getCoins(ask(freshBase()), ['haltcoin'])).toMatchObject({ coins: [{ trading: 'stopped', stopped: null }] });
  });

  it('falls back safely on unknown values and ignores unknown fields', async () => {
    const coin = await firstCoin('coins-unknown-values');
    expect(coin).toMatchObject({ price: 86091.97, trading: 'listed', logo: null, updatedAt: null });
    expect(Object.keys(coin).sort()).toEqual(
      ['change', 'currency', 'day', 'dollar', 'logo', 'longer', 'name', 'price', 'slug', 'stopped', 'symbol', 'trading', 'updatedAt', 'week'].sort(),
    );
  });

  it('needs only the slug, the name and the price', async () => {
    expect(await firstCoin('coins-missing-fields', ['solana'])).toEqual({
      slug: 'solana',
      name: 'Solana',
      symbol: '',
      logo: null,
      price: 162.08,
      currency: 'USD',
      change: null,
      trading: 'listed',
      stopped: null,
      updatedAt: null,
      week: null,
      longer: { year: null, month: null, week: null },
      dollar: false,
      day: null,
    });
  });

  it('is a failure for a coin without a price above 0, or a body without coins', async () => {
    expect((await failureFor('bad-no-price')).code).toBe('bad_response');
    for (const price of [0, -1, '86091.97', null]) {
      stubFetch(() => new Response(JSON.stringify({ coins: [{ slug: 'bitcoin', name: 'Bitcoin', price }] })));
      const odd = await getCoins(ask(freshBase()), ['bitcoin']);
      expect(!odd.ok && odd.code, String(price)).toBe('bad_response');
    }
    stubFetch(() => new Response(JSON.stringify({ coin: { name: 'Bitcoin' } })));
    const answer = await getCoins(ask(freshBase()), ['bitcoin']);
    expect(!answer.ok && answer.code).toBe('bad_response');
    stubFetch(() => new Response(JSON.stringify({ coins: [] })));
    const ranked = await getCoins(ask(freshBase()), [top(5)]);
    expect(!ranked.ok && ranked.code).toBe('bad_response');
  });

  it('never trusts what it is given', async () => {
    const coin = await firstCoin('coins-hostile', ['hostile'], { week: true });
    expect(coin).toMatchObject({ logo: null, week: [1, 2], trading: 'listed' });
  });

  it('cuts absurdly long text', async () => {
    stubFetch(() => new Response(JSON.stringify({ coins: [{ slug: 'long', name: 'x'.repeat(5000), price: 1 }] })));
    const answer = await getCoins(ask(freshBase()), ['long']);
    expect(answer.ok && answer.coins[0]?.name.length).toBe(1000);
  });
});

describe("the server's clock", () => {
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  /** When coins-usd's bitcoin was read (its updatedAt). */
  const READ = Date.parse('2026-10-06T10:55:01Z');

  /** coins-usd's bitcoin, on a browser clock at `clock`, from an answer whose now is `now` (left out if undefined). */
  async function bitcoinAt(clock: number, now: unknown): Promise<Coin> {
    vi.setSystemTime(clock);
    stubFetch(() => {
      const body = fixture('coins-usd');
      if (now === undefined) delete body.now;
      else body.now = now;
      return new Response(JSON.stringify(body));
    });
    const answer = await getCoins(ask(freshBase()), ['bitcoin']);
    const coin = answer.ok ? answer.coins[0] : undefined;
    if (!coin) throw new Error('expected bitcoin');
    return coin;
  }

  it.each([
    ['right', 0],
    ['2 hours slow', -2 * HOUR],
    ['2 hours fast', 2 * HOUR],
    ['3 days slow', -72 * HOUR],
  ])("puts updatedAt on the browser's clock when it is %s, so the age is the server's", async (_, skew) => {
    // The server answers 4 minutes after the price was read, both to the second; the browser's clock is 352 ms
    // into its second, so the offset carries milliseconds.
    const coin = await bitcoinAt(READ + 4 * MINUTE + skew + 352, '2026-10-06T10:59:01Z');
    expect(coin.updatedAt).toBe(READ + skew + 352);
    expect(Date.now() - (coin.updatedAt ?? 0)).toBe(4 * MINUTE);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
    ['not a time', 'soon'],
    ['a number', READ + 4 * MINUTE],
  ])("goes by the browser's clock when now is %s, and keeps the answer", async (_, now) => {
    const coin = await bitcoinAt(READ + 2 * HOUR, now);
    expect(coin.updatedAt).toBe(READ);
    expect(coin.price).toBe(86091.97);
  });
});

describe('an error answer', () => {
  it.each([
    ['error-invalid-coin', 'invalid_coin', null],
    ['error-invalid-currency', 'invalid_currency', null],
    ['error-invalid-query', 'invalid_query', null],
    ['error-unknown-coin', 'unknown_coin', null],
    ['error-rate-limited', 'rate_limited', 60],
    ['error-prices-unavailable', 'prices_unavailable', 60],
    ['error-rate-unavailable', 'rate_unavailable', 600],
    ['error-widget-off', 'widget_off', 300],
    ['error-site-blocked', 'site_blocked', null],
    ['error-unknown-code', 'maintenance_window', null],
  ])('%s gives its code, message and retryAfter', async (name, code, retryAfter) => {
    const failure = await failureFor(name);
    expect(failure.code).toBe(code);
    expect(failure.retryAfter).toBe(retryAfter);
    expect(failure.message).toBe(messageOf(name));
  });

  it.each([
    [0, null],
    [-5, null],
    ['60', null],
    [3, 10],
    [30.2, 31],
    [1e9, 86_400],
  ])('reads retryAfter %s as %s', async (value, expected) => {
    stubFetch(() => new Response(JSON.stringify({ error: { code: 'rate_limited', retryAfter: value } }), { status: 429 }));
    const answer = await getCoins(ask(freshBase()), ['bitcoin']);
    expect(!answer.ok && answer.retryAfter).toBe(expected);
  });

  it('is "unavailable" for an HTML error page', async () => {
    stubFetch(() => new Response('<html>Bad gateway</html>', { status: 502 }));
    expect(await getCoins(ask(freshBase()), ['bitcoin'])).toEqual({
      ok: false,
      code: 'unavailable',
      message: null,
      retryAfter: null,
    });
  });

  it('is "network" when there is no answer at all', async () => {
    offline();
    expect(await getCoins(ask(freshBase()), ['bitcoin'])).toEqual({
      ok: false,
      code: 'network',
      message: null,
      retryAfter: null,
    });
  });
});

describe('the floor', () => {
  it('asks for each coin at most once a minute', async () => {
    const mock = stubFetch((url) => only(['coins-top'], url));
    const base = freshBase();
    await getCoins(ask(base), ['bitcoin']);
    await vi.advanceTimersByTimeAsync(30_000);
    // Bitcoin is still held: only ethereum is asked for.
    await getCoins(ask(base), ['bitcoin', 'ethereum']);
    await vi.advanceTimersByTimeAsync(29_999);
    await getCoins(ask(base), ['bitcoin']);
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD', 'ids=ethereum&currency=USD']);
    await vi.advanceTimersByTimeAsync(1);
    await getCoins(ask(base), ['bitcoin', 'ethereum']);
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD', 'ids=ethereum&currency=USD', 'ids=bitcoin&currency=USD']);
  });

  it('holds a list for a minute too', async () => {
    const mock = stubFetch(() => respond('coins-top'));
    const base = freshBase();
    await getCoins(ask(base), [top(5)]);
    await vi.advanceTimersByTimeAsync(59_999);
    await getCoins(ask(base), [top(5)]);
    expect(mock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await getCoins(ask(base), [top(5)]);
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('holds an answer as long as its retryAfter says', async () => {
    const mock = stubFetch(() => respond('error-widget-off'));
    const base = freshBase();
    await getCoins(ask(base), ['bitcoin']);
    await vi.advanceTimersByTimeAsync(299_000);
    await getCoins(ask(base), ['bitcoin']);
    expect(mock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    await getCoins(ask(base), ['bitcoin']);
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('holds no failure without a retryAfter, so the next try reaches the server', async () => {
    const mock = offline();
    const base = freshBase();
    await getCoins(ask(base), ['bitcoin']);
    await getCoins(ask(base), ['bitcoin']);
    expect(mock).toHaveBeenCalledTimes(2);
    const coded = stubFetch(() => respond('error-unknown-code'));
    await getCoins(ask(base), ['bitcoin']);
    await getCoins(ask(base), ['bitcoin']);
    expect(coded).toHaveBeenCalledTimes(2);
  });

  it('shares a failure while it is in flight', async () => {
    const mock = offline();
    const base = freshBase();
    await Promise.all([getCoins(ask(base), ['bitcoin']), getCoins(ask(base), ['bitcoin'])]);
    expect(mock).toHaveBeenCalledTimes(1);
  });
});

describe('the logo guard', () => {
  // Logos on any host of the site, each loaded as the same path and query from the widgets' own host.
  it.each([
    ['https://cdn.coinfenla.com/coin-logos/small/bitcoin.png?v=1', '/coin-logos/small/bitcoin.png?v=1'],
    ['https://www.coinfenla.com/coin-logos/small/bitcoin.png?v=1', '/coin-logos/small/bitcoin.png?v=1'],
    ['https://coinfenla.com/coin-logos/bitcoin.svg', '/coin-logos/bitcoin.svg'],
    ['https://edge.cdn.coinfenla.com/coin-logos/large/bitcoin.webp', '/coin-logos/large/bitcoin.webp'],
    ['https://CDN.CoinFenla.com:443/coin-logos/a.png', '/coin-logos/a.png'],
    // Two slashes stay a path on the widgets' host.
    ['https://cdn.coinfenla.com/coin-logos//evil.example/x.png', '/coin-logos//evil.example/x.png'],
  ])("takes %s from the widgets' own host", (url, path) => {
    expect(logoUrl(url)).toBe(HOST + path);
    expect(new URL(HOST + path).host).toBe('widgets.coinfenla.com');
  });

  it.each([
    'https://coinfenla.com.evil.com/coin-logos/bitcoin.png',
    'https://cdn.coinfenla.com.example/coin-logos/bitcoin.png',
    'https://coinfenla.com.example/coin-logos/bitcoin.png',
    'https://evilcoinfenla.com/coin-logos/bitcoin.png',
    'https://coinfenlax.com/coin-logos/bitcoin.png',
    'https://cdn.coinfenla.com./coin-logos/bitcoin.png',
    'https://cdn.example.com/coin-logos/small/bitcoin.png',
    'http://cdn.coinfenla.com/coin-logos/bitcoin.png',
    'https://cdn.coinfenla.com:8443/coin-logos/bitcoin.png',
    'https://user@cdn.coinfenla.com/coin-logos/bitcoin.png',
    'https://cdn.coinfenla.com/coin-logos/../admin.png',
    'https://cdn.coinfinhub.com/coin-logos/a.png',
    'https://www.coinfenla.com/uploads/x.png',
    'https://www.coinfenla.com/coin-logos',
    'https://cdn.coinfenla.com/coin-logos/a.png#x',
    'data:image/svg+xml,<svg onload=alert(1)>',
    'javascript:alert(1)',
    '/coin-logos/bitcoin.png',
    '',
    42,
    null,
  ])('refuses the logo %s', (url) => {
    expect(logoUrl(url)).toBeNull();
  });
});
