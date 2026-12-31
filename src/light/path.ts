/** The way that one ray takes, for a drawing. */
import type { Vec3, Vec4 } from '../kernel/types';
import { along, force, gain, horizon, law, wind, type Ray } from './kerr';

/**
 * Places along a ray, from the eye back to where the light came from: x, y, z with z along the spin
 * and the eye at azimuth 0, in the coordinates in which the hole's surfaces r = const are ellipsoids.
 * It ends at `far`, or at the horizon.
 */
export function path(ray: Ray, a: number, q2: number, far: number): Vec3[] {
  const [start, speed, keep] = ray;
  const g = law(a, q2, keep);
  const h = 0.05 / Math.sqrt(g[0] + g[1] + keep[0] ** 2);
  const hole = horizon(a, q2);
  const places: Vec3[] = [];
  let y: Vec4 = start;
  let v: Vec4 = speed;
  let phase = 0;
  for (let i = 0; i < 4000; i++) {
    const r = 1 / y[3];
    const angle = Math.atan2(y[1], y[0]) + phase;
    const wide = Math.hypot(r, a) * Math.hypot(y[0], y[1]);
    places.push([wide * Math.cos(angle), wide * Math.sin(angle), r * y[2]]);
    const f = force(y, g);
    const m = along(y, h / 2, v, (h * h) / 8, f);
    const fm = force(m, g);
    const fe = force(along(y, h, v, (h * h) / 2, fm), g);
    const y1 = along(along(y, h, v, (h * h) / 6, f), 0, v, (h * h) / 3, fm);
    const v1 = along(along(v, h / 6, f, (4 * h) / 6, fm), h / 6, fe, 0, fe);
    if (y1[3] > 0.998 * hole || y1[3] * far < 1) break;
    phase += gain(
      1,
      h,
      y[3],
      y1[3],
      v[3],
      v1[3],
      wind(y[3], v[3], a, q2, keep, false),
      a,
      q2,
      keep,
      false,
    );
    y = y1;
    v = v1;
  }
  return places;
}
