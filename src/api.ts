/**
 * Talks to the widgets' endpoint, GET https://widgets.coinfenla.com/v1/coins. Every widget on the page goes
 * through here: coins asked for in the same tick with the same currency and details are merged into one call (at
 * most 20 per call), each coin is asked for at most once a minute, and answers are checked field by field so a
 * bad or newer response can never break the page it sits on. The endpoint sends numbers and codes only; the
 * text each coin shows is written by the widgets (src/format.ts, src/words.ts).
 */
import { formatAmount, formatDay } from './format';

/** CoinFenla's site, where the one link goes. */
export const SITE = 'https://www.coinfenla.com';
/** The widgets' own host: prices, logos and the script itself, so a visitor's browser opens one connection. */
export const HOST = 'https://widgets.coinfenla.com';

type Trading = 'listed' | 'low' | 'stopped';

/** One coin as a widget shows it, from the answer's fields; what isn't known is null. */
export interface Coin {
  slug: string;
  name: string;
  symbol: string;
  /** A logo under /coin-logos/ on the widgets' host, or null for the lettered circle. */
  logo: string | null;
  price: number;
  /** The currency the price is in. */
  currency: string;
  /** In percent; none for a coin that stopped trading. */
  change: number | null;
  trading: Trading;
  /** When it stopped, "1 Oct 2026". */
  stopped: string | null;
  /**
   * When CoinFenla read the price, on the browser's clock: the answer's updatedAt moved by how far the server's
   * clock (the answer's `now`) is from the browser's, so its age, Date.now() − updatedAt, is right on a visitor's
   * wrong clock, also between refreshes; null without one.
   */
  updatedAt: number | null;
  /** The 7-day line, oldest first, when asked for and sent. */
  week: number[] | null;
  /** The changes over a year, 30 days and 7 days, in percent, when asked for and known. */
  longer: { year: number | null; month: number | null; week: number | null };
  /** A dollar stablecoin. */
  dollar: boolean;
  /**
   * Whether its move over 24 hours is a lot for it, from its own last year, as codes: the answer, how often it moves this far
   * the same way ('' for a day that is hardly a move), and how many days that rests on (src/words.ts).
   */
  day: { answer: string; often: string; days: number } | null;
}

export interface Failure {
  ok: false;
  code: string;
  message: string | null;
  retryAfter: number | null;
}

export type Answer = { ok: true; coins: Coin[] } | Failure;

/** A list by rank: the top N, or the N that rose or fell the most today. */
export interface Rank {
  show: 'top' | 'gainers' | 'losers';
  count: number;
}

/** What a widget asks for: a coin by its slug, or a list by rank. */
export type Want = string | Rank;

/** How a widget asks: where, in which currency, and what it shows of each coin. */
export interface Ask {
  base: string;
  currency: string;
  /** The 7-day line. */
  week: boolean;
  /** The longer changes and whether the day is a lot. */
  detail: boolean;
}

/** What one coin, or one list, came back as. */
type Unit = { ok: true; coins: Coin[] } | Failure;

/** The site's slug pattern. Widgets check it before asking, so one bad slug can't fail other widgets' calls. */
export const SLUG = /^(?=.{1,100}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Codes about one coin rather than the call: a list leaves that coin out. */
const ONE_COIN = new Set(['invalid_coin', 'unknown_coin', 'bad_response']);

const MINUTE = 60_000;
const TIMEOUT = 15_000;
const LONGEST = 1_000;
/** The most coins in one call. */
export const MOST = 20;
const POINTS = 200;

/** In-flight and recent answers by "base query-suffix kind unit": the once-a-minute floor. */
const cache = new Map<string, { until: number; unit: Promise<Unit> }>();
/** One widget's coin or list on its way, and where its answer goes. */
type Asked = [want: Want, settle: (unit: Unit) => void];
/** What waits for this tick's calls, by "base query-suffix kind": the kind of list, or none for coins by their slugs. */
const queue = new Map<string, Asked[]>();

/**
 * Coins for one widget, whose slugs are well-formed (SLUG). Each of them, and each list, comes from the cache while it is
 * held, otherwise from a call made at the end of this tick (a microtask) together with every other widget's.
 */
export function getCoins({ base, currency, week, detail }: Ask, wants: Want[]): Promise<Answer> {
  const now = performance.now();
  for (const [key, entry] of cache) if (now >= entry.until) cache.delete(key);
  const suffix = `&${new URLSearchParams({ currency }).toString()}${week ? '&spark=7d' : ''}${detail ? '&detail=1' : ''}`;
  return Promise.all(
    wants.map((want) => {
      const [kind, unit] = typeof want === 'string' ? ['', want] : [want.show, want.count];
      const line = `${base} ${suffix} ${kind}`;
      const key = `${line} ${unit}`;
      let entry = cache.get(key);
      if (!entry) {
        let settle: (unit: Unit) => void = () => undefined;
        const held = { until: Infinity, unit: new Promise<Unit>((resolve) => (settle = resolve)) };
        void held.unit.then((answer) => {
          held.until = now + hold(answer);
        });
        cache.set(key, (entry = held));
        if (!queue.size) queueMicrotask(flush);
        const waiting = queue.get(line) ?? [];
        queue.set(line, waiting);
        waiting.push([want, settle]);
      }
      return entry.unit;
    }),
  ).then((results) => compose(results, typeof wants[0] !== 'string'));
}

/** Makes this tick's calls: coins 20 at a time, and each kind of list once. */
function flush(): void {
  for (const [line, waiting] of queue) for (let at = 0; at < waiting.length; at += MOST) void call(line, waiting.slice(at, at + MOST));
  queue.clear();
}

/** One call for these coins, or for the list these widgets want, as long as the longest of them. */
async function call(line: string, asked: Asked[]): Promise<void> {
  const [base = '', suffix = '', kind = ''] = line.split(' ');
  const units = asked.map(([want]) => (typeof want === 'string' ? want : want.count));
  const what = kind ? `top=${Math.max(...(units as number[]))}${kind === 'top' ? '' : `&show=${kind}`}` : `ids=${units.join(',')}`;
  const answer = await request(base, what + suffix);
  // Unreadable coins are left out of a list; asked for by its slug, the coin's own widget says so.
  const list = answer.ok ? [...answer.coins.values()].filter((coin) => coin !== null) : [];
  for (const [want, settle] of asked) {
    if (!answer.ok) {
      settle(answer);
      continue;
    }
    const coin = typeof want === 'string' ? answer.coins.get(want) : undefined;
    // No coin at all is an answer on a day when none rose, or none fell; for the ranking it is trouble.
    const wrong = coin === null || (kind && !list.length && (kind === 'top' || answer.coins.size));
    settle(wrong ? fail('bad_response') : { ok: true, coins: typeof want === 'string' ? (coin ? [coin] : []) : list.slice(0, want.count) });
  }
}

/** One widget's answer: a failure of a whole call wins; coins missing or unreadable are left out. */
function compose(results: Unit[], list: boolean): Answer {
  const coins: Coin[] = [];
  let wrong: Failure | null = null;
  for (const result of results) {
    if (result.ok) {
      coins.push(...result.coins);
    } else if (ONE_COIN.has(result.code)) {
      wrong ??= result;
    } else {
      return result;
    }
  }
  return coins.length || (list && !wrong) ? { ok: true, coins } : (wrong ?? fail('unknown_coin'));
}

/** How long an answer is reused: a minute for coins; a failure only as long as its retryAfter, if it has one. */
const hold = (unit: Unit): number => (unit.ok ? MINUTE : (unit.retryAfter ?? 0) * 1000);

type Body = { ok: true; coins: Map<string, Coin | null> } | Failure;

/** The answer to one call: its coins by slug, null for one that can't be read. */
async function request(base: string, query: string): Promise<Body> {
  const currency = new URLSearchParams(query).get('currency') ?? '';
  let response: Response;
  try {
    // A simple GET with no custom headers, so the browser never sends a CORS preflight.
    response = await fetch(`${base}/v1/coins?${query}`, { credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT) });
  } catch {
    return fail('network');
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // An HTML error page or a cut-off body: handled as a failure below.
  }
  const b = record(body);
  if (response.ok) {
    if (!Array.isArray(b?.coins)) return fail('bad_response');
    // Prices in another currency than the one asked for would get the wrong sign: never shown.
    if (typeof b.currency === 'string' && b.currency.toUpperCase() !== currency) return fail('bad_response');
    const offset = clockOffset(b.now);
    const coins = new Map<string, Coin | null>();
    for (const item of b.coins as unknown[]) {
      const slug = text(record(item)?.slug);
      if (slug && !coins.has(slug)) coins.set(slug, readCoin(item, slug, currency, offset));
    }
    return { ok: true, coins };
  }
  const error = record(b?.error);
  const retryAfter = number(error?.retryAfter);
  return {
    ok: false,
    code: text(error?.code) ?? 'unavailable',
    message: text(error?.message),
    retryAfter: retryAfter !== null && retryAfter > 0 ? Math.min(86_400, Math.max(10, Math.ceil(retryAfter))) : null,
  };
}

export const fail = (code: string, message: string | null = null): Failure => ({ ok: false, code, message, retryAfter: null });

/**
 * How far the server's clock is ahead of the browser's, from the answer's `now` (the server's time when it made
 * the answer) as the answer arrives; 0, the browser's own clock, when `now` is missing or not a time.
 */
function clockOffset(now: unknown): number {
  const at = typeof now === 'string' ? Date.parse(now) : NaN;
  return Number.isNaN(at) ? 0 : at - Date.now();
}

/**
 * Reads one coin. The name and a price above 0 in a currency that can be written are required; anything else may be
 * missing, and a value the widget doesn't know (a later trading state) is left out.
 */
function readCoin(item: unknown, slug: string, currency: string, offset: number): Coin | null {
  const c = record(item) ?? {};
  const name = text(c.name);
  const price = number(c.price) ?? 0;
  if (!name || price <= 0) return null;
  try {
    formatAmount(price, currency, 'price');
  } catch {
    return null; // A currency code Intl can't write.
  }
  const updatedAt = typeof c.updatedAt === 'string' ? Date.parse(c.updatedAt) : NaN;
  const week = Array.isArray(c.sparkline7d) ? (c.sparkline7d as unknown[]).filter((point) => number(point) !== null).slice(-POINTS) : [];
  const trading = c.trading === 'low' || c.trading === 'stopped' ? c.trading : 'listed';
  const day = record(c.day);
  const answer = text(day?.answer);
  return {
    slug,
    name,
    symbol: text(c.symbol) ?? '',
    logo: logoUrl(c.logo),
    price,
    currency,
    // A stopped coin has no 24h change, whatever the body says.
    change: trading === 'stopped' ? null : number(c.change24h),
    trading,
    stopped: formatDay(c.stoppedAt),
    updatedAt: Number.isNaN(updatedAt) ? null : updatedAt - offset,
    week: week.length > 1 ? (week as number[]) : null,
    longer: { year: number(c.change1y), month: number(c.change30d), week: number(c.change7d) },
    dollar: c.stablecoin === true,
    day: answer ? { answer, often: text(day?.often) ?? '', days: number(day?.days) ?? 0 } : null,
  };
}

/**
 * A logo under /coin-logos/ on any coinfenla.com host over https, its version query allowed ("?v=1"): loaded as the same
 * path and query from the widgets' own host. Anything else is null.
 */
export function logoUrl(value: unknown): string | null {
  let url: URL;
  try {
    url = new URL(typeof value === 'string' ? value : '');
  } catch {
    return null; // Not a URL at all.
  }
  const ours = url.protocol === 'https:' && /(^|\.)coinfenla\.com$/.test(url.host) && !url.username && !url.password && !url.hash;
  return ours && url.pathname.startsWith('/coin-logos/') ? HOST + url.pathname + url.search : null;
}

/** A number that is one, else null. */
const number = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** A non-empty string, cut to a length no layout has to survive; anything else is null. */
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.slice(0, LONGEST) : null;
}
