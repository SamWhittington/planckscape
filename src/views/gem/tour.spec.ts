import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('gem: throw another stone, make it even, and let it grow', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'gem?corners=30');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('56π');
  await page.locator('input[name=seed]').fill('5');
  await rest(page);
  await expect(readings).toContainText('56π');
  await page.getByRole('button', { name: 'As even as can be' }).click();
  // The regular icosahedron.
  await expect(readings).toContainText('13.529');
  await page.getByRole('button', { name: 'Let it grow' }).click();
  await expect(page.locator('input[name=cut]')).not.toHaveValue('1');
  await expect(readings).not.toContainText('13.529');
  await page.locator('input[name=cut]').fill('1');
  await rest(page);
  expect(wrong).toEqual([]);
});
