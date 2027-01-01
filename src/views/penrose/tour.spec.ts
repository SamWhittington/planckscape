import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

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
  const scene = (name: string) =>
    page.getByRole('group', { name: 'Scenes' }).getByRole('button', { name, exact: true });
  await scene('Charged').click();
  await expect(page.getByRole('heading', { name: 'A charged hole' })).toBeVisible();
  await page.locator('input[name=charge]').fill('1');
  await expect(page.getByRole('heading', { name: 'As much charge as mass' })).toBeVisible();
  await page.locator('input[name=charge]').fill('1.2');
  await expect(page.getByLabel('Readings')).toContainText('Everywhere open to view');
  await scene('In plain sight').click();
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('a hole that does not hide it');
  await page.locator('input[name=late]').fill('0.16');
  await expect(readings).toContainText('hidden by a hole');
  await page.locator('input[name=late]').fill('0.02');
  await expect(readings).toContainText('no black hole');
  await page.getByRole('tab', { name: 'Trust' }).click();
  await expect(page.locator('.labels')).toContainText('contested');
  await expect(page.locator('.claims')).toContainText('OpenAI');
  expect(wrong).toEqual([]);
});
