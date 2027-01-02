import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

const sigma = async (page: Page) => {
  const text = await page
    .locator('.facts div', { hasText: 'Not flat by' })
    .locator('dd')
    .innerText();
  const [, m, e] = /([\d.]+) · 10⁻(.)/.exec(text)!;
  return Number(m) * 10 ** -'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(e);
};

test('k3: necks close, the error grows, and the curvature gathers', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'k3');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('exact: −8');
  await expect(readings).toContainText('degree 6');
  const smooth = await sigma(page);
  expect(smooth).toBeLessThan(0.01);
  await page.getByRole('button', { name: 'About to close' }).click();
  await rest(page);
  expect(await sigma(page)).toBeGreaterThan(2 * smooth);
  // Beyond the node the twelve necks are gone: eight spheres.
  await page.locator('input[name=b]').fill('-1.36');
  await rest(page);
  await expect(readings).toContainText('exact: 16');
  await page.getByRole('button', { name: 'Fermat’s quartic' }).click();
  await rest(page);
  await expect(readings).toContainText('2.00 × 2π; exact: 2');
  expect(await sigma(page)).toBeLessThan(5e-4);
  expect(wrong).toEqual([]);
});

test('k3: a fit of degree 8 that is asked for at once is what one gets', async ({ page }) => {
  await open(page, 'k3');
  const readings = page.getByLabel('Readings');
  // Both in the same moment, before anything is known of the new surface.
  await page.evaluate(() => {
    const press = (name: string) =>
      [...document.querySelectorAll('button')].find((b) => b.textContent === name)!.click();
    press('Six windows');
    press('Refine to degree 8');
  });
  await rest(page);
  await expect(readings).toContainText('degree 8');
  await page.waitForTimeout(500);
  await rest(page);
  await expect(readings).toContainText('degree 8');
});
