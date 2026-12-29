/**
 * The kinds whose drawing is a file of its own: the chart, and the coins in 3D. It is asked for once a page, only where such a widget
 * stands, from beside the script itself and pinned by its hash, so the first script stays small for everyone. The file hands its
 * drawing over through the element's class: nothing of ours is put on the page's window.
 */
import type { Ask, Coin, Failure, Want } from './api';
import { formatAmount, formatChange } from './format';
import { add, changeOf, isCalm, Logo, Moved, Price, svg, write } from './parts';
import { Widget } from './widget';
import { dayLine } from './words';

/** The files by name, with their hashes: written in by scripts/build.mjs. */
declare const FILES: Record<File, readonly [name: string, integrity: string]>;
export type File = 'chart' | 'coin';

const kit = { add, changeOf, dayLine, formatAmount, formatChange, isCalm, Logo, Moved, Price, svg, write };

/** What a drawing has of its widget: its places, its settings, and the first script's own helpers, so none is sent twice. */
export interface Host {
  readonly kit: typeof kit;
  readonly card: HTMLElement;
  readonly main: HTMLElement;
  /** Rules for this kind, once a page however many widgets there are. */
  style(sheet: CSSStyleSheet): void;
  choice<T extends string>(name: string, values: readonly T[]): T | '';
  hides(part: string): boolean;
  money(): string;
  whole(): number;
  base(): string;
}

/** A drawing: painted with the coins (null: loading), fitted to its place, told when it comes on screen and leaves it. */
export interface Drawing {
  paint(coins: Coin[] | null, again: boolean): void;
  fit?(afresh: boolean): void;
  seen?(visible: boolean): void;
}
export type Draw = (host: Host) => Drawing;

/** Where the script itself came from: its files lie beside it. */
const here = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : '';
const handed = new Map<File, Draw>();
const loading = new Map<File, Promise<Draw>>();

/** The drawing, from its file; one that can't be had is asked for again by the next widget that wants it. */
export function drawing(file: File): Promise<Draw> {
  let asked = loading.get(file);
  if (!asked) {
    asked = new Promise((resolve, reject) => {
      const [name, integrity] = FILES[file];
      const script = document.createElement('script');
      script.crossOrigin = 'anonymous';
      script.integrity = integrity;
      script.onload = () => {
        const draw = handed.get(file);
        if (draw) resolve(draw);
        else reject(new Error(name));
      };
      script.onerror = () => {
        loading.delete(file);
        script.remove();
        reject(new Error(name));
      };
      script.src = new URL(name, here || 'https://widgets.coinfenla.com/').href;
      document.head.append(script);
    });
    loading.set(file, asked);
  }
  return asked;
}

/** What a drawing gets of a widget. */
export function hostOf(widget: Widget, inside: Omit<Host, 'kit' | 'style'>): Host {
  return {
    kit,
    ...inside,
    style(sheet) {
      const root = widget.shadowRoot;
      if (root && !root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    },
  };
}

/** A widget that is drawn by a file of its own. */
export abstract class Late extends Widget {
  /** The files call it, through the class of an element they find defined. */
  static hand(file: File, draw: Draw): void {
    handed.set(file, draw);
  }

  readonly #file: File;
  #drawing: Drawing | null = null;
  #last: Coin[] | null = null;
  #visible = false;

  constructor(file: File, kind: string, one: boolean, least: number) {
    super(kind, one, least);
    this.#file = file;
  }

  protected override asks(): Pick<Ask, 'week' | 'detail'> {
    return { week: false, detail: true };
  }

  protected override paint(coins: Coin[] | null, again: boolean): void {
    this.#last = coins;
    this.#drawing?.paint(coins, again);
  }

  protected override fit(afresh = false): void {
    this.#drawing?.fit?.(afresh);
  }

  protected override seen(visible: boolean): void {
    this.#visible = visible;
    this.#drawing?.seen?.(visible);
    if (visible && !this.#drawing) void this.#draw();
  }

  async #draw(): Promise<void> {
    let draw: Draw;
    try {
      draw = await drawing(this.#file);
    } catch {
      // Without its file the widget keeps its place and its credit; the next time it comes on screen it asks again.
      return;
    }
    if (this.#drawing) return;
    const me = this.host();
    this.#drawing = draw(me);
    this.#drawing.paint(this.#last, false);
    this.#drawing.seen?.(this.#visible);
  }

  private host(): Host {
    return hostOf(this, {
      card: this.card,
      main: this.main,
      choice: (name, values) => this.choice(name, values),
      hides: (part) => this.hides(part),
      money: () => this.money(),
      whole: () => this.whole(),
      base: () => this.base(),
    });
  }
}

/** <coinfenla-chart coin="bitcoin" mode="advanced" period="1y">: one coin's chart. */
export class CoinfenlaChart extends Late {
  static override observedAttributes = [...Widget.observedAttributes, 'coin', 'mode', 'period'];
  constructor() {
    super('chart', 'cfh-chart', true, 240);
  }
}

/** <coinfenla-movers>: the coin that rose the most today stands, the one that fell the most has fallen over. */
export class CoinfenlaMovers extends Late {
  constructor() {
    super('coin', 'cfh-movers', false, 240);
  }
  protected override wants(): Want[] {
    return [
      { show: 'gainers', count: 1 },
      { show: 'losers', count: 1 },
    ];
  }
}
export type { Failure };
