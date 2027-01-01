import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { complaints, open, rest, VIEWS } from './helpers.ts';

test.beforeEach(({ browserName }, { project }) => {
  test.skip(browserName !== 'chromium' || project.name === 'phone', 'in one browser');
});

test('addresses that make no sense still open something', async ({ page }) => {
  const wrong = complaints(page);
  for (const address of [
    '',
    'no-such-view',
    '%%%',
    'black-hole?spin=1e99&camera=NaN,,&x=y',
    '../../etc',
  ])
    await open(page, address);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The black hole');
  expect(wrong).toEqual([]);
});

test('fifty changes of view, faster than they can load', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, VIEWS[0]);
  for (let i = 0; i < 50; i++) await page.keyboard.press(i % 3 ? ']' : '[');
  await rest(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(wrong).toEqual([]);
});

test('a browser that cannot draw says so', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('no WebGL 2');
});

test('a lost graphics context comes back', async ({ page }) => {
  await open(page, VIEWS[0]);
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const lose = gl.getExtension('WEBGL_lose_context')!;
    lose.loseContext();
    setTimeout(() => lose.restoreContext(), 300);
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
  await rest(page);
});

for (const [width, height] of [
  [320, 568],
  [844, 390],
  [2560, 1080],
  [700, 1200],
])
  test(`a window of ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, VIEWS[0]);
    const panel = (await page.locator('.panel').boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(height);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(width);
  });

test('a small drawing lies beside the picture only where there is room', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'globe');
  await expect(page.locator('.inset')).toBeVisible();
  await expect(page.locator('.panel .inset')).toHaveCount(0);
  for (const [width, height] of [
    [1024, 900],
    [1440, 700],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.panel .inset')).toHaveCount(1);
    await expect(page.locator('.inset')).toHaveCount(1);
  }
});

test('the gallery shows every view and opens it', async ({ page }) => {
  await open(page, VIEWS[0]);
  await page.keyboard.press('g');
  const gallery = page.getByRole('dialog', { name: 'All views' });
  await expect(gallery.getByRole('listitem')).toHaveCount(VIEWS.length);
  await gallery.getByRole('listitem').last().getByRole('button').click();
  await expect(gallery).toBeHidden();
  await rest(page);
});

test('nobody is shut out: every page of the panel, and the gallery', async ({ page }) => {
  await open(page, VIEWS[0]);
  for (const name of ['Play', 'Explain', 'Trust']) {
    await page.getByRole('tab', { name }).click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${name}: ${v.id} ${v.nodes[0].html}`)).toEqual([]);
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Planckscape' }).click();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `gallery: ${v.id} ${v.nodes[0].html}`)).toEqual([]);
});

test('a picture is saved large, and the page goes on', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'egg');
  await page.getByRole('button', { name: 'Save a picture' }).click();
  await expect(page.getByRole('dialog')).toContainText('7680 × 4320');
  const file = await page.waitForEvent('download');
  expect(file.suggestedFilename()).toBe('planckscape-egg.jpg');
  const size = await page.evaluate(
    async (text) => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${text}`;
      await image.decode();
      return [image.width, image.height];
    },
    readFileSync(await file.path()).toString('base64'),
  );
  expect(size).toEqual([7680, 4320]);
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.keyboard.press('s');
  await page.getByRole('button', { name: 'Stop' }).click();
  await rest(page);
  expect(wrong).toEqual([]);
});
