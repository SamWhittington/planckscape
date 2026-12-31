import { expect, test, type Page } from '@playwright/test';
import { complaints, difference, open, picture, rest } from '../../../e2e/helpers.ts';

/** A reading of the panel. */
const fact = async (page: Page, name: string) => {
  const row = page.locator('.facts div').filter({ has: page.getByText(name, { exact: true }) });
  return (await row.locator('dd').innerText()).trim();
};
/** Drags from one place to another, as fractions of the part of the picture that the panel leaves free. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const at = await free(page);
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 8 });
  await page.mouse.up();
  await rest(page);
}
const free = async (page: Page) => {
  const panel = (await page.locator('.panel').boundingBox())!;
  const { width, height } = page.viewportSize()!;
  const [w, h] = width > 720 ? [panel.x, height] : [width, panel.y];
  return ([x, y]: [number, number]): [number, number] => [x * w, y * h];
};
const scene = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).click();
  await rest(page);
};

test('company: pushed together, two holes light a ring between them, and lose it again', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'company?holes=-0.6,0,0,1,0.6,0,0,1&camera=-1.571,0,14');
  expect(await fact(page, 'Distance')).toBe('1.200 m');
  expect(await fact(page, 'Light circles for ever')).toBe('nowhere');
  // The hand takes the right hole by its shadow and moves it to the left.
  await drag(page, [0.7, 0.5], [0.682, 0.5]);
  const distance = parseFloat(await fact(page, 'Distance'));
  expect(distance).toBeLessThan(Math.sqrt(32 / 27));
  expect(distance).toBeGreaterThan(Math.sqrt(16 / 27));
  // The radius that goes with this distance: the cubic of the theory, R³ - 2R² + d² = 0, R² = ρ² + d²/4.
  const rho = parseFloat(await fact(page, 'Light circles for ever at'));
  const R = Math.hypot(rho, distance / 2);
  expect(Math.abs(R ** 3 - 2 * R ** 2 + distance ** 2)).toBeLessThan(6e-3);
  await drag(page, [0.7, 0.5], [0.4, 0.5]);
  expect(await fact(page, 'Light circles for ever')).toBe('nowhere');
  expect(wrong).toEqual([]);
});

test('company: a molecule can be turned but not stretched, and breaks at the axion 1/2', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'company');
  await scene(page, 'The molecule');
  expect(await fact(page, 'Distance')).toBe('10.6 Planck lengths');
  const before = await picture(page);
  await drag(page, [0.3, 0.5], [0.22, 0.75]);
  expect(await difference(page, before, await picture(page))).toBeGreaterThan(0.02);
  expect(await fact(page, 'Distance')).toBe('10.6 Planck lengths');
  const lengths: number[] = [];
  for (const axion of ['-0.5', '0', '0.4']) {
    await page.locator('input[name=axion]').fill(axion);
    await rest(page);
    lengths.push(parseFloat(await fact(page, 'Distance')));
  }
  expect(lengths[0]).toBeLessThan(lengths[1]);
  expect(lengths[2]).toBeGreaterThan(2.5 * lengths[1]);
  expect(await fact(page, 'Angular momentum')).toBe('6 ħ');
  expect(wrong).toEqual([]);
});

test('company: a touched line of sight tells where it ends, and can be magnified', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'company?camera=-1.571,0,29');
  const at = await free(page);
  // Into the shadow on the left: this light would have to come out of the first hole.
  await page.mouse.click(...at([0.36, 0.5]));
  await rest(page);
  await expect(page.locator('.inset')).toBeVisible();
  expect(await fact(page, 'This line of sight ends in')).toBe('the first hole');
  const wide = await picture(page);
  await page.locator('input[name=magnify]').fill('1');
  expect(await difference(page, wide, await picture(page))).toBeGreaterThan(0.1);
  // Magnified, the middle of the shadow fills the picture: all of it is black but for the sides.
  await page.getByRole('button', { name: 'Add a hole' }).click();
  await rest(page);
  expect(page.url()).toContain('company');
  expect(wrong).toEqual([]);
});
