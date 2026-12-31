import { expect, test, type Page } from '@playwright/test';
import { complaints, difference, open, picture, rest } from '../../../e2e/helpers.ts';

/** A reading of the panel, as a number. */
const fact = async (page: Page, name: string) => {
  const row = page.locator('.facts div').filter({ has: page.getByText(name, { exact: true }) });
  return parseFloat(await row.locator('dd').innerText());
};
/** Places of the picture, in its units, on the page. */
const placed = async (page: Page) => {
  const panel = (await page.locator('.panel').boundingBox())!;
  const { width, height } = page.viewportSize()!;
  const [w, h] = width > 720 ? [panel.x, height] : [width, Math.max(panel.y, 0.45 * height)];
  const unit = Math.min(w, h) / 2;
  return (x: number, y: number): [number, number] => [w / 2 + x * unit, h / 2 - y * unit];
};
const scene = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).click();
  await rest(page);
};

test('fuzzball: a drawn curve becomes a spacetime, and a drawn circle has the most spin', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'fuzzball');
  const before = await picture(page);
  const at = await placed(page);
  const stroke = async (f: (t: number) => [number, number]) => {
    await page.getByRole('button', { name: 'Draw a curve' }).click();
    await page.mouse.move(...at(...f(0)));
    await page.mouse.down();
    for (let i = 1; i < 40; i++) await page.mouse.move(...at(...f((2 * Math.PI * i) / 40)));
    await page.mouse.up();
    await rest(page);
  };
  await stroke((t) => [0.5 * Math.cos(t), 0.5 * Math.sin(t)]);
  // The lift out of the plane costs a little of the area.
  const round = await fact(page, 'Angular momentum');
  expect(round).toBeGreaterThan(75);
  expect(await difference(page, before, await picture(page))).toBeGreaterThan(0.02);
  // Three petals enclose less with the same length, and reach less far.
  await stroke((t) => {
    const r = 0.35 + 0.3 * Math.cos(3 * t);
    return [r * Math.cos(t), r * Math.sin(t)];
  });
  expect(await fact(page, 'Angular momentum')).toBeLessThan(0.7 * round);
  expect(await fact(page, 'The string reaches out to')).toBeLessThan(1);
  expect(wrong).toEqual([]);
});

test('fuzzball: the string is taken where it is seen, and pulled', async ({ page }) => {
  const wrong = complaints(page);
  await open(page, 'fuzzball');
  await scene(page, 'The circle');
  expect(await fact(page, 'Angular momentum')).toBeGreaterThan(99);
  const at = await placed(page);
  // The near side of the circle, below the middle: the camera must stay where it is.
  const found = async () => {
    for (let y = -0.1; y > -0.4; y -= 0.02) {
      await page.mouse.move(...at(0, y));
      await page.mouse.down();
      const held = await page.locator('canvas').getAttribute('data-held');
      if (held === 'thing') return y;
      await page.mouse.up();
    }
    return 0;
  };
  const y = await found();
  expect(y).toBeLessThan(0);
  await page.mouse.move(...at(0, y - 0.35), { steps: 6 });
  await page.mouse.up();
  await rest(page);
  expect(await fact(page, 'Angular momentum')).toBeLessThan(97);
  await expect.poll(() => page.url()).toContain('curve=');
  expect(page.url()).not.toContain('camera=');
  expect(wrong).toEqual([]);
});

test('fuzzball: without its string, an intricate curve looks like the hole it is compared with', async ({
  page,
}) => {
  const wrong = complaints(page);
  await open(page, 'fuzzball');
  const unlike = async (name: string, hide: boolean) => {
    await scene(page, name);
    if (hide) await page.locator('.toggle').filter({ hasText: 'Show the string' }).click();
    const string = await picture(page);
    await page.locator('canvas').focus();
    await page.keyboard.down('c');
    const hole = await picture(page);
    await page.keyboard.up('c');
    return difference(page, string, hole);
  };
  const [intricate, circle] = [
    await unlike('The same, string hidden', false),
    await unlike('The circle', true),
  ];
  expect(intricate).toBeLessThan(0.08);
  expect(circle).toBeGreaterThan(2 * intricate);
  expect(wrong).toEqual([]);
});
