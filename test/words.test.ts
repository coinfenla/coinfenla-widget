import { describe, expect, it } from 'vitest';
import type { Coin } from '../src/api';
import { dayLine, emptyWords, failureWords, rowNote } from '../src/words';

const coin = (more: Partial<Coin> = {}): Coin => ({
  slug: 'bitcoin',
  name: 'Bitcoin',
  symbol: 'BTC',
  logo: null,
  price: 48_547.99,
  currency: 'USD',
  change: -2.55,
  trading: 'listed',
  stopped: null,
  updatedAt: null,
  week: null,
  longer: { year: null, month: null, week: null },
  dollar: false,
  day: null,
  ...more,
});
const day = (answer: string, often = '', change = -2.55, days = 361) => dayLine(coin({ change, day: { answer, often, days } }));

// The site's words (cfh-web-app i18n/locales/lot/en.json), its rule on the server (UsualDays there).
describe('"Is that a lot?"', () => {
  it.each([
    ['no', 'otherDay', 'Is that a lot? No. It falls this much every other day.', 'A lot? No. Every other day.'],
    ['no', 'threeDays', 'Is that a lot? No. It falls this much every three days or so.', 'A lot? No. Every three days or so.'],
    ['no', 'fiveDays', 'Is that a lot? No. It falls this much every five days or so.', 'A lot? No. Every five days or so.'],
    ['notReally', 'week', 'Is that a lot? Not really. It falls this much about once a week.', 'A lot? Not really. About once a week.'],
    ['notReally', 'threeAMonth', 'Is that a lot? Not really. It falls this much about three times a month.', 'A lot? Not really. About three times a month.'],
    ['aLittle', 'twiceAMonth', 'Is that a lot? A little. It falls this much about twice a month.', 'A lot? A little. About twice a month.'],
    ['yes', 'month', 'Is that a lot? Yes. It falls this much about once a month.', 'A lot? Yes. About once a month.'],
    ['yes', 'twoMonths', 'Is that a lot? Yes. It falls this much every couple of months.', 'A lot? Yes. Every couple of months.'],
  ])('%s, %s: %s', (answer, often, long, middle) => {
    expect(day(answer, often)).toEqual([long, middle, middle.slice(0, middle.indexOf('.') + 1)]);
  });

  it('speaks of a rise for a rise', () => {
    expect(day('yes', 'month', 4.6)?.[0]).toBe('Is that a lot? Yes. It rises this much about once a month.');
    expect(day('very', 'biggest', 21)?.[0]).toBe("Is that a lot? Yes, very. It's one of its biggest rises in a year.");
  });

  it('names the year only for a coin that has about one', () => {
    expect(day('very', 'biggest')).toEqual([
      "Is that a lot? Yes, very. It's one of its biggest falls in a year.",
      'One of its biggest falls in a year.',
      'A lot? Yes, very.',
    ]);
    expect(day('very', 'biggest', -30, 90)?.[1]).toBe('One of its biggest falls in 90 days.');
  });

  it('calls a still day what it is', () => {
    expect(day('quiet')).toEqual(['Hardly a move. 9 days in 10 are busier.', 'Hardly a move.']);
  });

  it("says nothing without an answer, or with one it doesn't know, and only the answer when it doesn't know how often", () => {
    expect(dayLine(coin())).toBeNull();
    expect(day('perhaps', 'week')).toBeNull();
    expect(day('constructor')).toBeNull();
    expect(day('yes', 'everyLeapYear')).toEqual(['A lot? Yes.']);
    expect(dayLine(coin({ change: null, day: { answer: 'yes', often: 'month', days: 361 } }))).toBeNull();
  });

  it('says first that a coin hardly trades, or no longer does', () => {
    const big = { day: { answer: 'very', often: 'biggest', days: 361 } };
    expect(dayLine(coin({ trading: 'low', ...big }))).toEqual(['Little trading: the price may be off.', 'Little trading.']);
    expect(dayLine(coin({ trading: 'stopped', stopped: '1 Oct 2026', ...big }))?.[0]).toBe('No trades since 1 Oct 2026.');
    expect(dayLine(coin({ trading: 'stopped' }))?.[0]).toBe('No trades.');
  });

  it("says of a dollar coin what it is for, not whether its move is a lot", () => {
    expect(dayLine(coin({ dollar: true, day: { answer: 'very', often: 'biggest', days: 361 } }))).toEqual(['Close to a dollar all week.', 'Close to a dollar.']);
  });

  it("puts words in the change's place only where it says nothing", () => {
    expect([coin(), coin({ trading: 'low' }), coin({ trading: 'stopped' })].map(rowNote)).toEqual(['', 'Little trading', 'No trades']);
  });
});

describe('without prices', () => {
  const words = (code: string, message: string | null = null, one = true) => failureWords({ ok: false, code, message, retryAfter: null }, one);

  it.each(['network', 'bad_response', 'unavailable', 'prices_unavailable', 'rate_unavailable', 'rate_limited', 'widget_off'])(
    'says the plain thing for %s, whatever the server says',
    (code) => {
      expect(words(code, 'Too many requests.')).toBe('Price unavailable right now.');
      expect(words(code, null, false)).toBe('Prices unavailable right now.');
    },
  );

  it("has its own words for a coin nobody knows and a blocked site", () => {
    expect(words('unknown_coin', 'No such coin.')).toBe("There's no page for this coin.");
    expect(words('unknown_coin', null, false)).toBe("There's no page for these coins.");
    expect(words('site_blocked', 'Blocked.')).toBe("This site can't show these widgets.");
  });

  it("shows the server's words for what the author can mend, and for a code it doesn't know", () => {
    expect(words('invalid_currency', 'Unknown currency.')).toBe('Unknown currency.');
    expect(words('maintenance_window', 'Back at noon.')).toBe('Back at noon.');
    expect(words('maintenance_window')).toBe('Price unavailable right now.');
    expect(words('constructor')).toBe('Price unavailable right now.');
  });

  it('says it when none of the largest coins moved that way', () => {
    expect([emptyWords('gainers'), emptyWords('losers')]).toEqual(['None of the largest coins is up today.', 'None of the largest coins is down today.']);
  });
});
