import { gauss, localAt } from './curvature';
import type { Metric, Quartic } from './metric';
import { gradient, height, reach, type Mesh } from './surface';

export interface Shaped {
  /** Gauss curvature at every corner of the mesh. */
  curvature: Float32Array;
  /** The area of the surface in the metric, and the integral of its curvature. */
  area: number;
  bend: number;
}
/** The curvature on the whole surface: the symmetry of the quartic leaves one 48th of it to compute. */
export function shaped(q: Quartic, metric: Metric, { places, index }: Mesh): Shaped {
  const N = places.length / 3;
  const curvature = new Float32Array(N);
  const spread = new Float64Array(N);
  const known = new Map<string, [number, number]>();
  for (let v = 0; v < N; v++) {
    const p = [0, 1, 2].map((k) => Math.abs(places[3 * v + k])).sort((x, y) => x - y);
    const key = p.map((x) => x.toFixed(7)).join();
    let here = known.get(key);
    if (!here) {
      const local = localAt(q, metric, [p[0], 0, p[1], 0, p[2], 0, 1, 0], true, true);
      const { g, tied } = local;
      // The area in the metric over that in space: √det g dx dy, and dx dy = |n_z| dA.
      const n = gradient(q, p[0], p[1], p[2]);
      const lean = Math.abs(n[tied]) / Math.hypot(...n);
      const det = g[0][0][0] * g[1][1][0] - g[0][1][0] ** 2;
      here = [gauss(local), Math.sqrt(det) * lean];
      known.set(key, here);
    }
    [curvature[v], spread[v]] = here;
  }
  let [area, bend] = [0, 0];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = index.subarray(t, t + 3);
    const u = [0, 1, 2].map((k) => places[3 * b + k] - places[3 * a + k]);
    const w = [0, 1, 2].map((k) => places[3 * c + k] - places[3 * a + k]);
    const flat = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; // prettier-ignore
    area += (flat * (spread[a] + spread[b] + spread[c])) / 3;
    bend += (flat * (spread[a] * curvature[a] + spread[b] * curvature[b] + spread[c] * curvature[c])) / 3; // prettier-ignore
  }
  return { curvature, area, bend };
}

/**
 * A geodesic of the surface, and so of the whole K3: from a point, along a tangent, for a length (Runge, Kutta). Where
 * the fit is no metric, as it can be near a node, the line ends.
 */
export function geodesic(
  q: Quartic,
  metric: Metric,
  from: readonly number[],
  along: readonly number[],
  length: number,
  step = 0.02,
): Float64Array {
  const x = [...from];
  const v = [...along];
  const out = [...x];
  const wide = reach(q);
  for (let k = Math.round(length / step); k > 0; k--) {
    // Two coordinates run freely; the third follows from the quartic, where it is steepest.
    const slope = gradient(q, x[0], x[1], x[2]);
    const tied = slope.reduce((m, y, i) => (Math.abs(y) > Math.abs(slope[m]) ? i : m), 0);
    const [i, j] = [0, 1, 2].filter((i) => i !== tied);
    const lift = ([y, z]: number[]) => {
      const p = [...x];
      [p[i], p[j]] = [y, z];
      for (let r = 0; r < 9; r++) p[tied] -= height(q, p[0], p[1], p[2]) / gradient(q, p[0], p[1], p[2])[tied]; // prettier-ignore
      return p;
    };
    const local = (y: number[]) => {
      const [a, b, c] = lift(y);
      return localAt(q, metric, [a, 0, b, 0, c, 0, 1, 0], true, false, tied);
    };
    /** −Γ(u, u), with Γ from the derivatives of g alone, as on every Kähler manifold. */
    const pull = (y: number[], u: number[]) => {
      const { inverse, slope: d } = local(y);
      const force = [0, 1].map((b) =>
        [0, 1].reduce((s, a) => s + [0, 1].reduce((t, c) => t + d[a][c][b][0] * u[a] * u[c], 0), 0),
      );
      return [0, 1].map((e) => -inverse[e][0][0] * force[0] - inverse[e][1][0] * force[1]);
    };
    const y = [x[i], x[j]];
    let u = [v[i], v[j]];
    // Of length 1: only the step changes that.
    const { g } = local(y);
    const speed = Math.sqrt(
      g[0][0][0] * u[0] ** 2 + 2 * g[0][1][0] * u[0] * u[1] + g[1][1][0] * u[1] ** 2,
    );
    u = u.map((w) => w / speed);
    const go = (a: number[], b: number[], t: number) => a.map((z, n) => z + t * b[n]);
    const a1 = pull(y, u);
    const [u2, y2] = [go(u, a1, step / 2), go(y, u, step / 2)];
    const a2 = pull(y2, u2);
    const [u3, y3] = [go(u, a2, step / 2), go(y, u2, step / 2)];
    const a3 = pull(y3, u3);
    const [u4, y4] = [go(u, a3, step), go(y, u3, step)];
    const a4 = pull(y4, u4);
    const mean = (a: number[], b: number[], c: number[], d: number[]) => a.map((z, n) => (z + 2 * b[n] + 2 * c[n] + d[n]) / 6); // prettier-ignore
    const next = lift(go(y, mean(u, u2, u3, u4), step));
    const stays = Math.hypot(...next.map((w, i) => w - x[i])) < 0.25 * wide;
    if (!stays || Math.abs(height(q, next[0], next[1], next[2])) > 1e-6 * (1 + wide ** 4)) break;
    x.splice(0, 3, ...next);
    const w = go(u, mean(a1, a2, a3, a4), step);
    const n = gradient(q, x[0], x[1], x[2]);
    [v[i], v[j], v[tied]] = [w[0], w[1], -(n[i] * w[0] + n[j] * w[1]) / n[tied]];
    out.push(...x);
  }
  return Float64Array.from(out);
}
