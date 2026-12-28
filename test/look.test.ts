import { afterEach, describe, expect, it, vi } from 'vitest';
import { contrast, lookOf, onChange } from '../src/look';

type Rgb = [number, number, number];

/** A widget's host inside elements with these styles, the outermost first. */
function inside(...styles: string[]): HTMLElement {
  let parent: Element = document.body;
  for (const style of styles) {
    const box = document.createElement('div');
    box.style.cssText = style;
    parent.append(box);
    parent = box;
  }
  const host = document.createElement('section');
  parent.append(host);
  return host;
}

/** The tones as numbers; an alpha, where there is one, is the fourth. */
function tonesOf(host: HTMLElement, convert: (colour: string) => string = () => 'color(srgb 1 0 0)'): Record<string, number[]> {
  const { tones } = lookOf(host, convert);
  return Object.fromEntries(
    tones.split(';').map((tone) => {
      // --cfh-ink:var(--coinfenla-ink,rgb(…)): the page's own first, else the one worked out.
      const [, name = '', own, value = ''] = /^--cfh-([\w-]+):var\(--coinfenla-([\w-]+),(.*)\)$/.exec(tone) ?? [];
      expect(own).toBe(name);
      return [name, (value.match(/[\d.]+/g) ?? []).map(Number)];
    }),
  );
}
const rgb = (tone: number[] | undefined): Rgb => [tone?.[0] ?? 0, tone?.[1] ?? 0, tone?.[2] ?? 0];

afterEach(() => {
  document.body.replaceChildren();
  document.body.removeAttribute('style');
});

const PAGES: [name: string, text: string, ground: Rgb][] = [
  ['black on white', 'rgb(0, 0, 0)', [255, 255, 255]],
  ['a warm page', 'rgb(75, 47, 28)', [251, 242, 228]],
  ['a dark page', 'rgb(223, 230, 239)', [11, 14, 19]],
  ['pale grey on white', 'rgb(143, 143, 143)', [255, 255, 255]],
  ['white on a strong green', 'rgb(255, 255, 255)', [6, 95, 70]],
  ['cream on brown', 'rgb(255, 244, 214)', [74, 44, 23]],
];

describe('the tones', () => {
  it.each(PAGES)('can be read on %s: 4.6 to 1 at least, the text 7 to 1', (_name, text, ground) => {
    const tones = tonesOf(inside(`color: ${text}; background-color: rgb(${ground.join(', ')})`));
    expect(contrast(rgb(tones.ink), ground)).toBeGreaterThanOrEqual(7);
    // The quiet tone also stands on the soft one: in a filled box, on a block.
    expect(contrast(rgb(tones.muted), rgb(tones['surface-2']))).toBeGreaterThanOrEqual(4.6);
    for (const name of ['up', 'down']) expect(contrast(rgb(tones[name]), ground), name).toBeGreaterThanOrEqual(4.6);
  });

  it("keeps the page's own text colour where it can be read, and takes the light or the dark green and red", () => {
    const light = tonesOf(inside('color: rgb(34, 32, 28); background-color: rgb(255, 255, 255)'));
    const dark = tonesOf(inside('color: rgb(223, 230, 239); background-color: rgb(11, 14, 19)'));
    expect([light.ink, light.up, light.down]).toEqual([[34, 32, 28], [7, 117, 86], [192, 50, 28]]);
    expect([dark.ink, dark.up, dark.down]).toEqual([[223, 230, 239], [63, 211, 157], [255, 139, 109]]);
  });

  it('lays see-through backgrounds over what is behind them', () => {
    // Half black over white is grey: the text goes darker than on white, and never by a guess.
    const veiled = tonesOf(inside('color: rgb(20, 20, 20); background-color: rgb(255, 255, 255)', 'background-color: rgba(0, 0, 0, 0.1)'));
    expect(contrast(rgb(veiled.muted), [229, 229, 229])).toBeGreaterThanOrEqual(4.6);
  });

  it('takes a bare page for white', () => {
    expect(tonesOf(inside('color: rgb(0, 0, 0)')).line).toEqual([214, 214, 214]);
  });
});

describe('on a picture', () => {
  it("leaves the page's text as it is and lets the quieter tones through", () => {
    const tones = tonesOf(inside('color: rgb(0, 0, 0); background-color: rgb(255, 255, 255)', 'color: rgb(255, 255, 255); background-image: linear-gradient(red, blue)'));
    expect(tones.ink).toEqual([255, 255, 255]);
    expect(tones.muted).toEqual([255, 255, 255, 0.82]);
    // A tint of green and of red, near the text's own lightness.
    expect(tones.up).toEqual([178, 237, 216]);
    expect(tones.down).toEqual([255, 209, 197]);
  });

  it('believes the colour an author put behind the picture', () => {
    const tones = tonesOf(inside('color: rgb(255, 255, 255); background-color: rgb(20, 20, 40); background-image: url(hero.jpg)'));
    expect(tones.muted).toHaveLength(3);
  });

  it("believes the text where what was found behind it can't be right: a picture that isn't around it", () => {
    const tones = tonesOf(inside('background-color: rgb(255, 255, 255); color: rgb(250, 250, 250)'));
    expect(tones.ink).toEqual([250, 250, 250]);
    expect(tones.muted).toHaveLength(4);
  });
});

describe("a page's own colours", () => {
  it('win, and the other tones are worked out from them', () => {
    const host = inside('color: rgb(0, 0, 0); background-color: rgb(255, 255, 255)');
    host.style.setProperty('--coinfenla-ink', 'rgb(200, 0, 0)');
    host.style.setProperty('--coinfenla-surface', 'rgb(10, 10, 10)');
    const look = lookOf(host, (colour) => colour);
    expect(look.surface).toBe(true);
    expect(look.tones).toContain('--cfh-ink:var(--coinfenla-ink,rgb(200 0 0))');
    // On the surface it gave, not on the page: the dark green.
    expect(look.tones).toContain('--cfh-up:var(--coinfenla-up,rgb(63 211 157))');
  });

  it('are read however they are written, by the browser', () => {
    const host = inside('color: rgb(0, 0, 0); background-color: rgb(255, 255, 255)');
    host.style.setProperty('--coinfenla-ink', 'oklch(0.2 0.02 260)');
    const convert = vi.fn(() => 'color(srgb 0.1 none 0.2 / 1)');
    expect(tonesOf(host, convert).ink).toEqual([26, 0, 51]);
    expect(convert.mock.calls).toEqual([['oklch(0.2 0.02 260)']]);
  });
});

describe('a page that changes', () => {
  it('is looked at again when a style sheet or a font has come, not for a picture', async () => {
    vi.useFakeTimers();
    const look = vi.fn();
    const forget = onChange(look);
    const loaded = async (tag: string) => {
      const node = document.body.appendChild(document.createElement(tag));
      // As a browser sends it: caught on the way down, never bubbling up.
      node.dispatchEvent(new Event('load'));
      await vi.advanceTimersByTimeAsync(1_000);
      return look.mock.calls.length;
    };
    expect(await loaded('img')).toBe(0);
    expect(await loaded('link')).toBe(2);
    document.fonts.dispatchEvent(new Event('loadingdone'));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(look).toHaveBeenCalledTimes(4);
    forget();
    vi.useRealTimers();
  });

  it('is looked at again at once and once its colours have run over, however often it changes meanwhile', async () => {
    vi.useFakeTimers();
    const look = vi.fn();
    const forget = onChange(look);
    const change = async (value: string, ms: number) => {
      document.documentElement.dataset.theme = value;
      await vi.advanceTimersByTimeAsync(ms);
    };
    await change('dark', 0);
    expect(look).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60);
    expect(look).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(440);
    expect(look).toHaveBeenCalledTimes(2);
    // Changed while the last change is still looked at: two more looks, not one for each step.
    for (let i = 0; i < 10; i++) await change(String(i), 20);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(look.mock.calls.length).toBeLessThanOrEqual(6);
    forget();
    await change('light', 2_000);
    const before = look.mock.calls.length;
    await change('dark', 2_000);
    expect(look).toHaveBeenCalledTimes(before);
    vi.useRealTimers();
  });
});
