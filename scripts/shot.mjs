/**
 * Takes pictures of the tool on the real graphics card, from the server of `npm run dev`:
 *
 *     node scripts/shot.mjs out.png 'black-hole?spin=0.5' [--size 1440x900] [--browser firefox] [--bare]
 *                           [--dpr 1] [--at 2.5] [--keys c] [--page explain] [--touch]
 *
 * It waits until the picture rests, or for `--at` seconds with time running. Prints the readings,
 * and whatever the console says: a warning is a fault.
 */
import { chromium, firefox, webkit } from '@playwright/test';
import { parseArgs } from 'node:util';
import { CARD, firefoxHome } from '../e2e/browsers.ts';

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: 'string', default: '1440x900' },
    browser: { type: 'string', default: 'chromium' },
    bare: { type: 'boolean' },
    dpr: { type: 'string', default: '2' },
    at: { type: 'string' },
    keys: { type: 'string', default: '' },
    page: { type: 'string' },
    touch: { type: 'boolean' },
    port: { type: 'string', default: '5311' },
  },
});
const [out, ...views] = positionals;
const [width, height] = v.size.split('x').map(Number);
const options = {
  chromium: { channel: 'chromium', args: CARD },
  firefox: { env: firefoxHome() },
  webkit: {},
}[v.browser];
const browser = await { chromium, firefox, webkit }[v.browser].launch(options);
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: Number(v.dpr),
  hasTouch: v.touch,
  reducedMotion: v.at ? 'no-preference' : 'reduce',
});
const page = await context.newPage();
page.on(
  'console',
  (m) =>
    m.type() !== 'debug' &&
    m.type() !== 'info' &&
    console.log(`${m.type()}: ${m.text().slice(0, 1500)}`),
);
page.on('pageerror', (e) => console.log(`error: ${e.message}`));
for (const [i, view] of views.entries()) {
  await page.goto('about:blank');
  await page.goto(`http://localhost:${v.port}/#/${view}`);
  await page.locator('canvas').waitFor();
  if (v.bare) await page.keyboard.press('h');
  if (v.page) await page.getByRole('tab', { name: v.page }).click();
  for (const k of v.keys) await page.keyboard.down(k);
  if (v.at) await page.waitForTimeout(1000 * Number(v.at));
  else await page.locator('canvas[data-still][data-told]').waitFor({ timeout: 40_000 });
  const path = views.length > 1 ? out.replace(/(\.\w+)$/, `-${i}$1`) : out;
  await page.screenshot({ path, type: path.endsWith('png') ? 'png' : 'jpeg' });
  const facts = await page
    .locator('.facts div')
    .allInnerTexts()
    .catch(() => []);
  console.log(
    `${path}: ${view}${facts.length ? ` | ${facts.map((f) => f.replace(/\s*\n\s*/g, ': ')).join(' | ')}` : ''}`,
  );
}
await browser.close();
