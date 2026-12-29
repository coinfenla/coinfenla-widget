/**
 * The coins in 3D, in a file of their own: <coinfenla-movers>, where the coin that rose the most today stands and the one that fell the
 * most has fallen over, and <coinfenla-price size="coin">, a coin that turns over for the day's change. No library: a stack of flat
 * discs that the browser turns by itself, without a script at work in between. They move only while they are on screen, and stand still
 * for visitors who ask for less motion. The words beside them say everything the coins do.
 */
import type { Coin } from './api';
import { coinCss } from './coin-styles';
import type { Carrier, Draw, Drawing, Host } from './late';

/** The discs a coin's edge is made of, a pixel apart. */
const LAYERS = 15;
/** How a standing coin rests: turned a little, so that its edge shows. */
const REST = -20;
/** Where it comes from when it is first seen. */
const FAR = -500;
/** The edge of a coin whose logo has no colour that can be read. */
const PLAIN = 'rgb(91 100 136)';

/** The colour a logo has most of, the stronger ones before the grey, without the white around it: the edge of its coin. */
function edgeOf(picture: HTMLImageElement): string {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return PLAIN;
  context.drawImage(picture, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  const found = new Map<string, number>();
  for (let i = 0; i < data.length; i += 4) {
    const parts = [...data.subarray(i, i + 3)];
    const most = Math.max(...parts);
    const colourful = most - Math.min(...parts);
    if ((data[i + 3] ?? 0) < 200 || (most > 236 && colourful < 22)) continue;
    const colour = parts.map((part) => Math.min(255, Math.round(part / 28) * 28)).join(' ');
    found.set(colour, (found.get(colour) ?? 0) + 1 + colourful / 90);
  }
  const [first] = [...found].sort((a, b) => b[1] - a[1]);
  return first ? `rgb(${first[0]})` : PLAIN;
}

/** One coin: its two faces, its edge and its shadow. */
class Disc {
  readonly stage: HTMLElement;
  /** Over the standing coin: a press, a key or a pull turns it. The fallen one only lies there. */
  readonly #button: HTMLButtonElement | null = null;
  readonly #host: Host;
  readonly #body: HTMLElement;
  readonly #face: HTMLElement;
  readonly #words: HTMLElement;
  readonly #glints: HTMLElement[];
  #slug = '';
  #angle = REST;
  /** Where the pointer holds it, and how far it has been turned since. */
  #held: number | null = null;
  #turned = 0;
  #fall: Animation | null = null;

  /** `about`: a small word over the change on its back. */
  constructor(host: Host, parent: Node, fallen: boolean, about = '') {
    const { add } = host.kit;
    this.#host = host;
    const stage = (this.stage = add(parent, 'div', `cfh-stage${fallen ? ' cfh-fallen' : ''}`));
    const sway = add(stage, 'span', 'cfh-sway');
    sway.setAttribute('aria-hidden', 'true');
    this.#body = add(sway, 'span', 'cfh-disc');
    for (let i = 0; i < LAYERS; i++) add(this.#body, 'i').style.transform = `translateZ(${i - (LAYERS - 1) / 2}px)`;
    // Its front last: where a browser has no depth to give, that is what lies on top
    const [back, face] = ['cfh-tails', 'cfh-heads'].map((side) => {
      const root = add(this.#body, 'span', side);
      root.style.transform = `${side === 'cfh-tails' ? 'rotateY(180deg) ' : ''}translateZ(${(LAYERS + 1) / 2}px)`;
      return root;
    }) as [HTMLElement, HTMLElement];
    this.#face = face;
    this.#glints = [face, back].map((side) => add(side, 'span', 'cfh-glint'));
    const words = add(back, 'span', 'cfh-words');
    if (about) add(words, 'small').textContent = about;
    this.#words = add(words, 'span');
    add(stage, 'span', 'cfh-shadow');
    if (fallen) {
      this.#body.style.transform = lying(0, 0, 0);
      stage.addEventListener('pointerenter', () => {
        this.#drop(16, 1_100);
      });
    } else {
      this.#turn(host.kit.isCalm() ? REST : FAR);
      this.#button = this.#turnable();
    }
    let met = false;
    new IntersectionObserver(
      (entries) => {
        const now = entries.at(-1);
        stage.classList.toggle('cfh-seen', !!now?.isIntersecting);
        // It turns in, or falls, when a visitor sees it, once
        if (met || (now?.intersectionRatio ?? 0) < 0.6) return;
        met = true;
        if (fallen) this.#drop(40, 2_300);
        else this.#turn(REST);
      },
      { threshold: [0, 0.6] },
    ).observe(stage);
  }

  /** The coin it is, and the words on its back. */
  set(coin: Coin, words: string): void {
    this.#host.kit.write(this.#words, words);
    if (this.#slug === coin.slug) return;
    this.#slug = coin.slug;
    this.stage.style.setProperty('--edge', PLAIN);
    // The logo in its large size; where there is none, the one every widget shows, and at last its first letter
    this.#logo(coin, [...new Set([coin.logo?.replace('/small/', '/large/'), coin.logo])]);
    this.#button?.setAttribute('aria-label', `Turn the ${coin.name} coin over`);
  }

  #logo(coin: Coin, [src, ...others]: (string | null | undefined)[]): void {
    const { add } = this.#host.kit;
    this.#face.querySelector('img, b')?.remove();
    if (!src) {
      add(this.#face, 'b').textContent = (Array.from(coin.symbol || coin.name)[0] ?? '').toUpperCase();
      return;
    }
    const picture = add(this.#face, 'img');
    picture.alt = '';
    picture.draggable = false;
    // Asked for so that its colours may be read
    picture.crossOrigin = 'anonymous';
    picture.onerror = () => {
      if (picture.isConnected) this.#logo(coin, others);
    };
    picture.onload = () => {
      if (picture.isConnected) this.stage.style.setProperty('--edge', edgeOf(picture));
    };
    picture.src = src;
  }

  #turn(angle: number): void {
    this.#angle = angle;
    this.#body.style.transform = `rotateY(${angle.toFixed(1)}deg)`;
  }

  #turnable(): HTMLButtonElement {
    const { stage } = this;
    const button = this.#host.kit.add(stage, 'button', 'cfh-turn');
    button.type = 'button';
    button.addEventListener('pointerdown', (event) => {
      this.#held = event.clientX;
      this.#turned = 0;
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove', (event) => {
      if (this.#held === null) return;
      const by = event.clientX - this.#held;
      this.#held = event.clientX;
      this.#turned += Math.abs(by);
      stage.classList.add('cfh-grabbed');
      this.#turn(this.#angle + by * 0.9);
    });
    const letGo = (): void => {
      this.#held = null;
      stage.classList.remove('cfh-grabbed');
      // After a turn it settles on the side it shows; a press alone turns it over (the click below)
      if (this.#turned >= 4) this.#turn(Math.round((this.#angle - REST) / 180) * 180 + REST);
    };
    button.addEventListener('pointerup', letGo);
    button.addEventListener('pointercancel', letGo);
    button.addEventListener('click', ({ detail }) => {
      // A key's click always counts, whatever a finger did before it
      if (detail && this.#turned >= 4) return;
      this.#turn(this.#angle + 180);
      if (!this.#host.kit.isCalm()) for (const glint of this.#glints) glint.animate({ transform: ['translateX(-150%)', 'translateX(250%)'] }, 950);
    });
    return button;
  }

  /** It drops and wobbles as a coin does, then lies still. */
  #drop(from: number, time: number): void {
    if (this.#fall?.playState === 'running' || this.#host.kit.isCalm()) return;
    const steps = Array.from({ length: 73 }, (_, i) => i / 72);
    const transform = steps.map((at) => lying(from * (1 - at) ** 1.7, 620 * at + 900 * at * at, from * 0.8 * Math.max(0, 1 - at * 4) ** 2));
    this.#fall = this.#body.animate({ transform }, time);
  }
}

/** A coin on its side: how far its edge still stands up, where round it does, and how high it is above the ground. */
const lying = (wobble: number, round: number, lift: number): string =>
  `translateY(${(22 - lift).toFixed(1)}%) rotateX(66deg) rotateZ(${round.toFixed(1)}deg) rotateX(${wobble.toFixed(2)}deg) rotateZ(${(-round - 14).toFixed(1)}deg)`;

/** "+5.95%", with a true minus. */
const signed = (host: Host, coin: Coin, decimals = 2): string => host.kit.changeOf(coin.change, decimals)?.text ?? '';

/** The day's biggest rise beside the day's biggest fall. */
class Movers implements Drawing {
  readonly #host: Host;
  readonly #halves: { root: HTMLElement; disc: Disc; name: HTMLElement; change: HTMLElement }[];

  constructor(host: Host) {
    this.#host = host;
    const { add } = host.kit;
    host.card.setAttribute('aria-label', "Today's biggest rise and fall");
    const day = add(host.main, 'div', 'cfh-day');
    this.#halves = [false, true].map((fallen) => {
      const root = add(day, 'div', 'cfh-half');
      const disc = new Disc(host, root, fallen);
      const words = add(root, 'p', 'cfh-about');
      add(words, 'small').textContent = `Biggest ${fallen ? 'fall' : 'rise'} today`;
      return { root, disc, name: add(words, 'b'), change: add(words, 'strong', `cfh-${fallen ? 'down' : 'up'}`) };
    });
    add(host.main, 'p', 'cfh-hint').textContent = 'Among the 100 largest coins';
  }

  paint(coins: Coin[] | null): void {
    if (!coins) return;
    const { write } = this.#host.kit;
    // On a day when none of them rose, or none fell, that half stays empty
    this.#halves.forEach(({ root, disc, name, change }, i) => {
      const coin = coins.find((each) => (i ? (each.change ?? 0) < 0 : (each.change ?? 0) > 0));
      root.classList.toggle('cfh-nobody', !coin);
      if (!coin) return;
      disc.set(coin, signed(this.#host, coin, 1));
      write(name, coin.name);
      name.title = coin.name;
      write(change, signed(this.#host, coin));
    });
  }

  fit(): void {
    // Its styles do it all
  }
}

/** One coin's price beside the coin itself. */
class Spinning implements Drawing {
  readonly #host: Host;
  readonly #disc: Disc;
  readonly #title: HTMLElement;
  readonly #symbol: HTMLElement;
  readonly #price: InstanceType<Host['kit']['Price']>;
  readonly #moved: InstanceType<Host['kit']['Moved']>;
  readonly #say: InstanceType<Host['kit']['Say']>;

  constructor(host: Host) {
    this.#host = host;
    const { add, Moved, Price, Say } = host.kit;
    this.#disc = new Disc(host, host.main, false, '24 hours');
    const beside = add(host.main, 'div', 'cfh-beside');
    const name = add(beside, 'p', 'cfh-whose');
    this.#title = add(name, 'b', 'cfh-title');
    this.#symbol = add(name, 'span', 'cfh-sym');
    this.#price = new Price(beside, 'cfh-fig', { split: true, lengths: [11, 15] });
    this.#moved = new Moved(beside, '24h');
    this.#say = new Say(beside);
  }

  paint(coins: Coin[] | null, again: boolean): void {
    const coin = coins?.[0];
    if (!coin) return;
    const host = this.#host;
    const { write, changeOf, dayLine } = host.kit;
    host.card.setAttribute('aria-label', `${coin.name} price`);
    this.#disc.set(coin, signed(host, coin, 1));
    write(this.#title, coin.name);
    this.#title.title = coin.name;
    write(this.#symbol, coin.symbol);
    this.#symbol.hidden = host.hides('symbol');
    this.#price.set(coin, host.whole(), again);
    this.#moved.root.hidden = host.hides('change');
    this.#moved.set(changeOf(coin.change));
    this.#say.root.hidden = host.hides('sentence');
    this.#say.set(dayLine(coin));
  }

  fit(afresh: boolean): void {
    this.#say.fit(afresh);
  }
}

const draw: Draw = (host) => {
  host.style(coinCss());
  return host.card.classList.contains('cfh-movers') ? new Movers(host) : new Spinning(host);
};
(document.currentScript as Carrier).draw = draw;
