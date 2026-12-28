// The size budget: dist/coinfenla-widget.js (all four widgets) at most 16,384 bytes gzipped (level 9), and 15,360 as Brotli, which
// every browser the widgets support takes and widgets.coinfenla.com sends.
import { readFile } from 'node:fs/promises';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const file = await readFile(new URL('../dist/coinfenla-widget.js', import.meta.url));
const sizes = [
  ['gzipped', gzipSync(file, { level: 9 }).length, 16_384],
  ['as Brotli', brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: file.length } }).length, 15_360],
];
console.log(`dist/coinfenla-widget.js: ${file.length} bytes, ${sizes.map(([how, size, budget]) => `${size} ${how} (budget ${budget})`).join(', ')}`);
const over = sizes.filter(([, size, budget]) => size > budget);
if (over.length) {
  console.error(over.map(([how, size, budget]) => `Over budget by ${size - budget} bytes ${how}.`).join('\n'));
  process.exit(1);
}
