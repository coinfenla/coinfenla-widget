// A mock of the widgets' endpoints, GET /v1/coins and GET /v1/chart (on https://widgets.coinfenla.com), for the demo page
// and the browser tests. It answers from test/fixtures/*.json, the API service's contract answers: real prices of
// 28 December 2026, read 30 seconds before each answer, so the samples look live. The charts are bitcoin's and ethereum's real
// candles up to that day; any other coin's, which only the tests ask for, are bitcoin's, scaled to its price.
//
// The first path segment, if any, picks a scenario, so a page can show every state at once (widgets with
// a different api base never share a call):
//   /hang/…     never answers (the loading state)
//   /slow/…     answers after a second
//   /down/…     503 prices_unavailable (the error state)
//   /flaky/…    answers once, then fails (a failed refresh keeps the last prices)
//   /limited/…  429 rate_limited once (retryAfter 60), then answers
//   /old/…      answers with prices read 4 minutes ago, as a busy address's cached answer (the age note)
//   /moving/…   from the second answer on, every price 1% above the answer before's (a price that changes)
//   /falling/…  no gainers: a day when none of the largest coins rose
//   /nochart/…  prices as usual, but no chart: 503 prices_unavailable
//   /young/…    a coin that is new: only the last third of its candles, and no longer changes
//   /empty/…    no candles yet
//   anything else, such as /t-1234/, answers normally: tests use it to count their own calls.
// Coins: those in the fixtures, among them quietcoin (little trading), haltcoin (no trades), flatcoin (a change that
// rounds to 0.00%), tinycoin and longcoin (hard to find room for) and hostile; any other well-formed slug is missing. Currencies: USD and INR from the fixtures, the
// others worked out with sample rates; CHF has no rate, to show rate_unavailable.

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'AUD', 'CHF'];
const RATES = { EUR: 0.8573, GBP: 0.7461, JPY: 150.31, CNY: 7.1234, AUD: 1.5172 };
const SLUG = /^(?=.{1,100}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROUTE = /^\/(?:([^/]+)\/)?v1\/(coins|chart)$/;
const PERIODS = ['24h', '7d', '1m', '1y', 'all'];
/** Real rows first: a coin that is in several files is the first one's. */
const BANK = ['coins-2-top', 'coins-2-gainers', 'coins-2-losers', 'coins-2-list', 'coins-2-hard', 'coins-usd', 'coins-change', 'coins-hostile'];
/** The logos there are, on CoinFenla's own host. */
const LOGOS = ['bitcoin', 'ethereum', 'bnb', 'xrp', 'usdc', 'tether', 'venice-token', 'okb', 'just', 'starknet', 'layerzero', 'arbitrum'];
const DETAIL = ['change7d', 'change30d', 'change1y', 'stablecoin', 'day'];

const error = (body) => ({ status: body.error.status, body });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The mock's answer to a request: { status, body }, or null for one that never answers.
 * `n` counts the calls with this path and query so far, starting at 1; `load(name)` gives a fixture's body.
 */
export async function answer(url, n, load) {
  const route = ROUTE.exec(url.pathname);
  if (!route) return { status: 404, body: { error: { status: 404, code: 'not_found', message: 'Not found.' } } };
  const scenario = (route[1] ?? '').split('-')[0];
  if (scenario === 'hang') return null;
  if (scenario === 'slow') await wait(1000);
  if (scenario === 'down' || (scenario === 'flaky' && n > 1)) return error(await load('error-prices-unavailable'));
  if (scenario === 'limited' && n === 1) return error(await load('error-rate-limited'));

  const query = url.searchParams;
  const repeated = [...new Set(query.keys())].some((key) => query.getAll(key).length > 1);
  if (route[2] === 'chart') return repeated ? error(await load('error-invalid-query')) : chart(query, scenario, load);
  const ids = query.get('ids');
  const top = query.get('top');
  const show = query.get('show');
  const spark = query.get('spark');
  const detail = query.get('detail');
  const currency = (query.get('currency') ?? 'USD').toUpperCase();
  const slugs = ids === null ? [] : [...new Set(ids.split(','))];
  const badTop = top !== null && !(/^\d+$/.test(top) && Number(top) >= 1 && Number(top) <= 20);
  const badShow = show !== null && (top === null || !['gainers', 'losers'].includes(show));
  const badExtras = (spark !== null && spark.toLowerCase() !== '7d') || (detail !== null && detail !== '1');
  if (repeated || (ids === null) === (top === null) || badExtras || slugs.length > 20 || badTop || badShow) {
    return error(await load('error-invalid-query'));
  }
  if (!slugs.every((slug) => SLUG.test(slug))) return error(await load('error-invalid-coin'));
  if (!CURRENCIES.includes(currency)) return error(await load('error-invalid-currency'));
  const inr = await load('coins-2-inr');
  const perUsd = currency === 'USD' ? 1 : currency === 'INR' ? inr.rate.perUsd : RATES[currency];
  if (!perUsd) return error(await load('error-rate-unavailable'));

  const bank = new Map();
  for (const name of BANK) for (const coin of (await load(name)).coins) if (!bank.has(coin.slug)) bank.set(coin.slug, coin);
  const ranked = [...bank.values()].filter((coin) => coin.rank).sort((a, b) => a.rank - b.rank);
  const movers = show && (show === 'losers' || scenario !== 'falling') ? (await load(`coins-2-${show}`)).coins.map((coin) => bank.get(coin.slug)) : [];
  const chosen = (show ? movers : top !== null ? ranked : slugs.map((slug) => bank.get(slug)).filter(Boolean)).slice(0, top ?? 20);
  if (!chosen.length && !show) return error(await load('error-unknown-coin'));

  // The server's time, to the second as the endpoint sends it, and when CoinFenla read the prices: 30 seconds
  // before, or 4 minutes before for a cached answer.
  const at = Math.floor(Date.now() / 1000) * 1000;
  const iso = (time) => new Date(time).toISOString().replace('.000Z', 'Z');
  const updatedAt = iso(at - (scenario === 'old' ? 240_000 : 30_000));
  const moved = scenario === 'moving' ? 1.01 ** (n - 1) : 1;
  const coins = chosen.map(({ sparkline7d, ...usd }) => {
    const coin = {
      ...usd,
      logo: LOGOS.includes(usd.slug) ? `https://widgets.coinfenla.com/coin-logos/small/${usd.slug}.png?v=1796083200` : usd.logo,
      // Unrounded, as the endpoint sends a price in another currency: the widget rounds it once, as the site does.
      price: usd.price * perUsd * moved,
      updatedAt,
    };
    if (!detail) for (const field of DETAIL) delete coin[field];
    if (scenario === 'young') for (const field of ['change7d', 'change30d', 'change1y']) delete coin[field];
    if (spark && sparkline7d) coin.sparkline7d = sparkline7d.map((value) => (typeof value === 'number' ? Number((value * perUsd).toPrecision(6)) : value));
    return coin;
  });
  const rate = currency === 'USD' ? null : { source: 'ECB', date: inr.rate.date, perUsd };
  return { status: 200, body: { currency, now: iso(at), coins, missing: slugs.filter((slug) => !bank.has(slug)), rate } };
}

/** A chart's answer: a coin, a period and at most about 170 candles [seconds, open, high, low, close] in the currency asked for. */
async function chart(query, scenario, load) {
  const [coin, period = '24h'] = [query.get('coin') ?? '', query.get('period') ?? undefined];
  const currency = (query.get('currency') ?? 'USD').toUpperCase();
  if (!PERIODS.includes(period)) return error(await load('error-invalid-query'));
  if (!SLUG.test(coin)) return error(await load('error-invalid-coin'));
  if (scenario === 'nochart') return error(await load('error-prices-unavailable'));
  const perUsd = currency === 'USD' ? 1 : currency === 'INR' ? (await load('coins-2-inr')).rate.perUsd : RATES[currency];
  if (!perUsd) return error(await load('error-rate-unavailable'));
  const { coins } = await load('chart');
  const own = coins[coin] ?? coins.bitcoin;
  let price = null;
  if (!coins[coin]) for (const name of BANK) price ??= (await load(name)).coins.find(({ slug }) => slug === coin)?.price ?? null;
  if (!coins[coin] && price === null) return error(await load('error-unknown-coin'));
  const scale = perUsd * (price === null ? 1 : price / own['24h'].at(-1)[4]);
  const all = own[period].map(([at, ...prices]) => [at, ...prices.map((value) => Number((value * scale).toPrecision(6)))]);
  const candles = scenario === 'empty' ? [] : scenario === 'young' ? all.slice(-Math.ceil(all.length / 3)) : all;
  return { status: 200, body: { coin, currency, period, candles } };
}
