import { basisOf, chartAt, jets, JET, type Metric, type Quartic } from './metric';

type C = [number, number];
const add = (...l: C[]): C => l.reduce((s, x) => [s[0] + x[0], s[1] + x[1]], [0, 0] as C);
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const neg = (a: C): C => [-a[0], -a[1]];
const bar = (a: C): C => [a[0], -a[1]];
/** Where the second derivatives by a and b stand among the six: value, 1, 2, 11, 12, 22. */
const TWO = [[3, 4], [4, 5]] as const; // prettier-ignore

export interface Local {
  /** The point, with its largest entry (or w, on the real surface) equal to 1. */
  z: Float64Array;
  free: readonly [number, number];
  tied: number;
  /** g with a lower and a barred lower index, in the two free coordinates. */
  g: C[][];
  /** Its inverse, g^{b̄ a} as [a][b]. */
  inverse: C[][];
  /** ∂_a g_{c b̄}, as [a][c][b]. */
  slope: C[][][];
  /** R_{a b̄ c d̄}, if wanted. */
  riemann?: C[][][][];
}

/** The metric at a point, with its first and, if wanted, its second derivatives, all in closed form. */
export function localAt(
  q: Quartic,
  metric: Metric,
  at: ArrayLike<number>,
  real: boolean,
  full: boolean,
  tie = -1,
): Local {
  const { k, c } = metric;
  const basis = basisOf(k);
  const z = Float64Array.from(at);
  const chart = chartAt(q, z, real, tie);
  const J = jets(q, basis, z, chart, true);
  // p by six derivatives in z and six in z̄.
  const re = new Float64Array(36);
  const im = new Float64Array(36);
  const { i: is, j: js, form } = basis.pairs;
  for (let n = 0; n < is.length; n++) {
    const [i, j] = [JET * is[n], JET * js[n]];
    const w = i === j ? c[form[n]] / 2 : c[form[n]];
    for (let A = 0; A < 6; A++)
      for (let B = A; B < 6; B++) {
        const [x, y, u, v] = [J[i + 2 * A], J[i + 2 * A + 1], J[j + 2 * B], J[j + 2 * B + 1]];
        const [X, Y, U, V] = [J[j + 2 * A], J[j + 2 * A + 1], J[i + 2 * B], J[i + 2 * B + 1]];
        re[6 * A + B] += w * (x * u + y * v + X * U + Y * V);
        im[6 * A + B] += w * (y * u - x * v + Y * U - X * V);
      }
  }
  const p0 = re[0];
  const p = (A: number, B: number): C =>
    A <= B ? [re[6 * A + B] / p0, im[6 * A + B] / p0] : [re[6 * B + A] / p0, -im[6 * B + A] / p0];
  // The derivatives of ln p are the cumulants of those of p.
  const two = [0, 1];
  const l1 = two.map((a) => p(a + 1, 0));
  const l2 = two.map((a) => two.map((b) => add(p(TWO[a][b], 0), neg(mul(l1[a], l1[b])))));
  const m = two.map((a) => two.map((b) => add(p(a + 1, b + 1), neg(mul(l1[a], bar(l1[b]))))));
  /** Two derivatives in z, by a and c, and one in z̄, by b. */
  const m21 = two.map((a) => two.map((e) => two.map((b) => add(p(TWO[a][e], b + 1), neg(mul(l2[a][e], bar(l1[b]))), neg(mul(m[a][b], l1[e])), neg(mul(m[e][b], l1[a])), neg(mul(mul(l1[a], l1[e]), bar(l1[b]))))))); // prettier-ignore
  const scale = (x: C): C => [x[0] / k, x[1] / k];
  const g = m.map((r) => r.map(scale));
  const det = g[0][0][0] * g[1][1][0] - g[0][1][0] ** 2 - g[0][1][1] ** 2;
  const by = (x: C): C => [x[0] / det, x[1] / det];
  // g^{b̄ a} with g_{a b̄} g^{b̄ c} = δ: the transposed inverse, as [c][b].
  const inverse = [
    [by(g[1][1]), by(neg(g[1][0]))],
    [by(neg(g[0][1])), by(g[0][0])],
  ];
  const slope = m21.map((r) => r.map((x) => x.map(scale)));
  const local: Local = { z, free: chart.free, tied: chart.tied, g, inverse, slope };
  if (!full) return local;
  const four = (a: number, c: number, b: number, d: number): C => {
    const [A, B] = [TWO[a][c], TWO[b][d]];
    const [a1, c1, b1, d1] = [l1[a], l1[c], bar(l1[b]), bar(l1[d])];
    const products = [
      mul(m21[a][c][b], d1),
      mul(m21[a][c][d], b1),
      mul(bar(m21[b][d][a]), c1),
      mul(bar(m21[b][d][c]), a1),
      mul(l2[a][c], bar(l2[b][d])),
      mul(m[a][b], m[c][d]),
      mul(m[a][d], m[c][b]),
      mul(l2[a][c], mul(b1, d1)),
      mul(bar(l2[b][d]), mul(a1, c1)),
      mul(m[a][b], mul(c1, d1)),
      mul(m[a][d], mul(c1, b1)),
      mul(m[c][b], mul(a1, d1)),
      mul(m[c][d], mul(a1, b1)),
      mul(mul(a1, c1), mul(b1, d1)),
    ];
    return add(p(A, B), neg(add(...products)));
  };
  // R_{a b̄ c d̄} = −∂_c ∂̄_d g_{a b̄} + g^{f̄ e} ∂_c g_{a f̄} ∂̄_d g_{e b̄}.
  local.riemann = two.map((a) =>
    two.map((b) =>
      two.map((c) =>
        two.map((d) => {
          const own = neg(scale(four(a, c, b, d)));
          const rest = two.flatMap((e) =>
            two.map((f) => mul(inverse[e][f], mul(slope[c][a][f], bar(slope[d][b][e])))),
          );
          return add(own, ...rest);
        }),
      ),
    ),
  );
  return local;
}

/** Σ |R|² in a frame of length 1: over the whole surface its mean is the Euler number, 24. */
export function square({ g, riemann }: Local): number {
  // e₁ = ∂₁/√g₁₁, and e₂ from ∂₂ less its part along it.
  const n = 1 / Math.sqrt(g[0][0][0]);
  const part: C = [-g[1][0][0] / g[0][0][0], -g[1][0][1] / g[0][0][0]];
  const rest = g[1][1][0] - (g[0][1][0] ** 2 + g[0][1][1] ** 2) / g[0][0][0];
  const m = 1 / Math.sqrt(rest);
  const e: C[][] = [
    [[n, 0], [0, 0]],
    [[part[0] * m, part[1] * m], [m, 0]],
  ]; // prettier-ignore
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    const [a, b, c, d] = [i & 1, (i >> 1) & 1, (i >> 2) & 1, (i >> 3) & 1];
    let r: C = [0, 0];
    for (let j = 0; j < 16; j++) {
      const [w, x, y, z] = [j & 1, (j >> 1) & 1, (j >> 2) & 1, (j >> 3) & 1];
      r = add(r, mul(mul(mul(e[a][w], bar(e[b][x])), mul(e[c][y], bar(e[d][z]))), riemann![w][x][y][z])); // prettier-ignore
    }
    sum += r[0] ** 2 + r[1] ** 2;
  }
  return sum;
}
/**
 * The Gauss curvature of the real surface with ds² = g_{ab} dx^a dx^b. It is totally geodesic, being where complex
 * conjugation moves nothing, and so this is a sectional curvature of the whole K3.
 */
export function gauss({ g, riemann }: Local): number {
  const det = g[0][0][0] * g[1][1][0] - g[0][1][0] ** 2;
  return (riemann![0][1][1][0][0] - riemann![0][1][0][1][0]) / det;
}
