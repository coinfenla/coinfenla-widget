/**
 * The widgets' one stylesheet, adopted by every shadow root (no inline styles, so a strict CSP needs no
 * 'unsafe-inline'). Colours are CoinFenla's light and dark tokens; sizes are in em so the widgets follow
 * the host's text size, but never below 15 px.
 *
 * The --coinfenla-* custom properties are an interface for all of 1.x (README, "Your colours"): a host page sets them
 * on the element in its own CSS, which wins over :host. Their names never change within version 1. The classes
 * inside the shadow root are cfh-*.
 */

/** Light theme. Text tokens are at least 4.5:1 on both surfaces, up and down at least 4.77:1 (test/styles.test.ts). */
export const light = {
  surface: '#ffffff',
  'surface-2': '#fafafc',
  line: '#e8e8ef',
  ink: '#131840',
  'ink-2': '#3b4066',
  muted: '#5e6287',
  accent: '#2c3c9e',
  'accent-soft': '#eceefa',
  up: '#077556',
  down: '#c0321c',
  flat: '#6b6880',
};

/** Dark theme (warm charcoal), the same tokens. */
export const dark: typeof light = {
  surface: '#1a1920',
  'surface-2': '#212028',
  line: '#2f2d37',
  ink: '#f1ece2',
  'ink-2': '#d0c9bb',
  muted: '#a39c8e',
  accent: '#b6b8f7',
  'accent-soft': '#26253a',
  up: '#28ad7b',
  down: '#f37251',
  flat: '#9a98ab',
};

const tokens = (theme: typeof light, scheme: string): string =>
  `${Object.entries(theme)
    .map(([name, value]) => `--coinfenla-${name}:${value}`)
    .join(';')};color-scheme:${scheme}`;

// The build minifies this template (scripts/build.mjs); keep it free of ${} so it stays plain CSS.
const rules = /* css */ `
:host {
  all: initial;
  --coinfenla-radius: 0.8em;
  --coinfenla-font: Inter, system-ui, sans-serif;
  display: block;
  min-width: 200px;
  font-family: var(--coinfenla-font);
  font-size: max(1em, 15px);
  line-height: 1.4;
  color: var(--coinfenla-ink);
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
/* The ticker and the strip fill a flex parent, as they fill a block: the parent's whole width is their flex basis,
   and they give way first (flex-shrink), so the parent's other items keep their size. A width the page sets on
   the element, or width="…", still wins. The price card, the rows and the converter keep their size. */
:host(coinfenla-ticker),
:host(coinfenla-list[layout='strip' i]) {
  width: -webkit-fill-available;
  width: -moz-available;
  width: stretch;
  flex-shrink: 1000;
}
:host([hidden]),
[hidden] {
  display: none !important;
}
.cfh-card {
  container: cfh / inline-size;
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  box-sizing: border-box;
  padding: 0.8em 0.9em 0.35em;
  border: 1px solid var(--coinfenla-line);
  border-radius: var(--coinfenla-radius);
  background: var(--coinfenla-surface);
  overflow-wrap: anywhere;
}
:host([background='transparent' i]) .cfh-card {
  background: transparent;
}
:host([border='none' i]) .cfh-card {
  border-color: transparent;
}
.cfh-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6em;
  min-width: 0;
}
.cfh-status,
.cfh-note,
.cfh-foot,
.cfh-sum,
.cfh-fine,
.cfh-items {
  margin: 0;
}
.cfh-items {
  padding: 0;
  list-style: none;
}
.cfh-status {
  color: var(--coinfenla-ink-2);
}
.cfh-note,
.cfh-fine {
  font-size: 0.83em;
  color: var(--coinfenla-muted);
}

/* One coin's parts */
.cfh-logo {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 1.9em;
  height: 1.9em;
  overflow: hidden;
  border-radius: 50%;
  background: var(--coinfenla-accent-soft);
  color: var(--coinfenla-accent);
  font-size: 0.85em;
  font-weight: 700;
  line-height: 1;
}
.cfh-pic {
  background: none;
}
.cfh-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cfh-id {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.1em 0.4em;
  min-width: 0;
}
.cfh-name {
  font-weight: 600;
}
.cfh-sym {
  font-size: 0.85em;
  font-weight: 600;
  color: var(--coinfenla-muted);
}
/* The corners inside the card follow its radius, in proportion: 0.4em, 0.6em and 0.3em by default. */
.cfh-badge {
  padding: 0 0.45em;
  border: 1px solid var(--coinfenla-line);
  border-radius: calc(var(--coinfenla-radius) * 0.5);
  background: var(--coinfenla-surface-2);
  color: var(--coinfenla-ink-2);
  font-size: 0.8em;
  font-weight: 600;
}
.cfh-val {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.1em 0.6em;
}
.cfh-price {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
/* A refresh that changed the price: its direction's colour for about a second, then back. Colour only, so nothing
   moves or changes size; never announced (it isn't a live region), never with reduced motion (below). */
.cfh-rise {
  animation: cfh-rise 1.2s;
}
.cfh-fall {
  animation: cfh-fall 1.2s;
}
@keyframes cfh-rise {
  0%,
  60% {
    color: var(--coinfenla-up);
  }
}
@keyframes cfh-fall {
  0%,
  60% {
    color: var(--coinfenla-down);
  }
}
.cfh-chg {
  font-size: 0.93em;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--coinfenla-ink-2);
}
.cfh-up {
  color: var(--coinfenla-up);
}
.cfh-down {
  color: var(--coinfenla-down);
}
.cfh-flat {
  color: var(--coinfenla-flat);
}
.cfh-per {
  font-weight: 400;
  color: var(--coinfenla-muted);
}

/* The price card, and the converter's head */
.cfh-coin {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 0.35em 0.55em;
}
.cfh-coin .cfh-val {
  grid-column: 1 / -1;
}
.cfh-one .cfh-price {
  font-size: 1.3em;
  line-height: 1.15;
}
.cfh-chart {
  display: flex;
  align-items: flex-end;
  gap: 0.4em;
}
.cfh-spark {
  display: block;
  flex: 1;
  min-width: 0;
  height: 2.6em;
  overflow: visible;
}
.cfh-line {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5px;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
.cfh-area {
  fill: currentColor;
  fill-opacity: 0.12;
}
.cfh-chart .cfh-per {
  font-size: 0.8em;
}

/* The list: rows, or the strip */
.cfh-item {
  position: relative;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 0.2em 0.6em;
  padding: 0.5em 0;
  border-top: 1px solid var(--coinfenla-line);
}
.cfh-item:first-child {
  border-top: 0;
}
.cfh-item .cfh-val {
  flex-direction: column;
  align-items: flex-end;
  gap: 0;
}
:host([layout='strip' i]) .cfh-items {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.5em, 1fr));
  gap: 0.5em;
}
:host([layout='strip' i]) .cfh-item {
  grid-template-columns: auto 1fr;
  padding: 0.5em 0.6em;
  border: 1px solid var(--coinfenla-line);
  border-radius: calc(var(--coinfenla-radius) * 0.75);
  background: var(--coinfenla-surface-2);
}
/* The strip and the ticker show the symbol only; the name stays for screen readers, in the coin's link. */
:host([layout='strip' i]) .cfh-name,
.cfh-tick .cfh-name {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
:host([layout='strip' i]) .cfh-item .cfh-val {
  grid-column: 1 / -1;
  align-items: flex-start;
}

/* A coin's link in the list and the ticker: its name and symbol, with the whole row as its target (::after). The
   name is underlined on hover and focus, as the credit is, and the focus ring goes round the row. */
.cfh-id:any-link {
  color: inherit;
  text-decoration: none;
}
.cfh-id:any-link::after {
  content: '';
  position: absolute;
  inset: 0 -0.45em;
  border-radius: calc(var(--coinfenla-radius) * 0.5);
}
:host([layout='strip' i]) .cfh-id::after {
  inset: 0;
  border-radius: calc(var(--coinfenla-radius) * 0.75);
}
.cfh-id:any-link:hover :is(.cfh-name, .cfh-sym),
.cfh-id:focus-visible :is(.cfh-name, .cfh-sym) {
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
.cfh-id:focus-visible {
  outline: 0;
}
.cfh-id:focus-visible::after {
  outline: 2px solid var(--coinfenla-accent);
  outline-offset: -2px;
}

/* The ticker */
.cfh-ticker {
  flex-flow: row wrap;
  align-items: center;
  column-gap: 1em;
  padding-top: 0.35em;
}
.cfh-ticker .cfh-main {
  flex: 1 1 18em;
}
.cfh-view {
  overflow: hidden;
  border-radius: calc(var(--coinfenla-radius) * 0.375);
}
.cfh-track {
  display: flex;
  width: max-content;
  animation: cfh-roll 50s linear infinite;
}
.cfh-view:hover .cfh-track,
.cfh-view:focus-within .cfh-track {
  animation-play-state: paused;
}
/* While a coin has the keyboard's focus, the loop stands at its start, so the view can scroll to the coin (ticker.ts). */
.cfh-hold {
  animation: none;
}
.cfh-run {
  display: flex;
}
.cfh-tick {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.4em;
  padding: 0.3em 1em 0.3em 0.4em;
  white-space: nowrap;
}
.cfh-tick .cfh-id,
.cfh-tick .cfh-val {
  flex-wrap: nowrap;
}
/* The coin's target and focus ring, inside its row, so a row in view shows its whole ring: from just before its logo
   to just after its change, not the gap after it. */
.cfh-tick .cfh-id::after {
  inset: 0 0.6em 0 0;
}
@keyframes cfh-roll {
  to {
    transform: translateX(-50%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .cfh-track,
  .cfh-rise,
  .cfh-fall {
    animation: none;
  }
  .cfh-view {
    overflow-x: auto;
  }
  .cfh-run + .cfh-run {
    display: none;
  }
}

/* The converter */
.cfh-conv .cfh-val {
  display: none;
}
.cfh-sum {
  font-size: 1.15em;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.cfh-form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7em, 1fr));
  gap: 0.6em;
}
.cfh-field {
  display: grid;
  gap: 0.25em;
  min-width: 0;
}
.cfh-lab {
  font-size: 0.85em;
  font-weight: 600;
  color: var(--coinfenla-ink-2);
}
.cfh-in {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 2.5em;
  margin: 0;
  padding: 0.3em 0.55em;
  border: 1px solid var(--coinfenla-muted);
  border-radius: calc(var(--coinfenla-radius) * 0.75);
  background: var(--coinfenla-surface);
  color: var(--coinfenla-ink);
  font: inherit;
  font-size: max(1em, 16px);
  font-variant-numeric: tabular-nums;
}

/* The footer: a quiet credit inside the card. A hairline above, the note on the left (how old the prices are),
   "Powered by ▣ CoinFenla" on the right, the name underlined only on hover and focus. */
.cfh-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.75em;
  margin-top: 0.1em;
  border-top: 1px solid var(--coinfenla-line);
  font-size: 0.78em;
  color: var(--coinfenla-muted);
}
.cfh-ticker .cfh-foot {
  margin-top: 0;
  border-top: 0;
}
.cfh-link {
  display: inline-flex;
  align-items: center;
  margin-left: auto;
  min-height: 28px;
  color: var(--coinfenla-muted);
  text-decoration: none;
}
.cfh-by {
  white-space: pre;
}
.cfh-brand {
  font-weight: 600;
  color: var(--coinfenla-ink);
}
.cfh-link:hover .cfh-brand,
.cfh-link:focus-visible .cfh-brand {
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
.cfh-mark {
  flex: none;
  width: 1.1em;
  height: 1.1em;
  margin: 0 0.3em 0 0.1em;
}
/* The mark keeps its navy tile in the dark theme, as the brand's dark logo does; a 1 px ring in the muted colour
   (at least 3:1, test/styles.test.ts), round the tile's corners (its rx, 104 of 512), shows its edge on a dark card
   or page. Nothing changes in the light theme. */
@media (prefers-color-scheme: dark) {
  :host(:not([theme='light'])) .cfh-mark {
    border-radius: 20.3%;
    box-shadow: 0 0 0 1px var(--coinfenla-muted);
  }
}
:host([theme='dark']) .cfh-mark {
  border-radius: 20.3%;
  box-shadow: 0 0 0 1px var(--coinfenla-muted);
}
.cfh-link:focus-visible,
.cfh-view:focus-visible,
.cfh-in:focus-visible {
  outline: 2px solid var(--coinfenla-accent);
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .cfh-link {
    min-height: 32px;
  }
}
@container cfh (max-width: 259px) {
  :host(:not([layout='strip' i])) .cfh-item {
    grid-template-columns: auto 1fr;
  }
  :host(:not([layout='strip' i])) .cfh-item .cfh-val {
    grid-column: 1 / -1;
    flex-direction: row;
    align-items: baseline;
    gap: 0.1em 0.6em;
  }
}
/* A ticker at phone width: tighter spacing between and inside its coins, so more of them show. Sideways only: the
   card's height doesn't change. */
@container cfh (max-width: 479px) {
  .cfh-tick {
    gap: 0.3em;
    padding-right: 0.6em;
  }
  .cfh-tick .cfh-val {
    column-gap: 0.4em;
  }
  .cfh-tick .cfh-id::after {
    right: 0.2em;
  }
}
@container cfh (min-width: 260px) {
  .cfh-one .cfh-price {
    font-size: 1.5em;
  }
}
@container cfh (min-width: 400px) {
  .cfh-one .cfh-price {
    font-size: 1.8em;
  }
  :host(:not([layout='strip' i])) .cfh-item .cfh-val {
    flex-direction: row;
    align-items: baseline;
    gap: 1em;
  }
  :host(:not([layout='strip' i])) .cfh-item .cfh-chg {
    min-width: 7.5em;
    text-align: right;
  }
}
`;

/** The whole sheet: light tokens, dark tokens for theme="auto" and theme="dark", then the rules. */
export const css = `:host{${tokens(light, 'light')}}@media (prefers-color-scheme:dark){:host(:not([theme=light])){${tokens(dark, 'dark')}}}:host([theme=dark]){${tokens(dark, 'dark')}}${rules}`;

let sheet: CSSStyleSheet | undefined;

/** One constructed sheet, shared by every widget on the page. */
export function styleSheet(): CSSStyleSheet {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
  }
  return sheet;
}
