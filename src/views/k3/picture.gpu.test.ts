import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { gauss, localAt } from './curvature';
import { sample, solve } from './metric';
import k3 from './picture';
import { height, reach } from './surface';
import { controls } from './view';

const settled = async (state: object) => {
  const all = await onStage(k3, controls, state);
  await expect.poll(() => all.picture.busy, { timeout: 40_000 }).toBe(false);
  all.draw();
  return all;
};

test('the surface is as wide in the picture as in its equation', async () => {
  const q = { a: 0, b: 0, c: -1 };
  const { stage } = await settled({ ...q, length: 0, start: [-1, 0, 0], camera: [0, 0, 14] });
  // x⁴ + y⁴ + z⁴ = 1 is 2 wide along the axes.
  const unit = 300 / (0.3 * 14 * reach(q));
  const row = stage.read(0, 300, 600, 1);
  const lit = Array.from({ length: 600 }, (_, i) => i).filter((i) => row[4 * i] > 0.05);
  const wide = (lit.at(-1)! - lit[0] + 1) / unit;
  expect(wide).toBeGreaterThan(1.96);
  expect(wide).toBeLessThan(2.06);
});

test('red is where the metric is curved like a sphere, blue where like a saddle', async () => {
  const q = { a: 0.6, b: -1.8, c: 1 };
  const { stage } = await settled({ ...q, length: 0, start: [-1, -1, -1], camera: [0, 0, 14] });
  const metric = solve(q, 6, sample(q, 1000));
  const unit = 300 / (0.3 * 14 * reach(q));
  let [agree, all] = [0, 0];
  for (let y = -1.2; y <= 1.2; y += 0.15)
    for (let z = -1.2; z <= 1.2; z += 0.15) {
      // From so far away the line of sight runs along x; the first zero of the quartic is seen.
      let x = 2;
      while (x > -2 && height(q, x, y, z) > 0) x -= 0.002;
      if (x <= -2) continue;
      const k = gauss(localAt(q, metric, [x, 0, y, 0, z, 0, 1, 0], true, true));
      if (Math.abs(k) < 1) continue;
      const near = 1 / (1 - x / (14 * reach(q)));
      const [r, , b] = stage.read(Math.round(300 + y * unit * near), Math.round(300 + z * unit * near), 1, 1); // prettier-ignore
      all++;
      if (r > b === k > 0) agree++;
    }
  expect(all).toBeGreaterThan(40);
  expect(agree / all, `${agree} of ${all}`).toBeGreaterThan(0.95);
});

test('the hand pulls the surface, and the metric is found again', async () => {
  const { picture, store } = await settled({ camera: [0, 0, 5], a: 0, b: 0, c: -1 });
  expect(picture.facts!()[0].value).toMatch(/^σ = 1\.\d · 10⁻⁴$/);
  expect(picture.facts!()[3].value).toBe('2.00 × 2π; exact: 2');
  const hold = picture.grab!({ x: 0.2, y: -0.25 })!;
  hold({ x: 0.26, y: -0.32 });
  const { a, b, c } = store.get();
  expect([a, b, c]).not.toEqual([0, 0, -1]);
  await expect.poll(() => picture.busy, { timeout: 40_000 }).toBe(false);
  expect(picture.facts!()[3].value).toMatch(/^(2\.00|1\.99|2\.01) × 2π/);
  store.set({ metric: 'study' });
  await expect.poll(() => picture.busy, { timeout: 40_000 }).toBe(false);
  expect(picture.facts!()[1].value).toBe('of the space around');
});
