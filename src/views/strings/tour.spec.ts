import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('strings: draw a curve on the glass, and the string changes', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'strings');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('0.675');
  await page.getByRole('button', { name: 'It never cracks' }).click();
  await expect(readings.getByText('0', { exact: true })).toBeVisible();
  // The glass stands at the left, or on a narrow page above.
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const wide = panel.x > 100;
  const [x, y] = wide
    ? [(panel.x / 2) * 0.51, canvas.height / 2]
    : [canvas.width / 2, (panel.y / 2) * 0.52];
  const r = (wide ? Math.min(canvas.height, panel.x) : canvas.width) * 0.1;
  await page.mouse.move(x + r, y);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++)
    await page.mouse.move(
      x + r * Math.cos((i * Math.PI) / 12),
      y + r * Math.sin((i * Math.PI) / 12),
    );
  await page.mouse.up();
  await expect.poll(() => page.url()).toMatch(/(first|second)=/);
  await rest(page);
  expect(wrong).toEqual([]);
});
