// Nothing unused: every cfh-* class in src/styles.ts is used by the render code (every other file in src/)
// and every class the render code uses is styled; every tone src/look.ts works out (--cfh-*) is read, and every one read is
// worked out.
import { readdir, readFile } from 'node:fs/promises';
import { TONES } from '../src/look.ts';
import { css } from '../src/styles.ts';

const folder = new URL('../src/', import.meta.url);
const files = (await readdir(folder)).filter((name) => name.endsWith('.ts') && name !== 'styles.ts');
const render = (await Promise.all(files.map((name) => readFile(new URL(name, folder), 'utf8'))))
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

const words = (text, pattern) => new Set(Array.from(text.matchAll(pattern), (m) => m[1]));
// The render code styles a few itself: a widget's own colours and speed, and the probe.
const styled = words(css + render, /\.(cfh-[a-z0-9-]+)(?=[ ,:.){>+[])/g);
const used = words(render, /(?<![\w-])(cfh-[a-z0-9-]+)/g);
const defined = new Set(TONES);
const referenced = words(css, /var\(--cfh-([a-z0-9-]+)\)/g);

const problems = [
  ...[...styled].filter((c) => !used.has(c)).map((c) => `.${c} is styled but never rendered`),
  ...[...used].filter((c) => !styled.has(c)).map((c) => `${c} is rendered but has no style`),
  ...[...defined].filter((t) => !referenced.has(t)).map((t) => `--cfh-${t} is worked out but never used`),
  ...[...referenced].filter((t) => !defined.has(t)).map((t) => `--cfh-${t} is used but never worked out`),
];

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`unused CSS: none (${styled.size} classes in ${files.length} files, ${defined.size} tones)`);
