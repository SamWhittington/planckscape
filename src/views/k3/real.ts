import { basisOf, type Basis, type Metric, type Quartic } from './metric';
import { gradient } from './surface';

/** Value, two first and three second derivatives along the surface: 1, 2, 11, 12, 22. */
const JET = 6;

/**
 * The metric on the real surface, as curvature.ts has it on the whole K3, but many times as fast: at a real point all
 * derivatives of the forms are real numbers. So it can be found anew at every corner in every frame.
 */
export class Real {
  /** Which coordinates run freely, and which follows from the quartic. */
  free = [0, 1];
  tied = 2;
  /** g₁₁, g₁₂, g₂₂ in the free coordinates. */
  readonly g = new Float64Array(3);
  /** ∂ₐ g_{cb} by 11, 12 and 22 for a and c, and then by b. */
  readonly slope = new Float64Array(6);
  /** The Gauss curvature. */
  curvature = 0;
  private readonly basis: Basis;
  private readonly jets: Float64Array;
  private readonly sums: Float64Array;
  private readonly p = new Float64Array(JET * JET);
  private readonly powers: Float64Array;

  constructor(
    private readonly q: Quartic,
    private readonly metric: Metric,
  ) {
    this.basis = basisOf(metric.k);
    this.jets = new Float64Array(JET * this.basis.monomials);
    this.sums = new Float64Array(JET * this.basis.monomials);
    this.powers = new Float64Array(9 * (metric.k + 1));
  }

  /** Moves to a point of the surface; with `full` the curvature there is found too. */
  at(x: readonly number[], full: boolean, tie = -1): this {
    this.differentiate(x, tie);
    this.add(full);
    const { p, g, slope } = this;
    const { k } = this.metric;
    const one = 1 / p[0];
    // Derivatives of ln p are the cumulants of those of p. First those in z alone, then with one and two in z̄.
    const [l1, l2] = [p[JET] * one, p[2 * JET] * one];
    const l = [p[3 * JET] * one - l1 * l1, p[4 * JET] * one - l1 * l2, p[5 * JET] * one - l2 * l2];
    const m11 = p[JET + 1] * one - l1 * l1;
    const m12 = p[2 * JET + 1] * one - l1 * l2;
    const m22 = p[2 * JET + 2] * one - l2 * l2;
    /** Two derivatives in z, as the number `two`, one in z̄. */
    const three = (
      two: number,
      by: number,
      a: number,
      c: number,
      ma: number,
      mc: number,
      b: number,
    ) => p[(3 + two) * JET + by] * one - l[two] * b - ma * c - mc * a - a * c * b;
    const s0 = three(0, 1, l1, l1, m11, m11, l1);
    const s1 = three(0, 2, l1, l1, m12, m12, l2);
    const s2 = three(1, 1, l1, l2, m11, m12, l1);
    const s3 = three(1, 2, l1, l2, m12, m22, l2);
    const s4 = three(2, 1, l2, l2, m12, m12, l1);
    const s5 = three(2, 2, l2, l2, m22, m22, l2);
    g[0] = m11 / k;
    g[1] = m12 / k;
    g[2] = m22 / k;
    slope[0] = s0 / k;
    slope[1] = s1 / k;
    slope[2] = s2 / k;
    slope[3] = s3 / k;
    slope[4] = s4 / k;
    slope[5] = s5 / k;
    if (!full) return this;
    // Two derivatives in z and two in z̄: 12 by 12, and 11 by 22.
    const mixed = p[4 * JET + 4] * one - (
      2 * (s2 * l2 + s3 * l1) + l[1] * l[1] + m12 * m12 + m11 * m22 +
      2 * l[1] * l1 * l2 + m12 * l2 * l1 + m11 * l2 * l2 + m22 * l1 * l1 + m12 * l1 * l2 + l1 * l1 * l2 * l2
    ); // prettier-ignore
    const pure = p[3 * JET + 5] * one - (
      2 * (s1 * l2 + s4 * l1) + l[0] * l[2] + 2 * m12 * m12 +
      l[0] * l2 * l2 + l[2] * l1 * l1 + 4 * m12 * l1 * l2 + l1 * l1 * l2 * l2
    ); // prettier-ignore
    const det = g[0] * g[2] - g[1] * g[1];
    /** g^{fe} u_f v_e. */
    const along = (u1: number, u2: number, v1: number, v2: number) =>
      (g[2] * u1 * v1 - g[1] * (u1 * v2 + u2 * v1) + g[0] * u2 * v2) / det;
    const first = -mixed / k + along(slope[2], slope[3], slope[2], slope[3]);
    const second = -pure / k + along(slope[0], slope[1], slope[4], slope[5]);
    this.curvature = (first - second) / det;
    return this;
  }

  /** All monomials at a point, with their derivatives along the surface. */
  private differentiate(x: readonly number[], tie: number): void {
    const { q, powers: P, basis, jets } = this;
    const h = gradient(q, x[0], x[1], x[2]);
    let tied = tie;
    if (tied < 0) {
      tied = Math.abs(h[1]) > Math.abs(h[0]) ? 1 : 0;
      if (Math.abs(h[2]) > Math.abs(h[tied])) tied = 2;
    }
    const [s, t] = tied === 0 ? [1, 2] : tied === 1 ? [0, 2] : [0, 1];
    if (tied !== this.tied || this.free[0] !== s || this.free[1] !== t) this.free = [s, t];
    this.tied = tied;
    const all = x[0] * x[0] + x[1] * x[1] + x[2] * x[2];
    const own = (v: number) => 12 * x[v] * x[v] + 2 * q.a * (all - x[v] * x[v]) + 2 * q.b;
    const both = (u: number, v: number) => 4 * q.a * x[u] * x[v];
    const over = -1 / h[tied];
    const [y1, y2] = [h[s] * over, h[t] * over];
    const [st, tt, hh] = [both(s, tied), both(t, tied), own(tied)];
    const y11 = (own(s) + 2 * st * y1 + hh * y1 * y1) * over;
    const y12 = (both(s, t) + st * y2 + tt * y1 + hh * y1 * y2) * over;
    const y22 = (own(t) + 2 * tt * y2 + hh * y2 * y2) * over;
    // Powers of each coordinate with two derivatives.
    const { k, monomials, powers } = basis;
    for (let v = 0; v < 3; v++)
      for (let e = 0, z = 1; e <= k; e++, z *= x[v]) {
        const at = 3 * (v * (k + 1) + e);
        P[at] = z;
        P[at + 1] = e > 0 ? e * P[at - 3] : 0;
        P[at + 2] = e > 1 ? e * (e - 1) * P[at - 6] : 0;
      }
    for (let m = 0, at = 0; m < monomials; m++, at += JET) {
      const A = 3 * (s * (k + 1) + powers[4 * m + s]);
      const B = 3 * (t * (k + 1) + powers[4 * m + t]);
      const T = 3 * (tied * (k + 1) + powers[4 * m + tied]);
      const ab = P[A] * P[B];
      const [a1, b1] = [P[A + 1] * P[B], P[A] * P[B + 1]];
      const [z0, z1, z2] = [P[T], P[T + 1], P[T + 2]];
      jets[at] = ab * z0;
      jets[at + 1] = a1 * z0 + ab * z1 * y1;
      jets[at + 2] = b1 * z0 + ab * z1 * y2;
      jets[at + 3] = P[A + 2] * P[B] * z0 + 2 * a1 * z1 * y1 + ab * (z2 * y1 * y1 + z1 * y11);
      jets[at + 4] = P[A + 1] * P[B + 1] * z0 + z1 * (a1 * y2 + b1 * y1) + ab * (z2 * y1 * y2 + z1 * y12); // prettier-ignore
      jets[at + 5] = P[A] * P[B + 2] * z0 + 2 * b1 * z1 * y2 + ab * (z2 * y2 * y2 + z1 * y22);
    }
  }

  /** p by derivatives in z and in z̄: Σ c J J̄ over the pairs of monomials. */
  private add(full: boolean): void {
    const { basis, jets: J, sums: S, p } = this;
    const { c } = this.metric;
    const { i: is, j: js, form } = basis.pairs;
    const last = full ? JET : 3;
    S.fill(0);
    for (let n = 0; n < is.length; n++) {
      const [i, j, w] = [JET * is[n], JET * js[n], c[form[n]]];
      for (let B = 0; B < last; B++) {
        S[i + B] += w * J[j + B];
        if (i !== j) S[j + B] += w * J[i + B];
      }
    }
    p.fill(0);
    for (let m = 0; m < J.length; m += JET)
      for (let A = 0; A < JET; A++)
        for (let B = 0; B < last; B++) p[JET * A + B] += J[m + A] * S[m + B];
  }
}
