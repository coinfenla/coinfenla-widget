// Nothing unused: every cfh-* class of the sheets (src/styles.ts, src/*-styles.ts) is used by the render code (every other file in
// src/) and every class the render code uses is styled; every tone src/look.ts works out (--cfh-*) is read, and every one read is
// worked out. A file with a drawing of its own stands on the first script's sheet; what only that file needs is in its own.
import { readdir, readFile } from 'node:fs/promises';
import { css as chart } from '../src/chart-styles.ts';
import { css as coin } from '../src/coin-styles.ts';
import { TONES } from '../src/look.ts';
import { css } from '../src/styles.ts';

const folder = new URL('../src/', import.meta.url);
/** The render code of some files, without its comments. */
const code = async (names) => (await Promise.all(names.map((name) => readFile(new URL(name, folder), 'utf8')))).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const words = (text, pattern) => new Set(Array.from(text.matchAll(pattern), (m) => m[1]));
// The render code styles a few itself: a widget's own colours and speed, and the probe.
const stylesOf = (text) => words(text, /\.(cfh-[a-z0-9-]+)(?=[ ,:.){>+[])/g);
const usesOf = (text) => words(text, /(?<![\w-])(cfh-[a-z0-9-]+)/g);

const files = (await readdir(folder)).filter((name) => name.endsWith('.ts') && !name.endsWith('styles.ts'));
const own = { 'chart.ts': chart, 'coin.ts': coin };
const first = await code(files.filter((name) => !(name in own)));
const styled = stylesOf(css + first);
const used = usesOf(first);
const referenced = words(css + chart + coin, /var\(--cfh-([a-z0-9-]+)\)/g);

const problems = [
  ...[...styled].filter((c) => !used.has(c)).map((c) => `.${c} is styled but never rendered`),
  ...[...used].filter((c) => !styled.has(c)).map((c) => `${c} is rendered but has no style`),
  ...TONES.filter((t) => !referenced.has(t)).map((t) => `--cfh-${t} is worked out but never used`),
  ...[...referenced].filter((t) => !TONES.includes(t)).map((t) => `--cfh-${t} is used but never worked out`),
];
for (const [name, sheet] of Object.entries(own)) {
  const [has, uses] = [stylesOf(sheet), usesOf(await code([name]))];
  problems.push(
    ...[...has].filter((c) => !uses.has(c) && !styled.has(c)).map((c) => `.${c} is styled for ${name} but never rendered`),
    ...[...uses].filter((c) => !has.has(c) && !styled.has(c)).map((c) => `${c} is rendered by ${name} but has no style`),
  );
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`unused CSS: none (${styled.size} classes in ${files.length} files, ${TONES.length} tones)`);
