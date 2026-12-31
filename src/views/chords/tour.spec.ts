import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('chords: from noise to space', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'chords');
  const readings = page.getByLabel('Readings');
  // Thousands of throws, the exact mean and smooth space nearly agree.
  await expect(readings).toContainText('3.211');
  await expect(readings).toContainText('3.196');
  await page.getByRole('button', { name: 'Hardly a crossing' }).click();
  await rest(page);
  await expect(readings).toContainText('6.800');
  const before = await readings.innerText();
  await page.getByRole('button', { name: 'Throw again' }).click();
  await expect.poll(() => readings.innerText()).not.toBe(before);
  await rest(page);
  expect(wrong).toEqual([]);
});
