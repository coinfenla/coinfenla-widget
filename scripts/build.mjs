// Builds dist/: the script, and the files it asks for where a chart or a coin in 3D stands. Minified, and the same bytes on every
// machine, so CI can check that the committed files match a fresh build, and the SRI hashes stay valid.
import { createHash } from 'node:crypto';
import { readdir, readFile, rm } from 'node:fs/promises';
import { build, transform } from 'esbuild';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const target = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];

/** Minifies the CSS templates in src/styles.ts and src/*-styles.ts (marked with a css comment). */
const minifyCss = {
  name: 'minify-css',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/][\w-]*styles\.ts$/ }, async (args) => {
      const source = (await readFile(args.path, 'utf8')).replace(/\r\n/g, '\n');
      const match = /\/\* css \*\/ `([^`$]*)`/.exec(source);
      if (!match) throw new Error(`${args.path}: no /* css */ template found`);
      const { code } = await transform(match[1], { loader: 'css', minify: true, target });
      // A function, so a "$" in the CSS can never act as a replacement pattern.
      return { contents: source.replace(match[0], () => JSON.stringify(code.trim())), loader: 'ts' };
    });
  },
};

const banner = (file) => ({ js: `/*! coinfenla-widget ${file} | MIT | (c) 2026 Rudranx Digital Labs | github.com/coinfenla/coinfenla-widget */` });
const shared = { bundle: true, format: 'iife', minify: true, target, charset: 'utf8', legalComments: 'none', plugins: [minifyCss], logLevel: 'warning' };

// The files the first script asks for where they are needed, by name and hash (src/late.ts).
const files = {};
for (const part of ['chart', 'coin']) {
  const name = `${pkg.version}-${part}.js`;
  await build({ ...shared, entryPoints: [`src/${part}.ts`], outfile: `dist/${name}`, banner: banner(`${pkg.version} ${part}`) });
  files[part] = [name, `sha384-${createHash('sha384').update(await readFile(new URL(`../dist/${name}`, import.meta.url))).digest('base64')}`];
}

// The server's kit checks that the first script starts "/*! coinfenla-widget VERSION |" before it publishes it.
await build({
  ...shared,
  define: { FILES: JSON.stringify(files) },
  entryPoints: ['src/coinfenla-widget.ts'],
  outfile: 'dist/coinfenla-widget.js',
  banner: banner(pkg.version),
});
// The files of another version belong to that version's tag.
const old = (await readdir(new URL('../dist/', import.meta.url))).filter((name) => /^\d.*-(chart|coin)\.js$/.test(name) && !name.startsWith(`${pkg.version}-`));
await Promise.all(old.map((name) => rm(new URL(`../dist/${name}`, import.meta.url))));
console.log(`built dist/coinfenla-widget.js, ${Object.values(files).map(([name]) => `dist/${name}`).join(' and ')} (${pkg.version})`);
