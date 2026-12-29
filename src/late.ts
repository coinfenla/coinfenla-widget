/**
 * The kinds with a drawing of their own: the chart, and the coins in 3D. Each is a file beside the script, pinned by its hash and
 * asked for once a page, only where such a widget comes on screen, so the first script stays small for everyone. Where a file can't
 * be had (a strict policy, a blocker, no network) the widget is the plain one it is built on: the price card, or the list.
 */
import type { Coin } from './api';
import { formatAmount } from './format';
import { add, changeOf, isCalm, Logo, Moved, Price, Say, svg, write } from './parts';
import { dayLine } from './words';

/** The files by name, with their hashes: written in by scripts/build.mjs. */
declare const FILES: Record<File, readonly [name: string, integrity: string]>;
export type File = 'chart' | 'coin';

/** The first script's own helpers, so that none is sent twice. */
export const kit = { add, changeOf, dayLine, formatAmount, isCalm, Logo, Moved, Price, Say, svg, write };

/** What a drawing has of its widget: its places, its settings and the helpers. */
export interface Host {
  readonly kit: typeof kit;
  readonly card: HTMLElement;
  readonly main: HTMLElement;
  /** Its rules, beside the widget's. */
  style(sheet: CSSStyleSheet): void;
  choice<T extends string>(name: string, values: readonly T[]): T | '';
  hides(part: string): boolean;
  whole(): number;
  base(): string;
}

/** A drawing: painted with the coins (null: there are none to show now) and fitted to its place. */
export interface Drawing {
  paint(coins: Coin[] | null, again: boolean): void;
  fit(afresh: boolean): void;
}
export type Draw = (host: Host) => Drawing;
/** A file hands its drawing over on its own script element: nothing of ours is put on the page's window. */
export type Carrier = HTMLScriptElement & { draw?: Draw };

/** Where the script itself came from: its files lie beside it, and always at CoinFenla's own address. */
const HOME = 'https://widgets.coinfenla.com/';
const here = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : HOME;

const drawings = new Map<File, Promise<Draw | null>>();
/** How often a file that didn't come may still be asked for, with the prices that follow. */
const tries: Record<File, number> = { chart: 4, coin: 4 };

/** Whether there is any use in waiting for the file. */
export const comes = (file: File): boolean => tries[file] > 0;

/** The drawing from its file; null when it couldn't be had this time. */
export function drawingOf(file: File): Promise<Draw | null> {
  let asked = drawings.get(file);
  if (!asked) {
    asked = load(file);
    drawings.set(file, asked);
    void asked.then((draw) => {
      if (draw) return;
      drawings.delete(file);
      tries[file]--;
    });
  }
  return asked;
}

async function load(file: File): Promise<Draw | null> {
  const [name, integrity] = FILES[file];
  for (const beside of new Set([new URL('.', here).href, HOME])) {
    const script: Carrier = document.createElement('script');
    try {
      await new Promise((resolve, reject) => {
        Object.assign(script, { crossOrigin: 'anonymous', integrity, onload: resolve, onerror: reject, src: beside + name });
        document.head.append(script);
      });
      if (script.draw) return script.draw;
    } catch {
      // Not there, not ours by its hash, or not allowed: the next address, or none.
    }
    script.remove();
  }
  return null;
}
