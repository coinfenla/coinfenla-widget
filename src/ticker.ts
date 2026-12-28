/**
 * <coinfenla-ticker top="10">: a header strip. The coins stand still to be read, then turn over to the next ones like a
 * station board; the pointer or the keyboard on it holds it, a button pauses it and another steps on. move="scroll" makes it a
 * tape, move="still" leaves it standing; look="blocks" turns each place as a block. For visitors who ask for less motion it
 * stands still, and the button changes the coins without one.
 */
import type { Coin, Want } from './api';
import { add, changeOf, isCalm, Logo, Moved, Price, svg, write } from './parts';
import { SMALL } from './price';
import { Widget } from './widget';
import { rowNote } from './words';

/** How long the coins stand, and how much later each place turns than the one before it, in ms. */
const STAND = 5_000;
const STAGGER = 110;
/** The narrowest place, the gap between two, and the most places. */
const NARROW = 104;
const GAP = 12;
const PLACES = 6;
/** The room a button takes with the gap beside it, and what is left between the buttons and the places (src/styles.ts). */
const BUTTON = 30;
const EDGE = 8;
/** From this price up a strip that is read in passing has no cents. */
const PASSING = 1_000;
/** How fast the tape runs, in pixels a second, however many coins and however wide the view. */
const SPEED = 45;

const PAUSE = 'M5 3.5v9M11 3.5v9';
const PLAY = 'M5 3 12 8 5 13Z';
const NEXT = 'M6 3.5 10.5 8 6 12.5';

type Hides = (part: string) => boolean;

/** One coin of the strip: its logo, its symbol and price, and under them its change. */
class Face {
  readonly root: HTMLSpanElement;
  readonly #logo: Logo;
  readonly #name: HTMLSpanElement;
  readonly #symbol: HTMLElement;
  readonly #price: Price;
  readonly #moved: Moved;

  constructor(parent: Node) {
    this.root = add(parent, 'span', 'cfh-face');
    this.#logo = new Logo(this.root);
    const two = add(this.root, 'span', 'cfh-two');
    const first = add(two, 'span');
    // The strip shows the symbol only; screen readers read the coin's name.
    this.#name = add(first, 'span', 'cfh-full');
    this.#symbol = add(first, 'b', 'cfh-cut');
    this.#price = new Price(first, 'cfh-p', { lengths: SMALL });
    this.#moved = new Moved(two, '24h');
  }

  set(coin: Coin, whole: number, hides: Hides, again: boolean): void {
    this.#logo.root.hidden = hides('logo');
    this.#moved.root.hidden = hides('change');
    this.#logo.set(coin);
    write(this.#name, `${coin.name} `);
    write(this.#symbol, coin.symbol || coin.name);
    this.#price.set(coin, Math.min(whole, PASSING), again);
    this.#moved.set(changeOf(coin.change), rowNote(coin));
  }

  /** By how much the symbol had to give way. */
  over(): number {
    return this.#symbol.scrollWidth - this.#symbol.clientWidth;
  }
  /** Whether the change sticks out of its place. */
  sticksOut(place: Element): boolean {
    return this.#moved.root.getBoundingClientRect().right > place.getBoundingClientRect().right;
  }
}

interface Place {
  root: HTMLLIElement;
  front: Face;
  /** The face that rolls up, of a block. */
  back: Face | null;
}

export class CoinfenlaTicker extends Widget {
  static override observedAttributes = [...Widget.observedAttributes, 'coins', 'top', 'show', 'move', 'look'];

  readonly #controls: HTMLDivElement;
  readonly #pause: HTMLButtonElement;
  readonly #sign: SVGPathElement;
  readonly #next: HTMLButtonElement;
  #coins: Coin[] = [];
  /** How it is built: "turn", "turn blocks", "still", "scroll". */
  #built = '';
  #places: Place[] = [];
  #track: HTMLDivElement | null = null;
  #runs: { root: HTMLUListElement; faces: Face[] }[] = [];
  /** Which page of coins stands on the strip: page 1 begins with the first coin that had no place on page 0. */
  #page = 0;
  /** Stopped by the visitor's button; held while the pointer or the keyboard is on it. */
  #stopped = false;
  #held = false;
  #visible = false;
  #turning = false;
  #timer = 0;
  /** What the places were last arranged for. */
  #arranged = '';
  /** The distance one loop of the tape covers, as its duration was last set for. */
  #shift = 0;

  constructor() {
    super('cfh-ticker', false, 240);
    this.card.setAttribute('aria-label', 'Coin prices');
    this.#controls = document.createElement('div');
    this.#controls.className = 'cfh-ctl';
    this.main.after(this.#controls);
    const button = (path: string): [HTMLButtonElement, SVGPathElement] => {
      const made = add(this.#controls, 'button');
      made.type = 'button';
      return [made, svg(svg(made, 'svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }), 'path', { d: path })];
    };
    [this.#pause, this.#sign] = button(PAUSE);
    [this.#next] = button(NEXT);
    this.#next.setAttribute('aria-label', 'Next coins');
    this.#pause.addEventListener('click', () => {
      this.#stopped = !this.#stopped;
      this.#rest();
    });
    this.#next.addEventListener('click', () => {
      this.#turn();
    });
    const hold = (held: boolean) => (event: Event): void => {
      // The keyboard's focus holds it, a pointer's doesn't: a button that was clicked would hold it for good.
      if (held && event.type === 'focusin' && !(event.target as Element).matches(':focus-visible')) return;
      this.#held = held;
      this.#rest();
    };
    for (const type of ['pointerenter', 'focusin']) this.card.addEventListener(type, hold(true));
    for (const type of ['pointerleave', 'focusout']) this.card.addEventListener(type, hold(false));
    this.#rest();
  }

  protected override wants(): Want[] {
    return this.list(10);
  }

  protected override seen(visible: boolean): void {
    this.#visible = visible;
    this.#rest();
  }

  #move(): 'turn' | 'scroll' | 'still' {
    return this.choice('move', ['scroll', 'still']) || 'turn';
  }

  protected override paint(coins: Coin[] | null, again: boolean): void {
    this.#coins = coins ?? [];
    // Until the first prices a tape is a strip that stands: there is nothing to run yet.
    const asked = this.#move();
    const move = asked === 'scroll' && !coins ? 'still' : asked;
    const blocks = asked !== 'scroll' && this.choice('look', ['blocks']) === 'blocks';
    const built = `${move}${blocks ? ' blocks' : ''}`;
    if (built !== this.#built) {
      this.#built = built;
      this.card.classList.toggle('cfh-blocks', blocks);
      this.main.replaceChildren();
      this.#places = [];
      this.#runs = [];
      this.#shift = 0;
      this.#arranged = '';
      this.#track = move === 'scroll' ? add(add(this.main, 'div', 'cfh-tape'), 'div', 'cfh-track') : null;
      if (!this.#track) add(this.main, 'ul', 'cfh-places').setAttribute('role', 'list');
      this.#rest();
    }
    if (!again) this.#page = 0;
    this.#fill(again);
  }

  protected override fit(afresh = false): void {
    if (this.#track) this.#loop();
    else this.#arrange(afresh);
  }

  // ---------- the board: places that turn over

  #coinAt(place: number): Coin | undefined {
    return this.#coins[(this.#page * this.#places.length + place) % this.#coins.length];
  }

  #set(face: Face, coin: Coin | undefined, again: boolean): void {
    if (coin) face.set(coin, this.whole(), (part) => this.hides(part), again);
  }

  /** Writes what stands on the strip now: the same coins with new prices, or other coins. */
  #fill(again: boolean): void {
    this.#places.forEach(({ front }, i) => {
      this.#set(front, this.#coinAt(i), again);
    });
    for (const { faces } of this.#runs) {
      faces.forEach((face, i) => {
        this.#set(face, this.#coins[i], again);
      });
    }
  }

  /** As many places as have room with every price and symbol whole, in the site's own font. */
  #arrange(afresh: boolean): void {
    const list = this.main.firstElementChild;
    if (!list?.clientWidth) return;
    // The strip's whole width: the buttons go when every coin has a place, for there is nothing to turn then.
    const buttons = [this.#pause, this.#next].filter((button) => !button.hidden).length * BUTTON + EDGE;
    const width = list.clientWidth + (this.#controls.hidden ? 0 : buttons);
    // Told by the length of its words, a strip whose prices only changed their digits is left as it is.
    const key = (): string => `${width} ${buttons} ${this.#coins.length} ${this.main.textContent.length}`;
    if (!afresh && key() === this.#arranged) return;
    const [first, ...others] = this.wants();
    const count = this.#coins.length || (typeof first === 'object' ? first.count : 1 + others.length);
    list.classList.remove('cfh-few');
    let need = NARROW;
    const places = (room: number): number => Math.max(1, Math.min(PLACES, count, Math.floor((room + GAP) / (need + GAP))));
    const put = (): void => {
      const n = places(width) < count ? places(width - buttons) : count;
      this.#controls.hidden = n >= count;
      this.#put(list, n);
    };
    put();
    // While there are no prices, the places stand as many as the width allows.
    if (this.#coins.length) {
      const over = Math.max(...this.#places.map(({ front }) => front.over()));
      if (over > 0) {
        need = Math.max(need, (this.#places[0]?.root.clientWidth ?? 0) + over);
        put();
      }
      list.classList.toggle('cfh-few', this.#places.some(({ root, front }) => front.sticksOut(root)));
    }
    this.#arranged = key();
  }

  #put(list: Element, count: number): void {
    if (count === this.#places.length) return;
    this.#page = 0;
    const blocks = this.#built.endsWith('blocks');
    for (const { root } of this.#places.splice(count)) root.remove();
    while (this.#places.length < count) {
      const root = add(list, 'li', 'cfh-place');
      const front = new Face(root);
      const back = blocks ? new Face(root) : null;
      back?.root.setAttribute('aria-hidden', 'true');
      this.#places.push({ root, front, back });
    }
    this.#fill(false);
  }

  /** Turns every place over to its next coin, one after the other. */
  #turn(): void {
    if (this.#turning || this.#coins.length <= this.#places.length) return;
    this.#page++;
    if (isCalm()) {
      this.#fill(false);
      return;
    }
    this.#turning = true;
    void Promise.all(this.#places.map((place, i) => this.#flip(place, i))).then(() => {
      this.#turning = false;
    });
  }

  async #flip(place: Place, i: number): Promise<void> {
    const { root, front, back } = place;
    const delay = i * STAGGER;
    // Written when it is out of sight, so with the newest prices there are.
    const next = (face: Face): void => {
      if (this.#places[i] === place) this.#set(face, this.#coinAt(i), false);
    };
    try {
      if (back) {
        next(back);
        const roll = [{ transform: 'translateZ(-22px)' }, { transform: 'translateZ(-22px) rotateX(-90deg)' }];
        await root.animate(roll, { delay, duration: 600, easing: 'cubic-bezier(.5,0,.2,1)' }).finished;
        next(front);
      } else {
        const turned = 'rotateX(90deg)';
        await front.root.animate([{}, { transform: 'rotateX(-90deg)' }], { delay, duration: 160, easing: 'ease-in' }).finished;
        next(front);
        await front.root.animate([{ transform: turned }, {}], { duration: 210, easing: 'ease-out' }).finished;
      }
    } catch {
      // The place was taken away while it turned: a new width, or another look.
    }
  }

  /** Goes on turning, or rests: while it is out of sight, held, stopped, or asked for less motion. */
  #rest(): void {
    const move = this.#move();
    const calm = isCalm();
    clearTimeout(this.#timer);
    this.#pause.hidden = move === 'still' || calm;
    this.#next.hidden = move === 'scroll';
    this.#pause.setAttribute('aria-label', this.#stopped ? 'Play' : 'Pause');
    this.#sign.setAttribute('d', this.#stopped ? PLAY : PAUSE);
    this.card.classList.toggle('cfh-held', this.#stopped || this.#held);
    if (move !== 'turn' || !this.#visible || this.#stopped || this.#held || calm) return;
    this.#timer = window.setTimeout(() => {
      if (!document.hidden) this.#turn();
      this.#rest();
    }, STAND);
  }

  // ---------- the tape

  /** Runs of the coins one after the other: enough that half of them cover the view, so no blank ever scrolls through. */
  #loop(): void {
    const track = this.#track;
    if (!track) return;
    this.#controls.hidden = false;
    // Without motion the tape is scrolled by hand, so the keyboard has to reach it.
    (track.parentElement ?? track).tabIndex = isCalm() ? 0 : -1;
    this.#copies(track, 2);
    const width = this.#runs[0]?.root.offsetWidth ?? 0;
    if (!width || !this.#coins.length) return;
    const half = Math.max(1, Math.ceil((track.parentElement?.clientWidth ?? 0) / width));
    this.#copies(track, 2 * half);
    const shift = half * width;
    // A price that grew a digit keeps the duration, so the tape never jumps.
    if (Math.abs(shift - this.#shift) > this.#shift / 10) {
      this.#shift = shift;
      this.ownRules(`.cfh-track{animation-duration:${Math.max(1, Math.round(shift / SPEED))}s}`);
    }
  }

  #copies(track: Element, count: number): void {
    for (const { root } of this.#runs.splice(count)) root.remove();
    while (this.#runs.length < count) {
      const root = add(track, 'ul', 'cfh-places');
      root.setAttribute('role', 'list');
      // The copies only make the loop.
      if (this.#runs.length) root.setAttribute('aria-hidden', 'true');
      this.#runs.push({ root, faces: [] });
    }
    for (const { root, faces } of this.#runs) {
      while (faces.length < this.#coins.length) faces.push(new Face(add(root, 'li', 'cfh-place')));
      while (faces.length > this.#coins.length) {
        faces.pop();
        root.lastElementChild?.remove();
      }
    }
    this.#fill(false);
  }
}
