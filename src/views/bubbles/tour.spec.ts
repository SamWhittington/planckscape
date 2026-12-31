import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';
import { Eye } from '../../gpu/eye.ts';

const reading = (page: Page, name: string) =>
  page
    .locator('.facts div', { has: page.getByText(name, { exact: true }) })
    .locator('dd')
    .innerText();

/** Where a place in space is seen on the page. */
async function seen(page: Page, camera: number[], at: [number, number, number]) {
  const eye = new Eye(0.3);
  eye.turn(camera);
  const { x, y } = eye.project(at);
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const beside = canvas.width > 720;
  const [w, h] = beside
    ? [panel.x, canvas.height]
    : [canvas.width, canvas.height - Math.min(canvas.height - panel.y, 0.55 * canvas.height)];
  const unit = Math.min(w, h) / 2;
  return { x: w / 2 + x * unit, y: h / 2 - y * unit };
}

test('a bead pulled nearer shrinks its bubble in proportion, and a touch makes it vanish', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'bubbles');
  await page.getByRole('button', { name: 'Two beads: a round sphere' }).click();
  await rest(page);
  expect(await reading(page, 'Areas')).toBe('35.19'); // 4π × 2.8
  expect(await reading(page, 'Gauge algebra')).toBe('u(1)');
  const camera = [-1.25, 0.25, 8];
  const [from, half, end] = await Promise.all(
    [1.4, 0, -1.4].map((x) => seen(page, camera, [x, 0, 0])),
  );
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await expect(page.locator('canvas')).toHaveAttribute('data-held', 'thing');
  await page.mouse.move(half.x, half.y, { steps: 6 });
  await expect.poll(async () => Number(await reading(page, 'Distances'))).toBeLessThan(2);
  await rest(page);
  const [area, distance] = [await reading(page, 'Areas'), await reading(page, 'Distances')];
  expect(Number(area) / Number(distance)).toBeCloseTo(4 * Math.PI, 1);
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => reading(page, 'Gauge algebra')).toBe('su(2)');
  expect(await reading(page, 'Areas')).toBe('0');
  expect(wrong).toEqual([]);
});

test('beads come and go, and all run together', async ({ page }) => {
  await open(page, 'bubbles');
  await page.getByRole('button', { name: 'Add a bead' }).click();
  await expect.poll(() => reading(page, 'Gauge algebra')).toBe('u(1)⁴');
  await page.getByRole('button', { name: 'Take one away' }).click();
  await expect.poll(() => reading(page, 'Gauge algebra')).toBe('u(1)³');
  await page.getByRole('button', { name: 'Let all touch' }).click();
  await expect.poll(() => reading(page, 'Gauge algebra')).toBe('su(4)');
  await rest(page);
});
