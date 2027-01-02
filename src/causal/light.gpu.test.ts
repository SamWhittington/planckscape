import { expect, test } from 'vitest';
import type { Vec4 } from '../kernel/types';
import { onCard } from '../gpu/compute';
import { follow, worldAt } from './light';
import kernels from './light.ts?glsl';

const gl = document.createElement('canvas').getContext('webgl2')!;
/** Spaces of every kind: the law and the throat, the horizons, what r = 0 is, and where a traveller stands. */
const SPACES: [Vec4, number, Vec4, number, number][] = [
  [[1, 0, 0, 0], 0, [2, 1e9, 1e9, 1e9], 0, 8],
  [[1, 0, 0.64, 0], 0, [0.4, 1.6, 1e9, 1e9], 0, 7],
  [[1, 0, 1.2544, 0], 0, [1e9, 1e9, 1e9, 1e9], 0, 7],
  [[1, 0, 0, 0.6], 0, [0.79186, 1.91446, 1e9, 1e9], 0, 7],
  [[1, 0.4, 0, 0], 0, [0.51978, 1.88775, 1e9, 1e9], 1, 7],
  [[1, 0, 0, 0], 1, [-Math.sqrt(3), Math.sqrt(3), 1e9, 1e9], 2, 6],
  [[0, 0, 0, 0], 2, [1e9, 1e9, 1e9, 1e9], 2, 5],
];
const ANGLES = 24;
const rays = SPACES.flatMap(([law, throat, horizons, middle, r]) =>
  Array.from({ length: ANGLES }, (_, i) => {
    const psi = (Math.PI * (i + 0.37)) / ANGLES;
    const s = Math.hypot(r, throat);
    const f = 1 - (2 * law[0] * s * s) / (s ** 3 + law[1]) + law[2] / s ** 2 + law[3] / s ** 4;
    const E = Math.sqrt(f);
    return { law, throat, horizons, middle, r, rate: E * Math.cos(psi), E, l: s * Math.sin(psi) };
  }),
);
const input = rays.flatMap((x) => [x.r, x.rate, x.E, x.l, ...x.law, ...x.horizons, x.throat, x.middle, 0, 0]); // prettier-ignore
const call = (part: string) =>
  `follow(x(0).x, x(0).y, x(0).z, x(0).w, x(1), 0., x(3).x, x(2), int(x(3).y), 1., 160., 0, 0, 1., 1., 400).${part}`;

test('the card follows light through every horizon as the 64-bit source does', () => {
  const fates = onCard(gl, kernels, call('m0'), input, 4);
  const passes = onCard(gl, kernels, call('m1'), input, 4);
  const misses = rays.flatMap((x, i) => {
    const [[fate, angle, a, b], radii] = follow(x.r, x.rate, x.E, x.l, x.law, 0, x.throat, x.horizons, x.middle, 1, 160, 0, 0, 1, 1, 400); // prettier-ignore
    expect([...fates.slice(4 * i, 4 * i + 4)].filter((_, k) => k !== 1)).toEqual([fate, a, b]);
    radii.forEach((r, k) => expect(Math.abs(passes[4 * i + k] - r) / (1 + r)).toBeLessThan(2e-3));
    // Light that hardly passes a hole goes round it for long, and no step is small enough for it.
    return fate > 1 && angle < 8 ? [Math.abs(fates[4 * i + 1] - angle)] : [];
  });
  misses.sort((a, b) => a - b);
  expect(misses.length).toBeGreaterThan(80);
  expect(misses[misses.length >> 1]).toBeLessThan(2e-5);
  expect(misses.at(-1)).toBeLessThan(2e-3);
});

test('and numbers the worlds as it does', () => {
  const tiles = [-3, -2, -1, 0, 1, 2, 3].flatMap((a) => [-2, -1, 0, 1, 2].map((b) => [a, b]));
  const out = onCard(gl, kernels, 'vec4(worldAt(int(x(0).x), int(x(0).y), false), worldAt(int(x(0).x), int(x(0).y), true), 0, 0)', tiles.flatMap((t) => [...t, 0, 0])); // prettier-ignore
  tiles.forEach(([a, b], i) => {
    expect([out[4 * i], out[4 * i + 1]]).toEqual([worldAt(a, b, false), worldAt(a, b, true)]);
  });
});
