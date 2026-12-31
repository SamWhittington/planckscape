import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('trees: sew the sphere, change its matter, and count along circles', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'trees?squares=4096');
  const readings = page.getByLabel('Readings');
  // √(8/3), of a surface without matter.
  await expect(readings).toContainText('1.63299');
  await page.getByRole('button', { name: 'Sew it' }).click();
  await expect(page.locator('input[name=sewn]')).not.toHaveValue('1');
  await page.locator('input[name=sewn]').fill('0.5');
  await page.locator('input[name=matter]').fill('-2');
  await expect(readings).toContainText('1.41421');
  await rest(page);
  await page.getByRole('button', { name: 'Count along circles' }).click();
  await expect(readings).toContainText('±', { timeout: 30_000 });
  expect(wrong).toEqual([]);
});
