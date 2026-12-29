import { describe, expect, it } from 'vitest';
import { attributesOf, codeOf, heightOf, SCRIPT, type Choice } from '../docs/code.js';

const code = (choice: Choice): string => codeOf(choice).split('\n')[1] ?? '';

describe('the code a site pastes', () => {
  it('is the script and one element, with its place kept and the one link in plain sight', () => {
    expect(codeOf({ widget: 'price', coin: 'ethereum' })).toBe(
      `${SCRIPT}\n<coinfenla-price coin="ethereum" style="display:block;min-height:256px">Data by <a href="https://www.coinfenla.com/price/ethereum" target="_blank">CoinFenla</a></coinfenla-price>`,
    );
    expect(SCRIPT).toBe('<script async src="https://widgets.coinfenla.com/2.js"></script>');
    expect(code({ widget: 'ticker' })).toBe(
      '<coinfenla-ticker style="display:block;min-height:clamp(54px,(363px - 100vw)*99,80px)">Data by <a href="https://www.coinfenla.com/" target="_blank">CoinFenla</a></coinfenla-ticker>',
    );
    expect(code({ widget: 'chart', coin: 'solana', mode: 'advanced' })).toBe(
      '<coinfenla-chart coin="solana" mode="advanced" style="display:block;min-height:430px">Data by <a href="https://www.coinfenla.com/price/solana" target="_blank">CoinFenla</a></coinfenla-chart>',
    );
    expect(code({ widget: 'movers' })).toBe('<coinfenla-movers style="display:block;min-height:300px">Data by <a href="https://www.coinfenla.com/" target="_blank">CoinFenla</a></coinfenla-movers>');
  });

  it('names only what differs from the defaults, and nothing another kind of widget has', () => {
    const all: Choice = {
      widget: 'list',
      size: 'row',
      coin: 'bitcoin',
      show: 'gainers',
      count: 3,
      currency: 'auto',
      hide: ['week', 'cents'],
      tap: 'none',
      move: 'still',
      look: 'blocks',
      box: 'outline',
      width: 320,
    };
    expect(attributesOf({ widget: 'list', count: 5, currency: 'USD', hide: [], show: '', tap: '', box: '' })).toEqual([]);
    expect(attributesOf(all)).toEqual([
      ['show', 'gainers'],
      ['top', '3'],
      ['currency', 'auto'],
      ['hide', 'week,cents'],
      ['tap', 'none'],
      ['box', 'outline'],
      ['width', '320'],
    ]);
    expect(attributesOf({ ...all, widget: 'ticker', coins: ['bitcoin', 'xrp'] }).slice(0, 2)).toEqual([
      ['coins', 'bitcoin,xrp'],
      ['currency', 'auto'],
    ]);
    expect(attributesOf({ widget: 'ticker', move: 'scroll', look: 'blocks', count: 10 })).toEqual([['move', 'scroll']]);
    expect(attributesOf({ widget: 'converter' })).toEqual([['coin', 'bitcoin']]);
    expect(attributesOf({ widget: 'chart', coin: 'xrp', mode: 'simple', period: '24h', size: 'coin', count: 5 })).toEqual([['coin', 'xrp']]);
    expect(attributesOf({ widget: 'chart', mode: 'advanced', period: '1y', currency: 'INR' })).toEqual([['coin', 'bitcoin'], ['mode', 'advanced'], ['period', '1y'], ['currency', 'INR']]);
    expect(attributesOf({ widget: 'price', size: 'coin', mode: 'advanced', period: '7d' })).toEqual([['coin', 'bitcoin'], ['size', 'coin']]);
    expect(attributesOf({ ...all, widget: 'movers' })).toEqual([['currency', 'auto'], ['hide', 'week,cents'], ['box', 'outline'], ['width', '320']]);
  });

  it("carries the site's own pages, colours and font, written so that no page breaks", () => {
    expect(code({ widget: 'list', link: 'https://example.com/?a=1&coin={coin}', tap: 'none', own: { ink: '#222', font: '"My Font", serif' } })).toContain(
      ' link="https://example.com/?a=1&amp;coin={coin}" style="display:block;min-height:300px;--coinfenla-ink:#222;--coinfenla-font:&quot;My Font&quot;, serif"',
    );
  });

  it('keeps the place of what is shown', () => {
    expect(heightOf({ widget: 'price', hide: ['sentence', 'line', 'cents'], box: 'filled' })).toBe('154px');
    expect(heightOf({ widget: 'list', coins: ['bitcoin', 'xrp'] })).toBe('138px');
    expect(heightOf({ widget: 'list', count: 10, box: 'outline' })).toBe('598px');
    expect(heightOf({ widget: 'price', size: 'row', width: 300 })).toBe('72px');
    expect(heightOf({ widget: 'ticker', width: 600 })).toBe('54px');
    expect([heightOf({ widget: 'chart' }), heightOf({ widget: 'chart', box: 'filled' }), heightOf({ widget: 'movers' }), heightOf({ widget: 'price', size: 'coin', hide: ['sentence'], box: 'outline' })]).toEqual(['430px', '456px', '300px', '228px']);
  });
});
