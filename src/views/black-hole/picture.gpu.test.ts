import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import type { StateOf } from '../../app/view';
import { shadow } from '../../light/orbits';
import blackHole from './picture';
import { controls } from './view';

const [WIDTH, HEIGHT] = [500, 300];
async function draw(state: Partial<StateOf<typeof controls>>, samples: number) {
  const it = await onStage(blackHole, controls, state, {
    width: WIDTH,
    height: HEIGHT,
    samples: 1,
  });
  // The files of the sky arrive in their time; until then the picture is not at rest.
  it.stage.invalidate();
  await expect.poll(() => 'still' in it.stage.canvas.dataset).toBe(true);
  it.draw(samples);
  return it;
}

test.each([
  [0, 0, 1.2],
  [0.94, 0, 1.3],
  [0.6, 0.7, 0.8],
])(
  'the shadow in the picture is as wide as theory says: spin %f, charge %f',
  async (spin, charge, th) => {
    const distance = 20;
    const camera = [0.4, Math.PI / 2 - th, distance];
    const { light } = await draw({ spin, charge, gas: 'none', camera }, 12);
    const row = light(0, HEIGHT, 2 * WIDTH);
    // A tangent of 0.38 is half the height of the picture.
    const { middle, rims } = shadow(distance, th, spin, charge ** 2, 3);
    const at = Math.round(WIDTH + (middle / 0.38) * HEIGHT);
    expect(row[at]).toBe(0);
    let [west, east] = [at, at];
    while (row[west] === 0) west--;
    while (row[east] === 0) east++;
    const expected = ((rims[0][1] + rims[2][1]) / 0.38) * HEIGHT;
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
