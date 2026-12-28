/**
 * The one link: "Data by ▣ CoinFenla". It is the page's own, the one pasted inside the widget: the site sees it in its code
 * and can edit it, and the widget only shows it in the credit's place. Without one the widget draws it, nofollow. However
 * many widgets a page has, one credit is enough: where a widget carries the page's link, those without one show none, and
 * have no link in them either.
 */
import { add, svg } from './parts';

/** The connected widgets whose code carries the link, and those without one, in the order they came. */
const linked = new Set<Credit>();
const plain = new Set<Credit>();

function settle(): void {
  let first = !linked.size;
  for (const credit of plain) {
    credit.show(first);
    first = false;
  }
}

/** A link to CoinFenla, or what a page's editor wrapped around it: a paragraph, bold letters. */
const isOurs = (node: Node): node is Element =>
  node instanceof HTMLAnchorElement ? /(^|\.)coinfenla\.com$/.test(node.host) : [...node.childNodes].some(isOurs);

export class Credit {
  readonly #host: HTMLElement;
  readonly #root: HTMLSpanElement;
  readonly #words: HTMLSlotElement;
  readonly #name: HTMLSlotElement;
  readonly #drawn: HTMLAnchorElement;
  /** The code inside a widget may come after the widget itself: from a page still loading, or a script that builds it. */
  readonly #children: MutationObserver;
  readonly #changed: () => void;

  /**
   * `parent`: where the credit stands in the widget; its shadow root assigns slots by hand. `changed`: called when the credit
   * comes or goes, as other widgets do.
   */
  constructor(host: HTMLElement, parent: Node, changed: () => void) {
    this.#host = host;
    this.#changed = changed;
    this.#root = add(parent, 'span', 'cfh-by');
    this.#words = add(this.#root, 'slot');
    this.#words.textContent = 'Data by ';
    // CoinFenla's mark, drawn here (no image request): the navy tile, the white C and F, the gold bar.
    const mark = svg(this.#root, 'svg', { class: 'cfh-mark', viewBox: '0 0 512 512', 'aria-hidden': 'true' });
    svg(mark, 'rect', { width: '512', height: '512', rx: '104', fill: '#161f5a' });
    const strokes = svg(mark, 'g', { transform: 'matrix(1.08 0 0 1.08 -18.48 -20.64)', fill: 'none', stroke: '#fff', 'stroke-width': '42' });
    svg(strokes, 'path', { d: 'M303.7 393.5V189a46 46 0 0 1 46-46h20.8' });
    svg(strokes, 'rect', { x: '217', y: '229', width: '153.5', height: '35', fill: '#e1af40', stroke: 'none' });
    svg(strokes, 'path', { d: 'M229.3 248a70.7 70.7 0 1 0 8.3 99.2' });
    this.#name = add(this.#root, 'slot');
    this.#drawn = document.createElement('a');
    this.#drawn.className = 'cfh-link';
    this.#drawn.textContent = 'CoinFenla';
    this.#drawn.target = '_blank';
    this.#drawn.rel = 'nofollow noopener';
    this.#children = new MutationObserver(() => {
      this.#find();
    });
  }

  connect(): void {
    this.#children.observe(this.#host, { childList: true });
    this.#find();
  }

  disconnect(): void {
    this.#children.disconnect();
    linked.delete(this);
    plain.delete(this);
    settle();
  }

  /** Where the link leads when the widget draws it itself. */
  to(href: string): void {
    this.#drawn.href = href;
  }

  get shown(): boolean {
    return !this.#root.hidden;
  }

  /** Shows the credit or not; a link the widget draws itself is there only while it is seen. */
  show(shown: boolean): void {
    this.#root.hidden = !shown;
    this.#name.replaceChildren(...(shown && !linked.has(this) ? [this.#drawn] : []));
    this.#changed();
  }

  /** The page's own link, if its code has one; a link to anywhere else isn't the credit. */
  #find(): void {
    const nodes = [...this.#host.childNodes];
    const link = nodes.find(isOurs);
    linked.delete(this);
    plain.delete(this);
    if (link) {
      const words = nodes.slice(0, nodes.indexOf(link)).filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      // The site's own words before its link, "Data by " when it has none; a link that says it all stands alone.
      const alone = link.textContent.trim() !== 'CoinFenla';
      this.#words.hidden = alone && !words.length;
      this.#words.assign(...(words as Text[]));
      this.#name.assign(link);
      linked.add(this);
      this.show(true);
    } else {
      this.#words.hidden = false;
      this.#words.assign();
      this.#name.assign();
      plain.add(this);
    }
    settle();
  }
}
