/**
 * What a widget says in words: one line about the coin's day, and what a visitor or the site's author reads when there
 * are no prices. Only what the prices show, never why, and nothing about what comes next.
 */
import type { Coin, Failure } from './api';

/** One thing to say, in its forms from the longest to the shortest: a place takes the first that has room there. */
export type Line = readonly string[];

/**
 * "Is that a lot?", the question and the answer of the coin's own page on CoinFenla, by its rule and in its words: the codes come
 * with the prices, worked out from the coin's own last year. A code the widget doesn't know (a later one) says nothing.
 */
const ANSWERS = new Map([
  ['no', 'No'],
  ['notReally', 'Not really'],
  ['aLittle', 'A little'],
  ['yes', 'Yes'],
  ['very', 'Yes, very'],
]);
const OFTEN = new Map([
  ['otherDay', 'every other day'],
  ['threeDays', 'every three days or so'],
  ['fiveDays', 'every five days or so'],
  ['week', 'about once a week'],
  ['threeAMonth', 'about three times a month'],
  ['twiceAMonth', 'about twice a month'],
  ['month', 'about once a month'],
  ['twoMonths', 'every couple of months'],
]);
/** From this many days a coin's biggest move is said to be a year's. */
const ABOUT_A_YEAR = 330;

function lot({ change, day }: Coin): Line | null {
  if (!day || change === null) return null;
  if (day.answer === 'quiet') return ['Hardly a move. 9 days in 10 are busier.', 'Hardly a move.'];
  const answer = ANSWERS.get(day.answer);
  if (!answer) return null;
  const long = `Is that a lot? ${answer}. It`;
  const short = `A lot? ${answer}.`;
  const way = change < 0 ? 'falls' : 'rises';
  if (day.often === 'biggest') {
    const biggest = `ne of its biggest ${way} in ${day.days < ABOUT_A_YEAR ? `${day.days} days` : 'a year'}.`;
    return [`${long}'s o${biggest}`, `O${biggest}`, short];
  }
  const often = OFTEN.get(day.often);
  return often ? [`${long} ${way} this much ${often}.`, `${short} ${often.charAt(0).toUpperCase()}${often.slice(1)}.`, short] : [short];
}

/**
 * What stands under a coin's price: that it hardly trades or no longer does, what a dollar coin is there for, else whether its
 * move is a lot for it. Null when nothing is known.
 */
export function dayLine(coin: Coin): Line | null {
  if (coin.trading === 'low') return ['Little trading: the price may be off.', 'Little trading.'];
  if (coin.trading === 'stopped') return coin.stopped ? [`No trades since ${coin.stopped}.`, 'No trades.'] : ['No trades.'];
  if (coin.dollar) return ['Close to a dollar all week.', 'Close to a dollar.'];
  return lot(coin);
}

/** What stands in the change's place, where a row has no line of its own, for a coin whose change says nothing. */
export const rowNote = (coin: Coin): string =>
  coin.trading === 'low' ? 'Little trading' : coin.trading === 'stopped' ? 'No trades' : '';

/** On a day when none of the largest coins moved that way: true, and worth saying. */
export const emptyWords = (show: 'gainers' | 'losers'): string => `None of the largest coins is ${show === 'gainers' ? 'up' : 'down'} today.`;

/** Passing trouble on the way or on CoinFenla's side: nothing a visitor or the site's author could do. */
const PASSING = /^(network|bad_response|widget_off|rate_limited|.*unavailable)$/;

/**
 * What stands in place of the prices; `one`: a widget of a single coin. The widget's own words for a coin nobody knows, a
 * blocked site and passing trouble; anything else, a later code too, shows the server's message, which helps the author.
 */
export function failureWords({ code, message }: Failure, one: boolean): string {
  if (code === 'unknown_coin') return `There's no page for ${one ? 'this coin' : 'these coins'}.`;
  if (code === 'site_blocked') return "This site can't show these widgets.";
  return (PASSING.test(code) ? null : message) ?? `Price${one ? '' : 's'} unavailable right now.`;
}
