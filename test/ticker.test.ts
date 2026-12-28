import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/coinfenla-widget';
import { fixture, freshBase, mount, part, parts, queries, scroll, settle, shown, stubFetch, useWidgetSetup, wait } from './helpers';

useWidgetSetup();

const STAND = 5_000;
const COINS = ['bitcoin', 'ethereum', 'tether', 'usdc', 'bnb'];

/** How wide the strip is without its buttons, and what its widest coin needs, logo and all; happy-dom lays nothing out. */
let room = 330;
let whole = 0;
const placesIn = (node: Element): number => node.closest('.cfh-places')?.children.length ?? 1;
const place = (node: Element): number => (inner(node) - 12 * (placesIn(node) - 1)) / placesIn(node);
/** What the buttons leave of it: 28 px each, 2 between them and 10 beside them. */
function inner(node: Element): number {
  const buttons = node.closest('.cfh-card')?.querySelector<HTMLElement>('.cfh-ctl');
  return Math.max(1, room - (buttons?.hidden ? 0 : 68));
}

beforeEach(() => {
  room = 330;
  whole = 0;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('cfh-place')) return place(this);
    return this.classList.contains('cfh-places') || this.classList.contains('cfh-tape') ? inner(this) : 40;
  });
  // The coins' words are measured without their logo, and a pixel is added for the rounding.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => Math.max(0, whole - 33));
  // Every turn is over at once.
  vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: Promise.resolve() }) as unknown as Animation);
});

const answers = () => stubFetch(() => new Response(JSON.stringify(fixture('coins-2-top'))));
const ticker = (attributes: Record<string, string> = {}) => mount('coinfenla-ticker', { api: freshBase(), ...attributes });
const symbols = (element: Element) => parts(element, '.cfh-place').map((place) => place.querySelector('.cfh-cut')?.textContent);
const [PAUSE, NEXT] = [0, 1];
const button = (element: Element, which: number) => parts(element, 'button')[which] as HTMLButtonElement;

describe('the board', () => {
  it('stands with as many coins as have room, then turns to the next ones, round and round', async () => {
    const mock = answers();
    const element = await ticker({ top: '5' });
    expect(queries(mock)).toEqual(['top=5&currency=USD']);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    await wait(STAND - 1);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    await wait(1);
    await settle();
    expect(symbols(element)).toEqual(['USDT', 'USDC']);
    await wait(STAND);
    await settle();
    expect(symbols(element)).toEqual(['BNB', 'BTC']);
  });

  it('shows the whole coin to screen readers, no cents from a thousand up, and the change with its period', async () => {
    answers();
    const element = await ticker();
    expect(parts(element, '.cfh-place').map((place) => place.textContent)).toEqual(['Bitcoin BTC$48,658▼−2.55% 24h', 'EEthereum ETH$1,547▼−3.19% 24h']);
    room = 2_000;
    const wide = await ticker();
    expect(parts(wide, '.cfh-place')[4]?.querySelector('.cfh-p')?.textContent).toBe('$459.30');
  });

  it('gives its places the room that its widest coin needs', async () => {
    answers();
    // Five places of 120 px would do, but for a coin that needs 150.
    room = 648;
    expect(symbols(await ticker())).toHaveLength(5);
    whole = 150;
    const element = await ticker();
    expect(symbols(element)).toHaveLength(3);
    expect(shown(part(element, '.cfh-ctl'))).toBe(true);
  });

  it('has no buttons while every coin has its place, and one coin is enough', async () => {
    answers();
    room = 2_000;
    const element = await ticker();
    expect(symbols(element)).toEqual(['BTC', 'ETH', 'USDT', 'USDC', 'BNB']);
    expect(shown(part(element, '.cfh-ctl'))).toBe(false);
    room = 10;
    expect(symbols(await ticker())).toHaveLength(1);
  });

  it('stops at the button and goes on at the next press; the arrow turns it at once', async () => {
    answers();
    const element = await ticker();
    expect(button(element, PAUSE).getAttribute('aria-label')).toBe('Pause');
    button(element, PAUSE).click();
    expect(button(element, PAUSE).getAttribute('aria-label')).toBe('Play');
    await wait(10 * STAND);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    button(element, NEXT).click();
    await settle();
    expect(symbols(element)).toEqual(['USDT', 'USDC']);
    button(element, PAUSE).click();
    await wait(STAND);
    await settle();
    expect(symbols(element)).toEqual(['BNB', 'BTC']);
  });

  it('holds while the pointer is on it, and rests out of sight', async () => {
    answers();
    const element = await ticker();
    const card = part(element, '.cfh-card');
    card.dispatchEvent(new Event('pointerenter'));
    await wait(10 * STAND);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    card.dispatchEvent(new Event('pointerleave'));
    scroll(element, false);
    await wait(2 * STAND);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    scroll(element, true);
    await wait(STAND);
    await settle();
    expect(symbols(element)).toEqual(['USDT', 'USDC']);
  });

  it('stays on its page through a refresh, and begins again with other coins', async () => {
    answers();
    const element = await ticker();
    button(element, PAUSE).click();
    button(element, NEXT).click();
    await settle();
    await wait(60_000);
    await settle();
    expect(symbols(element)).toEqual(['USDT', 'USDC']);
    element.setAttribute('coins', COINS.join(','));
    await settle();
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
  });

  it('stays on its page also when it counts its places anew', async () => {
    // Room for two by the narrowest place, for one by the coins; Ethereum's price is a letter shorter than Bitcoin's.
    whole = 150;
    answers();
    const element = await ticker();
    expect(symbols(element)).toEqual(['BTC']);
    button(element, PAUSE).click();
    button(element, NEXT).click();
    await settle();
    expect(symbols(element)).toEqual(['ETH']);
    await wait(60_000);
    await settle();
    expect(symbols(element)).toEqual(['ETH']);
  });

  it('turns each place as a block with look="blocks", its next face hidden from screen readers', async () => {
    answers();
    const element = await ticker({ look: 'blocks' });
    expect(part(element, '.cfh-card').classList).toContain('cfh-blocks');
    expect(parts(element, '.cfh-face')).toHaveLength(4);
    expect(parts(element, '.cfh-face[aria-hidden]')).toHaveLength(2);
    button(element, NEXT).click();
    await settle();
    expect(symbols(element)).toEqual(['USDT', 'USDC']);
  });

  it('stands still with move="still", with only the arrow', async () => {
    answers();
    const element = await ticker({ move: 'still' });
    await wait(10 * STAND);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    expect([PAUSE, NEXT].map((which) => shown(button(element, which)))).toEqual([false, true]);
  });

  it('never moves by itself for visitors who ask for less motion, and changes the coins without a turn', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined }));
    answers();
    const element = await ticker();
    await wait(10 * STAND);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    expect(shown(button(element, PAUSE))).toBe(false);
    button(element, NEXT).click();
    expect(symbols(element)).toEqual(['USDT', 'USDC']);
    // eslint-disable-next-line @typescript-eslint/unbound-method -- a spy
    expect(Element.prototype.animate).not.toHaveBeenCalled();
  });
});

describe('the tape', () => {
  /** The rules of the tape's speed, in the widget's own sheet. */
  const speed = (element: Element) =>
    /animation-duration:\s*(\d+)s/.exec([...(element.shadowRoot?.adoptedStyleSheets[1]?.cssRules ?? [])].map((rule) => rule.cssText).join(''))?.[1];

  beforeEach(() => {
    // Five coins of 150 px.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('cfh-places') ? 750 : 50;
    });
  });

  it('runs all its coins twice, the copy hidden from screen readers, with only the pause button', async () => {
    answers();
    const element = await ticker({ move: 'scroll' });
    const runs = parts(element, '.cfh-places');
    expect(runs.map((run) => [run.children.length, run.getAttribute('aria-hidden')])).toEqual([[5, null], [5, 'true']]);
    expect([PAUSE, NEXT].map((which) => shown(button(element, which)))).toEqual([true, false]);
    button(element, PAUSE).click();
    expect(part(element, '.cfh-card').classList).toContain('cfh-held');
  });

  it('repeats them until half of the tape covers the view, and runs at one speed however wide', async () => {
    answers();
    const narrow = await ticker({ move: 'scroll' });
    expect(speed(narrow)).toBe(String(Math.round(750 / 45)));
    room = 2_000;
    const wide = await ticker({ move: 'scroll' });
    expect(parts(wide, '.cfh-places')).toHaveLength(6);
    expect(speed(wide)).toBe(String(Math.round(2250 / 45)));
  });

  it('becomes a board, and a board a tape, as move changes', async () => {
    const mock = answers();
    const element = await ticker({ move: 'scroll' });
    element.removeAttribute('move');
    await settle();
    expect(parts(element, '.cfh-tape')).toHaveLength(0);
    expect(symbols(element)).toEqual(['BTC', 'ETH']);
    element.setAttribute('move', 'scroll');
    await settle();
    expect(parts(element, '.cfh-places')).toHaveLength(2);
    expect(mock).toHaveBeenCalledTimes(1);
  });
});
