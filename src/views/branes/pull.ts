import { angles, distance, fibration, pair, placesOf, valuesAt, type Vec } from './fibre';

interface Known {
  f: readonly number[];
  g: readonly number[];
  share: number;
  phase: number;
}
type Zeros = readonly [Vec[], Vec[]];
/** What the residue has fallen by, over what the slopes promised: for its size and for its phase. */
type Gain = [number, number];

/** How well a brane lies under the hand on the way there, and at its end. */
const [NEAR, EXACT] = [1e-5, 1e-10];
const ROUNDS = 12;

/**
 * A brane drawn from the place `from` to `to`: the least change of the zeros of f and g with which 4f³ + 27g² vanishes there, found in small steps on the way.
 * The logarithm of 4f³/27g² must become iπ. A zero of f at the angle θ from p changes it by 3/2 cot(θ/2) for each unit of its way,
 * one of g by −cot(θ/2), as f and g go as the sines of θ/2. Newton's method on this one equation, by the shortest
 * step each time; what f and g lose by their normalisation is learnt from the steps before.
 */
export function drawn(
  s: Known,
  from: Vec,
  to: Vec,
): { f: readonly number[]; g: readonly number[] } {
  let zeros: Zeros = [placesOf(s.f), placesOf(s.g)];
  const gain: Gain = [1, 1];
  const steps = Math.ceil(distance(from, to) / 0.02);
  for (let k = 1; k <= steps; k++) {
    const x = from.map((v, a) => v + ((to[a] - v) * k) / steps);
    const n = Math.hypot(...x);
    // Straight through the middle of the sphere there is no way.
    if (n < 1e-6) continue;
    zeros = stepped(zeros, [x[0] / n, x[1] / n, x[2] / n], s, gain, k < steps ? NEAR : EXACT);
  }
  return { f: zeros[0].flatMap(angles), g: zeros[1].flatMap(angles) };
}

/** The size and the phase that 4f³/27g² has at p and should not have there. */
function residue([F, G]: Zeros, p: Vec, s: Known): [number, number] {
  const now = valuesAt(fibration(F, G, s.share, (s.phase * Math.PI) / 180), pair(p));
  const [f, g] = [now.f, now.g].map(([a, b]) => [Math.hypot(a, b), Math.atan2(b, a)]);
  const turn = 3 * f[1] - 2 * g[1] - Math.PI;
  return [Math.log((4 * f[0] ** 3) / (27 * g[0] ** 2)), Math.atan2(Math.sin(turn), Math.cos(turn))];
}

function stepped(zeros: Zeros, p: Vec, s: Known, gain: Gain, good: number): Zeros {
  // Two directions along the sphere at p.
  const e = ((): Vec => (Math.abs(p[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))();
  const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; // prettier-ignore
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const u = cross(e, p);
  const n = Math.hypot(...u);
  const x: Vec = [u[0] / n, u[1] / n, u[2] / n];
  // Clockwise from outside: so z = u/v runs on this sphere.
  const y = cross(x, p);
  const count = zeros[0].length;
  let off = residue(zeros, p, s);
  for (let k = 0; k < ROUNDS && Math.hypot(...off) > good; k++) {
    const seen = zeros.flat().map((q, i) => {
      const [a, b] = [dot(q, x), dot(q, y)];
      // 1 − cos θ, without the loss of digits that this difference has.
      const less = q.reduce((t, v, c) => t + (v - p[c]) ** 2, 0) / 2;
      const c = (i < count ? 1.5 : -1) / less;
      // The same two directions at q: turned there from p by the shortest way.
      const h = 2 - less;
      const along = (d: Vec, part: number): Vec => (h < 1e-9 ? d : [0, 1, 2].map((c) => d[c] - (part / h) * (p[c] + q[c])) as unknown as Vec); // prettier-ignore
      const slope = [c * a, -c * b];
      return { q, slope, axes: [along(x, a), along(y, b)], most: Math.sqrt(less / 2) / Math.hypot(...slope) }; // prettier-ignore
    });
    const all = seen.reduce((t, { slope }) => t + slope[0] ** 2 + slope[1] ** 2, 0);
    const [real, imaginary] = [off[0] * gain[0], off[1] * gain[1]];
    // No zero goes by more than half of its distance from p: further on the slope misleads.
    const most = Math.min(...seen.map((z) => z.most)) / Math.hypot(real, imaginary);
    const part = Math.min(1 / all, most);
    const moved = seen.map(({ q, slope, axes }): Vec => {
      const da = -(real * slope[0] + imaginary * slope[1]) * part;
      const db = (real * slope[1] - imaginary * slope[0]) * part;
      const to = q.map((v, c) => v + da * axes[0][c] + db * axes[1][c]);
      const size = Math.hypot(...to);
      return [to[0] / size, to[1] / size, to[2] / size];
    });
    const next: Zeros = [moved.slice(0, count), moved.slice(count)];
    const then = residue(next, p, s);
    // A zero exactly here or there: this place is passed over.
    if (!then.every(Number.isFinite)) return zeros;
    for (const i of [0, 1]) {
      const share = (off[i] - then[i]) / (off[i] * part * all);
      if (Math.abs(off[i]) > 1e-9 && share > 0.2 && share < 5) gain[i] = Math.min(4, Math.max(0.25, gain[i] / share)); // prettier-ignore
    }
    [zeros, off] = [next, then];
  }
  return zeros;
}
