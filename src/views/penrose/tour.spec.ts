import { expect, test } from '@playwright/test';
import { choose, complaints, open, rest } from '../../../e2e/helpers.ts';

test('penrose: go through a horizon by hand, change the speed, and let time run', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'penrose?show=map');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('Our universe');
  // The diagram of a hole is four units wide and two high, in the middle of what the panel leaves free.
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const wide = panel.x > 100;
  const [w, h] = wide ? [panel.x, canvas.height] : [canvas.width, panel.y];
  const scale = Math.min((w - 42) / 4, (h - 62) / 2);
  const at = (X: number, T: number) => [w / 2 + (X + 1) * scale, h / 2 - (T - 1) * scale] as const;
  await page.mouse.move(...at(0.2, 0.7));
  await page.mouse.down();
  await page.mouse.move(...at(-1, 1.6), { steps: 6 });
  await page.mouse.up();
  await expect(readings).toContainText('Black hole');
  await expect(readings).toContainText('Left until the end');
  // Nobody can stop there; but in our universe an engine can hold one.
  await page.getByText('Hover', { exact: true }).click();
  await expect(readings).toContainText('nothing can hold you');
  await page.mouse.move(...at(-1, 1.6));
  await page.mouse.down();
  await page.mouse.move(...at(0.1, 1), { steps: 6 });
  await page.mouse.up();
  await expect(readings).toContainText('/ M');
  await page.getByRole('button', { name: 'Push off' }).click();
  await expect(page.locator('input[name=engine][value=off]')).toBeChecked();
  const clock = () =>
    readings
      .getByText(/^On your clock/)
      .locator('..')
      .innerText();
  const before = await clock();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(clock).not.toBe(before);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await rest(page);
  expect(wrong).toEqual([]);
});

test('penrose: each spacetime tells its own story, and a dial changes it', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'penrose');
  await choose(page, 'Charged');
  await expect(page.getByRole('heading', { name: 'A charged hole' })).toBeVisible();
  await page.locator('input[name=charge]').fill('1');
  await expect(page.getByRole('heading', { name: 'As much charge as mass' })).toBeVisible();
  await page.locator('input[name=charge]').fill('1.2');
  await expect(page.getByLabel('Readings')).toContainText('Everywhere open to view');
  await choose(page, 'In plain sight');
  const readings = page.getByLabel('Readings');
  await expect(page.getByRole('heading', { name: 'In plain sight, or hidden?' })).toBeVisible();
  await expect(readings).toContainText('seen, and no black hole');
  await page.locator('input[name=late]').fill('0.08');
  await expect(readings).toContainText('seen, past a black hole');
  await page.locator('input[name=late]').fill('0.16');
  await expect(readings).toContainText('hidden by a black hole');
  await page.getByRole('tab', { name: 'Trust' }).click();
  await expect(page.locator('.labels')).toContainText('toy');
  for (const name of ['Horowitz', 'Santos', 'OpenAI', 'Choptuik'])
    await expect(page.locator('.claims')).toContainText(name);
  expect(wrong).toEqual([]);
});

test('penrose: the window is the picture and the map lies small in its corner, or as it was', async ({
  page,
}, { project }) => {
  test.skip(project.name === 'phone', 'there the scenes are one row, without families');
  const wrong = complaints(page);
  await open(page, 'penrose');
  // Every one of the twenty-one spacetimes has its place in a family.
  const families = page.getByRole('group', { name: 'Families' }).getByRole('button');
  await expect(families).toHaveCount(3);
  await families.filter({ hasText: 'Universes' }).click();
  await page.getByRole('button', { name: 'Wormhole', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A wormhole' })).toBeVisible();
  await expect(page.locator('input[name=show][value=small]')).toBeChecked();
  // A dial that is moved leaves one in the family, also for whoever comes by a link.
  await open(page, 'penrose?space=wave&late=0.08&flight=0,0,0.4,8.45,0,0,1,0,0,0,0,0');
  await expect(page.getByRole('button', { name: 'Collapse, bounce' })).toHaveAttribute('aria-pressed', 'true'); // prettier-ignore
  await page.getByText('Half', { exact: true }).click();
  await rest(page);
  await expect.poll(() => page.url()).toContain('show=both');
  // Whoever folds the panel has the whole window.
  await page.getByRole('button', { name: 'Panel' }).click();
  await expect(page.locator('.panel')).toBeHidden();
  await rest(page);
  expect(wrong).toEqual([]);
});
