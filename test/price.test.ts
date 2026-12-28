import { describe, expect, it } from 'vitest';
import '../src/coinfenla-widget';
import { freshBase, mount, only, part, parts, queries, settle, shown, stubFetch, useWidgetSetup } from './helpers';

useWidgetSetup();

const LIST = ['coins-2-list', 'coins-2-top', 'coins-usd'];
const answers = () => stubFetch((url) => only(LIST, url));
const price = (attributes: Record<string, string>) => mount('coinfenla-price', { api: freshBase(), ...attributes });
const texts = (element: Element, selector: string) => parts(element, selector).map((node) => node.textContent);

describe('the card', () => {
  it('says whether the move is a lot for the coin, and shows its line with stops', async () => {
    const mock = answers();
    const element = await price({ coin: 'bitcoin' });
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD&detail=1']);
    expect(part(element, '.cfh-say').textContent).toBe('Is that a lot? Not really. It falls this much about once a week.');
    expect(texts(element, '.cfh-stops li')).toEqual(['1 year▼−44.7%', '30 days▼−18.2%', '7 days▲+8.5%', 'Now']);
    // The lit stop, now, has the day's colour; each stop its own.
    expect(part(element, '.cfh-stops').className).toBe('cfh-stops cfh-down');
    expect(parts(element, '.cfh-stops .cfh-chg').map((node) => node.className)).toEqual(['cfh-chg cfh-down', 'cfh-chg cfh-down', 'cfh-chg cfh-up']);
  });

  it("leaves out a stop a young coin hasn't reached, and keeps the line's place for a coin without any", async () => {
    answers();
    const young = await price({ coin: 'mango-network' });
    expect(texts(young, '.cfh-stops li')).toEqual(['7 days▲+3.7%', 'Now']);
    const stopped = await price({ coin: 'aelf' });
    expect(part(stopped, '.cfh-stops').classList).toContain('cfh-none');
    expect(shown(part(stopped, '.cfh-stops'))).toBe(true);
  });

  it('follows another coin: its stops come and go', async () => {
    answers();
    const element = await price({ coin: 'mango-network' });
    element.setAttribute('coin', 'bitcoin');
    await settle();
    expect(texts(element, '.cfh-stops li')).toHaveLength(4);
    element.setAttribute('coin', 'mango-network');
    await settle();
    expect(texts(element, '.cfh-stops li')).toEqual(['7 days▲+3.7%', 'Now']);
  });

  it('hides each part that hide names, without asking again', async () => {
    const mock = answers();
    const element = await price({ coin: 'bitcoin' });
    const PARTS = { logo: '.cfh-logo', symbol: '.cfh-sym', change: '.cfh-main > .cfh-chg', sentence: '.cfh-say', line: '.cfh-stops' };
    for (const [name, selector] of Object.entries(PARTS)) {
      element.setAttribute('hide', ` ${name.toUpperCase()} , nothing`);
      const hidden = Object.values(PARTS).filter((each) => !shown(part(element, each)));
      expect(hidden, name).toEqual([selector]);
    }
    element.setAttribute('hide', 'cents');
    expect(part(element, '.cfh-fig').textContent).toBe('$48,658');
    element.removeAttribute('hide');
    expect(part(element, '.cfh-fig').textContent).toBe('$48,658.04');
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('writes a long price smaller, so it stays whole', async () => {
    answers();
    const element = await price({ coin: 'bitcoin' });
    expect(part(element, '.cfh-fig').dataset.size).toBe('m');
    stubFetch(() => new Response(JSON.stringify({ currency: 'USD', coins: [{ slug: 'baby', name: 'Baby', price: 2.128e-10 }] })));
    const tiny = await price({ coin: 'baby' });
    expect(part(tiny, '.cfh-fig').textContent).toBe('$0.0000000002128');
    expect(part(tiny, '.cfh-fig').dataset.size).toBe('xs');
  });
});

describe('the row', () => {
  it('is one line: logo, name, price and change, and asks for no details', async () => {
    const mock = answers();
    const element = await price({ coin: 'bitcoin', size: 'row' });
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD']);
    expect(part(element, '.cfh-card').classList).toContain('cfh-row');
    expect(part(element, '.cfh-main').textContent).toBe('BitcoinBTC$48,658.04▼−2.55% 24h');
    expect(shown(part(element, '.cfh-sym'))).toBe(false);
    expect(parts(element, '.cfh-say, .cfh-stops')).toHaveLength(0);
  });

  it("puts a note in the change's place for a coin that hardly trades", async () => {
    answers();
    const element = await price({ coin: 'quietcoin', size: 'row' });
    expect(part(element, '.cfh-chg').textContent).toBe('Little trading 24h');
    expect(shown(part(element, '.cfh-per'))).toBe(false);
  });

  it('becomes a card, and a card a row, as the size changes', async () => {
    const mock = answers();
    const element = await price({ coin: 'bitcoin' });
    element.setAttribute('size', 'Row');
    await settle();
    expect(parts(element, '.cfh-stops')).toHaveLength(0);
    element.setAttribute('size', 'huge');
    await settle();
    expect(part(element, '.cfh-card').className).toMatch(/cfh-one/);
    expect(texts(element, '.cfh-stops li')).toHaveLength(4);
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD&detail=1', 'ids=bitcoin&currency=USD']);
  });
});
