import { WebGLRenderer } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { onCard } from '../../gpu/compute';
import { Eye } from '../../gpu/eye';
import type { Vec3, Vec4 } from '../../kernel/types';
import { boost, move, times } from '../../maths/lorentz';
import { chance } from '../../maths/random';
import { point, reached, spinor, within } from './kernel';
import source from './kernel.ts?glsl';
import trees from './picture';
import { busiest, placed, tile, turnedTo } from './smith';
import { controls } from './view';
import { gammaOf, sew, walk } from './walk';

const sphere = (die: ReturnType<typeof chance>): Vec3 => {
  const p = [die.normal(), die.normal(), die.normal()];
  return p.map((x) => x / Math.hypot(...p)) as unknown as Vec3;
};

test('the card finds places in squares as 64 bits do', () => {
  const gl = new WebGLRenderer().getContext() as WebGL2RenderingContext;
  const die = chance(1);
  const input: number[] = [];
  const expected: number[] = [];
  for (let k = 0; k < 2000; k++) {
    const [low, high, c] = [sphere(die), sphere(die), sphere(die)].map(spinor);
    // Squares of all sizes, down to a thousandth.
    const size = 10 ** (-3 * die.uniform());
    const way = [size * die.uniform(), size * die.uniform()] as const;
    const u = point(reached(way, c, low, high));
    input.push(...u, 0, ...c, ...low, ...high);
    const [x, y] = within(spinor(u), c, low, high);
    expected.push(x / size, y / size, size);
  }
  const out = onCard(
    gl,
    source,
    'vec4(within(spinor(x(0).xyz), x(1), x(2), x(3)), 0, 0)',
    input,
    4,
  );
  const off = Array.from({ length: 2000 }, (_, k) => {
    const [x, y, size] = expected.slice(3 * k, 3 * k + 3);
    return Math.hypot(out[4 * k] / size - x, out[4 * k + 1] / size - y);
  }).sort((a, b) => a - b);
  // As shares of the side of the square.
  expect(off[1000]).toBeLessThan(2e-4);
  expect(off[1960]).toBeLessThan(2e-2);
});

test('each pixel shows the square in which it lies', async () => {
  const state = { matter: -7, seed: 5, squares: '4096', show: 'tiles', sewn: 0.5 } as const;
  const { stage, picture, draw } = await onStage(trees, controls, state, {
    width: 400,
    height: 400,
  });
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  draw();
  const pixels = stage.read(0, 0, 800, 800);

  // The same sphere, computed here.
  const steps = 2 ** 18;
  const path = walk(gammaOf(state.matter), steps, state.seed);
  const map = sew(path, 4096, steps / (4 * 4096));
  const lay = (a: number, b: number) => tile(map, [busiest(map, a), busiest(map, b)]);
  const marks = (t: ReturnType<typeof lay>, m: readonly number[]) =>
    Float64Array.from({ length: 1024 }, (_, i) => Math.floor(((i + 0.5) / 1024) * map.edges)).reduce<number[]>((list, e) => { list.push(...move(m, placed(t.up[e], t.round[e]), [0, 0, 0])); return list; }, []); // prettier-ignore
  const [first, t] = [lay(0.05, 0.5), lay(0.2, 0.7)];
  const upside = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1];
  const turn = turnedTo(Float64Array.from(marks(t, t.map)), Float64Array.from(marks(first, times(upside, first.map)))); // prettier-ignore
  const all = times(times(boost([0, 0, 0]), turn), t.map);
  const see = (p: Vec3): Vec4 => spinor(move(all, p, [0, 0, 0]) as unknown as Vec3);
  const [low, high] = [see([0, 0, -1]), see([0, 0, 1])];
  const corners = Array.from(t.sizes, (s, e) => see(placed(t.up[e] - s / 2, t.round[e] - s / 2)));

  const eye = new Eye(0.23);
  eye.turn([-Math.PI / 2, 0.12, 5.6]);
  let [right, wrong] = [0, 0];
  for (let i = 120; i < 680; i += 23)
    for (let j = 120; j < 680; j += 23) {
      const d = eye.ray({ x: (i + 0.5) / 400 - 1, y: (j + 0.5) / 400 - 1 });
      const b = d.dot(eye.place);
      const h = b * b - eye.place.lengthSq() + 1;
      if (h < 0.05) continue;
      const p = eye.place.clone().addScaledVector(d, -b - Math.sqrt(h));
      const u = spinor(p.toArray());
      const e = corners.findIndex((c, k) => {
        const [x, y] = within(u, c, low, high);
        const s = t.sizes[k];
        const z = y < s / 2 - Math.PI ? y + 2 * Math.PI : y;
        return Math.min(x, z) > 0.2 * s && Math.max(x, z) < 0.8 * s;
      });
      if (e < 0) continue;
      const at = 4 * (800 * j + i);
      const [r, g, blue] = pixels.subarray(at, at + 3);
      // In the light of a lamp black glass and enamel look alike.
      if (Math.min(r, g, blue) > 0.25) continue;
      const coloured = Math.max(r, g, blue) - Math.min(r, g, blue) > 0.06;
      if (coloured === map.closed[e] + 1 <= map.edges) right++;
      else wrong++;
    }
  expect(right).toBeGreaterThan(120);
  expect(wrong / right).toBeLessThan(0.06);
});

test('a pole follows the hand', async () => {
  const { picture, store } = await onStage(trees, controls, {
    squares: '65536',

    seed: 3,
    matter: -25,
  });
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  let hold: ((to: { x: number; y: number }) => void) | undefined;
  for (let x = -0.9; x < 0.9 && !hold; x += 0.08)
    for (let y = -0.9; y < 0.9 && !hold; y += 0.08) hold = picture.grab!({ x, y });
  if (!hold) throw new Error('no pole in sight');
  const before = store.get().poles;
  hold({ x: 0.1, y: 0.1 });
  const after = store.get().poles;
  expect(after.filter((p, i) => p !== before[i]).length).toBe(1);
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  // The sphere turns a little under the new battery; close by, the hand can take the pole again.
  const near = [0, 0.09, -0.09].flatMap((x) => [0, 0.09, -0.09].map((y) => picture.grab!({ x: 0.1 + x, y: 0.1 + y }))); // prettier-ignore
  expect(near.some(Boolean)).toBe(true);
});
