import { expect, test } from 'vitest';
import { onCard } from '../gpu/compute';
import * as exact from './fixture';
import kernels from './fixture.ts?glsl';

const gl = document.createElement('canvas').getContext('webgl2')!;
const items = Array.from({ length: 512 }, (_, i) => [
  Math.sin(7 * i) * 3,
  Math.cos(11 * i) * 3,
  i % 14,
  0,
]);
const input = new Float32Array(items.flat());
const masses = [1, 2, 0.5, 3, -1, 0, 0.25, 1, 0, -2, 1, 2, 2, 2, 2, 0.5];

const compare = (answer: string, f: (x: number, y: number, n: number) => readonly number[]) => {
  const got = onCard(gl, kernels, answer, input, 1, { masses });
  let worst = 0;
  for (let i = 0; i < items.length; i++)
    f(input[4 * i], input[4 * i + 1], input[4 * i + 2]).forEach((want, k) => {
      worst = Math.max(worst, Math.abs(got[4 * i + k] - want) / (Math.abs(want) + 1e-2));
    });
  return worst;
};

test('the card answers what the source says', () => {
  for (let i = 0; i < 4; i++) exact.masses[i] = masses.slice(4 * i, 4 * i + 4) as never;
  expect(compare('powers(x(0).x, x(0).y)', exact.powers)).toBeLessThan(1e-4);
  expect(
    compare('vec4(branches(x(0).x, int(x(0).z)), 0., 0.)', (x, _, n) => exact.branches(x, n)),
  ).toBeLessThan(1e-5);
  expect(compare('tuples(x(0).x)', exact.tuples)).toBeLessThan(1e-4);
  expect(compare('vec4(pull(x(0).x, x(0).y))', (x, y) => [exact.pull(x, y)])).toBeLessThan(1e-5);
  expect(compare('functions(x(0).x)', exact.functions)).toBeLessThan(1e-4);
});
