/** The rules of the coins in 3D, in their own file with them. */
const css = /* css */ `
.cfh-stage {
  --rim: #5b6488;
  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--size) + 14px);
  height: calc(var(--size) + 50px);
  margin: 0 auto;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: grab;
  perspective: 700px;
  touch-action: pan-y;
  user-select: none;
}
.cfh-stage:active {
  cursor: grabbing;
}
.cfh-stage:focus-visible {
  outline: 2px solid var(--cfh-ink);
}
.cfh-disc {
  position: relative;
  display: block;
  width: var(--size);
  height: var(--size);
  transform-style: preserve-3d;
}
.cfh-disc > * {
  position: absolute;
  inset: 0;
  border-radius: 50%;
}
.cfh-disc > i {
  background: color-mix(in oklab, var(--rim), black 16%);
  box-shadow: inset 0 0 0 3px color-mix(in oklab, var(--rim), white 24%);
}
.cfh-heads,
.cfh-tails {
  overflow: hidden;
  backface-visibility: hidden;
}
.cfh-heads {
  background: #fff;
}
.cfh-heads::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: inset 0 0 0 4px color-mix(in oklab, var(--rim), white 26%), inset 0 0 0 5px color-mix(in oklab, var(--rim), black 14%);
}
.cfh-heads img {
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 100%;
  padding: 4px;
  border-radius: 50%;
  object-fit: cover;
  pointer-events: none;
}
.cfh-heads b {
  display: grid;
  place-items: center;
  height: 100%;
  background: color-mix(in oklab, var(--rim), black 20%);
  color: #fff;
  font-size: calc(var(--size) * 0.46);
}
.cfh-tails {
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 45%, color-mix(in oklab, var(--rim), black 24%), color-mix(in oklab, var(--rim), black 44%) 74%);
  box-shadow: inset 0 0 0 6px color-mix(in oklab, var(--rim), white 20%), inset 0 0 0 8px color-mix(in oklab, var(--rim), black 50%);
  color: #fff;
}
.cfh-words {
  font-size: calc(var(--size) * 0.17);
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
  text-shadow: 0 1px 2px rgb(0 0 0 / 60%);
}
.cfh-words small {
  display: block;
  font-size: 0.6em;
  font-weight: 600;
}
.cfh-glint {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 42%) 50%, transparent 62%) 50% 0 / 260% 100% no-repeat;
}
.cfh-shadow {
  position: absolute;
  bottom: 4px;
  width: calc(var(--size) * 0.8);
  height: 13px;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(10 12 40 / 30%), transparent);
}
.cfh-fallen {
  cursor: default;
}
.cfh-fallen .cfh-shadow {
  bottom: 16px;
  width: calc(var(--size) * 1.2);
  height: calc(var(--size) * 0.42);
}

/* The day's biggest rise and fall: one height, whatever the coins and the width */
.cfh-movers {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-content: center;
  align-items: center;
  height: 300px;
}
.cfh-movers .cfh-main {
  display: contents;
}
.cfh-day {
  --size: clamp(92px, 27cqi, 136px);
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: end;
  text-align: center;
}
.cfh-half {
  min-width: 0;
}
.cfh-nobody {
  visibility: hidden;
}
.cfh-about {
  margin: 0;
  line-height: 1.3;
}
.cfh-about small {
  display: block;
  color: var(--cfh-muted);
  font-size: 13px;
}
.cfh-about b {
  display: block;
  overflow: hidden;
  font-size: 17px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cfh-about strong {
  font-size: 25px;
  font-weight: 700;
}
.cfh-hint {
  margin: 4px 0 0;
  color: var(--cfh-muted);
  font-size: 12.5px;
}

/* One coin's price beside the coin itself: 200 px */
.cfh-spin {
  height: 200px;
}
.cfh-spin .cfh-main {
  --size: clamp(70px, 31cqi, 146px);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 18px;
  align-items: center;
  height: 172px;
}
.cfh-spin .cfh-stage {
  height: 172px;
}
.cfh-spin .cfh-shadow {
  bottom: calc(82px - var(--size) / 2 - 12px);
}
.cfh-beside {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.cfh-beside .cfh-fig {
  line-height: 38px;
}
.cfh-whose {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  font-size: 17px;
}
@container cfh (max-width: 330px) {
  .cfh-hint,
  .cfh-spin .cfh-sym {
    display: none;
  }
  .cfh-spin .cfh-main {
    gap: 10px;
  }
  .cfh-spin .cfh-fig {
    font-size: 23px;
  }
  .cfh-spin .cfh-fig[data-size] {
    font-size: 16px;
  }
}
`;

let sheet: CSSStyleSheet | null = null;
export function coinCss(): CSSStyleSheet {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
  }
  return sheet;
}
