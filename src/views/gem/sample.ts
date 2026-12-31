/**
 * Random spheres with n cusps, by the measure of Weil and Petersson. Cut along all points that have two shortest
 * ways to one cusp, such a surface is a cubic tree with a cusp at each end and an angle between 0 and π in each corner:
 * the angles round a vertex sum to 2π, and the two opposite an inner edge to more than π. In them the measure is flat
 * (Budd and Curien 2508.18792). So the tree is a branching process, whose types are angles.
 */
import { chance } from '../../maths/random';

/** The first zero of the Bessel function J₀: with it, long trees are as likely as they can be. */
const ZERO = 2.404825557695773;
const Z = (ZERO / (2 * Math.PI)) ** 2;
/** √Z J₁(2θ√Z) / θ, which counts the trees below an edge of the type θ. */
export function trees(theta: number): number {
  const q = -theta * theta * Z;
  let [term, sum] = [1, 1];
  for (let k = 1; Math.abs(term) > 1e-17; k++) sum += term *= q / (k * (k + 1));
  return Z * sum;
}
/** The weight of an end. */
export const END = trees(Math.PI);

/** Triangles of a surface glued to a sphere, by the tree: see `Surface` in rivin.ts. */
export interface Branching {
  /** For each vertex of the tree its edges: down, to the left and to the right; 0 is the edge at which it hangs. */
  forks: [down: number, left: number, right: number][];
  /** For each edge the logarithm of a length: how far from the first cusp it is cut off there. */
  lengths: number[];
  /** The edges that end at a cusp. */
  ends: number[];
}

/** A surface with this many cusps, at least three. */
export function branching(cusps: number, seed: number): Branching {
  const { uniform } = chance(seed, cusps);
  for (;;) {
    const forks: Branching['forks'] = [];
    const [lengths, ends] = [[0], [0]];
    const open: [theta: number, edge: number][] = [[0, 0]];
    while (open.length && ends.length + open.length < cusps) {
      const [theta, edge] = open.pop()!;
      if (uniform() * trees(theta) < END) {
        ends.push(edge);
        continue;
      }
      let a: number;
      let b: number;
      do {
        a = Math.PI * uniform();
        b = Math.PI * uniform();
      } while (a + b <= theta || a + b >= Math.PI || uniform() * Z * Z > trees(a) * trees(b));
      const s = Math.sin(a + b);
      const left = lengths.push(lengths[edge] + Math.log(Math.sin(b) / s)) - 1;
      const right = lengths.push(lengths[edge] + Math.log(Math.sin(a) / s)) - 1;
      forks.push([edge, left, right]);
      open.push([a, right], [b, left]);
    }
    if (!open.length && ends.length === cusps - 1) return { forks, lengths, ends };
  }
}
