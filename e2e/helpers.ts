import { readdirSync, existsSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

/** The views of the atlas: the folders that have a manifest. */
export const VIEWS = readdirSync('src/views').filter((v) => existsSync(`src/views/${v}/view.ts`));

/** Not a fault: a size that changed while sizes were told is told in the next frame, says the specification. */
const LATER = 'ResizeObserver loop completed with undelivered notifications.';
/** Nor is this: a hint of Chromium's that to read a pixel means to wait, which is what we read it for. */
const WAITS = 'GPU stall due to ReadPixels';
/** Nor this: Firefox takes the tests, which go from page to page without a visitor, for somebody who tracks one. */
const TRACKS = 'has been classified as a bounce tracker';

/** Collects what the page complains about: there is nothing to complain about. */
export function complaints(page: Page): string[] {
  const list: string[] = [];
  const complain = (text: string) =>
    [LATER, WAITS, TRACKS].some((x) => text.includes(x)) || list.push(text);
  page.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') complain(m.text());
  });
  page.on('pageerror', (e) => complain(String(e)));
  return list;
}

export async function open(page: Page, address: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`/#/${address}`);
  await rest(page);
  // On a phone the panel is a sheet that one pulls up.
  const sheet = page.getByRole('button', { name: 'Panel' });
  if ((await sheet.getAttribute('aria-expanded')) === 'false') {
    await sheet.click();
    await rest(page);
  }
}

/** All scenes of a view, and the family in which each is shown, where there are such. */
export async function scenes(page: Page): Promise<{ name: string; family?: string }[]> {
  const shown = page.getByRole('group', { name: 'Scenes' }).getByRole('button');
  const families = page.getByRole('group', { name: 'Families' }).getByRole('button');
  const list: { name: string; family?: string }[] = [];
  for (const family of await families.allInnerTexts()) {
    await families.filter({ hasText: family }).click();
    list.push(...(await shown.allInnerTexts()).map((name) => ({ name: name.trim(), family })));
  }
  return list.length ? list : (await shown.allInnerTexts()).map((name) => ({ name: name.trim() }));
}
/** Goes to a scene, wherever it is shown. */
export async function choose(page: Page, name: string): Promise<void> {
  const one = page.getByRole('group', { name: 'Scenes' }).getByRole('button', { name, exact: true }); // prettier-ignore
  const families = page.getByRole('group', { name: 'Families' }).getByRole('button');
  for (let i = 0; i < (await families.count()) && !(await one.isVisible()); i++)
    await families.nth(i).click();
  await one.click();
}

/** Waits until the picture is at rest and hides nothing any more. */
export async function rest(page: Page): Promise<void> {
  const frames = () =>
    page.evaluate(
      () => new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next))),
    );
  await frames();
  await expect(page.locator('canvas[data-still][data-told]')).toBeVisible();
  await frames();
}

/**
 * The address, which the page writes a moment after the last change. It is the clock of the page that is waited for: a
 * busy one is late.
 */
export function address(page: Page): Promise<string> {
  return page.evaluate(async () => {
    await new Promise((next) => setTimeout(next, 350));
    return window.location.href;
  });
}

/** The picture without the panel, as it is once at rest. */
export async function picture(page: Page): Promise<string> {
  await rest(page);
  return (await page.locator('canvas').screenshot()).toString('base64');
}

/** Share of the pixels of two pictures that differ by more than a trace. */
export function difference(page: Page, a: string, b: string): Promise<number> {
  return page.evaluate(
    async (pictures) => {
      const [p, q] = await Promise.all(
        pictures.map(async (text) => {
          const image = new Image();
          image.src = `data:image/png;base64,${text}`;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (p.length !== q.length) return 1;
      let other = 0;
      for (let i = 0; i < p.length; i += 4)
        if (Math.max(...[0, 1, 2].map((k) => Math.abs(p[i + k] - q[i + k]))) > 9) other++;
      return (4 * other) / p.length;
    },
    [a, b],
  );
}
