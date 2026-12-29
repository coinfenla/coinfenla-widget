import { afterEach, describe, expect, it, vi } from 'vitest';
import { averages, dates, decimals, grouped, isCandle, lasting, moment, PERIODS, steps, type Candle, type Period } from '../src/chart-scale';
import { fixture } from './helpers';

const { coins } = fixture('chart') as { coins: Record<string, Record<Period, Candle[]>> };
const every = Object.entries(coins).flatMap(([coin, periods]) => Object.entries(periods).map(([period, candles]) => [coin, period as Period, candles] as const));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('candles', () => {
  it('are a time and four prices above 0; anything else is left out', () => {
    expect(every.flatMap(([, , candles]) => candles).every(isCandle)).toBe(true);
    for (const wrong of [null, {}, [], [1, 2, 3, 4], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, '5'], [1, 2, 3, null, 5], [1, 2, 3, 0, 5], [1, 2, 3, -1, 5], [1, 2, Infinity, 1, 2], [NaN, 2, 3, 1, 2]]) {
      expect(isCandle(wrong), JSON.stringify(wrong)).toBe(false);
    }
  });

  it('are put together from the newest one back, and lose no high and no low', () => {
    const candles: Candle[] = [[10, 5, 9, 4, 6], [20, 6, 7, 3, 7], [30, 7, 8, 6, 8], [40, 8, 12, 8, 9], [50, 9, 10, 7, 10]];
    expect(grouped(candles, 2)).toEqual([[10, 5, 9, 4, 6], [20, 6, 8, 3, 8], [40, 8, 12, 7, 10]]);
    for (const [coin, period, all] of every) {
      for (const each of [2, 3, 5]) {
        const some = grouped(all, each);
        expect(some, `${coin} ${period}`).toHaveLength(Math.ceil(all.length / each));
        expect(Math.max(...some.map((c) => c[2]))).toBe(Math.max(...all.map((c) => c[2])));
        expect(Math.min(...some.map((c) => c[3]))).toBe(Math.min(...all.map((c) => c[3])));
        expect([some[0]?.[1], some.at(-1)?.[4]]).toEqual([all[0]?.[1], all.at(-1)?.[4]]);
      }
    }
  });

  it('have an average of the closes up to each one', () => {
    const closes = [1, 2, 3, 4, 5].map((close, i): Candle => [i + 1, 1, 9, 1, close]);
    expect(averages(closes, 3)).toEqual([1, 1.5, 2, 3, 4]);
  });
});

describe('the scale', () => {
  it('has three round steps or more inside every real chart, all with the same decimals', () => {
    for (const [coin, period, candles] of every) {
      const [low, top] = [Math.min(...candles.map((c) => c[3])), Math.max(...candles.map((c) => c[2]))];
      const marks = steps(low, top, false);
      expect(marks.length, `${coin} ${period}: ${marks.join()}`).toBeGreaterThanOrEqual(3);
      expect(marks.length).toBeLessThanOrEqual(8);
      expect(marks.every((mark) => mark >= low && mark <= top)).toBe(true);
      expect(decimals(marks)).not.toBeNull();
    }
  });

  it('counts by times where a price went up a thousandfold', () => {
    expect(steps(51, 126_193, true)).toEqual([100, 1_000, 10_000, 100_000]);
    expect(steps(90, 1_200, true)).toEqual([100, 300, 1_000]);
    expect(steps(110, 900, true)).toEqual([200, 500]);
    expect(steps(3e-13, 4e-10, true)).toEqual([1e-12, 1e-11, 1e-10].map((ten) => expect.closeTo(ten, 20) as number));
  });

  it('leaves out the step where the price of the moment stands', () => {
    expect(steps(100, 200, false, (value) => Math.abs(value - 150) > 10)).toEqual([100, 125, 175, 200]);
  });

  it('writes no more decimals than the steps need, and none of a price that is mostly zeros', () => {
    expect(decimals([1_450, 1_475, 1_500])).toBe(0);
    expect(decimals([0.5, 1, 1.5])).toBe(2);
    expect(decimals([0.25, 0.5])).toBe(2);
    expect(decimals([0.9995, 1, 1.0005])).toBe(4);
    expect(decimals([0.0072, 0.0074])).toBe(4);
    expect(decimals([2.1e-10, 2.12e-10])).toBeNull();
  });
});

describe('dates', () => {
  // Kolkata's clock: five and a half hours ahead, where a rule for whole hours goes wrong first.
  const zone = (minutes: number): void => void vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-minutes);
  const at = Date.UTC(2026, 11, 28, 16, 45) / 1000;

  it("are written for their period: hours of the visitor's own clock, days in UTC", () => {
    zone(330);
    expect((Object.keys(PERIODS) as Period[]).map((period) => moment(at, period))).toEqual(['22:15', '28 Dec, 22:15', '28 Dec 2026', '28 Dec 2026', 'Dec 2026']);
    zone(-300);
    expect([moment(at, '24h'), moment(at, '1m')]).toEqual(['11:45', '28 Dec 2026']);
  });

  it('say how long a candle lasts', () => {
    expect([300, 900, 3_600, 7_200, 28_800, 86_400, 259_200, 31 * 86_400, 28 * 86_400, 92 * 86_400].map(lasting)).toEqual([
      '5 minutes',
      '15 minutes',
      'an hour',
      '2 hours',
      '8 hours',
      'a day',
      '3 days',
      'a month',
      'a month',
      '3 months',
    ]);
  });

  it('stand at whole hours, days, months and years, and never more than have room', () => {
    for (const minutes of [0, 330, -300]) {
      zone(minutes);
      for (const [coin, period, candles] of every) {
        for (const most of [2, 3, 5, 9, 15]) {
          const marks = dates(candles, period, most);
          const name = `${coin} ${period} ${String(minutes)} ${String(most)}: ${marks.map(([, words]) => words).join()}`;
          expect(marks.length, name).toBeLessThanOrEqual(most);
          expect(marks.length, name).toBeGreaterThan(0);
          const pattern = { '24h': /^\d\d:00$/, '7d': /^\d+ [A-Z][a-z]{2}$/, '1m': /^\d+ [A-Z][a-z]{2}$/, '1y': /^([A-Z][a-z]{2}|20\d\d)$/, all: /^20\d\d$/ }[period];
          for (const [, words] of marks) expect(words, name).toMatch(pattern);
        }
      }
    }
  });

  it("begin a year with the year's name", () => {
    zone(0);
    expect(dates(coins.bitcoin?.['1y'] ?? [], '1y', 6).map(([, words]) => words)).toEqual(['2026', 'Mar', 'May', 'Jul', 'Sep', 'Nov']);
  });
});
