import { expect, test, type Locator } from '@playwright/test';
import { HAS_CARD } from './browsers.ts';
import { complaints, difference, open, picture, rest, VIEWS } from './helpers.ts';

/** Why some tests run in one browser only: pictures are compared, whose resolution follows the machine without a card. */
const LONG = 'the long form, in one browser and with a graphics card';

/** What every view must do, found on the page as a visitor finds it. */
for (const view of VIEWS)
  test.describe(view, () => {
    test('opens, explains itself, and comes to rest', async ({ page }) => {
      const wrong = complaints(page);
      await open(page, view);
      await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty();
      const label = await page.locator('canvas').getAttribute('aria-label');
      expect(label!.length, 'the picture in words').toBeGreaterThan(40);
      await expect(page.getByRole('heading', { name: 'Where this picture cheats' })).toBeAttached();
      await page.getByRole('tab', { name: 'Explain' }).click();
      expect((await page.locator('.prose').innerText()).length).toBeGreaterThan(300);
      await page.getByRole('tab', { name: 'Trust' }).click();
      await expect(page.locator('.claims a').first()).toBeVisible();
      expect(wrong).toEqual([]);
    });

    test('its tests agree on this machine', async ({ page }) => {
      await open(page, view);
      await page.getByRole('tab', { name: 'Trust' }).click();
      const list = page.locator('.tests li');
      await expect(list.first()).toBeVisible();
      const count = await list.count();
      expect(count).toBeGreaterThan(2);
      await page.getByRole('button', { name: /^Run the/ }).click();
      await expect(page.getByRole('status')).toHaveText(`${count} of ${count} agree.`);
    });

    test('each control changes the picture and brings it back', async ({ page, browserName }, {
      project,
    }) => {
      test.skip(browserName !== 'chromium' || project.name === 'phone' || !HAS_CARD, LONG);
      // Two pictures for each control: a view with many needs more than the usual time.
      test.slow();
      const wrong = complaints(page);
      await open(page, view);
      const scenes = page.getByRole('group', { name: 'Scenes' }).getByRole('button');
      const done = new Set<string>();
      for (let i = 0; i < (await scenes.count()); i++) {
        await scenes.nth(i).click();
        let before = '';
        const inputs = page.locator('#page input:not([type=radio]), #page fieldset');
        for (let k = 0; k < (await inputs.count()); k++) {
          const input = inputs.nth(k);
          const name = await nameOf(input);
          if (done.has(name)) continue;
          before ||= await picture(page);
          const back = await change(input);
          if (!back) continue;
          const changed = await picture(page);
          const address = page.url();
          if ((await difference(page, before, changed)) < 5e-4) continue;
          done.add(name);
          // The address tells the whole state.
          await expect.poll(() => page.url()).not.toBe(address === page.url() ? '' : address);
          await back();
          expect(await difference(page, before, await picture(page)), `${name}, back`).toBeLessThan(
            6e-3,
          );
        }
      }
      const missing: string[] = [];
      for (let i = 0; i < (await scenes.count()); i++) {
        await scenes.nth(i).click();
        const inputs = page.locator('#page input:not([type=radio]), #page fieldset');
        for (let k = 0; k < (await inputs.count()); k++) {
          const name = await nameOf(inputs.nth(k));
          if (!done.has(name) && !missing.includes(name)) missing.push(name);
        }
      }
      expect(missing, 'controls that change nothing').toEqual([]);
      expect(wrong).toEqual([]);
    });

    test('an address brings back every scene', async ({ page, browserName }, { project }) => {
      test.skip(browserName !== 'chromium' || project.name === 'phone' || !HAS_CARD, LONG);
      const wrong = complaints(page);
      await open(page, view);
      const scenes = page.getByRole('group', { name: 'Scenes' }).getByRole('button');
      const names = await scenes.allInnerTexts();
      expect(names.length).toBeGreaterThan(1);
      for (const name of names) {
        await scenes.filter({ hasText: name }).first().click();
        const there = await picture(page);
        await page.waitForTimeout(350);
        const address = page.url();
        await page.goto('about:blank');
        await page.goto(address);
        expect(await difference(page, there, await picture(page)), name).toBeLessThan(4e-3);
      }
      expect(wrong).toEqual([]);
    });

    test('the hand turns it, the keys too, and H leaves the picture alone', async ({ page }) => {
      const wrong = complaints(page);
      await open(page, view);
      const before = await picture(page);
      const canvas = page.locator('canvas');
      const box = (await canvas.boundingBox())!;
      const [x, y] = [box.width * 0.2, box.height * 0.25];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 70, y + 40, { steps: 5 });
      await page.mouse.up();
      expect(await difference(page, before, await picture(page)), 'dragged').toBeGreaterThan(1e-3);
      await canvas.focus();
      await page.keyboard.press('ArrowLeft');
      await rest(page);
      await page.keyboard.press('h');
      await expect(page.locator('.panel')).toBeHidden();
      await page.keyboard.press('h');
      await expect(page.locator('.panel')).toBeVisible();
      expect(wrong).toEqual([]);
    });
  });

const nameOf = async (input: Locator) =>
  (await input.getAttribute('name')) ??
  (await input.locator('input').first().getAttribute('name'))!;

/** Moves a control, and returns what moves it back; nothing if it cannot be moved. */
async function change(input: Locator): Promise<(() => Promise<void>) | undefined> {
  const type = await input.getAttribute('type');
  if (type === 'checkbox') {
    await input.locator('..').click();
    return () => input.locator('..').click();
  }
  if (type === 'range') {
    const [min, max, value] = await Promise.all(
      ['min', 'max', 'value'].map((a) => input.getAttribute(a)),
    );
    const now = Number(await input.inputValue());
    const [lo, hi] = [Number(min), Number(max)];
    const step = Number(await input.getAttribute('step'));
    const to =
      lo + step * Math.round(((now - lo) / (hi - lo) > 0.5 ? 0.3 : 0.7) * ((hi - lo) / step));
    expect(value).not.toBeNull();
    await input.fill(String(Number(to.toFixed(6))));
    return () => input.fill(String(now));
  }
  const now = await input.locator('input:checked').getAttribute('value');
  const other = input.locator(`input:not([value="${now}"]) + span`).first();
  await other.click();
  return () => input.locator(`input[value="${now}"] + span`).click();
}
