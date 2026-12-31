/**
 * Makes the posters of the gallery, src/views/<view>/poster.webp, from the pictures themselves:
 *
 *     node scripts/posters.mjs [view …]      with `npm run dev` running
 *
 * A view may ask for another state than the one in which it opens, in `poster` of its card.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { CARD } from '../e2e/browsers.ts';

const [WIDTH, HEIGHT] = [640, 400];
const port = process.env.PORT ?? 5311;
const wanted = process.argv.slice(2);
const views = readdirSync('src/views', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
const browser = await chromium.launch({ channel: 'chromium', args: CARD });
const page = await browser.newPage({
  viewport: { width: 960, height: 600 },
  reducedMotion: 'reduce',
});
for (const view of wanted.length ? wanted : views) {
  const state = /poster: '(.+)'/.exec(readFileSync(`src/views/${view}/card.ts`, 'utf8'))?.[1] ?? '';
  await page.goto('about:blank');
  await page.goto(`http://localhost:${port}/#/${view}${state && `?${state}`}`);
  await page.locator('canvas').waitFor();
  await page.keyboard.press('h');
  await page.waitForTimeout(1500);
  await page.locator('canvas[data-still]').waitFor({ timeout: 60_000 });
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(
    async ([text, width, height]) => {
      const image = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${text}`)).blob(),
        { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' },
      );
      const canvas = new OffscreenCanvas(width, height);
      canvas.getContext('2d').drawImage(image, 0, 0);
      const bytes = new Uint8Array(
        await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 })).arrayBuffer(),
      );
      return Array.from(bytes);
    },
    [png, WIDTH, HEIGHT],
  );
  writeFileSync(`src/views/${view}/poster.webp`, Uint8Array.from(webp));
  console.log(view, `${(webp.length / 1000).toFixed(1)} kB`);
}
await browser.close();
