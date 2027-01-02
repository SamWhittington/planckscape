import { expect, test, type Page } from '@playwright/test';
import { complaints, open, rest } from '../../../e2e/helpers.ts';

/** Where the dot stands in the small drawing, and the number beside it. */
const place = async (page: Page) => {
  const dot = page.locator('.inset path').last();
  const d = (await dot.getAttribute('d'))!;
  const [x, y] = /M([\d.]+) ([\d.]+)/.exec(d)!.slice(1).map(Number);
  const text = (await page.locator('.inset text', { hasText: ' M' }).textContent())!;
  return { x, y, r: parseFloat(text) };
};
const radius = async (page: Page) =>
  parseFloat(await page.locator('.facts div', { hasText: 'You are at' }).locator('dd').innerText());

test('black hole: the small drawing says where one is, hovering and all the way down', async ({
  page,
}, { project }) => {
  const wrong = complaints(page);
  await open(page, 'black-hole');
  const drawing = page.locator('.inset');
  await expect(drawing).toContainText('horizon');
  await expect(drawing).toContainText('singularity');
  expect((await place(page)).r).toBeCloseTo(await radius(page), 0);
  // Nearer by the wheel: the number goes along.
  if (project.name !== 'phone') {
    await page.mouse.move(300, 300);
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -240);
    await rest(page);
    expect((await place(page)).r).toBeLessThan(20);
    expect((await place(page)).r).toBeCloseTo(await radius(page), 0);
  }
  // The fall, by its slider: always deeper, and later on the clock.
  await page.getByText('Falls', { exact: true }).click();
  const depth = page.locator('input[name=depth]');
  let last = Infinity;
  for (const d of ['0.2', '0.5', '0.7', '0.8', '0.95']) {
    await depth.fill(d);
    await rest(page);
    const now = await place(page);
    expect(now.r).toBeLessThan(last);
    expect(now.r).toBeCloseTo(await radius(page), 1);
    last = now.r;
  }
  await expect(drawing.locator('figcaption')).toContainText('Within the horizon');
  await depth.fill('1');
  await expect(drawing.locator('figcaption')).toContainText('The end of your fall');
  expect(wrong).toEqual([]);
});

test('black hole: while one falls the drawing moves with every frame', async ({
  page,
  browserName,
}, { project }) => {
  test.skip(browserName !== 'chromium' || project.name === 'phone', 'in one browser');
  await open(page, 'black-hole');
  // Counted in frames and not by a clock: a slow graphics card draws fewer of them.
  const count = page.evaluate(
    () =>
      new Promise<number>((done) => {
        const seen = new Set<string>();
        let frames = 0;
        const look = () => {
          const d = [...document.querySelectorAll('.inset path')].at(-1)?.getAttribute('d');
          if (d) seen.add(d);
          if (seen.size > 1 && ++frames === 40) done(seen.size);
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
  await page.getByRole('button', { name: 'Fall in' }).click();
  // The readings change eight times a second, which is far less often.
  expect(await count).toBeGreaterThan(32);
});
