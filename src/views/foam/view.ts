import { camera, choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { build } from '../../polytope/foam';
import { plumbing } from '../../recoupling/surgery';
import { turaevViro } from '../../recoupling/statesum';
import { UNIVERSES } from './universes';

type Name = keyof typeof UNIVERSES;

export const controls = {
  camera: camera([0.6, 0.3, 17], [0.02, 40]),
  universe: choice<Name>(
    { poincare: 'Poincaré', sphere: 'Sphere', lens: 'L(7, 1)', twin: 'L(7, 2)', ring: 'Ring' },
    'poincare',
    'Universe',
    '',
    { when: () => false },
  ),
  seeds: numbers([1, 0, 0, 0, 1], [[-9, 9]], [5, 45]),
  flight: slider(0, 1, 0.012, 'Flight', 'Once round the universe, which is closed', {
    step: 0.001,
  }),
  sheet: slider(0, 1, 0, 'Sheet of light', 'Where it cuts the films a spin network lights up'),
  spins: toggle(
    false,
    'Show the spins',
    'One choice, drawn by its weight in the sum; those with a negative weight are never drawn',
  ),
  level: slider(
    3,
    9,
    5,
    'Level r',
    'Spins end at r/2 − 1; a large r is a small cosmological constant',
    {
      step: 2,
    },
  ),
};

/** Seeds of the scenes: four or three numbers for the place and one for the size of each bubble. */
const ONE = [1, 0, 0, 0, 1];
const PAIR = [...ONE, 0, 0, 1, 0, 1];
const Q = 0.559;
// prettier-ignore
const FOUR = [...ONE, -0.25, Q, Q, Q, 1, -0.25, Q, -Q, -Q, 1, -0.25, -Q, Q, -Q, 1, -0.25, -Q, -Q, Q, 1];
// prettier-ignore
const EIGHT = [...ONE, -0.162, 0.629, -0.446, 0.616, 1, -0.026, -0.367, 0.573, 0.732, 1, 0.017, 0.314, -0.634, -0.707, 1,
  0.064, 0.731, 0.663, -0.144, 1, 0.027, -0.709, -0.659, 0.249, 1, -0.989, -0.064, 0.07, -0.111, 1, 0.064, -0.556, 0.461, -0.689, 1];
// prettier-ignore
const LAYERS = [-0.452, -0.456, -0.163, 1, 0.714, -0.497, -0.052, 1, -0.689, 0.868, 0.297, 1, -0.867, 0.381, -1.176, 1];

const scene = (
  universe: Name,
  seeds: number[],
  flight: number,
  eye: number[],
  level = 5,
  spins = false,
) => ({
  universe,
  seeds,
  flight,
  camera: eye,
  level,
  spins,
  sheet: spins ? 0.5 : 0,
});

/** The sum over the foam of these seeds. */
const sum = (name: Name, seeds: number[], r: number) => () => {
  const universe = UNIVERSES[name].make();
  const n = universe.dimensions + 1;
  const list = Array.from({ length: seeds.length / n }, (_, i) => ({
    at: universe.tidy(seeds.slice(i * n, i * n + n - 1)),
    size: seeds[i * n + n - 1],
  }));
  return turaevViro(build(universe, list)!, r);
};

export default view({
  mathematics: 'theorem',
  physics: 'toy',
  standing: md`
This is quantum gravity in three dimensions of space, without time, and with a positive cosmological constant. There gravity has no waves and no forces, so that only the shape of the universe as a whole is left to be summed over. In four dimensions no such sum is known that is gravity.
  `,
  cheats: md`
How bubbles are joined means something, and so do the spins; the size of a bubble, the curve of a film and the colours of the soap do not. A closed universe does not fit into flat space, so the picture keeps its angles and stretches its lengths, and shows each thing in all its copies. The window belongs to our room, not to that universe. The sheet of light may be laid in any way, and is not a moment of time. Some choices of spins count negatively in the sum, and these are never shown: for $L(7,2)$ at $r=7$ they cancel all the others. With very many bubbles there are too many terms to add up.
  `,
  about: md`
    A spin foam is a history of quantum space. Its films carry spins, three films meet in each border, and each corner contributes a 6j symbol, the number that lives in the sea under the egg. To get an amplitude one sums over all spins on all films.

    Here the foam fills a closed universe. Take a {gold|lamp} and push its bubble: films shrink to nothing and new ones open. Touch a corner, and a bubble grows there. The foam changes, and the **sum over all spins** does not, in any of its twelve digits: it depends on the universe and the level alone. This is what independence from any lattice looks like when it is exact.

    The first universe is Poincaré's sphere: one dodecahedron whose opposite faces are glued after a tenth of a turn. You see its single bubble 120 times. Its foam has six films, ten borders and five corners, and no smaller one exists. Once it was proposed as the shape of our own universe [astro-ph/0310253].

    The spaces $L(7,1)$ and $L(7,2)$ are twins. Their foams look the same, fourteen bubbles of which seven are copies of one; only the rule differs for which copy is which. At the level $r = 7$ the sum gives a half for one and nothing for the other. _Show the spins_, and you see two patterns.

    The _sheet of light_ cuts the foam in a spin network, a state of quantum space. Where the sheet passes a corner, the network reconnects. A new version of this sum with continuous spins is studied now, for gravity in three dimensions with a negative cosmological constant [2507.11652]; for four dimensions see [2607.22412].
  `,
  controls,
  actions: {
    blow: ['Blow a bubble', 'At a corner, where four bubbles meet: or touch one in the picture'],
    fly: ['Fly', 'Round the universe, until you press again'],
  },
  scenes: {
    "Poincaré's sphere": scene('poincare', ONE, 0.012, [0.6, 0.3, 17]),
    Inside: scene('poincare', ONE, 0.013, [1.2, 0.2, 5.5]),
    'Four bubbles': scene('sphere', FOUR, 0, [0.7, 0.35, 6]),
    'A spin network': scene('sphere', EIGHT, 0, [0.6, 0.6, 7], 5, true),
    'L(7, 1)': scene('lens', PAIR, 0.05, [0.9, 0.35, 8], 7),
    'L(7, 2)': scene('twin', PAIR, 0.05, [0.9, 0.35, 8], 7),
    'S² × S¹': scene('ring', LAYERS, 0, [0.6, 0.3, 9]),
  },
  claims: [
    claim(
      md`
The sum over all spins depends only on the space that the foam fills
      `,
      'theorem',
      md`
Turaev and Viro 1992, [doi:10.1016/0040-9383(92)90015-A](https://doi.org/10.1016/0040-9383%2892%2990015-A); as we sum it: [1701.07818]
      `,
    ),
    claim(
      md`
Any foam of a space becomes any other by moves in which 2 corners turn into 3, or 1 into 4, and back
      `,
      'theorem',
      md`
Pachner 1991, [doi:10.1016/S0195-6698(13)80080-7](https://doi.org/10.1016/S0195-6698%2813%2980080-7)
      `,
    ),
    claim(
      md`
The sum is the absolute square of that of Witten's Chern-Simons theory, which can be found by surgery on knots
      `,
      'theorem',
      md`
Roberts 1995, [doi:10.1016/0040-9383(94)00053-0](https://doi.org/10.1016/0040-9383%2894%2900053-0); [1701.07818]
      `,
    ),
    claim(
      md`
The foam of the dodecahedron, with five corners, is the smallest of Poincaré's sphere
      `,
      'theorem',
      md`
the census of the program Regina; the theory: [math/0405250]
      `,
    ),
    claim(
      md`
$L(7,1)$ and $L(7,2)$ are different spaces
      `,
      'theorem',
      md`
[math/0011119]
      `,
    ),
    claim(
      md`
For large spins the sum becomes the path integral of gravity in three dimensions with the cosmological constant $4\pi^2/r^2$, in units in which the spin $j$ is the length $j+\tfrac12$
      `,
      'established',
      md`
Mizoguchi and Tada, [hep-th/9110057]
      `,
    ),
    claim(
      md`
A film between two bubbles of the 3-sphere carries the spin $j$ with a probability proportional to the square of its quantum dimension
      `,
      'theorem',
      md`
films that touch no knot: [math/0411281]
      `,
    ),
  ],
  oracles: [
    oracle(
      "Poincaré's sphere, r = 5",
      sum('poincare', ONE, 5),
      0.9472135955,
      1e-10,
      'the program Regina, from its own triangulation',
    ),
    oracle(
      'The same with two bubbles, fifteen corners, r = 7',
      sum('poincare', [...ONE, 0.3, 0.5, -0.4, 0.7, 1], 7),
      0.71777981,
      1e-8,
      'the same',
    ),
    oracle(
      'The 3-sphere with eight bubbles, r = 5',
      sum('sphere', EIGHT, 5),
      0.4 * Math.sin(Math.PI / 5) ** 2,
      1e-12,
      md`
$\tfrac{2}{r}\sin^2\tfrac{\pi}{r}$, [1701.07818]
      `,
    ),
    oracle('L(7, 1), r = 7', sum('lens', PAIR, 7), 0.5, 1e-12, 'Regina, and surgery'),
    oracle('L(7, 2), r = 7', sum('twin', PAIR, 7), 0, 1e-12, 'Regina, and surgery'),
    oracle('S² × S¹: one state', sum('ring', LAYERS, 5), 1, 1e-12, 'Regina'),
    oracle(
      "Poincaré's sphere by surgery on eight unknots, r = 5",
      () => plumbing(UNIVERSES.poincare.surgery, 5),
      0.9472135955,
      1e-10,
      'the state sum of Regina',
    ),
  ],
  threads: [
    ['egg', 'shows one corner of this foam: a tetrahedron and its 6j symbols'],
    ['hinge', 'glues in four dimensions, where gravity is not topological'],
  ],
  picture: () => import('./picture'),
});
