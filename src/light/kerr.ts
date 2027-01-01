/**
 * Light around a rotating, charged black hole (Kerr-Newman; G = c = M = 1, spin a, charge squared
 * q2), traced backwards from the eye.
 *
 * In Mino time a ray is w = 1/r, a unit vector n for its direction from the hole, and a phase: its
 * azimuth is that of n plus the phase. The equations are polynomials, regular at infinity, at
 * turning points and at the poles; the only place where they fail is the horizon, where the azimuth
 * of a hovering observer winds without end. An observer who falls in uses the azimuth of ingoing
 * light instead, which does not. The equations were derived for this atlas; oracles/kerr.py tests
 * them against Hamilton's equations in other coordinates.
 */
import { hermite, slope, zero } from '../maths/hermite';
import type { Int, Vec3, Vec4 } from '../kernel/types';

/** (n, 1/r), its rate in Mino time, and what is conserved: energy E, angular momentum L, Carter's K. */
export type Ray = readonly [Vec4, Vec4, Vec3];
/** The coefficients of the equations of a ray. */
export type Law = readonly [number, number, number, number, number];
/**
 * What a ray meets: radius and azimuth where it passes the plane of the equator, four times at most,
 * the latest first, with radius 0 where there is no disc; its direction far away with its fate
 * (1 sky, 0 hole, -1 not known); and the number of all passages outside the hole.
 */
export type Light = readonly [Vec4, Vec4, Vec4, Int];

/**
 * The ray that reaches an observer without angular momentum at (r, th), who hovers or, with `fall`,
 * has fallen from rest far away: that is the hovering one, boosted inwards, and it stays regular
 * through the horizon. `look` is the direction in which the ray is seen, a unit vector: outwards,
 * southwards, eastwards. The observer sees it with frequency 1.
 */
export function eye(r: number, th: number, a: number, q2: number, look: Vec3, fall: boolean): Ray {
  const s = Math.sin(th);
  const c = Math.cos(th);
  const R2 = r * r + a * a;
  const S = r * r + a * a * c * c;
  const D = R2 - 2 * r + q2;
  const A = R2 * R2 - D * a * a * s * s;
  const v = Math.sqrt(1 - (S * D) / A);
  const L = -look[2] * Math.sqrt(A / S) * s;
  const E = (fall ? 1 + look[0] * v : Math.sqrt((S * D) / A)) + ((a * (2 * r - q2)) / A) * L;
  // The rates of theta and r along the light, times Sigma.
  const dth = -look[1] * Math.sqrt(S);
  const dr = fall ? -(v + look[0]) * Math.sqrt(A) : -look[0] * Math.sqrt(S * D);
  return [
    [s, 0, c, 1 / r],
    [-dth * c, -L / s, dth * s, dr / (r * r)],
    [E, L, dth ** 2 + (a * E * s - L / s) ** 2],
  ];
}

export function law(a: number, q2: number, keep: Vec3): Law {
  const [E, L, K] = keep;
  const b = a * a * E * E;
  const p = a * (a * E - L);
  return [K + 2 * a * E * L - b, b, 2 * E * p - K, 3 * K, 2 * (p * p - K * (a * a + q2))];
}

/** The second rates of (n, w). */
export function force(y: Vec4, g: Law): Vec4 {
  const [x, u, z, w] = y;
  const pull = g[0] + 2 * g[1] * z * z;
  return [-pull * x, -pull * u, (g[1] - pull) * z, w * (g[2] + w * (g[3] + w * g[4]))];
}

/** The rate of the phase. */
export function wind(
  w: number,
  dw: number,
  a: number,
  q2: number,
  keep: Vec3,
  fall: boolean,
): number {
  const [E, L, K] = keep;
  if (fall && dw < 0) return a * E - (a * K * w * w) / (E + a * (a * E - L) * w * w - dw);
  const D = 1 - 2 * w + (a * a + q2) * w * w;
  return (-a * (w * (2 * E - (q2 * E + a * L) * w) + (fall ? dw : 0))) / D;
}

/** The phase gained in the part t of a step h from y to z, whose rate at the start is known. */
export function gain(
  t: number,
  h: number,
  y: number,
  z: number,
  dy: number,
  dz: number,
  first: number,
  a: number,
  q2: number,
  keep: Vec3,
  fall: boolean,
): number {
  const s = t / 2;
  const m = hermite(s, h, y, z, dy, dz);
  const e = hermite(t, h, y, z, dy, dz);
  const middle = wind(m, slope(s, h, y, z, dy, dz), a, q2, keep, fall);
  const last = wind(e, slope(t, h, y, z, dy, dz), a, q2, keep, fall);
  return ((t * h) / 6) * (first + 4 * middle + last);
}

export function along(y: Vec4, h: number, v: Vec4, hh: number, f: Vec4): Vec4 {
  return [
    y[0] + h * v[0] + hh * f[0],
    y[1] + h * v[1] + hh * f[1],
    y[2] + h * v[2] + hh * f[2],
    y[3] + h * v[3] + hh * f[3],
  ];
}

/** The usual step for a ray at w = 1/r with the rate dw. */
export function stride(w: number, dw: number, g: Law, keep: Vec3): number {
  const pull = w * (2 * Math.abs(g[3]) + 3 * Math.abs(g[4]) * w);
  return 0.16 / Math.sqrt(g[0] + g[1] + keep[0] * keep[0] + dw * dw + pull);
}

/** The horizon as 1/r. */
export function horizon(a: number, q2: number): number {
  return 1 / (1 + Math.sqrt(Math.max(0, 1 - a * a - q2)));
}

/**
 * Follows a ray back to where it came from. The disc lies in the plane of the equator between the
 * radii `inner` and `outer`; an `opaque` one ends the ray. `fine` divides the usual step; `fall`
 * tells that the ray belongs to an observer who falls.
 */
export function trace(
  ray: Ray,
  a: number,
  q2: number,
  inner: number,
  outer: number,
  opaque: boolean,
  fall: boolean,
  fine: number,
  steps: Int,
): Light {
  const [start, speed, keep] = ray;
  const g = law(a, q2, keep);
  // Steps in which neither the direction turns far nor 1/r changes much, nor its own force on it.
  let h = stride(start[3], speed[3], g, keep) / fine;
  const hole = horizon(a, q2);
  let y = start;
  let v = speed;
  let phase = 0;
  let radii: Vec4 = [0, 0, 0, 0];
  let angles: Vec4 = [0, 0, 0, 0];
  let count: Int = 0;
  // Light can have come out of the hole's past only with P > 0 at the horizon: the rest is dark.
  const lit = keep[0] + a * (a * keep[0] - keep[1]) * hole * hole > 0;
  let outside = y[3] < hole;
  if (!outside && !lit) return [radii, angles, [0, 0, 0, 0], 0];
  const climbs = !outside;
  for (let i = 0; i < steps; i++) {
    // Out of the depth of the hole the force falls by many powers of ten, and the steps grow.
    if (climbs) h = Math.max(h, stride(y[3], v[3], g, keep) / fine);
    const f = force(y, g);
    const m = along(y, h / 2, v, (h * h) / 8, f);
    const fm = force(m, g);
    const fe = force(along(y, h, v, (h * h) / 2, fm), g);
    const y1 = along(along(y, h, v, (h * h) / 6, f), 0, v, (h * h) / 3, fm);
    const v1 = along(along(v, h / 6, f, (4 * h) / 6, fm), h / 6, fe, 0, fe);
    const w0 = wind(y[3], v[3], a, q2, keep, fall);
    if (y[2] * y1[2] < 0) {
      const t = zero(h, y[2], y1[2], v[2], v1[2]);
      const w = hermite(t, h, y[3], y1[3], v[3], v1[3]);
      if (w > 0 && w < hole) {
        const hit = w * outer > 1 && w * inner < 1;
        const r = 1 / w;
        const e = hermite(t, h, y[0], y1[0], v[0], v1[0]);
        const n = hermite(t, h, y[1], y1[1], v[1], v1[1]);
        const more = gain(t, h, y[3], y1[3], v[3], v1[3], w0, a, q2, keep, fall);
        const angle = Math.atan2(n, e) + phase + more - (fall ? twist(r, a, q2) : 0);
        if (count < 4) {
          radii = [hit ? r : 0, radii[0], radii[1], radii[2]];
          angles = [angle, angles[0], angles[1], angles[2]];
        }
        count++;
        if (opaque && hit) return [radii, angles, [0, 0, 0, 0], count];
      }
    }
    if (y1[3] <= 0) {
      const t = zero(h, y[3], y1[3], v[3], v1[3]);
      const p = phase + gain(t, h, y[3], y1[3], v[3], v1[3], w0, a, q2, keep, fall);
      const x = hermite(t, h, y[0], y1[0], v[0], v1[0]);
      const u = hermite(t, h, y[1], y1[1], v[1], v1[1]);
      const z = hermite(t, h, y[2], y1[2], v[2], v1[2]);
      const c = Math.cos(p);
      const s = Math.sin(p);
      return [radii, angles, [c * x - s * u, s * x + c * u, z, 1], count];
    }
    if (y1[3] < 0.9995 * hole) outside = true;
    // Whoever goes inwards again, be it from hardly outside, came out of the hole's past.
    else if (outside || v1[3] > 0) return [radii, angles, [0, 0, 0, 0], count];
    phase += gain(1, h, y[3], y1[3], v[3], v1[3], w0, a, q2, keep, fall);
    y = y1;
    v = v1;
  }
  return [radii, angles, [0, 0, 0, -1], count];
}

/** By how much the azimuth of ingoing light runs ahead of the usual one, outside the horizon. */
export function twist(r: number, a: number, q2: number): number {
  const d = Math.sqrt(Math.max(1e-6, 1 - a * a - q2));
  return (a / (2 * d)) * Math.log(Math.max(r - 1 - d, 1e-6) / (r - 1 + d));
}
