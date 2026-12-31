/** Where a point of the sphere lies in a square, and where a point of a square lies on the sphere. */
import { over, times } from '../../maths/complex';
import type { Vec2, Vec3, Vec4 } from '../../kernel/types';

/** Two complex numbers whose quotient is that of the stereographic projection from the north pole. */
export function spinor(p: Vec3): Vec4 {
  const s = Math.sqrt((1 + Math.abs(p[2])) / 2);
  if (p[2] >= 0) return [s, 0, p[0] / (2 * s), -p[1] / (2 * s)];
  return [p[0] / (2 * s), p[1] / (2 * s), s, 0];
}

export function point(q: Vec4): Vec3 {
  const [a, b, c, d] = q;
  const n = a * a + b * b + c * c + d * d;
  return [
    (2 * (a * c + b * d)) / n,
    (2 * (b * c - a * d)) / n,
    (a * a + b * b - c * c - d * d) / n,
  ];
}

/** Zero where the points coincide: half their distance, with a phase. Maps of the sphere leave cross-ratios of these alone. */
export function bracket(p: Vec4, q: Vec4): Vec2 {
  const u = times([p[0], p[1]], [q[2], q[3]]);
  const v = times([p[2], p[3]], [q[0], q[1]]);
  return [u[0] - v[0], u[1] - v[1]];
}

/** log(1 + e), without loss for small e. */
export function log1p(e: Vec2): Vec2 {
  const x = e[0] * (2 + e[0]) + e[1] * e[1];
  const small = x * (1 - x * (0.5 - x * (1 / 3 - x * (0.25 - x * 0.2))));
  const size = Math.abs(x) < 0.03 ? small : Math.log(Math.max(1 + x, 1e-30));
  return [0.5 * size, Math.atan2(e[1], 1 + e[0])];
}

/** From the corner c of a square to the point u: up the voltage, and along the current. */
export function within(u: Vec4, c: Vec4, low: Vec4, high: Vec4): Vec2 {
  const e = over(
    times(bracket(low, high), bracket(u, c)),
    times(bracket(high, u), bracket(low, c)),
  );
  return log1p(e);
}

/** The point so far up and along from the corner c. */
export function reached(way: Vec2, c: Vec4, low: Vec4, high: Vec4): Vec4 {
  const s = Math.exp(way[0]);
  const turn: Vec2 = [s * Math.cos(way[1]), s * Math.sin(way[1])];
  const u = times(turn, bracket(low, c));
  const v = bracket(high, c);
  const a = times([low[0], low[1]], v);
  const b = times([low[2], low[3]], v);
  const p = times([high[0], high[1]], u);
  const q = times([high[2], high[3]], u);
  const [x, y, z, w] = [p[0] - a[0], p[1] - a[1], q[0] - b[0], q[1] - b[1]];
  const n = Math.sqrt(x * x + y * y + z * z + w * w);
  return [x / n, y / n, z / n, w / n];
}
