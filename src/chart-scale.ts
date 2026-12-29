/** What the chart works out before it draws: candles, steps of a scale, dates, and how they are written. */

/** When it opens, in seconds, and its prices: open, high, low, close. */
export type Candle = [at: number, open: number, high: number, low: number, close: number];

export const PERIODS = { '24h': '24H', '7d': '7D', '1m': '1M', '1y': '1Y', all: 'ALL' } as const;
export type Period = keyof typeof PERIODS;

const HOUR = 3_600;
const DAY = 24 * HOUR;
/** How long each period is, in seconds; all of a coin's days have no length of their own. */
export const LONG: Record<Period, number> = { '24h': DAY, '7d': 7 * DAY, '1m': 30 * DAY, '1y': 365 * DAY, all: Infinity };

/** A row as the server sends one: a time and four prices above 0. */
export const isCandle = (row: unknown): row is Candle => Array.isArray(row) && row.length === 5 && row.every((value) => Number.isFinite(value) && value > 0);

/** So many candles in a row as one, counted from the newest. */
export function grouped(candles: Candle[], each: number): Candle[] {
  const groups: Candle[] = [];
  for (let end = candles.length; end > 0; end -= each) {
    const some = candles.slice(Math.max(0, end - each), end);
    const [first, last] = [some[0], some.at(-1)];
    if (first && last) groups.push([first[0], first[1], Math.max(...some.map((c) => c[2])), Math.min(...some.map((c) => c[3])), last[4]]);
  }
  return groups.reverse();
}

/** The average of a candle's close and the closes before it, `count` together at most. */
export const averages = (candles: Candle[], count: number): number[] =>
  candles.map((_, i) => {
    const near = candles.slice(Math.max(0, i - count + 1), i + 1);
    return near.reduce((sum, candle) => sum + candle[4], 0) / near.length;
  });

/**
 * The coarsest round steps between two prices of which three stay `free`: 5, 2.5, 2 or 1 of a size; on a scale by times, where each
 * doubling is as high as the next, tens, then 1 and 3, then 1, 2 and 5.
 */
export function steps(low: number, top: number, times: boolean, free: (value: number) => boolean = () => true): number[] {
  const size = 10 ** Math.ceil(Math.log10(top - low || top));
  const tens = Array.from({ length: 34 }, (_, i) => 10 ** (i - 18));
  const tries = times
    ? [[1], [1, 3], [1, 2, 5]].map((parts) => tens.flatMap((ten) => parts.map((part) => part * ten)))
    : [1, 0.5, 0.25, 0.2, 0.1, 0.05, 0.025, 0.02].map((part) => Array.from({ length: 60 }, (_, i) => (Math.ceil(low / (part * size)) + i) * part * size));
  let best: number[] = [];
  for (const all of tries) {
    const now = all.filter((value) => value >= low && value <= top && free(value));
    if (now.length > best.length) best = now;
    if (best.length > 2) break;
  }
  return best;
}

/** How many decimals the steps need, all the same; null for a very small price, where they would be mostly zeros. */
export function decimals(all: number[]): number | null {
  let digits = 0;
  const whole = (value: number): boolean => Math.round(value) > 0 && Math.abs(value - Math.round(value)) < 1e-6 * value;
  while (digits < 7 && !all.every((each) => whole(each * 10 ** digits))) digits++;
  return digits === 7 ? null : digits === 1 ? 2 : digits;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (value: number): string => String(value).padStart(2, '0');

/**
 * A moment, moved so that its UTC parts are the ones to show: hours of the visitor's own clock for a day and a week; for longer, days
 * as they are counted everywhere, in UTC.
 */
const shifted = (at: number, period: Period): Date => new Date((at - (period === '24h' || period === '7d' ? new Date(at * 1000).getTimezoneOffset() * 60 : 0)) * 1000);

const monthOf = (date: Date): string => MONTHS[date.getUTCMonth()] ?? '';

/** When a candle opened, as precise as its period. */
export function moment(at: number, period: Period): string {
  const date = shifted(at, period);
  const time = `${two(date.getUTCHours())}:${two(date.getUTCMinutes())}`;
  const day = `${date.getUTCDate()} ${monthOf(date)}`;
  if (period === '24h') return time;
  if (period === '7d') return `${day}, ${time}`;
  return `${period === 'all' ? monthOf(date) : day} ${date.getUTCFullYear()}`;
}

/** How long a candle lasts, in words: "15 minutes", "2 hours", "a month". */
export function lasting(seconds: number): string {
  const [size, name, one] = seconds < HOUR ? [60, 'minutes', 'a minute'] : seconds < DAY ? [HOUR, 'hours', 'an hour'] : seconds < 27 * DAY ? [DAY, 'days', 'a day'] : [30.4 * DAY, 'months', 'a month'];
  const count = Math.round(seconds / size);
  return count === 1 ? one : `${count} ${name}`;
}

/** Whole hours, days, months or years along the foot, at most so many. */
export function dates(candles: Candle[], period: Period, most: number): [i: number, words: string][] {
  const days = ((candles.at(-1)?.[0] ?? 0) - (candles[0]?.[0] ?? 0)) / DAY;
  const unit = days < 2 ? 'hour' : days < 75 ? 'day' : days < 900 ? 'month' : 'year';
  const count = (at: number): number => {
    const date = shifted(at, period);
    return {
      hour: Math.floor(+date / 36e5),
      day: Math.floor(+date / 864e5),
      month: date.getUTCFullYear() * 12 + date.getUTCMonth(),
      year: date.getUTCFullYear(),
    }[unit];
  };
  const turns = candles.map((candle, i) => [i, count(candle[0])] as const).filter(([i, value]) => i && value !== count(candles[i - 1]?.[0] ?? 0));
  const sizes = { hour: [1, 2, 3, 4, 6, 12], day: [1, 2, 5, 7, 14], month: [1, 2, 3, 4, 6], year: [1, 2, 3, 4, 5, 6, 8, 10] }[unit];
  const every = sizes.find((size) => turns.filter(([, value]) => value % size === 0).length <= most) ?? sizes.at(-1) ?? 1;
  return turns
    .filter(([, value]) => value % every === 0)
    .map(([i]) => {
      const date = shifted(candles[i]?.[0] ?? 0, period);
      if (unit === 'hour') return [i, `${two(date.getUTCHours())}:00`];
      if (unit === 'day') return [i, `${date.getUTCDate()} ${monthOf(date)}`];
      return [i, unit === 'year' || !date.getUTCMonth() ? String(date.getUTCFullYear()) : monthOf(date)];
    });
}
