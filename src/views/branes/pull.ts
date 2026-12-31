import { angles, distance, fibration, pair, placesOf, valuesAt, type Vec } from './fibre';

interface Known {
  f: readonly number[];
  g: readonly number[];
  share: number;
  phase: number;
}
/**
 * A brane drawn from the place `from` to `to`: the least change of the zeros of f and g with which 4f³ + 27g² vanishes there, found in small steps on the way.
 * The logarithm of 4f³/27g² must become iπ; it changes by 3/ξ for a step of a zero of f at ξ, seen from p,
 * and by −2/ξ for one of g. Newton's method on this one equation, by the shortest step each time.
 */
export function drawn(s: Known, from: Vec, to: Vec): { f: number[]; g: number[] } {
  let zeros: [Vec[], Vec[]] = [placesOf(s.f), placesOf(s.g)];
  const steps = Math.ceil(distance(from, to) / 0.02);
  for (let k = 1; k <= steps; k++) {
    const x = from.map((v, a) => v + ((to[a] - v) * k) / steps);
    const n = Math.hypot(...x);
    zeros = stepped(zeros, [x[0] / n, x[1] / n, x[2] / n], s);
  }
  return { f: zeros[0].flatMap(angles), g: zeros[1].flatMap(angles) };
}

function stepped([F, G]: [Vec[], Vec[]], p: Vec, s: Known): [Vec[], Vec[]] {
  // Two directions along the sphere at p, as the real and imaginary parts of ξ.
  const e = ((): Vec => (Math.abs(p[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))();
  const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; // prettier-ignore
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const u = cross(e, p);
  const n = Math.hypot(...u);
  const x: Vec = [u[0] / n, u[1] / n, u[2] / n];
  // Clockwise from outside: so z = u/v runs on this sphere.
  const y = cross(x, p);
  const phase = (s.phase * Math.PI) / 180;
  for (let k = 0; k < 40; k++) {
    const now = valuesAt(fibration(F, G, s.share, phase), pair(p));
    const [f, g] = [now.f, now.g].map(([a, b]) => [Math.hypot(a, b), Math.atan2(b, a)]);
    const real = Math.log((4 * f[0] ** 3) / (27 * g[0] ** 2));
    const turn = 3 * f[1] - 2 * g[1] - Math.PI;
    const imaginary = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.hypot(real, imaginary) < 1e-10) break;
    const seen = [...F, ...G].map((q, i) => {
      // ξ = tan(half the angle) towards q; a step on the sphere is a step of ξ by half its length times 1 + |ξ|².
      const h = 1 + dot(q, p);
      const [a, b] = [dot(q, x) / h, dot(q, y) / h];
      const m = a * a + b * b;
      const c = ((i < F.length ? 3 : -2) * (1 + m)) / (2 * m);
      return { a, b, m, slope: [c * a, -c * b] };
    });
    const all = seen.reduce((t, { slope }) => t + slope[0] ** 2 + slope[1] ** 2, 0);
    // No zero goes by more than half of its distance from p: further on the slope misleads.
    const size = Math.hypot(real, imaginary);
    const most = Math.min(
      ...seen.map(({ m, slope }) => Math.sqrt(m) / (Math.hypot(...slope) * (1 + m))),
    );
    const part = Math.min(1 / all, most / size);
    const moved = seen.map(({ a, b, m, slope }): Vec => {
      const da = (-(real * slope[0] + imaginary * slope[1]) * part * (1 + m)) / 2;
      const db = ((real * slope[1] - imaginary * slope[0]) * part * (1 + m)) / 2;
      const [c, d] = [a + da, b + db];
      const w = c * c + d * d;
      return [0, 1, 2].map(
        (k) => ((1 - w) * p[k] + 2 * c * x[k] + 2 * d * y[k]) / (1 + w),
      ) as unknown as Vec;
    });
    [F, G] = [moved.slice(0, F.length), moved.slice(F.length)];
  }
  return [F, G];
}
