import { describe, expect, it } from 'vitest';
import { css, dark, light } from '../src/styles';

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe.each([
  ['light', light],
  ['dark', dark],
])('the %s theme', (_name, theme) => {
  // The surfaces text sits on: the card, the strip's cells and badges, and the lettered logo.
  const surfaces = ['surface', 'surface-2'] as const;

  it.each(['ink', 'ink-2', 'muted', 'accent', 'flat'] as const)('%s text is at least 4.5:1 on both surfaces', (token) => {
    for (const surface of surfaces) expect(contrast(theme[token], theme[surface])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['up', 'down'] as const)('%s is at least 4.77:1 on both surfaces', (token) => {
    for (const surface of surfaces) expect(contrast(theme[token], theme[surface])).toBeGreaterThanOrEqual(4.77);
  });

  it("keeps the logo's letter readable on its circle", () => {
    expect(contrast(theme.accent, theme['accent-soft'])).toBeGreaterThanOrEqual(4.5);
  });

  it('gives the fields a border of at least 3:1, as a control needs', () => {
    expect(contrast(theme.muted, theme.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe('the mark in "Powered by"', () => {
  /** The navy of the mark's tile, as src/widget.ts draws it in both themes (the brand's mark, light and dark logo). */
  const TILE = '#161f5a';
  // Behind a transparent widget on a dark page: the page's own colour.
  const darkPages = ['#000000', '#121212', '#1e1e1e', '#333333'];

  it("needs its ring in the dark theme: the tile's edge alone is under 3:1 there", () => {
    expect(contrast(TILE, dark.surface)).toBeLessThan(3);
    expect(contrast(TILE, light.surface)).toBeGreaterThanOrEqual(3);
  });

  it('has a ring of at least 3:1 in the dark theme, on both surfaces and on a dark page', () => {
    for (const behind of [dark.surface, dark['surface-2'], ...darkPages]) {
      expect(contrast(dark.muted, behind), behind).toBeGreaterThanOrEqual(3);
    }
  });

  it('draws the ring for theme="dark", and for theme="auto" in a dark scheme, round the tile; never in light', () => {
    const ring = /([^{}]*)\{\s*border-radius:\s*20\.3%;\s*box-shadow:\s*0 0 0 1px var\(--coinfenla-muted\);?\s*\}/g;
    expect([...css.matchAll(ring)].map(([, selector]) => selector?.trim())).toEqual([
      ":host(:not([theme='light'])) .cfh-mark",
      ":host([theme='dark']) .cfh-mark",
    ]);
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\s*:host\(:not\(\[theme='light'\]\)\) \.cfh-mark\s*\{/);
    expect(css.match(/box-shadow/g)).toHaveLength(2);
  });
});

describe('the stylesheet', () => {
  const rules = css.toLowerCase();

  it('defines the same tokens for both themes', () => {
    expect(Object.keys(dark)).toEqual(Object.keys(light));
  });

  it('names the 13 properties a page may set --coinfenla-*, and reads no other name (no --cfh-*)', () => {
    const names = (pattern: RegExp) => [...new Set([...css.matchAll(pattern)].map(([, name]) => name))].sort();
    const defined = names(/--([\w-]+)\s*:/g);
    expect(defined).toEqual([...Object.keys(light).map((token) => `coinfenla-${token}`), 'coinfenla-font', 'coinfenla-radius'].sort());
    expect(names(/var\(--([\w-]+)\)/g)).toEqual(defined);
    expect(css).not.toMatch(/--cfh-/);
  });

  it('switches to dark for theme="auto" in a dark scheme and for theme="dark", never for theme="light"', () => {
    expect(css).toContain('@media (prefers-color-scheme:dark){:host(:not([theme=light])){--coinfenla-surface:#1a1920;');
    expect(css).toContain(':host([theme=dark]){--coinfenla-surface:#1a1920;');
    expect(css).toMatch(/:host\(\[theme=dark\]\)\{[^}]*color-scheme:dark/);
  });

  it("follows the host's text size, but never below 15 px", () => {
    expect(rules).toMatch(/:host\s*\{[^}]*font-size:\s*max\(1em,\s*15px\)/);
    expect(rules).toMatch(/:host\s*\{[^}]*all:\s*initial/);
  });

  it('sizes text in em only: no rem, no px font sizes (fields never below 16 px, so phones never zoom)', () => {
    expect(rules).not.toMatch(/\drem\b/);
    for (const [, value] of rules.matchAll(/font-size:\s*([^;}]+)/g)) {
      expect(value?.trim()).toMatch(/^(max\(1em,\s*1[56]px\)|[\d.]+em)$/);
    }
    expect(rules).toMatch(/\.cfh-in\s*\{[^}]*font-size:\s*max\(1em,\s*16px\)/);
  });

  it('moves only in the ticker, paused on hover and focus; a changed price only changes colour; neither with reduced motion', () => {
    expect(rules.match(/animation[\w-]*:/g)).toEqual(['animation:', 'animation:', 'animation:', 'animation-play-state:', 'animation:', 'animation:']);
    expect(rules).not.toMatch(/transition|scroll-behavior/);
    expect(rules).toMatch(/\.cfh-track\s*\{[^}]*animation:\s*cfh-roll/);
    expect(rules).toMatch(/\.cfh-view:hover \.cfh-track,\s*\.cfh-view:focus-within \.cfh-track\s*\{\s*animation-play-state:\s*paused/);
    // While a coin has the keyboard's focus the loop stands at its start (ticker.ts), after the rule that moves it.
    expect(rules).toMatch(/\.cfh-track\s*\{[^}]*animation:\s*cfh-roll[\s\S]*\.cfh-hold\s*\{\s*animation:\s*none;?\s*\}/);
    // About a second in the direction's colour, then back: the keyframes touch the colour and nothing else.
    expect(rules).toMatch(/\.cfh-rise\s*\{\s*animation:\s*cfh-rise 1\.2s;?\s*\}/);
    expect(rules).toMatch(/\.cfh-fall\s*\{\s*animation:\s*cfh-fall 1\.2s;?\s*\}/);
    expect(rules).toMatch(/@keyframes cfh-rise\s*\{\s*0%,\s*60%\s*\{\s*color:\s*var\(--coinfenla-up\);?\s*\}\s*\}/);
    expect(rules).toMatch(/@keyframes cfh-fall\s*\{\s*0%,\s*60%\s*\{\s*color:\s*var\(--coinfenla-down\);?\s*\}\s*\}/);
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(rules)?.[1] ?? '';
    expect(reduced).toMatch(/\.cfh-track,\s*\.cfh-rise,\s*\.cfh-fall\s*\{\s*animation:\s*none/);
    expect(reduced).toMatch(/\.cfh-view\s*\{\s*overflow-x:\s*auto/);
    expect(reduced).toMatch(/\.cfh-run \+ \.cfh-run\s*\{\s*display:\s*none/);
  });

  it('keeps link targets at least 28 px tall, 32 px for touch, and fields taller still', () => {
    expect(rules).toMatch(/\.cfh-link\s*\{[^}]*min-height:\s*28px/);
    expect(rules).toMatch(/@media \(pointer: coarse\)\s*\{\s*\.cfh-link\s*\{\s*min-height:\s*32px/);
    expect(rules).toMatch(/\.cfh-in\s*\{[^}]*min-height:\s*2\.5em/);
  });

  it('draws a 2 px focus ring in the accent colour on everything focusable', () => {
    expect(rules).toMatch(/\.cfh-link:focus-visible,\s*\.cfh-view:focus-visible,\s*\.cfh-in:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--coinfenla-accent\)/);
    // A coin's link: round its whole row, inside it, so the ticker's view never cuts it off.
    expect(rules).toMatch(/\.cfh-id:focus-visible\s*\{\s*outline:\s*0;?\s*\}/);
    expect(rules).toMatch(/\.cfh-id:focus-visible::after\s*\{\s*outline:\s*2px solid var\(--coinfenla-accent\);\s*outline-offset:\s*-2px/);
    // In the ticker the ring stays inside its coin's row (the row pads it), so a row the view shows whole shows its
    // whole ring, even the first coin's, flush with the view's edge: no negative inset, at any width.
    expect(rules).toMatch(/\.cfh-tick\s*\{[^}]*padding:\s*0\.3em 1em 0\.3em 0\.4em;/);
    expect(rules).toMatch(/\.cfh-tick \.cfh-id::after\s*\{\s*inset:\s*0 0\.6em 0 0;?\s*\}/);
    const narrow = /@container cfh \(max-width: 479px\)\s*\{([\s\S]*?)\n\}/.exec(rules)?.[1] ?? '';
    expect(narrow).toMatch(/\.cfh-tick\s*\{[^}]*padding-right:\s*0\.6em;[\s\S]*\.cfh-tick \.cfh-id::after\s*\{\s*right:\s*0\.2em;?\s*\}/);
    expect(rules).not.toMatch(/\.cfh-tick[^{]*\{[^}]*(inset|left|right):[^;]*-/);
  });

  it("makes a coin's whole row its link's target, in the text's own colours", () => {
    expect(rules).toMatch(/\.cfh-item\s*\{\s*position:\s*relative;/);
    expect(rules).toMatch(/\.cfh-tick\s*\{\s*position:\s*relative;/);
    expect(rules).toMatch(/\.cfh-id:any-link\s*\{\s*color:\s*inherit;\s*text-decoration:\s*none;?\s*\}/);
    expect(rules).toMatch(/\.cfh-id:any-link::after\s*\{\s*content:\s*'';\s*position:\s*absolute;\s*inset:/);
    expect(rules).toMatch(/\.cfh-id:any-link:hover :is\(\.cfh-name, \.cfh-sym\),\s*\.cfh-id:focus-visible :is\(\.cfh-name, \.cfh-sym\)\s*\{\s*text-decoration:\s*underline/);
    // The strip and the ticker keep the name for screen readers, in the link, without showing it.
    expect(rules).toMatch(/:host\(\[layout='strip' i\]\) \.cfh-name,\s*\.cfh-tick \.cfh-name\s*\{[^}]*position:\s*absolute;[^}]*clip-path:\s*inset\(50%\)/);
    expect(rules).not.toMatch(/\.cfh-name\s*\{\s*display:\s*none/);
  });

  it('lets only the ticker and the strip fill a flex parent, and a width the page sets still wins', () => {
    const fill = /([^{}]*)\{\s*width:\s*-webkit-fill-available;\s*width:\s*-moz-available;\s*width:\s*stretch;\s*flex-shrink:\s*1000;?\s*\}/g;
    const plain = rules.replace(/\/\*[\s\S]*?\*\//g, '');
    expect([...plain.matchAll(fill)].map(([, selector]) => selector?.replace(/\s+/g, ' ').trim())).toEqual([
      ":host(coinfenla-ticker), :host(coinfenla-list[layout='strip' i])",
    ]);
    // No flex-grow (in a flex column it would make the widget taller), and nothing the page can't override.
    expect(rules).not.toMatch(/flex-grow|:host[^{]*\{[^}]*flex:|!important[^;]*(width|flex)/);
  });

  it('spaces a narrow ticker more tightly, sideways only', () => {
    const narrow = /@container cfh \(max-width: 479px\)\s*\{([\s\S]*?)\n\}/.exec(rules)?.[1] ?? '';
    expect(narrow).toMatch(/\.cfh-tick\s*\{/);
    expect([...narrow.matchAll(/^\s*([\w-]+):\s/gm)].map(([, property]) => property)).toEqual(['gap', 'padding-right', 'column-gap', 'right']);
  });

  it('steps the layout with container queries from 200 px', () => {
    expect(rules).toMatch(/min-width:\s*200px/);
    expect(rules).toMatch(/container:\s*cfh \/ inline-size/);
    expect(rules).toMatch(/@container cfh \(min-width: \d+px\)/);
  });

  it('drops the surface for background="transparent" and the outline for border="none", nothing else', () => {
    expect(rules).toMatch(/:host\(\[background='transparent' i\]\) \.cfh-card\s*\{\s*background:\s*transparent;?\s*\}/);
    expect(rules).toMatch(/:host\(\[border='none' i\]\) \.cfh-card\s*\{\s*border-color:\s*transparent;?\s*\}/);
  });

  it('has no tint behind a logo, only behind its letter', () => {
    expect(rules).toMatch(/\.cfh-logo\s*\{[^}]*background:\s*var\(--coinfenla-accent-soft\)/);
    expect(rules).toMatch(/\.cfh-pic\s*\{\s*background:\s*none/);
  });

  it('uses Inter when the page has it, with no font download', () => {
    expect(rules).toContain('--coinfenla-font: inter, system-ui, sans-serif;');
    expect(rules).toMatch(/:host\s*\{[^}]*font-family:\s*var\(--coinfenla-font\)/);
    expect(rules).not.toMatch(/@font-face|@import|url\(/);
  });

  it("takes the card's corner radius from --coinfenla-radius, and the corners inside it follow in proportion", () => {
    expect(rules).toMatch(/:host\s*\{[^}]*--coinfenla-radius:\s*0\.8em;/);
    expect(rules).toMatch(/\.cfh-card\s*\{[^}]*border-radius:\s*var\(--coinfenla-radius\);/);
    // The sizes 1.0 drew: the badge 0.4em, the strip's cells and the fields 0.6em, the ticker's view 0.3em.
    const radii = [...rules.matchAll(/border-radius:\s*calc\(var\(--coinfenla-radius\) \* ([\d.]+)\)/g)].map(([, factor]) => Number(factor) * 0.8);
    expect(radii.map((em) => Math.round(em * 1000) / 1000).sort()).toEqual([0.3, 0.4, 0.4, 0.6, 0.6, 0.6].sort());
    // Every other corner is a circle (the logo) or the mark's tile.
    expect([...rules.matchAll(/border-radius:\s*([^;]+);/g)].map(([, value]) => value).filter((value) => !value?.includes('--coinfenla-radius'))).toEqual([
      '50%',
      '20.3%',
      '20.3%',
    ]);
  });
});
