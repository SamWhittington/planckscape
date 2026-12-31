import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('carpentry: a message is lost, a kick lets it through', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'carpentry?kick=0');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('is lost');
  await expect(readings).toContainText('it never passes');
  await page.getByRole('button', { name: 'It comes through' }).click();
  await expect(readings).toContainText('comes through');
  await page.getByRole('button', { name: 'Send it' }).click();
  await expect.poll(() => page.url(), { timeout: 20000 }).toContain('moment=1');
  await rest(page);
  expect(wrong).toEqual([]);
});
