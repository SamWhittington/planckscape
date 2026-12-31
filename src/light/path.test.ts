import { expect, test } from 'vitest';
import { eye, trace } from './kerr';
import { path } from './path';

test('the way of a ray ends in the direction, and passes the disc, where the tracer says', () => {
  const [r, th, a, q2] = [20, 1.3, 0.7, 0.2];
  const ray = eye(r, th, a, q2, [-0.94, -0.2, Math.sqrt(1 - 0.94 ** 2 - 0.04)], false);
  const places = path(ray, a, q2, 1e5);
  const [radii, , far, count] = trace(ray, a, q2, 1, 1e9, false, false, 4, 4000);
  const [p, q] = places.slice(-2);
  const d = q.map((x, k) => x - p[k]);
  const n = Math.hypot(...d);
  far.slice(0, 3).forEach((x, k) => expect(d[k] / n).toBeCloseTo(x, 3));
  const crossings = places.flatMap((x, i) => {
    const y = places[i + 1];
    if (!y || x[2] * y[2] > 0) return [];
    const t = x[2] / (x[2] - y[2]);
    return [Math.sqrt((x[0] + t * (y[0] - x[0])) ** 2 + (x[1] + t * (y[1] - x[1])) ** 2 - a * a)];
  });
  expect(crossings.length).toBe(count);
  expect(crossings[0]).toBeCloseTo(radii[count - 1], 1);
});
