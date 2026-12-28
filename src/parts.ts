/** What the widgets are drawn with. Everything is written with textContent, never as HTML. */
import type { Coin } from './api';
import { formatAmount, formatChange, type Change, type Way } from './format';
import type { Line } from './words';

/** Which way a change goes: its colour's class and its arrow. */
const WAYS: Record<Way, [className: string, arrow: string]> = {
  up: ['cfh-up', '▲'],
  down: ['cfh-down', '▼'],
  flat: ['cfh-flat', '•'],
};

/**
 * By how much an element's words reach past its box, to a fraction of a pixel: a browser puts its "…" from the first one on, where
 * scrollWidth, in whole pixels, still says that they fit.
 */
function over(node: Element): number {
  const words = new Range();
  words.selectNodeContents(node);
  return words.getBoundingClientRect().width - node.getBoundingClientRect().width;
}

export function add<K extends keyof HTMLElementTagNameMap>(parent: Node, tag: K, className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent.appendChild(node);
  return node;
}

export function svg<K extends keyof SVGElementTagNameMap>(parent: Node, tag: K, attributes: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent.appendChild(node);
  return node;
}

/** Text that only changes when it does, so a refresh touches nothing that stays the same. */
export function write(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export const isCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Logos that failed to load once: the lettered circle from then on, with no new request every minute. */
const broken = new Set<string>();

/** A coin's logo, or its first letter in a circle: about one coin in eight has no logo. */
export class Logo {
  readonly root: HTMLSpanElement;
  #src: string | null = null;

  constructor(parent: Node) {
    this.root = add(parent, 'span', 'cfh-logo');
    this.root.setAttribute('aria-hidden', 'true');
  }

  set(coin: Coin): void {
    const src = coin.logo && !broken.has(coin.logo) ? coin.logo : null;
    if (!src) {
      this.#letter(coin);
    } else if (src !== this.#src) {
      const image = document.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      image.addEventListener('error', () => {
        broken.add(src);
        // Only while this image is still the one shown: a late error must not wipe a newer logo.
        if (this.#src === src) this.#letter(coin);
      });
      this.#src = image.src = src;
      this.root.classList.remove('cfh-letter');
      this.root.replaceChildren(image);
    }
  }

  #letter({ symbol, name }: Coin): void {
    this.#src = null;
    this.root.classList.add('cfh-letter');
    write(this.root, (Array.from(symbol || name)[0] ?? '').toUpperCase());
  }
}

/** "BABYDOGE" and "$0.0000000002128" need more room than "BTC" and "$48,547.99": a longer price is written smaller. */
const sizeOf = (length: number, [small, smallest]: readonly [number, number]): string => (length > smallest ? 'xs' : length > small ? 's' : '');

/**
 * A price. When a refresh changes it, it takes the up or down colour for about a second: colour only, so nothing moves, never
 * on the first price, and never for visitors who ask for less motion.
 */
export class Price {
  readonly root: HTMLSpanElement;
  readonly #cents: HTMLElement | null;
  readonly #lengths: readonly [number, number];
  readonly #text: Text;
  #value = 0;

  /** `split`: the large price of a card, its cents small and quiet. `lengths`: from how many characters it is written smaller. */
  constructor(parent: Node, className: string, { split = false, lengths }: { split?: boolean; lengths: readonly [number, number] }) {
    this.root = add(parent, 'span', className);
    this.#lengths = lengths;
    this.#text = document.createTextNode('');
    this.root.append(this.#text);
    this.#cents = split ? add(this.root, 'small') : null;
    const calm = (): void => {
      this.root.classList.remove('cfh-rise', 'cfh-fall');
    };
    this.root.addEventListener('animationend', calm);
    this.root.addEventListener('animationcancel', calm);
  }

  /** `whole`: from which size it has no cents. `again`: a refresh of a price that was shown, in the same currency. */
  set({ price, currency }: Coin, whole: number, again: boolean): void {
    const text = formatAmount(price, currency, 'price', whole);
    const [, main = text, cents = ''] = (this.#cents && /^(.*\d)(\.\d\d)$/.exec(text)) ?? [];
    const before = this.#text.data + (this.#cents?.textContent ?? '');
    if (before !== text) {
      this.#text.data = main;
      if (this.#cents) this.#cents.textContent = cents;
      this.root.dataset.size = sizeOf(text.length, this.#lengths);
      if (again && before && !isCalm()) this.root.classList.add(price > this.#value ? 'cfh-rise' : 'cfh-fall');
    }
    this.#value = price;
  }
}

/** A change: its arrow, its figure with a sign, and what it is about ("24h"), so that colour is never the only sign. */
export class Moved {
  readonly root: HTMLSpanElement;
  readonly #arrow: HTMLSpanElement;
  readonly #figure: HTMLSpanElement;
  readonly #period: HTMLSpanElement | null;

  constructor(parent: Node, period = '') {
    this.root = add(parent, 'span', 'cfh-chg');
    this.#arrow = add(this.root, 'span', 'cfh-arrow');
    this.#arrow.setAttribute('aria-hidden', 'true');
    this.#figure = add(this.root, 'span');
    this.#period = period ? add(this.root, 'span', 'cfh-per') : null;
    if (this.#period) this.#period.textContent = ` ${period}`;
  }

  /** `note`: words in the change's place, for a coin whose change says nothing. Without either, nothing stands there. */
  set(change: Change | null, note = ''): void {
    const [className, arrow] = WAYS[(note ? null : change?.way) ?? 'flat'];
    this.root.className = `cfh-chg ${className}`;
    write(this.#arrow, note || !change ? '' : arrow);
    write(this.#figure, note || (change ? change.text : ''));
    if (this.#period) this.#period.hidden = !!note || !change;
  }
}

export const changeOf = (percent: number | null, decimals = 2): Change | null => (percent === null ? null : formatChange(percent, decimals));

/** The 7-day line of a row, as wide and high as its box whatever that is. */
export class Week {
  readonly root: SVGSVGElement;
  readonly #path: SVGPathElement;

  constructor(parent: Node) {
    this.root = svg(parent, 'svg', { class: 'cfh-week', viewBox: '0 0 72 24', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    this.#path = svg(this.root, 'path', { 'vector-effect': 'non-scaling-stroke' });
  }

  set(points: number[] | null): void {
    const line = points ?? [];
    const low = Math.min(...line);
    const span = Math.max(...line) - low;
    // A line that never moves sits in the middle.
    const y = (price: number): number => (span ? 2 + (1 - (price - low) / span) * 20 : 12);
    this.#path.setAttribute('d', line.map((price, i) => `${i ? 'L' : 'M'}${((i * 72) / (line.length - 1)).toFixed(1)} ${y(price).toFixed(1)}`).join(''));
  }
}

const PERIODS = [
  ['1 year', 'year'],
  ['30 days', 'month'],
  ['7 days', 'week'],
] as const;
/** The height of the drawing over the words; the stops stand within it. */
const HIGH = 58;
/** Stops within about 3% of each other are drawn as near as they are: a dollar coin's line is all but flat. */
const LEAST_SPAN = 0.12;

let masks = 0;

/**
 * The line with stops, CoinFenla's own drawing: a stop a year, 30 days and 7 days ago, each as high as the price was then,
 * and the lit one that is now. A stop a young coin hasn't reached is left out. Drawn at the width it really has, its stops
 * as holes in the line, so whatever the page has behind it shows through them.
 */
export class Stops {
  readonly root: HTMLDivElement;
  readonly #drawing: SVGSVGElement;
  readonly #list: HTMLOListElement;
  /** The stops before now, the oldest first. */
  readonly #items: { item: HTMLLIElement; period: HTMLSpanElement; moved: Moved }[] = [];
  readonly #mask = `stops-${++masks}`;
  #changes: number[] = [];
  /** What the drawing was made for. */
  #drawn = '';

  constructor(parent: Node) {
    this.root = add(parent, 'div', 'cfh-stops');
    this.#drawing = svg(this.root, 'svg', { 'aria-hidden': 'true' });
    this.#list = add(this.root, 'ol');
    add(add(this.#list, 'li'), 'b').textContent = 'Now';
  }

  /** Shows the coin's stops; whether it has any. */
  set(coin: Coin): boolean {
    const known = PERIODS.flatMap(([words, key]) => (coin.longer[key] === null ? [] : [[words, coin.longer[key]] as const]));
    this.root.className = `cfh-stops ${WAYS[changeOf(coin.change)?.way ?? 'flat'][0]}${known.length ? '' : ' cfh-none'}`;
    this.#changes = known.map(([, change]) => change);
    for (const { item } of this.#items.splice(known.length)) item.remove();
    known.forEach(([words, change], i) => {
      const stop = (this.#items[i] ??= this.#add());
      write(stop.period, words);
      stop.moved.set(changeOf(change, 1));
    });
    return known.length > 0;
  }

  #add(): { item: HTMLLIElement; period: HTMLSpanElement; moved: Moved } {
    const item = document.createElement('li');
    this.#list.lastElementChild?.before(item);
    return { item, period: add(item, 'span', 'cfh-per'), moved: new Moved(item) };
  }

  /** Draws the line at its present width; does nothing while it isn't on the page or nothing changed. */
  draw(afresh = false): void {
    const width = this.root.clientWidth;
    const key = `${width} ${this.#changes.join()}`;
    if (!width || (!afresh && key === this.#drawn)) return;
    this.#drawn = key;
    const heights = [...this.#changes, 0].map((change) => {
      // By ratio, so a halving falls as far as a doubling rises, and a coin that went up twenty times leaves its last week a slope.
      const ratio = -Math.log(Math.max(1 + change / 100, 1e-6));
      return Math.sign(ratio) * Math.abs(ratio) ** 0.6;
    });
    const low = Math.min(...heights);
    const high = Math.max(...heights);
    const span = Math.max(high - low, LEAST_SPAN);
    const middle = (high + low) / 2;
    const dots = heights.map((height, i) => [(width * (i + 0.5)) / heights.length, HIGH / 2 - 1 - ((height - middle) / span) * (HIGH - 22)] as const);
    let path = '';
    dots.forEach(([x, y], i) => {
      const [beforeX, beforeY] = dots[i - 1] ?? [0, y];
      const between = (beforeX + x) / 2;
      path += i ? `C${between} ${beforeY} ${between} ${y} ${x} ${y}` : `M0 ${y}H${x}`;
    });
    const [nowX, nowY] = dots.at(-1) ?? [0, 0];
    this.#drawing.replaceChildren();
    this.#drawing.setAttribute('viewBox', `0 0 ${width} ${HIGH}`);
    const size = { width: String(width), height: String(HIGH) };
    const mask = svg(this.#drawing, 'mask', { id: this.#mask, maskUnits: 'userSpaceOnUse', x: '0', y: '0', ...size });
    svg(mask, 'rect', { ...size, fill: '#fff' });
    const circle = (parent: Node, [x, y]: readonly [number, number], r: number, more: Record<string, string>): void => {
      svg(parent, 'circle', { cx: String(x), cy: String(y), r: String(r), ...more });
    };
    dots.forEach((dot, i) => {
      circle(mask, dot, i === dots.length - 1 ? 8 : 4.6, { fill: '#000' });
    });
    svg(this.#drawing, 'path', { class: 'cfh-rail', d: path, mask: `url(#${this.#mask})` });
    for (const dot of dots.slice(0, -1)) circle(this.#drawing, dot, 5.2, { class: 'cfh-stop' });
    circle(this.#drawing, [nowX, nowY], 10, { class: 'cfh-halo' });
    circle(this.#drawing, [nowX, nowY], 5.6, { class: 'cfh-here' });
    this.#near();
  }

  /** The site's font may be a wide one: where two figures would touch, first the arrows go (the signs stay), then the figures shrink. */
  #near(): void {
    const { classList } = this.root;
    classList.remove('cfh-near', 'cfh-nearer');
    for (const step of ['cfh-near', 'cfh-nearer']) {
      if (this.#items.some(({ item, moved }) => moved.root.offsetWidth > item.clientWidth - 7)) classList.add(step);
    }
  }
}

/** One line of words, in the longest of its forms that has room there in the site's own font. */
export class Say {
  readonly root: HTMLParagraphElement;
  #line: Line = [];
  /** The width it was last fitted for; none for a new line. */
  #width = 0;

  constructor(parent: Node) {
    this.root = add(parent, 'p', 'cfh-say');
  }

  set(line: Line | null): void {
    const said = line ?? [''];
    if (said.join() === this.#line.join()) return;
    this.#line = said;
    this.#width = 0;
    write(this.root, said[0] ?? '');
  }

  fit(afresh = false): void {
    const width = this.root.clientWidth;
    if (!afresh && width === this.#width) return;
    this.#width = width;
    for (const form of this.#line) {
      write(this.root, form);
      if (over(this.root) <= 0) return;
    }
  }
}
