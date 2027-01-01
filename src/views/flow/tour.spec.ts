import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('flow: touch a theory, change the cutoff, add matter, and fly to our world', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'flow');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('g = 0.70732, λ = 0.19320');
  await expect(readings).toContainText('1.475 ± 3.043 i');
  await expect(readings).toContainText('ends with Λ < 0');
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const [w, h] = panel.x > 100 ? [panel.x, canvas.height] : [canvas.width, panel.y];
  const unit = Math.min(w, h) / 2;
  // Just right of the line that leads to no gravity.
  await page.mouse.click(w / 2 + 0.35 * unit, h / 2 + 0.55 * unit);
  await expect(readings).toContainText('ends with Λ > 0');
  await page.getByText('III', { exact: true }).click();
  await expect(readings).toContainText('g = 0.33212, λ = 0.27422');
  await page.getByText('II', { exact: true }).click();
  await expect(readings).toContainText('g = 0.55573');
  await page.locator('input[name=fermions]').fill('12');
  await expect(readings).toContainText('none with gravity that attracts');
  await page.getByRole('button', { name: 'With known matter' }).click();
  await expect(readings).toContainText('g = 1.37987');
  await page.getByRole('button', { name: 'All of pure gravity' }).click();
  await page.getByRole('button', { name: 'Fly to our world' }).click();
  await expect(page.locator('input[name=zoom]')).toHaveValue('60.3', { timeout: 300_000 });
  await expect(readings).toContainText('10⁻⁶¹ wide');
  await rest(page);
  expect(wrong).toEqual([]);
}); // prettier-ignore
