import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('radiation: the number of particles follows Hawking’s law, whatever the grain', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'radiation');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('0.29010');
  await expect(readings).toContainText('0.29011');
  await page.getByText('Faster than light', { exact: true }).click();
  await expect(readings).toContainText('0.29009');
  await page.locator('input[name=energy]').fill('3');
  await expect(readings).toContainText('0.05556');
  await page.getByText('Slower than light', { exact: true }).click();
  await expect(readings).toContainText('0.05555');
  await page.locator('input[name=gravity]').fill('0.24');
  // The law knows nothing of gravity; the hole does now.
  await expect(readings).toContainText(/They differ by\s*0\.0\d+ %/);
  await page.getByRole('button', { name: 'From the start' }).click();
  await expect(page.locator('input[name=time]')).toHaveValue('1', { timeout: 300_000 });
  await rest(page);
  expect(wrong).toEqual([]);
}); // prettier-ignore
