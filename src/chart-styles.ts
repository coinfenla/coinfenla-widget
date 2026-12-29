/** The chart's rules, in its own file with it. Only names of its own: the rest is the first script's sheet. */
// The build minifies this template (scripts/build.mjs); keep it free of ${} so it stays plain CSS.
export const css = /* css */ `
.cfh-chart .cfh-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cfh-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px 18px;
}
.cfh-head {
  min-width: 0;
}
/* A long price and a long change: one under the other where they have no room beside each other */
.cfh-now {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 10px;
  line-height: 38px;
}
.cfh-now .cfh-chg {
  line-height: 22px;
}
.cfh-sets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.cfh-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 9px;
  background: var(--cfh-surface-2);
}
.cfh-seg button {
  min-height: 28px;
  margin: 0;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: var(--cfh-ink);
  font: inherit;
  font-size: 13.5px;
  cursor: pointer;
}
.cfh-seg button[aria-pressed='true'] {
  box-shadow: 0 0 0 1px var(--cfh-muted);
  font-weight: 650;
}
.cfh-seg button:focus-visible,
.cfh-plot:focus-visible {
  outline: 2px solid var(--cfh-ink);
  outline-offset: 2px;
}
.cfh-chart .cfh-say {
  height: 22px;
  font-size: 15px;
  line-height: 22px;
}
.cfh-plot {
  position: relative;
  flex: 1;
  min-height: 0;
  border-radius: 4px;
  touch-action: pan-y;
}
.cfh-plot[aria-busy='true'] svg {
  opacity: 0.45;
}
.cfh-plot svg {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.cfh-grid {
  stroke: var(--cfh-line);
}
.cfh-axis {
  fill: var(--cfh-muted);
  font-size: 12.5px;
}
.cfh-peak {
  fill: var(--cfh-ink);
  font-size: 12.5px;
  font-weight: 600;
}
.cfh-line {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linejoin: round;
}
.cfh-area {
  fill: currentColor;
  opacity: 0.1;
}
.cfh-wick {
  stroke: currentColor;
  stroke-width: 1.2;
}
.cfh-body {
  fill: currentColor;
}
.cfh-mean {
  fill: none;
  stroke: var(--cfh-ink);
  stroke-width: 1.6;
  stroke-linejoin: round;
  opacity: 0.55;
}
.cfh-level {
  stroke: currentColor;
  stroke-dasharray: 3 4;
}
.cfh-tagged {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
}
.cfh-tag {
  fill: currentColor;
  font-size: 12px;
  font-weight: 700;
}
.cfh-cross {
  stroke: var(--cfh-muted);
}
@container cfh (max-width: 420px) {
  .cfh-seg button {
    padding: 0 7px;
    font-size: 13px;
  }
  .cfh-chart .cfh-say {
    font-size: 14px;
  }
}
`;

let sheet: CSSStyleSheet | null = null;
export function chartCss(): CSSStyleSheet {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
  }
  return sheet;
}
