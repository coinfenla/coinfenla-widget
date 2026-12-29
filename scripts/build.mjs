// Builds dist/coinfenla-widget.js: one minified script, the same bytes on every machine,
// so CI can check that the committed file matches a fresh build and SRI hashes stay valid.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { build, transform } from 'esbuild';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const target = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];

/** Minifies the CSS template in src/styles.ts (the one marked with a css comment). */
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

await build({
  define: { FILES: JSON.stringify(files) },
  entryPoints: ['src/coinfenla-widget.ts'],
  outfile: 'dist/coinfenla-widget.js',
  bundle: true,
  format: 'iife',
  minify: true,
  target,
  charset: 'utf8',
  legalComments: 'none',
  // The server's kit checks that the file starts "/*! coinfenla-widget VERSION |" before it publishes it.
  banner: { js: `/*! coinfenla-widget ${pkg.version} | MIT | (c) 2026 Rudranx Digital Labs | github.com/coinfenla/coinfenla-widget */` },
  plugins: [minifyCss],
  logLevel: 'warning',
});
console.log(`built dist/coinfenla-widget.js (${pkg.version})`);
