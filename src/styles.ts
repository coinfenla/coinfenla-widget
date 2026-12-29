/**
 * The widgets' one stylesheet, adopted by every shadow root (no inline styles, so a strict CSP needs no 'unsafe-inline').
 * A widget has the page's font and colours: src/look.ts works the tones out for each (--cfh-*, in the widget's own sheet), where
 * a page's own --coinfenla-* always win. It looks at its own width, never the window's (the container cfh), and each
 * kind has one height whatever the coin, so what a page keeps free for it is what it takes. Sizes are in px for that reason:
 * they hold on a page with small or large text, and the visitor's zoom works as everywhere.
 *
 * The --coinfenla-* custom properties are an interface for all of 2.x (README, "Your colours"): their names never change
 * within version 2. The classes inside the shadow root are cfh-*.
 */

// The build minifies this template (scripts/build.mjs); keep it free of ${} so it stays plain CSS.
export const css = /* css */ `
/* The first rule, always: src/widget.ts has the browser write a page's colours through it. */
.cfh-probe {
  color: red;
}
:host {
  all: initial;
  display: block;
  color: inherit;
  color-scheme: inherit;
  font-family: inherit;
  -webkit-text-size-adjust: 100%;
}
:host([hidden]),
[hidden] {
  display: none !important;
}
/*
 * What a widget asks for where the page's layout asks first (a flex row, a grid, a table cell, a float): 240 px at least and
 * 340 px at best; a ticker takes all there is, and gives way before what stands beside it.
 */
.cfh-fit {
  display: flex;
  flex-wrap: wrap;
}
.cfh-fit::after {
  content: '';
  width: 100px;
}
:host(coinfenla-ticker) {
  flex-shrink: 999;
  width: -webkit-fill-available;
  width: -moz-available;
  width: stretch;
}
/* The container the rules below ask how wide they are. */
.cfh-frame {
  container: cfh / inline-size;
  contain-intrinsic-inline-size: 240px;
  flex: 1 1 100%;
  min-width: 0;
}
.cfh-card {
  position: relative;
  box-sizing: border-box;
  color: var(--cfh-ink);
  font-family: var(--coinfenla-font, var(--cfh-font, inherit));
  font-size: 16px;
  line-height: 1.3;
  font-variant-numeric: lining-nums tabular-nums;
  text-align: left;
}
.cfh-card :is(b, .cfh-p) {
  font-weight: 650;
}
/* No box unless it is asked for, or the page gives the widget a surface of its own. */
.cfh-box {
  padding: 16px 18px 10px;
  border-radius: var(--coinfenla-radius, 12px);
  background: var(--coinfenla-surface, none);
}
.cfh-outline {
  border: 1px solid var(--cfh-line);
}
.cfh-filled {
  background: var(--coinfenla-surface, var(--cfh-surface-2));
}
.cfh-card :is(button, a, select, input):focus-visible {
  outline: 2px solid var(--cfh-ink);
  outline-offset: 2px;
}

/* No prices: the words stand where the prices would, in the same height; while they are on their way, their places do. */
.cfh-status {
  position: absolute;
  inset: 0 0 24px;
  display: grid;
  place-items: center;
  margin: 0;
  color: var(--cfh-muted);
  text-align: center;
}
.cfh-card[data-state='data'] .cfh-status {
  display: none;
}
.cfh-card:is([data-state='error'], [data-state='none']) .cfh-main {
  visibility: hidden;
}
.cfh-card[data-state='loading'] .cfh-status,
.cfh-full {
  position: absolute;
  inset: auto;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* Until the prices come: a quiet bar on each line where words will stand, and the line with stops still flat. */
.cfh-card[data-state='loading'] .cfh-ctl {
  visibility: hidden;
}
.cfh-card[data-state='loading'] :is(.cfh-chg, .cfh-stops, .cfh-two > span) > :not(.cfh-p) {
  display: none;
}
.cfh-card[data-state='loading'] :is(.cfh-title, .cfh-fig, .cfh-p, .cfh-chg, .cfh-say, .cfh-stops, :where(.cfh-lab .cfh-cut))::before {
  content: '';
  display: inline-block;
  width: 68px;
  height: 0.6em;
  border-radius: 9px;
}
.cfh-card[data-state='loading'] .cfh-logo,
.cfh-card[data-state='loading'] ::before {
  background: var(--cfh-line);
  opacity: 0.6;
}
.cfh-card[data-state='loading'] .cfh-fig::before {
  width: 132px;
}
.cfh-card[data-state='loading'] .cfh-say::before {
  width: 62%;
}
.cfh-card[data-state='loading'] .cfh-stops::before {
  position: absolute;
  top: 24px;
  width: 88%;
  height: 3px;
}

/* The foot: what there is to say about the prices' age on the left, the credit on the right. */
.cfh-foot {
  display: flex;
  align-items: center;
  gap: 0 12px;
  min-height: 24px;
  margin: 4px 0 0;
  color: var(--cfh-muted);
  font-size: 12.5px;
}
.cfh-by {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 24px;
  margin-left: auto;
  white-space: pre;
}
.cfh-mark {
  width: 13px;
  height: 13px;
  margin-right: 4px;
  border-radius: 2.7px;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 45%);
}
/* The page's own link, whatever its styles make of links, and the one a widget draws. */
.cfh-link,
::slotted(*) {
  all: unset !important;
  color: var(--cfh-ink) !important;
  font-weight: 600 !important;
  line-height: 24px !important;
  cursor: pointer !important;
}
.cfh-link:hover,
::slotted(a:hover) {
  text-decoration: underline !important;
}
.cfh-link:focus-visible,
::slotted(a:focus-visible) {
  outline: 2px solid var(--cfh-ink) !important;
}

/* A coin's parts */
.cfh-logo {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  overflow: hidden;
  border-radius: 50%;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
}
.cfh-logo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cfh-letter {
  background: var(--cfh-line);
}
.cfh-title,
.cfh-cut,
.cfh-note,
.cfh-say {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
}
/* Nothing a widget shows of a coin breaks into two lines. */
:is(.cfh-title, .cfh-cut, .cfh-note, .cfh-say, .cfh-sym, .cfh-p, .cfh-fig, .cfh-chg) {
  white-space: nowrap;
}
.cfh-sym {
  color: var(--cfh-muted);
  font-size: 14px;
}
.cfh-p[data-size='s'] {
  font-size: 0.92em;
}
.cfh-p[data-size='xs'] {
  font-size: 0.8em;
}
.cfh-fig {
  font-size: 31px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.cfh-fig[data-size='s'] {
  font-size: 25px;
}
.cfh-fig[data-size='xs'] {
  font-size: 19px;
}
.cfh-fig small {
  color: var(--cfh-muted);
  font-size: 0.62em;
  font-weight: 600;
  letter-spacing: 0;
}
/* Smaller or lighter letters in a line would make it higher, by the font: these take no height of their own. */
.cfh-fig small,
.cfh-chg * {
  line-height: 0;
}
.cfh-chg {
  font-size: 14.5px;
  font-weight: 600;
}
.cfh-arrow {
  font-size: 0.76em;
  vertical-align: 1px;
}
.cfh-arrow:not(:empty) {
  margin-right: 0.35em;
}
.cfh-per {
  color: var(--cfh-muted);
  font-weight: 400;
}
.cfh-up {
  color: var(--cfh-up);
}
.cfh-down {
  color: var(--cfh-down);
}
.cfh-flat {
  color: var(--cfh-muted);
}
/* A refresh that changed the price: its direction's colour for about a second, then back. Colour only, so nothing moves. */
.cfh-rise {
  animation: cfh-rise 1.2s;
}
.cfh-fall {
  animation: cfh-fall 1.2s;
}
@keyframes cfh-rise {
  0%,
  60% {
    color: var(--cfh-up);
  }
}
@keyframes cfh-fall {
  0%,
  60% {
    color: var(--cfh-down);
  }
}
.cfh-say {
  margin: 0;
}

/* The line with stops; a coin without any keeps its place free, so every coin's card is as high */
.cfh-none {
  visibility: hidden;
}
.cfh-stops {
  position: relative;
  box-sizing: border-box;
  min-height: 96px;
  padding-top: 58px;
}
.cfh-stops svg {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
}
.cfh-rail,
.cfh-stop {
  fill: none;
  stroke: var(--cfh-rail);
  stroke-width: 2.8;
}
.cfh-stop {
  stroke-width: 2.3;
}
.cfh-here,
.cfh-halo {
  fill: currentColor;
}
.cfh-halo {
  opacity: 0.2;
}
.cfh-stops ol {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  align-items: end;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--cfh-ink);
  font-size: 13px;
  line-height: 1.35;
  text-align: center;
}
.cfh-stops .cfh-per {
  display: block;
}
.cfh-stops .cfh-chg {
  font-size: 13px;
}
.cfh-near .cfh-arrow {
  display: none;
}
.cfh-nearer :is(ol, .cfh-chg) {
  font-size: 12px;
}

/* Price: a card, 256 px with its credit */
.cfh-one .cfh-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cfh-name {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 32px;
  font-size: 17px;
}
.cfh-one .cfh-fig {
  align-self: flex-start;
  min-height: 38px;
  line-height: 38px;
}
.cfh-one .cfh-main > .cfh-chg {
  min-height: 22px;
  line-height: 22px;
}
.cfh-one .cfh-say {
  min-height: 24px;
  line-height: 24px;
}

/* A chart and the coins in 3D: their heights from the first moment, whatever comes when; the rest comes with their drawing. */
.cfh-late {
  display: flex;
  box-sizing: content-box;
  flex-direction: column;
}
.cfh-late .cfh-main {
  flex: 1;
  min-height: 0;
}
.cfh-late[data-state='loading'] .cfh-main {
  overflow: hidden;
}
.cfh-chart {
  height: 430px;
}
.cfh-movers {
  height: 300px;
}
.cfh-spin {
  height: 200px;
}

/* Price as a row: 46 px in one line, 72 px where the credit goes under it */
.cfh-row,
.cfh-row .cfh-main {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cfh-row {
  min-height: 46px;
}
.cfh-row .cfh-main {
  flex: 1;
  min-width: 0;
}
.cfh-row .cfh-logo,
.cfh-place .cfh-logo {
  width: 24px;
  height: 24px;
  font-size: 12px;
}
/* In one line with the prices, what is said about their age stands under the credit: nothing gets narrower when they are old. */
:is(.cfh-row, .cfh-ticker) .cfh-foot {
  flex-direction: column-reverse;
  align-items: end;
  margin: 0;
}
.cfh-row .cfh-num {
  display: flex;
  gap: 10px;
}
.cfh-row.cfh-box {
  min-height: 48px;
  padding: 0 14px;
}
:is(.cfh-row, .cfh-ticker) .cfh-status {
  inset: 0 140px 0 0;
}
@container cfh (max-width: 440px) {
  .cfh-row {
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    gap: 2px;
    min-height: 72px;
  }
  .cfh-row.cfh-box {
    min-height: 76px;
  }
  .cfh-row.cfh-alone {
    min-height: 46px;
  }
  .cfh-row .cfh-main {
    flex: none;
  }
  .cfh-row .cfh-title {
    flex: 1;
  }
  .cfh-row .cfh-foot {
    flex-direction: row;
    align-items: center;
  }
  .cfh-row .cfh-status {
    inset: 0 0 26px;
  }
}

/* List: rows of 54 px */
.cfh-items {
  margin: 0;
  padding: 0;
  list-style: none;
}
.cfh-item {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 54px;
  margin: 0;
  padding: 0;
  border: 0;
  border-top: 1px solid var(--cfh-line);
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: none;
}
.cfh-item:is(button, a) {
  cursor: pointer;
}
.cfh-item:is(button, a):hover .cfh-title {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.cfh-who {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}
.cfh-num {
  display: grid;
  flex: none;
  /* One under the other in every row; a wide font or a large figure may take more. */
  grid-template-columns: minmax(122px, auto) minmax(106px, auto);
  align-items: baseline;
  gap: 10px;
  text-align: right;
}
.cfh-week {
  flex: none;
  width: 72px;
  height: 24px;
  fill: none;
  stroke: var(--cfh-muted);
  stroke-width: 1.7;
  stroke-linejoin: round;
}
.cfh-more-mark {
  flex: none;
  width: 8px;
  height: 8px;
  margin: -4px 4px 0 2px;
  border: solid var(--cfh-muted);
  border-width: 0 1.8px 1.8px 0;
  transform: rotate(45deg);
}
[aria-expanded='true'] .cfh-more-mark {
  margin-top: 5px;
  transform: rotate(225deg);
}
a .cfh-more-mark {
  margin-top: 0;
  transform: rotate(-45deg);
}
.cfh-more {
  max-width: 420px;
  padding: 0 0 16px 40px;
  animation: cfh-in 0.18s;
}
.cfh-more .cfh-say {
  margin-bottom: 8px;
}
/* In a list nothing has to keep its height. */
.cfh-more .cfh-none {
  display: none;
}
.cfh-bare .cfh-more {
  padding-left: 0;
}
@keyframes cfh-in {
  0% {
    opacity: 0;
  }
}
.cfh-list .cfh-foot {
  margin-top: 6px;
}
@container cfh (max-width: 620px) {
  .cfh-who {
    flex-direction: column;
    gap: 0;
  }
  .cfh-who .cfh-title {
    max-width: 100%;
  }
}
@container cfh (max-width: 520px) {
  .cfh-num {
    grid-template-columns: minmax(106px, auto);
    justify-items: end;
    gap: 0;
  }
  .cfh-week {
    width: 56px;
  }
}
@container cfh (max-width: 400px) {
  .cfh-num {
    grid-template-columns: auto;
  }
  .cfh-week {
    display: none;
  }
  .cfh-more {
    padding-left: 0;
  }
}
@container cfh (max-width: 300px) {
  .cfh-item .cfh-per {
    display: none;
  }
  .cfh-row .cfh-num {
    flex-direction: column;
    align-items: end;
    gap: 0;
  }
}

/* Ticker: 54 px, or 80 px where the credit goes under it */
.cfh-ticker {
  display: grid;
  /* A coin keeps the room it needs; what is said beside it gives way. */
  grid-template-columns: minmax(120px, 1fr) auto minmax(0, auto);
  align-items: center;
  gap: 2px 10px;
  min-height: 54px;
  border-block: 1px solid var(--cfh-line);
}
.cfh-places {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  gap: 12px;
  height: 44px;
  margin: 0;
  padding: 0;
  list-style: none;
  perspective: 800px;
}
.cfh-place {
  position: relative;
  min-width: 0;
  height: 44px;
  transform-style: preserve-3d;
}
.cfh-face {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  font-size: 14.5px;
}
.cfh-two {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.28;
}
.cfh-two > span {
  display: flex;
  gap: 5px;
}
.cfh-two .cfh-p {
  flex: none;
}
.cfh-two .cfh-chg {
  display: block;
  font-size: 13.5px;
}
.cfh-probe {
  position: absolute;
  visibility: hidden;
}
.cfh-ctl {
  display: flex;
  gap: 2px;
}
.cfh-ctl button {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--cfh-muted);
  cursor: pointer;
}
.cfh-ctl button:hover {
  background: var(--cfh-surface-2);
  color: var(--cfh-ink);
}
.cfh-ctl svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}
/* As blocks: each place rolls over to its next coin. */
.cfh-blocks {
  border: 0;
}
.cfh-blocks .cfh-place {
  transform: translateZ(-22px);
}
.cfh-blocks .cfh-place > .cfh-face {
  position: absolute;
  inset: 0;
  padding: 0 10px;
  border-radius: 4px;
  background: var(--cfh-surface-2);
  backface-visibility: hidden;
  transform: translateZ(22px);
}
.cfh-blocks .cfh-place > .cfh-face + .cfh-face {
  background: var(--cfh-line);
  transform: rotateX(90deg) translateZ(22px);
}
/* As a tape: it runs at one speed, however long it is. */
.cfh-tape {
  overflow: hidden;
}
.cfh-track {
  display: flex;
  width: max-content;
  animation: cfh-roll 40s linear infinite;
}
.cfh-track .cfh-places {
  gap: 28px;
  padding-right: 28px;
}
.cfh-ticker:hover .cfh-track,
.cfh-ticker:focus-within .cfh-track,
.cfh-held .cfh-track {
  animation-play-state: paused;
}
@keyframes cfh-roll {
  to {
    transform: translateX(-50%);
  }
}
.cfh-ticker.cfh-box {
  padding: 0 14px;
}
@container cfh (max-width: 330px) {
  .cfh-ticker {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: 46px 24px;
    min-height: 80px;
  }
  .cfh-ticker.cfh-alone {
    grid-template-rows: auto;
    min-height: 54px;
  }
  .cfh-ticker .cfh-foot {
    flex-direction: row;
    align-items: center;
    grid-column: 1 / -1;
  }
  .cfh-ticker .cfh-status {
    inset: 0 0 30px;
  }
}

/* Converter: 104 px */
.cfh-pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1.5fr);
  align-items: end;
  gap: 12px;
  min-height: 72px;
}
.cfh-pair label {
  min-width: 0;
}
.cfh-lab {
  display: flex;
  height: 24px;
  color: var(--cfh-muted);
  font-size: 14px;
  line-height: 24px;
}
.cfh-in,
.cfh-lab select {
  box-sizing: border-box;
  margin: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: inherit;
  font: inherit;
}
.cfh-in {
  width: 100%;
  height: 40px;
  padding: 4px 0;
  border-bottom: 2px solid var(--cfh-muted);
  font-weight: 700;
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
}
/* Its own arrow: with a browser's, some draw their own box with it, in colours of their own. */
.cfh-lab select {
  appearance: none;
  height: 24px;
  padding: 0 18px 0 0;
  cursor: pointer;
}
.cfh-lab .cfh-more-mark {
  align-self: center;
  margin-left: -13px;
  pointer-events: none;
}
/* The list a browser opens has colours of its own: dark letters on its light ground, whatever the page's text is. */
.cfh-lab option {
  background: #fff;
  color: #131840;
}
.cfh-is {
  padding-bottom: 9px;
  color: var(--cfh-muted);
  font-size: 21px;
}
.cfh-conv .cfh-foot {
  margin-top: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .cfh-track,
  .cfh-rise,
  .cfh-fall,
  .cfh-more {
    animation: none;
  }
  .cfh-tape {
    overflow-x: auto;
  }
  .cfh-track .cfh-places + .cfh-places {
    display: none;
  }
}
@media (forced-colors: active) {
  .cfh-rail,
  .cfh-stop,
  .cfh-week {
    stroke: CanvasText;
  }
}
`;

let sheet: CSSStyleSheet | undefined;

/** One constructed sheet, shared by every widget on the page. */
export function styleSheet(): CSSStyleSheet {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
  }
  return sheet;
}
