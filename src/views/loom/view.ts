import { camera, choice, claim, numbers, oracle, slider, view } from '../../app/view';
import {
  blocks,
  contract,
  cusped,
  GROUPS,
  homomorphisms,
  surfaces,
  volume,
  type Group,
} from './count';
import { recut } from './pants';
import { LEAST, LONGEST, MOST, read, write } from './surface';

const options = Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, g.name])) as Record<
  Group,
  string
>;
type Theory = 'blocks' | 'group' | 'universes' | 'volume';
const is = (theory: Theory) => (s: { theory: string }) => s.theory === theory;

/** The state of a surface: places, joins, and the length and twist of each cuff that is not 2 and ½. */
function sewn(spots: number[], joins: number[], shape: Record<number, [number, number]> = {}) {
  const all = joins.flatMap((d, c) => shape[c] ?? shape[d] ?? [2, 0.5]);
  const chosen = Math.max(
    0,
    joins.findIndex((d) => d >= 0),
  );
  return {
    spots,
    joins,
    shape: all,
    chosen: [chosen],
    length: all[2 * chosen],
    twist: all[2 * chosen + 1],
  };
}
const THETA = sewn([-1.15, 0, 0, 1.15, 0, Math.PI], [3, 5, 4, 0, 2, 1], {
  0: [2, 0.62],
  1: [2.6, 0.5],
  2: [2.6, 0.5],
});

export const controls = {
  camera: camera([-1.35, 0.95, 10.5], [3, 30], [0.05, 1.55]),
  spots: numbers(THETA.spots, [[-12, 12]], [3, 3 * MOST]),
  joins: numbers(THETA.joins, [[-1, 3 * MOST - 1]], [3, 3 * MOST]),
  shape: numbers(THETA.shape, [[-1, LONGEST]], [6, 6 * MOST]),
  chosen: numbers(THETA.chosen, [[0, 3 * MOST - 1]]),
  theory: choice<Theory>(
    { blocks: 'Blocks', group: 'Group', universes: 'Universes', volume: 'Gravity' },
    'blocks',
    'Theory',
    'What the surface counts',
  ),
  level: slider(1, 8, 2, 'Level k', 'Of SU(2): spins go up to k/2', {
    step: 1,
    when: is('blocks'),
  }),
  spin: slider(0, 8, 0, 'Twice the spin on every end', 'Zero is as if the ends were closed', {
    step: 1,
    when: is('blocks'),
  }),
  group: choice<Group>(
    options,
    'Q8',
    'Finite group',
    'Into which the paths on the surface are mapped',
    {
      when: is('group'),
    },
  ),
  weight: slider(2, 20, 2, 'exp(2S₀)', 'Each handle divides the weight of a surface by this', {
    step: 1,
    when: is('universes'),
  }),
  length: slider(LEAST, LONGEST, THETA.length, 'Length of the chosen cuff', 'Of the geodesic', {}),
  twist: slider(-1, 2, THETA.twist, 'Its twist', 'In turns: at ½ the seams of both sides meet', {}),
};

const eye = [-1.35, 0.95, 10.5];
const GLASSES = sewn([-1.12, 0, 0, 1.12, 0, Math.PI], [3, 2, 1, 0, 5, 4]);
/** One in the middle and three round it. */
const THREE = sewn(
  [
    0,
    0,
    Math.PI / 2,
    ...[90, 210, 330].flatMap((a) => {
      const f = (a * Math.PI) / 180;
      return [2.25 * Math.cos(f), 2.25 * Math.sin(f), f + Math.PI];
    }),
  ],
  [3, 6, 9, 0, 11, 7, 1, 5, 10, 2, 8, 4],
);

export default view({
  mathematics: 'theorem',
  physics: 'toy',
  standing: md`
The numbers are theorems of mathematics. As gravity these are cousins of the real problem: in two dimensions Einstein's equations say nothing, and what is left is to sum over the shapes of space. That such a sum is an average over many quantum theories is proved for the simplest of these models. For Jackiw-Teitelboim gravity it holds order by order in the number of handles, and what completes the sum is not unique.
  `,
  cheats: md`
**The shape in space is only a carrier.** No closed surface of constant negative curvature fits smoothly into flat space of three dimensions, so the lengths and angles that you see are not those of the hyperbolic surface. True is the pattern painted on it: which seams and altitudes there are, in which proportions their feet divide each cuff, and by how much the feet on both sides are twisted. A longer cuff is drawn thicker, but not in proportion, and where a handle passes over another means nothing. Three of the theories do not look at lengths at all.
  `,
  about: md`
    Every compact orientable surface, except the sphere, disc, annulus and torus, can be cut into pairs of pants, and most in many ways. Pull an {gold|open cuff} to another one, and they are sewn together. Touch a {gold|ring}, and it opens; drag the ring sideways, and you twist it. **The number below** is what a theory says of the surface. _Cut it another way_ and the number stays, for it belongs to the surface and not to the cuts.

    _Blocks_ are the states of $SU(2)$ Chern-Simons theory, two copies of which have the equations of Euclidean gravity in three dimensions with a positive $\Lambda$: each cuff carries a spin, and each pair of pants allows some triples. _Group_ counts the ways to give each closed path an element of a finite group, so that paths in turn multiply. With $D_4$ and $Q_8$ you get the same numbers on every surface, though the groups differ.

    _Universes_ is the model of Marolf and Maxfield. A surface is a history of small universes that part and join, and each handle costs a factor $e^{-2S_0}$. The sum over **all surfaces** with $n$ ends, divided by that over closed ones, is the mean of $d^n$, as if one had drawn a theory with $d$ states by lot. No surface knows of $d$, and yet it comes out a whole number [2002.08950].

    _Gravity_ gives the volume of all hyperbolic shapes that the surface can have: every length and every twist of every cuff, but each shape counted once, though infinitely many lengths and twists describe it. This is the heart of the path integral of Jackiw-Teitelboim gravity [1903.11115], which describes charged black holes close to zero temperature [2412.09537]. Mirzakhani found how to compute it by taking off one pair of pants after another. Here a new cut keeps the shape: the new cuff gets the length and the twist that it has on the same hyperbolic surface.

    What a sum over shapes of space averages over is an open question in higher dimensions; for three see [2601.07906].
  `,
  controls,
  actions: {
    add: ['Add pants', 'Sewn to an open cuff'],
    sew: ['Sew two ends', 'Or pull one end to another in the picture'],
    cut: ['Open the cuff', 'Or touch it in the picture'],
    recut: ['Cut it another way', 'The same surface with the same shape, cut along another curve'],
    remove: ['Take pants away', 'The last pair'],
  },
  scenes: {
    'Genus 2': { ...THETA, theory: 'blocks', level: 2, spin: 0, camera: eye },
    'Cut in another way': {
      ...GLASSES,
      theory: 'blocks',
      level: 2,
      spin: 0,
      camera: eye,
    },
    'Genus 3': { ...THREE, theory: 'group', group: 'Q8', camera: eye },
    'A torus with an end': {
      ...sewn([0, 0, Math.PI], [2, -1, 0], { 0: [2.4, 0.8], 1: [4, 0.5] }),
      theory: 'volume',
      camera: eye,
    },
    'All of genus 2': {
      ...sewn(GLASSES.spots, [3, 2, 1, 0, 5, 4], { 0: [5, 0.9], 1: [1.5, 0.5], 4: [3, 1] }),
      theory: 'volume',
      camera: eye,
    },
    'Baby universes': {
      ...sewn([0, 0, Math.PI / 2], [-1, -1, -1], { 0: [2, 0.5], 1: [3, 0.5], 2: [4, 0.5] }),
      theory: 'universes',
      weight: 2,
      camera: eye,
    },
  },
  repair: (s) => {
    const short = (x: number) => Number(x.toPrecision(5));
    const surface = read(s);
    const { lengths, twists } = surface.shape;
    const chosen = Math.min(Math.max(0, Math.round(s.chosen[0])), surface.joins.length - 1);
    for (const c of [chosen, surface.joins[chosen]])
      if (c >= 0) [lengths[c], twists[c]] = [short(s.length), short(s.twist)];
    const { spots, joins, shape } = write(surface);
    return {
      ...s,
      spots: spots.map(short),
      joins: [...joins],
      shape: shape.map(short),
      chosen: [chosen],
      spin: Math.min(s.spin, s.level),
    };
  },
  claims: [
    claim(
      md`
The number of labellings that the pants allow does not depend on how the surface is cut, and Verlinde's formula gives it from the genus and the ends
      `,
      'theorem',
      md`
Conjectured by Verlinde 1988, [doi:10.1016/0550-3213(88)90603-7](<https://doi.org/10.1016/0550-3213(88)90603-7>), and proved since, see Beauville [alg-geom/9405001]; here both are computed
      `,
    ),
    claim(
      md`
A closed surface of genus $g$ has $|G|\sum_R(|G|/\dim R)^{2g-2}$ homomorphisms into a finite group $G$
      `,
      'theorem',
      md`
Mednykh's formula, proved by cutting: [math/0703073]
      `,
    ),
    claim(
      md`
All surfaces with $n$ ends together, divided by all closed ones, weigh as much as the mean of $d^n$, where $d$ is drawn after Poisson with the mean $\lambda=e^{2S_0}/(1-e^{-2S_0})$
      `,
      'theorem',
      md`
Marolf and Maxfield [2002.08950], eqs. 3.9 to 3.19, with their choice $S_\partial=S_0$ for the weight of an end
      `,
    ),
    claim(
      md`
The lengths and twists of the cuffs describe every hyperbolic shape, each many times over, and the volume $\prod d\ell\,d\tau$, with the twist $\tau$ as a length along the cuff, is the same for every way to cut
      `,
      'theorem',
      md`
Wolpert 1985, [doi:10.2307/2374363](https://doi.org/10.2307/2374363)
      `,
    ),
    claim(
      md`
Mirzakhani's recursion gives these volumes. Tori with one end and closed surfaces of genus 2 all have a symmetry, for which each is counted as one half
      `,
      'theorem',
      md`
Mirzakhani 2006, [doi:10.1007/s00222-006-0013-2](https://doi.org/10.1007/s00222-006-0013-2); the half: [1903.11115], after eq. 59, for the torus; for genus 2 by the symmetry that turns every such surface over
      `,
    ),
    claim(
      md`
Jackiw-Teitelboim gravity weighs a surface with this volume, and its sum over genus is that of a matrix integral
      `,
      'toy',
      md`
Saad, Shenker and Stanford [1903.11115]; lectures: [2412.09537]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Blocks of genus 2 at level 2, from three seams',
      () => Number(contract(blocks(2, 0), THETA.joins)),
      10,
      0,
      md`
Verlinde's formula: $\tfrac16(k+1)(k+2)(k+3)$
      `,
    ),
    oracle(
      'The same, cut into two loops and a bridge',
      () => Number(contract(blocks(2, 0), GLASSES.joins)),
      10,
      0,
      'the same formula',
    ),
    oracle(
      'Homomorphisms of genus 3 into the 60 rotations of the icosahedron',
      () => Number(homomorphisms('A5', THREE.joins)),
      801_081_660,
      0,
      'a program that counts them one by one',
    ),
    oracle(
      'All surfaces with three ends for exp(2S₀) = 2',
      () => Number(surfaces(2, 3)[0]),
      116,
      0,
      md`
$\lambda+3\lambda^2+\lambda^3$ with $\lambda=4$, [2002.08950], eq. 3.16
      `,
    ),
    oracle(
      'Volume for a torus with ends of the lengths 1 and 2',
      () => volume(1, [1, 2]),
      ((4 * Math.PI ** 2 + 5) * (12 * Math.PI ** 2 + 5)) / 192,
      1e-9,
      md`
[1903.11115], eq. 59
      `,
    ),
    oracle(
      'Volume of genus 3 by π¹²',
      () => Number(cusped(3, 0)[0]) / Number(cusped(3, 0)[1]),
      176557 / 1209600,
      1e-15,
      'Mirzakhani’s recursion as integrals, by a program for algebra',
    ),
    oracle(
      'Cut another way twice: the first cuff has its length again',
      () => {
        const { joins, shape } = read(THETA);
        const [other, there] = recut(joins, shape, 0)!;
        return recut(other, there, 0)![1].lengths[0];
      },
      2,
      1e-9,
      'the geometry of the plane',
    ),
  ],
  threads: [
    [
      'foam',
      'does the same one dimension higher: a sum over spins that depends on the space alone',
    ],
    ['bubbles', 'hangs spheres between beads, whose meetings are counted too'],
  ],
  picture: () => import('./picture'),
});
