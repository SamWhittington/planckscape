import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

const reading = (page: Page, name: string) =>
  page.locator('.facts div', { hasText: name }).first().locator('dd').innerText();
async function place(page: Page, x: number, y: number): Promise<[number, number]> {
  const { width, height } = page.viewportSize()!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const free =
    width > 720 ? [panel.x, height] : [width, height - Math.min(height - panel.y, 0.55 * height)];
  const unit = Math.min(...free) / 2;
  return [free[0] / 2 + x * unit, free[1] / 2 - y * unit];
}

test('across the wall two particles become three, and back', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'threads');
  await page.getByRole('button', { name: 'Two become three' }).click();
  await rest(page);
  await expect.poll(() => reading(page, 'Particles')).toBe('2');
  // The wall crosses the middle at 0.231 times the distance 2.6 of the outer zeros: at 0.6007.
  const at = (y: number) => place(page, 0, y / 2.4);
  await page.mouse.move(...(await at(0.42)));
  await page.mouse.down();
  await page.mouse.move(...(await at(0.5)), { steps: 3 });
  await page.mouse.move(...(await at(0.57)), { steps: 3 });
  await expect.poll(() => reading(page, 'Particles')).toBe('2');
  await page.mouse.move(...(await at(0.64)), { steps: 3 });
  await expect.poll(() => reading(page, 'Particles')).toBe('3');
  await page.mouse.move(...(await at(0.5)), { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => reading(page, 'Particles')).toBe('2');
  expect(wrong).toEqual([]);
});

test('at its phase a thread closes, and off it none', async ({ page }) => {
  await open(page, 'threads');
  expect(await reading(page, 'Of this phase')).toBe('1');
  expect(await reading(page, 'Exact phase')).toBe('24.907°');
  await page.locator('input[name=phase]').fill('40');
  await rest(page);
  await expect.poll(() => reading(page, 'Of this phase')).toBe('0');
  await page.getByRole('button', { name: 'Three at once' }).click();
  await rest(page);
  await expect.poll(() => reading(page, 'Of this phase')).toBe('3');
  expect(await reading(page, 'Particles')).toBe('15');
});
