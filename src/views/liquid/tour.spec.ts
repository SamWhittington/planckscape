import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('liquid: take the holes back, throw them, and watch a bar', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'liquid');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('2.94');
  await page.getByRole('button', { name: 'Take back' }).click();
  await rest(page);
  await expect(readings).toContainText('0.0');
  await page.getByRole('button', { name: 'Add a hole' }).click();
  await rest(page);
  await page.getByRole('button', { name: 'Throw', exact: true }).click();
  await expect.poll(() => page.url(), { timeout: 15000 }).toContain('time=');
  await page.getByRole('button', { name: 'A bar that lasts' }).click();
  await rest(page);
  await expect(readings).toContainText('2.25');
  expect(wrong).toEqual([]);
});
