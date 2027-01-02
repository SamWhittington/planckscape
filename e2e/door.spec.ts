import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { complaints, rest } from './helpers.ts';

test.beforeEach(({ browserName }, { project }) => {
  test.skip(project.name === 'phone' || browserName === 'firefox', 'in two browsers');
});
const door = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Planckscape' })).toBeVisible();
};
const tour = (page: Page) => page.getByRole('button', { name: /Take the tour/ });

test('whoever comes without an address stands at the door, before a picture that can be touched', async ({
  page,
}) => {
  const wrong = complaints(page);
  await door(page);
  await rest(page);
  await expect(page.locator('.panel')).toBeHidden();
  await expect(tour(page)).toBeVisible();
  // The address does not say what is behind the door.
  expect(new URL(page.url()).hash).toBe('');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: /^Touch this one/ }).click();
  await expect(page.locator('.panel')).toBeVisible();
  await expect.poll(() => new URL(page.url()).hash).toMatch(/^#\/black-hole/);
  // The way back leads to the door again.
  await page.goBack();
  await expect(tour(page)).toBeVisible();
  await page.getByRole('button', { name: /^All \d+ pictures/ }).click();
  await expect(page.getByRole('dialog', { name: 'All views' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Some of the pictures' }).getByRole('button', { name: 'The gem' }).click(); // prettier-ignore
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The gem');
  await expect(tour(page)).toBeHidden();
  expect(wrong).toEqual([]);
});

test('the tour goes on, waits, goes back, and leaves one with its picture', async ({ page }) => {
  const wrong = complaints(page);
  await door(page);
  await tour(page).click();
  const words = page.locator('.words');
  await expect(words).toContainText('This is a black hole');
  await expect(page.locator('audio, video')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(words).toContainText('two skies');
  await page.keyboard.press('ArrowRight');
  await expect(words).toContainText('String theory');
  await page.keyboard.press('ArrowLeft');
  await expect(words).toContainText('two skies');
  const share = () =>
    page
      .locator('.steps')
      .evaluate((e) => Number((e as HTMLElement).style.getPropertyValue('--share')));
  // The clock runs once the picture is there.
  await expect.poll(share).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Wait' }).click();
  await page.waitForTimeout(300);
  const held = await share();
  await page.waitForTimeout(500);
  expect(await share()).toBe(held);
  await page.getByRole('button', { name: 'Go on' }).click();
  await expect.poll(share).not.toBe(held);
  await page.getByRole('button', { name: 'Stay here' }).click();
  await expect(page.locator('.panel')).toBeVisible();
  await expect.poll(() => page.url()).toContain('space=twins');
  expect(page.url()).not.toContain('show=window');
  expect(wrong).toEqual([]);
});

test('the tour goes by itself from one picture to the next', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await door(page);
  await tour(page).click();
  await expect(page.locator('.words')).toContainText('This is a black hole');
  // Where frames come slowly its clock does too.
  await expect(page.locator('.words')).toContainText('two skies', { timeout: 80_000 });
});

test('whoever leaves while the next picture is on its way comes to where they wanted', async ({
  page,
}) => {
  const wrong = complaints(page);
  await door(page);
  await tour(page).click();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key);
  await page.keyboard.press('Escape');
  await expect(page.locator('.panel')).toBeVisible();
  // The fourth stop is where one was, though its picture had not come yet; and no other comes after it.
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('The spin foam');
  await page.waitForTimeout(1200);
  await expect(heading).toHaveText('The spin foam');
  await expect(page).toHaveTitle('The spin foam · Planckscape');
  await page.goBack();
  await expect(tour(page)).toBeVisible();
  await expect(page).toHaveTitle('Planckscape');
  await page.getByRole('button', { name: 'The gem' }).click();
  await page.waitForTimeout(1200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The gem');
  expect(wrong).toEqual([]);
});

test('after the graphics card has let go of the picture the door shows it again', async ({
  page,
}) => {
  await door(page);
  await rest(page);
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const lose = gl.getExtension('WEBGL_lose_context')!;
    lose.loseContext();
    setTimeout(() => lose.restoreContext(), 300);
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(tour(page)).toBeVisible();
  await rest(page);
});
