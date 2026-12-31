import type { Point } from '../app/view';
import type { Vec3 } from '../kernel/types';
import { about, boost, parts, times, type Lorentz } from '../maths/lorentz';
import type { Eye } from './eye';

/** Where the ray through a place of the picture meets the ball of radius 1, or the edge that is nearest to it. */
export function onBall(eye: Eye, at: Point): Vec3 {
  const d = eye.ray(at);
  const b = d.dot(eye.place);
  const p = eye.place.clone().addScaledVector(d, -b);
  const h = 1 - p.lengthSq();
  if (h > 0) p.addScaledVector(d, -Math.sqrt(h));
  return p.normalize().toArray();
}

/** Whether the eye sees a point of the ball. */
export const inSight = ({ place }: Eye, p: Vec3): boolean =>
  place.x * p[0] + place.y * p[1] + place.z * p[2] > 1;

/**
 * What the hand does to a ball that is free up to conformal maps: it turns it, and draws nearer what faces the eye, so that
 * the ball stays as large as it is. `deep` is the logarithm of the greatest scale. Returns the numbers of the control.
 */
export function handled(
  eye: Eye,
  seen: Lorentz,
  right: number,
  up: number,
  factor: number,
  deep: number,
): number[] {
  const m = times(about(eye.up.toArray(), -right), times(about(eye.right.toArray(), up), seen));
  const [x, y, z] = eye.ahead.toArray().map((x) => x * Math.log(1 / factor));
  const closer = times(boost([x, y, z]), m);
  return parts(closer[0] < Math.cosh(deep) || closer[0] < m[0] ? closer : m);
}
