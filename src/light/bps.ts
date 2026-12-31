/**
 * Light among black holes that hold each other in balance (G = c = 1), traced backwards from the eye.
 *
 *     ds² = -(dt + ω·dx)² / F + F dx²,   F = q₁p₂ - q₂p₁,   curl ω = p·∇q - q·∇p
 *
 * The four functions q₁, q₂, p₁, p₂ are constants plus a sum of charge / distance over the centres. These
 * are the supersymmetric solutions of pure N = 4 supergravity whose charges lie in one plane (Bergshoeff,
 * Kallosh and Ortín, hep-th/9605059). For q = (U, 0), p = (0, U) they are the extremal holes at rest of
 * Majumdar and Papapetrou, F = U². For light, space is a medium of refractive index F in a magnetic
 * field B = curl ω: backwards in time
 *
 *     x'' = ∇F² / 2 + x' × B,   |x'| = F.
 */
import { table, type Int, type Vec3, type Vec4 } from '../kernel/types';

/**
 * For each centre two rows: its place, and the distance within which light that comes nearer never
 * leaves again; its charges q₁, q₂, p₁, p₂.
 */
export const centres = table(10);

/** ∇F² / 2 and F; B and the distance to the nearest centre; which centre that is. */
export type Field = readonly [Vec4, Vec4, Int];
/**
 * Where the light came from: its direction with 1 for the sky, 0 for a hole, -1 if it is not known; the `fate`
 * of the ray; and by which angle it has turned on its way.
 */
export type Light = readonly [Vec4, Int, number];

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross3(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
/** a + k b */
export function plus(a: Vec3, k: number, b: Vec3): Vec3 {
  return [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
}
export function unit(a: Vec3): Vec3 {
  return plus([0, 0, 0], 1 / Math.sqrt(dot3(a, a)), a);
}

/** The field at x of the first `count` centres; `still` if all are holes at rest, with p₂ = q₁ and q₂ = p₁ = 0. */
export function field(x: Vec3, far: Vec4, count: Int, still: boolean): Field {
  let [q1, q2, p1, p2] = far;
  let dq1: Vec3 = [0, 0, 0];
  let dq2: Vec3 = [0, 0, 0];
  let dp1: Vec3 = [0, 0, 0];
  let dp2: Vec3 = [0, 0, 0];
  let most = 0;
  let nearest: Int = 0;
  for (let i = 0; i < count; i++) {
    const c = centres[2 * i];
    const g = centres[2 * i + 1];
    const to: Vec3 = [c[0] - x[0], c[1] - x[1], c[2] - x[2]];
    const s = 1 / Math.sqrt(dot3(to, to));
    const s3 = s * s * s;
    q1 += g[0] * s;
    dq1 = plus(dq1, g[0] * s3, to);
    if (s > most) {
      most = s;
      nearest = i;
    }
    if (still) continue;
    q2 += g[1] * s;
    p1 += g[2] * s;
    p2 += g[3] * s;
    dq2 = plus(dq2, g[1] * s3, to);
    dp1 = plus(dp1, g[2] * s3, to);
    dp2 = plus(dp2, g[3] * s3, to);
  }
  if (still) {
    const k = 2 * q1 ** 3;
    return [[k * dq1[0], k * dq1[1], k * dq1[2], q1 * q1], [0, 0, 0, 1 / most], nearest];
  }
  const F = q1 * p2 - q2 * p1;
  const dF = plus(plus(plus(plus([0, 0, 0], p2, dq1), q1, dp2), -p1, dq2), -q2, dp1);
  const B = plus(plus(plus(plus([0, 0, 0], p1, dq1), p2, dq2), -q1, dp1), -q2, dp2);
  return [[F * dF[0], F * dF[1], F * dF[2], F], [B[0], B[1], B[2], 1 / most], nearest];
}

/** x'' of light with the velocity v. */
export function bend(v: Vec3, f: Field): Vec3 {
  const [g, b] = f;
  return plus([g[0], g[1], g[2]], 1, cross3(v, [b[0], b[1], b[2]]));
}

/**
 * A step h of a Nyström method of order 4, for forces that depend on the velocity: from x, v and the
 * accelerations a, b, c, d at its four stages. The last stage is the place where the step ends, so
 * its field serves the next step too: three fields a step.
 */
export function second(x: Vec3, v: Vec3, h: number, a: Vec3): Vec3 {
  return plus(plus(x, h / 2, v), (h * h) / 8, a);
}
export function third(x: Vec3, v: Vec3, h: number, a: Vec3, b: Vec3): Vec3 {
  return plus(plus(plus(x, h / 2, v), (h * h) / 24, a), (h * h) / 12, b);
}
export function last(x: Vec3, v: Vec3, h: number, a: Vec3, b: Vec3, c: Vec3): Vec3 {
  return plus(plus(plus(plus(x, h, v), (h * h) / 6, a), (h * h) / 6, b), (h * h) / 6, c);
}
export function speed(v: Vec3, h: number, a: Vec3, b: Vec3, c: Vec3, d: Vec3): Vec3 {
  return plus(plus(plus(plus(v, h / 6, a), h / 3, b), h / 3, c), h / 6, d);
}

/**
 * The direction in which light that leaves the place x with velocity v arrives at infinity, if out
 * there F = 1 + w (one + two w), w = 1/|x|, and B = 0: the angle that is still to come, by Gauss' rule
 * with four points.
 */
export function onward(x: Vec3, v: Vec3, one: number, two: number): Vec3 {
  const w = 1 / Math.sqrt(dot3(x, x));
  const n = plus([0, 0, 0], w, x);
  const side = plus(v, -dot3(v, n), n);
  const size = Math.sqrt(dot3(side, side)) + 1e-30;
  const b = size / w;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const outer = i === 1 || i === 3;
    const node = outer ? 0.8611363115940526 : 0.3399810435848563;
    const y = w * (0.5 + (i < 2 ? -0.5 : 0.5) * node);
    const F = 1 + y * (one + two * y);
    const weight = outer ? 0.3478548451374538 : 0.6521451548625461;
    sum += (weight * b) / Math.sqrt(F * F - b * b * y * y);
  }
  const more = (sum * w) / 2;
  return plus(plus([0, 0, 0], Math.cos(more), n), Math.sin(more) / size, side);
}

/** The integral of the pull 1/r² of a centre along a straight line to infinity: x from the centre, unit vector t. */
export function pulled(x: Vec3, t: Vec3): Vec3 {
  const r = Math.sqrt(dot3(x, x));
  const along = dot3(x, t);
  return plus([0, 0, 0], -1 / (r * (r + along)), plus(x, -along, t));
}

/**
 * The same for the company of holes. That it is not one round hole, and the drag of its angular momentum, are
 * added to first order.
 */
export function home(
  y: Vec3,
  v: Vec3,
  far: Vec4,
  count: Int,
  whole: Vec4,
  one: number,
  two: number,
): Vec3 {
  const x: Vec3 = [y[0] - whole[0], y[1] - whole[1], y[2] - whole[2]];
  const t = unit(v);
  let to = plus(onward(x, v, one, two), -one, pulled(x, t));
  for (let i = 0; i < count; i++) {
    const c = centres[2 * i];
    const g = centres[2 * i + 1];
    const pull = pulled([y[0] - c[0], y[1] - c[1], y[2] - c[2]], t);
    to = plus(to, far[0] * g[3] + far[3] * g[0] - far[1] * g[2] - far[2] * g[1], pull);
    to = plus(to, far[2] * g[0] + far[3] * g[1] - far[0] * g[2] - far[1] * g[3], cross3(t, pull));
  }
  return unit(to);
}

/** A ray on its way: place, velocity, and the field there. */
export type Ray = readonly [Vec3, Vec3, Field];

/** The ray that is seen from a place in the direction `look`, a unit vector. */
export function start(eye: Vec3, look: Vec3, far: Vec4, count: Int, still: boolean): Ray {
  const f = field(eye, far, count, still);
  return [eye, plus([0, 0, 0], f[0][3], look), f];
}

/** The ray one step h later, or rather earlier: it is followed back in time. */
export function stride(r: Ray, h: number, far: Vec4, count: Int, still: boolean): Ray {
  const [x, v, f] = r;
  const a = bend(v, f);
  const fb = field(second(x, v, h, a), far, count, still);
  const b = bend(plus(v, h / 2, a), fb);
  const fc = field(third(x, v, h, a, b), far, count, still);
  const c = bend(plus(v, h / 2, b), fc);
  const y = last(x, v, h, a, b, c);
  const fd = field(y, far, count, still);
  return [y, speed(v, h, a, b, c, bend(plus(v, h, c), fd)), fd];
}

/** The angle between two directions that differ little. */
export function angle(a: Vec3, b: Vec3): number {
  const d = plus(unit(b), -1, unit(a));
  return 2 * Math.asin(Math.min(1, Math.sqrt(dot3(d, d)) / 2));
}

/** What becomes of a ray: 0 it goes on; 1 it has come from the sky; -1, -2, … it would come out of a hole. */
export function fate(r: Ray, whole: Vec4): Int {
  const [x, v, f] = r;
  const c = centres[2 * f[2]];
  const to: Vec3 = [c[0] - x[0], c[1] - x[1], c[2] - x[2]];
  if (f[1][3] < c[3] && dot3(to, v) > 0) return -1 - f[2];
  const off: Vec3 = [x[0] - whole[0], x[1] - whole[1], x[2] - whole[2]];
  if (dot3(off, off) > whole[3] * whole[3] && dot3(off, v) > 0) return 1;
  return 0;
}

/** The usual step of a ray: three tenths of the distance to the nearest centre. */
export function pace(r: Ray): number {
  return (0.3 * r[2][1][3]) / r[2][0][3];
}

/**
 * Follows a ray back to where it came from. `far` holds q₁, q₂, p₁, p₂ at infinity; `whole` the middle of all
 * centres and the distance from it beyond which they act nearly as one, of which `one` and `two` are the
 * numbers of `onward`. `fine` divides the usual step.
 */
export function trace(
  ray: Ray,
  far: Vec4,
  count: Int,
  whole: Vec4,
  one: number,
  two: number,
  still: boolean,
  fine: number,
  steps: Int,
): Light {
  let r = ray;
  let turned = 0;
  for (let i = 0; i < steps; i++) {
    const end = fate(r, whole);
    if (end === 1) {
      const to = home(r[0], r[1], far, count, whole, one, two);
      return [[to[0], to[1], to[2], 1], 1, turned + angle(r[1], to)];
    }
    if (end < 0) return [[0, 0, 0, 0], end, turned];
    const next = stride(r, pace(r) / fine, far, count, still);
    turned += angle(r[1], next[1]);
    r = next;
  }
  return [[0, 0, 0, -1], 0, turned];
}
