/**
 * A node of space with four links of spins a, b, c, d: the quantum tetrahedron whose faces have the
 * areas a + 1/2 …, in units of 8 pi gamma times the Planck area. Everything holds at each level r of
 * the quantum group, q = exp(i pi / r), and at r = Infinity, where there is no cosmological constant.
 */
export type Four = readonly [number, number, number, number];

/** The quantum number [n], which is n itself where nothing is curved. */
export const quantum = (n: number, r: number): number =>
  r === Infinity ? n : Math.sin((Math.PI * n) / r) / Math.sin(Math.PI / r);

/** The spins that both a, b and c, d can couple to. */
export function channel([a, b, c, d]: Four, r = Infinity): number[] {
  const low = Math.max(Math.abs(a - b), Math.abs(c - d));
  const high = Math.min(a + b, c + d, r - 2 - a - b, r - 2 - c - d);
  return Array.from({ length: Math.max(0, Math.round(high - low) + 1) }, (_, i) => low + i);
}

/** A symmetric matrix with entries only on the diagonal and next to it: `off[i]` joins i - 1 and i. */
interface Tridiagonal {
  on: Float64Array;
  off: Float64Array;
}

/**
 * The square of J2 + J3, as [l][l + 1], in the basis in which J1 + J2 has the spins k = channel(…).
 * The closed forms for q = 1 are in every textbook; for other q they follow from the algebra of
 * loops around two of four holes, and are tested against sums over 6j symbols.
 */
export function across(node: Four, r = Infinity): Tridiagonal {
  const N = (n: number) => quantum(n, r);
  const [a, b, c, d] = node;
  const [A, B, C, D] = node.map((j) => N(j) * N(j + 1));
  const u = r === Infinity ? 0 : 4 * Math.sin(Math.PI / r) ** 2;
  const h = r === Infinity ? 2 : 2 * Math.cos(Math.PI / r);
  const ks = channel(node, r);
  const on = Float64Array.from(ks, (k) => {
    const x = N(k) * N(k + 1);
    const turn = x === 0 ? 0 : ((A - B) * (C - D)) / x;
    return (h * (A + B + C + D - x + turn) - u * (A * C + B * D)) / (2 * h - u * x);
  });
  const top = ks.length - 1;
  if (2 * ks[top] + 2 === r) {
    // The greatest spin that there is at this level: the fraction is 0 / 0. But all entries together are the sum of the eigenvalues.
    on[top] = 0;
    on[top] = channel([a, d, c, b], r).reduce((sum, l) => sum + N(l) * N(l + 1), 0) - on.reduce((x, y) => x + y, 0); // prettier-ignore
  }
  return {
    on,
    off: Float64Array.from(ks, (k, i) => (i ? reach([a, b, c, d], k, r) / N(2 * k) : 0)),
  };
}

/** The root of the eight brackets in which k can run out, over that of [2k - 1][2k + 1]. */
function reach([a, b, c, d]: Four, k: number, r: number): number {
  const ends = [a + b + 1 - k, a + b + 1 + k, k - a + b, k + a - b];
  ends.push(c + d + 1 - k, c + d + 1 + k, k - c + d, k + c - d);
  const all = ends.reduce((x, n) => x * quantum(n, r), 1);
  return Math.sqrt(Math.max(0, all) / (quantum(2 * k - 1, r) * quantum(2 * k + 1, r)));
}

/** The pivots of a matrix minus x, eliminated from the first row on; a zero is moved by a hair. */
function pivots({ on, off }: Tridiagonal, x: number): Float64Array {
  const p = new Float64Array(on.length);
  for (let i = 0; i < p.length; i++)
    p[i] = on[i] - x - (i ? (off[i] * off[i]) / p[i - 1] : 0) || 1e-290;
  return p;
}

/**
 * The vector of length 1 that the matrix multiplies by its eigenvalue x, positive at the last entry.
 * It is followed from the entry where the eliminations from both ends meet best, outwards, so that
 * even its exponentially small entries are right in most of their digits.
 */
export function mode(m: Tridiagonal, x: number): Float64Array {
  const n = m.on.length;
  const [first, last] = [pivots(m, x), pivots(mirrored(m), x).reverse()];
  let k = 0;
  let least = Infinity;
  for (let i = 0; i < n; i++) {
    const left = Math.abs(first[i] + last[i] - m.on[i] + x);
    if (left < least) [k, least] = [i, left];
  }
  const v = new Float64Array(n);
  v[k] = 1;
  let sum = 1;
  let sign = 1;
  for (let i = k; i > 0; i--) sum += (v[i - 1] = (-m.off[i] / first[i - 1]) * v[i]) ** 2;
  for (let i = k + 1; i < n; i++) {
    sum += (v[i] = (-m.off[i] / last[i]) * v[i - 1]) ** 2;
    // The last entry may be too small for a number, and still has a sign.
    if (last[i] > 0) sign = -sign;
  }
  const scale = sign / Math.sqrt(sum);
  return v.map((y) => y * scale);
}
const mirrored = ({ on, off }: Tridiagonal): Tridiagonal => ({
  on: on.slice().reverse(),
  off: Float64Array.from(off, (_, i) => (i ? off[off.length - i] : 0)),
});

/**
 * All 6j symbols {a b k; c d l} of a node, times the root of [2k + 1][2l + 1]: the matrix that turns
 * the basis of one pair of faces into that of the other. Row by row: `all[i * ks.length + j]`
 * belongs to ls[i] and ks[j].
 */
export function sixJs(node: Four, r = Infinity): { ks: number[]; ls: number[]; all: Float64Array } {
  const [a, b, c, d] = node;
  const [ks, ls] = [channel(node, r), channel([a, d, c, b], r)];
  const matrix = across(node, r);
  const all = new Float64Array(ks.length * ls.length);
  const sign = Math.round(a + b + c + d) % 2 ? -1 : 1;
  ls.forEach((l, i) =>
    all.set(
      mode(matrix, quantum(l, r) * quantum(l + 1, r)).map((v) => sign * v),
      i * ks.length,
    ),
  );
  return { ks, ls, all };
}

/**
 * The height A1 · (A2 × A3) as an operator, in the same basis: its entry between k - 1 and k is i
 * times `off`. It is a quarter of i times the commutator of the squares of J1 + J2 and J2 + J3, for
 * every r; at r = Infinity the root of its size is the volume.
 */
export function height(node: Four, r = Infinity): Tridiagonal {
  const ks = channel(node, r);
  const scale = r === Infinity ? 0.25 : 2 * ((r * Math.sin(Math.PI / r)) / (2 * Math.PI)) ** 3;
  return {
    on: new Float64Array(ks.length),
    off: Float64Array.from(ks, (k, i) => (i ? scale * reach(node, k, r) : 0)),
  };
}

/** The heights that a measurement can give, from the greatest down to 0; those below come in pairs with them. */
export function heights(node: Four, r = Infinity): number[] {
  const m = height(node, r);
  const n = m.on.length;
  const most = 2 * Math.max(0, ...m.off);
  return Array.from({ length: Math.ceil(n / 2) }, (_, i) => {
    if (2 * i + 1 === n) return 0;
    let [low, high] = [0, most];
    for (let step = 0; step < 64; step++) {
      const x = (low + high) / 2;
      // As many pivots are positive as there are eigenvalues above x.
      if (pivots(m, x).reduce((s, p) => s + Number(p > 0), 0) > i) low = x;
      else high = x;
    }
    return (low + high) / 2;
  });
}

/** The volume of a tetrahedron of this height, in units of (8 pi gamma)^(3/2) Planck volumes. */
export const volume = (height: number): number => (Math.SQRT2 / 3) * Math.sqrt(Math.abs(height));
