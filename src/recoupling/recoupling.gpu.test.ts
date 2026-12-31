import { expect, test } from 'vitest';
import { onCard } from '../gpu/compute';
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import { amplitudes, steps } from './coherent';
import { ladder, likeness, ratio, states } from './likeness';
import likenessKernels from './likeness.ts?glsl';
import { channel, type Four } from './node';
import { pierce, square } from './shapes';
import shapeKernels from './shapes.ts?glsl';
import { Shapes } from './space';

const gl = document.createElement('canvas').getContext('webgl2')!;
/** Numbers between 0 and 1 that look like chance and are the same everywhere. */
const chance = (i: number, k: number) => (Math.sin(12.9898 * i + 78.233 * k) * 43758.5453) % 1;
const part = (i: number, k: number) => Math.abs(chance(i, k));
const TESTS = 4000;

test.each([0, 0.7, 2])('the card meets the egg where the 64-bit source does: curvature %f', (e) => {
  const input: number[] = [];
  for (let i = 0; i < TESTS; i++) {
    const areas = [1, 2, 3, 4].map((k) => 0.7 + 0.5 * part(i, k)) as unknown as Four;
    const space = new Shapes(areas, e ? (2 * Math.PI) / Math.sqrt(e) : Infinity);
    const [low, high] = space.ends;
    const x = space.place(low + (high - low) * part(i, 5), 2 * Math.PI * part(i, 6));
    const [u, v] = [2 * part(i, 7) - 1, 2 * Math.PI * part(i, 8)];
    const w = Math.sqrt(1 - u * u);
    // Lines that start inside or next to the egg, and pass it on all sides.
    const from = x.map((y, k) => y * (k ? 0.9 : 1) + 0.3 * (part(i, 9 + k) - 0.5));
    input.push(...from, e, w * Math.cos(v), w * Math.sin(v), u, 0, ...space.squares);
  }
  const f = Float32Array.from(input);
  const out = onCard(
    gl,
    shapeKernels,
    'vec4(pierce(x(0).xyz, x(1).xyz, x(2), x(0).w, 3.), square(x(0).x, x(0).y, x(2), x(0).w).yz)',
    f,
    3,
  );
  const errors: number[] = [];
  let other = 0;
  for (let i = 0; i < TESTS; i++) {
    const at = (k: number, n: number) => Array.from(f.subarray(12 * i + 4 * k, 12 * i + 4 * k + n));
    const areas = at(2, 4) as unknown as Vec4;
    const [a, b] = pierce(
      at(0, 3) as unknown as Vec3,
      at(1, 3) as unknown as Vec3,
      areas,
      f[12 * i + 3],
      3,
    );
    const [c, d] = out.subarray(4 * i, 4 * i + 2);
    if (a > b !== c > d) other++;
    else if (a <= b) errors.push(Math.max(Math.abs(a - c), Math.abs(b - d)));
    const [, u, v] = square(f[12 * i], f[12 * i + 1], areas, f[12 * i + 3]);
    expect(Math.abs(out[4 * i + 2] - u) + Math.abs(out[4 * i + 3] - v)).toBeLessThan(2e-5);
  }
  errors.sort((x, y) => x - y);
  expect(errors.length).toBeGreaterThan(TESTS / 2);
  // Lines that graze the surface may miss it by rounding, and few do.
  expect(other).toBeLessThan(TESTS / 400);
  expect(errors[errors.length >> 1]).toBeLessThan(2e-6);
  expect(errors[Math.floor(errors.length * 0.99)]).toBeLessThan(2e-3);
});

test.each<[Four]>([[[6, 6, 6, 7]], [[7, 9, 14, 10]], [[30, 27, 29, 24]], [[0.5, 0.5, 0.5, 0.5]]])(
  'and sees the same light of quantum states: spins %s',
  (node) => {
    const space = new Shapes(node.map((j) => j + 0.5) as unknown as Four);
    const areas = space.areas as unknown as Vec4;
    const [low, high] = space.ends;
    const count = channel(node).length;
    const by = steps(node, count);
    const Z = (t: number, turn: number): Vec2 =>
      ratio(...space.place(low + (high - low) * t, turn), areas);
    ladder.splice(0, ladder.length, ...by);
    const [one, two] = [amplitudes(Z(0.4, 1.1), by), amplitudes(Z(0.7, -2), by)];
    states.splice(0, states.length, ...one.map((c, i): Vec4 => [...c, ...two[i]]));
    const pad = (rows: Vec4[]) =>
      Float32Array.from({ length: 256 }, (_, i) => rows[i >> 2]?.[i & 3] ?? 0);
    const mean = areas.reduce((x, y) => x + y) / 4;
    const input: number[] = [];
    for (let i = 0; i < TESTS; i++) {
      const [P, S, q] = space.place(low + (high - low) * part(i, 1), 2 * Math.PI * part(i, 2));
      input.push(P / mean ** 2, S / mean ** 2, q / mean ** 3, 0, ...areas.map((a) => a / mean));
    }
    const f = Float32Array.from(input);
    const out = onCard(
      gl,
      likenessKernels,
      `vec4(likeness(ratio(x(0).x, x(0).y, x(0).z, x(1)), ${count}), 0, 0)`,
      f,
      2,
      { ladder: pad(ladder), states: pad(states) },
    );
    let worst = 0;
    for (let i = 0; i < TESTS; i++) {
      const [P, S, q] = f.subarray(8 * i, 8 * i + 3);
      const [a, b] = likeness(
        ratio(P, S, q, Array.from(f.subarray(8 * i + 4, 8 * i + 8)) as unknown as Vec4),
        count,
      );
      worst = Math.max(worst, Math.abs(a - out[4 * i]), Math.abs(b - out[4 * i + 1]));
    }
    expect(worst).toBeLessThan(2e-3);
  },
);
