import { expect, test } from 'vitest';
import gold from '../../../oracles/hinge.json';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { Vector3 } from 'three';
import { around } from './kernel';
import hinge, { corners } from './picture';
import { controls } from './view';

test('this browser counts as the separate program does', () => {
  const c = gold.rings.find((x) => x.n === 3 && x.j === 10 && x.delta === 0.5)!;
  const { terms } = around(3, 10, 0.5);
  terms.forEach((x, i) => expect(Math.abs(Math.abs(x) - Math.abs(c.terms[i]) / c.size)).toBeLessThan(1e-13)); // prettier-ignore
});

const camera = [-1.05, 0, 30];
test('the bars are as long as the terms, and the last one as their sum', async () => {
  const { picture, light, draw } = await onStage(
    hinge,
    controls,
    { bend: 0, spin: 8, camera },
    { width: 600, height: 600 },
  );
  await expect.poll(() => picture.busy, { timeout: 8000 }).toBe(false);
  draw();
  const { terms, sum } = around(3, 8, 0);
  const eye = new Eye(0.3, new Vector3(0, 0, -0.42));
  eye.turn(camera);
  const most = Math.max(...terms.map(Math.abs));
  const shown = 18;
  /** How far the lit pixels reach above and below the foot of a bar, in units of space. */
  const height = (b: number) => {
    const f = -0.73 + 1.12 * ((2 * b + 1) / shown - 1);
    const { x, y, depth } = eye.project([1.62 * Math.cos(f), 1.62 * Math.sin(f), -1]);
    const rows = light(Math.round(600 + 600 * x), 0, 1, 600)
      .map((v, i) => (v > 0.02 ? ((i + 0.5) / 600 - 1 - y) * 0.3 * depth : NaN))
      .filter((z) => z < 0.6);
    return { up: Math.max(...rows), down: Math.min(...rows) };
  };
  const longest = terms.findIndex((x) => Math.abs(x) === most);
  // The round end reaches further than the bar by its thickness.
  const { up, down } = height(longest);
  const [end, other] = terms[longest] > 0 ? [up, -down] : [-down, up];
  expect(Math.abs(end - 0.045 - 0.46)).toBeLessThan(0.02);
  expect(other).toBeLessThan(0.07);
  expect(Math.abs(height(1.06 * shown).up - 0.07 - (0.46 * sum) / most)).toBeLessThan(0.02);
});

test('a golden wall follows the hand, and the gap opens', async () => {
  const { picture, store } = await onStage(hinge, controls, { bend: 0.3, camera: [-1.05, 1.2, 7] });
  const eye = new Eye(0.3, new Vector3(0, 0, -0.42));
  eye.turn(store.get().camera);
  const from = eye.project(corners(store.get()).ring[0]);
  const to = eye.project(corners({ ...store.get(), bend: 1.1 }).ring[0]);
  picture.grab!(from)!(to);
  // The ring shrinks a little while it opens; the angle is what counts.
  expect(store.get().bend).toBeCloseTo(1.1, 6);
  expect(picture.grab!({ x: 0.9, y: 0.9 })).toBeUndefined();
});
