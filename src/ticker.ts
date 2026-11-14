/**
 * <coinfenla-ticker top="10"> or <coinfenla-ticker coins="…">: a strip that scrolls sideways in a loop,
 * with CSS only, each coin opening its page. It pauses on hover and focus; with reduced motion it stands still and
 * scrolls by hand.
 */
import type { Coin, Coins, Want } from './api';
import { add } from './dom';
import { listUnits, Rows } from './list';
import { Widget } from './widget';

/** How fast the strip moves, in pixels a second, however many coins and however wide the view. */
const SPEED = 45;

export class CoinfenlaTicker extends Widget {
  static override observedAttributes = [...Widget.observedAttributes, 'coins', 'top'];

  readonly #view: HTMLDivElement;
  readonly #track: HTMLDivElement;
  /** The run of coins, then copies of it: the loop moves the track by half its width. */
  readonly #runs: Rows[] = [];
  #coins: Coin[] = [];
  /** The distance one loop covers, in pixels, as its duration was last set for. */
  #shift = 0;

  constructor() {
    super('cfh-ticker', false, 240);
    this.card.setAttribute('aria-label', 'Coin prices');
    // Focusable, so a keyboard can pause it (focus) or scroll it (reduced motion).
    this.#view = add(this.main, 'div', 'cfh-view');
    this.#view.tabIndex = 0;
    // A coin with the keyboard's focus: the loop goes back to its start and stands there (a moving track can't be
    // scrolled to), and the view scrolls to the coin's whole row and ring. A pointer's focus moves nothing, so a click
    // never lands on another coin.
    this.#view.addEventListener('focusin', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest('li') || !target.matches(':focus-visible')) return;
      this.#track.classList.add('cfh-hold');
      this.#reveal();
    });
    // From coin to coin, the loop stays at its start. Once the focus leaves the coins it goes on from there, and once
    // it leaves the view, so does the view, so no blank band scrolls through; standing still, the view stays put.
    this.#view.addEventListener('focusout', (event) => {
      const to = event.relatedTarget instanceof Element && this.#view.contains(event.relatedTarget) ? event.relatedTarget : null;
      if (!to?.closest('li')) this.#track.classList.remove('cfh-hold');
      if (!to && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.#view.scrollLeft = 0;
    });
    this.#track = add(this.#view, 'div', 'cfh-track');
    this.#copies(2);
    if ('ResizeObserver' in window) {
      // A price a digit longer moves the coins after it: a focused coin stays whole in view.
      const sizes = new ResizeObserver(() => {
        this.#fit();
        this.#reveal();
      });
      sizes.observe(this.#view);
      sizes.observe(this.#runs[0]?.list ?? this.#view);
    }
  }

  protected override units(): Want[] {
    return listUnits(this, 10);
  }

  protected paint(data: Coins | null, again: boolean): void {
    this.main.hidden = !data;
    if (!data) return;
    this.#coins = data.coins;
    for (const run of this.#runs) run.set(data.coins, again);
    // A coin with the keyboard's focus that the refresh moved to a new place stays whole in view.
    this.#reveal();
  }

  /**
   * Keeps `count` runs. Every copy only fills the loop: hidden from screen readers and never a tab stop, but its
   * coins open their pages when clicked, as the first run's do.
   */
  #copies(count: number): void {
    while (this.#runs.length < count) {
      const copy = this.#runs.length > 0;
      const run = new Rows(this.#track, 'cfh-run', 'cfh-tick', copy);
      if (copy) run.list.setAttribute('aria-hidden', 'true');
      run.set(this.#coins);
      this.#runs.push(run);
    }
    for (const run of this.#runs.splice(count)) run.list.remove();
  }

  /** While a coin has the keyboard's focus (the loop at its start), scrolls the view just enough to show its row whole. */
  #reveal(): void {
    const row = this.#track.classList.contains('cfh-hold') ? this.shadowRoot?.activeElement?.closest('li') : null;
    if (!row) return;
    const view = this.#view.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if (box.left < view.left) this.#view.scrollLeft -= Math.ceil(view.left - box.left);
    else if (box.right > view.right) this.#view.scrollLeft += Math.ceil(Math.min(box.right - view.right, box.left - view.left));
  }

  /**
   * Enough runs that half the track covers the view, so no blank band ever scrolls through, and a duration
   * from that half's width, so the speed stays the same. Small changes of width (a price that grew a digit)
   * keep the duration, so the strip never jumps.
   */
  #fit(): void {
    const width = this.#runs[0]?.list.offsetWidth ?? 0;
    if (!width) return;
    const half = Math.max(1, Math.ceil(this.#view.clientWidth / width));
    this.#copies(2 * half);
    const shift = half * width;
    if (Math.abs(shift - this.#shift) > this.#shift / 10) {
      this.#shift = shift;
      this.ownRules(`.cfh-track{animation-duration:${String(Math.max(1, Math.round(shift / SPEED)))}s}`);
    }
  }
}
