import { expect, test, type Page } from '@playwright/test';
import { complaints, rest, VIEWS } from './helpers.ts';

/** A phone as its browser shows it, with its bars; and the same on its side. */
const [WIDTH, HEIGHT] = [393, 742];
test.use({ viewport: { width: WIDTH, height: HEIGHT }, hasTouch: true });
test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'in one browser: the others do not tell of a finger');
});

const look = async (page: Page, address: string) => {
  await page.goto(`/#/${address}`);
  await rest(page);
};
const sheet = async (page: Page) => (await page.locator('.panel').boundingBox())!;
/** A finger that goes from one height to another. */
const pull = async (page: Page, from: number, to: number) => {
  await page.mouse.move(150, from);
  await page.mouse.down();
  await page.mouse.move(150, to, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(350);
};

for (const view of VIEWS)
  test(`${view}: the picture has the screen, and the panel comes when it is called`, async ({
    page,
  }, { project }) => {
    test.skip(project.name === 'phone' && view !== 'black-hole', 'once is enough without a card');
    const wrong = complaints(page);
    await look(page, view);
    // Six sevenths of the screen are the picture's.
    const closed = await sheet(page);
    expect(closed.height).toBeLessThan(HEIGHT / 7);
    expect(closed.y + closed.height).toBeCloseTo(HEIGHT, 0);
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('group', { name: 'Scenes' })).toBeVisible();
    expect(await page.locator('.body').evaluate((e) => (e as HTMLElement).inert)).toBe(true);
    await page.getByRole('heading', { level: 1 }).tap();
    await page.waitForTimeout(350);
    expect((await sheet(page)).height).toBeCloseTo(HEIGHT / 2, -1);
    // What slides under the finger is not touched by it.
    await expect(page.getByRole('tab', { name: 'Play' })).toHaveAttribute('aria-selected', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH); // prettier-ignore
    expect(wrong).toEqual([]);
  });

test('the sheet goes along with a finger, stays where it is let go, and closes near its foot', async ({
  page,
}) => {
  await look(page, 'films');
  const head = (await sheet(page)).y + 20;
  await pull(page, head, 300);
  const open = await sheet(page);
  expect(open.y).toBeCloseTo(280, -1);
  // The picture has moved to what is left: its middle is above the sheet.
  await rest(page);
  await expect(page.getByLabel('Readings')).toContainText('joins both rims');
  // It never covers the buttons at the top.
  await pull(page, open.y + 20, 5);
  expect((await sheet(page)).y).toBeGreaterThan(50);
  await pull(page, (await sheet(page)).y + 20, HEIGHT - 40);
  expect((await sheet(page)).height).toBeLessThan(HEIGHT / 7);
  // A screen reader clicks without a finger, and the pull before does not count against that.
  await page.getByRole('heading', { level: 1 }).dispatchEvent('click');
  await page.waitForTimeout(350);
  expect((await sheet(page)).height).toBeCloseTo(HEIGHT / 2, -1);
});

test('scenes and buttons are at hand without the panel', async ({ page }) => {
  await look(page, 'black-hole');
  await page.getByRole('button', { name: 'The bare hole' }).tap();
  await expect(page.getByRole('button', { name: 'The bare hole' })).toHaveAttribute('aria-pressed', 'true'); // prettier-ignore
  await page.getByRole('button', { name: 'Fall in' }).tap();
  await expect(page.locator('.inset')).toContainText('your clock');
  expect((await sheet(page)).height).toBeLessThan(HEIGHT / 7);
});

test('on its side the sheet stands at the right, and leaves the picture its height', async ({
  page,
}) => {
  await page.setViewportSize({ width: 851, height: 393 });
  await look(page, 'egg');
  const closed = await sheet(page);
  expect(closed.width).toBeLessThan(0.47 * 851);
  await page.getByRole('heading', { level: 1 }).tap();
  await page.waitForTimeout(350);
  const open = await sheet(page);
  expect(open.x + open.width).toBeCloseTo(851, 0);
  expect(open.height).toBeGreaterThan(0.8 * 393);
  await expect(page.getByRole('tab', { name: 'Play' })).toHaveAttribute('aria-selected', 'true');
});

test('a phone that is turned keeps the head of an open sheet in sight', async ({ page }) => {
  await look(page, 'egg');
  await pull(page, (await sheet(page)).y + 20, 5);
  expect((await sheet(page)).height).toBeGreaterThan(650);
  await page.setViewportSize({ width: 851, height: 393 });
  await page.waitForTimeout(350);
  expect((await sheet(page)).y).toBeGreaterThan(50);
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
});
