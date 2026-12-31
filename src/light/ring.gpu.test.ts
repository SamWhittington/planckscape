import { expect, test } from 'vitest';
import gold from '../../oracles/ring.json';
import { onCard } from '../gpu/compute';
import { horizon } from './kerr';
import kernels from './ring.ts?glsl';

const gl = document.createElement('canvas').getContext('webgl2')!;
const input = gold.flatMap((c) => [
  ...[c.r, c.th, c.a, c.q2],
  ...[c.c, c.side, ...c.off],
  ...[1 / horizon(c.a, c.q2), 0, 0, 0],
]);
const call = (part: string) =>
  onCard(
    gl,
    kernels,
    `ring(x(0).x, x(0).y, x(0).z, x(0).w, x(1).x, x(1).y, x(1).zw, x(2).x, 1e9, 1., 1000).${part}`,
    input,
    3,
  );

test('the card follows light down to 1e-13 from the ring', () => {
  const far = call('m2');
  const radii = call('m0');
  gold.forEach((c, i) => {
    expect(far[4 * i + 3], JSON.stringify(c)).toBe(c.far ? 1 : 0);
    if (c.far) {
      const error = Math.hypot(...c.far.map((v, k) => v - far[4 * i + k]));
      expect(error, JSON.stringify(c)).toBeLessThan(6e-3);
    }
    c.passages
      .slice(-4)
      .reverse()
      .forEach(([r], k) =>
        expect(Math.abs(1 / radii[4 * i + k] - 1 / r), JSON.stringify(c)).toBeLessThan(3e-3),
      );
  });
});
