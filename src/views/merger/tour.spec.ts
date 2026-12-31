import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('merger: let four holes merge, then go to the wall', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'merger?time=0.2');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('4', { timeout: 20000 });
  await page.getByRole('button', { name: 'Four: born between them' }).click();
  await expect(readings.getByText('5', { exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Let them merge' }).click();
  await expect(readings.getByText('1', { exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'A wall' }).click();
  await expect(readings).toContainText('M');
  await rest(page);
  expect(wrong).toEqual([]);
});
