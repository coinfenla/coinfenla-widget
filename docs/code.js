// The code a site pastes for what was chosen in the builder: only what differs from the defaults, the place the widget will
// take kept free from the first moment, and the one link, which is the site's own to see and to edit.

/**
 * @typedef {object} Choice
 * @property {'price' | 'chart' | 'ticker' | 'list' | 'movers' | 'converter'} widget
 * @property {'row' | 'coin' | ''} [size] of a price: in one line, or beside the coin in 3D
 * @property {'simple' | 'advanced' | ''} [mode] how a chart opens
 * @property {'24h' | '7d' | '1m' | '1y' | 'all' | ''} [period] and with what
 * @property {string} [coin] of a price, a chart or a converter
 * @property {string[]} [coins] of a ticker or a list; without any, `show` and `count` say which
 * @property {'gainers' | 'losers' | ''} [show]
 * @property {number} [count]
 * @property {string} [currency]
 * @property {string[]} [hide]
 * @property {'none' | ''} [tap]
 * @property {string} [link]
 * @property {'scroll' | 'still' | ''} [move]
 * @property {'blocks' | ''} [look]
 * @property {'outline' | 'filled' | ''} [box]
 * @property {number} [width]
 * @property {Record<string, string>} [own] the site's own colours, corners and font, by their names after --coinfenla-
 */

/** The script, once a page, however many widgets it has. */
export const SCRIPT = '<script async src="https://widgets.coinfenla.com/2.js"></script>';

/** How many coins a ticker and a list have when nothing says so. */
export const COUNTS = { ticker: 10, list: 5 };
/** What the parts of a price card take of its height, each with the gap before it. */
const PARTS = { change: 26, sentence: 28, line: 100 };

const isMany = (/** @type {Choice} */ { widget }) => widget === 'ticker' || widget === 'list';
const isOne = (/** @type {Choice} */ { widget }) => ['price', 'chart', 'converter'].includes(widget);
const escape = (/** @type {string} */ text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

/**
 * The height the widget will have, credit included, as a CSS length. Where the place is narrow, a row and a ticker have their
 * credit on a line of its own; a page can only tell that by its screen, so 16 px of margin on either side are counted, the
 * usual phone page.
 * @param {Choice} choice
 */
export function heightOf({ widget, size, coins = [], count, hide = [], box = '', width = 0 }) {
  const frame = { outline: 28, filled: 26, '': 0 }[box];
  const fixed = { chart: 430, movers: 300, converter: 104 }[/** @type {string} */ (widget)] ?? (size === 'coin' ? 200 : 0);
  if (fixed) return `${fixed + frame}px`;
  if (widget === 'list') return `${(coins.length || count || COUNTS.list) * 54 + 30 + frame}px`;
  if (widget === 'price' && size !== 'row') {
    return `${Object.entries(PARTS).reduce((height, [part, takes]) => (hide.includes(part) ? height - takes : height), 256 + frame)}px`;
  }
  const [one, two, narrow] = widget === 'ticker' ? [54, 80, 330] : box ? [48, 76, 440] : [46, 72, 440];
  if (width) return `${width > narrow ? one : two}px`;
  return `clamp(${one}px,(${narrow + 33}px - 100vw)*99,${two}px)`;
}

/**
 * The widget's attributes in the order the README lists them, without those that say what it does anyway.
 * @param {Choice} choice
 * @returns {[name: string, value: string][]}
 */
export function attributesOf(choice) {
  const { widget, size, mode, period, coin, coins = [], show, count, currency, hide = [], tap, link, move, look, box, width } = choice;
  const list = widget === 'list';
  const ticker = widget === 'ticker';
  // The ups and downs show no price, and have nothing to leave out
  const priced = widget !== 'movers';
  /** @type {[string, string | number | false | undefined][]} */
  const all = [
    ['coin', isOne(choice) && (coin || 'bitcoin')],
    ['coins', isMany(choice) && coins.join(',')],
    ['show', isMany(choice) && !coins.length && show],
    ['top', isMany(choice) && !coins.length && count !== COUNTS[/** @type {'list'} */ (widget)] && count],
    ['size', widget === 'price' && size],
    ['mode', widget === 'chart' && mode !== 'simple' && mode],
    ['period', widget === 'chart' && period !== '24h' && period],
    ['currency', priced && currency !== 'USD' && currency],
    ['hide', priced && hide.join(',')],
    ['link', list && link],
    ['tap', list && !link && tap],
    ['move', ticker && move],
    ['look', ticker && move !== 'scroll' && look],
    ['box', box],
    ['width', width],
  ];
  return all.filter(([, value]) => value).map(([name, value]) => [name, String(value)]);
}

/** Where the credit leads: the coin's own page for one coin, else CoinFenla's front page. */
const pageOf = (/** @type {Choice} */ choice) => `https://www.coinfenla.com/${isOne(choice) ? `price/${choice.coin || 'bitcoin'}` : ''}`;

/**
 * The widget's own styles: its kept place, and the site's own colours if it chose any.
 * @param {Choice} choice
 */
const styleOf = (choice) =>
  [`display:block;min-height:${heightOf(choice)}`, ...Object.entries(choice.own ?? {}).map(([name, value]) => `--coinfenla-${name}:${value}`)].join(';');

/**
 * The whole code: the script and the widget.
 * @param {Choice} choice
 */
export function codeOf(choice) {
  const tag = `coinfenla-${choice.widget}`;
  const written = [...attributesOf(choice), ['style', styleOf(choice)]].map(([name, value = '']) => ` ${name}="${escape(value)}"`).join('');
  return `${SCRIPT}\n<${tag}${written}>Data by <a href="${pageOf(choice)}" target="_blank">CoinFenla</a></${tag}>`;
}
