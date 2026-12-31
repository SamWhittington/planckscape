import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('rope: let it slide, and its number does not change', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'rope?slid=0.5');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('5.46225871 + 3.90605984 i');
  await page.getByRole('button', { name: 'Let it slide' }).click();
  await expect.poll(() => page.url(), { timeout: 20000 }).toContain('slid=1');
  await rest(page);
  await expect(readings).toContainText('5.46225871 + 3.90605984 i');
  await page.getByRole('button', { name: 'Below: all four passes' }).click();
  await rest(page);
  await expect(readings).toContainText('3.04397065 i');
  expect(wrong).toEqual([]);
});
