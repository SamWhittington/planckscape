import { expect, test } from 'vitest';
import gold from '../../oracles/kerr.json';
import { onCard } from '../gpu/compute';
import { trace, eye } from './kerr';
import kernels from './kerr.ts?glsl';

const gl = document.createElement('canvas').getContext('webgl2')!;
const input = gold.flatMap((c) => [c.r, c.th, c.a, c.q2, ...c.look, Number(c.fall)]);
const call = (part: string) =>
  `trace(eye(x(0).x, x(0).y, x(0).z, x(0).w, x(1).xyz, x(1).w > .5), x(0).z, x(0).w, 1., 1e9, false, x(1).w > .5, 1., 400).${part}`;

test('the card sends every ray where the reference does', () => {
  const out = onCard(gl, kernels, call('m2'), input, 2);
  const errors = gold.flatMap((c, i) => {
    expect(out[4 * i + 3], JSON.stringify(c)).toBe(c.far ? 1 : 0);
    if (!c.far) return [];
    return [Math.hypot(...c.far.map((v, k) => v - out[4 * i + k]))];
  });
  errors.sort((a, b) => a - b);
  expect(errors[errors.length >> 1]).toBeLessThan(2e-5);
  expect(errors.at(-1)).toBeLessThan(2e-3);
});

test('and through the disc where the 64-bit source does', () => {
  const out = onCard(gl, kernels, call('m0'), input, 2);
  gold.forEach((c, i) => {
    const [radii] = trace(
      eye(c.r, c.th, c.a, c.q2, c.look as never, c.fall),
      c.a,
      c.q2,
      1,
      1e9,
      false,
      c.fall,
      1,
      400,
    );
    radii.forEach((r, k) => expect(Math.abs(out[4 * i + k] - r) / (r + 1)).toBeLessThan(1e-3));
  });
});
