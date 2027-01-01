import { Vector3 } from 'three';
import { afterEach, expect, test } from 'vitest';
import { initial, Store } from '../../app/store';
import type { StateOf } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { onStage } from '../../app/onstage';
import { Stage } from '../../gpu/stage';
import { lens, type Quadric } from '../../polytope/universe';
import foam from './picture';
import { newton } from '../../look/soap';
import view, { controls } from './view';

const [WIDTH, HEIGHT] = [400, 400];
const host = document.createElement('div');
host.style.cssText = `width: ${WIDTH}px; height: ${HEIGHT}px; position: fixed; left: 0; top: 0`;
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

/** Whether a ray that starts in the bubble `own` ever comes where another one is nearer. */
function leaves(own: Quadric, others: Quadric[], o: Vector3, d: Vector3): boolean {
  return others.some((q) => {
    const [a, x, y, z, c] = own.map((v, i) => v - q[i]);
    const v = new Vector3(x, y, z);
    const [B, C] = [2 * a * o.dot(d) + v.dot(d), a * o.dot(o) + v.dot(o) + c];
    const D = B * B - 4 * a * C;
    return (
      D > 0 &&
      (Math.abs(a) < 1e-12 ? B < 0 : [1, -1].some((s) => (-B + s * Math.sqrt(D)) / (2 * a) > 0))
    );
  });
}

test('the four bubbles end in the picture where they end in theory', async () => {
  stage = new Stage(host);
  stage.playing = false;
  await expect.poll(() => stage!.width).toBe(WIDTH);
  const state = { ...initial(controls), ...view.scenes['Four bubbles'] } as StateOf<
    typeof controls
  >;
  const store = new Store(state);
  stage.show((s) => {
    const p = foam(s, store);
    p.set(state, new Set(Object.keys(state) as never));
    return p;
  });
  stage.settle(8);
  const universe = lens(1, 1);
  const seeds = Array.from({ length: 5 }, (_, i) =>
    universe.tidy(state.seeds.slice(5 * i, 5 * i + 4)),
  );
  const [outer, ...others] = seeds.map((x) => universe.nearness(x, 1));
  const eye = new Eye(0.45);
  eye.turn(state.camera);
  let edges = 0;
  for (const y of [240, 330, 400, 470, 560]) {
    const theory = Array.from({ length: 2 * WIDTH }, (_, x) =>
      leaves(
        outer,
        others,
        eye.place,
        eye.ray({ x: (x + 0.5 - WIDTH) / WIDTH, y: (y + 0.5 - HEIGHT) / HEIGHT }),
      ),
    );
    // Seen along its skin a film mirrors most: just inside the edge it is bright, outside it is dark.
    const row = Array.from({ length: 2 * WIDTH }, (_, x) =>
      Math.max(...stage!.read(x, y, 1, 1).slice(0, 3)),
    );
    for (const [first, step] of [
      [theory.indexOf(true), 1],
      [theory.lastIndexOf(true), -1],
    ]) {
      if (first < 4 || first > 2 * WIDTH - 5) continue;
      let seen = first - 12 * step;
      while (row[seen] < 0.03) seen += step;
      expect(Math.abs(seen - first), `row ${y}`).toBeLessThanOrEqual(2);
      edges++;
    }
  }
  expect(edges).toBeGreaterThan(5);
});

test('a bubble follows the hand, and stays where that rests', async () => {
  const { store, picture, draw } = await onStage(
    foam,
    controls,
    { ...view.scenes['S² × S¹'] } as never,
    { repair: view.repair as never, samples: 1 },
  );
  await expect.poll(() => (draw(), picture.busy ?? false)).toBe(false);
  const begin = store.get();
  let pulled = 0;
  for (let i = 0; i < 400; i++) {
    const at = { x: (i % 20) / 10 - 0.95, y: Math.floor(i / 20) / 10 - 0.95 };
    const hold = picture.grab!(at);
    if (!hold || pulled++ > 11) continue;
    const to = { x: -0.6 * at.x + 0.1, y: 0.5 - at.y };
    hold(to);
    const there = store.get().seeds;
    for (let k = 0; k < 4; k++) hold(to);
    store.get().seeds.forEach((x, k) => expect(x).toBeCloseTo(there[k], 3));
    store.set(begin);
  }
  expect(pulled).toBeGreaterThan(3);
});

test("Newton's colours: black where a film vanishes, then white, straw, purple, blue", () => {
  expect(Math.max(...newton(0))).toBeLessThan(1e-9);
  const [r, g, b] = newton(270);
  expect(Math.min(r, g, b)).toBeGreaterThan(0.8);
  const straw = newton(430);
  expect(straw[0]).toBeGreaterThan(3 * straw[2]);
  const purple = newton(550);
  expect(Math.min(purple[0], purple[2])).toBeGreaterThan(3 * purple[1]);
  const blue = newton(650);
  expect(blue[2]).toBeGreaterThan(3 * blue[0]);
});
