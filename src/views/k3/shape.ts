import type { Metric, Quartic } from './metric';
import { Real } from './real';
import { gradient, height, reach, type Mesh } from './surface';

export interface Shaped {
  /** Gauss curvature at every corner of the mesh. */
  curvature: Float32Array;
  /** The area of the surface in the metric, and the integral of its curvature. */
  area: number;
  bend: number;
}
/** The curvature on the whole surface: the symmetry of the quartic leaves one 48th of it to compute. */
export function shaped(q: Quartic, metric: Metric, { places, index, like }: Mesh): Shaped {
  const N = like.length;
  const curvature = new Float32Array(N);
  const spread = new Float64Array(N);
  const here = new Real(q, metric);
  for (let v = 0; v < N; v++) {
    const first = like[v];
    if (first === v) {
      const p = [places[3 * v], places[3 * v + 1], places[3 * v + 2]];
      const { g, tied } = here.at(p, true);
      // The area in the metric over that in space: √det g dx dy, and dx dy = |n_z| dA.
      const n = gradient(q, p[0], p[1], p[2]);
      const lean = Math.abs(n[tied]) / Math.hypot(...n);
      curvature[v] = here.curvature;
      spread[v] = Math.sqrt(g[0] * g[2] - g[1] * g[1]) * lean;
    } else {
      curvature[v] = curvature[first];
      spread[v] = spread[first];
    }
  }
  let [area, bend] = [0, 0];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const [i, j, k] = [3 * a, 3 * b, 3 * c];
    const [ux, uy, uz] = [places[j] - places[i], places[j + 1] - places[i + 1], places[j + 2] - places[i + 2]]; // prettier-ignore
    const [wx, wy, wz] = [places[k] - places[i], places[k + 1] - places[i + 1], places[k + 2] - places[i + 2]]; // prettier-ignore
    const flat = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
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
  const here = new Real(q, metric);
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
    /** −Γ(u, u), with Γ from the derivatives of g alone, as on every Kähler manifold. */
    const pull = (y: number[], u: number[]) => {
      const { g, slope: d } = here.at(lift(y), false, tied);
      const [aa, ac, cc] = [u[0] * u[0], 2 * u[0] * u[1], u[1] * u[1]];
      const f1 = d[0] * aa + d[2] * ac + d[4] * cc;
      const f2 = d[1] * aa + d[3] * ac + d[5] * cc;
      const det = g[0] * g[2] - g[1] * g[1];
      return [-(g[2] * f1 - g[1] * f2) / det, -(g[0] * f2 - g[1] * f1) / det];
    };
    const y = [x[i], x[j]];
    let u = [v[i], v[j]];
    // Of length 1: only the step changes that.
    const { g } = here.at(lift(y), false, tied);
    const speed = Math.sqrt(g[0] * u[0] ** 2 + 2 * g[1] * u[0] * u[1] + g[2] * u[1] ** 2);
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
