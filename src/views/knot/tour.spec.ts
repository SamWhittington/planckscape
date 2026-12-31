import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('knot: from a saddle through flat space to a sphere, and through a wall', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'knot');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('like a saddle');
  await page.getByRole('button', { name: 'Exactly flat' }).click();
  await expect(readings).toContainText('flat');
  await expect(readings).toContainText('120.00°');
  await page.getByRole('button', { name: 'Curved like a sphere' }).click();
  await expect(readings).toContainText('like a sphere');
  const before = page.url();
  await page.locator('canvas').hover({ position: { x: 60, y: 120 } });
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -120);
  await expect.poll(() => page.url()).not.toBe(before);
  await rest(page);
  expect(wrong).toEqual([]);
});
