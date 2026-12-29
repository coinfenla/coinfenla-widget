/**
 * <coinfenla-price coin="bitcoin">: one coin. A card with its price, its change over 24 hours, one sentence about its day and
 * the line with stops; with size="row" a single line; with size="coin" the coin itself, in 3D, with its price beside it (src/coin.ts).
 */
import type { Ask, Coin } from './api';
import { Drawn } from './late';
import { add, changeOf, Logo, Moved, Price, Say, Stops, write } from './parts';
import { Widget } from './widget';
import { dayLine, rowNote } from './words';

/** From how many characters a card's price, and a row's, is written smaller. */
const LARGE = [11, 15] as const;
export const SMALL = [11, 14] as const;

interface Parts {
  row: boolean;
  logo: Logo;
  title: HTMLElement;
  symbol: HTMLElement;
  price: Price;
  moved: Moved;
  say: Say | null;
  stops: Stops | null;
}

export class CoinfenlaPrice extends Widget {
  static override observedAttributes = [...Widget.observedAttributes, 'coin', 'size'];

  #parts: Parts | null = null;
  /** The coin in 3D, once size="coin" asked for it. */
  #coin: Drawn | null = null;
  #visible = false;

  constructor() {
    super('cfh-one', true, 240);
  }

  protected override asks(): Pick<Ask, 'week' | 'detail'> {
    return { week: false, detail: !this.choice('size', ['row']) };
  }

  protected override seen(visible: boolean): void {
    this.#visible = visible;
    this.#coin?.seen(visible);
  }

  protected override paint(coins: Coin[] | null, again: boolean): void {
    if (this.choice('size', ['coin'])) {
      if (!this.#coin) {
        this.card.classList.remove('cfh-one', 'cfh-row');
        this.#parts = null;
        this.#coin = new Drawn(this, 'coin', this.inside());
        this.#coin.seen(this.#visible);
      }
      this.#coin.paint(coins, again);
      return;
    }
    if (this.#coin) {
      this.#coin.seen(false);
      this.#coin = null;
      this.card.classList.remove('cfh-spin');
    }
    const row = this.choice('size', ['row']) === 'row';
    const parts = this.#parts?.row === row ? this.#parts : (this.#parts = this.#build(row));
    const { logo, title, symbol, price, moved, say, stops } = parts;
    logo.root.hidden = this.hides('logo');
    symbol.hidden = row || this.hides('symbol');
    moved.root.hidden = this.hides('change');
    if (say) say.root.hidden = this.hides('sentence');
    if (stops) stops.root.hidden = this.hides('line');
    const coin = coins?.[0];
    this.card.setAttribute('aria-label', `${coin?.name ?? 'CoinFenla'} price`);
    if (!coin) return;
    logo.set(coin);
    write(title, coin.name);
    title.title = coin.name;
    write(symbol, coin.symbol);
    price.set(coin, this.whole(), again);
    moved.set(changeOf(coin.change), row ? rowNote(coin) : '');
    say?.set(dayLine(coin));
    stops?.set(coin);
  }

  protected override fit(afresh = false): void {
    this.#coin?.fit(afresh);
    this.#parts?.say?.fit(afresh);
    this.#parts?.stops?.draw(afresh);
  }

  #build(row: boolean): Parts {
    this.card.classList.toggle('cfh-row', row);
    this.card.classList.toggle('cfh-one', !row);
    this.main.replaceChildren();
    const name = row ? this.main : add(this.main, 'div', 'cfh-name');
    const logo = new Logo(name);
    const title = add(name, 'b', 'cfh-title');
    const symbol = add(name, 'span', 'cfh-sym');
    const figures = row ? add(this.main, 'span', 'cfh-num') : this.main;
    const price = new Price(figures, row ? 'cfh-p' : 'cfh-fig', { split: !row, lengths: row ? SMALL : LARGE });
    const moved = new Moved(figures, '24h');
    return { row, logo, title, symbol, price, moved, say: row ? null : new Say(this.main), stops: row ? null : new Stops(this.main) };
  }
}
