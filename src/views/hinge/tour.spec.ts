import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('hinge: bend it, and the bars cancel; with four atoms they do not', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'hinge?bend=0&spin=10');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('19.6 %');
  await expect(readings).toContainText('120.0°');
  await page.locator('input[name=bend]').fill('2');
  await expect(readings).toContainText('0.103 %');
  await page.locator('input[name=atoms]').fill('4');
  await expect(readings).toContainText('100');
  await page.getByRole('button', { name: 'Flat', exact: true }).first().click();
  await expect(readings).toContainText('40.2 %');
  await page.getByRole('button', { name: 'Bend it and back' }).click();
  await expect(readings).not.toContainText('40.2 %');
  await rest(page);
  await expect(readings).toContainText('40.2 %', { timeout: 30_000 });
  expect(wrong).toEqual([]);
});
