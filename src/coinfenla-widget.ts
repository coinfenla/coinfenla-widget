/**
 * CoinFenla widgets, version 2: <coinfenla-price>, <coinfenla-chart>, <coinfenla-ticker>, <coinfenla-list>, <coinfenla-movers>
 * and <coinfenla-converter>.
 *
 * Framework-free, no dependencies, Shadow DOM. Every word from the server is written with textContent, never as HTML; the
 * one link is the page's own, and logos only load from /coin-logos/ on widgets.coinfenla.com. Each element is defined once,
 * even when the script loads twice; in a browser without what they need, the page keeps its plain link.
 */
import { CoinfenlaConverter } from './converter';
import { CoinfenlaChart, CoinfenlaMovers } from './drawn';
import { CoinfenlaList } from './list';
import { CoinfenlaPrice } from './price';
import { CoinfenlaTicker } from './ticker';

// Together, exactly the browsers the README names: Chrome and Edge 111, Firefox 115 (113), Safari 16.4.
if ('adoptedStyleSheets' in document && CSS.supports('color', 'color-mix(in srgb,red,red)')) {
  for (const [name, element] of [
    ['coinfenla-price', CoinfenlaPrice],
    ['coinfenla-ticker', CoinfenlaTicker],
    ['coinfenla-list', CoinfenlaList],
    ['coinfenla-converter', CoinfenlaConverter],
    ['coinfenla-chart', CoinfenlaChart],
    ['coinfenla-movers', CoinfenlaMovers],
  ] as const) {
    if (!customElements.get(name)) customElements.define(name, element);
  }
}
