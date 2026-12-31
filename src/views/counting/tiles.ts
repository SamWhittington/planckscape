/**
 * The tiles of the vacua, and the index of the quarter-BPS dyons of the heterotic string on a six-torus in
 * each of them. The charges are Q²/2 = n, P²/2 = m and Q·P = l; all moduli enter through one point of the
 * half-plane, and 1/Φ₁₀ is expanded as that point demands (Cheng and Verlinde, 0706.2363 and 0806.2337).
 */
import type { Vec2, Vec3 } from '../../kernel/types';
import { coefficient, half } from '../../maths/igusa';

/** The point p/q at the edge of the half-plane as [p, q]; ∞ is [1, 0]. */
export type Cusp = Vec2;
export type Charges = readonly [n: number, m: number, l: number];
/**
 * A tile between three cusps. The number f at a cusp is (qQ − pP)²/2: where a wall joins two cusps, the
 * charges are the sum of two half-BPS ones, along (p, q) and along (p′, q′), and f at one end of the wall
 * is Q²/2 of the half that belongs to the other.
 */
export interface Tile {
  cusps: readonly [Cusp, Cusp, Cusp];
  f: Vec3;
}
/** The tile between 0, 1 and ∞. */
export const first = ([n, m, l]: Charges): Tile => ({
  cusps: [[0, 1], [1, 1], [1, 0]], // prettier-ignore
  f: [n, n - l + m, m],
});

/** Two half-BPS holes, each named by a cusp, with their Q²/2 and |Q·P| between them. */
export interface Pair {
  ends: readonly [Cusp, Cusp];
  halves: Vec2;
  product: number;
}
const OTHERS = [[1, 2], [2, 0], [0, 1]] as const; // prettier-ignore
/** The pair of the wall opposite to the cusp k: bound in this tile if its product is positive. */
export function pair({ cusps, f }: Tile, k: number): Pair {
  const [i, j] = OTHERS[k];
  return { ends: [cusps[i], cusps[j]], halves: [f[j], f[i]], product: f[k] - f[i] - f[j] };
}
/** Its part of the index: 2J + 1 = |Q·P| states of rotation, which count negative if that is even. */
export const states = ({ halves: [a, b], product }: Pair): bigint =>
  BigInt(product % 2 ? product : -product) * half(a) * half(b);

/** The tile beyond the wall opposite to the cusp k. */
export function across(tile: Tile, k: number): Tile {
  const { ends, product } = pair(tile, k);
  const [[p, q], [r, s]] = ends;
  const [t, u] = tile.cusps[k];
  // The third cusp of one tile is the sum of the ends, that of the other their difference.
  const [x, y] = t * (q + s) === u * (p + r) ? [p - r, q - s] : [p + r, q + s];
  const sign = y < 0 || (y === 0 && x < 0) ? -1 : 1;
  const cusp: Cusp = [sign * x || 0, sign * y || 0];
  return {
    cusps: tile.cusps.with(k, cusp) as unknown as Tile['cusps'],
    f: tile.f.with(k, tile.f[k] - 2 * product) as unknown as Vec3,
  };
}

/**
 * The pairs that are bound in a tile, the loosest first: those of the walls between it and the tile of
 * the black hole itself. Only charges with 4nm > l² have such a hole, and an end of the way.
 */
export function bound(tile: Tile): { pairs: Pair[]; home: Tile } {
  const pairs: Pair[] = [];
  for (let at = tile; ;) {
    const k = [0, 1, 2].findIndex((i) => pair(at, i).product > 0);
    if (k < 0) return { pairs, home: at };
    pairs.push(pair(at, k));
    at = across(at, k);
  }
}

/** The numbers at the cusps of the black hole's own tile by size: S-duality makes them n, m, n + m − l. */
const atHome = (charges: Charges) => [...bound(first(charges)).home.f].sort((x, y) => x - y);

/** The index of the black hole alone. */
export function lone(charges: Charges): bigint {
  const [a, b, c] = atHome(charges);
  return coefficient(b, a, a + b - c);
}

/** The logarithm of a whole number, whatever its sign and size. */
export function ln(x: bigint): number {
  const text = String(x < 0n ? -x : x);
  return Math.log(Number(`0.${text.slice(0, 17)}`)) + text.length * Math.LN10;
}

/**
 * The entropy of the black hole: a quarter of its area, π√(Q²P² − (Q·P)²), and with the first correction,
 * −2 ln|η(τ)²⁴| − 12 ln(2 Im τ) at the attractor point τ (Sen, 0708.1270, eq. 5.6.57).
 */
export function entropy(charges: Charges): [area: number, corrected: number] {
  const [a, b, c] = atHome(charges);
  const l = a + b - c;
  const root = Math.sqrt(4 * a * b - l * l);
  const y = root / (2 * a);
  let eta = (-Math.PI * y) / 12;
  for (let k = 1; k < 9; k++) {
    const size = Math.exp(-2 * Math.PI * k * y);
    eta += Math.log(1 - 2 * size * Math.cos((Math.PI * k * l) / a) + size * size) / 2;
  }
  const area = Math.PI * root;
  return [area, area - 48 * eta - 12 * Math.log(2 * y)];
}

/** The attractor point: where the moduli are at the horizon. */
export const attractor = ([n, m, l]: Charges): Vec2 => [
  l / (2 * m),
  Math.sqrt(4 * n * m - l * l) / (2 * m),
];

/** The point that is as far from one wall of a tile as from the others. */
export function middle({ cusps }: Tile): Vec2 {
  const [a, b, c] = [0, 1, 2].map((i) =>
    cusps.reduce((sum, [p, q]) => sum + [p * p, p * q, q * q][i], 0),
  );
  return [b / c, Math.sqrt(a * c - b * b) / c];
}

/** The walls opposite to the cusps, each as A|t|² + B Re t + C = 0, which is positive in the tile. */
export const walls = (tile: Tile): Vec3[] =>
  tile.cusps.map(([u, v], k) => {
    const [[p, q], [r, s]] = pair(tile, k).ends;
    const sign = Math.sign((q * u - p * v) * (s * u - r * v));
    return [sign * q * s, -sign * (q * r + p * s), sign * p * r];
  });
/** The (hyperbolic) sine of the distance from a wall. */
export const beyond = ([A, B, C]: Vec3, [x, y]: Vec2): number =>
  (A * (x * x + y * y) + B * x + C) / y;

/** The tile in which a point lies. */
export function tileAt(t: Vec2, charges: Charges): Tile {
  for (let tile = first(charges); ;) {
    const k = walls(tile).findIndex((w) => beyond(w, t) < -1e-12);
    if (k < 0) return tile;
    tile = across(tile, k);
  }
}

/**
 * Where the two halves of a pair are drawn on their wall, seen from t: as far on either side of the point
 * nearest to t as sinh s = 1/sinh d, with the distance d from the wall. Their true distance in space, in
 * units of |Q_R ∧ P_R|^(−½), is |Q·P|/sinh d (0806.2337, eq. 3.9).
 */
export function halves({ ends, product }: Pair, t: Vec2): { at: Vec2[]; distance: number } {
  // By z = (q t − p)/(s t − r) the wall is the line from 0 to ∞.
  const [[p, q], [r, s]] = ends;
  const [a, b, c, d] = [q * t[0] - p, q * t[1], s * t[0] - r, s * t[1]];
  const slope = Math.max(Math.abs(a * c + b * d) / Math.abs(b * c - a * d), 1e-9);
  const size = Math.hypot(a, b) / Math.hypot(c, d);
  const apart = Math.exp(Math.asinh(1 / slope));
  const at = [size / apart, size * apart].map((h): Vec2 => {
    const w = q * q + s * s * h * h;
    return [(p * q + r * s * h * h) / w, h / w];
  });
  return { at, distance: product / slope };
}
