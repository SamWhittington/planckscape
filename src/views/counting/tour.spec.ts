import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

const reading = async (page: Page, name: string) =>
  (await page.locator('.facts div', { hasText: name }).locator('dd').innerText()).replace(
    /\s/g,
    '',
  );
/** A place of the picture on the page: the space that the panel leaves is two units across. */
async function place(page: Page, x: number, y: number): Promise<[number, number]> {
  const { width, height } = page.viewportSize()!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const free =
    width > 720 ? [panel.x, height] : [width, height - Math.min(height - panel.y, 0.55 * height)];
  const unit = Math.min(...free) / 2;
  return [free[0] / 2 + x * unit, free[1] / 2 - y * unit];
}

test('a pair is lost at a wall, and the hole alone remains', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'counting');
  expect(await reading(page, 'Index here')).toBe('130329');
  expect(await reading(page, 'Loosest pair')).toBe('1×324×324');
  // From the tile on the left through the wall into the middle one: 324² states fewer.
  await page.mouse.move(...(await place(page, -0.437, 0.105)));
  await page.mouse.down();
  await page.mouse.move(...(await place(page, -0.3, 0.05)), { steps: 4 });
  await page.mouse.move(...(await place(page, 0.02, 0.1)), { steps: 8 });
  await page.mouse.up();
  await rest(page);
  await expect.poll(() => reading(page, 'Index here')).toBe('25353');
  expect(130329 - 25353).toBe(324 ** 2);
  expect(await reading(page, 'Pairs bound here')).toBe('0');
  expect(page.url()).toContain('vacuum=');
  expect(wrong).toEqual([]);
});

test('the hole draws the visitor in, from any tile', async ({ page }) => {
  await open(page, 'counting?electric=3&magnetic=3&vacuum=1.3,0.35');
  expect(await reading(page, 'Pairs bound here')).toBe('2');
  await page.getByRole('button', { name: 'Let the hole draw you in' }).click();
  await rest(page);
  // Sen's table: Q² = P² = 6, Q·P = 1.
  await expect.poll(() => reading(page, 'Index here')).toBe('11232685725');
});

test('charges without a horizon cannot be chosen, and keys walk', async ({ page }) => {
  await open(page, 'counting?both=19');
  await expect(page.locator('input[name=both]')).toHaveValue('1');
  const before = page.url();
  await page.locator('canvas').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await rest(page);
  await expect.poll(() => reading(page, 'Index here')).toBe('25353');
  await expect.poll(() => page.url()).not.toBe(before);
});
