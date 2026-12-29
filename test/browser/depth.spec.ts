/**
 * The depth of a coin in 3D, in a file of its own: the test tool paints its pictures of Safari's engine without the layers that have depth, so on a Mac this
 * looks at the screen itself, and needs a browser that shows there. The picture stays in test-results/ (the workflow keeps the Mac's).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { API, box, LINK, offline, ready, site } from './pages';

const MAC = process.platform === 'darwin';
test.use({ headless: !MAC });
test.beforeEach(({ page }) => offline(page));

test('a coin has depth: lying there it is higher than a flat picture of it, by its edge', async ({ page, browserName }, info) => {
  test.skip(browserName === 'webkit' && !MAC, 'no depth in the pictures of this engine');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 640, height: 420 });
  await site(page, `<div style="width: 600px"><coinfenla-movers api="${API}">Data by ${LINK}</coinfenla-movers></div>`, 'body { background: #fff }');
  await ready(page);
  const stage = page.locator('coinfenla-movers .cfh-fallen');
  await stage.locator('.cfh-shadow').evaluate((node) => {
    node.remove();
  });
  const size = await stage.locator('.cfh-disc').evaluate((node) => (node as HTMLElement).offsetHeight);
  const place = await box(stage);
  // A bar across the page over the coin and one under it, to find them on a whole screen and to know its scale
  await page.evaluate(({ y, height }) => {
    for (const top of [y - 6, y + height]) {
      const bar = document.body.appendChild(document.createElement('div'));
      bar.style.cssText = `position:absolute;left:0;top:${String(top)}px;width:100vw;height:6px;background:#f0f`;
    }
  }, place);
  const file = info.outputPath('coins.png');
  if (MAC) {
    await page.bringToFront();
    await page.waitForTimeout(2_000);
    execFileSync('screencapture', ['-x', file]);
  } else await page.screenshot({ path: file });
  const seen = await page.evaluate(
    async ({ data, x, width }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.width, image.height];
      const context = canvas.getContext('2d');
      if (!context) return 'no canvas';
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      const colour = (across: number, down: number): number[] => [...pixels.subarray((down * image.width + across) * 4, (down * image.width + across) * 4 + 3)];
      // A bar is one colour from side to side, whatever the screen makes of it
      const bars: { down: number; start: number; long: number }[] = [];
      for (let down = 0; down < image.height; down++) {
        let start = 0;
        let first = colour(0, down);
        for (let across = 1; across <= image.width; across++) {
          const here = across < image.width ? colour(across, down) : [];
          if (here.length && here.every((value, i) => Math.abs(value - (first[i] ?? 0)) < 4)) continue;
          const [red = 0, green = 0, blue = 0] = first;
          if (across - start >= innerWidth - 8 && Math.min(red, blue) - green > 100) bars.push({ down, start, long: across - start });
          [start, first] = [across, here];
        }
      }
      const [over, under] = [bars.find((bar, i) => bars[i + 1]?.down !== bar.down + 1), bars.filter((bar, i) => bars[i - 1]?.down !== bar.down - 1).at(-1)];
      if (!over || !under || over === under) return `the page isn't in the picture of ${String(image.width)} by ${String(image.height)}: ${String(bars.length)} lines of a bar`;
      const scale = over.long / innerWidth;
      const [from, to] = [Math.ceil(over.start + x * scale), Math.floor(over.start + (x + width) * scale)];
      let lines = 0;
      for (let down = over.down + 1; down < under.down; down++) if (Array.from({ length: to - from }, (_, i) => colour(from + i, down)[1] ?? 255).some((green) => green < 200)) lines++;
      return lines / scale;
    },
    { data: readFileSync(file).toString('base64'), ...place },
  );
  const flat = size * Math.cos((66 * Math.PI) / 180);
  expect(seen).toEqual(expect.any(Number));
  expect(seen).toBeGreaterThan(flat + 10);
  expect(seen).toBeLessThan(flat + 24);
});
