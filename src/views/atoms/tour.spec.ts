import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('atoms: fly past the lattice and the cloud, then freeze an order', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'atoms');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('0.000 c');
  await expect(readings).toContainText('0.0 %');
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const [x, y] = panel.x > 100 ? [panel.x / 2, canvas.height / 2] : [canvas.width / 2, panel.y / 2];
  await page.mouse.move(x - 60, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 6 });
  await page.mouse.up();
  await expect(readings).not.toContainText('0.000 c');
  await page.getByRole('button', { name: 'Frozen' }).click();
  await rest(page);
  await expect(readings.getByText('3', { exact: true })).toBeVisible();
  expect(wrong).toEqual([]);
});
