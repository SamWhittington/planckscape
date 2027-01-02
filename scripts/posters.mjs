/**
 * Makes the posters of the gallery, src/views/<view>/poster.webp, from the pictures themselves:
 *
 *     node scripts/posters.mjs [view …]      with `npm run dev` running
 *
 * A view may ask for another state than the one in which it opens, in `poster` of its card. With `--share`
 * it lays the posters out as docs/atlas.jpg, for the readme, and as public/share.jpg, for links to the tool.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { CARD } from '../e2e/browsers.ts';

const [WIDTH, HEIGHT] = [640, 400];
const port = process.env.PORT ?? 5311;
const wanted = process.argv.slice(2).filter((a) => a !== '--share');
const share = process.argv.includes('--share');
const views = readdirSync('src/views', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
const browser = await chromium.launch({ channel: 'chromium', args: CARD });
const page = await browser.newPage({
  viewport: { width: 960, height: 600 },
  reducedMotion: 'reduce',
});
for (const view of wanted.length || share ? wanted : views) {
  const state =
    /poster:\s*'(.+)'/.exec(readFileSync(`src/views/${view}/card.ts`, 'utf8'))?.[1] ?? '';
  await page.goto('about:blank');
  await page.goto(`http://localhost:${port}/#/${view}${state && `?${state}`}`);
  await page.locator('canvas').waitFor();
  await page.keyboard.press('h');
  await page.waitForTimeout(1500);
  await page.locator('canvas[data-still][data-told]').waitFor({ timeout: 60_000 });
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
if (share) {
  const order = (v) =>
    Number(/order: (\d+)/.exec(readFileSync(`src/views/${v}/card.ts`, 'utf8'))[1]);
  const posters = views
    .filter((v) => existsSync(`src/views/${v}/poster.webp`))
    .sort((a, b) => order(a) - order(b))
    .map((v) => `data:image/webp;base64,${readFileSync(`src/views/${v}/poster.webp`, 'base64')}`);
  const lay = async (file, width, height, body) => {
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<style>body{margin:0;background:#05070b;overflow:hidden}img{display:block}</style>${body}`,
    );
    await page.screenshot({ path: file, type: 'jpeg', quality: 84 });
    console.log(file);
  };
  // The first is twice as wide, so that all of them fill the rows.
  const columns = 4;
  const rows = Math.ceil((posters.length + 1) / columns);
  const grid = posters.map((p, i) =>
    i
      ? `<img src="${p}" width="396" height="248">`
      : `<img src="${p}" width="796" height="248" style="grid-column:span 2;object-fit:cover">`,
  );
  await lay(
    'docs/atlas.jpg',
    1608,
    252 * rows + 4,
    `<div style="display:grid;grid-template-columns:repeat(${columns},396px);gap:4px;padding:4px">${grid.join('')}</div>`,
  );
  await lay(
    'public/share.jpg',
    1200,
    630,
    `<img src="${posters[0]}" style="width:1200px;height:750px;object-fit:cover;margin-top:-50px">
    <p style="position:absolute;left:56px;bottom:20px;margin:0;font:64px Georgia,serif;color:#f1ead9;text-shadow:0 2px 24px #000">Planckscape<br><span style="font-size:28px;color:#c9c2b2">An atlas of quantum spacetimes</span></p>`,
  );
}
await browser.close();
