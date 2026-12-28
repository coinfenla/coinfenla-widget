/**
 * The page's look: a widget takes the page's own font by itself, and here its colours. The text colour comes from the
 * page, and every other tone is mixed from it and from what the widget stands on, each as pale as it may be and still be
 * read: at least 4.6 to 1, whatever the page. What a page sets itself (--coinfenla-ink and the others, README) always wins.
 */

type Rgb = readonly [number, number, number];
type Rgba = readonly [...Rgb, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** What a dark page is taken for when only its text says that it is dark. */
const NIGHT: Rgb = [18, 18, 22];
/** The least contrast of any text, and of the text colour itself. */
const LEAST = 4.6;
const INK = 7;
/** Under this, the text can't be read on what was found behind it, so something else must stand there: a picture beside it. */
const LOST = 1.5;
/** A page lighter than this gets the light page's green and red. */
const LIGHT = 0.35;

const UP: [light: Rgb, dark: Rgb] = [[7, 117, 86], [63, 211, 157]];
const DOWN: [light: Rgb, dark: Rgb] = [[192, 50, 28], [255, 139, 109]];

function luminance([r, g, b]: Rgb): number {
  const part = (value: number): number => (value <= 10.0164 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
}

export function contrast(one: Rgb, other: Rgb): number {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** `share` of the way from one colour to another. */
function mix(from: Rgb, to: Rgb, share: number): Rgb {
  const part = (i: 0 | 1 | 2): number => Math.round(from[i] + (to[i] - from[i]) * share);
  return [part(0), part(1), part(2)];
}

/** The colour, moved towards black or white until it reads at `least` on the ground. */
function strong(colour: Rgb, ground: Rgb, least: number): Rgb {
  const end = luminance(ground) > LIGHT ? BLACK : WHITE;
  let now = colour;
  for (let share = 0.04; contrast(now, ground) < least && share <= 1; share += 0.04) now = mix(colour, end, share);
  return now;
}

/**
 * A computed colour's parts. Browsers write rgb() and rgba() for most, and the newer kinds (oklch, lab, color) as they
 * are: those go through `convert`, which has the browser write them as color(srgb …).
 */
function read(colour: string, convert: (colour: string) => string): Rgba {
  // Nothing is said of a page inside a hidden frame: as good as no colour.
  if (!colour) return [0, 0, 0, 0];
  const written = colour.startsWith('rgb') ? colour : convert(colour);
  const [r = 0, g = 0, b = 0, alpha = 1] = (written.replace(/^[^(]*\((srgb )?/, '').replace(/none/g, '0').match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
  const scale = written.startsWith('rgb') ? 1 : 255;
  const part = (value: number): number => Math.min(255, Math.max(0, value * scale));
  return [part(r), part(g), part(b), alpha];
}

/** The element around this one as it is drawn: through a slot, and out of a shadow root. */
const around = (element: Element): Element | null =>
  element.assignedSlot ?? element.parentElement ?? ((element.getRootNode() as Partial<ShadowRoot>).host ?? null);

/**
 * What stands behind the element: the backgrounds around it laid over each other down to the first solid one, or the bare
 * page's own. Null when a picture or a gradient stands there without a colour behind it.
 */
function groundOf(element: Element, parts: (colour: string) => Rgba): Rgb | null {
  const layers: Rgba[] = [];
  let ground: Rgb | null = null;
  for (let at = around(element); at && !ground; at = around(at)) {
    const style = getComputedStyle(at);
    const layer = parts(style.backgroundColor);
    if (layer[3] >= 0.98) ground = [layer[0], layer[1], layer[2]];
    else if (style.backgroundImage.includes('(')) return null;
    else if (layer[3] > 0) layers.push(layer);
  }
  if (!ground) {
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    const dark = scheme.includes('dark') && (!scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches);
    ground = dark ? NIGHT : WHITE;
  }
  return layers.reduceRight<Rgb>((below, [r, g, b, alpha]) => mix(below, [r, g, b], alpha), ground);
}

const css = (colour: Rgb, alpha = 1): string => `rgb(${colour.map(Math.round).join(' ')}${alpha < 1 ? ` / ${alpha}` : ''})`;

/** A widget's tones, in the order the two functions below give them. */
export const TONES = ['ink', 'muted', 'line', 'surface-2', 'rail', 'up', 'down'];

/** The tones a widget draws with, as declarations for its own sheet, the page's own first, and whether it gave the widget a surface. */
export interface Look {
  tones: string;
  surface: boolean;
  /** The font the page gives it, by its name. */
  font: string;
}

/**
 * What the browsers call the font of a page that names none. A site builder's embed box (Google Sites, Wix) is such a page, in a
 * frame of its own: there is no site's font to take there, and the system's reads better than an old book's.
 */
const PLAIN = /^["']?(times( new roman)?|serif|-webkit-standard)["']?$/i;

/** Works out the look of a widget where it stands now. `convert`: see read. */
export function lookOf(host: HTMLElement, convert: (colour: string) => string): Look {
  const parts = (colour: string): Rgba => read(colour, convert);
  const own = getComputedStyle(host);
  const set = (name: string): Rgb | null => {
    const colour = own.getPropertyValue(`--coinfenla-${name}`).trim();
    if (!colour) return null;
    const [r, g, b] = parts(colour);
    return [r, g, b];
  };
  const [r, g, b] = parts(own.color);
  const surface = set('surface');
  const ink = set('ink');
  const text = ink ?? ([r, g, b] as const);
  const found = surface ?? groundOf(host, parts);
  const tones = found && (surface ?? contrast(text, found) >= LOST) ? onGround(text, found, !!ink) : onPicture(text);
  const font = self !== top && PLAIN.test(own.fontFamily) ? ';--cfh-font:system-ui,sans-serif' : '';
  return { tones: TONES.map((name, i) => `--cfh-${name}:var(--coinfenla-${name},${tones[i] ?? ''})`).join(';') + font, surface: !!surface, font: own.fontFamily };
}

/** Every tone as pale as it may be and still be read on the ground. */
function onGround(text: Rgb, ground: Rgb, chosen: boolean): string[] {
  const ink = chosen ? text : strong(text, ground, INK);
  const dark = luminance(ground) < LIGHT ? 1 : 0;
  const soft = mix(ink, ground, 0.94);
  let quiet = 0.45;
  while (quiet > 0 && contrast(mix(ink, ground, quiet), soft) < LEAST) quiet -= 0.03;
  return [
    css(ink),
    css(mix(ink, ground, Math.max(0, quiet))),
    css(mix(ink, ground, 0.84)),
    css(soft),
    css(mix(ink, ground, 0.2)),
    css(strong(UP[dark], ground, LEAST)),
    css(strong(DOWN[dark], ground, LEAST)),
  ];
}

/**
 * On a picture or a gradient nobody can say what stands behind a letter. The page chose its text for it, so the text stays as
 * it is, the quieter tones let the picture through, and the green and the red keep only a tint: the arrow and the sign say it.
 */
function onPicture(text: Rgb): string[] {
  const dark = luminance(text) > LIGHT ? 1 : 0;
  return [css(text), css(text, 0.82), css(text, 0.28), css(text, 0.12), css(text, 0.85), css(mix(UP[dark], text, 0.6)), css(mix(DOWN[dark], text, 0.6))];
}

/*
 * A page can look otherwise from one moment to the next. Its style sheet or its font comes after the widget, whose script is
 * often there first; or it changes its theme, by a class or an attribute on its root or its body, and lets the colours run
 * over a moment. Every widget looks again at once, and once more when that is over.
 */
const lookers = new Set<(fonts: boolean) => void>();
const AGAIN = [60, 500];
let pending = 0;
let missed = false;
/** A font has come since the last look. */
let fonts = false;

function lookAgain(): void {
  // A change while the last one is still looked at gets its own looks after that, so a page that changes something on its
  // root at every step of a scroll costs two looks each half second and no more.
  missed = pending > 0;
  if (missed) return;
  pending = AGAIN.length;
  for (const wait of AGAIN) {
    setTimeout(() => {
      pending--;
      for (const look of lookers) look(fonts);
      fonts &&= pending > 0;
      if (!pending && missed) lookAgain();
    }, wait);
  }
}

let watching: MutationObserver | undefined;

/** Calls `look` whenever the page may look otherwise (`fonts`: or its letters be wider), until the returned function is called. */
export function onChange(look: (fonts: boolean) => void): () => void {
  if (!watching) {
    watching = new MutationObserver(lookAgain);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', lookAgain);
    // Safari says that a font begins to load, never that it has come (loadingdone). Its promise says it, as everyone's does.
    const coming = (): void => {
      void document.fonts.ready.then(() => {
        fonts = true;
        lookAgain();
      });
    };
    document.fonts.addEventListener('loading', coming);
    if (document.fonts.status === 'loading') coming();
    // A style sheet's load event doesn't bubble, but it can be caught on its way down.
    document.addEventListener('load', ({ target }) => {
      if (target instanceof HTMLLinkElement || target instanceof HTMLStyleElement) lookAgain();
    }, true);
  }
  // Again for each widget: a site that moves between its pages by itself may have put in a new body.
  for (const root of [document.documentElement, document.body]) watching.observe(root, { attributes: true });
  lookers.add(look);
  return () => {
    lookers.delete(look);
  };
}
