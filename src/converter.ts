/**
 * <coinfenla-converter coin="bitcoin">: two numbers, an amount of the coin and what it is worth, both to type in, and the
 * currency to pick. The maths happens here, from the price the server sends.
 */
import type { Coin } from './api';
import { CURRENCIES, formatAmount, parseAmount } from './format';
import { add, write } from './parts';
import { Widget } from './widget';

/** How large the two numbers are when they have the room, in px. */
const LETTERS = 23;

export class CoinfenlaConverter extends Widget {
  static override observedAttributes = [...Widget.observedAttributes, 'coin'];

  readonly #name: HTMLSpanElement;
  readonly #amount: HTMLInputElement;
  readonly #value: HTMLInputElement;
  readonly #currency: HTMLSelectElement;
  /** Shows a currency the picker doesn't list, such as currency="SEK", so picking any listed one is a change. */
  readonly #unlisted: HTMLOptionElement;
  /** The field the visitor typed in last: the other one follows it. */
  #typed: 'amount' | 'value' = 'amount';
  #coin: Coin | null = null;

  constructor() {
    super('cfh-conv', true, 240);
    const pair = add(this.main, 'div', 'cfh-pair');
    const field = (label: HTMLElement): HTMLInputElement => {
      const input = add(label, 'input', 'cfh-in');
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.spellcheck = false;
      return input;
    };
    const amount = add(pair, 'label');
    this.#name = add(add(amount, 'span', 'cfh-lab'), 'span', 'cfh-cut');
    this.#amount = field(amount);
    this.#amount.value = '1';
    const equals = add(pair, 'span', 'cfh-is');
    equals.textContent = '=';
    equals.setAttribute('aria-hidden', 'true');
    // Not a label round both: a tap on the picker must not go to the field under it.
    const worth = add(pair, 'div');
    const lab = add(worth, 'span', 'cfh-lab');
    this.#currency = add(lab, 'select');
    add(lab, 'span', 'cfh-more-mark');
    this.#currency.setAttribute('aria-label', 'Currency');
    this.#unlisted = add(this.#currency, 'option');
    this.#unlisted.disabled = true;
    for (const code of CURRENCIES) add(this.#currency, 'option').textContent = code;
    this.#value = field(worth);

    for (const [input, typed] of [[this.#amount, 'amount'], [this.#value, 'value']] as const) {
      input.addEventListener('input', () => {
        this.#typed = typed;
        this.#follow();
        this.fit();
      });
    }
    // Another currency keeps the coin amount and asks for the price in it.
    this.#currency.addEventListener('change', () => {
      this.#typed = 'amount';
      this.setAttribute('currency', this.#currency.value);
    });
  }

  protected override paint(coins: Coin[] | null): void {
    this.#coin = coins?.[0] ?? null;
    const coin = this.#coin;
    // While another currency loads, the coin's name stays.
    if (coin) write(this.#name, coin.name);
    const name = this.#name.textContent || 'coin';
    this.card.setAttribute('aria-label', `${coin?.name ?? 'CoinFenla'} converter`);
    const code = coin?.currency ?? this.money();
    const listed = CURRENCIES.includes(code);
    this.#unlisted.textContent = listed ? '' : code;
    this.#unlisted.hidden = listed;
    this.#currency.value = code;
    this.#amount.setAttribute('aria-label', `Amount of ${name}`);
    this.#value.setAttribute('aria-label', `Worth in ${code}`);
    this.#follow();
  }

  /** A long amount in a narrow place: both numbers get smaller until it is whole, never under 16 px, where an iPhone zooms in on a field. */
  protected override fit(): void {
    const fields = [this.#amount, this.#value];
    const size = (px: number): void => {
      for (const { style } of fields) style.fontSize = `${px}px`;
    };
    size(LETTERS);
    size(Math.max(16, Math.floor(LETTERS * Math.min(...fields.map((field) => field.clientWidth / field.scrollWidth)))));
  }

  /** Works out the field the visitor didn't type in last; it stays empty without a price or a number. */
  #follow(): void {
    const coin = this.#coin;
    const amount = this.#typed === 'amount';
    const typed = parseAmount((amount ? this.#amount : this.#value).value);
    const other = amount ? this.#value : this.#amount;
    other.value =
      coin && typed !== null ? formatAmount(amount ? typed * coin.price : typed / coin.price, coin.currency, amount ? 'money' : 'coin') : '';
  }
}
