/** Two kinds with a drawing of their own (src/late.ts), each built on the plain one it is where its file can't be had. */
import type { Want } from './api';
import type { File } from './late';
import { CoinfenlaList } from './list';
import { CoinfenlaPrice } from './price';

/** <coinfenla-chart coin="bitcoin" mode="advanced" period="1y">: one coin's chart (src/chart.ts), else its price card. */
export class CoinfenlaChart extends CoinfenlaPrice {
  static override observedAttributes = [...CoinfenlaPrice.observedAttributes, 'mode', 'period'];

  protected override drawnBy(): readonly [file: File, kind: string] {
    return ['chart', 'cfh-chart'];
  }
}

/** <coinfenla-movers>: the coin that rose the most today stands, the one that fell the most has fallen over (src/coin.ts), else both in a list. */
export class CoinfenlaMovers extends CoinfenlaList {
  protected override drawnBy(): readonly [file: File, kind: string] {
    return ['coin', 'cfh-movers'];
  }
  protected override wants(): Want[] {
    return [
      { show: 'gainers', count: 1 },
      { show: 'losers', count: 1 },
    ];
  }
}
