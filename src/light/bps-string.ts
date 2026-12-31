/**
 * The spacetime of a closed string profile (Lunin and Mathur, hep-th/0109154), with equal charges
 * Q₁ = Q₅ = Q, seen by light that moves neither round the small circle nor in the torus:
 *
 *     F = 1 + Q h,   h = (1/l) ∮ ds / |x - X(s)|²,   ω = (Q/l) ∮ dX / |x - X(s)|²,   l = 2π.
 *
 * Then ds² = -(dt + ω·dx)²/F + F dx² up to a factor, as in bps.ts. The unit of length is the radius of the
 * circle: the charges fix the length l of every curve. The curve is a closed polygon, which is an
 * exact profile too, and each straight part has a closed form.
 *
 * To be read from textures, the field is split without loss: 1/r² = near(r) + far(r), where
 * near(r) = (1 - r²/R²)³/r² ends at the distance R and far(r) is smooth.
 */
import { table, type Int, type Vec3, type Vec4 } from '../kernel/types';
import { bend, cross3, dot3, last, onward, plus, second, speed, third, type Field } from './bps';

/** The corners of the curve. */
export const corners = table(64);

/** Sums over the curve, each times l: ∇h and h; curl of ω/Q and the distance to the curve; ω/Q. */
export type Sums = readonly [Vec4, Vec4, Vec3];

export function corner(k: Int): Vec3 {
  const c = corners[k];
  return [c[0], c[1], c[2]];
}

/** What the k-th part of the curve adds to the near field at x; a part further off than R adds nothing. */
export function part(x: Vec3, k: Int, R: number): Sums {
  const a = 1 / (R * R);
  const p = corner(k);
  const way = plus(corner(k === 63 ? 0 : k + 1), -1, p);
  const size = Math.sqrt(dot3(way, way));
  const e = plus([0, 0, 0], 1 / size, way);
  const d = plus(x, -1, p);
  const along = dot3(d, e);
  const side = plus(d, -along, e);
  const r2 = Math.max(dot3(side, side), 1e-10);
  const reach = Math.sqrt(Math.max(R * R - r2, 0));
  const s = Math.max(-along, -reach);
  const t = Math.min(size - along, reach);
  if (t <= s)
    return [
      [0, 0, 0, 0],
      [0, 0, 0, R],
      [0, 0, 0],
    ];
  const r = Math.sqrt(r2);
  const ds = r2 + s * s;
  const dt = r2 + t * t;
  const L = t - s;
  const C = (t * t * t - s * s * s) / 3;
  const E = (t * t * t * t * t - s * s * s * s * s) / 5;
  const T = Math.atan2(r * L, r2 + s * t) / r;
  const h = T - a * (3 * L - a * (3 * (r2 * L + C) - a * (r2 * r2 * L + 2 * r2 * C + E)));
  const pull = -(t / dt - s / ds + T) / r2 + a * a * (6 * L - 4 * a * (r2 * L + C));
  const g = plus(plus([0, 0, 0], pull, side), window(ds, a) - window(dt, a), e);
  const c = cross3(g, e);
  const beyond = Math.max(Math.max(-along, along - size), 0);
  const least = Math.min(R, Math.sqrt(r2 + beyond * beyond));
  return [
    [g[0], g[1], g[2], h],
    [c[0], c[1], c[2], least],
    [h * e[0], h * e[1], h * e[2]],
  ];
}

/** Two sums in one. */
export function both(s: Sums, t: Sums): Sums {
  const [a, b, c] = s;
  const [d, e, f] = t;
  return [
    [a[0] + d[0], a[1] + d[1], a[2] + d[2], a[3] + d[3]],
    [b[0] + e[0], b[1] + e[1], b[2] + e[2], Math.min(b[3], e[3])],
    plus(c, 1, f),
  ];
}

/** The near part of the field; the whole field if R is very large. */
export function near(x: Vec3, R: number): Sums {
  let s: Sums = part(x, 0, R);
  for (let k = 1; k < 64; k++) s = both(s, part(x, k, R));
  return s;
}

/** near(r) by r², with a = 1/R². */
export function window(r2: number, a: number): number {
  const u = Math.max(0, 1 - r2 * a);
  return (u * u * u) / r2;
}

/**
 * The far part, by Gauss' rule with two points for each part of the curve. With `inside` false it is the whole
 * field out at x = y/|y|², divided by |y|²: in y it is smooth as far as infinity, y = 0.
 */
export function far(y: Vec3, R: number, inside: boolean): Sums {
  const a = 1 / (R * R);
  const y2 = dot3(y, y);
  let h = 0;
  let grad: Vec3 = [0, 0, 0];
  let curl: Vec3 = [0, 0, 0];
  let drag: Vec3 = [0, 0, 0];
  let least = 1e9;
  for (let k = 0; k < 64; k++) {
    const p = corner(k);
    const way = plus(corner(k === 63 ? 0 : k + 1), -1, p);
    const size = Math.sqrt(dot3(way, way));
    for (let i = 0; i < 2; i++) {
      const at = plus(p, i === 0 ? 0.2113248654 : 0.7886751346, way);
      const d = plus(y, inside ? -1 : -y2, at);
      const r2 = inside ? dot3(d, d) : 1 - 2 * dot3(y, at) + y2 * dot3(at, at);
      const close = inside && r2 * a < 1;
      const value = close ? a * (3 - r2 * a * (3 - r2 * a)) : 1 / r2;
      const slope = close ? a * a * (2 * r2 * a - 3) : -1 / (r2 * r2);
      if (inside) least = Math.min(least, r2);
      const g = plus([0, 0, 0], 2 * slope, d);
      h += 0.5 * size * value;
      grad = plus(grad, 0.5 * size, g);
      curl = plus(curl, 0.5, cross3(g, way));
      drag = plus(drag, 0.5 * value, way);
    }
  }
  return [[grad[0], grad[1], grad[2], h], [curl[0], curl[1], curl[2], Math.sqrt(least)], drag];
}

/** The field of bps.ts at a place where the sums are known, for the charge Q: ∇F²/2 and F, curl ω and the distance. */
export function medium(s: Sums, Q: number): Field {
  const [g, c] = s;
  const k = Q / 6.283185307179586;
  const F = 1 + k * g[3];
  return [[k * F * g[0], k * F * g[1], k * F * g[2], F], [k * c[0], k * c[1], k * c[2], c[3]], 0];
}

/** By how much a second of a ray's own parameter is a second of the clocks far away: F² + ω·v, backwards in time. */
export function lapse(s: Sums, v: Vec3, Q: number): number {
  const k = Q / 6.283185307179586;
  return dot3(v, v) + k * dot3(s[2], v);
}

/** Beyond this distance the light is on its way out, and only the charge acts. */
export const OUT = 14;

/** Where a ray ends, and its delay. */
export type Way = readonly [Vec4, number];

/**
 * Follows a ray back with the exact field, all parts of the curve at every step: for tests and drawings. Returns
 * where the light came from (1: the sky, 0: later than `patience`, -1: not known), or the place where it left a string as
 * thick as `thin` (2), and by how much it was delayed against light through empty space.
 */
export function travel(
  eye: Vec3,
  look: Vec3,
  Q: number,
  patience: number,
  thin: number,
  fine: number,
  steps: Int,
): Way {
  let x = eye;
  let s = near(x, 1e6);
  let f = medium(s, Q);
  let v = plus([0, 0, 0], f[0][3], look);
  const began = Math.sqrt(dot3(x, x));
  let late = -began;
  for (let i = 0; i < steps; i++) {
    const r = Math.sqrt(dot3(x, x));
    if (r > OUT && dot3(x, v) > 0) {
      const to = onward(x, v, 0, Q);
      const delay = late - dot3(x, to) + Q / r;
      return [[to[0], to[1], to[2], delay > patience ? 0 : 1], delay];
    }
    if (f[1][3] < thin) return [[x[0], x[1], x[2], 2], late - r];
    if (late - r > patience) return [[0, 0, 0, 0], late - r];
    const h = (0.3 * Math.max(f[1][3], 0.006 / fine)) / (fine * f[0][3]);
    const a = bend(v, f);
    const fb = medium(near(second(x, v, h, a), 1e6), Q);
    const b = bend(plus(v, h / 2, a), fb);
    const fc = medium(near(third(x, v, h, a, b), 1e6), Q);
    const c = bend(plus(v, h / 2, b), fc);
    const y = last(x, v, h, a, b, c);
    const next = near(y, 1e6);
    f = medium(next, Q);
    const u = speed(v, h, a, b, c, bend(plus(v, h, c), f));
    late += (h / 2) * (lapse(s, v, Q) + lapse(next, u, Q));
    x = y;
    s = next;
    v = plus([0, 0, 0], f[0][3] / Math.sqrt(dot3(u, u)), u);
  }
  return [[0, 0, 0, -1], late];
}
