/**
 * <coinfenla-list coins="bitcoin,ethereum"> or <coinfenla-list top="5">: rows of coins, or with
 * layout="strip" compact cells side by side, each opening the coin's page. A coin CoinFenla doesn't know is
 * simply left out.
 */
import type { Coin, Coins, Want } from './api';
import { add, coinView, type CoinView } from './dom';
import { slugs, Widget } from './widget';

/**
 * Reuses each coin's parts between refreshes, so logos and nodes stay put. `copy`: one of the ticker's copies, whose
 * links are never a tab stop.
 */
export class Rows {
  readonly list: HTMLUListElement;
  readonly #itemClass: string;
  readonly #copy: boolean;
  #views = new Map<string, CoinView>();

  constructor(parent: Node, className: string, itemClass: string, copy = false) {
    this.list = add(parent, 'ul', className);
    this.#itemClass = itemClass;
    this.#copy = copy;
  }

  /** Shows the coins; `again` as CoinView.set takes it. */
  set(coins: Coin[], again = false): void {
    const views = new Map<string, CoinView>();
    for (const coin of coins) {
      const view = this.#views.get(coin.slug) ?? coinView(this.list, 'li', this.#itemClass, this.#copy);
      view.set(coin, again);
      views.set(coin.slug, view);
    }
    this.#views = views;
    const rows = [...views.values()].map((view) => view.root);
    const list = this.list;
    // A row taken out of the page loses the focus, so rows already in order stay where they are.
    if (rows.length === list.children.length && rows.every((row, i) => list.children[i] === row)) return;
    // A new order moves the other rows round the one that holds the focus, which stays.
    const focused = (list.getRootNode() as Document | ShadowRoot).activeElement;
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
}

/** What coins="…" or top="…" asks for: the slugs, or N from 1 to 20 (`top` when neither is usable). */
export function listUnits(element: Element, top: number): Want[] {
  const asked = slugs(element.getAttribute('coins'));
  if (asked.length) return asked;
  const n = Math.round(Number(element.getAttribute('top')));
  return [n >= 1 ? Math.min(20, n) : top];
}

export class CoinfenlaList extends Widget {
  static override observedAttributes = [...Widget.observedAttributes, 'coins', 'top'];

  readonly #rows: Rows;

  constructor() {
    super('', false);
    this.card.setAttribute('aria-label', 'Coin prices');
    this.#rows = new Rows(this.main, 'cfh-items', 'cfh-item');
  }

  protected override units(): Want[] {
    return listUnits(this, 5);
  }

  protected paint(data: Coins | null, again: boolean): void {
    this.main.hidden = !data;
    if (data) this.#rows.set(data.coins, again);
  }
}
