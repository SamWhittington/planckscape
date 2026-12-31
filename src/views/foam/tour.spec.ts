import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

const reading = (page: Page, name: string) =>
  page
    .locator('.facts div', { has: page.getByText(name, { exact: true }) })
    .locator('dd')
    .innerText();
const SPHERE = '0.138196601125';

test('one blows bubbles and pushes them, and the sum over all spins stays', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'foam');
  await page.getByRole('button', { name: 'Four bubbles' }).click();
  await expect.poll(() => reading(page, 'Sum over all spins')).toBe(SPHERE);
  await page.getByRole('button', { name: 'Blow a bubble' }).click();
  await expect.poll(() => reading(page, 'Bubbles, films')).toBe('6, 14');
  await expect.poll(() => reading(page, 'Sum over all spins')).toBe(SPHERE);
  expect(await reading(page, 'Moves')).toBe('1, the last 1 → 4');
  // A lamp is found by looking for one, and its bubble pushed about until films reconnect.
  const canvas = page.locator('canvas');
  const panel = (await page.locator('.panel').boundingBox())!;
  const box = (await canvas.boundingBox())!;
  const beside = panel.x > box.width / 2;
  const [cx, cy] = beside ? [panel.x / 2, box.height / 2] : [box.width / 2, panel.y / 2];
  const unit = Math.min(cx, cy);
  let held = false;
  for (let i = 0; i < 60 && !held; i++) {
    const [r, t] = [0.06 * Math.sqrt(i) * unit, 2.4 * i];
    await page.mouse.move(cx + r * Math.cos(t), cy + r * Math.sin(t));
    await page.mouse.down();
    held = (await canvas.getAttribute('data-held')) === 'thing';
    if (held)
      for (const [x, y] of [
        [0.5, 0.1],
        [-0.4, -0.4],
        [0.1, 0.5],
      ])
        await page.mouse.move(cx + x * unit, cy + y * unit, { steps: 9 });
    else await page.mouse.move(cx + r * Math.cos(t) + 9, cy + r * Math.sin(t), { steps: 2 });
    await page.mouse.up();
  }
  expect(held).toBe(true);
  await rest(page);
  await expect.poll(() => reading(page, 'Sum over all spins')).toBe(SPHERE);
  expect(parseInt(await reading(page, 'Moves'))).toBeGreaterThan(1);
  expect(wrong).toEqual([]);
});

test('twins that look alike are told apart at r = 7', async ({ page }) => {
  await open(page, 'foam');
  for (const [name, value] of [
    ['L(7, 1)', '0.500000000000'],
    ['L(7, 2)', '0.000000000000'],
  ]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect.poll(() => reading(page, 'Sum over all spins')).toBe(value);
    expect(await reading(page, 'Bubbles, films')).toBe('2, 9');
  }
});
