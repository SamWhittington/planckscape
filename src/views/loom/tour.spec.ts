import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';
import { Eye } from '../../gpu/eye.ts';
import { extent, legs } from './body.ts';
import { read } from './surface.ts';

const reading = (page: Page, name: string) =>
  page
    .locator('.facts div', { has: page.getByText(name, { exact: true }) })
    .locator('dd')
    .innerText();

/** Where the cuffs of the surface in the address are seen on the page. */
async function cuffs(page: Page) {
  await rest(page);
  // The address is written a moment after the last change.
  await page.waitForTimeout(400);
  const query = new URLSearchParams(page.url().split('?')[1]);
  const list = (name: string) => query.get(name)!.split(',').map(Number);
  const lines = legs(read({ spots: list('spots'), joins: list('joins'), shape: list('shape') }));
  const [x, y, size] = extent(lines);
  const eye = new Eye(0.3);
  eye.target.set(x, y, 0);
  eye.turn([-1.35, 0.95, 10.5 * size]);
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const [w, h] =
    canvas.width > 720
      ? [panel.x, canvas.height]
      : [canvas.width, canvas.height - Math.min(canvas.height - panel.y, 0.55 * canvas.height)];
  const unit = Math.min(w, h) / 2;
  return lines.map((l) => {
    const p = eye.project(l.points.at(-1)!);
    return { x: w / 2 + p.x * unit, y: h / 2 - p.y * unit };
  });
}

test('one sews with the hand, cuts with a touch, and the count follows', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'loom');
  await page.getByRole('button', { name: 'Baby universes' }).click();
  await page.getByText('Blocks', { exact: true }).click();
  await expect.poll(() => reading(page, 'Surface')).toBe('genus 0, 3 ends');
  const [, a, b] = await cuffs(page);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await expect(page.locator('canvas')).toHaveAttribute('data-held', 'thing');
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => reading(page, 'Surface')).toBe('genus 1, 1 end');
  // At level 2 three spins may go round the loop.
  expect(await reading(page, 'Conformal blocks')).toBe('3');
  const [, ring] = await cuffs(page);
  await page.mouse.click(ring.x, ring.y);
  await expect.poll(() => reading(page, 'Surface')).toBe('genus 0, 3 ends');
  expect(wrong).toEqual([]);
});

test('another cut leaves every number as it is', async ({ page }) => {
  await open(page, 'loom');
  const again = page.getByRole('button', { name: 'Cut it another way' });
  for (const [theory, name, value] of [
    ['Blocks', 'Conformal blocks', '10'],
    ['Group', 'Homomorphisms', '2\u202f176'],
    ['Gravity', 'Volume, exactly', '43π⁶/2160'],
  ]) {
    await page.getByText(theory, { exact: true }).click();
    await expect.poll(() => reading(page, name)).toBe(value);
    const before = page.url();
    await again.click();
    await expect.poll(() => page.url()).not.toBe(before);
    expect(await reading(page, name)).toBe(value);
  }
  await rest(page);
});

test('from one pair of pants to genus 3', async ({ page }) => {
  await open(page, 'loom');
  await page.getByRole('button', { name: 'A torus with an end' }).click();
  await expect.poll(() => reading(page, 'With cusps for ends')).toBe('π²/12');
  const press = (name: string) => page.getByRole('button', { name }).click();
  for (let i = 0; i < 3; i++) await press('Add pants');
  await expect.poll(() => reading(page, 'Surface')).toBe('genus 1, 4 ends');
  await press('Sew two ends');
  await press('Sew two ends');
  await expect
    .poll(() => reading(page, 'Volume, exactly'))
    .toBe('176\u202f557π¹²/1\u202f209\u202f600');
  await rest(page);
});
