import { describe, expect, it, vi } from 'vitest';
import '../src/coinfenla-widget';
import { fixture, freshBase, link, mount, noteText, only, part, parts, queries, respond, settle, state, statusText, stubFetch, useWidgetSetup, wait } from './helpers';

useWidgetSetup();

const converter = (attributes: Record<string, string>) => mount('coinfenla-converter', { api: freshBase(), ...attributes });
const byCurrency = () => stubFetch((url) => only([url.searchParams.get('currency') === 'INR' ? 'coins-inr' : 'coins-usd'], url));
const fields = (element: HTMLElement) => parts(element, 'input') as [HTMLInputElement, HTMLInputElement];
const select = (element: HTMLElement) => part(element, 'select') as HTMLSelectElement;

function type(input: HTMLInputElement, text: string): void {
  input.value = text;
  input.dispatchEvent(new Event('input'));
}
function pick(element: HTMLElement, currency: string): void {
  select(element).value = currency;
  select(element).dispatchEvent(new Event('change'));
}

describe('<coinfenla-converter>', () => {
  it('is two numbers, each with its name, and the currency to pick', async () => {
    const mock = byCurrency();
    const element = await converter({ coin: 'bitcoin' });
    const [amount, value] = fields(element);
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD']);
    expect(part(element, '.cfh-card').getAttribute('aria-label')).toBe('Bitcoin converter');
    expect(part(element, '.cfh-lab').textContent).toBe('Bitcoin');
    expect([amount.value, value.value]).toEqual(['1', '86,091.97']);
    expect([amount, value].map((input) => [input.inputMode, input.autocomplete, input.getAttribute('aria-label')])).toEqual([
      ['decimal', 'off', 'Amount of Bitcoin'],
      ['decimal', 'off', 'Worth in USD'],
    ]);
    const listed = [...select(element).options].filter((option) => !option.hidden);
    expect(listed.map((option) => option.textContent)).toEqual(['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'AUD', 'CHF']);
    expect(select(element).value).toBe('USD');
    expect(link(element).href).toBe('https://www.coinfenla.com/price/bitcoin');
  });

  it('works out either from the other as the visitor types', async () => {
    byCurrency();
    const [amount, value] = fields(await converter({ coin: 'bitcoin' }));
    type(amount, '2');
    expect(value.value).toBe('172,183.94');
    type(value, '1,000');
    expect(amount.value).toBe('0.0116155');
    type(value, '');
    expect(amount.value).toBe('');
    type(amount, 'abc');
    expect(value.value).toBe('');
    type(amount, '0,5');
    expect(value.value).toBe('43,045.99');
  });

  it('keeps the field typed in last when the price refreshes', async () => {
    let price = 0.0123;
    stubFetch(() => {
      const body = fixture('coins-usd') as { coins: { price: number }[] };
      for (const coin of body.coins) coin.price = price;
      return new Response(JSON.stringify(body));
    });
    const [amount, value] = fields(await converter({ coin: 'quietcoin' }));
    type(value, '1');
    expect(amount.value).toBe('81.300813');
    price = 0.025;
    await wait(61_000);
    expect([value.value, amount.value]).toEqual(['1', '40']);
  });

  it('asks again for another currency, keeping the amount, its name and the focus while it loads', async () => {
    const mock = byCurrency();
    const element = await converter({ coin: 'bitcoin' });
    const [amount, value] = fields(element);
    select(element).focus();
    pick(element, 'INR');
    expect(element.getAttribute('currency')).toBe('INR');
    expect(value.value).toBe('');
    expect(part(element, '.cfh-lab').textContent).toBe('Bitcoin');
    expect(element.shadowRoot?.activeElement).toBe(select(element));
    await settle();
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=USD', 'ids=bitcoin&currency=INR']);
    expect([amount.value, value.value]).toEqual(['1', '82,99,733.90']);
    expect(value.getAttribute('aria-label')).toBe('Worth in INR');
  });

  it('follows the currency attribute, and shows one it does not list, so picking any listed one is a change', async () => {
    stubFetch((url) => (url.searchParams.get('currency') === 'SEK' ? respond('error-invalid-currency') : only(['coins-usd'], url)));
    const element = await converter({ coin: 'bitcoin', currency: 'sek' });
    expect(statusText(element)).toBe('Unknown currency. Use one of USD, EUR, GBP, JPY, CNY, INR, AUD or CHF.');
    const [shown] = select(element).selectedOptions;
    expect([shown?.textContent, shown?.disabled]).toEqual(['SEK', true]);
    pick(element, 'USD');
    await settle();
    expect(fields(element)[1].value).toBe('86,091.97');
  });

  it('names the currency its number is in: US dollars where the one asked for has no rate', async () => {
    stubFetch((url) => (url.searchParams.get('currency') === 'EUR' ? respond('error-rate-unavailable') : only(['coins-usd'], url)));
    const element = await converter({ coin: 'bitcoin', currency: 'EUR' });
    expect(select(element).value).toBe('USD');
    expect(fields(element)[1].value).toBe('86,091.97');
    expect(noteText(element)).toBe('In US dollars: no EUR rate now');
  });

  it('keeps its fields while loading and without prices', async () => {
    stubFetch(() => new Promise<Response>(() => undefined));
    const loading = await converter({ coin: 'bitcoin' });
    expect(statusText(loading)).toBe('Loading price…');
    expect(fields(loading).map((input) => input.value)).toEqual(['1', '']);
    expect(part(loading, '.cfh-card').getAttribute('aria-label')).toBe('CoinFenla converter');
    stubFetch(() => respond('error-unknown-coin'));
    const unknown = await converter({ coin: 'not-a-coin' });
    expect(state(unknown)).toBe('error');
    expect(statusText(unknown)).toBe("There's no page for this coin.");
  });
});

describe('currency="auto"', () => {
  it("is the visitor's own, on every widget", async () => {
    const mock = byCurrency();
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Asia/Kolkata' } as Intl.ResolvedDateTimeFormatOptions);
    const element = await converter({ coin: 'bitcoin', currency: 'Auto' });
    expect(select(element).value).toBe('INR');
    expect(fields(element)[1].value).toBe('82,99,733.90');
    await mount('coinfenla-price', { coin: 'ethereum', currency: 'auto', api: freshBase() });
    expect(queries(mock)).toEqual(['ids=bitcoin&currency=INR', 'ids=ethereum&currency=INR&detail=1']);
  });
});
