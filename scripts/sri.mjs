// Prints the pinned code and its SRI hash for dist/coinfenla-widget.js. With --check, fails unless README.md and docs/code.js
// load the latest of the package's major version from widgets.coinfenla.com (the code a site pastes, no hash), README.md also
// pins the package version there and on jsDelivr, and every integrity hash in it is this file's.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url));
const { version } = JSON.parse(await read('package.json'));
const integrity = `sha384-${createHash('sha384').update(await read('dist/coinfenla-widget.js')).digest('base64')}`;
const latest = `src="https://widgets.coinfenla.com/${version.split('.')[0]}.js"`;
const pinned = `src="https://widgets.coinfenla.com/${version}.js" integrity="${integrity}"`;
const mirror = `src="https://cdn.jsdelivr.net/gh/coinfenla/coinfenla-widget@${version}/dist/coinfenla-widget.js" integrity="${integrity}"`;

if (!process.argv.includes('--check')) {
  console.log(`${pinned}\n${mirror}`);
} else {
  const problems = [];
  for (const [path, codes] of [['README.md', [latest, pinned, mirror]], ['docs/code.js', [latest]]]) {
    const text = String(await read(path));
    problems.push(...codes.filter((code) => !text.includes(code)).map((code) => `${path} should have ${code}`));
    const others = [...text.matchAll(/integrity="([^"]*)"/g)].filter(([, hash]) => hash !== integrity);
    if (others.length) problems.push(`${path}: a hash that isn't this file's: ${others.map(([, hash]) => hash).join(', ')}`);
  }
  if (problems.length) {
    console.error(`${problems.join('\n')}\nRun "npm run sri" and update the code.`);
    process.exit(1);
  }
  console.log(`the code matches dist (${integrity})`);
}
