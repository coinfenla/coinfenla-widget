// The size budget: dist/coinfenla-widget.js (all four widgets) at most 15,360 bytes as Brotli, which every browser the widgets
// support takes, and widgets.coinfenla.com and jsDelivr send.
import { readFile } from 'node:fs/promises';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const BUDGET = 15_360;
const file = await readFile(new URL('../dist/coinfenla-widget.js', import.meta.url));
const size = brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: file.length } }).length;
console.log(`dist/coinfenla-widget.js: ${size} bytes as Brotli (budget ${BUDGET}); ${gzipSync(file, { level: 9 }).length} gzipped, ${file.length} as it is`);
if (size > BUDGET) {
  console.error(`Over budget by ${size - BUDGET} bytes.`);
  process.exit(1);
}
