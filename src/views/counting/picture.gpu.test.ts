import { afterEach, expect, test } from 'vitest';
import { initial, Store } from '../../app/store';
import type { StateOf } from '../../app/view';
import { onCard } from '../../gpu/compute';
import { Stage } from '../../gpu/stage';
import type { Vec2, Vec3 } from '../../kernel/types';
import { Chart } from '../../maths/hyperbolic';
import * as exact from './kernel';
import kernels from './kernel.ts?glsl';
import counting from './picture';
import { across, bound, first, ln, lone, middle, states } from './tiles';
import { controls } from './view';

const [WIDTH, HEIGHT] = [500, 400];
const host = document.createElement('div');
host.style.cssText = `width: ${WIDTH}px; height: ${HEIGHT}px; position: fixed; left: 0; top: 0`;
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

/** Draws the view in a state; gives the light at a place of the picture. */
async function draw(state: Partial<StateOf<typeof controls>>) {
  stage?.dispose();
  stage = new Stage(host);
  stage.playing = false;
  await expect.poll(() => stage!.width).toBe(WIDTH);
  const store = new Store({ ...initial(controls), ...state });
  stage.show((s) => {
    const p = counting(s, store);
    p.set(store.get(), new Set(Object.keys(store.get()) as never));
    return p;
  });
  stage.settle(16);
  return ([x, y]: Vec2) =>
    stage!.read(Math.round(WIDTH + x * HEIGHT), Math.round(HEIGHT + y * HEIGHT), 1, 1);
}

test('the card folds the plane as 64 bits do', () => {
  const gl = document.createElement('canvas').getContext('webgl2')!;
  const [f0, f1, fi] = first([3, 3, 1]).f;
  const items = Array.from({ length: 2000 }, (_, i) => [
    4 * Math.sin(7.3 * i),
    Math.exp(2.2 * Math.sin(3.7 * i) - 1.6),
    0,
    0,
  ]);
  const input = new Float32Array(items.flat());
  const call = `fold(x(0).x, x(0).y, ${f0}., ${f1}., ${fi}.)`;
  const alone = ln(lone([3, 3, 1]));
  const places = onCard(gl, kernels, `vec4(${call}.m0, ${call}.m1, 0, 0)`, input);
  const ways = onCard(gl, kernels, `vec4(away(${call}.m0, ${call}.m1, ${call}.m3), 0, 0)`, input);
  const sizes = onCard(gl, kernels, `index(${call}.m2, ${alone}, false)`, input);
  let wrong = 0;
  let worst = 0;
  let lean = 0;
  for (let i = 0; i < items.length; i++) {
    const [x, y, f, turned] = exact.fold(input[4 * i], input[4 * i + 1], f0, f1, fi);
    const [size] = exact.index(f as Vec3, alone, false);
    // Beside a wall rounding may choose either tile.
    if (Math.min(...exact.walls(x, y)) < 1e-3) continue;
    if (Math.hypot(places[4 * i] - x, places[4 * i + 1] - y) / y > 2e-3) wrong++;
    worst = Math.max(worst, Math.abs(sizes[4 * i] / size - 1));
    const [one, two] = [...exact.walls(x, y)].sort((a, b) => a - b);
    const [u, v] = exact.away(x, y, turned);
    if (two - one > 1e-2) lean = Math.max(lean, Math.hypot(ways[4 * i] - u, ways[4 * i + 1] - v));
  }
  expect(wrong).toBe(0);
  expect(worst).toBeLessThan(2e-5);
  expect(lean).toBeLessThan(5e-3);
});

test.each([
  [1, 1, 0],
  [1, 10, 6],
  [3, 3, 2],
])('tiles are blue or garnet by the sign of the number on them: %i, %i, %i', async (n, m, l) => {
  const light = await draw({ electric: n, magnetic: m, both: l, vacuum: [0.5, 40] });
  const chart = new Chart(controls.map.value, 0.87);
  const alone = lone([n, m, l]);
  let tiles = 0;
  for (const way of [[], [0], [1], [2], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]]) {
    const tile = way.reduce(across, first([n, m, l]));
    const index = bound(tile).pairs.reduce((sum, p) => sum + states(p), alone);
    // Beside the middle, on the way to each cusp, there is glass and no numeral somewhere.
    const [x, y] = middle(tile);
    const votes = [
      [0, 1.12],
      [0.14, 1],
      [-0.14, 1],
      [0, 0.88],
    ].map(([dx, h]) => {
      // prettier-ignore
      const [r, , b] = light(chart.to([x + dx * y, h * y]));
      return Math.sign(b - r);
    });
    const sum = votes.reduce((a, b) => a + b, 0);
    if (sum === 0) continue;
    expect(Math.sign(sum), `${way}`).toBe(index > 0n ? 1 : -1);
    tiles++;
  }
  expect(tiles).toBeGreaterThan(7);
});

test('walls stand where the plane has them', async () => {
  await draw({ plane: 'half', map: [0.5, 1.1, 0, 1], vacuum: [0.5, 90], pairs: false });
  const chart = new Chart([0.5, 1.1, 0], 0);
  // High above the numbers, across the walls from 0 to ∞ and from 1 to ∞: gold is red and blue is not.
  const row = Array.from(stage!.read(0, Math.round(1.86 * HEIGHT), 2 * WIDTH, 1));
  for (const p of [0, 1]) {
    const x = WIDTH + chart.edge([p, 1])[0] * HEIGHT;
    let [sum, at] = [0, 0];
    for (let i = Math.round(x) - 25; i <= x + 25; i++) {
      const gold = Math.max(0, row[4 * i] - row[4 * i + 2]);
      sum += gold;
      at += gold * (i + 0.5);
    }
    expect(sum).toBeGreaterThan(0.5);
    expect(Math.abs(at / sum - x)).toBeLessThan(1.5);
  }
});
