/**
 * <coinfenla-list coins="bitcoin,ethereum">, top="5" or show="gainers": rows of coins. A tap opens the coin here, on the page
 * the widget stands on: its day in a sentence and the line with stops. link="…/{coin}" sends it to the site's own page
 * instead, tap="none" makes the rows plain. A coin CoinFenla doesn't know is left out.
 */
import type { Ask, Coin, Want } from './api';
import { add, changeOf, Logo, Moved, Price, Say, Stops, Week, write } from './parts';
import { SMALL } from './price';
import { Widget } from './widget';
import { dayLine, rowNote } from './words';

/** What a tap on a row does. */
type Tap = 'open' | 'link' | 'none';

/** What the widget's attributes make of a row. */
interface Shape {
  tap: Tap;
  link: string;
  whole: number;
  hides: (part: string) => boolean;
}

/** Numbers the opened parts of every list on the page, so each button names its own. */
let opened = 0;

class Row {
  readonly root = document.createElement('li');
  readonly #item: HTMLElement;
  readonly #logo: Logo;
  readonly #title: HTMLElement;
  readonly #symbol: HTMLElement;
  readonly #week: Week;
  readonly #price: Price;
  readonly #moved: Moved;
  /** What opens under the row, made on the first tap. */
  #more: { root: HTMLDivElement; say: Say; stops: Stops } | null = null;
  #coin: Coin | null = null;
  #shape: Shape | null = null;

  constructor(tap: Tap) {
    this.#item = add(this.root, tap === 'open' ? 'button' : tap === 'link' ? 'a' : 'div', 'cfh-item');
    this.#logo = new Logo(this.#item);
    const who = add(this.#item, 'span', 'cfh-who');
    this.#title = add(who, 'b', 'cfh-title');
    this.#symbol = add(who, 'span', 'cfh-sym');
    this.#week = new Week(this.#item);
    const figures = add(this.#item, 'span', 'cfh-num');
    this.#price = new Price(figures, 'cfh-p', { lengths: SMALL });
    this.#moved = new Moved(figures, '24h');
    if (tap !== 'none') add(this.#item, 'span', 'cfh-more-mark').setAttribute('aria-hidden', 'true');
    if (this.#item instanceof HTMLButtonElement) {
      this.#item.type = 'button';
      this.#item.setAttribute('aria-expanded', 'false');
      this.#item.addEventListener('click', () => {
        this.#toggle();
      });
    }
  }

  set(coin: Coin, shape: Shape, again: boolean): void {
    this.#coin = coin;
    this.#shape = shape;
    this.#logo.root.hidden = shape.hides('logo');
    this.#symbol.hidden = shape.hides('symbol');
    this.#moved.root.hidden = shape.hides('change');
    this.#week.root.toggleAttribute('hidden', shape.hides('week'));
    this.#logo.set(coin);
    write(this.#title, coin.name);
    this.#title.title = coin.name;
    write(this.#symbol, coin.symbol);
    this.#week.set(coin.week);
    this.#price.set(coin, shape.whole, again);
    this.#moved.set(changeOf(coin.change), rowNote(coin));
    if (this.#item instanceof HTMLAnchorElement) this.#item.href = shape.link.replaceAll('{coin}', encodeURIComponent(coin.slug));
    this.#tell();
  }

  fit(afresh = false): void {
    this.#more?.say.fit(afresh);
    this.#more?.stops.draw(afresh);
  }

  #toggle(): void {
    if (!this.#more) {
      const root = document.createElement('div');
      root.className = 'cfh-more';
      root.id = `opened-${++opened}`;
      root.hidden = true;
      this.#more = { root, say: new Say(root), stops: new Stops(root) };
      this.#item.setAttribute('aria-controls', root.id);
      this.root.append(root);
    }
    const open = this.#more.root.hidden;
    this.#more.root.hidden = !open;
    this.#item.setAttribute('aria-expanded', String(open));
    this.#tell();
  }

  /** What the opened part says, while it is open. */
  #tell(): void {
    if (!this.#more || this.#more.root.hidden || !this.#coin || !this.#shape) return;
    const { say, stops } = this.#more;
    stops.root.hidden = this.#shape.hides('line');
    const past = stops.set(this.#coin);
    // A coin so new that nothing is known of it but its price still answers a tap.
    const line = dayLine(this.#coin) ?? (past ? null : ['Nothing to compare with yet.']);
    say.root.hidden = this.#shape.hides('sentence') || !line;
    say.set(line);
    // At once: a tap shows it now, and there is one coin to measure.
    this.fit();
  }
}

/** The site's own page for a coin: a web address, or a path on the site, with {coin} in it for the coin's name. */
function ownPage(link: string): string {
  try {
    return /^https?:$/.test(new URL(link, document.baseURI).protocol) ? link : '';
  } catch {
    return '';
  }
}

export class CoinfenlaList extends Widget {
  static override observedAttributes = [...Widget.observedAttributes, 'coins', 'top', 'show', 'tap', 'link'];

  readonly #list: HTMLUListElement;
  #rows = new Map<string, Row>();
  #tap: Tap = 'open';

  constructor() {
    super('cfh-list', false, 240);
    this.card.setAttribute('aria-label', 'Coin prices');
    this.#list = add(this.main, 'ul', 'cfh-items');
    // A list without markers is no list to some screen readers unless it says so.
    this.#list.setAttribute('role', 'list');
  }

  protected override wants(): Want[] {
    return this.list(5);
  }

  protected override asks(): Pick<Ask, 'week' | 'detail'> {
    return { week: !this.hides('week'), detail: this.#does() === 'open' };
  }

  /** What a tap does: link="…" wins over tap="none", an address that isn't one opens the coin, and with nothing to open it does nothing. */
  #does(): Tap {
    if (ownPage(this.getAttribute('link') ?? '')) return 'link';
    return this.hides('sentence') && this.hides('line') ? 'none' : this.choice('tap', ['none']) || 'open';
  }

  protected override paint(coins: Coin[] | null, again: boolean): void {
    const tap = this.#does();
    if (tap !== this.#tap) this.#rows.clear();
    this.#tap = tap;
    this.card.classList.toggle('cfh-bare', this.hides('logo'));
    if (!coins?.length) {
      // The rows to come, so the list has its height from the first moment, and keeps it when there are no prices.
      this.#rows.clear();
      const [first, ...others] = this.wants();
      const count = typeof first === 'object' ? first.count : 1 + others.length;
      this.#list.replaceChildren(...Array.from({ length: count }, () => new Row('none').root));
      return;
    }
    const shape: Shape = { tap, link: this.getAttribute('link') ?? '', whole: this.whole(), hides: (part) => this.hides(part) };
    const rows = new Map<string, Row>();
    for (const coin of coins) {
      const row = this.#rows.get(coin.slug) ?? new Row(tap);
      rows.set(coin.slug, row);
      row.set(coin, shape, again);
    }
    this.#rows = rows;
    this.#place([...rows.values()].map((row) => row.root));
  }

  /** Puts the rows in their order; a row that holds the focus stays where it is and the others move round it. */
  #place(rows: HTMLLIElement[]): void {
    const list = this.#list;
    if (rows.length === list.children.length && rows.every((row, i) => list.children[i] === row)) return;
    const focused = this.shadowRoot?.activeElement ?? null;
    const kept = rows.find((row) => row.contains(focused));
    if (!kept) {
      list.replaceChildren(...rows);
      return;
    }
    const shown = new Set<Element>(rows);
    for (const child of [...list.children]) if (!shown.has(child)) child.remove();
    const at = rows.indexOf(kept);
    kept.before(...rows.slice(0, at));
    kept.after(...rows.slice(at + 1));
  }

  protected override fit(afresh = false): void {
    for (const row of this.#rows.values()) row.fit(afresh);
  }
}
