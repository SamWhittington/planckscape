/** Complex numbers as pairs, for kernels and for pictures. */
import type { Vec2 } from '../kernel/types';

export function times(a: Vec2, b: Vec2): Vec2 {
  return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

export function over(a: Vec2, b: Vec2): Vec2 {
  const m = b[0] ** 2 + b[1] ** 2;
  return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m];
}

/** The square root with a real part that is not negative, without loss of digits on either side. */
export function root(a: Vec2): Vec2 {
  const s = Math.sqrt((Math.abs(a[0]) + Math.hypot(a[0], a[1])) / 2);
  if (s === 0) return [0, 0];
  if (a[0] >= 0) return [s, a[1] / (2 * s)];
  return [Math.abs(a[1]) / (2 * s), a[1] < 0 ? -s : s];
}
