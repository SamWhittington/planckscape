/**
 * An elliptic K3, y² = x³ + f x + g over a sphere, and the metric that its fibres give the sphere:
 * ds² = Im(w̄₁ w₂) |dz|², with the periods w of dx/y (Greene, Shapere, Vafa and Yau 1990). f has 8 zeros and
 * g has 12, given as places on the sphere; a point of the sphere is a pair (u, v) with |u|² + |v|² = 1 and
 * z = u/v, so that nothing is special at infinity. 4f³ + 27g² = s F³ + (1 − s) e^{iφ} G², where F and G
 * have the mean square 1 on the sphere.
 */
export type Vec = readonly [number, number, number];
export interface Fibration {
  /** Zeros as pairs (u, v): four numbers each. */
  f: Float64Array;
  g: Float64Array;
  /** What the products over the zeros are multiplied by, to give f and g. */
  scale: { f: number; g: readonly [number, number] };
  share: number;
  /** 27 g² / 4 f³ is this times the ratio of the products over the zeros. */
  phase: number;
}

/** Longitude and latitude, in pairs, as places on the sphere. */
export const placesOf = (list: readonly number[]): Vec[] =>
  Array.from({ length: list.length / 2 }, (_, i) => {
    const [l, b] = [list[2 * i], list[2 * i + 1]];
    return [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
  });
export const angles = ([x, y, z]: Vec): [number, number] => [
  Math.atan2(y, x),
  Math.atan2(z, Math.hypot(x, y)),
];

/** A place as a pair (u, v); u carries the phase. */
export function pair([x, y, z]: Vec, out = new Float64Array(4), at = 0): Float64Array {
  const r = Math.hypot(x, y);
  const [u, v] = z > 0 ? [Math.sqrt((1 + z) / 2), 0] : [0, Math.sqrt((1 - z) / 2)];
  const [a, b] = z > 0 ? [u, r / (2 * u)] : [r / (2 * v), v];
  out[at] = r > 0 ? (a * x) / r : a;
  out[at + 1] = r > 0 ? (a * y) / r : 0;
  out[at + 2] = b;
  out[at + 3] = 0;
  return out;
}

export function fibration(
  zerosF: readonly Vec[],
  zerosG: readonly Vec[],
  share: number,
  phase: number,
): Fibration {
  const pairs = (list: readonly Vec[]) => {
    const all = new Float64Array(4 * list.length);
    list.forEach((p, i) => pair(p, all, 4 * i));
    return all;
  };
  const m: Fibration = {
    f: pairs(zerosF),
    g: pairs(zerosG),
    scale: { f: 1, g: [1, 0] },
    share,
    phase,
  };
  // Mean squares over points spread evenly.
  const N = 400;
  let [F, G] = [0, 0];
  const q = new Float64Array(4);
  for (let i = 0; i < N; i++) {
    const z = 1 - (2 * i + 1) / N;
    const r = Math.sqrt(1 - z * z);
    pair([r * Math.cos(2.399963229728653 * i), r * Math.sin(2.399963229728653 * i), z], q);
    values(m, q[0], q[1], q[2], q[3]);
    F += (fr * fr + fi * fi) / N;
    G += (gr * gr + gi * gi) / N;
  }
  const c = Math.sqrt((1 - share) / 27 / G);
  m.scale = {
    f: Math.cbrt(share / 4) / Math.sqrt(F),
    g: [c * Math.cos(phase / 2), c * Math.sin(phase / 2)],
  };
  return m;
}

// The last values computed: f and g at a point, and their derivatives along the sphere.
let fr = 0, fi = 0, gr = 0, gi = 0, dfr = 0, dfi = 0, dgr = 0, dgi = 0; // prettier-ignore
let pr = 0, pi = 0, qr = 0, qi = 0; // prettier-ignore

/** The product over the zeros at (a + ib, c + id), and its derivative towards (−v̄, ū). */
function product(zeros: Float64Array, a: number, b: number, c: number, d: number): void {
  let [r, i, s, t] = [1, 0, 0, 0];
  for (let k = 0; k < zeros.length; k += 4) {
    const ur = zeros[k];
    const ui = zeros[k + 1];
    const v = zeros[k + 2];
    const x = a * v - (c * ur - d * ui);
    const y = b * v - (c * ui + d * ur);
    const X = -c * v - (a * ur + b * ui);
    const Y = d * v - (a * ui - b * ur);
    const more = s * x - t * y + r * X - i * Y;
    t = s * y + t * x + r * Y + i * X;
    s = more;
    const next = r * x - i * y;
    i = r * y + i * x;
    r = next;
  }
  pr = r;
  pi = i;
  qr = s;
  qi = t;
}
function values(m: Fibration, a: number, b: number, c: number, d: number): void {
  product(m.f, a, b, c, d);
  const s = m.scale.f;
  fr = s * pr;
  fi = s * pi;
  dfr = s * qr;
  dfi = s * qi;
  product(m.g, a, b, c, d);
  const [x, y] = m.scale.g;
  gr = x * pr - y * pi;
  gi = x * pi + y * pr;
  dgr = x * qr - y * qi;
  dgi = x * qi + y * qr;
}

/** f and g at the point (u, v). */
export function valuesAt(
  m: Fibration,
  q: ArrayLike<number>,
): { f: [number, number]; g: [number, number] } {
  values(m, q[0], q[1], q[2], q[3]);
  return { f: [fr, fi], g: [gr, gi] };
}
/** The share and the phase with which f³/g² has the value that these two have, at the place p. */
export function balance(
  zerosF: readonly Vec[],
  zerosG: readonly Vec[],
  p: Vec,
  f: readonly [number, number],
  g: readonly [number, number],
): { share: number; phase: number } {
  const now = valuesAt(fibration(zerosF, zerosG, 0.5, 0), pair(p));
  const size = (x: readonly [number, number]) => Math.log(Math.hypot(...x));
  const angle = ([x, y]: readonly [number, number]) => Math.atan2(y, x);
  const more = 3 * (size(f) - size(now.f)) - 2 * (size(g) - size(now.g));
  const turn = 2 * (angle(g) - angle(now.g)) - 3 * (angle(f) - angle(now.f));
  return { share: 1 / (1 + Math.exp(-more)), phase: Math.atan2(Math.sin(turn), Math.cos(turn)) };
}

let rr = 0, ri = 0; // prettier-ignore
/** A square root; the one nearer to (x, y) if that is given. */
function root(a: number, b: number, x = 1, y = 0): void {
  const s = Math.sqrt((Math.abs(a) + Math.hypot(a, b)) / 2);
  if (s === 0) rr = ri = 0;
  else {
    const other = Math.abs(b) / (2 * s);
    rr = a >= 0 ? s : other;
    ri = (b < 0 ? -1 : 1) * (a >= 0 ? other : s);
  }
  if (rr * x + ri * y < 0) {
    rr = -rr;
    ri = -ri;
  }
}
/** The arithmetic-geometric mean of two complex numbers less than a right angle apart, inverted, times π. */
function mean(a: number, b: number, c: number, d: number): void {
  for (let i = 0; i < 12; i++) {
    const x = (a + c) / 2;
    const y = (b + d) / 2;
    const off = (a - c) ** 2 + (b - d) ** 2;
    root(a * c - b * d, a * d + b * c, x, y);
    a = x;
    b = y;
    c = rr;
    d = ri;
    if (off < 1e-16 * (x * x + y * y)) break;
  }
  const n = Math.PI / (a * a + b * b);
  rr = a * n;
  ri = -b * n;
}

const roots = new Float64Array(6);
/** Two periods of dx/y over the curve y² = x³ + f x + g, as (w₁, w₂) with Im(w̄₁ w₂) > 0. */
export function periods(
  f: readonly [number, number],
  g: readonly [number, number],
  out: Float64Array = new Float64Array(4),
): Float64Array {
  [fr, fi] = f;
  [gr, gi] = g;
  return lattice(out);
}
function lattice(out: Float64Array): Float64Array {
  // Cardano's formula with the larger of its two cubes.
  const [f2r, f2i] = [fr * fr - fi * fi, 2 * fr * fi];
  root(
    (gr * gr - gi * gi) / 4 + (f2r * fr - f2i * fi) / 27,
    (gr * gi) / 2 + (f2r * fi + f2i * fr) / 27,
    -gr,
    -gi,
  );
  const [cr, ci] = [-gr / 2 + rr, -gi / 2 + ri];
  const size = Math.cbrt(Math.hypot(cr, ci));
  const turn = Math.atan2(ci, cr) / 3;
  for (let k = 0; k < 3; k++) {
    const t = turn + (2 * Math.PI * k) / 3;
    const [x, y] = [size * Math.cos(t), size * Math.sin(t)];
    const n = 3 * size * size;
    roots[2 * k] = x - (fr * x + fi * y) / n;
    roots[2 * k + 1] = y - (fi * x - fr * y) / n;
  }
  root(roots[0] - roots[4], roots[1] - roots[5]);
  const [ar, ai] = [rr, ri];
  root(roots[0] - roots[2], roots[1] - roots[3], ar, ai);
  mean(ar, ai, rr, ri);
  [out[0], out[1]] = [rr, ri];
  root(roots[2] - roots[4], roots[3] - roots[5], ar, ai);
  mean(ar, ai, rr, ri);
  [out[2], out[3]] = [-ri, rr];
  if (out[0] * out[3] - out[1] * out[2] < 0) [out[2], out[3]] = [-out[2], -out[3]];
  return out;
}

const w = new Float64Array(4);
/** The periods over the point (u, v). */
export function periodsAt(m: Fibration, q: ArrayLike<number>, out = new Float64Array(4)) {
  values(m, q[0], q[1], q[2], q[3]);
  return lattice(out);
}
/**
 * The length of a step of half a radian on the sphere, and how far τ goes in it, in the hyperbolic
 * plane: |dτ| / Im τ = 3π |3f′g − 2fg′| / (|4f³ + 27g²| Im(w̄₁ w₂)).
 */
export function pace(m: Fibration, q: ArrayLike<number>): [length: number, shift: number] {
  values(m, q[0], q[1], q[2], q[3]);
  const area = (lattice(w), w[0] * w[3] - w[1] * w[2]);
  const x = 3 * (dfr * gr - dfi * gi) - 2 * (fr * dgr - fi * dgi);
  const y = 3 * (dfr * gi + dfi * gr) - 2 * (fr * dgi + fi * dgr);
  const [f2r, f2i] = [fr * fr - fi * fi, 2 * fr * fi];
  const D = Math.hypot(
    4 * (f2r * fr - f2i * fi) + 27 * (gr * gr - gi * gi),
    4 * (f2r * fi + f2i * fr) + 54 * gr * gi,
  );
  return [Math.sqrt(area), (3 * Math.PI * Math.hypot(x, y)) / (D * area)];
}

/** The fibre over a point where branes sit, after Kodaira. */
export interface Stack {
  at: Vec;
  /** How many of the 24 branes are here. */
  count: number;
  /** Orders with which f and g vanish here. */
  f: number;
  g: number;
  fibre: string;
  /** The gauge algebra on them. */
  algebra: string;
  /** Whether τ runs off to i∞ here. */
  cusp: boolean;
}
const ADDITIVE: Record<number, [string, string]> = {
  2: ['II', ''],
  3: ['III', 'su(2)'],
  4: ['IV', 'su(3)'],
  6: ['I₀*', 'so(8)'],
  8: ['IV*', 'e₆'],
  9: ['III*', 'e₇'],
  10: ['II*', 'e₈'],
};
const LOW = '₀₁₂₃₄₅₆₇₈₉';
const low = (n: number) => [...String(n)].map((c) => LOW[Number(c)]).join('');
/** Zeros of f and g that share a place: how many of each. */
export interface Cluster {
  at: Vec;
  f: number;
  g: number;
}
export function clusters(zerosF: readonly Vec[], zerosG: readonly Vec[]): Cluster[] {
  const list: Cluster[] = [];
  const add = (p: Vec, which: 'f' | 'g') => {
    let c = list.find((c) => c.at.every((x, k) => Math.abs(x - p[k]) < 1e-9));
    if (!c) list.push((c = { at: p, f: 0, g: 0 }));
    c[which]++;
  };
  for (const p of zerosF) add(p, 'f');
  for (const p of zerosG) add(p, 'g');
  return list;
}
/** How many branes zeros of f and g at one place force to sit there. 12 or more would be infinitely far away. */
export const forced = (c: Cluster, share: number): number =>
  Math.min(share > 0 ? 3 * c.f : Infinity, share < 1 ? 2 * c.g : Infinity);

/** All 24 branes. */
export function stacks(zerosF: readonly Vec[], zerosG: readonly Vec[], m: Fibration): Stack[] {
  const groups = clusters(zerosF, zerosG).map((c) => ({ ...c, n: forced(c, m.share) }));
  const fixed = groups.filter((c) => c.n > 0);
  const left = 24 - fixed.reduce((n, c) => n + c.n, 0);
  // Where f or g vanishes identically every brane is at a zero of the other.
  const single = m.share > 0 && m.share < 1 && left > 0 ? free(groups, m, left) : [];
  const list = fixed.map((c): Stack => {
    const [fibre, algebra] = ADDITIVE[c.n] ?? ['?', '?'];
    return { at: c.at, count: c.n, f: c.f, g: c.g, fibre, algebra, cusp: false };
  });
  const zeros = [...zerosF, ...zerosG];
  for (const at of single) {
    const near = list.find((x) => distance(x.at, at) < CLOSE);
    if (!near) {
      list.push({ at, count: 1, f: 0, g: 0, fibre: 'I₁', algebra: '', cusp: true });
      continue;
    }
    near.count++;
    // By Kodaira's list they are one stack only if they are at one place.
    const together = distance(near.at, at) < 1e-8;
    if (together && near.f === 2 && near.g === 3) {
      near.fibre = `I${low(near.count - 6)}*`;
      near.algebra = `so(${2 * near.count - 4})`;
      near.cusp = true;
    } else if (near.cusp && !zeros.some((z) => distance(z, at) < 10 * CLOSE)) {
      near.fibre = `I${low(near.count)}`;
      near.algebra = `su(${near.count})`;
    } else {
      // Close to a zero of f or g it looks from a little further away as if f and g vanished there.
      near.fibre += ' I₁';
      near.cusp = false;
    }
  }
  return list;
}
/** Branes nearer to each other than this on the sphere are one point of the body. */
const CLOSE = 1e-5;
/** Within this way (tan of half the angle) of a stack that is not all at one place its metric is that of one that is. */
export const coreOf = (b: Stack): number => (b.fibre.includes(' ') ? 10 * CLOSE : 1e-9);
export const distance = (a: Vec, b: Vec): number =>
  2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));

/** The zeros of 4f³ + 27g² where f and g do not both vanish: all at once, after Aberth and Ehrlich. */
function free(groups: (Cluster & { n: number })[], m: Fibration, count: number): Vec[] {
  // A plane in which no zero is likely to be far out: z = u/v after a turn of the sphere.
  const [cr, sr, si] = [0.8, 0.6 * 0.28, 0.6 * 0.96];
  const plane = (q: ArrayLike<number>): [number, number] => {
    const [a, b, c, d] = [q[0], q[1], q[2], q[3]];
    const [ur, ui] = [cr * a - (sr * c - si * d), cr * b - (sr * d + si * c)];
    const [vr, vi] = [sr * a + si * b + cr * c, sr * b - si * a + cr * d];
    const n = vr * vr + vi * vi;
    return [(ur * vr + ui * vi) / n, (ui * vr - ur * vi) / n];
  };
  const back = ([x, y]: readonly number[]): Vec => {
    const n = 1 / Math.sqrt(1 + x * x + y * y);
    const [a, b] = [cr * x * n + sr * n, cr * y * n + si * n];
    const [c, d] = [cr * n - (sr * x + si * y) * n, -(sr * y - si * x) * n];
    return [2 * (a * c + b * d), 2 * (b * c - a * d), a * a + b * b - c * c - d * d];
  };
  const poles = groups.map((c) => ({ z: plane(pair(c.at)), f: 3 * c.f - c.n, g: 2 * c.g - c.n }));
  // 4f³ = A Π(z − p)^…, 27g² = B Π(z − p)^…: their ratio at one place gives A/B.
  const ratio = (x: number, y: number) => {
    let [logs, turn] = [0, 0];
    for (const p of poles) {
      const [a, b] = [x - p.z[0], y - p.z[1]];
      logs += ((p.f - p.g) * Math.log(a * a + b * b)) / 2;
      turn += (p.f - p.g) * Math.atan2(b, a);
    }
    return [logs, turn];
  };
  const test = back([0.123, 0.456]);
  const q = pair(test);
  values(m, q[0], q[1], q[2], q[3]);
  const [t0, a0] = ratio(0.123, 0.456);
  const lnA = Math.log(4 / 27) + 3 * Math.log(Math.hypot(fr, fi)) - 2 * Math.log(Math.hypot(gr, gi)) - t0; // prettier-ignore
  const argA = 3 * Math.atan2(fi, fr) - 2 * Math.atan2(gi, gr) - a0;
  /** D′/D of the polynomial D that is left, at z. */
  const slope = (x: number, y: number): [number, number] => {
    let [ar, ai, br, bi] = [0, 0, 0, 0];
    for (const p of poles) {
      const [a, b] = [x - p.z[0], y - p.z[1]];
      const n = a * a + b * b || 1e-300;
      ar += (p.f * a) / n;
      ai -= (p.f * b) / n;
      br += (p.g * a) / n;
      bi -= (p.g * b) / n;
    }
    const [logs, turn] = ratio(x, y);
    // D = A + B with A/B = t: D′/D = (t A′/A + B′/B)/(1 + t), or the same divided by t.
    const L = logs + lnA;
    const T = turn + argA;
    const [tr, ti, sr, si] =
      L < 0
        ? [Math.exp(L) * Math.cos(T), Math.exp(L) * Math.sin(T), 1, 0]
        : [1, 0, Math.exp(-L) * Math.cos(T), -Math.exp(-L) * Math.sin(T)];
    const [nr, ni] = [tr * ar - ti * ai + sr * br - si * bi, tr * ai + ti * ar + sr * bi + si * br];
    const [dr, di] = [tr + sr, ti + si];
    const n = dr * dr + di * di || 1e-300;
    return [(nr * dr + ni * di) / n, (ni * dr - nr * di) / n];
  };
  const z = Array.from({ length: count }, (_, i): [number, number] => {
    const h = 1 - (2 * i + 1) / count;
    const r = Math.sqrt((1 + h) / (1 - h));
    return [r * Math.cos(2.4 * i + 0.3), r * Math.sin(2.4 * i + 0.3)];
  });
  for (let round = 0; round < 200; round++) {
    let most = 0;
    for (let i = 0; i < count; i++) {
      let [a, b] = slope(...z[i]);
      for (let j = 0; j < count; j++) {
        if (j === i) continue;
        const [x, y] = [z[i][0] - z[j][0], z[i][1] - z[j][1]];
        const n = x * x + y * y || 1e-300;
        a -= x / n;
        b += y / n;
      }
      const n = a * a + b * b || 1e-300;
      z[i][0] -= a / n;
      z[i][1] += b / n;
      most = Math.max(most, 1 / Math.sqrt(n) / (1 + z[i][0] ** 2 + z[i][1] ** 2));
    }
    if (most < 1e-14) break;
  }
  return z.map(back);
}
