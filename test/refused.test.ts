import { expect, it, vi } from 'vitest';
import '../src/coinfenla-widget';
import type { Carrier } from '../src/late';
import { freshBase, mount, only, part, parts, settle, state, stubFetch, useWidgetSetup, wait } from './helpers';

useWidgetSetup();

it('a chart whose file never comes is the price card, and asks four times in all', async () => {
  const asked: Carrier[] = [];
  vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
    asked.push(...(nodes as Carrier[]));
  });
  stubFetch((url) => only(['coins-2-top'], url));
  const chart = await mount('coinfenla-chart', { coin: 'bitcoin', mode: 'advanced', api: freshBase() });
  for (let i = 0; i < 4; i++) {
    expect(asked).toHaveLength(i + 1);
    asked[i]?.onerror?.('refused');
    await settle();
    expect([state(chart), part(chart, '.cfh-card').classList.contains('cfh-late'), part(chart, '.cfh-fig').textContent, parts(chart, '.cfh-stops li').length]).toEqual(['data', false, '$48,658.04', 4]);
    await wait(60_000);
  }
  await wait(180_000);
  expect(asked).toHaveLength(4);
});
