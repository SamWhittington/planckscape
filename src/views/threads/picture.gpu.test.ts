import { afterEach, expect, test } from 'vitest';
import { initial, Store } from '../../app/store';
import type { StateOf } from '../../app/view';
import { onCard } from '../../gpu/compute';
import { Stage } from '../../gpu/stage';
import * as exact from './kernel';
import kernels from './kernel.ts?glsl';
import threads from './picture';
import { controls } from './view';

const [WIDTH, HEIGHT] = [500, 400];
const host = document.createElement('div');
host.style.cssText = `width: ${WIDTH}px; height: ${HEIGHT}px; position: fixed; left: 0; top: 0`;
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

const list = controls.zeros.value;
const table = new Float32Array(24);
for (let i = 0; i < 6; i++) {
  table.set([list[2 * i], list[2 * i + 1]], 4 * i);
  exact.zeros[i] = [table[4 * i], table[4 * i + 1], 0, 0];
}

test('the card finds the direction of the threads', () => {
  const gl = document.createElement('canvas').getContext('webgl2')!;
  const [c, s] = [Math.cos(0.7), Math.sin(0.7)].map(Math.fround);
  const input = new Float32Array(
    Array.from({ length: 2000 }, (_, i) => [
      3 * Math.sin(7 * i),
      3 * Math.cos(11 * i),
      0,
      0,
    ]).flat(),
  );
  for (const count of [2, 3, 6]) {
    const got = onCard(gl, kernels, `vec4(thread(x(0).x, x(0).y, ${c}, ${s}, ${count}), 0)`, input, 1, { zeros: table }); // prettier-ignore
    let worst = 0;
    for (let i = 0; i < input.length; i += 4) {
      const [x, y, size] = exact.thread(input[i], input[i + 1], c, s, count);
      // Up to the sign: the sine of the angle between both.
      worst = Math.max(
        worst,
        Math.abs(got[i] * y - got[i + 1] * x),
        Math.abs(got[i + 2] / size - 1),
      );
    }
    expect(worst).toBeLessThan(1e-4);
  }
});

test.each([15, 71, 128])(
  'the fibres of the silk run along the threads at %i degrees',
  async (turn) => {
    const state: StateOf<typeof controls> = { ...initial(controls), degree: 5, phase: turn };
    stage = new Stage(host);
    stage.playing = false;
    await expect.poll(() => stage!.width).toBe(WIDTH);
    const store = new Store(state);
    stage.show((st) => {
      const p = threads(st, store);
      p.set(state, new Set(Object.keys(state) as never));
      return p;
    });
    stage.settle(24);
    const phase = (state.phase * Math.PI) / 180;
    const size = 26;
    const off: number[] = [];
    const control: number[] = [];
    for (let i = 0; i < 500; i++) {
      const [x, y] = [0.95 * Math.sin(5.1 * i), 0.9 * Math.cos(3.3 * i)];
      const [zx, zy] = [x * state.size[0], y * state.size[0]];
      const [dx, dy] = exact.thread(zx, zy, Math.cos(phase), Math.sin(phase), 5);
      const near = Math.min(...[0, 1, 2, 3, 4].map((k) => Math.hypot(zx - list[2 * k], zy - list[2 * k + 1]))); // prettier-ignore
      if (near < 0.45) continue;
      const [px, py] = [Math.round(WIDTH + x * HEIGHT) - size / 2, Math.round(HEIGHT + y * HEIGHT) - size / 2]; // prettier-ignore
      const light = stage.read(px, py, size, size);
      const at = (u: number, v: number) => light[4 * (u + size * v) + 2];
      // The direction in which the light changes least, from the products of its slopes.
      let [xx, xy, yy] = [0, 0, 0];
      for (let v = 1; v < size - 1; v++)
        for (let u = 1; u < size - 1; u++) {
          // Scharr's slopes, which favour no direction.
          const slope = (p: number, q: number, r: number, t: number) =>
            10 * (at(u + p, v + q) - at(u - p, v - q)) +
            3 * (at(u + p + r, v + q + t) - at(u - p + r, v - q + t)) +
            3 * (at(u + p - r, v + q - t) - at(u - p - r, v - q - t));
          const [a, b] = [slope(1, 0, 0, 1), slope(0, 1, 1, 0)];
          [xx, xy, yy] = [xx + a * a, xy + a * b, yy + b * b];
        }
      const angle = Math.atan2(2 * xy, xx - yy) / 2 + Math.PI / 2;
      const [c, d] = [Math.cos(angle), Math.sin(angle)];
      off.push((c * dy - d * dx) * Math.sign(c * dx + d * dy));
      // The same against a phase that is wrong by three degrees.
      const [ex, ey] = exact.thread(zx, zy, Math.cos(phase + 0.0524), Math.sin(phase + 0.0524), 5);
      control.push((c * ey - d * ex) * Math.sign(c * ex + d * ey));
    }
    const part = (list: number[], k: number) =>
      [...list].sort((a, b) => a - b)[Math.floor(k * list.length)];
    // Single patches scatter by some degrees; what is common to all of them must vanish.
    expect(off.length).toBeGreaterThan(300);
    expect(Math.abs(part(off, 0.5))).toBeLessThan(0.005);
    expect(part(off, 0.75) - part(off, 0.25)).toBeLessThan(0.12);
    expect(part(control, 0.5)).toBeGreaterThan(0.03);
  },
);
