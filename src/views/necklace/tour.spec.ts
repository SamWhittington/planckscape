import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('necklace: let it live, then pull a bead until it falls apart', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'necklace');
  const ties = async () =>
    Number(
      /Ties for each triangle\s*([\d.]+)/.exec(await page.getByLabel('Readings').innerText())![1],
    );
  expect(await ties()).toBeGreaterThan(0.9);
  await page.getByRole('button', { name: 'Let it live' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Let it live' }).click();
  await rest(page);
  await expect.poll(() => page.url()).toContain('age=');

  // The largest beads hang below the middle.
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const [w, h] = panel.x > 100 ? [panel.x, canvas.height] : [canvas.width, panel.y];
  const [x, y, unit] = [w / 2, h / 2, Math.min(w, h) / 2];
  await page.mouse.move(x, y + 0.64 * unit);
  await page.mouse.down();
  await page.mouse.move(x - 0.9 * unit, y + 0.9 * unit, { steps: 6 });
  await page.mouse.up();
  await rest(page);
  await expect.poll(() => page.url()).toMatch(/k0=[67]/);
  expect(await ties()).toBeLessThan(0.2);
  expect(wrong).toEqual([]);
});
