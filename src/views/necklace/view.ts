import { camera, choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { fault, small } from './check';
import { critical, SLICES } from './history';
import { pack, sizes } from './skin';
import { Universe } from './universe';

export const controls = {
  camera: camera([-1.35, 0.16, 28.5], [4, 60]),
  k0: slider(
    0,
    8,
    3,
    'Weakness of gravity, k₀',
    'The length of an edge by four times the bare Newton constant: to the right gravity is weaker',
    { step: 0.05 },
  ),
  age: slider(
    0,
    10000,
    1000,
    'Age, in sweeps',
    'One sweep is one attempt at a change for each tetrahedron: time of the computer, not of the universe',
    { step: 10 },
  ),
  size: choice(
    { 8000: '8 000', 16000: '16 000' },
    '8000',
    'Tetrahedra',
    'About so many; the number fluctuates a little',
  ),
  /** The bead that the eye looks at from nearby. */
  chosen: numbers([16], [[0, SLICES - 1]]),
  seed: numbers([1], [[1, 9999]]),
};
const plain = {
  camera: controls.camera.value,
  k0: 3,
  age: 1000,
  size: '8000',
  chosen: [16],
  seed: [1],
} as const;

/** The first thing wrong with a universe after a million attempts, as a number: 0 is nothing. */
const broken = (): number => {
  const u = new Universe(8, 3000, 5);
  u.couple({ k0: 3, k3: critical(3) });
  u.run(1e6);
  return fault(u) === undefined ? 0 : 1;
};
/** Two tips joined to a waist of n corners. */
const pyramid = (n: number): Int32Array =>
  Int32Array.from({ length: 6 * n }, (_, i) => {
    const k = Math.floor(i / 6);
    return [k, (k + 1) % n, n, k, (k + 1) % n, n + 1][i % 6];
  });

export default view({
  mathematics: 'numerical',
  error: 'chance alone; three small moments agree with an exact count to 0.4 %',
  physics: 'proposal',
  standing: md`
That gravity is such a sum over causal triangulations is the proposal of one school. This is its model with two dimensions of space, where gravity has no waves; whether it has the right limit for fine triangles is not proved.
  `,
  cheats: md`
A space of three dimensions glued from tetrahedra has no shape that one could draw: the ring shows the order of the moments, not how one bead is joined to the next. All triangles are equal in truth; on a bead they keep their pattern, not their size, and many crowd where you see gold dust. The universe does not form before your eyes: at first we hold it to the shape of a round sphere, and at age 0 we let go. Time is imaginary, and one history means nothing, only averages over very many do.
  `,
  about: md`
    Here the path integral of gravity is a sum over all ways to glue equal tetrahedra in layers. **Each bead is space at one moment**, a sphere: its area is the number of its triangles, and the {gold|wires} are its true triangulation, drawn so that circles round the corners touch. The enamel is {white|white} where space curves like a ball, {blue|blue} where it is nearly flat and {violet|violet} where it curves like a saddle. Tetrahedra with two corners in each of two moments tie them together: the {gold|link} between two beads is as thick as these are many.

    **Let it live.** A computer proposes changes and accepts them so that each triangulation comes as often as its weight $e^{-S}$ asks. Only the number of all tetrahedra is held, and yet the beads order themselves into one universe that swells and shrinks, closed by a thin thread. (Even from equal beads it forms, but only after some 20 000 sweeps.) Its volume, averaged over long runs, follows $\cos^2 t$, as for a round sphere: de Sitter space in imaginary time. In our runs with 16 000 tetrahedra this curve misses the mean by 0.6 % of its height and a bell curve by 1.7 %; with 8000 one cannot decide. The run you see is too short to show it.

    **Take a bead and pull it outwards**, and gravity becomes weaker. At $k_0\approx5.55$ the ties drop at once to almost none, the moments forget one another, and the universe falls apart into loose beads of any size. This number is ours; that the transition is of first order was found in [hep-th/0011276] and [2208.12718].

    With three dimensions of space the model has further phases, and a line of second order where a limit of ever finer triangles may exist [1108.3932]. What curvature means in so rough a space is studied first in two dimensions [2407.18120]; whether that limit is the one of asymptotic safety [2408.07808], is being worked out now; [2604.05641] is a recent review.
  `,
  controls,
  actions: {
    live: ['Let it live', 'It fluctuates until you press again'],
    again: ['Another universe', 'The same laws, other dice'],
  },
  scenes: {
    'One universe': { ...plain },
    'Loose beads': { ...plain, k0: 7 },
    'At the edge': { ...plain, k0: 5.5, age: 3000 },
    'One moment': { ...plain, age: 2000, chosen: [15], camera: [-1.45, 0.12, 6.5] },
    'Twice as large': { ...plain, size: '16000' },
  },
  repair: (s) => ({
    ...s,
    age: Math.round(s.age),
    chosen: s.chosen.map(Math.round),
    seed: s.seed.map(Math.round),
  }),
  claims: [
    claim(
      md`
Circles round the corners can touch as the edges say, in one way but for maps of the sphere that keep angles
      `,
      'theorem',
      md`
Koebe, Andreev and Thurston; the way chosen here, with the mean of all points of touch in the centre, is Springborn's [math/0401005]
      `,
    ),
    claim(
      md`
Each triangulation comes with the weight $e^{k_0N_0-k_3N_3}$, held near a given volume
      `,
      'exact',
      md`
The moves of Brunekreef, Görlich and Loll [2310.16744], eqs. 23 to 29; tested against a count of all small ones
      `,
    ),
    claim(
      md`
Up to $k_0\approx5.55$ there is one extended universe, beyond it loose moments; the transition is of first order
      `,
      'numerical',
      md`
Our runs. [2208.12718] found 6.24, and [hep-th/0011276] with another program 6.64, which we cannot explain. The program published with [2310.16744] accepts new vertices half as often as its eq. 26 says, so its $k_0$ is ours $+\ln2$
      `,
    ),
    claim(
      md`
The mean volume of 16 000 tetrahedra at $k_0=3$ follows $\cos^2$ better than a bell curve
      `,
      'numerical',
      md`
Our runs, 740 000 sweeps in all. In 2001 the authors found both of comparable quality [hep-th/0011276]; for three dimensions of space see [0807.4481]
      `,
    ),
    claim(
      md`
Sums over causal triangulations define quantum gravity
      `,
      'proposal',
      md`
The review [2604.05641] makes the case; the limit of fine triangles is not established
      `,
    ),
  ],
  oracles: [
    oracle(
      'Three moments, k₀ = 2, k₃ = 1.7: how often 13 vertices for each time with 12',
      () => small(2, 1.7, 1.2e7).ratio,
      0.247368,
      0.02,
      'an exact count of all fillings between two small spheres',
    ),
    oracle(
      'The same: tetrahedra that tie two smallest moments, on average',
      () => small(2, 1.7, 6e6).ties,
      4.806404,
      0.02,
      'the same count',
    ),
    oracle(
      'For k₀ = 0, k₃ = 1.4: ties on average',
      () => small(0, 1.4, 6e6).ties,
      5.116143,
      0.03,
      'the same count',
    ),
    oracle(
      'Faults in 3000 tetrahedra after a million attempts',
      broken,
      0,
      0.5,
      'every face in two tetrahedra, every moment a sphere, Euler number 0',
    ),
    oracle(
      'Radius of the circle at a tip over a ring of ten that touch',
      () => sizes(pack(pyramid(10), 12))[10],
      Math.PI / 2 - Math.PI / 10,
      1e-9,
      'π/2 − π/10, by symmetry',
    ),
  ],
  threads: [
    ['atoms', 'builds spacetime from order alone'],
    ['rope', 'sums over round universes only, and does it exactly'],
    ['flow', 'looks for the fixed point that such universes need, by equations'],
  ],
  picture: () => import('./picture'),
});
