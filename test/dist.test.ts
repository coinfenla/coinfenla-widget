import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// A string path: under happy-dom, URL is the DOM's class, which node:fs doesn't accept.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
/** The committed build, which CI checks against a fresh one and the CDN serves. */
const read = (name: string): string => readFileSync(join(root, 'dist', name), 'utf8');
const built = read('coinfenla-widget.js');

describe('the built file', () => {
  it("starts with the name and version the server's kit checks before it publishes", () => {
    const [first] = built.split('\n');
    expect(first?.startsWith(`/*! coinfenla-widget ${version} | `)).toBe(true);
    expect(first).toBe(`/*! coinfenla-widget ${version} | MIT | (c) 2026 Rudranx Digital Labs | github.com/coinfenla/coinfenla-widget */`);
  });

  it('defines the six tags in one classic script, which any page can load with async', () => {
    for (const kind of ['price', 'chart', 'list', 'movers', 'ticker', 'converter']) expect(built).toContain(`"coinfenla-${kind}"`);
    expect(built).not.toMatch(/^(import|export)\b/m);
  });

  it('knows the files with the other drawings by their version and their hashes, and none of another version lies there', () => {
    const files = ['chart', 'coin'].map((part) => `${version}-${part}.js`);
    expect(readdirSync(join(root, 'dist')).sort()).toEqual([...files, 'coinfenla-widget.js']);
    for (const name of files) {
      const hash = createHash('sha384').update(read(name)).digest('base64');
      expect(built).toContain(`["${name}","sha384-${hash}"]`);
      expect(read(name).split('\n')[0]).toBe(`/*! coinfenla-widget ${name.replace('-', ' ').replace('.js', '')} | MIT | (c) 2026 Rudranx Digital Labs | github.com/coinfenla/coinfenla-widget */`);
      expect(read(name)).not.toMatch(/^(import|export)\b/m);
    }
  });
});
