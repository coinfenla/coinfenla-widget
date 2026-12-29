/**
 * The coins in 3D, in a file of their own: <coinfenla-movers>, where the coin that rose the most today stands and the one that fell the
 * most has fallen over, and <coinfenla-price size="coin">, a coin that turns over for the day's change. Real coins and nothing else: no
 * library, a stack of flat discs the browser turns. They move only while they are on screen, and stand still for visitors who ask for
 * less motion. The words beside them say everything the coins do.
 */
import type { Coin } from './api';
import { coinCss } from './coin-styles';
import type { Draw, Drawing, Host } from './late';

/** The discs a coin's edge is made of, a pixel apart. */
const LAYERS = 15;
/** The edge of a coin whose logo's colour can't be read. */
const PLAIN = '#5b6488';
/** How a coin rests: turned a little, so that its edge shows. */
const REST = -20;

/** Each logo's own colour, by its address: read once. */
const rims = new Map<string, Promise<string>>();

/** The colour of the logo's most colourful parts: the rim of its coin. */
function rimOf(logo: string | null): Promise<string> {
  if (!logo) return Promise.resolve(PLAIN);
  let asked = rims.get(logo);
  if (!asked) {
    asked = new Promise((resolve) => {
      const picture = new Image();
      picture.crossOrigin = 'anonymous';
      picture.onerror = () => {
        resolve(PLAIN);
      };
      picture.onload = () => {
        try {
          const size = 24;
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          if (!context) throw new Error('no canvas');
          context.drawImage(picture, 0, 0, size, size);
          const { data } = context.getImageData(0, 0, size, size);
          const sum = [0, 0, 0];
          let weight = 0;
          for (let i = 0; i < data.length; i += 4) {
            const [red = 0, green = 0, blue = 0, seen = 0] = data.subarray(i, i + 4);
            const colourful = seen < 128 ? 0 : (Math.max(red, green, blue) - Math.min(red, green, blue)) ** 2;
            sum[0] = (sum[0] ?? 0) + red * colourful;
            sum[1] = (sum[1] ?? 0) + green * colourful;
            sum[2] = (sum[2] ?? 0) + blue * colourful;
            weight += colourful;
          }
          // A logo in black and white has no colour of its own
          resolve(weight < size * size * 40 ? PLAIN : `rgb(${sum.map((part) => Math.round(part / weight)).join(' ')})`);
        } catch {
          resolve(PLAIN);
        }
      };
      picture.src = logo;
    });
    rims.set(logo, asked);
  }
  return asked;
}

/** One coin: its stage, its two faces and its edge. */
class Disc {
  readonly stage: HTMLElement;
  readonly #host: Host;
  readonly #body: HTMLElement;
  readonly #face: HTMLElement;
  readonly #back: HTMLElement;
  readonly #glints: HTMLElement[];
  readonly #fallen: boolean;
  #slug = '';
  #frame = 0;
  #angle = 0;
  #aim = 0;
  #held: number | null = null;
  #moved = 0;
  #last = 0;
  #dropped = false;

  constructor(host: Host, parent: Node, fallen: boolean) {
    const { add } = host.kit;
    this.#host = host;
    this.#fallen = fallen;
    // The standing coin is a button: a press turns it over. The fallen one only lies there.
    this.stage = add(parent, fallen ? 'div' : 'button', `cfh-stage${fallen ? ' cfh-fallen' : ''}`);
    if (fallen) this.stage.setAttribute('aria-hidden', 'true');
    else (this.stage as HTMLButtonElement).type = 'button';
    this.#body = add(this.stage, 'span', 'cfh-disc');
    for (let i = 0; i < LAYERS; i++) add(this.#body, 'i').style.transform = `translateZ(${i - (LAYERS - 1) / 2}px)`;
    const side = `translateZ(${(LAYERS + 1) / 2}px)`;
    this.#face = add(this.#body, 'span', 'cfh-heads');
    this.#face.style.transform = side;
    this.#back = add(this.#body, 'span', 'cfh-tails');
    this.#back.style.transform = `rotateY(180deg) ${side}`;
    this.#glints = [this.#face, this.#back].map((face) => add(face, 'span', 'cfh-glint'));
    add(this.stage, 'span', 'cfh-shadow');
    this.#angle = host.kit.isCalm() ? REST : -500;
    if (fallen) {
      this.#lie(0, 0);
      this.stage.addEventListener('pointerenter', () => {
        this.#drop(16, 1_100);
      });
    } else {
      this.#turnable();
      this.#pose();
    }
  }

  /** The coin it is, and what stands on its back. */
  set(coin: Coin, about: string, words: string): void {
    const { add, write } = this.#host.kit;
    if (this.#slug !== coin.slug) {
      this.#slug = coin.slug;
      this.#face.querySelector('img, b')?.remove();
      if (coin.logo) {
        const picture = add(this.#face, 'img');
        picture.alt = '';
        picture.draggable = false;
        picture.addEventListener('error', () => {
          picture.remove();
          add(this.#face, 'b').textContent = coin.symbol.charAt(0);
        });
        picture.src = coin.logo;
      } else {
        add(this.#face, 'b').textContent = coin.symbol.charAt(0);
      }
      const { slug } = coin;
      void rimOf(coin.logo).then((rim) => {
        if (slug === this.#slug) this.stage.style.setProperty('--rim', rim);
      });
      if (!this.#fallen) this.stage.setAttribute('aria-label', `${coin.name} as a coin: turn it over`);
    }
    let text = this.#back.querySelector<HTMLElement>('.cfh-words');
    if (!text) {
      text = add(this.#back, 'span', 'cfh-words');
      if (about) add(text, 'small').textContent = about;
      add(text, 'span');
    }
    const [figure] = [...text.children].slice(-1);
    if (figure) write(figure, words);
  }

  /** On screen it moves; off screen nothing runs. */
  seen(visible: boolean): void {
    cancelAnimationFrame(this.#frame);
    if (!visible) return;
    if (this.#fallen) {
      if (!this.#dropped) this.#drop(40, 2_300);
      this.#dropped = true;
    } else {
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#beat);
    }
  }

  readonly #beat = (now: number): void => {
    const calm = this.#host.kit.isCalm();
    const since = Math.min(40, now - this.#last);
    this.#last = now;
    const aim = this.#aim + REST + (calm ? 0 : Math.sin(now / 1_500) * 17);
    if (this.#held === null) this.#angle += (aim - this.#angle) * (calm ? 1 : Math.min(1, since / 260));
    this.#pose();
    // A coin that stands still for good needs no frames: a press asks for the next one
    if (!calm || this.#held !== null) this.#frame = requestAnimationFrame(this.#beat);
  };

  #pose(): void {
    this.#body.style.transform = `rotateX(7deg) rotateY(${this.#angle.toFixed(2)}deg)`;
    for (const glint of this.#glints) glint.style.backgroundPosition = `${(50 + Math.sin((this.#angle * Math.PI) / 180) * 130).toFixed(1)}% 0`;
  }

  #turnable(): void {
    const { stage } = this;
    const again = (): void => {
      cancelAnimationFrame(this.#frame);
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#beat);
    };
    stage.addEventListener('pointerdown', (event) => {
      this.#held = event.clientX;
      this.#moved = 0;
      stage.setPointerCapture(event.pointerId);
      again();
    });
    stage.addEventListener('pointermove', (event) => {
      if (this.#held === null) return;
      const by = event.clientX - this.#held;
      this.#held = event.clientX;
      this.#moved += Math.abs(by);
      this.#angle += by * 0.9;
    });
    const drop = (): void => {
      if (this.#held === null) return;
      this.#held = null;
      // Let go after a turn, it settles on the side it shows; a press alone turns it over (the click below)
      if (this.#moved >= 4) this.#aim = Math.round((this.#angle - REST) / 180) * 180;
      again();
    };
    stage.addEventListener('pointerup', drop);
    stage.addEventListener('pointercancel', drop);
    stage.addEventListener('click', () => {
      if (this.#moved < 4) this.#aim += 180;
      this.#moved = 0;
      again();
    });
  }

  #lie(wobble: number, round: number, lift = 0): void {
    this.#body.style.transform = `translateY(${(22 - lift).toFixed(1)}%) rotateX(66deg) rotateZ(${round.toFixed(1)}deg) rotateX(${wobble.toFixed(2)}deg) rotateZ(${(-round).toFixed(1)}deg) rotateZ(-14deg)`;
  }

  /** It drops and wobbles as a coin does, then lies still. */
  #drop(from: number, time: number): void {
    if (this.#frame || this.#host.kit.isCalm()) return;
    const begun = performance.now();
    const go = (now: number): void => {
      const at = Math.min(1, (now - begun) / time);
      this.#lie(from * (1 - at) ** 1.7, 620 * at + 900 * at * at, ((32 * from) / 40) * Math.max(0, 1 - at * 4) ** 2);
      this.#frame = at < 1 ? requestAnimationFrame(go) : 0;
    };
    this.#frame = requestAnimationFrame(go);
  }
}

/** "+5.95%", with a true minus. */
const signed = (host: Host, coin: Coin, decimals = 2): string => host.kit.changeOf(coin.change, decimals)?.text ?? '';

/** The day's biggest rise beside the day's biggest fall. */
class Movers implements Drawing {
  readonly #host: Host;
  readonly #halves: { disc: Disc; name: HTMLElement; change: HTMLElement }[];

  constructor(host: Host) {
    this.#host = host;
    const { add } = host.kit;
    host.style(coinCss());
    host.main.replaceChildren();
    const day = add(host.main, 'div', 'cfh-day');
    this.#halves = [false, true].map((fallen) => {
      const half = add(day, 'div', 'cfh-half');
      const disc = new Disc(host, half, fallen);
      const words = add(half, 'p', 'cfh-about');
      add(words, 'small').textContent = `Biggest ${fallen ? 'fall' : 'rise'} today`;
      return { disc, name: add(words, 'b'), change: add(words, 'strong') };
    });
    add(host.main, 'p', 'cfh-hint').textContent = 'Among the 100 largest coins';
  }

  paint(coins: Coin[] | null): void {
    const { write } = this.#host.kit;
    this.#host.card.setAttribute('aria-label', "Today's biggest rise and fall");
    // The answers come in the order they were asked for: the riser, then the faller; on a day without one, that half is empty
    const up = coins?.find((coin) => (coin.change ?? 0) > 0);
    const down = coins?.filter((coin) => (coin.change ?? 0) < 0).at(-1);
    [up, down].forEach((coin, i) => {
      const half = this.#halves[i];
      if (!half) return;
      half.disc.stage.parentElement?.classList.toggle('cfh-nobody', !coin && !!coins);
      if (!coin) return;
      half.disc.set(coin, '', signed(this.#host, coin, 1));
      write(half.name, coin.name);
      half.name.title = coin.name;
      half.change.className = `cfh-${i ? 'down' : 'up'}`;
      write(half.change, signed(this.#host, coin));
    });
  }

  seen(visible: boolean): void {
    for (const { disc } of this.#halves) disc.seen(visible);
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
  readonly #say: HTMLElement;
  #lines: readonly string[] = [];

  constructor(host: Host) {
    this.#host = host;
    const { add, Moved, Price } = host.kit;
    host.style(coinCss());
    host.card.classList.add('cfh-spin');
    host.main.replaceChildren();
    this.#disc = new Disc(host, host.main, false);
    const beside = add(host.main, 'div', 'cfh-beside');
    const name = add(beside, 'p', 'cfh-whose');
    this.#title = add(name, 'b', 'cfh-title');
    this.#symbol = add(name, 'span', 'cfh-sym');
    this.#price = new Price(beside, 'cfh-fig', { split: true, lengths: [9, 13] });
    this.#moved = new Moved(beside, '24h');
    this.#say = add(beside, 'p', 'cfh-say');
  }

  paint(coins: Coin[] | null, again: boolean): void {
    const coin = coins?.[0];
    if (!coin) return;
    const host = this.#host;
    const { write, changeOf, dayLine } = host.kit;
    host.card.setAttribute('aria-label', `${coin.name} price`);
    this.#disc.set(coin, '24 hours', signed(host, coin, 1));
    write(this.#title, coin.name);
    this.#title.title = coin.name;
    write(this.#symbol, coin.symbol);
    this.#symbol.hidden = host.hides('symbol');
    this.#price.set(coin, host.whole(), again);
    this.#moved.root.hidden = host.hides('change');
    this.#moved.set(changeOf(coin.change));
    this.#say.hidden = host.hides('sentence');
    this.#lines = dayLine(coin) ?? [''];
    this.fit();
  }

  /** The longest way to say it that has room. */
  fit(): void {
    const { write } = this.#host.kit;
    const fits = this.#lines.find((words) => {
      write(this.#say, words);
      return this.#say.scrollWidth <= this.#say.clientWidth;
    });
    write(this.#say, fits ?? this.#lines.at(-1) ?? '');
  }

  seen(visible: boolean): void {
    this.#disc.seen(visible);
  }
}

const draw: Draw = (host) => (host.card.classList.contains('cfh-movers') ? new Movers(host) : new Spinning(host));
(customElements.get('coinfenla-movers') as unknown as { hand(file: 'coin', draw: Draw): void } | undefined)?.hand('coin', draw);
