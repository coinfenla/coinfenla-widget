// Nothing unused: every cfh-* class in src/styles.ts is used by the render code (every other file in src/)
// and every class the render code uses is styled; every --coinfenla-* property the sheet defines (the theme tokens,
// the radius and the font) is used, and every one used is defined.
import { readdir, readFile } from 'node:fs/promises';
import { css } from '../src/styles.ts';

const folder = new URL('../src/', import.meta.url);
const files = (await readdir(folder)).filter((name) => name.endsWith('.ts') && name !== 'styles.ts');
const render = (await Promise.all(files.map((name) => readFile(new URL(name, folder), 'utf8'))))
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

const words = (text, pattern) => new Set(Array.from(text.matchAll(pattern), (m) => m[1]));
const styled = words(css, /\.(cfh-[a-z0-9-]+)/g);
const used = words(render, /(?<![\w-])(cfh-[a-z0-9-]+)/g);
const defined = words(css, /--(coinfenla-[a-z0-9-]+)\s*:/g);
const referenced = words(css, /var\(--(coinfenla-[a-z0-9-]+)\)/g);

const problems = [
  ...[...styled].filter((c) => !used.has(c)).map((c) => `.${c} is styled but never rendered`),
  ...[...used].filter((c) => !styled.has(c)).map((c) => `${c} is rendered but has no style`),
  ...[...defined].filter((t) => !referenced.has(t)).map((t) => `--${t} is defined but never used`),
  ...[...referenced].filter((t) => !defined.has(t)).map((t) => `--${t} is used but never defined`),
];

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`unused CSS: none (${styled.size} classes in ${files.length} files, ${defined.size} properties)`);
