import { describe, expect, it } from 'vitest';
import '../src/coinfenla-widget';
import { freshBase, link, mount, only, part, parts, settle, shown, stubFetch, useWidgetSetup } from './helpers';

useWidgetSetup();

const LINK = '<a href="https://www.coinfenla.com/price/bitcoin">CoinFenla</a>';
const HOME = '<a href="https://www.coinfenla.com/">CoinFenla</a>';

/** A page with this code in it, its widgets asking a mock. */
async function page(code: string): Promise<HTMLElement[]> {
  stubFetch((url) => only(['coins-2-top'], url));
  const api = freshBase();
  document.body.innerHTML = code.replaceAll('<coinfenla-', '<x-').replaceAll('</coinfenla-', '</x-');
  // Made the way a page makes them: with their attributes and what stands in them.
  const made: HTMLElement[] = [];
  for (const old of document.body.querySelectorAll('*')) {
    if (!old.localName.startsWith('x-')) continue;
    const element = document.createElement(old.localName.replace('x-', 'coinfenla-'));
    for (const { name, value } of old.attributes) element.setAttribute(name, value);
    element.setAttribute('api', api);
    element.append(...old.childNodes);
    old.replaceWith(element);
    made.push(element);
  }
  await settle();
  return made;
}
const credit = (element: Element) => part(element, '.cfh-by');
const slots = (element: Element) => parts(element, 'slot') as HTMLSlotElement[];
/** Every link there is, in the page and in every widget. */
const links = (elements: Element[]) => [...document.querySelectorAll('a'), ...elements.flatMap((element) => parts(element, 'a'))];

describe('the credit', () => {
  it("is the page's own link, shown in its place: the only link there is", async () => {
    const [element] = await page(`<coinfenla-price coin="bitcoin">Data by ${LINK}</coinfenla-price>`);
    if (!element) throw new Error('no widget');
    const [words, name] = slots(element);
    expect(name?.assignedNodes()).toEqual([element.querySelector('a')]);
    expect(words?.assignedNodes().map((node) => node.textContent)).toEqual(['Data by ']);
    expect(shown(credit(element))).toBe(true);
    expect(links([element])).toHaveLength(1);
    // Nothing of the page's was touched.
    expect(element.innerHTML).toBe(`Data by ${LINK}`);
  });

  it("keeps the site's own words, says \"Data by\" where there are none, and never says it twice", async () => {
    const [own, bare, whole] = await page(
      `<coinfenla-price coin="bitcoin">Prices from ${LINK}</coinfenla-price><coinfenla-price coin="bitcoin">${LINK}</coinfenla-price>` +
        '<coinfenla-price coin="bitcoin"><a href="https://www.coinfenla.com/">Data by CoinFenla</a></coinfenla-price>',
    );
    if (!own || !bare || !whole) throw new Error('no widgets');
    expect(slots(own)[0]?.assignedNodes()[0]?.textContent).toBe('Prices from ');
    expect(slots(bare)[0]?.assignedNodes()).toEqual([]);
    expect(slots(bare)[0]?.textContent).toBe('Data by ');
    expect(slots(bare)[0]?.hidden).toBe(false);
    expect(slots(whole)[0]?.hidden).toBe(true);
  });

  it('is drawn by the widget, nofollow, for a page without one', async () => {
    const [element] = await page('<coinfenla-price coin="bitcoin"></coinfenla-price>');
    if (!element) throw new Error('no widget');
    expect(credit(element).textContent).toBe('Data by CoinFenla');
    expect(link(element).href).toBe('https://www.coinfenla.com/price/bitcoin');
    expect([link(element).rel, link(element).target]).toEqual(['nofollow noopener', '_blank']);
    expect(links([element])).toHaveLength(1);
  });

  it("isn't a link that leads anywhere else", async () => {
    for (const href of ['https://example.com/', 'https://coinfenla.com.example/', 'javascript:alert(1)']) {
      const [element] = await page(`<coinfenla-price coin="bitcoin">Data by <a href="${href}">CoinFenla</a></coinfenla-price>`);
      if (!element) throw new Error('no widget');
      expect(link(element).href, href).toBe('https://www.coinfenla.com/price/bitcoin');
    }
  });

  it('is found inside what an editor wrapped around it, and in an old address', async () => {
    const [wrapped] = await page('<coinfenla-price coin="bitcoin"><p>Data by <b><a href="http://www.coinfenla.com/">CoinFenla</a></b></p></coinfenla-price>');
    if (!wrapped) throw new Error('no widget');
    expect(slots(wrapped)[1]?.assignedNodes()).toEqual([wrapped.querySelector('p')]);
    // The paragraph has the words already.
    expect(shown(slots(wrapped)[0] as Element)).toBe(false);
    expect(parts(wrapped, 'a')).toHaveLength(0);
  });

  it('is found when it comes after the widget, and drawn when it goes', async () => {
    const [element] = await page('<coinfenla-list top="3"></coinfenla-list>');
    if (!element) throw new Error('no widget');
    expect(link(element).href).toBe('https://www.coinfenla.com/');
    element.innerHTML = `Data by ${HOME}`;
    await settle();
    expect(parts(element, 'a')).toHaveLength(0);
    expect(slots(element)[1]?.assignedNodes()).toEqual([element.querySelector('a')]);
    element.replaceChildren();
    await settle();
    expect(parts(element, 'a')).toHaveLength(1);
  });
});

describe('one credit a page', () => {
  it('is enough: beside a widget with the link, those without one show none, and take no room for it', async () => {
    const [ticker, price, list] = await page(
      `<coinfenla-ticker top="3"></coinfenla-ticker><coinfenla-price coin="bitcoin">Data by ${LINK}</coinfenla-price><coinfenla-list top="3"></coinfenla-list>`,
    );
    if (!ticker || !price || !list) throw new Error('no widgets');
    expect([ticker, price, list].map((element) => shown(credit(element)))).toEqual([false, true, false]);
    expect([ticker, price, list].map((element) => shown(part(element, '.cfh-foot')))).toEqual([false, true, false]);
  });

  it('stands under the first widget when no code has it', async () => {
    const [first, second] = await page('<coinfenla-ticker top="3"></coinfenla-ticker><coinfenla-list top="3"></coinfenla-list>');
    if (!first || !second) throw new Error('no widgets');
    expect([first, second].map((element) => shown(credit(element)))).toEqual([true, false]);
  });

  it('is never lost: when the widget that has it goes, the next one shows it', async () => {
    const [first, second] = await page(`<coinfenla-price coin="bitcoin">Data by ${LINK}</coinfenla-price><coinfenla-list top="3"></coinfenla-list>`);
    if (!first || !second) throw new Error('no widgets');
    first.remove();
    expect(shown(credit(second))).toBe(true);
    document.body.prepend(first);
    expect([first, second].map((element) => shown(credit(element)))).toEqual([true, false]);
  });

  it('leads to the home page from a list, and from a price card whose coin has no page', async () => {
    const [element] = await page('<coinfenla-price coin="no-such-coin"></coinfenla-price>');
    if (!element) throw new Error('no widget');
    expect(link(element).href).toBe('https://www.coinfenla.com/');
    const list = await mount('coinfenla-list', { top: '3', api: freshBase() });
    // Only the first shows the credit, and the other has no link in it at all, not even a hidden one.
    expect(parts(list, 'a')).toEqual([]);
    element.remove();
    expect(link(list).href).toBe('https://www.coinfenla.com/');
  });
});
