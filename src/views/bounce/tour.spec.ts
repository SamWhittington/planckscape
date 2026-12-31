import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('bounce: press the star together, ride on it, and let it fall', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'bounce?time=-0.8');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('outside, on this side');
  // The star is in the middle of what the panel leaves free.
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const wide = panel.x > 100;
  const [x, y] = wide ? [panel.x / 2, canvas.height / 2] : [canvas.width / 2, panel.y / 2];
  const half = Math.min(wide ? panel.x : canvas.width, 2 * y) / 2;
  await page.mouse.move(x + 0.3 * half, y);
  await page.mouse.down();
  await page.mouse.move(x + 0.02 * half, y, { steps: 5 });
  await expect(readings).toContainText('0.84');
  await expect(readings).toContainText('inside the inner horizon');
  await page.mouse.move(x + 0.3 * half, y, { steps: 5 });
  await page.mouse.up();
  await expect(readings).toContainText('outside, on the other side');
  await page.getByRole('button', { name: 'In the white hole' }).click();
  await expect(readings).toContainText('1.06 c');
  await page.locator('input[name=mass]').fill('0.7');
  await expect(readings).toContainText('no horizon');
  await page.getByRole('button', { name: 'Too light for a hole' }).click();
  await page.locator('input[name=time]').fill('0.9');
  await page.getByRole('button', { name: 'Let it fall' }).click();
  await expect(page.locator('input[name=time]')).toHaveValue('1', { timeout: 20_000 });
  await rest(page);
  expect(wrong).toEqual([]);
});
