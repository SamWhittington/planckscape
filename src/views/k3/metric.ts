/**
 * The Ricci-flat metric of a quartic K3 surface as an algebraic metric: K = (1/k) ln p with p = Σ c_I I(z, z̄),
 * where the I are the real forms of degree (k, k) with the symmetry of the quartic (Donaldson math/0512625). It is
 * Ricci-flat where η = det g / |Ω|² is constant; the c_I are found by least squares for that (Headrick and Nassar
 * 0908.2635).
 */

/** x⁴ + y⁴ + z⁴ + a (x²y² + y²z² + z²x²) + b (x² + y² + z²) w² + c w⁴ = 0. */
export interface Quartic {
  a: number;
  b: number;
  c: number;
}

/** Forms of one degree, and which monomials go into each: pairs of monomials i ≤ j, and the form that they belong to. */
export interface Basis {
  k: number;
  /** Exponents, four for each monomial. */
  powers: Uint8Array;
  monomials: number;
  pairs: { i: Uint16Array; j: Uint16Array; form: Uint16Array };
  forms: number;
}
const bases = new Map<number, Basis>();
/** w⁴ is left out: the quartic turns it into the others, and what remains is independent on it. */
export function basisOf(k: number): Basis {
  const old = bases.get(k);
  if (old) return old;
  const list: number[][] = [];
  for (let x = 0; x <= k; x++)
    for (let y = 0; x + y <= k; y++)
      for (let z = 0; x + y + z <= k; z++)
        if (k - x - y - z < 4) list.push([x, y, z, k - x - y - z]);
  const at = new Map(list.map((m, i) => [m.join(), i]));
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; // prettier-ignore
  const forms = new Map<number, number>();
  const [is, js, form]: number[][] = [[], [], []];
  const N = list.length;
  list.forEach((m, i) => {
    for (let j = i; j < N; j++) {
      const n = list[j];
      // Even in every variable, the same in x, y and z, and real.
      if (m.some((e, v) => (e + n[v]) % 2)) continue;
      const least = Math.min(
        ...orders.map((o) => {
          const [p, q] = [m, n].map((e) => at.get([...o.map((v) => e[v]), e[3]].join())!);
          return Math.min(p, q) * N + Math.max(p, q);
        }),
      );
      if (!forms.has(least)) forms.set(least, forms.size);
      is.push(i);
      js.push(j);
      form.push(forms.get(least)!);
    }
  });
  const basis = {
    k,
    powers: Uint8Array.from(list.flat()),
    monomials: N,
    pairs: { i: Uint16Array.from(is), j: Uint16Array.from(js), form: Uint16Array.from(form) },
    forms: forms.size,
  };
  bases.set(k, basis);
  return basis;
}

/** The quartic, its gradient (4) and second derivatives (4 × 4) at a complex point, as pairs of numbers. */
function derivatives({ a, b, c }: Quartic, z: ArrayLike<number>) {
  const s = [0, 1, 2, 3].map((v) => [
    z[2 * v] ** 2 - z[2 * v + 1] ** 2,
    2 * z[2 * v] * z[2 * v + 1],
  ]);
  const form = [
    [1, a / 2, a / 2, b / 2],
    [a / 2, 1, a / 2, b / 2],
    [a / 2, a / 2, 1, b / 2],
    [b / 2, b / 2, b / 2, c],
  ];
  // P = sᵀ F s with s = z²: P_v = 4 z_v (F s)_v and P_uv = 8 z_u z_v F_uv + 4 δ_uv (F s)_v.
  const f = form.map((row) => [0, 1].map((p) => row.reduce((t, x, v) => t + x * s[v][p], 0)));
  const value = [0, 1].map((p) =>
    p === 0
      ? s.reduce((t, x, v) => t + x[0] * f[v][0] - x[1] * f[v][1], 0)
      : s.reduce((t, x, v) => t + x[0] * f[v][1] + x[1] * f[v][0], 0),
  );
  const slope = f.map((x, v) => [
    4 * (z[2 * v] * x[0] - z[2 * v + 1] * x[1]),
    4 * (z[2 * v] * x[1] + z[2 * v + 1] * x[0]),
  ]);
  const second = (u: number, v: number): [number, number] => {
    const [x, y] = [z[2 * u] * z[2 * v] - z[2 * u + 1] * z[2 * v + 1], z[2 * u] * z[2 * v + 1] + z[2 * u + 1] * z[2 * v]]; // prettier-ignore
    const e = 8 * form[u][v];
    return u === v ? [e * x + 4 * f[u][0], e * y + 4 * f[u][1]] : [e * x, e * y];
  };
  return { value, slope, second };
}

/** Which coordinate is 1 at a point, which two run freely, and which follows from the quartic. */
interface Chart {
  one: number;
  free: [number, number];
  tied: number;
}
/** Derivatives of all monomials along the surface: value, two first and three second ones (11, 12, 22), as pairs. */
export const JET = 12;
export function jets(
  q: Quartic,
  basis: Basis,
  z: Float64Array,
  chart: Chart,
  second: boolean,
): Float64Array {
  const { slope, second: h } = derivatives(q, z);
  const { free, tied } = chart;
  const over = ([x, y]: number[]) => {
    const [u, v] = slope[tied];
    const n = u * u + v * v;
    return [-(x * u + y * v) / n, -(y * u - x * v) / n];
  };
  const times = (a: number[], b: number[]) => [
    a[0] * b[0] - a[1] * b[1],
    a[0] * b[1] + a[1] * b[0],
  ];
  const plus = (...l: number[][]) => l.reduce((s, x) => [s[0] + x[0], s[1] + x[1]]);
  const y1 = free.map((v) => over(slope[v]));
  const y2 = second
    ? ([[0, 0], [0, 1], [1, 1]] as const).map(([a, b]) =>
        over(plus(h(free[a], free[b]), times(h(free[a], tied), y1[b]), times(h(free[b], tied), y1[a]), times(h(tied, tied), times(y1[a], y1[b])))),
      )
    : []; // prettier-ignore
  // Powers of each variable with their derivatives by that variable.
  const { k, monomials, powers } = basis;
  const table = new Float64Array(4 * 6 * (k + 1));
  for (let v = 0; v < 4; v++)
    for (let e = 0, x = 1, y = 0; e <= k; e++) {
      const at = 6 * (v * (k + 1) + e);
      table[at] = x;
      table[at + 1] = y;
      if (e > 0) {
        table[at + 2] = e * table[at - 6];
        table[at + 3] = e * table[at - 5];
      }
      if (e > 1) {
        table[at + 4] = e * (e - 1) * table[at - 12];
        table[at + 5] = e * (e - 1) * table[at - 11];
      }
      [x, y] = [x * z[2 * v] - y * z[2 * v + 1], x * z[2 * v + 1] + y * z[2 * v]];
    }
  const out = new Float64Array(JET * monomials);
  const [s1, s2] = free;
  for (let m = 0; m < monomials; m++) {
    const f = (v: number) => 6 * (v * (k + 1) + powers[4 * m + v]);
    const [A, B, T] = [f(s1), f(s2), f(tied)];
    const t = (at: number, d: number) => [table[at + 2 * d], table[at + 2 * d + 1]];
    const [a0, a1, b0, b1, t0, t1] = [t(A, 0), t(A, 1), t(B, 0), t(B, 1), t(T, 0), t(T, 1)];
    const ab = times(a0, b0);
    const [m1, m2, mt] = [times(times(a1, b0), t0), times(times(a0, b1), t0), times(ab, t1)];
    const at = JET * m;
    out.set(times(ab, t0), at);
    out.set(plus(m1, times(mt, y1[0])), at + 2);
    out.set(plus(m2, times(mt, y1[1])), at + 4);
    if (!second) continue;
    const [a2, b2, t2] = [t(A, 2), t(B, 2), t(T, 2)];
    const [m1t, m2t, mtt] = [times(times(a1, b0), t1), times(times(a0, b1), t1), times(ab, t2)];
    const full = (own: number[], u: number[], v: number[], a: number, b: number, c: number) =>
      plus(
        own,
        times(u, y1[b]),
        times(v, y1[a]),
        times(mtt, times(y1[a], y1[b])),
        times(mt, y2[c]),
      );
    out.set(full(times(times(a2, b0), t0), m1t, m1t, 0, 0, 0), at + 6);
    out.set(full(times(times(a1, b1), t0), m1t, m2t, 0, 1, 1), at + 8);
    out.set(full(times(times(a0, b2), t0), m2t, m2t, 1, 1, 2), at + 10);
  }
  return out;
}
/** The chart in which the numbers at z stay small, or that asked for; z is divided by its largest entry, or by w. */
export function chartAt(
  q: Quartic,
  z: Float64Array,
  real = false,
  tie = -1,
): Chart & { density: number } {
  const size = (v: number) => z[2 * v] ** 2 + z[2 * v + 1] ** 2;
  const one = real ? 3 : [0, 1, 2, 3].reduce((x, v) => (size(v) > size(x) ? v : x), 0);
  const n = size(one);
  const [u, v] = [z[2 * one] / n, -z[2 * one + 1] / n];
  for (let i = 0; i < 4; i++)
    [z[2 * i], z[2 * i + 1]] = [z[2 * i] * u - z[2 * i + 1] * v, z[2 * i] * v + z[2 * i + 1] * u];
  const { slope } = derivatives(q, z);
  const steep = (v: number) => slope[v][0] ** 2 + slope[v][1] ** 2;
  const rest = [0, 1, 2, 3].filter((v) => v !== one);
  const tied = tie >= 0 ? tie : rest.reduce((x, v) => (steep(v) > steep(x) ? v : x));
  const free = rest.filter((v) => v !== tied) as [number, number];
  return { one, free, tied, density: 1 / steep(tied) };
}

/** Points of the quartic, spread as |Ω|² says, with weights that sum to 1. */
export interface Sample {
  points: Float64Array;
  charts: Chart[];
  /** |Ω|² in the chart, and the weight. */
  density: Float64Array;
  weight: Float64Array;
}
/** Where straight lines, always the same ones, meet the quartic. */
export function sample(q: Quartic, lines: number, seed = 1): Sample {
  let state = seed;
  // A linear congruence modulo 2³², and two of its numbers for each normal one (Box and Muller).
  const uniform = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  const N = 4 * lines;
  const points = new Float64Array(8 * N);
  const charts: Chart[] = [];
  const density = new Float64Array(N);
  const weight = new Float64Array(N);
  for (let l = 0; l < lines; l++) {
    const a = Array.from({ length: 8 }, normal);
    const b = Array.from({ length: 8 }, normal);
    // Two orthonormal vectors span the line.
    const n = Math.hypot(...a);
    for (let i = 0; i < 8; i++) a[i] /= n;
    let [re, im] = [0, 0];
    for (let i = 0; i < 8; i += 2) {
      re += a[i] * b[i] + a[i + 1] * b[i + 1];
      im += a[i] * b[i + 1] - a[i + 1] * b[i];
    }
    for (let i = 0; i < 8; i += 2) {
      b[i] -= re * a[i] - im * a[i + 1];
      b[i + 1] -= re * a[i + 1] + im * a[i];
    }
    const m = Math.hypot(...b);
    for (let i = 0; i < 8; i++) b[i] /= m;
    meet(q, a, b).forEach(([x, y], r) => {
      const i = 4 * l + r;
      const z = points.subarray(8 * i, 8 * i + 8);
      for (let v = 0; v < 8; v += 2) {
        z[v] = a[v] + x * b[v] - y * b[v + 1];
        z[v + 1] = a[v + 1] + x * b[v + 1] + y * b[v];
      }
      const { density: d, ...chart } = chartAt(q, z);
      charts.push(chart);
      density[i] = d;
      weight[i] = d / study(q, z, chart);
    });
  }
  const sum = weight.reduce((s, x) => s + x, 0);
  return { points, charts, density, weight: weight.map((x) => x / sum) };
}
/** The four t for which a + t b is on the quartic (Durand and Kerner). */
function meet(q: Quartic, a: number[], b: number[]): [number, number][] {
  const P = (x: number, y: number) =>
    derivatives(q, a.map((_, v) => (v % 2 ? a[v] + x * b[v] + y * b[v - 1] : a[v] + x * b[v] - y * b[v + 1]))).value; // prettier-ignore
  const lead = derivatives(q, b).value;
  const n = lead[0] ** 2 + lead[1] ** 2;
  const t: [number, number][] = [[0.4, 0.9], [-0.65, 0.72], [-0.4, -0.9], [0.65, -0.72]]; // prettier-ignore
  for (let k = 0; k < 60; k++) {
    let most = 0;
    for (let i = 0; i < 4; i++) {
      let [u, v] = P(...t[i]);
      [u, v] = [(u * lead[0] + v * lead[1]) / n, (v * lead[0] - u * lead[1]) / n];
      for (let j = 0; j < 4; j++) {
        if (j === i) continue;
        const [x, y] = [t[i][0] - t[j][0], t[i][1] - t[j][1]];
        const m = x * x + y * y || 1e-300;
        [u, v] = [(u * x + v * y) / m, (v * x - u * y) / m];
      }
      t[i][0] -= u;
      t[i][1] -= v;
      most = Math.max(most, Math.hypot(u, v) / (1 + Math.hypot(...t[i])));
    }
    if (most < 1e-13) break;
  }
  return t;
}
/** The determinant of the metric of Fubini and Study on the surface. */
function study(q: Quartic, z: Float64Array, { free, tied }: Chart): number {
  const { slope } = derivatives(q, z);
  const [u, v] = slope[tied];
  const n = u * u + v * v;
  // Tangents e_a + y_a e_tied; det(TT̄/s − (Tz̄)(zT̄)/s²) from the parts across z.
  const y = free.map((f) => [
    -(slope[f][0] * u + slope[f][1] * v) / n,
    -(slope[f][1] * u - slope[f][0] * v) / n,
  ]);
  const s = z.reduce((t, x) => t + x * x, 0);
  const along = free.map((f, a) => [
    z[2 * f] + y[a][0] * z[2 * tied] + y[a][1] * z[2 * tied + 1],
    -z[2 * f + 1] + y[a][1] * z[2 * tied] - y[a][0] * z[2 * tied + 1],
  ]);
  const h = (a: number, b: number) => [
    ((a === b ? 1 : 0) + y[a][0] * y[b][0] + y[a][1] * y[b][1]) / s - (along[a][0] * along[b][0] + along[a][1] * along[b][1]) / (s * s),
    (y[a][1] * y[b][0] - y[a][0] * y[b][1]) / s - (along[a][1] * along[b][0] - along[a][0] * along[b][1]) / (s * s),
  ]; // prettier-ignore
  const [x, w] = h(0, 1);
  return h(0, 0)[0] * h(1, 1)[0] - x * x - w * w;
}

/** An algebraic metric: the coefficients of its forms, and how far it is from Ricci-flat. */
export interface Metric {
  k: number;
  c: Float64Array;
  /** The mean of |η/⟨η⟩ − 1|. */
  sigma: number;
}

/** The metric of the projective space in which the quartic lies. */
export const STUDY: Metric = { k: 1, c: Float64Array.of(1, 1), sigma: 0 };

/** Beyond this σ a fit is no metric to speak of. */
export const POOR = 0.5;

/** For each form at each point: p (1), p_a (2 pairs) and p_ab̄ (11, 22, and 12 as a pair). */
const PARTS = 9;
function tabulate(q: Quartic, basis: Basis, s: Sample): Float32Array {
  const { pairs, forms } = basis;
  const N = s.weight.length;
  const all = new Float32Array(PARTS * forms * N);
  const row = new Float64Array(PARTS * forms);
  for (let n = 0; n < N; n++) {
    const J = jets(q, basis, s.points.subarray(8 * n, 8 * n + 8), s.charts[n], false);
    row.fill(0);
    for (let p = 0; p < pairs.i.length; p++) {
      const [i, j, f] = [JET * pairs.i[p], JET * pairs.j[p], PARTS * pairs.form[p]];
      // Each pair i < j stands for z^i z̄^j and its conjugate.
      const twice = i === j ? 1 : 2;
      const half = i === j ? 0.5 : 1;
      const [x, y, u, v] = [J[i], J[i + 1], J[j], J[j + 1]];
      row[f] += twice * (x * u + y * v);
      for (let a = 0; a < 2; a++) {
        const [xa, ya, ua, va] = [
          J[i + 2 + 2 * a],
          J[i + 3 + 2 * a],
          J[j + 2 + 2 * a],
          J[j + 3 + 2 * a],
        ];
        row[f + 1 + 2 * a] += half * (xa * u + ya * v + ua * x + va * y);
        row[f + 2 + 2 * a] += half * (ya * u - xa * v + va * x - ua * y);
        row[f + 5 + a] += twice * (xa * ua + ya * va);
      }
      const [x1, y1, u1, v1] = [J[i + 2], J[i + 3], J[j + 2], J[j + 3]];
      const [x2, y2, u2, v2] = [J[i + 4], J[i + 5], J[j + 4], J[j + 5]];
      row[f + 7] += half * (x1 * u2 + y1 * v2 + u1 * x2 + v1 * y2);
      row[f + 8] += half * (y1 * u2 - x1 * v2 + v1 * x2 - u1 * y2);
    }
    all.set(row, PARTS * forms * n);
  }
  return all;
}

/** p and its derivatives at a point of the table, and det g (up to the factor k²). */
const sum = new Float64Array(PARTS);
function gather(table: Float32Array, forms: number, n: number, c: Float64Array): number {
  sum.fill(0);
  let at = PARTS * forms * n;
  for (let f = 0; f < forms; f++) for (let k = 0; k < PARTS; k++) sum[k] += c[f] * table[at++];
  const [p, x1, y1, x2, y2, g1, g2, re, im] = sum;
  const g11 = g1 / p - (x1 * x1 + y1 * y1) / (p * p);
  const g22 = g2 / p - (x2 * x2 + y2 * y2) / (p * p);
  const gr = re / p - (x1 * x2 + y1 * y2) / (p * p);
  const gi = im / p - (y1 * x2 - x1 * y2) / (p * p);
  [sum[5], sum[6], sum[7], sum[8]] = [g11, g22, gr, gi];
  return g11 > 0 && p > 0 ? g11 * g22 - gr * gr - gi * gi : NaN;
}

/** σ of a metric at points that it was not fitted to: only these tell how good it is. Where it is no metric they count as wrong. */
export function miss(q: Quartic, { k, c }: Metric, s: Sample): number {
  const basis = basisOf(k);
  const table = tabulate(q, basis, s);
  const eta = Float64Array.from(
    s.weight,
    (_, n) => gather(table, basis.forms, n, c) / s.density[n],
  );
  const good = (x: number) => Number.isFinite(x);
  let [mean, all] = [0, 0];
  eta.forEach((x, n) => good(x) && ((mean += s.weight[n] * x), (all += s.weight[n])));
  mean /= all;
  return eta.reduce((sum, x, n) => sum + s.weight[n] * (good(x) ? Math.abs(x / mean - 1) : 1), 0);
}

/** The metric nearest to Ricci-flat that forms of this degree allow (Gauss and Newton). `from`: where to start. */
export function solve(q: Quartic, k: number, s: Sample, from?: Metric, rounds = 12): Metric {
  const basis = basisOf(k);
  const { forms } = basis;
  const N = s.weight.length;
  const table = tabulate(q, basis, s);
  // Of similar size on the sample.
  const scale = new Float64Array(forms);
  for (let n = 0; n < N; n++)
    for (let f = 0; f < forms; f++) scale[f] += table[PARTS * (forms * n + f)] ** 2 / N;
  for (let f = 0; f < forms; f++) scale[f] = 1 / Math.sqrt(scale[f]);
  let c = from?.k === k ? from.c.slice() : studyForm(basis, s, table);
  const errors = (c: Float64Array) => {
    const eta = new Float64Array(N);
    let mean = 0;
    for (let n = 0; n < N; n++) {
      eta[n] = gather(table, forms, n, c) / s.density[n];
      mean += s.weight[n] * eta[n];
    }
    let [square, sigma] = [0, 0];
    for (let n = 0; n < N; n++) {
      const r = eta[n] / mean - 1;
      square += s.weight[n] * r * r;
      sigma += s.weight[n] * Math.abs(r);
    }
    return { eta, mean, square, sigma };
  };
  let now = errors(c);
  if (!Number.isFinite(now.square)) now = errors((c = studyForm(basis, s, table)));
  const J = new Float64Array(forms * (N + 1));
  const b = new Float64Array(N + 1);
  for (let round = 0; round < rounds; round++) {
    const middle = new Float64Array(forms);
    for (let n = 0; n < N; n++) {
      const det = gather(table, forms, n, c);
      const [p, x1, y1, x2, y2, g11, g22, gr, gi] = sum;
      const [r, p2] = [now.eta[n] / det, 1 / (p * p)];
      for (let f = 0; f < forms; f++) {
        const at = PARTS * (forms * n + f);
        const u = table[at] / p;
        // The change of g, and by it of the determinant.
        const d = (own: number, g: number, cross: number, square: number) => own / p - cross * p2 + square * p2 * u - u * g; // prettier-ignore
        const [a1, b1, a2, b2] = [table[at + 1], table[at + 2], table[at + 3], table[at + 4]];
        const h1 = d(table[at + 5], g11, 2 * (a1 * x1 + b1 * y1), x1 * x1 + y1 * y1);
        const h2 = d(table[at + 6], g22, 2 * (a2 * x2 + b2 * y2), x2 * x2 + y2 * y2);
        const hr = d(table[at + 7], gr, a1 * x2 + b1 * y2 + a2 * x1 + b2 * y1, x1 * x2 + y1 * y2);
        const hi = d(table[at + 8], gi, b1 * x2 - a1 * y2 + y1 * a2 - x1 * b2, y1 * x2 - x1 * y2);
        const change = r * scale[f] * (h1 * g22 + h2 * g11 - 2 * (hr * gr + hi * gi));
        J[f * (N + 1) + n] = change;
        middle[f] += s.weight[n] * change;
      }
    }
    for (let n = 0; n < N; n++) {
      const root = Math.sqrt(s.weight[n]);
      for (let f = 0; f < forms; f++) {
        const at = f * (N + 1) + n;
        J[at] = (root * (J[at] - (now.eta[n] / now.mean) * middle[f])) / now.mean;
      }
      b[n] = -root * (now.eta[n] / now.mean - 1);
    }
    // p may be multiplied by any number: that direction is left alone.
    for (let f = 0; f < forms; f++) J[f * (N + 1) + N] = c[f] / scale[f];
    b[N] = 0;
    const step = leastSquares(J, b, N + 1, forms);
    let better = now;
    let next = c;
    for (let part = 1; part > 1e-3; part /= 2) {
      next = c.map((x, f) => x + part * step[f] * scale[f]);
      better = errors(next);
      if (better.square < now.square) break;
    }
    if (!(better.square < now.square)) break;
    const gain = 1 - better.square / now.square;
    [now, c] = [better, next];
    if (gain < 0.01) break;
  }
  return { k, c, sigma: now.sigma };
}
/** min |J x − b| by Householder's reflections; J by columns, and overwritten. Directions that hardly count stay 0. */
function leastSquares(
  J: Float64Array,
  b: Float64Array,
  rows: number,
  columns: number,
): Float64Array {
  const R = new Float64Array(columns);
  for (let k = 0; k < columns; k++) {
    const v = J.subarray(k * rows, (k + 1) * rows);
    let n = 0;
    for (let i = k; i < rows; i++) n += v[i] * v[i];
    const alpha = v[k] > 0 ? -Math.sqrt(n) : Math.sqrt(n);
    R[k] = alpha;
    const beta = n - alpha * v[k];
    v[k] -= alpha;
    if (beta <= 0) continue;
    const reflect = (x: Float64Array) => {
      let t = 0;
      for (let i = k; i < rows; i++) t += v[i] * x[i];
      t /= beta;
      for (let i = k; i < rows; i++) x[i] -= t * v[i];
    };
    for (let j = k + 1; j < columns; j++) reflect(J.subarray(j * rows, (j + 1) * rows));
    reflect(b);
  }
  const x = new Float64Array(columns);
  const most = Math.max(...R.map(Math.abs));
  for (let k = columns - 1; k >= 0; k--) {
    if (Math.abs(R[k]) < 1e-11 * most) continue;
    let t = b[k];
    for (let j = k + 1; j < columns; j++) t -= J[j * rows + k] * x[j];
    x[k] = t / R[k];
  }
  return x;
}
/** The metric of Fubini and Study, p = |z|^2k, as nearly as the forms give it on the quartic. */
function studyForm(basis: Basis, s: Sample, table: Float32Array): Float64Array {
  const { forms, k } = basis;
  const N = s.weight.length;
  const J = new Float64Array(forms * N);
  const b = new Float64Array(N).fill(1);
  for (let n = 0; n < N; n++) {
    const size = s.points.subarray(8 * n, 8 * n + 8).reduce((t, x) => t + x * x, 0) ** k;
    for (let f = 0; f < forms; f++) J[f * N + n] = table[PARTS * (forms * n + f)] / size;
  }
  return leastSquares(J, b, N, forms);
}
