/**
 * What a sample of a picture costs at full resolution, in every engine, one after another:
 *
 *     node scripts/measure.mjs 'black-hole' 'black-hole?gas=thin&unfold=16' [--size 1440x900]
 *
 * With `npm run dev` running. Times are those of the graphics card, waited for by reading a pixel.
 */
import { chromium, firefox, webkit } from '@playwright/test';
import { parseArgs } from 'node:util';
import { CARD, firefoxHome } from '../e2e/browsers.ts';

const { values: v, positionals: views } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: 'string', default: '1440x900' },
    engines: { type: 'string', default: 'chromium,webkit,firefox' },
    port: { type: 'string', default: '5311' },
  },
});
const [width, height] = v.size.split('x').map(Number);
const engines = {
  chromium: () => chromium.launch({ channel: 'chromium', args: CARD }),
  webkit: () => webkit.launch(),
  firefox: () => firefox.launch({ env: firefoxHome() }),
};
for (const name of v.engines.split(',')) {
  const browser = await engines[name]();
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  });
  page.on(
    'console',
    (m) => ['warning', 'error'].includes(m.type()) && console.log(name, m.text().slice(0, 400)),
  );
  for (const view of views) {
    await page.goto('about:blank');
    await page.goto(`http://localhost:${v.port}/#/${view}`);
    await page.locator('canvas[data-still]').waitFor({ timeout: 60_000 });
    const ms = await page.evaluate(() => {
      const { stage } = window;
      const time = (n) => {
        const start = performance.now();
        stage.settle(n);
        stage.read(0, 0, 1, 1);
        return performance.now() - start;
      };
      time(1);
      const runs = [0, 1, 2].map(() => (time(9) - time(1)) / 8);
      return runs.sort((a, b) => a - b)[1];
    });
    console.log(
      `${name.padEnd(9)} ${ms.toFixed(1).padStart(6)} ms a sample at ${2 * width} x ${2 * height}: ${view}`,
    );
  }
  await browser.close();
}
