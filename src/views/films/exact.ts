/**
 * The film between two circles in one plane, exactly (Drukker and Fiol; Krtouš and Zelnikov 1406.7659; Fonda,
 * Giomi, Salvio and Tonni 1411.3608). For circles round one middle with the radii `ratio` < 1 and 1 it is a surface of
 * revolution. With λ = z/ρ and a constant K it rises to λ² = m² = (K + √(K(K+4)))/2, and any two circles without a
 * common point are such a pair, seen through a conformal map, which is a motion of hyperbolic space.
 */
import type { Vec3 } from '../../kernel/types';

/** K at the least ratio for which there is a film; from 0 to here the film is stable. */
export const LAST_K = 2.961405163324;

/** For a greater constant of two discs, as `inversive` gives it, the joined film loses to the two half spheres. */
export const SNAP = 1.4097490015526;

const top = (K: number) => (K + Math.sqrt(K * (K + 4))) / 2;
/** J(t), the integral of λ²/((1+λ²)√(λ² + m² − K)) by the angle t, where λ = m sin t. */
function climb(K: number, t: number, steps = 64): number {
  const m2 = top(K);
  const f = (t: number) => {
    const l2 = m2 * Math.sin(t) ** 2;
    return l2 / ((1 + l2) * Math.sqrt(l2 + m2 - K));
  };
  const h = t / steps;
  let sum = f(0) + f(t);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return (sum * h) / 3;
}
/** The ratio of the radii of the two circles. */
export const ratioOf = (K: number): number => Math.exp(-2 * climb(K, Math.PI / 2));
/** The least ratio for which a joined film exists. */
export const LEAST = ratioOf(LAST_K);
/** The stable film for this ratio, which must be greater than the least. */
export function constantOf(ratio: number): number {
  let [low, high] = [0, LAST_K];
  for (let i = 0; i < 60; i++) {
    const K = (low + high) / 2;
    if (ratioOf(K) > ratio) low = K;
    else high = K;
  }
  return (low + high) / 2;
}

/** The complete elliptic integrals K and E of the parameter m, by means of arithmetic and geometric means. */
function elliptic(m: number): [number, number] {
  let [a, b, sum, power] = [1, Math.sqrt(1 - m), 1 - m / 2, 1 / 2];
  for (let i = 0; i < 40 && Math.abs(a - b) > 1e-16; i++) {
    const c = (a - b) / 2;
    [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    power *= 2;
    sum -= power * c * c;
  }
  return [Math.PI / (2 * a), (Math.PI / (2 * a)) * sum];
}
/** The finite part F of the area of the joined film: area = length of the rims / cutoff − F. */
export function finite(K: number): number {
  const m2 = top(K);
  const k2 = (1 + m2) / (2 + m2);
  const [first, second] = elliptic(k2);
  return (4 * Math.PI * (second - (1 - k2) * first)) / Math.sqrt(2 * k2 - 1);
}

/** Rows of places on the film between the circles of radius `ratio` and 1: ρ and z for each, from circle to circle. */
export function profile(K: number, rows: number, start: number): [number, number][] {
  const m = Math.sqrt(top(K));
  const ratio = ratioOf(K);
  const half = Math.floor(rows / 2);
  // Even steps of ln λ near the rims, and of t above: t = asin(start^(1 - u)…) mixed smoothly.
  const angles = Array.from({ length: half + 1 }, (_, i) => {
    const u = i / half;
    const a = Math.asin(start);
    return a * Math.exp(Math.log(Math.PI / 2 / a) * Math.min(1, u * (1.6 - 0.6 * u)));
  });
  const one = (t: number, R: number, sign: number): [number, number] => {
    const l = m * Math.sin(t);
    const rho = (R * Math.exp(sign * climb(K, t))) / Math.sqrt(1 + l * l);
    return [rho, l * rho];
  };
  return [
    ...angles.map((t) => one(t, ratio, 1)),
    ...angles
      .slice(0, -1)
      .reverse()
      .map((t) => one(t, 1, -1)),
  ];
}

/** Two circles on the line y = 0: middle and radius of each. */
export interface Pair {
  x1: number;
  r1: number;
  x2: number;
  r2: number;
}
/** |d² − r₁² − r₂²| / (2 r₁ r₂), which no conformal map changes; (ratio + 1/ratio) / 2 for circles round one middle. */
export const inversive = ({ x1, r1, x2, r2 }: Pair): number =>
  Math.abs((x2 - x1) ** 2 - r1 * r1 - r2 * r2) / (2 * r1 * r2);
export const ratioFor = (inversive: number): number =>
  inversive - Math.sqrt(Math.max(0, inversive * inversive - 1));

/** The motion that takes the film between circles round the origin, the outer one of radius 1, to that of the pair. */
export function carry(pair: Pair): (p: Vec3) => Vec3 {
  const { x1, r1, r2 } = pair;
  // Exactly round one middle there would be no radical axis.
  const x2 = Math.abs(pair.x2 - x1) < 1e-3 * r1 ? x1 + 1e-3 * r1 : pair.x2;
  const a = (x1 * x1 - r1 * r1 - x2 * x2 + r2 * r2) / (2 * (x1 - x2));
  const reach = Math.sqrt(Math.max(0, (a - x1) ** 2 - r1 * r1));
  // The two points that every circle of the pencil separates: p goes to 0 and q to infinity.
  const inside = (x: number, c: number, r: number) => Math.abs(x - c) < r;
  const small = r2 < r1 ? ([x2, r2] as const) : ([x1, r1] as const);
  const [p, q] = inside(a - reach, ...small) ? [a - reach, a + reach] : [a + reach, a - reach];
  const size = (x: number) => Math.abs((x - p) / (x - q));
  const outer = Math.max(size(x1 + r1), size(x2 + r2));
  return ([u, v, w]) => {
    const [x, y, z] = [u * outer - 1, v * outer, w * outer];
    const k = (q - p) / (x * x + y * y + z * z);
    return [q + k * x, -k * y, Math.abs(k) * z];
  };
}
