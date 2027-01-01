import { expect, test, type Page } from '@playwright/test';
import { HAS_CARD } from './browsers.ts';
import { complaints, difference, open, picture, rest, VIEWS } from './helpers.ts';

/** Numbers that look like chance and come back the same. */
const chance = (seed: number) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

/** The brightest light of the picture (0 to 255), and how much of it is more than the night behind it. */
const seen = (page: Page, text: string) =>
  page.evaluate(async (text) => {
    const image = new Image();
    image.src = `data:image/png;base64,${text}`;
    await image.decode();
    // The panel covers the right of it.
    const wide = document.querySelector('.panel')?.getBoundingClientRect().left ?? innerWidth;
    const canvas = new OffscreenCanvas(Math.round((image.width * wide) / innerWidth), image.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let share = 0;
    for (let i = 0; i < data.length; i += 4)
      if (Math.max(data[i], data[i + 1], data[i + 2]) > 70) share += 4 / data.length;
    return share;
  }, text);

/** What a hand may do that means no harm: take anything, and pull it anywhere. */
for (const view of VIEWS)
  test(`${view}: pulled about, also out of the window, it stays in sight and in its address`, async ({
    page,
    browserName,
  }, { project }) => {
    test.skip(browserName !== 'chromium' || project.name === 'phone' || !HAS_CARD, 'in one browser with a graphics card'); // prettier-ignore
    const wrong = complaints(page);
    await open(page, view);
    const { width, height } = page.viewportSize()!;
    const random = chance(view.length * 7919 + view.charCodeAt(0));
    const wide = (await page.locator('.panel').boundingBox())!.x;
    for (let pull = 0; pull < 6; pull++) {
      await page.mouse.move(wide * (0.25 + 0.5 * random()), height * (0.2 + 0.6 * random()));
      await page.mouse.down();
      for (let i = 0; i < 5; i++)
        await page.mouse.move(width * (1.4 * random() - 0.2), height * (1.4 * random() - 0.2), { steps: 4 }); // prettier-ignore
      await page.mouse.up();
    }
    await page.mouse.move(wide / 2, height / 2);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, i % 2 ? 300 : -240);
    const there = await picture(page);
    expect(await seen(page, there), 'something to see').toBeGreaterThan(1e-3);
    // The address keeps nothing that the view would not allow: with it the picture comes back.
    await page.waitForTimeout(350);
    const address = page.url();
    await page.goto('about:blank');
    await page.goto(address);
    expect(await difference(page, there, await picture(page)), address).toBeLessThan(0.02);
    expect(wrong).toEqual([]);
  });

test.describe('the hand', () => {
  test.beforeEach(({ browserName }, { project }) => {
    test.skip(project.name === 'phone' || (browserName !== 'chromium' && !HAS_CARD), 'a mouse, and a graphics card'); // prettier-ignore
  });
  const camera = (page: Page) => /camera=([^&]*)/.exec(page.url())?.[1] ?? '';
  const settled = async (page: Page) => {
    await page.waitForTimeout(350);
    return camera(page);
  };

  test('the other buttons of a mouse move nothing', async ({ page }) => {
    await open(page, 'black-hole');
    const before = await settled(page);
    await page.mouse.move(300, 300);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(420, 360, { steps: 4 });
    await page.mouse.up({ button: 'right' });
    expect(await settled(page)).toBe(before);
  });

  test('what was let go unseen is not in the hand any more', async ({ page }) => {
    await open(page, 'black-hole');
    const canvas = page.locator('canvas');
    // Each browser numbers its mouse in its own way.
    await canvas.evaluate((c: HTMLCanvasElement) =>
      c.addEventListener('pointerdown', (e) => (c.dataset.mouse = String(e.pointerId))),
    );
    await page.mouse.move(300, 300);
    await page.mouse.down();
    await page.mouse.move(360, 330, { steps: 3 });
    expect(await canvas.getAttribute('data-held')).toBe('view');
    // The page is told of no release; the next movement is one without a button.
    await canvas.evaluate((c) => {
      const pointerId = Number(c.dataset.mouse);
      const move = { clientX: 361, clientY: 330, buttons: 0, pointerId, bubbles: true };
      c.dispatchEvent(new PointerEvent('pointermove', move));
    });
    expect(await canvas.getAttribute('data-held')).toBeNull();
    await page.mouse.up();
  });

  test('a thing in the hand stays behind when the view changes', async ({ page }) => {
    const wrong = complaints(page);
    await open(page, 'k3');
    await page.mouse.move(430, 380);
    await page.mouse.down();
    await page.mouse.move(470, 350, { steps: 4 });
    expect(await page.locator('canvas').getAttribute('data-held')).toBe('thing');
    await page.keyboard.press(']');
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/K3/);
    const there = page.url();
    await page.mouse.move(600, 200, { steps: 4 });
    await page.mouse.up();
    await rest(page);
    expect(page.url().split('?')[0]).toBe(there.split('?')[0]);
    expect(page.url()).not.toMatch(/[?&][abc]=/);
    expect(wrong).toEqual([]);
  });

  test('two fingers on a trackpad move the eye as far as they spread', async ({ page }) => {
    await open(page, 'black-hole?camera=0,0.2,26');
    const pinch = (deltaY: number) =>
      page.evaluate(
        (deltaY) =>
          document
            .querySelector('canvas')!
            .dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, cancelable: true })),
        deltaY,
      );
    // Browsers tell a spread by the factor e^0.3 in steps that add up to −30. The page itself is not magnified.
    for (let i = 0; i < 10; i++) expect(await pinch(-3)).toBe(false);
    const distance = Number((await settled(page)).split(',')[2]);
    expect(distance / 26).toBeCloseTo(Math.exp(-0.3), 2);
  });

  test('nor does Safari magnify the page, which tells of fingers in its own way', async ({
    page,
  }) => {
    await open(page, 'black-hole?camera=0,0.2,26');
    const kept = await page.evaluate(() =>
      [
        ['gesturestart', 1],
        ['gesturechange', 1.2],
        ['gesturechange', 1.5],
      ].map(([type, scale]) => {
        const event = Object.assign(new Event(type as string, { cancelable: true }), { scale });
        return document.querySelector('canvas')!.dispatchEvent(event);
      }),
    );
    expect(kept).toEqual([false, false, false]);
    const distance = Number((await settled(page)).split(',')[2]);
    expect(distance / 26).toBeCloseTo(1 / 1.5, 2);
  });

  test('the K3 comes back to its place when it is let go', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, 'k3');
    await page.mouse.move(430, 380);
    await page.mouse.down();
    await page.mouse.move(900, -200, { steps: 12 });
    await page.mouse.move(40, 760, { steps: 12 });
    await page.mouse.up();
    // At rest it looks as its address says, wherever the hand was.
    const there = await picture(page);
    expect(await seen(page, there)).toBeGreaterThan(0.03);
    await page.waitForTimeout(350);
    const address = page.url();
    await page.goto('about:blank');
    await page.goto(address);
    expect(await difference(page, there, await picture(page))).toBeLessThan(0.02);
  });
});

test('the picture has the pixels of the screen, also of another to which the window is taken', async ({
  page,
  browserName,
}, { project }) => {
  test.skip(browserName !== 'chromium' || project.name === 'phone', 'only Chromium can be told');
  await open(page, 'egg');
  const pixels = () =>
    page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width / c.clientWidth);
  const cdp = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize()!;
  // A screen with twice the pixels; then a page that is zoomed in on it; and back.
  for (const deviceScaleFactor of [2, 2.5, 1]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false }); // prettier-ignore
    // So emulated, the page is told nothing; with the next movement the picture has them.
    await page.locator('canvas').press('ArrowLeft');
    await expect.poll(pixels).toBeCloseTo(deviceScaleFactor, 1);
    await rest(page);
  }
});
