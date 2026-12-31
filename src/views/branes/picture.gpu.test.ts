import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { FINE, solve } from './body';
import { fibration, pair, periodsAt, placesOf } from './fibre';
import { ICOSAHEDRON, OCTAHEDRON } from './models';
import branes from './picture';
import { meets } from './touch';
import { controls } from './view';

const FAR = { width: 300, height: 300 };
/** From so far away that the picture is flat. */
const eye = (azimuth: number) => [azimuth, 0, 16] as const;

test('the cube is as wide in the picture as its area says', async () => {
  for (const [azimuth, wide] of [
    [0, Math.sqrt((4 * Math.PI) / 6)],
    [Math.PI / 4, Math.SQRT2 * Math.sqrt((4 * Math.PI) / 6)],
  ]) {
    const { picture, draw, stage } = await onStage(branes, controls, { share: 1, camera: eye(azimuth) }, FAR); // prettier-ignore
    await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
    draw();
    const unit = 300 / (0.3 * 16);
    // A quarter of the way up, away from the studs at the corners.
    const row = stage.read(0, Math.round(300 + 0.35 * unit), 600, 1);
    const lit = Array.from({ length: 600 }, (_, i) => i).filter((i) => row[4 * i + 2] > 0.035);
    // The faces that are seen are nearer than the middle by half an edge at most.
    expect((lit.at(-1)! - lit[0] + 1) / unit / wide).toBeGreaterThan(0.98);
    expect((lit.at(-1)! - lit[0] + 1) / unit / wide).toBeLessThan(1.07);
  }
});

test('the two blues are the two halves of the fundamental domain', async () => {
  const { picture, draw, stage } = await onStage(branes, controls, { camera: [0, 0, 5] }, FAR);
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  draw();
  const m = fibration(placesOf(controls.f.value), placesOf(controls.g.value), 0.5, Math.PI);
  const { body: solved } = solve(placesOf(controls.f.value), placesOf(controls.g.value), 0.5, Math.PI, FINE); // prettier-ignore
  const body = { ...solved!, spots: solved!.places };
  const w = new Eye(0.3);
  w.turn([0, 0, 5]);
  let [agree, all] = [0, 0];
  const pixels = stage.read(180, 180, 240, 240);
  for (let y = 10; y < 240; y += 17)
    for (let x = 10; x < 240; x += 17) {
      const to = { x: (180 + x) / 300 - 1, y: (180 + y) / 300 - 1 };
      const place = meets(body, w, to);
      if (!place) continue;
      const p = periodsAt(m, pair(place));
      // τ is moved into the fundamental domain, by shifts and inversions.
      let [a, b] = [(p[2] * p[0] + p[3] * p[1]) / (p[0] ** 2 + p[1] ** 2), (p[3] * p[0] - p[2] * p[1]) / (p[0] ** 2 + p[1] ** 2)]; // prettier-ignore
      for (let k = 0; k < 50; k++) {
        a -= Math.round(a);
        const n = a * a + b * b;
        if (n >= 1) break;
        [a, b] = [-a / n, b / n];
      }
      // Not where a wire may be.
      if (Math.min(Math.abs(a), 0.5 - Math.abs(a), Math.hypot(a, b) - 1) < 0.06) continue;
      const i = 4 * (y * 240 + x);
      const [red, green, blue] = pixels.subarray(i, i + 3);
      // Nor where a lamp is mirrored in the glaze.
      if (red > 0.1 * blue) continue;
      all++;
      if (green / blue > 0.38 === a > 0) agree++;
    }
  expect(all).toBeGreaterThan(15);
  expect(agree / all, `${agree} of ${all}`).toBeGreaterThan(0.95);
});

test('beads brought together make an octahedron, and the readings say so', async () => {
  const { picture, store } = await onStage(branes, controls, { share: 0 });
  expect(picture.facts!()[1].value).toBe('12 × II');
  store.set({ g: OCTAHEDRON });
  expect(picture.facts!().map((f) => f.value).slice(0, 3)).toEqual(['24 at 6 places', '6 × IV', '6 × su(3)']); // prettier-ignore
  await expect.poll(() => picture.facts!()[3].value, { timeout: 20_000 }).toMatch(/10⁻/);
  store.set({ g: ICOSAHEDRON });
  expect(picture.facts!()[0].value).toBe('24 at 12 places');
});

test('a bead follows the hand', async () => {
  const { picture, store } = await onStage(branes, controls, { camera: [0, 0, 5] });
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  // A zero of g is seen near the middle, at (0, 0.85, 0.53) turned by the order of the axes.
  const before = store.get().g;
  let hold: ReturnType<NonNullable<typeof picture.grab>>;
  let from = { x: 0, y: 0 };
  for (let k = 0; k < 400 && !hold; k++) {
    from = { x: ((k % 20) - 10) / 20, y: (Math.floor(k / 20) - 10) / 20 };
    hold = picture.grab!(from);
  }
  expect(hold).toBeDefined();
  hold!({ x: from.x * 0.6 + 0.05, y: from.y * 0.6 });
  const { f, g } = store.get();
  expect([f, g]).not.toEqual([controls.f.value, before]);
});
