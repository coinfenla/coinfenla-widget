/**
 * CoinFenla widgets: <coinfenla-price>, <coinfenla-list>, <coinfenla-ticker> and <coinfenla-converter>.
 *
 * Framework-free, no dependencies, Shadow DOM. Every word from the server is written with textContent,
 * never as HTML; links only ever go to www.coinfenla.com, and logos only load from /coin-logos/ on
 * cdn.coinfenla.com. Each element is defined once, even when the script loads twice.
 */
import { CoinfenlaConverter } from './converter';
import { CoinfenlaList } from './list';
import { CoinfenlaPrice } from './price';
import { CoinfenlaTicker } from './ticker';

for (const [name, element] of [
  ['coinfenla-price', CoinfenlaPrice],
  ['coinfenla-list', CoinfenlaList],
  ['coinfenla-ticker', CoinfenlaTicker],
  ['coinfenla-converter', CoinfenlaConverter],
] as const) {
  if (!customElements.get(name)) customElements.define(name, element);
}
