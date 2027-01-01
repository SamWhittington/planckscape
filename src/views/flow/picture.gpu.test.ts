import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { onCard } from '../../gpu/compute';
import { flow } from './kernel';
import kernels from './kernel.ts?glsl';
import { fixedPoint, track } from './paths';
import picture, { boxOf } from './picture';
import { controls } from './view';

test('the card knows the same flow, also in units of 10⁻⁶⁰', () => {
  const gl = document.createElement('canvas').getContext('webgl2')!;
  const places = Array.from({ length: 300 }, (_, i) => [0.45 * Math.sin(7 * i) - 0.1, 0.5 + 0.6 * Math.cos(11 * i), i % 3 ? 1 : 1e-60, 0]); // prettier-ignore
  for (const kind of [0, 1, 2, 3]) {
    const got = onCard(gl, kernels, `vec4(flow(x(0).x, x(0).y, x(0).z, ${kind}, .3, -.2), 0)`, places.flat(), 1); // prettier-ignore
    places.forEach(([l, g, unit], i) => {
      const want = flow(Math.fround(l), Math.fround(g), unit, kind, 0.3, -0.2);
      const size = 1 + Math.hypot(...want);
      want.forEach((x, k) => expect(Math.abs(got[4 * i + k] - x) / size).toBeLessThan(3e-4));
    });
  }
});

const SIZE = { width: 500, height: 400 };
const MODEL = { kind: 0, scalars: 0, fermions: 0, vectors: 0 };
const BOX = boxOf(fixedPoint(MODEL), 0);
/** Where a theory lies in the picture. */
const place = (l: number, g: number) => [(l - BOX.l) / BOX.wide, (g - BOX.g) / BOX.high];

test('a theory keeps to the threads of the silk: along them the picture changes less than across', async () => {
  const { stage, draw } = await onStage(picture, controls, { theory: [-9, 0] }, { ...SIZE, samples: 4 }); // prettier-ignore
  const { width, height } = draw();
  const all = stage.read(0, 0, width, height);
  const light = (x: number, y: number) => all[4 * (Math.round(y) * width + Math.round(x)) + 2];
  const unit = Math.min(width, height) / 2;
  // Paths that no wire covers.
  let [along, across, count] = [0, 0, 0];
  for (const from of [
    [-0.35, 0.6],
    [-0.3, 0.35],
    [-0.42, 0.75],
    [-0.2, 0.6],
  ] as const) {
    // prettier-ignore
    const way = track(MODEL, from, 0.8).map(([, l, g]) => place(l, g).map((x, k) => [width, height][k] / 2 + x * unit)).filter(([x, y]) => x > 9 && y > 9 && x < width - 9 && y < height - 9); // prettier-ignore
    for (let i = 1; i < way.length; i++) {
      const [[a, b], [c, d]] = [way[i - 1], way[i]];
      const long = Math.hypot(c - a, d - b);
      if (long < 0.5) continue;
      const [u, v] = [(c - a) / long, (d - b) / long];
      along += Math.abs(light(a + 5 * u, b + 5 * v) - light(a, b));
      across += Math.abs(light(a - 5 * v, b + 5 * u) - light(a, b));
      count++;
    }
  }
  expect(count).toBeGreaterThan(15);
  expect(along).toBeLessThan(0.75 * across);
});

test('the pearl lies at the fixed point, and the theory goes where the hand puts it', async () => {
  const { stage, store, picture: p, draw } = await onStage(picture, controls, {}, SIZE);
  const { width, height } = draw(6);
  const unit = Math.min(width, height) / 2;
  const [l, g] = fixedPoint(MODEL)!.at;
  const [x, y] = place(l, g);
  const around = [...stage.read(Math.round(width / 2 + x * unit) - 2, Math.round(height / 2 + y * unit) - 2, 4, 4)]; // prettier-ignore
  const mean = [0, 1, 2].map((k) => around.reduce((s, c, i) => s + (i % 4 === k ? c / 16 : 0), 0));
  // Porcelain: nearly without colour, and bright.
  expect(mean[2] / mean[0]).toBeGreaterThan(0.7);
  expect(mean[1]).toBeGreaterThan(0.2);
  p.grab!({ x: 0, y: 0 })!({ x: -0.5, y: 0.25 });
  expect(store.get().theory[0]).toBeCloseTo(BOX.l - 0.5 * BOX.wide, 4);
  expect(store.get().theory[1]).toBeCloseTo(BOX.g + 0.25 * BOX.high, 4);
  // At the lower edge there is no theory with gravity that pushes apart.
  p.grab!({ x: 0, y: 0 })!({ x: -0.5, y: -0.95 });
  expect(store.get().theory[1]).toBe(0);
});

test('the flight ends where our universe turns, and the picture there is as sharp as here', async () => {
  const { store, picture: p, draw, light } = await onStage(picture, controls, {}, SIZE);
  const grain = () => {
    const row = light(40, 300, 200, 1);
    return row.slice(1).reduce((s, x, i) => s + Math.abs(x - row[i]), 0) / row.reduce((a, b) => a + b, 0); // prettier-ignore
  };
  draw();
  const here = grain();
  p.act!.fly();
  for (let i = 0; i < 2000 && p.urged; i++) p.step!(1 / 30);
  expect(store.get().zoom).toBeCloseTo(60.3, 6);
  draw();
  expect(grain()).toBeGreaterThan(0.3 * here);
  expect(p.facts!().find((f) => f.name === 'Ours turns at')!.value).toBe('17.5 µm');
});
