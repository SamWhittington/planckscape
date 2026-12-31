import { camera, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import type { Vec3 } from '../../kernel/types';
import { area, bubble, gathered, MOST, places, REACH } from './bubble';

// prettier-ignore
const CHAIN = [-2.05, -0.5, -0.55, -0.75, 0.35, 0.5, 0.7, -0.35, -0.35, 2.1, 0.45, 0.6];
export const controls = {
  camera: camera([-1.25, 0.3, 8.4], [3, 30]),
  beads: numbers(CHAIN, [[-REACH, REACH]], [6, 3 * MOST]),
  constant: slider(
    0,
    6,
    0,
    'Constant ε',
    'Far away the circles have the length 4π/√ε. Without ε they grow for ever',
    { step: 0.05 },
  ),
  every: toggle(false, 'A bubble for every pair', 'Not only along the chain'),
};

/** Two beads at the distance d, or as the program of the oracles has laid them. */
const two = (d: number, constant = 0) => bubble([0, 0, 0], [0, 0, d], [], constant)!;
const among = () =>
  bubble(
    [-1.396, 0.822, 0.236],
    [1.821, -1.16, 0.16],
    [
      [1.53, 0.555, -0.763],
      [-1.673, 1.759, -0.104],
      [1.985, -1.434, 1.249],
    ],
    0.3,
  )!;

export default view({
  mathematics: 'exact',
  physics: 'established',
  standing: md`
These spaces solve Einstein's equations exactly. They have four directions of space and no time: they are saddles of the path integral, or a piece of the small inner space of a string theory, and nobody has seen one. That bubbles are particles of a gauge theory is a statement of M-theory, for which there is no experiment.
  `,
  cheats: md`
**The bubbles do not live in the space of the beads.** Each point of that space stands for a whole circle, and a bubble is made of the circles over one line. We take it out of its four dimensions and hang it where its line is. Its shape is true, its size is not: it is stretched evenly until it reaches from bead to bead, and the small drawing shows the true sizes. Where two bubbles seem to cut each other they do not: those of a chain meet in one point, the bead. The soap is ours too. Its film is thick where the sphere is strongly curved, and drifts a little.
  `,
  about: md`
    A gravitational instanton is a space of four dimensions, curved by nothing but itself, that solves Einstein's equations without matter. Gibbons and Hawking found a family of them that one can build by hand. Put {gold|beads} anywhere in ordinary space. Over every point stands a circle, with a length of $4\pi/\sqrt V$, where $V=\varepsilon+\sum_i 1/|x-\gold{x_i}|$. At a bead it has shrunk to a point.

    Over the {gold|line} between two beads the circles grow from nothing and shrink to nothing again, so together they make a sphere: {blue|the bubble}. Each mark on the line is one {gold|ring} on the bubble. Between two rings lies always the area $\pi$, however the bubble bends. So its **area is $4\pi$ times the distance** of its beads, and no other bead can change that. Bring one near, and it only squeezes a neck into the film.

    With $\varepsilon=0$ two beads give a perfectly round sphere, in the space of Eguchi and Hanson. A large $\varepsilon$ draws the bubbles out into threads.

    Neighbours in the chain meet in one point, the others not at all. Draw a node for each bubble and a line where two meet: it is the **Dynkin diagram** of $SU(n)$, the badge of that symmetry. In M-theory this is no accident. A membrane wrapped round a bubble is a particle, as heavy as the bubble is large. Let two beads touch: the bubble vanishes, the particle has no mass, and the gauge group grows from $U(1)$ to $SU(2)$. The bubbles that remain get a sharp tip there, for space is no longer smooth. Seen as strings, the beads are branes and the bubbles are strings between them.

    Which other instantons exist is studied now: in 2026 it was shown how every one whose curvature fades like $1/r^2$ or faster looks from far away [2612.10407], and a survey lists what is open [2606.10443].
  `,
  controls,
  actions: {
    add: ['Add a bead', 'At the end of the chain'],
    remove: ['Take one away', 'The last bead of the chain'],
    gather: ['Let all touch', 'The beads run together, until you press again'],
  },
  scenes: {
    'A chain': { beads: CHAIN, constant: 0, every: false, camera: [-1.25, 0.3, 8.4] },
    'Two beads: a round sphere': {
      beads: [-1.4, 0, 0, 1.4, 0, 0],
      constant: 0,
      every: false,
      camera: [-1.25, 0.25, 8],
    },
    'Two have touched': {
      beads: [-2, 0, -0.4, -0.1, 0.2, 0.6, -0.1, 0.2, 0.6, 1.9, -0.2, -0.4],
      constant: 0,
      every: false,
      camera: [-1.4, 0.3, 9],
    },
    'A bead cuts in': {
      beads: [-2.2, 0, 0, 2.2, 0, 0, 0.15, 0.1, 0.42],
      constant: 0,
      every: false,
      camera: [-1.4, 0.2, 9],
    },
    'Strings between branes': {
      beads: [-2.2, 0, -0.8, -0.3, 0.6, 1, 1.1, -0.6, -0.7, 2.4, 0.2, 0.9],
      constant: 6,
      every: false,
      camera: [-1.3, 0.3, 8.8],
    },
    'Every pair of four': {
      beads: [0, 0, 1.75, 1.6, 0, -0.6, -0.8, 1.4, -0.6, -0.8, -1.4, -0.6],
      constant: 1.5,
      every: true,
      camera: [-1.1, 0.35, 10],
    },
  },
  repair: (s) => {
    const list = places(s.beads).map((p) => p.map((x) => Number(x.toPrecision(5))));
    return { ...s, beads: gathered(list as unknown as Vec3[]).flat() };
  },
  claims: [
    claim(
      md`
With its circle of length $4\pi/\sqrt V$ this space is smooth and solves Einstein's equations without matter, if no two beads touch
      `,
      'theorem',
      md`
Gibbons and Hawking 1978, [doi:10.1016/0370-2693(78)90478-1](<https://doi.org/10.1016/0370-2693(78)90478-1>)
      `,
    ),
    claim(
      md`
The bubble over a line has the area $4\pi$ times its length, and that over the straight line is the smallest of its kind
      `,
      'theorem',
      md`
Sen [hep-th/9707123], eq. 5
      `,
    ),
    claim(
      md`
Every bubble has a true shape in ordinary space, because its radius never grows faster than the way along it: $|V'|\le\sum 1/r_i^2\le V^2$
      `,
      'exact',
      md`
follows from the metric, [hep-th/9707123], eqs. 2 to 4; checked here for random places of the beads
      `,
    ),
    claim(
      md`
The bubbles of a chain meet as the Dynkin diagram of $SU(n)$ says: counted with signs, and each with itself, their meetings are its Cartan matrix, up to the sign that the orientation gives
      `,
      'theorem',
      md`
[hep-th/9707123], eq. 7
      `,
    ),
    claim(
      md`
In M-theory a membrane on a bubble has a mass proportional to its area, and $k$ beads in one place give the gauge group $SU(k)$; with $\varepsilon$ there is one factor $U(1)$ more
      `,
      'established',
      md`
[hep-th/9707123], section 2; from the dynamics of the beads: [hep-th/9707042]
      `,
    ),
    claim(
      md`
The spaces with $\varepsilon=0$ and their relatives for the Dynkin diagrams of types $D$ and $E$ are all instantons of their kind in which every loop can be drawn together to a point: self-dual, and at infinity like flat space divided by a finite group. The others are quotients of those with $\varepsilon=0$
      `,
      'theorem',
      md`
Kronheimer 1989, [doi:10.4310/jdg/1214443067](https://doi.org/10.4310/jdg/1214443067); the quotients: Wright [1102.2442]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Two beads at the distance 3: the radius of the sphere',
      () => two(3).widest,
      Math.sqrt(3),
      1e-9,
      'the space of Eguchi and Hanson: the root of the distance',
    ),
    oracle(
      'From pole to pole along it, at the distance 2',
      () => two(2).length,
      Math.PI * Math.SQRT2,
      1e-9,
      'half a great circle',
    ),
    oracle(
      'Area of a bubble among three other beads, as it is drawn, by 4π d',
      () => area(among()) / (4 * Math.PI * among().distance),
      1,
      1e-3,
      md`
Sen [hep-th/9707123], eq. 5
      `,
    ),
    oracle(
      'From pole to pole of the same bubble',
      () => among().length,
      8.093430313859,
      1e-6,
      'a program that integrates the metric with 40 digits',
    ),
    oracle(
      'Its height in flat space',
      () => among().height,
      7.085655207932,
      1e-6,
      'the same program',
    ),
    oracle(
      'With ε = 400 a thread: its radius',
      () => two(3, 400).widest,
      2 / Math.sqrt(400 + 4 / 3),
      1e-6,
      md`
$2/\sqrt V$ half way between the beads
      `,
    ),
  ],
  threads: [
    ['foam', 'fills a closed universe with soap, and sums over what its films carry'],
    ['loom', 'joins surfaces along circles, and counts'],
    [
      'fuzzball',
      'is another smooth space without a source that string theory puts in the place of a point',
    ],
  ],
  picture: () => import('./picture'),
});
