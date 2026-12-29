/** The rules of the coins in 3D, in their own file with them. */
// The build minifies this template (scripts/build.mjs); keep it free of ${} so it stays plain CSS.
export const css = /* css */ `
.cfh-stage {
  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--size) + 14px);
  height: calc(var(--size) + 50px);
  margin: 0 auto;
  perspective: 700px;
}
.cfh-turn {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  cursor: grab;
  touch-action: pan-y;
}
.cfh-turn:active {
  cursor: grabbing;
}
/* A standing coin sways, by the browser alone: no script at work, and nothing while it is off the screen */
.cfh-sway {
  display: block;
  transform: rotateX(7deg) rotateY(-17deg);
  transform-style: preserve-3d;
}
.cfh-seen .cfh-sway {
  animation: cfh-sway 4.7s ease-in-out infinite alternate;
}
@keyframes cfh-sway {
  to {
    transform: rotateX(7deg) rotateY(17deg);
  }
}
.cfh-disc {
  position: relative;
  display: block;
  width: var(--size);
  height: var(--size);
  transform-style: preserve-3d;
  transition: transform 0.95s cubic-bezier(0.2, 0.75, 0.25, 1);
}
.cfh-grabbed .cfh-disc {
  transition: none;
}
.cfh-disc > * {
  position: absolute;
  inset: 0;
  border-radius: 50%;
}
.cfh-disc > i {
  background: color-mix(in oklab, var(--edge), black 16%);
  box-shadow: inset 0 0 0 3px color-mix(in oklab, var(--edge), white 24%);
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
  box-shadow: inset 0 0 0 4px color-mix(in oklab, var(--edge), white 26%), inset 0 0 0 5px color-mix(in oklab, var(--edge), black 14%);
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
  background: color-mix(in oklab, var(--edge), black 20%);
  color: #fff;
  font-size: calc(var(--size) * 0.46);
}
.cfh-tails {
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 45%, color-mix(in oklab, var(--edge), black 24%), color-mix(in oklab, var(--edge), black 44%) 74%);
  box-shadow: inset 0 0 0 6px color-mix(in oklab, var(--edge), white 20%), inset 0 0 0 8px color-mix(in oklab, var(--edge), black 50%);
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
/* The light on a face: it moves as the coin does */
.cfh-glint {
  position: absolute;
  inset: 0 30% 0 0;
  background: linear-gradient(105deg, transparent 10%, rgb(255 255 255 / 42%), transparent 90%);
  transform: translateX(200%);
}
.cfh-seen .cfh-glint {
  animation: cfh-glint 4.7s ease-in-out infinite alternate;
}
@keyframes cfh-glint {
  to {
    transform: translateX(37%);
  }
}
.cfh-shadow {
  position: absolute;
  bottom: 4px;
  width: calc(var(--size) * 0.8);
  height: 13px;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(10 12 40 / 30%), transparent);
}
.cfh-fallen .cfh-sway {
  transform: none;
  animation: none;
}
.cfh-fallen .cfh-glint {
  transform: translateX(20%);
  animation: none;
}
.cfh-fallen .cfh-shadow {
  bottom: 16px;
  width: calc(var(--size) * 1.2);
  height: calc(var(--size) * 0.42);
}

/* The day's biggest rise and fall */
.cfh-movers {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-content: center;
  align-items: center;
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
  font-size: clamp(19px, 8cqi, 25px);
  font-weight: 700;
}
.cfh-hint {
  overflow: hidden;
  margin: 4px 0 0;
  color: var(--cfh-muted);
  font-size: 12.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* One coin's price beside the coin itself */
.cfh-spin .cfh-main {
  --size: clamp(70px, 31cqi, 146px);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 18px;
  align-content: center;
  align-items: center;
}
.cfh-spin .cfh-stage {
  height: 172px;
}
.cfh-spin .cfh-shadow {
  bottom: calc(70px - var(--size) / 2);
}
.cfh-beside {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 3px;
  min-width: 0;
}
.cfh-beside .cfh-fig {
  line-height: 38px;
}
.cfh-beside :is(.cfh-chg, .cfh-say) {
  line-height: 23px;
}
.cfh-whose {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  font-size: 17px;
}
/* Where the credit has no room beside it, the hint takes a line of its own */
@container cfh (max-width: 520px) {
  .cfh-day {
    --size: clamp(92px, 27cqi, 126px);
  }
  .cfh-hint {
    grid-column: 1 / -1;
    text-align: center;
  }
}
@container cfh (max-width: 400px) {
  .cfh-spin .cfh-main {
    gap: 10px;
  }
  .cfh-spin .cfh-fig {
    font-size: clamp(20px, 8cqi, 27px);
  }
  .cfh-spin .cfh-fig[data-size='s'] {
    font-size: clamp(15px, 6.3cqi, 21px);
  }
  .cfh-spin .cfh-fig[data-size='xs'] {
    font-size: clamp(12px, 4.8cqi, 16px);
  }
  .cfh-spin .cfh-say {
    font-size: clamp(13px, 5.2cqi, 16px);
  }
}
@container cfh (max-width: 330px) {
  .cfh-spin .cfh-sym {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cfh-sway {
    transform: rotateX(7deg);
  }
  .cfh-glint {
    transform: translateX(37%);
  }
  .cfh-seen :is(.cfh-sway, .cfh-glint) {
    animation: none;
  }
  .cfh-disc {
    transition: none;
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
