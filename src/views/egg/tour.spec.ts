import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

const reading = (page: Page, name: string) =>
  page
    .locator('.facts div', { has: page.getByText(name, { exact: true }) })
    .locator('dd')
    .innerText();

test('one slides along the egg, and reads volumes that are published', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'egg');
  await page.getByRole('button', { name: 'Volumes' }).click();
  await rest(page);
  const allowed = ['6.817385', '5.989113', '5.132843', '4.224984', '3.203986', '1.827606'];
  expect(allowed).toContain(await reading(page, 'Nearest that is allowed'));
  // The hand finds the egg in the left half of the free space.
  const canvas = page.locator('canvas');
  const box = (await canvas.boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const wide = panel.x > box.width / 2 ? panel.x : box.width;
  const high = panel.x > box.width / 2 ? box.height : panel.y;
  const unit = Math.min(wide, high) / 2;
  const [x, y] = [wide / 2 - 0.42 * unit, high / 2 - 0.3 * unit];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(canvas).toHaveAttribute('data-held', 'thing');
  const seen = new Set<string>();
  for (const dy of [0, 0.12, 0.24, 0.36]) {
    await page.mouse.move(x + 8, y + dy * unit, { steps: 3 });
    await page.waitForTimeout(250);
    const volume = await reading(page, 'Nearest that is allowed');
    expect(allowed).toContain(volume);
    seen.add(volume);
  }
  await page.mouse.up();
  expect(seen.size).toBeGreaterThan(1);
  expect(wrong).toEqual([]);
});

test('spins that cannot be together are changed until they can', async ({ page }) => {
  await open(page, 'egg?a=30&b=1&c=2&d=2.5');
  const spins = await Promise.all(
    ['a', 'b', 'c', 'd'].map(async (n) =>
      Number(await page.locator(`input[name=${n}]`).inputValue()),
    ),
  );
  const sum = spins.reduce((x, y) => x + y);
  expect(sum % 1).toBe(0);
  expect(2 * Math.max(...spins)).toBeLessThan(sum);
});

test('in curved space a grain lies in a sphere above the shore and in hyperbolic space below', async ({
  page,
}) => {
  await open(page, 'egg?lambda=0.3&shape=0.5,1.5');
  expect(await reading(page, 'This grain')).toBe('in a sphere');
  await open(page, 'egg?lambda=0.3&shape=0.5,-1.5');
  expect(await reading(page, 'This grain')).toBe('in hyperbolic space');
  await open(page, 'egg?lambda=1&shape=0.5,0.1');
  expect(await reading(page, 'This grain')).toBe('does not close');
});
