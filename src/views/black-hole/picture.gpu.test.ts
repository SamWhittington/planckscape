import { afterEach, expect, test } from 'vitest';
import { initial, Store } from '../../app/store';
import type { StateOf } from '../../app/view';
import { Stage } from '../../gpu/stage';
import { shadow } from '../../light/orbits';
import blackHole from './picture';
import { controls } from './view';

const [WIDTH, HEIGHT] = [500, 300];
const host = document.createElement('div');
host.style.cssText = `width: ${WIDTH}px; height: ${HEIGHT}px; position: fixed; left: 0; top: 0`;
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

/** Draws the view in a state, and gives the light in one row or column through a place. */
async function draw(state: Partial<StateOf<typeof controls>>, samples = 12) {
  stage?.dispose();
  stage = new Stage(host);
  stage.playing = false;
  await expect.poll(() => stage!.width).toBe(WIDTH);
  const store = new Store({ ...initial(controls), ...state });
  stage.show((s) => {
    const p = blackHole(s, store);
    p.set(store.get(), new Set(Object.keys(store.get()) as never));
    return p;
  });
  // The files of the sky arrive in their time.
  await expect
    .poll(() => stage!.renderer.info.memory.textures, { timeout: 5000 })
    .toBeGreaterThan(5);
  await new Promise((next) => setTimeout(next, 300));
  const frame = stage.settle(samples);
  const light = (x: number, y: number, w: number, h: number) =>
    Array.from({ length: w * h }, (_, i) => i).map(
      (i) => stage!.read(x + (i % w), y + Math.floor(i / w), 1, 1)[1],
    );
  return { frame, light, unit: 2 / (2 * HEIGHT) };
}

test.each([
  [0, 0, 1.2],
  [0.94, 0, 1.3],
  [0.6, 0.7, 0.8],
])(
  'the shadow in the picture is as wide as theory says: spin %f, charge %f',
  async (spin, charge, th) => {
    const distance = 20;
    const { light, unit } = await draw({
      spin,
      charge,
      gas: 'none',
      camera: [0.4, Math.PI / 2 - th, distance],
    });
    const row = light(0, HEIGHT, 2 * WIDTH, 1);
    const middle = Math.round(
      WIDTH + shadow(distance, th, spin, charge ** 2, 3).middle / 0.38 / unit,
    );
    expect(row[middle]).toBe(0);
    // The edge of the dark, to a part of a pixel: how much light the last pixel still has.
    let [west, east] = [middle, middle];
    while (row[west] === 0) west--;
    while (row[east] === 0) east++;
    const { rims } = shadow(distance, th, spin, charge ** 2, 3);
    const expected = (rims[0][1] + rims[2][1]) / 0.38 / unit;
    expect(Math.abs(east - west - 1 - expected)).toBeLessThan(2);
  },
);

test('unfolded by nothing, the ring is the ordinary picture', async () => {
  const state = { spin: 0.94, gas: 'thin' as const, camera: [0.25, 0.4, 20] };
  const pick = async (unfold: number) =>
    (await draw({ ...state, unfold }, 4)).light(200, 200, 60, 6);
  const [a, b] = [await pick(0), await pick(0.0001)];
  const size = a.reduce((s, x) => s + x, 0) / a.length;
  const error = a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
  expect(size).toBeGreaterThan(0.01);
  expect(error / size).toBeLessThan(0.02);
});
