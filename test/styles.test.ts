import { describe, expect, it } from 'vitest';
import { lookOf } from '../src/look';
import { css } from '../src/styles';

const names = (pattern: RegExp) => [...new Set([...css.matchAll(pattern)].map(([, name]) => name))].sort();

describe('the stylesheet', () => {
  it('reads ten properties a page may set, and has a worked-out tone or a plain default for each', () => {
    // The README's "Your colours": an interface for all of 2.x. The tones are written by the look, the page's own first.
    const { tones } = lookOf(document.body, (colour) => colour);
    const worked = [...tones.matchAll(/--cfh-([\w-]+):var\(--coinfenla-\1,rgb/g)].map(([, name]) => name);
    expect([...names(/var\(--coinfenla-([\w-]+)/g), ...worked].sort()).toEqual(['down', 'font', 'ink', 'line', 'muted', 'radius', 'rail', 'surface', 'surface-2', 'up']);
    // And the font of a page in a frame that names none (src/look.ts).
    expect(names(/var\(--cfh-([\w-]+)/g)).toEqual([...worked, 'font'].sort());
    for (const [, name, fallback] of css.matchAll(/var\(--coinfenla-([\w-]+)([^;]*)/g)) expect(fallback, name).toMatch(/^, /);
    // It never sets one itself: a page's own value always wins.
    expect(css).not.toMatch(/--coinfenla-[\w-]+\s*:/);
  });

  it("takes the page's font and colours, and nothing else of its styles", () => {
    expect(css).toMatch(/:host\s*\{\s*all: initial;[^}]*color: inherit;\s*color-scheme: inherit;\s*font-family: inherit;/);
  });

  it("looks at the widget's own width, never the window's", () => {
    expect(css.match(/@media[^{]*/g)?.map((query) => query.trim())).toEqual(['@media (prefers-reduced-motion: reduce)', '@media (forced-colors: active)']);
    expect(css.match(/@container (\w+)/g)).toEqual(Array.from({ length: 6 }, () => '@container cfh'));
  });

  it('names no font size below 12 px, and gives what is tapped 24 px or more', () => {
    for (const [, size] of css.matchAll(/font-size: ([\d.]+)px/g)) expect(Number(size)).toBeGreaterThanOrEqual(12);
    for (const rule of [/\.cfh-ctl button \{[^}]*height: (\d+)px/, /\.cfh-item \{[^}]*min-height: (\d+)px/, /\.cfh-lab select \{[^}]*height: (\d+)px/, /\.cfh-by \{[^}]*min-height: (\d+)px/]) {
      expect(Number(rule.exec(css)?.[1]), String(rule)).toBeGreaterThanOrEqual(24);
    }
  });

  it('stands still for visitors who ask for less motion', () => {
    const calm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    const moving = [...css.matchAll(/(\.cfh-[\w-]+) \{[^}]*animation: cfh-/g)].map(([, name]) => name);
    expect(moving.sort()).toEqual(['.cfh-fall', '.cfh-more', '.cfh-rise', '.cfh-track']);
    for (const name of moving) expect(calm).toContain(name);
    expect(css).not.toMatch(/transition|scroll-behavior/);
  });

  it('asks for nothing outside: no font, no picture', () => {
    expect(css).not.toMatch(/@import|@font-face|url\(/);
  });
});
