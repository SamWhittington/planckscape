import { expect, test } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

test('branes: beads drawn together stack the branes, and solids appear', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'branes');
  const readings = page.getByLabel('Readings');
  await expect(readings).toContainText('24 at 24 places');
  await expect(readings).toContainText('u(1)snone');
  // Without g eight stacks of three are left: a cube, exact but for rounding.
  await page.locator('input[name=share]').fill('1');
  await rest(page);
  await expect(readings).toContainText('8 × III');
  await expect(readings).toContainText('8 × su(2)');
  await expect(readings).toContainText('10⁻');
  await page.getByRole('button', { name: 'Tetrahedron' }).click();
  await rest(page);
  await expect(readings).toContainText('4 × so(8)');
  // Eye level with a bead of f on the cube: it is pulled along, and its stack of three goes with it.
  await open(page, 'branes?share=1&camera=0.7854,0.6155,5');
  const canvas = (await page.locator('canvas').boundingBox())!;
  const panel = (await page.locator('.panel').boundingBox())!;
  const wide = panel.x > 100;
  const [x, y] = wide ? [panel.x / 2, canvas.height / 2] : [canvas.width / 2, panel.y / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 25, y + 6, { steps: 4 });
  await page.mouse.up();
  await rest(page);
  expect(page.url()).toContain('f=');
  await expect(readings).toContainText('8 × III');
  expect(wrong).toEqual([]);
});
