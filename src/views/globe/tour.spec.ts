import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

const reading = (page: Page, name: string) =>
  page
    .locator('.facts div', { has: page.getByText(name, { exact: true }) })
    .locator('dd')
    .innerText();

test('the ring is where the rays are, wherever one holds the lens', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'globe?camera=0,0.1,5.2');
  await expect.poll(() => reading(page, 'Brightest in the lens')).toBe('0.65');
  expect(await reading(page, 'Rays to its middle')).toBe('0.6479');
  expect(await reading(page, 'Photon sphere')).toBe('0.6475');
  await page.getByRole('button', { name: 'Next light' }).click();
  await expect.poll(() => reading(page, 'Brightest in the lens')).toBe('0.71');
  expect(await reading(page, 'Rays to its middle')).toContain('0.7101');

  // The lens hangs in the middle of what the panel leaves free; drawn aside, it sees one arc.
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const beside = panel.x > 100;
  const [x, y] = beside ? [panel.x / 2, canvas.height / 2] : [canvas.width / 2, panel.y / 2];
  const half = Math.min(x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.locator('canvas')).toHaveAttribute('data-held', 'thing');
  await page.mouse.move(x + 0.3 * half, y, { steps: 5 });
  await page.mouse.up();
  await rest(page);
  await expect.poll(() => reading(page, 'Rays to its middle')).not.toContain('0.7101');
  expect(page.url()).toContain('lens=');

  await page.getByRole('button', { name: 'No hole' }).click();
  await expect.poll(() => reading(page, 'Rays to its middle')).toBe('from everywhere');
  expect(await reading(page, 'Photon sphere')).toBe('none');
  await rest(page);
  expect(wrong).toEqual([]);
});

test('a new flash sets the clock going, and once more stops it', async ({ page }) => {
  await open(page, 'globe');
  const clock = page.locator('input[name=time]');
  const button = page.getByRole('button', { name: 'New flash' });
  await button.click();
  await expect.poll(async () => Number(await clock.inputValue())).toBeLessThan(7);
  const before = Number(await clock.inputValue());
  await expect.poll(async () => Number(await clock.inputValue())).toBeGreaterThan(before);
  await button.click();
  await rest(page);
});
