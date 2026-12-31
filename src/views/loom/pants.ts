/**
 * Hyperbolic pairs of pants, and how they are sewn. A point of the plane is a vector p with
 * x² + y² − t² = −1; a straight line is the set of p with ⟨p, N⟩ = 0 for a vector N of length 1, and
 * ⟨p, N⟩ is the hyperbolic sine of the distance from it.
 */
import type { Vec3 } from '../../kernel/types';
import type { Joins } from './count';

export const inner = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] - a[2] * b[2];
/** Orthogonal to both: the common perpendicular of two lines, the line through two points. */
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[1] * b[0] - a[0] * b[1],
];
const mix = (a: Vec3, x: number, b: Vec3, y: number): Vec3 => [
  a[0] * x + b[0] * y,
  a[1] * x + b[1] * y,
  a[2] * x + b[2] * y,
];
const unit = (a: Vec3): Vec3 => mix(a, 1 / Math.sqrt(Math.abs(inner(a, a))), a, 0);
/** The point in which a vector of negative length meets the plane. */
const point = (a: Vec3): Vec3 => unit(a[2] < 0 ? mix(a, -1, a, 0) : a);
const next = (i: number) => (i + 1) % 3;

/** The length of the seam between the cuffs of lengths a and b, where the third has the length c. */
export const seam = (a: number, b: number, c: number): number =>
  Math.acosh(
    (Math.cosh(a / 2) * Math.cosh(b / 2) + Math.cosh(c / 2)) /
      (Math.sinh(a / 2) * Math.sinh(b / 2)),
  );

/**
 * One of the two right-angled hexagons of which a pair of pants is made. Its sides are by turns halves of
 * the cuffs i = 0, 1, 2 and the seams from cuff i to cuff i + 1. The altitudes, each perpendicular to a cuff and to the
 * seam opposite, meet in one point, and cut it into a piece for each cuff.
 */
export interface Hexagon {
  half: number[];
  cuffs: Vec3[];
  seams: Vec3[];
  altitudes: Vec3[];
  middle: Vec3;
  /** On each cuff the foot of its seam to the next one, and the direction from there along the hexagon. */
  corners: [at: Vec3, along: Vec3][];
}
export function hexagon(lengths: readonly number[]): Hexagon {
  const [a, b, c] = lengths;
  const [ab, bc, ca] = [seam(a, b, c), seam(b, c, a), seam(c, a, b)];
  // Lines whose products are −cosh of their distances, with the hexagon where all ⟨p, N⟩ are positive.
  const t = (Math.cosh(bc) + Math.cosh(ab) * Math.cosh(ca)) / Math.sinh(ab);
  const cuffs: Vec3[] = [
    [1, 0, 0],
    [-Math.cosh(ab), 0, -Math.sinh(ab)],
    [-Math.cosh(ca), Math.sqrt(1 + t * t - Math.cosh(ca) ** 2), -t],
  ];
  const seams = cuffs.map((n, i) => {
    const s = unit(cross(n, cuffs[next(i)]));
    // Lines that face each other across the hexagon have a negative product.
    return inner(s, cuffs[next(next(i))]) > 0 ? mix(s, -1, s, 0) : s;
  });
  // The seam opposite to cuff i begins at the next one.
  const altitudes = cuffs.map((n, i) => {
    const s = unit(cross(n, seams[next(i)]));
    return inner(s, cuffs[next(i)]) < 0 ? mix(s, -1, s, 0) : s;
  });
  const corners = cuffs.map((n, i): [Vec3, Vec3] => {
    const at = point(cross(n, seams[i]));
    return [at, seams[i]];
  });
  const middle = point(cross(altitudes[0], altitudes[1]));
  return { half: lengths.map((l) => l / 2), cuffs, seams, altitudes, middle, corners };
}

/** How far the foot of a point on cuff i lies from the corner with the seam to the next one. */
export function along({ corners }: Hexagon, i: number, p: Vec3): number {
  const [at, way] = corners[i];
  return Math.atanh(inner(p, way) / -inner(p, at));
}
/** The point of the piece of cuff i over the place x of the cuff, at a share of the way to the end of the piece. */
export function over(h: Hexagon, i: number, x: number, share: number): Vec3 {
  const [at, way] = h.corners[i];
  const foot = mix(at, Math.cosh(x), way, Math.sinh(x));
  // The piece ends where an altitude does that starts at one of the two other cuffs.
  const [n, j] = [h.cuffs[i], x < along(h, i, h.middle) ? next(next(i)) : next(i)];
  const far = Math.atanh(
    Math.min(1 - 1e-12, -inner(foot, h.altitudes[j]) / inner(n, h.altitudes[j])),
  );
  return mix(foot, Math.cosh(share * far), n, Math.sinh(share * far));
}
/** Where the piece of cuff i ends: from the seam on one side (0) to the middle (½) and to the other seam (1). */
export function rim(h: Hexagon, i: number, share: number): Vec3 {
  const j = share < 0.5 ? i : next(next(i));
  const foot = point(cross(h.seams[j], h.altitudes[next(next(j))]));
  const far = Math.acosh(Math.max(1, -inner(foot, h.middle)));
  const f = 1 - Math.abs(2 * share - 1);
  if (far < 1e-9) return foot;
  return mix(
    foot,
    Math.sinh((1 - f) * far) / Math.sinh(far),
    h.middle,
    Math.sinh(f * far) / Math.sinh(far),
  );
}

/**
 * The shape of a surface: the length of each cuff, and by which part of a turn its two sides are twisted. Whoever
 * leaves a pair of pants through a cuff finds the foot of the seam to the next cuff there, and on the other side
 * that of the other pants, by this part of the cuff to the left. Both sides of a cuff carry the same numbers.
 */
export interface Shape {
  lengths: number[];
  twists: number[];
}
/** The rest nearest to 0 of a number by whole turns. */
export const turn = (x: number, whole = 1): number => x - whole * Math.round(x / whole);

/**
 * The same surface, cut along another curve in place of the cuff c: the shortest that crosses c as seldom as
 * can be. Two pairs of pants exchange a cuff; in one pair sewn to itself the two circles of a torus change
 * places. Lengths and twists follow from the geometry of the plane.
 */
export function recut(
  joins: Joins,
  { lengths, twists }: Shape,
  c: number,
): [number[], Shape] | null {
  const d = joins[c];
  if (d < 0) return null;
  const [L, T] = [[...lengths], lengths.map((l, i) => l * twists[i])];
  const shift = (cuff: number, by: number, J: Joins) => {
    T[cuff] += by;
    if (J[cuff] >= 0) T[J[cuff]] += by;
  };
  const slot = (cuff: number, by: number) => 3 * Math.floor(cuff / 3) + ((cuff + by) % 3);
  const done = (J: number[]): [number[], Shape] => [
    J,
    { lengths: L, twists: T.map((t, i) => turn(t / L[i])) },
  ];
  const { sinh, cosh, acosh, asinh, sqrt, sign } = Math;
  const old = lengths[c];
  if (Math.floor(c / 3) === Math.floor(d / 3)) {
    const b = [0, 1, 2].map((k) => slot(c, k)).find((k) => k !== c && k !== d)!;
    const K = (l: number) => sqrt((cosh(l) + cosh(lengths[b] / 2)) / (cosh(l) - 1));
    const x = turn(T[c] - old / 2, old);
    const l = 2 * acosh(K(old) * cosh(x / 2));
    const y = -sign(x) * 2 * acosh(Math.max(1, cosh(old / 2) / K(l)));
    // The line of the end, and on it the feet of those of the old and of the new cuff: that one runs
    // through the middle of the seam from the cuff to itself, and through the old cuff half way round the twist.
    const N: Vec3 = [0, 1, 0];
    const on = (s: number): Vec3 => [sinh(s), 0, cosh(s)];
    const p = seam(old, lengths[b], old);
    const half = seam(old, old, lengths[b]) / 2;
    const end = mix(N, cosh(p), on(old / 2), sinh(p));
    const fresh = cross(mix(on(0), cosh(half), N, sinh(half)), on(x / 2));
    const foot = (line: Vec3) => point(cross(end, cross(end, line)));
    const [f, g] = [foot(N), foot(fresh)];
    const by = asinh(inner(cross(f, g), end));
    [L[c], L[d], T[c], T[d]] = [l, l, y + l / 2, y + l / 2];
    shift(b, by, joins);
    return done([...joins]);
  }
  const [a1, a2, b1, b2] = [slot(c, 1), slot(c, 2), slot(d, 1), slot(d, 2)];
  const far = (i: number, l: number, other: number) => seam(L[i], l, L[other]);
  const [p1, p2, q1, q2] = [far(a1, old, a2), far(a2, old, a1), far(b1, old, b2), far(b2, old, b1)];
  // The lines of a2 and b1 on either side of c, their feet x apart.
  const x = turn(T[c] - old / 2, old);
  const across = (p: number, q: number, by: number) =>
    acosh(cosh(p) * cosh(q) + sinh(p) * sinh(q) * cosh(by));
  const [D, E] = [across(p2, q1, x), across(p1, q2, x)];
  const l =
    2 * acosh(sinh(L[a2] / 2) * sinh(L[b1] / 2) * cosh(D) - cosh(L[a2] / 2) * cosh(L[b1] / 2));
  const [r1, r2, s2] = [far(a1, l, b2), far(a2, l, b1), far(b2, l, a1)];
  const A = seam(L[a1], L[a2], old);
  const B = seam(L[b1], L[b2], old);
  const y = -sign(x) * acosh(Math.max(1, (cosh(A) - cosh(r1) * cosh(r2)) / (sinh(r1) * sinh(r2))));
  // On the four other cuffs the twist is now counted from the foot of another seam.
  const foot = (q: number, by: number, whole: number) => asinh((sinh(q) * sinh(by)) / sinh(whole));
  shift(a2, foot(q1, x, D), joins);
  shift(b2, foot(p1, x, E), joins);
  shift(a1, -foot(r2, y, A), joins);
  shift(b1, -foot(s2, y, B), joins);
  T[c] = T[d] = y + l / 2;
  L[c] = L[d] = l;
  // (c, a1, a2) and (d, b1, b2) become (c, a2, b1) and (d, b2, a1).
  const from = new Map([
    [a1, a2],
    [a2, b1],
    [b1, b2],
    [b2, a1],
  ]);
  const to = new Map([...from].map(([k, v]) => [v, k]));
  const J = joins.map((_, i) => {
    const j = joins[from.get(i) ?? i];
    return to.get(j) ?? j;
  });
  const [L0, T0] = [[...L], [...T]];
  for (const [i, k] of from) [L[i], T[i]] = [L0[k], T0[k]];
  return done(J);
}
