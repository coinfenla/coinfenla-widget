/**
 * What every CoinFenla widget shares: the attributes currency, hide, box, width and api, the states (loading, data, error),
 * the refresh while on screen, the backoff, the US-dollar fallback, the page's look, and the credit with its one link.
 * Each element fills `main` and says which coins it wants.
 */
import { fail, getCoins, HOST, MOST, SITE, SLUG, type Ask, type Coin, type Failure, type Want } from './api';
import { Credit } from './credit';
import { ownCurrency } from './format';
import { drawingOf, isRefused, kit, type Drawing, type File } from './late';
import { lookOf, onChange } from './look';
import { add, write } from './parts';
import { styleSheet } from './styles';
import { emptyWords, failureWords } from './words';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const STALE = 10 * MINUTE;
/** Prices older than this say how old they are: a busy address may get a cached answer, up to 5 minutes old. */
const AGED = 3 * MINUTE;
/** Under this price nothing is lost without cents. */
const WHOLE = 100;

/** One IntersectionObserver for every widget, so widgets that come on screen together ask in the same tick. */
let observer: IntersectionObserver | undefined;
const watchers = new Map<Element, (visible: boolean) => void>();
/** A widget asks for its prices a little before a visitor scrolls to it. */
const AHEAD = '300px';

/**
 * The page's refresh clock: every widget showing prices refreshes on its beat (60 s plus one jitter of up
 * to 10 s for the whole page), so their calls merge. A widget that fails leaves it for its own backoff.
 */
const onBeat = new Set<() => void>();
let clock = 0;

function join(listener: () => void): void {
  onBeat.add(listener);
  if (clock) return;
  const period = MINUTE + Math.random() * 10_000;
  const beat = (): void => {
    clock = window.setTimeout(beat, period);
    for (const each of [...onBeat]) each();
  };
  clock = window.setTimeout(beat, period);
}

function leave(listener: () => void): void {
  onBeat.delete(listener);
  if (!onBeat.size) {
    clearTimeout(clock);
    clock = 0;
  }
}

/** The newest time among the coins' prices, on the browser's clock; 0 when none has one. */
const newest = (coins: Coin[] | null): number => Math.max(0, ...(coins ?? []).map((coin) => coin.updatedAt ?? 0));

/** A list attribute: trimmed, lower case, no repeats, no blanks. */
const words = (value: string | null): string[] => [...new Set((value ?? '').split(',').map((word) => word.trim().toLowerCase()))].filter(Boolean);

/**
 * An element must have no property of an attribute's name: Vue, React and others set such a property in place of the attribute.
 */
export abstract class Widget extends HTMLElement {
  static observedAttributes = ['api', 'box', 'currency', 'hide', 'width'];

  protected readonly card: HTMLDivElement;
  protected readonly main: HTMLDivElement;
  readonly #plain: string;
  readonly #one: boolean;
  readonly #least: number;
  readonly #probe: HTMLSpanElement;
  readonly #status: HTMLParagraphElement;
  readonly #foot: HTMLParagraphElement;
  /** The foot's left side: how old the prices are, or that they are in US dollars. */
  readonly #note: HTMLSpanElement;
  readonly #credit: Credit;
  /**
   * This widget's own sheet, beside the shared one: its width, its colours and a subclass's rules (the tape's speed), so
   * the host's styles are never touched and no inline style is written (a strict CSP refuses those).
   */
  readonly #own = new CSSStyleSheet();
  readonly #rules = { width: '', look: '', kind: '' };
  /**
   * Fits the widget when its size has changed, and after a paint (#refit): the browser calls it once it has laid the page out and
   * before it draws, for every widget at once, so that measuring costs no layout of its own.
   */
  readonly #sizes = new ResizeObserver(() => {
    this.#fit(false);
  });
  readonly #root: ShadowRoot;
  readonly #frame: HTMLDivElement;
  /** The page's font, as it was last fitted for. */
  #font = '';

  #live = false;
  #key = '';
  #generation = 0;
  #busy = false;
  #inView = false;
  #timer = 0;
  #due = 0;
  #failures = 0;
  #coins: Coin[] | null = null;
  #failure: Failure | null = null;
  /** What the last paint showed prices for: the settings and the prices' currency; '' when it showed none. */
  #shown = '';
  #receivedAt = 0;
  /** The currency asked for while its rate is unavailable and prices are shown in USD instead. */
  #usdFor = '';
  #usdUntil = 0;
  /** The class of the kind's own drawing while the widget has one or waits for it, and the drawing once its file is there. */
  #kind = '';
  #drawing: Drawing | null = null;
  #fetching = false;
  /** Whether the page gives the widget a surface (--coinfenla-surface). */
  #surface = false;
  #forget: () => void = () => undefined;

  /** `kind`: the card's own class; `one`: a widget of a single coin; `least`: the narrowest it gets. */
  constructor(kind: string, one: boolean, least: number) {
    super();
    this.#plain = kind;
    this.#one = one;
    this.#least = least;
    const root = (this.#root = this.attachShadow({ mode: 'open', slotAssignment: 'manual' }));
    root.adoptedStyleSheets = [styleSheet(), this.#own];
    const frame = (this.#frame = add(add(root, 'div', 'cfh-fit'), 'div', 'cfh-frame'));
    this.#probe = add(frame, 'span', 'cfh-probe');
    this.#probe.hidden = true;
    const card = (this.card = add(frame, 'div', `cfh-card ${kind}`));
    card.setAttribute('role', 'group');
    // English text, read as English and laid out left to right on any host page.
    card.lang = 'en';
    card.dir = 'ltr';
    this.main = add(card, 'div', 'cfh-main');
    this.#status = add(card, 'p', 'cfh-status');
    this.#status.setAttribute('role', 'status');
    this.#foot = add(card, 'p', 'cfh-foot');
    this.#note = add(this.#foot, 'span', 'cfh-note');
    this.#credit = new Credit(this, this.#foot, () => {
      this.#feet();
    });
    this.#refit();
  }

  /** What to ask for. By default the coin attribute's slug; nothing when it is missing. */
  protected wants(): Want[] {
    const coin = this.slug();
    return coin ? [coin] : [];
  }
  /** What to ask of each coin beside its price: nothing, unless the widget shows more. */
  protected asks(): Pick<Ask, 'week' | 'detail'> {
    return { week: false, detail: false };
  }
  /**
   * Shows the coins, or the empty shape of the widget (null: loading, or an error the base words). `again`: the last paint
   * showed prices for the same settings in the same currency, so this is a refresh of them.
   */
  protected abstract paint(coins: Coin[] | null, again: boolean): void;
  /**
   * Fits what depends on the widget's width and font: after every change of its size and after every paint. `afresh`: the font is
   * another one, so what was measured before no longer counts.
   */
  protected fit(_afresh = false): void {
    // Nothing, for a widget whose styles do it all.
  }

  /** The kind's own drawing, in a file of its own (src/late.ts), and its card's class; none for a widget that draws itself. */
  protected drawnBy(): readonly [file: File, kind: string] | null {
    return null;
  }

  #fit(afresh: boolean): void {
    if (this.#drawing) this.#drawing.fit(afresh);
    else this.fit(afresh);
  }

  /** Has the browser call `fit` before it next draws. */
  #refit(): void {
    this.#sizes.disconnect();
    this.#sizes.observe(this.#frame);
  }

  /** The coin attribute, as a slug is written: trimmed, in lower case. */
  protected slug(): string {
    return (this.getAttribute('coin') ?? '').trim().toLowerCase();
  }

  /** What coins, show or top asks for: the slugs, or a list by rank of 1 to 20 coins (`count` when none is given). */
  protected list(count: number): Want[] {
    const slugs = words(this.getAttribute('coins')).slice(0, MOST);
    if (slugs.length) return slugs;
    const show = this.choice('show', ['gainers', 'losers']);
    const n = Math.round(Number(this.getAttribute('top')));
    return [{ show: show || 'top', count: n >= 1 ? Math.min(MOST, n) : count }];
  }

  /** An attribute that has a few values: the one it names, in any case, else ''. */
  protected choice<T extends string>(name: string, values: readonly T[]): T | '' {
    const value = (this.getAttribute(name) ?? '').trim().toLowerCase();
    return values.find((each) => each === value) ?? '';
  }

  /** The currency to show, upper case: the attribute's, the visitor's own for "auto", USD when there is none. */
  protected money(): string {
    const asked = (this.getAttribute('currency') ?? '').trim().toUpperCase();
    return asked === 'AUTO' ? ownCurrency() : asked || 'USD';
  }

  /** Where the prices come from. api="…" is for development and tests; a browser fetches from a web address only, whatever stands there. */
  protected base(): string {
    return encodeURI(this.getAttribute('api') ?? HOST);
  }

  /** Whether hide="…" names the part. */
  protected hides(part: string): boolean {
    return words(this.getAttribute('hide')).includes(part);
  }

  /** From which size prices have no cents. */
  protected whole(): number {
    return this.hides('cents') ? WHOLE : Infinity;
  }

  connectedCallback(): void {
    this.#live = true;
    this.#credit.connect();
    // Right before the first frame: that one waits for the page's style sheets, the script doesn't.
    requestAnimationFrame(() => {
      this.#look(false);
    });
    this.#forget = onChange(this.#look);
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) watchers.get(entry.target)?.(entry.isIntersecting);
      },
      { rootMargin: AHEAD },
    );
    watchers.set(this, (visible) => {
      this.#inView = visible;
      this.seen(visible);
      this.#tick();
    });
    observer.observe(this);
    document.addEventListener('visibilitychange', this.#onVisibility);
    // Moved within the page: keep what it shows. New coins, currency or API: start again.
    if (this.#key === this.#settings()) this.#tick();
    else this.#restart();
  }

  disconnectedCallback(): void {
    this.#live = false;
    this.#inView = false;
    this.seen(false);
    this.#forget();
    this.#credit.disconnect();
    watchers.delete(this);
    observer?.unobserve(this);
    // Off the page clock; back on the page, it refreshes once its prices are a minute old.
    leave(this.#onBeat);
    if (this.#due === Infinity) this.#due = this.#receivedAt + MINUTE;
    document.removeEventListener('visibilitychange', this.#onVisibility);
    clearTimeout(this.#timer);
    this.#generation++;
    this.#busy = false;
  }

  /** The widget came on screen or left it, for a subclass that moves. */
  protected seen(_visible: boolean): void {
    // Nothing, for a widget that stands still.
  }

  attributeChangedCallback(name: string, before: string | null, after: string | null): void {
    if (before === after) return;
    if (name === 'width') {
      // A number of CSS pixels, never below the least; anything else, or 0, fills the container.
      const width = Math.round(Number(after));
      this.#style('width', width > 0 && width < 1e5 ? `:host{max-width:${Math.max(this.#least, width)}px}` : '');
    }
    if (!this.#live) return;
    // Other coins or another currency start again; the rest only changes the look of what is there.
    if (this.#key !== this.#settings()) this.#restart();
    else this.#render();
    if (this.#inView) void this.#draw();
  }

  /** Rules of a subclass's own, in this widget's sheet. */
  protected ownRules(css: string): void {
    this.#style('kind', css);
  }

  #style(part: 'width' | 'look' | 'kind', css: string): void {
    if (this.#rules[part] === css) return;
    this.#rules[part] = css;
    this.#own.replaceSync(Object.values(this.#rules).join(''));
  }

  /** Takes the page's look as it is now. `fonts`: a font has come, so letters may be wider than they were. */
  readonly #look = (fonts: boolean): void => {
    const { tones, surface, font } = lookOf(this, (colour) => {
      // The shared sheet's first rule is the probe's: the browser reads the colour as it reads the page's.
      (styleSheet().cssRules[0] as CSSStyleRule).style.setProperty('color', `color-mix(in srgb,${colour},${colour})`);
      return getComputedStyle(this.#probe).color;
    });
    this.#surface = surface;
    this.#boxed();
    this.#style('look', `.cfh-card{${tones}}`);
    if (fonts || font !== this.#font) {
      this.#font = font;
      this.#fit(true);
    }
  };

  #boxed(): void {
    const box = this.choice('box', ['outline', 'filled']);
    this.card.classList.toggle('cfh-box', !!box || this.#surface);
    this.card.classList.toggle('cfh-outline', box === 'outline');
    this.card.classList.toggle('cfh-filled', box === 'filled');
  }

  readonly #onVisibility = (): void => {
    this.#tick();
  };

  readonly #onBeat = (): void => {
    this.#due = 0;
    // Each beat says how old the prices are now, and sees the page's colours, also off screen or in a hidden tab.
    this.#look(false);
    this.#age();
    this.#tick();
  };

  #ask(currency: string): Ask {
    return { base: this.base(), currency, ...this.asks() };
  }

  /** What the prices depend on, as the attributes say now. */
  #settings(): string {
    return JSON.stringify([this.#ask(this.money()), this.wants()]);
  }

  #restart(): void {
    this.#key = this.#settings();
    this.#generation++;
    this.#busy = false;
    this.#coins = null;
    this.#failure = null;
    this.#failures = 0;
    this.#due = 0;
    this.#usdFor = '';
    this.#usdUntil = 0;
    this.#render();
    this.#tick();
  }

  /** Fetches when due, but only while connected, on screen and in a visible tab; otherwise waits. */
  #tick(): void {
    clearTimeout(this.#timer);
    if (!this.#live || this.#busy || !this.#inView || document.hidden) return;
    // Due now, at a time of its own (a retry), or on the page clock's next beat (Infinity).
    const wait = this.#due - performance.now();
    if (wait <= 0) {
      void this.#load();
    } else if (wait < Infinity) {
      this.#timer = window.setTimeout(() => {
        this.#tick();
      }, wait);
    }
  }

  #fails(failure: Failure): void {
    this.#coins = null;
    this.#failure = failure;
    this.#render();
  }

  async #load(): Promise<void> {
    const asked = this.wants();
    // Only well-formed slugs are asked for: a list leaves the others out, a single coin says so.
    const wants = asked.filter((want) => typeof want !== 'string' || SLUG.test(want));
    if (!wants.length) {
      this.#fails(
        asked.length
          ? fail('invalid_coin', "That isn't a coin name. Use the end of the coin's page address, such as bitcoin.")
          : fail('no_coin', 'Add a coin, for example coin="bitcoin".'),
      );
      return;
    }
    void this.#draw();
    const currency = this.money();
    const generation = this.#generation;
    const usd = currency !== 'USD' && performance.now() < this.#usdUntil;
    this.#busy = true;
    const answer = await getCoins(this.#ask(usd ? 'USD' : currency), wants);
    if (generation !== this.#generation) return;
    this.#busy = false;
    const now = performance.now();

    if (answer.ok) {
      this.#coins = answer.coins;
      this.#failure = null;
      this.#receivedAt = now;
      this.#failures = 0;
      this.#usdFor = usd ? currency : '';
      this.#due = Infinity;
      join(this.#onBeat);
      this.#render();
      return;
    }
    leave(this.#onBeat);
    if (answer.code === 'rate_unavailable' && !usd && currency !== 'USD') {
      // No rate for this currency: show US-dollar prices, labelled, and ask for the currency again later.
      this.#usdUntil = now + (answer.retryAfter ?? 600) * 1000;
      this.#due = now;
    } else {
      this.#failures++;
      const backoff = Math.min(5 * MINUTE, 10_000 * 3 ** (this.#failures - 1) * (1 + Math.random() / 2));
      this.#due = now + (answer.retryAfter ? answer.retryAfter * 1000 : backoff);
      // A failed refresh keeps the last good prices until they are 10 minutes old, and says how old they are.
      if (!this.#coins || this.#ageAt(now) > STALE) this.#fails(answer);
      else this.#age();
    }
    this.#tick();
  }

  /** How old the shown prices are: from the newest updatedAt, but never less than the time since they arrived. */
  #ageAt(now: number): number {
    const since = now - this.#receivedAt;
    const last = newest(this.#coins);
    return last ? Math.max(since, Date.now() - last) : since;
  }

  /** The foot's left side: "Updated 4 min ago" once the newest price is over 3 minutes old, or whose rate is missing. */
  #age(): void {
    const last = newest(this.#coins);
    const age = last ? Date.now() - last : 0;
    const old = age > AGED ? `Updated ${age < HOUR ? `${Math.floor(age / MINUTE)} min` : `${Math.floor(age / HOUR)} h`} ago` : '';
    const dollars = this.#coins && this.#usdFor ? 'In US dollars' : '';
    write(this.#note, [dollars, old].filter(Boolean).join(' · '));
    this.#note.hidden = !this.#note.textContent;
    this.#feet();
  }

  /** The foot takes room only while something stands in it: a page with several widgets has one credit. */
  #feet(): void {
    this.#foot.hidden = this.#note.hidden && !this.#credit.shown;
    this.card.classList.toggle('cfh-alone', this.#foot.hidden);
  }

  /** Has the kind's own drawing come, if it isn't there yet; as long as it can't be had, the widget is the plain one. */
  async #draw(): Promise<void> {
    const [file, kind] = this.drawnBy() ?? [];
    if (!file || this.#drawing || this.#fetching) return;
    this.#fetching = true;
    const draw = await drawingOf(file);
    this.#fetching = false;
    // Its form may have been changed meanwhile
    if (kind !== this.drawnBy()?.[1]) return;
    if (draw) {
      this.#dress(kind);
      this.card.classList.remove(this.#plain);
      this.main.replaceChildren();
      this.#drawing = draw({
        kit,
        card: this.card,
        main: this.main,
        style: (sheet) => {
          if (this.#root.adoptedStyleSheets.at(-1) !== sheet) this.#root.adoptedStyleSheets = [styleSheet(), this.#own, sheet];
        },
        choice: (name, values) => this.choice(name, values),
        hides: (part) => this.hides(part),
        whole: () => this.whole(),
        base: () => this.base(),
      });
    }
    this.#render();
  }

  /** The card of a kind with its own drawing ('' for the plain one), from the beginning. */
  #dress(kind = ''): void {
    if (kind === this.#kind) return;
    this.#kind = kind;
    this.card.className = `cfh-card ${this.#plain}${kind && ` cfh-late ${kind}`}`;
    if (this.#drawing) this.main.replaceChildren();
    this.#drawing = null;
  }

  /** Shows the coins, loading (neither coins nor a failure) or the error. */
  #render(): void {
    const own = this.drawnBy();
    this.#dress(own && (this.#drawing || !isRefused(own[0])) ? own[1] : '');
    // Until its drawing is there, a widget that has one says that it loads.
    const coins = this.#kind && !this.#drawing ? null : this.#coins;
    const failure = this.#failure;
    const [first] = this.wants();
    const none = coins && !coins.length && typeof first === 'object' ? first.show : 'top';
    this.card.dataset.state = coins ? (none === 'top' ? 'data' : 'none') : failure ? 'error' : 'loading';
    this.#boxed();
    // Written only when it changes: the status region never announces a refresh.
    write(
      this.#status,
      coins ? (none === 'top' ? '' : emptyWords(none)) : failure ? failureWords(failure, this.#one) : `Loading price${this.#one ? '' : 's'}…`,
    );
    this.#age();
    const coin = this.slug();
    this.#credit.to(`${SITE}/${this.#one && SLUG.test(coin) && failure?.code !== 'unknown_coin' ? `price/${coin}` : ''}`);
    // A refresh of the prices shown, not a first paint, another currency (the US-dollar fallback) or other settings.
    const shown = coins?.length ? `${this.#key} ${coins[0]?.currency ?? ''}` : '';
    const again = !!shown && shown === this.#shown;
    this.#shown = shown;
    if (this.#drawing) this.#drawing.paint(coins, again);
    else this.paint(coins, again);
    this.#refit();
  }
}
