import { expect, test } from 'vitest';
import { squeeze } from '../kernel/plugin';
import { ALL, LITTLE, read, SKETCH } from './lamps';
import studio from './studio.glsl';

const [AT, WIDE, SIZE, LIGHT] = ['LAMP_AT', 'LAMP_WIDE', 'LAMP_SIZE', 'LAMP_LIGHT'].map((n) => read(n)); // prettier-ignore
type V = readonly number[];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; // prettier-ignore
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const night = (d: V) => 0.012 + 0.034 * smooth(-0.7, 1, d[2]);
/** The studio's light (green) as the shader has it, for the roughness that dome.glsl asks for. */
const light = (d: V) =>
  AT.reduce((sum, at, i) => {
    const c = dot(d, at);
    if (c <= 0.02) return sum;
    const q = [WIDE[i], cross(at, WIDE[i])].map((w) => Math.abs(dot(d, w)) / c);
    return sum + LIGHT[i][1] * smooth(SIZE[i][0] + 0.12, SIZE[i][0] - 0.12, q[0]) * smooth(SIZE[i][1] + 0.12, SIZE[i][1] - 0.12, q[1]); // prettier-ignore
  }, night(d));
const around = (n: number): number[][] =>
  Array.from({ length: n }, (_, k) => {
    const z = 1 - (2 * k + 1) / n;
    const r = Math.sqrt(1 - z * z);
    return [r * Math.cos(2.399963229728653 * k), r * Math.sin(2.399963229728653 * k), z];
  });

test.each([
  [SKETCH, 40, 0.04],
  [LITTLE, 24, 0.12],
])('few directions give a body the light of the whole studio', (rays, count, most) => {
  expect(rays).toHaveLength(count);
  expect(rays.every((ray) => ray.whose !== ALL)).toBe(true);
  const room = around(40000).map((d) => [d, light(d)] as const);
  let [off, all] = [0, 0];
  for (const n of around(150)) {
    const truth = room.reduce((s, [d, l]) => s + Math.max(0, dot(d, n)) * l, 0) * ((4 * Math.PI) / room.length); // prettier-ignore
    let [found, open] = [0, 0];
    for (const { at, whose, much, open: o } of rays) {
      const c = Math.max(0, dot(at, n)) / rays.length;
      found += c * much * (whose < 0 ? night(at) : LIGHT[whose][1]);
      open += c * o;
    }
    off += (found - truth) ** 2;
    all += truth ** 2;
    // What is seen of the room, where nothing is in the way: all of it.
    expect(Math.abs(open - 1)).toBeLessThan(0.15);
  }
  expect(Math.sqrt(off / all)).toBeLessThan(most);
});

test('the lamps are found in the shader also as the build leaves it', () => {
  for (const name of ['LAMP_AT', 'LAMP_WIDE', 'LAMP_SIZE', 'LAMP_LIGHT']) {
    const numbers = read(name);
    expect(numbers).toHaveLength(5);
    expect(numbers.flat().every(Number.isFinite)).toBe(true);
    expect(read(name, squeeze(studio))).toEqual(numbers);
  }
});
