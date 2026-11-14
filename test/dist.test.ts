import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// A string path: under happy-dom, URL is the DOM's class, which node:fs doesn't accept.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
/** The committed build, which CI checks against a fresh one and the CDN serves. */
const built = readFileSync(join(root, 'dist', 'coinfenla-widget.js'), 'utf8');

describe('the built file', () => {
  it("starts with the name and version the server's kit checks before it publishes", () => {
    const [first] = built.split('\n');
    expect(first?.startsWith(`/*! coinfenla-widget ${version} | `)).toBe(true);
    expect(first).toBe(`/*! coinfenla-widget ${version} | MIT | (c) 2026 Rudranx Digital Labs | github.com/coinfenla/coinfenla-widget */`);
  });

  it('defines the four tags, and reads no --cfh- property (that prefix is for the classes inside the shadow root)', () => {
    for (const kind of ['price', 'list', 'ticker', 'converter']) expect(built).toContain(`"coinfenla-${kind}"`);
    expect(built).not.toMatch(/--cfh-/);
  });
});
