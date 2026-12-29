/**
 * The chart's own file: one coin's price as a line (Simple) or as candles with an average, a price scale and dates (Advanced), over the
 * last day, week, month, year or all of its days. The day a visitor points at is said in words above it. The candles are those of the
 * coin's page on CoinFenla (GET /v1/chart), grouped so that a chart is a few kilobytes; the live price ends the last one.
 */
import type { Coin } from './api';
import { averages, dates, decimals, grouped, isCandle, lasting, LONG, moment, PERIODS, steps, type Candle, type Period } from './chart-scale';
import { chartCss } from './chart-styles';
import type { Carrier, Draw, Drawing, Host } from './late';

const MODES = { simple: 'Simple', advanced: 'Advanced' } as const;
type Mode = keyof typeof MODES;
/** How each period is said: "Up 6.4% in 7 days." */
const SPAN: Record<Period, string> = { '24h': '24 hours', '7d': '7 days', '1m': '30 days', '1y': 'a year', all: '' };
/** What stands beside the change, as everywhere in the widgets. */
const SHORT: Record<Period, string> = { '24h': '24h', '7d': '7d', '1m': '30d', '1y': '1y', all: 'all' };

const MINUTE = 60_000;
/** Room over the plot for the words at its high, and under it for those at its low and the dates. */
const [TOP, FOOT, LOW] = [20, 20, 20];
/** From which price labels have no cents. */
const WHOLE = 1_000;
/** Candles of the average line. */
const MEAN = 10;

interface Kept {
  at: number;
  candles: Candle[];
}
/** What was read, by coin, period and currency: a page with two charts of one coin asks once. */
const kept = new Map<string, Promise<Kept | null>>();

async function read(base: string, coin: string, period: Period, currency: string): Promise<Kept | null> {
  try {
    const response = await fetch(`${base}/v1/chart?${new URLSearchParams({ coin, period, currency }).toString()}`, {
      credentials: 'omit',
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json()) as { currency?: unknown; candles?: unknown } | null;
    if (!response.ok || body?.currency !== currency || !Array.isArray(body.candles)) return null;
    return { at: performance.now(), candles: body.candles.filter(isCandle) };
  } catch {
    return null;
  }
}

class Chart implements Drawing {
  readonly #host: Host;
  readonly #name: { logo: InstanceType<Host['kit']['Logo']>; title: HTMLElement; symbol: HTMLElement };
  readonly #price: InstanceType<Host['kit']['Price']>;
  readonly #moved: InstanceType<Host['kit']['Moved']>;
  readonly #buttons = new Map<string, HTMLButtonElement>();
  readonly #say: InstanceType<Host['kit']['Say']>;
  readonly #plot: HTMLDivElement;
  readonly #picture: SVGSVGElement;
  /** What the visitor chose; until then the attributes say. */
  #mode: Mode | '' = '';
  #period: Period | '' = '';
  #coin: Coin | null = null;
  /** The candles that are drawn, of which coin, period and currency, and whether better ones are on their way. */
  #shown: { key: string; period: Period; candles: Candle[] } | null = null;
  #asked = '';
  #failed = false;
  /** As drawn: the candles, grouped to the width, and where each one stands. */
  #drawn: { candles: Candle[]; x: (i: number) => number; bottom: number } | null = null;
  #cross: SVGLineElement | null = null;
  #at = -1;
  /** The change over the period, in percent, and since when, where the coin's own days don't reach back that far. */
  #percent: number | null = null;
  #since = '';
  /** What the last drawing was made of. */
  #made = '';

  constructor(host: Host) {
    this.#host = host;
    const { add, svg, Logo, Price, Moved, Say } = host.kit;
    const top = add(host.main, 'div', 'cfh-top');
    const head = add(top, 'div', 'cfh-head');
    const name = add(head, 'div', 'cfh-name');
    this.#name = { logo: new Logo(name), title: add(name, 'b', 'cfh-title'), symbol: add(name, 'span', 'cfh-sym') };
    const figures = add(head, 'div', 'cfh-now');
    this.#price = new Price(figures, 'cfh-fig', { split: true, lengths: [11, 15] });
    this.#moved = new Moved(figures, '24h');
    const sets = add(top, 'div', 'cfh-sets');
    this.#set(sets, 'Chart', MODES, (mode) => {
      this.#mode = mode;
    });
    this.#set(sets, 'Period', PERIODS, (period) => {
      this.#period = period;
    });
    this.#say = new Say(host.main);
    this.#plot = add(host.main, 'div', 'cfh-plot');
    this.#plot.tabIndex = 0;
    this.#plot.setAttribute('role', 'slider');
    this.#picture = svg(this.#plot, 'svg', { 'aria-hidden': 'true' });
    this.#plot.addEventListener('pointermove', (event) => {
      this.#point(event.clientX - this.#picture.getBoundingClientRect().left);
    });
    this.#plot.addEventListener('pointerleave', () => {
      this.#tell(-1);
    });
    this.#plot.addEventListener('blur', () => {
      this.#tell(-1);
    });
    this.#plot.addEventListener('keydown', (event) => {
      const last = (this.#drawn?.candles.length ?? 0) - 1;
      const from = this.#at < 0 ? last + 1 : this.#at;
      const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key];
      if (to === undefined || last < 0) return;
      event.preventDefault();
      this.#tell(Math.max(0, Math.min(last, to)));
    });
  }

  /** A row of buttons, of which one is pressed. */
  #set<K extends string>(parent: Node, label: string, choices: Record<K, string>, chosen: (choice: K) => void): void {
    const { add } = this.#host.kit;
    const group = add(parent, 'div', 'cfh-seg');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    for (const [choice, text] of Object.entries(choices) as [K, string][]) {
      const button = add(group, 'button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', () => {
        chosen(choice);
        this.#look();
      });
      this.#buttons.set(choice, button);
    }
  }

  get #settings(): { mode: Mode; period: Period } {
    return {
      mode: this.#mode || this.#host.choice('mode', Object.keys(MODES) as Mode[]) || 'simple',
      period: this.#period || this.#host.choice('period', Object.keys(PERIODS) as Period[]) || '24h',
    };
  }

  paint(coins: Coin[] | null, again: boolean): void {
    const coin = coins?.[0] ?? null;
    if (coin?.slug !== this.#coin?.slug) this.#shown = null;
    this.#coin = coin;
    if (!coin) return;
    const host = this.#host;
    const { write } = host.kit;
    host.card.setAttribute('aria-label', `${coin.name} price chart`);
    this.#name.logo.root.hidden = host.hides('logo');
    this.#name.symbol.hidden = host.hides('symbol');
    this.#name.logo.set(coin);
    write(this.#name.title, coin.name);
    this.#name.title.title = coin.name;
    write(this.#name.symbol, coin.symbol);
    this.#price.set(coin, host.whole(), again);
    this.#look();
  }

  fit(afresh: boolean): void {
    if (afresh) this.#made = '';
    this.#draw();
    this.#say.fit(afresh);
  }

  /** After a choice, a new price or new settings: the buttons, the candles that are due, and the drawing. */
  #look(): void {
    const coin = this.#coin;
    if (!coin) return;
    const { mode, period } = this.#settings;
    for (const [choice, button] of this.#buttons) button.setAttribute('aria-pressed', String(choice === mode || choice === period));
    const base = this.#host.base();
    const key = [base, coin.slug, period, coin.currency].join(' ');
    if (this.#asked !== key) this.#failed = false;
    this.#asked = key;
    void this.#ask(key, () => read(base, coin.slug, period, coin.currency), period);
    this.#draw();
  }

  async #ask(key: string, fetching: () => Promise<Kept | null>, period: Period): Promise<void> {
    let answer = kept.get(key);
    const before = await answer;
    if (!before || performance.now() - before.at > (period === '24h' ? 5 : 30) * MINUTE) {
      if (kept.get(key) === answer) kept.set(key, (answer = fetching()));
      else answer = kept.get(key);
    }
    const fresh = await answer;
    if (!fresh) kept.delete(key);
    if (this.#asked !== key) return;
    // A failed read keeps what is drawn, when it is of the same coin and period
    if (fresh) this.#shown = { key, period, candles: fresh.candles };
    this.#failed = !fresh && this.#shown?.key !== key;
    if (this.#failed) this.#shown = null;
    this.#draw();
  }

  /** The candles with the price of the moment as the last one's close; a price from before that candle opened isn't put into it. */
  #candles(coin: Coin): Candle[] {
    const candles = (this.#shown?.candles ?? []).map((candle) => [...candle] as Candle);
    const last = candles.at(-1);
    if (last && (coin.updatedAt ?? Infinity) >= last[0] * 1000) {
      last[4] = coin.price;
      last[2] = Math.max(last[2], coin.price);
      last[3] = Math.min(last[3], coin.price);
    }
    return candles;
  }

  #draw(): void {
    const coin = this.#coin;
    const { mode, period } = this.#settings;
    if (!coin) return;
    const ready = this.#shown?.key === this.#asked;
    this.#plot.setAttribute('aria-busy', String(!ready && !this.#failed));
    // While other candles are on their way the drawn ones stay, so nothing blinks
    if (!ready && !this.#failed && this.#drawn) return;
    const all = ready ? this.#candles(coin) : [];
    // First what stands over the plot: it may take a line more
    this.#change(coin, period, all);
    const [wide, high] = [this.#plot.clientWidth, this.#plot.clientHeight];
    if (!wide || !high) return;
    const made = JSON.stringify([this.#asked, ready, mode, wide, high, coin.price, all.length, all[0]?.[0], this.#failed]);
    if (made === this.#made) return;
    this.#made = made;
    // A refresh keeps the candle that is pointed at
    const [count, at] = [this.#drawn?.candles.length, this.#at];
    this.#picture.replaceChildren();
    this.#cross = null;
    this.#drawn = null;
    if (all.length > 1) this.#picturing(all, mode, period, coin, wide, high);
    this.#tell(count === (this.#drawn as { candles: Candle[] } | null)?.candles.length ? at : -1);
  }

  /** The change over the period: the coin's own where we have it, so that the chart and its page say the same; else since its first candle. */
  #change(coin: Coin, period: Period, all: Candle[]): void {
    const first = all[0];
    const own = { '24h': coin.change, '7d': coin.longer.week, '1m': coin.longer.month, '1y': coin.longer.year, all: null }[period];
    this.#percent = own ?? (first && period !== '24h' ? (coin.price / first[1] - 1) * 100 : null);
    // A young coin: its chart isn't as long as the period
    this.#since = own === null && first && LONG[period] < Infinity && Date.now() / 1000 - first[0] < 0.9 * LONG[period] ? `since ${moment(first[0], '1m')}` : '';
    this.#moved.set(this.#host.kit.changeOf(this.#percent));
    const about = this.#moved.root.querySelector('.cfh-per');
    if (about) about.textContent = ` ${this.#since || SHORT[period]}`;
  }

  #picturing(all: Candle[], mode: Mode, period: Period, coin: Coin, wide: number, high: number): void {
    const { svg } = this.#host.kit;
    const picture = this.#picture;
    for (const [name, value] of Object.entries({ viewBox: `0 0 ${wide} ${high}`, width: wide, height: high })) picture.setAttribute(name, String(value));
    const candled = mode === 'advanced';
    // As many candles as have five pixels each
    const each = candled ? Math.max(1, Math.ceil((5 * all.length) / (wide - 70))) : 1;
    const candles = each > 1 ? grouped(all, each) : all;
    const [lows, highs] = [candles.map((c) => (candled ? c[3] : c[4])), candles.map((c) => (candled ? c[2] : c[4]))];
    const [low, top] = [Math.min(...lows), Math.max(...highs)];
    // All of a coin's days may span a thousandfold: a scale by times shows each doubling as high as the next
    const times = period === 'all' && top / low > 4;
    const f = times ? Math.log : (value: number) => value;
    const span = f(top) - f(low);
    // A price that never moves stands in the middle
    const y = (value: number): number => TOP + (span ? (f(top) - f(value)) / span : 0.5) * (high - FOOT - TOP - LOW);
    const money = (value: number): string => this.#money(value, coin.currency);
    const ruler = svg(picture, 'text', { visibility: 'hidden' });
    /** A label's true width, in the page's own letters. */
    const broad = (text: string, kind: string): number => {
      ruler.setAttribute('class', kind);
      ruler.textContent = text;
      return ruler.getComputedTextLength();
    };
    const marks = candled ? steps(low, top, times, (value) => Math.abs(y(value) - y(coin.price)) > 18) : [];
    const label = (value: number): string => this.#step(value, times ? [value] : marks, coin.currency);
    const now = money(coin.price);
    const margin = candled ? Math.ceil(Math.max(broad(now, 'cfh-tag') + 14, ...marks.map((value) => broad(label(value), 'cfh-axis') + 12))) : 0;
    const room = wide - margin;
    const step = room / candles.length;
    const x = (i: number): number => (candled ? (i + 0.5) * step : (i * room) / (candles.length - 1));
    const way = this.#host.kit.changeOf(this.#percent)?.way ?? 'flat';
    const text = (words: string, kind: string, at: number, line: number, anchor: string): void => {
      svg(picture, 'text', { class: kind, x: at.toFixed(1), y: line.toFixed(1), 'text-anchor': anchor }).textContent = words;
    };
    if (candled) {
      for (const value of marks) {
        svg(picture, 'line', { class: 'cfh-grid', x1: '0', x2: String(room), y1: y(value).toFixed(1), y2: y(value).toFixed(1) });
        text(label(value), 'cfh-axis', wide - 3, y(value) + 4, 'end');
      }
      const body = Math.max(1.5, step * 0.62);
      const both = { up: '', down: '' };
      const bodies = { up: '', down: '' };
      candles.forEach(([, open, up, down, close], i) => {
        const side = close >= open ? 'up' : 'down';
        const middle = x(i);
        both[side] += `M${middle.toFixed(1)} ${y(up).toFixed(1)}V${y(down).toFixed(1)}`;
        const [from, tall] = [Math.min(y(open), y(close)), Math.max(1.4, Math.abs(y(open) - y(close)))];
        bodies[side] += `M${(middle - body / 2).toFixed(1)} ${from.toFixed(1)}h${body.toFixed(1)}v${tall.toFixed(1)}h${(-body).toFixed(1)}z`;
      });
      for (const side of ['up', 'down'] as const) {
        svg(picture, 'path', { class: `cfh-wick cfh-${side}`, d: both[side] });
        svg(picture, 'path', { class: `cfh-body cfh-${side}`, d: bodies[side] });
      }
      svg(picture, 'path', { class: 'cfh-mean', d: line(averages(candles, MEAN), x, y) });
      svg(picture, 'line', { class: `cfh-level cfh-${way}`, x1: '0', x2: String(room), y1: y(coin.price).toFixed(1), y2: y(coin.price).toFixed(1) });
      svg(picture, 'rect', { class: `cfh-tagged cfh-${way}`, x: String(room + 2.5), y: (y(coin.price) - 11).toFixed(1), width: String(margin - 3), height: '22', rx: '4' });
      text(now, `cfh-tag cfh-${way}`, wide - margin / 2 + 1, y(coin.price) + 4, 'middle');
    } else {
      const drawn = line(candles.map((candle) => candle[4]), x, y);
      svg(picture, 'path', { class: `cfh-area cfh-${way}`, d: `${drawn}L${wide} ${high - FOOT}L0 ${high - FOOT}Z` });
      svg(picture, 'path', { class: `cfh-line cfh-${way}`, d: drawn });
    }
    const [atTop, atLow] = [highs.indexOf(top), lows.indexOf(low)];
    /** Over or under its candle, moved in where an edge is near; in a narrow place a long price stands alone, or the word does. */
    const mark = (name: string, price: string, i: number, at: number): void => {
      const words = [`${name} ${price}`, price].find((each) => broad(each, 'cfh-peak') + 4 <= room) ?? name;
      const half = broad(words, 'cfh-peak') / 2 + 2;
      text(words, 'cfh-peak', Math.max(half, Math.min(room - half, x(i))), at, 'middle');
    };
    mark('High', money(top), atTop, y(top) - 6);
    mark('Low', money(low), atLow, y(low) + 15);
    let edge = -Infinity;
    for (const [i, words] of dates(candles, period, Math.max(2, Math.floor(room / 76)))) {
      const half = broad(words, 'cfh-axis') / 2 + 2;
      const at = Math.max(half, Math.min(room - half, x(i)));
      if (at - half < edge + 8) continue;
      edge = at + half;
      text(words, 'cfh-axis', at, high - 4, 'middle');
    }
    ruler.remove();
    this.#cross = svg(picture, 'line', { class: 'cfh-cross', y1: '0', y2: String(high - FOOT), visibility: 'hidden' });
    this.#drawn = { candles, x, bottom: high - FOOT };
  }

  #money(value: number, currency: string): string {
    return this.#host.kit.formatAmount(value, currency, 'price', WHOLE);
  }

  /** A step of the scale, with as many decimals as the others; a very small one as a price is written. */
  #step(value: number, all: number[], currency: string): string {
    const digits = decimals(all);
    if (digits === null) return this.#money(value, currency);
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  }

  /** The candle nearest to where the pointer is. */
  #point(at: number): void {
    if (!this.#drawn) return;
    const { candles, x } = this.#drawn;
    let near = 0;
    for (let i = 1; i < candles.length; i++) if (Math.abs(x(i) - at) < Math.abs(x(near) - at)) near = i;
    this.#tell(near);
  }

  /** What stands above the chart, in the longest of its forms that has room: the candle pointed at, or the period in one sentence. */
  #tell(i: number): void {
    const coin = this.#coin;
    if (!coin) return;
    this.#at = i;
    const { mode, period } = this.#settings;
    const drawn = this.#drawn;
    const candle = drawn?.candles[i];
    let forms = this.#sentences(coin, period);
    if (drawn && candle) {
      const [open, high, low, close] = candle.slice(1).map((value) => this.#money(value, coin.currency));
      const when = moment(candle[0], period);
      forms = [`${when}: ${close}`];
      if (mode === 'advanced') {
        forms = [
          `${when}: open ${open}, high ${high}, low ${low}, close ${close}`,
          `${when}: from ${open} to ${close}`,
          ...forms,
        ];
      }
      for (const end of ['x1', 'x2']) this.#cross?.setAttribute(end, drawn.x(i).toFixed(1));
    }
    this.#cross?.setAttribute('visibility', candle ? 'visible' : 'hidden');
    this.#say.set(forms);
    this.#say.fit();
    const last = (drawn?.candles.length ?? 1) - 1;
    this.#plot.setAttribute('aria-label', `${coin.name}'s price, ${PERIODS[period] === 'ALL' ? 'all of its days' : `the last ${SPAN[period].replace('a ', '')}`}`);
    this.#plot.setAttribute('aria-valuemin', '0');
    this.#plot.setAttribute('aria-valuemax', String(last));
    this.#plot.setAttribute('aria-valuenow', String(candle ? i : last));
    this.#plot.setAttribute('aria-valuetext', forms[0] ?? '');
  }

  /** The period in one sentence, in forms from the longest: a scale of candles says what a candle and the line are, where that has room. */
  #sentences(coin: Coin, period: Period): readonly string[] {
    if (this.#failed) return ["The chart isn't available right now."];
    const [first, second] = this.#drawn?.candles ?? [];
    if (!first || !second) return [this.#shown?.key === this.#asked ? 'No chart of this coin yet.' : ''];
    const ways = this.#said(coin, period, first);
    if (this.#settings.mode === 'simple') return ways;
    const candle = `Each candle covers ${lasting(second[0] - first[0])}`;
    return [`${ways[0] ?? ''} ${candle}; the line is the average of the last ten.`, ...ways.slice(0, 2).map((way) => `${way} ${candle}.`), ...ways];
  }

  #said(coin: Coin, period: Period, first: Candle): readonly string[] {
    // What the day means for this coin; until that is known, what it did
    const day = period === '24h' && this.#host.kit.dayLine(coin);
    if (day) return day;
    if (period === 'all') {
      const [then, when] = [this.#money(first[1], coin.currency), moment(first[0], period)];
      return [`From ${then} in ${when} to ${this.#money(coin.price, coin.currency)} now.`, `In ${when}: ${then}.`, `Since ${when}.`];
    }
    const percent = this.#percent ?? 0;
    const over = this.#since || `in ${SPAN[period]}`;
    if (Math.abs(percent) < 0.5) return [this.#since ? `Hardly moved ${over}.` : `Back where it was ${SPAN[period]} ago.`, 'Hardly moved.'];
    const said = `${percent > 0 ? 'Up' : 'Down'} ${Math.abs(percent).toFixed(1)}% ${over}`;
    // What the figure beside the price doesn't say: where it stands now between the period's lowest and highest
    const candles = this.#drawn?.candles ?? [];
    const [low, high] = [Math.min(...candles.map((candle) => candle[3])), Math.max(...candles.map((candle) => candle[2]))];
    const where = (coin.price - low) / (high - low);
    const near = where > 0.92 ? 'highest' : where < 0.08 ? 'lowest' : '';
    return near ? [`${said}, now close to its ${near}.`, `${said}.`] : [`${said}.`];
  }
}

const line = (values: number[], x: (i: number) => number, y: (value: number) => number): string =>
  values.map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join('');

const draw: Draw = (host) => {
  host.style(chartCss());
  return new Chart(host);
};
(document.currentScript as Carrier).draw = draw;
