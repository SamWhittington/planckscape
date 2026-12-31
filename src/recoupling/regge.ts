/**
 * The 6j symbol as gravity in three dimensions sees it: a wave whose phase is Regge's action of the
 * tetrahedron with the edges j + 1/2 (Ponzano and Regge; proved by Roberts, math-ph/9812013). At a
 * level r the tetrahedron lies in a sphere of circumference r (Taylor and Woodward, math/0305113).
 */
import { quantum, type Four } from './node';

/** Places and weights of Gauss's rule on (0, 1), enough for six digits of the phase. */
const GAUSS = [
  [0.0130467357, 0.0333356722],
  [0.0674683167, 0.0747256746],
  [0.1602952159, 0.1095431813],
  [0.2833023029, 0.1346333597],
  [0.4255628305, 0.1477621124],
  [0.5744371695, 0.1477621124],
  [0.7166976971, 0.1346333597],
  [0.8397047841, 0.1095431813],
  [0.9325316833, 0.0747256746],
  [0.9869532643, 0.0333356722],
];

/** The cosine of a triangle's angle between two sides, opposite the third; e is 1 over the radius. */
const corner = (third: number, a: number, b: number, e: number): number =>
  e === 0
    ? (a * a + b * b - third * third) / (2 * a * b)
    : (Math.cos(e * third) - Math.cos(e * a) * Math.cos(e * b)) /
      (Math.sin(e * a) * Math.sin(e * b));

/** The angle between the normals of the two faces that meet in `edge`; the faces go on with a, b and c, d. */
function bend(edge: number, [a, b, c, d]: Four, other: number, e: number): number {
  const [x, y] = [corner(b, edge, a, e), corner(d, edge, c, e)];
  const z = corner(other, a, c, e);
  const size = Math.sqrt(Math.max(0, (1 - x * x) * (1 - y * y)));
  return Math.PI - Math.acos(Math.max(-1, Math.min(1, (z - x * y) / size)));
}

/**
 * Regge's action of the tetrahedron whose edges a, b, c, d go round, with the diagonals p and s: the
 * sum of edges times angles and, where space is curved, twice the volume. By Schläfli's formula that
 * is the mean of the plain sum over all smaller copies.
 */
export function action([a, b, c, d]: Four, p: number, s: number, r = Infinity): number {
  const sum = (e: number) =>
    p * bend(p, [a, b, d, c], s, e) +
    s * bend(s, [a, d, b, c], p, e) +
    a * bend(a, [p, b, d, s], c, e) +
    b * bend(b, [a, p, s, c], d, e) +
    c * bend(c, [p, d, b, s], a, e) +
    d * bend(d, [s, a, c, p], b, e);
  if (r === Infinity) return sum(0);
  return GAUSS.reduce((S, [t, w]) => S + w * sum((2 * Math.PI * t) / r), 0);
}

/** The formula for an entry of `sixJs`, at the height q of the shape with these diagonals: 0 outside. */
export const wave = (node: Four, k: number, l: number, q2: number, r = Infinity): number => {
  if (q2 <= 0) return 0;
  const edges = node.map((j) => j + 0.5) as unknown as Four;
  const size = quantum(2 * k + 1, r) * quantum(2 * l + 1, r);
  const phase = action(edges, k + 0.5, l + 0.5, r) + Math.PI / 4;
  return (Math.sqrt(size) * Math.cos(phase)) / Math.sqrt(2 * Math.PI * Math.sqrt(q2));
};
