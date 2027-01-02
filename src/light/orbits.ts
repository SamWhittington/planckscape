/** Orbits in the plane of the equator and light that circles, around a hole of spin a >= 0 and charge squared q2. */
import type { Vec2 } from '../kernel/types';
import { horizon } from './kerr';
import { rim, ring } from './ring';

const bisect = (f: (x: number) => number, lo: number, hi: number): number => {
  const sign = Math.sign(f(lo));
  for (let i = 0; i < 60; i++) {
    const x = (lo + hi) / 2;
    if (Math.sign(f(x)) === sign) lo = x;
    else hi = x;
  }
  return (lo + hi) / 2;
};

const delta = (r: number, a: number, q2: number) => r * r - 2 * r + a * a + q2;

/** Radii of the light that circles in the plane of the equator, with the spin and against it. */
export function lightCircles(a: number, q2: number): Vec2 {
  const f = (r: number, sign: number) =>
    r * r - 3 * r + 2 * (a * a + q2) + sign * 2 * a * Math.sqrt(Math.max(0, delta(r, a, q2)));
  const middle = 1.5 + Math.sqrt(Math.max(0, 2.25 - 2 * (a * a + q2)));
  return [bisect((r) => f(r, 1), 1 / horizon(a, q2), middle), bisect((r) => f(r, -1), middle, 5)];
}

/** Angular momentum and Carter's constant, per energy, of the light that stays at the radius r. */
export function circling(r: number, a: number, q2: number): Vec2 {
  const D = delta(r, a, q2);
  return [(r * r + a * a - (2 * r * D) / (r - 1)) / a, (4 * r * r * D) / (r - 1) ** 2];
}

/** Matter on a circle with the spin: rate of its clock dt/ds, angular speed, energy, angular momentum. */
export function circle(r: number, a: number, q2: number): [number, number, number, number] {
  const m = 2 - q2 / r;
  const [tt, tp, pp] = [m / r - 1, (-a * m) / r, r * r + a * a + (a * a * m) / r];
  const w = Math.sqrt(r - q2);
  const O = w / (r * r + a * w);
  const u = 1 / Math.sqrt(-(tt + 2 * O * tp + O * O * pp));
  return [u, O, -u * (tt + O * tp), u * (tp + O * pp)];
}

/** The smallest stable circle of matter. */
export function lastStable(a: number, q2: number): number {
  const f = (r: number) =>
    r * (6 * r - r * r - 9 * q2 + 3 * a * a) + 4 * q2 * (q2 - a * a) - 8 * a * (r - q2) ** 1.5;
  return bisect(f, Math.max(lightCircles(a, q2)[0], 1.0001 / horizon(a, q2)), 9.5);
}

/**
 * The thin disc of Novikov, Page and Thorne: energy radiated by each face per time and area, in units
 * of (matter falling in per time) / M^2, at n radii from the last stable circle outwards.
 */
export function flux(
  a: number,
  q2: number,
  outer: number,
  n: number,
): { r: number[]; F: number[] } {
  const start = lastStable(a, q2);
  // Even steps in the square root resolve the inner edge.
  const at = (i: number) =>
    (Math.sqrt(start) + (i / (n - 1)) * (Math.sqrt(outer) - Math.sqrt(start))) ** 2;
  const r = Array.from({ length: n }, (_, i) => at(i));
  let sum = 0;
  const F = r.map((x, i) => {
    if (i === 0) return 0;
    const [, , , from] = circle(r[i - 1], a, q2);
    const [, O, E, L] = circle(x, a, q2);
    const [, o, e, l] = circle(at(i - 0.5), a, q2);
    sum += (e - o * l) * (L - from);
    const d = 1e-4 * x;
    const fall = (circle(x - d, a, q2)[1] - circle(x + d, a, q2)[1]) / (2 * d);
    return (fall * sum) / (4 * Math.PI * x * (E - O * L) ** 2);
  });
  return { r, F };
}

/**
 * Light close to the circling one at the radius r winds round, and from one half turn in latitude to
 * the next its distance grows by exp(growth), the picture turns by `turn`, and `delay` passes.
 */
export function echo(
  r: number,
  a: number,
  q2: number,
): { growth: number; turn: number; delay: number } {
  const [L, K] = circling(r, a, q2);
  const D = delta(r, a, q2);
  const P = r * r + a * a - a * L;
  const k = K + 2 * a * L - a * a;
  const Q = K - (L - a) ** 2;
  // z = cos(theta) obeys z'^2 = (high - z^2) (a^2 z^2 - low).
  const low = -(k - a * a + Math.sqrt((k - a * a) ** 2 + 4 * a * a * Q)) / 2;
  const high = -Q / low;
  const m = (a * a * high) / low;
  // Over half a turn; periodic and smooth, so that the plain sum is exact to rounding.
  const half = (f: (z2: number) => number): number => {
    const n = 200;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const s2 = Math.sin((Math.PI * (i + 0.5)) / n) ** 2;
      sum += f(high * s2) / Math.sqrt(-low * (1 - m * s2));
    }
    return (Math.PI * sum) / n;
  };
  const time = half(() => 1);
  return {
    growth: time * Math.sqrt(4 * r * r + 2 * P - K),
    turn: ((a * (2 * r - q2 - a * L)) / D) * time + half((z2) => L / (1 - z2)),
    delay: ((r * r + a * a) * P * time) / D + a * (L - a) * time + a * a * half((z2) => z2),
  };
}

/**
 * The edge of the shadow for an observer who hovers at (r, th): at n polar angles from 0 (east) to pi
 * (west) round its middle, the radius of the circling light seen there and the distance of the edge,
 * as a tangent. South of the middle it is the same. Also the middle, east of the hole.
 */
export function shadow(
  r: number,
  th: number,
  spin: number,
  q2: number,
  n: number,
): { middle: number; rims: Vec2[] } {
  // Without spin all circling light has the same radius: a trace of spin tells its orbits apart.
  const a = Math.max(spin, 1e-3);
  const [near, far] = lightCircles(a, q2);
  const lean = (c: number) => {
    const [L, K] = circling(c, a, q2);
    return K - (a * Math.sin(th) - L / Math.sin(th)) ** 2;
  };
  const polar = bisect((c) => circling(c, a, q2)[0], near, far);
  const end = (c: number) => (lean(c) >= 0 ? c : bisect(lean, polar, c));
  const [west, east] = [end(near), end(far)];
  const at = (c: number) => rim(r, th, a, q2, c, 1);
  const middle = (at(west)[0] + at(east)[0]) / 2;
  const angle = (c: number) => Math.atan2(at(c)[1], at(c)[0] - middle);
  const rims = Array.from({ length: n }, (_, i): Vec2 => {
    const want = (Math.PI * i) / (n - 1);
    const c = i === 0 ? east : i === n - 1 ? west : bisect((x) => angle(x) - want, west, east);
    const [x, y] = at(c);
    return [c, Math.hypot(x - middle, y)];
  });
  return { middle, rims };
}

/**
 * By how much each ring of light is thinner than the one before, measured on rays close to the
 * light that circles at the radius c; the theory of it is exp(echo().growth).
 */
export function thinning(r: number, th: number, a: number, q2: number, c: number): number {
  const reach = (x: number) => ring(r, th, a, q2, c, 1, [0, Math.exp(x)], 1, 1e9, 2, 4000);
  const found: number[] = [];
  // The latest passage moves out from the hole to infinity, and then the next one takes its place.
  let last = reach(-14)[0][0];
  for (let x = -14; found.length < 2 && x > -27; x -= 0.05) {
    const next = reach(x)[0][0];
    if (last < 8 && next >= 8) {
      let [lo, hi] = [x, x + 0.05];
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (reach(mid)[0][0] >= 8) lo = mid;
        else hi = mid;
      }
      found.push(lo);
    }
    last = next;
  }
  return Math.exp(found[0] - found[1]);
}

/**
 * The edges of the dark for one who falls from rest in the plane of the equator: at which angles, east of
 * straight inwards, the light is seen that circles with the hole (west) and against it (east), and by which
 * factor the frequency of the first is raised. Towards the inner horizon that grows without bound.
 */
export function brink(
  r: number,
  spin: number,
  q2: number,
): { west: number; east: number; blue: number } {
  const a = Math.max(spin, 1e-7);
  const D = delta(r, a, q2);
  const R2 = r * r + a * a;
  const A = R2 * R2 - D * a * a;
  const seen = (c: number) => {
    const [L, K] = circling(c, a, q2);
    const P = R2 - a * L;
    const root = Math.sqrt(R2 * (R2 - D) * Math.max(0, P * P - D * K));
    // Within its circle this light falls too, and both parts nearly cancel unless P < 0.
    const radial =
      r > c
        ? (R2 * P + root) / D
        : P > 0
          ? (R2 * (P * P + K * (R2 - D))) / (R2 * P + root)
          : (R2 * P - root) / D;
    const blue = (radial + a * (L - a)) / (r * r);
    const out =
      (1 / blue - 1 - (a * (2 * r - q2) * L) / (A * blue)) / Math.sqrt(1 - (r * r * D) / A);
    return { blue, yaw: Math.atan2((-L * r) / (blue * Math.sqrt(A)), -out) };
  };
  const [near, far] = lightCircles(a, q2).map(seen);
  return { west: near.yaw, east: far.yaw, blue: near.blue };
}

/** The time that passes on the clock of one who falls from rest far away, at the polar angle th, between two radii; by n steps. */
export function fallTime(
  from: number,
  to: number,
  th: number,
  a: number,
  q2: number,
  n = 400,
): number {
  const [lo, hi] = [Math.sqrt(to), Math.sqrt(from)];
  let sum = 0;
  // In the square root of r, in which it is smooth down to the centre.
  for (let i = 0; i < n; i++) {
    const x = lo + ((i + 0.5) * (hi - lo)) / n;
    const r = x * x;
    sum += (2 * x * (r * r + (a * Math.cos(th)) ** 2)) / Math.sqrt((2 * r - q2) * (r * r + a * a));
  }
  return (sum * (hi - lo)) / n;
}

/** By how much the azimuth of ingoing light has changed for one who falls from far away to r. */
export function drift(r: number, a: number, q2: number): number {
  let sum = 0;
  const n = 400;
  // In 1/x, where the integrand is smooth out to infinity.
  for (let i = 0; i < n; i++) {
    const x = (r * n) / (i + 0.5);
    const R2 = x * x + a * a;
    sum += (a * x * x) / (R2 * (1 + Math.sqrt((2 * x - q2) / R2)));
  }
  return -sum / (n * r);
}
