import { camera, choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { cloud, empty, lattice } from './cloud';
import { FREEZE, Order } from './order';

export const controls = {
  camera: camera([-1.571, 0.95, 3.6], [2, 12]),
  room: choice(
    { boost: 'Fly past them', cool: 'Cool chance' },
    'boost',
    'What to do',
    'Look at events from a moving ship; or let the action choose among random orders',
  ),
  rapidity: slider(
    -3.6,
    3.6,
    0,
    'Rapidity',
    'Its hyperbolic tangent is your speed by that of light',
    { step: 0.01, when: (s: { room: string }) => s.room === 'boost' },
  ),
  /** Where the golden atom lies, in light coordinates at rest. */
  chosen: numbers([-4.2, -3.6], [[-500, 500]]),
  cold: slider(
    0,
    3,
    2,
    'Cold',
    'In units of 1.66/Nε², at which very large orders freeze; these 48 atoms do at about 0.75',
    {
      step: 0.05,
      when: (s: { room: string }) => s.room === 'cool',
    },
  ),
  age: slider(0, 1, 0, 'How long it has been cooled', 'From a random order on', {
    step: 0.001,
    when: (s: { room: string }) => s.room === 'cool',
  }),
  seed: numbers([1], [[1, 9999]]),
};
const plain = {
  camera: controls.camera.value,
  room: 'boost',
  rapidity: 0,
  chosen: controls.chosen.value,
  cold: 2,
  age: 0,
  seed: [1],
} as const;
const chain = (cold: number, moves: number) => {
  const order = new Order(2, cold * FREEZE);
  order.move(moves);
  return Math.max(...order.layers());
};

export default view({
  mathematics: 'theorem',
  physics: 'proposal',
  standing: md`
That a random cloud singles out no state of motion is a theorem. That spacetime is such a cloud is the proposal of causal sets; it has no complete dynamics yet. The freezing is a computer experiment with orders of two dimensions, a toy in which no gravity acts.
  `,
  cheats: md`
A causal set has no picture. It knows only which atom comes before which; where the beads lie was put in by us. Each atom has infinitely many next neighbours, as near to its light cone as one likes, so all {gold|links} that you see end where the picture does. Cold is no temperature: it stands for one over Planck's constant, made imaginary so that a computer can throw dice. The action is smeared over neighbours, with $\varepsilon=0.5$.
  `,
  about: md`
    If spacetime is made of atoms, why do we not see it? A lattice would give itself away. **Fly** past the two diamonds: drag them sideways. Light runs along the diagonals for every observer, and each event moves along a hyperbola. The lattice, so even at rest, is torn into lines, with wide gaps between them: one could tell by looking who is at rest.

    In the random cloud every bead moves, and yet it looks **the same for ever**. In each diamond with room for three atoms there is none at all with the probability $e^{-3}$, whoever draws the diamond. It is a theorem that no way to choose a state of motion can be hidden even in a single cloud [gr-qc/0605006]. So spacetime can be discrete without breaking relativity.

    Touch a bead: all that comes {gold|after} it and {blue|before} it is coloured, and lines lead to those that come next. This _before_ is all that a causal set knows. Its volume is a number of atoms, its time the length of a chain, and its geometry must be read from that; how far this goes is being explored now [2612.06899], [2610.03247].

    **Cool chance**: here are 48 atoms in a random order. The action of Benincasa and Dowker [1001.2725] makes some orders rarer than others. Without it, nearly all look like a piece of flat spacetime. Beyond a certain cold they freeze abruptly into a few thick layers, mostly three or four: a universe that lasts for a few ticks [1110.6244]. Among all orders, not only those of two dimensions, almost every large one has just three layers, and why our universe does not look like that is the hard question of the subject.
  `,
  controls,
  actions: {
    play: ['Let it run', 'Fly ever faster, or cool on'],
    again: ['Another throw', 'A new random order'],
  },
  scenes: {
    'At rest': { ...plain },
    'At 96 % of light': { ...plain, rapidity: 1.95 },
    'A random order': { ...plain, room: 'cool' },
    Frozen: { ...plain, room: 'cool', age: 1 },
    'Kept warm': { ...plain, room: 'cool', cold: 0.5, age: 0.5 },
  },
  claims: [
    claim(
      md`
No rule can read a state of motion from a random cloud of events, not even from a single one
      `,
      'theorem',
      md`
Bombelli, Henson and Sorkin [gr-qc/0605006]
      `,
    ),
    claim(
      md`
The share of empty diamonds of area $V$ is $e^{-V}$ for every observer
      `,
      'theorem',
      md`
Poisson's law, and that a boost changes no area; [gr-qc/0605006]
      `,
    ),
    claim(
      md`
The action drawn on here has the integral of the curvature as its mean, for many atoms, up to a term from the boundary
      `,
      'established',
      md`
Benincasa and Dowker [1001.2725]; the boundary: [1011.5191]; for some fields its operator is said not to converge [2506.18745]
      `,
    ),
    claim(
      md`
Orders of two dimensions freeze abruptly, for many atoms at $\beta\approx1.66/N\varepsilon^2$
      `,
      'numerical',
      md`
Surya [1110.6244]; Glaser, O'Connor and Surya [1706.06432]
      `,
    ),
    claim(
      md`
Almost every large order has three layers, with a quarter, a half and a quarter of all atoms
      `,
      'theorem',
      md`
Kleitman and Rothschild 1975, [doi:10.1090/S0002-9947-1975-0369090-9](https://doi.org/10.1090/S0002-9947-1975-0369090-9)
      `,
    ),
    claim(
      md`
Spacetime is a causal set
      `,
      'conjecture',
      md`
Bombelli, Lee, Meyer and Sorkin 1987, [doi:10.1103/PhysRevLett.59.521](https://doi.org/10.1103/PhysRevLett.59.521)
      `,
    ),
  ],
  oracles: [
    oracle(
      'Empty diamonds of area 3 in the cloud at rapidity 2.5',
      () => empty(cloud, 2.5, 3),
      Math.exp(-3),
      0.015,
      md`
$e^{-3}$
      `,
    ),
    oracle(
      'The same in the lattice at rapidity 2',
      () => empty(lattice, 2, 3),
      0.669,
      0.02,
      'a separate count with 10⁶ diamonds',
    ),
    oracle(
      'The same in the lattice at rest',
      () => empty(lattice, 0, 3),
      0,
      1e-9,
      'a diamond of area 3 is wider than two rows',
    ),
    oracle(
      'Longest chain when it is cold, twice that of freezing',
      () => chain(2, 60000),
      4.5,
      1.6,
      md`
three layers to a few more; 4.18 for 50 atoms in [1110.6244]
      `,
    ),
    oracle(
      'Longest chain without any action, on average',
      () => {
        let sum = 0;
        for (let i = 1; i <= 400; i++) sum += Math.max(...new Order(i, 0).layers());
        return sum / 400;
      },
      11.0,
      0.35,
      md`
$2\sqrt N-1.771\,N^{1/6}+\tfrac12$ for 48 atoms: Baik, Deift and Johansson [math/9810105]; the ½: Bornemann [2301.02022]
      `,
    ),
  ],
  threads: [
    ['necklace', 'builds universes from pieces of another kind, and weighs them'],
    ['loom', 'sums over surfaces, one for each way to join them'],
  ],
  picture: () => import('./picture'),
});
