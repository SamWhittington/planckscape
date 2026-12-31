import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('vases: slide the bead to the next ring, and it closes', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'vases?height=0.9');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('it runs off');
  await expect(readings).toContainText('8');
  // The bead is on the axis, in the middle of what the panel leaves free.
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const wide = panel.x > 100;
  const [x, middle] = wide ? [panel.x / 2, canvas.height / 2] : [canvas.width / 2, panel.y / 2];
  const half = Math.min(wide ? panel.x : canvas.width, 2 * middle) / 2;
  const at = (z: number) => middle - (half * z * Math.cos(0.3)) / ((4.3 - z * Math.sin(0.3)) * 0.3);
  await page.mouse.move(x, at(0.9));
  await page.mouse.down();
  await page.mouse.move(x, at(0.8), { steps: 4 });
  await page.mouse.move(x, at(0.7657), { steps: 4 });
  await page.mouse.up();
  await expect(readings).toContainText('with 2 loops');
  await expect(readings).toContainText('0.11132');
  await page.getByRole('button', { name: 'Next closed surface' }).click();
  await expect(readings).toContainText('with 3 loops');
  await rest(page);
  expect(wrong).toEqual([]);
});
