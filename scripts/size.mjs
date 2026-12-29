// The size budgets, as Brotli, which every browser the widgets support takes, and widgets.coinfenla.com and jsDelivr send: 16 KB for
// the script every page loads, 6 KB for the chart's file and 4 KB for the coins in 3D, which only pages with such a widget load.
import { readFile } from 'node:fs/promises';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
for (const [name, budget] of [['coinfenla-widget.js', 16_384], [`${version}-chart.js`, 6_144], [`${version}-coin.js`, 4_096]]) {
  const file = await readFile(new URL(`../dist/${name}`, import.meta.url));
  const size = brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: file.length } }).length;
  console.log(`dist/${name}: ${size} bytes as Brotli (budget ${budget}); ${gzipSync(file, { level: 9 }).length} gzipped, ${file.length} as it is`);
  if (size <= budget) continue;
  console.error(`Over budget by ${size - budget} bytes.`);
  process.exitCode = 1;
}
