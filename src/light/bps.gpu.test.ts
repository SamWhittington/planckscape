import { expect, test } from 'vitest';
import gold from '../../oracles/company.json';
import { onCard } from '../gpu/compute';
import type { Vec3, Vec4 } from '../kernel/types';
import { arrange, REST } from './bps-holes';
import * as bps from './bps';
import kernels from './bps.ts?glsl';

const gl = document.createElement('canvas').getContext('webgl2')!;

test.each(Object.keys(gold.worlds) as (keyof typeof gold.worlds)[])(
  'the card sends the rays through "%s" where the geodesics of the metric go',
  (name) => {
    const { places, charges, far } = gold.worlds[name];
    const holes = places.map((at, i) => ({
      at: at as unknown as Vec3,
      charges: charges[i] as unknown as Vec4,
    }));
    const c = arrange(holes, name === 'dyons' ? (far as unknown as Vec4) : REST);
    const rays = gold.rays.filter((r) => r.world === name);
    const input = rays.flatMap((r) => [...r.eye, 0, ...r.look, 0]);
    const numbers = [c.far, c.whole].map((v) => `vec4(${v.map((x) => x.toFixed(9)).join()})`);
    const [still, count] = [c.still, c.count];
    const ray = `start(x(0).xyz, x(1).xyz, ${numbers[0]}, ${count}, ${still})`;
    const call = (part: string) =>
      `trace(${ray}, ${numbers[0]}, ${count}, ${numbers[1]}, ${c.one.toFixed(9)}, ${c.two.toFixed(9)}, ${still}, 1., 300).${part}`;
    const uniforms = { centres: new Float32Array(40) };
    bps.centres.slice(0, 2 * count).forEach((row, i) => uniforms.centres.set(row, 4 * i));
    const ends = onCard(
      gl,
      kernels,
      `vec4(${call('m1')}, ${call('m2')}, 0, 0)`,
      input,
      2,
      uniforms,
    );
    const to = onCard(gl, kernels, call('m0'), input, 2, uniforms);
    rays.forEach((r, i) => {
      const { eye, look } = { eye: r.eye as unknown as Vec3, look: r.look as unknown as Vec3 };
      expect(ends[4 * i], JSON.stringify(r)).toBe(r.to ? 1 : -1 - r.hole!);
      const [[x, y, z], , turned] = bps.trace(
        bps.start(eye, look, c.far, count, still),
        c.far,
        count,
        c.whole,
        c.one,
        c.two,
        still,
        1,
        300,
      );
      expect(Math.abs(ends[4 * i + 1] - turned)).toBeLessThan(0.02);
      // The same steps in 64 bits: rounding must not matter, except where the way is chaotic.
      const error = Math.hypot(x - to[4 * i], y - to[4 * i + 1], z - to[4 * i + 2]);
      expect(error, JSON.stringify(r)).toBeLessThan(turned > 6 ? 0.05 : 2e-3);
    });
  },
);
