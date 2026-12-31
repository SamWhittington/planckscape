/**
 * Films a view, frame by frame, at any size: the page's clock stands still while a frame is drawn.
 *
 *     node scripts/film.mjs out.mp4 'carpentry?kick=0.5' --press 'Send it' --seconds 10 --size 3840x2160 --port 5311
 *
 * `--press` names a button of the panel. Needs ffmpeg.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { CARD } from '../e2e/browsers.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    press: { type: 'string' },
    seconds: { type: 'string', default: '8' },
    size: { type: 'string', default: '1920x1080' },
    port: { type: 'string', default: '5311' },
  },
});
const [out, address] = positionals;
const [width, height] = values.size.split('x').map(Number);
const RATE = 60;

const browser = await chromium.launch({ channel: 'chromium', args: CARD });
// The stage draws two pixels for each of the page's, and here all of them are kept.
const page = await browser.newPage({
  viewport: { width: width / 2, height: height / 2 },
  deviceScaleFactor: 2,
});
await page.goto(`http://localhost:${values.port}/#/${address}`);
await page.locator('canvas[data-told]').waitFor();
await page.clock.install();
await page.clock.pauseAt(Date.now() + 1000);
if (values.press) await page.getByRole('button', { name: values.press }).click();
await page.keyboard.press('h');

const film = spawn(
  'ffmpeg',
  `-y -loglevel error -f image2pipe -framerate ${RATE} -i - -c:v libx264 -crf 14 -pix_fmt yuv420p`
    .split(' ')
    .concat(out),
  { stdio: ['pipe', 'inherit', 'inherit'] },
);
for (let i = 0; i < RATE * Number(values.seconds); i++) {
  await page.clock.runFor(i % 3 ? 17 : 16);
  const frame = await page.screenshot({ type: 'jpeg', quality: 98 });
  if (!film.stdin.write(frame)) await once(film.stdin, 'drain');
}
film.stdin.end();
await once(film, 'close');
await browser.close();
