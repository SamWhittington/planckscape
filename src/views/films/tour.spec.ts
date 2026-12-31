import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('films: they snap, threads prove one the least, and two regions come near and part', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'films');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('joins both rims');
  await page.getByRole('button', { name: 'Just too far' }).click();
  await expect(readings).toContainText('one for each');
  await expect(readings).toContainText('Mutual information0');
  await page.getByRole('button', { name: 'Threads prove it' }).click();
  await expect(readings).toContainText('prove it the least');
  await expect(readings).not.toContainText('Mutual information');
  await page.getByRole('button', { name: 'Near and far' }).click();
  await expect.poll(() => page.url(), { timeout: 20_000 }).toContain('second=');
  await rest(page);
  await expect(readings).toContainText('one for each');
  expect(wrong).toEqual([]);
});
