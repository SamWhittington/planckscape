import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('grain: a swing that comes back, twins that part, and a cube that is pulled', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'grain');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('0.985995');
  await page.getByRole('button', { name: 'Four faces, a swing' }).click();
  await expect(readings).toContainText('20.098');
  await page.getByRole('button', { name: 'Five faces, chaos' }).click();
  await expect(readings).toContainText('1.0 · 10⁻⁶');
  await page.locator('input[name=time]').fill('55');
  await rest(page);
  // By now they have parted as far as two grains can; the volume has kept.
  await expect(readings.locator('div', { hasText: 'The twin is away by' })).toContainText(/[1-3]\.\d\d/);
  await expect(readings).toContainText('0.35313');
  await page.getByRole('button', { name: 'A cube, at rest' }).click();
  await expect(readings).toContainText('12 and 8');
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const [w, h] = panel.x > 100 ? [panel.x, canvas.height] : [canvas.width, panel.y];
  await page.mouse.move(w / 2 + 20, h / 2);
  await page.mouse.down();
  await page.mouse.move(w / 2 + 50, h / 2 + 30, { steps: 5 });
  await page.mouse.up();
  await expect(readings).toContainText(/Volume\s*0\.9/);
  await page.getByRole('button', { name: 'Another grain' }).click();
  await expect(readings).not.toContainText(/Volume\s*0\.9/);
  await rest(page);
  expect(wrong).toEqual([]);
}); // prettier-ignore
