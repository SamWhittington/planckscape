import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import gem from './picture';
import { stoneOf } from './stone';
import { controls } from './view';

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: readonly number[], b: readonly number[]) => a.map((x, k) => x - b[k]);
const cross = (a: readonly number[], b: readonly number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Which facet a ray meets first, by all planes one after another, and how far from its middle, in hyperbolic space. */
function meets(stone: ReturnType<typeof stoneOf>, eye: readonly number[], d: readonly number[]) {
  const p = (i: number) => [...stone.corners.subarray(3 * i, 3 * i + 3)];
  let [near, far, facet] = [-Infinity, Infinity, -1];
  stone.faces.forEach(([a, b, c], i) => {
    const n = cross(minus(p(b), p(a)), minus(p(c), p(a)));
    const [s, t] = [dot(n, d), dot(n, minus(p(a), eye))];
    if (s < 0 && t / s > near) [near, facet] = [t / s, i];
    if (s > 0) far = Math.min(far, t / s);
  });
  if (near >= far) return null;
  const x = eye.map((e, k) => e + near * d[k]);
  // The middle of an ideal triangle: the point (1, x) that is as far from all three corners, on the light cone.
  const cone = (u: readonly number[], v: readonly number[]) => 1 - dot(u, v);
  const [a, b, c] = stone.faces[facet].map(p);
  const [bc, ca, ab] = [cone(b, c), cone(c, a), cone(a, b)];
  const w = [bc / (ca * ab), ca / (ab * bc), ab / (bc * ca)].map(Math.sqrt);
  const sum = [1, ...[0, 1, 2]].map((_, k) =>
    k === 0 ? w[0] + w[1] + w[2] : w[0] * a[k - 1] + w[1] * b[k - 1] + w[2] * c[k - 1],
  );
  const size = Math.sqrt(sum[0] ** 2 - sum[1] ** 2 - sum[2] ** 2 - sum[3] ** 2);
  const cosh = (sum[0] - dot(sum.slice(1), x)) / (size * Math.sqrt(1 - dot(x, x)));
  return Math.acosh(Math.max(1, cosh));
}

test('the stone is where its planes are, and the circles have the radius ½ log 3', async () => {
  const state = { corners: 20, seed: 9 };
  const size = 500;
  const { stage, picture, draw } = await onStage(gem, controls, state, { width: size, height: size, samples: 24 }); // prettier-ignore
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  draw();
  const pixels = stage.read(0, 0, 2 * size, 2 * size);
  const stone = stoneOf(state.corners, state.seed);
  const eye = new Eye(0.23);
  eye.turn([-Math.PI / 2, 0.12, 5.6]);
  const from = eye.place.toArray();
  const at = (i: number, j: number) => {
    const d = eye.ray({ x: (i + 0.5) / size - 1, y: (j + 0.5) / size - 1 }).toArray();
    const [r, , b] = pixels.subarray(4 * (2 * size * j + i));
    return { far: meets(stone, from, d), warm: r / (b + 1e-4), bright: r + b };
  };
  const [gold, glass, night]: number[][] = [[], [], []];
  for (let i = 60; i < 2 * size - 60; i += 7)
    for (let j = 60; j < 2 * size - 60; j += 7) {
      const { far, warm, bright } = at(i, j);
      if (far === null) night.push(bright);
      else if (Math.abs(far - Math.log(3) / 2) < 0.012) gold.push(warm);
      else if (Math.abs(far - Math.log(3) / 2) > 0.09) glass.push(warm);
    }
  expect(gold.length).toBeGreaterThan(60);
  const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
  // Gold throws back more red than blue; the glass is blue.
  expect(gold.filter((x) => x > 1.3).length / gold.length).toBeGreaterThan(0.95);
  expect(median(glass)).toBeLessThan(0.8);
  // Around the stone there is nothing but night, less for the light of its halo and its beads.
  expect(night.filter((x) => x < 0.06).length / night.length).toBeGreaterThan(0.98);
});

test('a corner follows the hand, and the stone stays convex', async () => {
  const { picture, store } = await onStage(gem, controls, { corners: 12, seed: 3 });
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  let hold: ((to: { x: number; y: number }) => void) | undefined;
  for (let x = -0.9; x < 0.9 && !hold; x += 0.05)
    for (let y = -0.9; y < 0.9 && !hold; y += 0.05) hold = picture.grab!({ x, y });
  hold!({ x: 0.1, y: 0.2 });
  expect(store.get().moved.length).toBe(3);
  expect(picture.facts!()[0].value).toBe('20');
  expect(picture.grab!({ x: 0.1, y: 0.2 })).toBeDefined();
});
