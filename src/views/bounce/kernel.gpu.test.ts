import { expect, test } from 'vitest';
import gold from '../../../oracles/bounce.json';
import { onCard } from '../../gpu/compute';
import kernels from './kernel.ts?glsl';
import { space } from './space';

const gl = document.createElement('canvas').getContext('webgl2')!;

test.each([1, 2.5, 8])('the card sends light where the reference does, mass %d', (mass) => {
  const rays = gold.rays.filter((c) => c.M === mass);
  const { a, ends, lags } = space(mass);
  const out = onCard(
    gl,
    kernels,
    `source(x(0).x, x(0).y, ${a}, vec3(${ends.join(', ')}), true, 260)`,
    rays.flatMap((c) => [c.c, c.time, 0, 0]),
    1,
    { lags: lags.flat() },
  );
  const errors = rays.flatMap((c, i) => {
    expect(out[4 * i + 3], JSON.stringify(c)).toBe(c.kind);
    return c.kind === 0 || c.energy! > 15 ? [] : [Math.abs(out[4 * i] - c.angle!)];
  });
  errors.sort((p, q) => p - q);
  expect(errors[errors.length >> 1]).toBeLessThan(3e-4);
  // The last is a ray that all but stands still at the inner horizon.
  expect(errors.at(-2)).toBeLessThan(0.02);
  expect(errors.at(-1)).toBeLessThan(0.05);
});
