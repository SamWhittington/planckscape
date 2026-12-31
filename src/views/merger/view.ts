import { camera, choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { radius, timeAlong, type Hole } from './charged';
import { meet } from './wall';

const charged = (s: { room: string }) => s.room === 'charged';
const wall = (s: { room: string }) => s.room === 'wall';
const T = 0.57735;
const FOUR = [T, T, T, T, -T, -T, -T, T, -T, -T, -T, T];
const THREE = [0, 1, 0, 0.866, -0.5, 0, -0.866, -0.5, 0];
export const controls = {
  camera: camera([-0.9, 0.35, 4.2], [1.5, 12]),
  room: choice(
    { charged: 'Charged holes', wall: 'A hole and a wall' },
    'charged',
    'Who merges',
    'Several holes with as much charge as mass; or a small spinning one and one so large that its horizon is flat',
  ),
  time: slider(0, 1, 0.3, 'Time', 'From long before the merger until the last hole is round', {
    step: 0.001,
  }),
  holes: numbers(FOUR, [[-1.4, 1.4]], [6, 15]),
  mass: slider(0.4, 3, 2, 'Mass of all', 'Shared evenly', { step: 0.05, when: charged }),
  shrink: slider(
    0.02,
    0.11,
    0.1,
    'Shrinking of space',
    'The rate h at which the universe shrinks and brings them together',
    { step: 0.005, when: charged },
  ),
  spin: slider(0, 0.99, 0.8, 'Spin of the small one', 'In units of the most it can have', {
    when: wall,
  }),
  tilt: slider(
    0,
    90,
    90,
    'Its axis',
    'The angle between the spin and the direction in which the wall comes',
    { step: 1, unit: '°', when: wall },
  ),
  seam: toggle(false, 'Look at the seam', 'Enlarged, where the horizons touch', {
    when: wall,
  }),
};

const TETRAHEDRON: Hole[] = [0, 1, 2, 3].map((i) => [
  FOUR[3 * i],
  FOUR[3 * i + 1],
  FOUR[3 * i + 2],
  0.5,
]);

/** The moment of contact with the wall: the latest event at which two rays in the plane of symmetry meet. */
function contact(spin: number): number {
  const at = { spin, tilt: Math.PI / 2 };
  let best = meet(at, spin - 5.4, 0, [spin + 5.4, 0, 0.585, 0.585])!;
  for (let w = 0.2; w > 1e-5;) {
    const later = [-w, w]
      .map((d) => meet(at, best.x + d, 0, [...best.partner, ...best.tau]))
      .find((p) => p && p.event[3] > best.event[3]);
    if (later) best = later;
    else w /= 2;
  }
  return best.event[3];
}

export default view({
  mathematics: 'numerical',
  error:
    'the spacetimes are exact; rays to 10⁻³, the moments at which creases end to half a per cent',
  physics: 'established',
  standing: md`
Both are exact solutions of general relativity, or its limit when one mass is negligible. No hole in the sky is known to carry as much charge as mass.
  `,
  cheats: md`
An event horizon is not a thing. It is the border of what can ever be seen from outside, set by the whole future, and nothing happens to anybody where a piece of it is born or two pieces touch. When a piece appears, and even whether it appears apart from the others, depends on how one cuts spacetime into moments. The charged holes stay in place here while space shrinks around them, so their horizons seem to grow.
  `,
  about: md`
    The event horizon is spun from light: rays that will never escape and never fall in. Followed back in time, a ray either stays for ever on one of the old holes or leaves the horizon where it meets another. There the surface has a {gold|crease}, and where three or more meet, a corner.

    _Charged holes_ with as much charge as mass neither attract nor repel. In a universe that shrinks they are driven together, and the exact solution is as simple as it can be, for any number of holes in any places [hep-th/9212035]. Drag them. Two holes grow points towards each other and join. Between three, a flat saucer appears in the middle and joins them almost at once. Between four at the corners of a regular tetrahedron, or nearly so, a small tetrahedron is **born in empty space**, and the holes join through its corners.

    That it must be so follows from symmetry: the last light from the middle has four equally good ways out, so just after that moment the middle is dark and its surroundings are not. The points at which rays meet were classified in 2004 [gr-qc/0405056], the events in 2023 [2303.15512], this birth among them. We found no paper that shows this one in an exact solution.

    _A hole and a wall_ is the merger with a hole so much larger that its horizon is flat [1603.00712]. If the small hole spins, the crease is a thin strip, and for a moment after contact two short seams remain. The first description had them in the wrong place; it was put right in 2024 [2407.07962].
  `,
  controls,
  actions: { play: ['Let them merge', 'Lets the time run to the end'] },
  scenes: {
    'Four: born between them': {
      room: 'charged',
      holes: FOUR,
      mass: 2,
      shrink: 0.1,
      time: 0.3,
      camera: [-0.9, 0.35, 4.2],
    },
    'Four: joined': {
      room: 'charged',
      holes: FOUR,
      mass: 2,
      shrink: 0.1,
      time: 0.36,
      camera: [-0.9, 0.35, 4.2],
    },
    'Three: a saucer': {
      room: 'charged',
      holes: THREE,
      mass: 2.1,
      shrink: 0.1,
      time: 0.313,
      camera: [-0.9, 0.5, 4.6],
    },
    Two: {
      room: 'charged',
      holes: [0, 1, 0, 0, -1, 0],
      mass: 2,
      shrink: 0.1,
      time: 0.3,
      camera: [-0.3, 0.3, 4.6],
    },
    'A wall': {
      room: 'wall',
      spin: 0.8,
      tilt: 90,
      time: 0.27,
      seam: false,
      camera: [-1.05, 0.22, 4.1],
    },
    'The seam': {
      room: 'wall',
      spin: 0.99,
      tilt: 90,
      time: 0.253,
      seam: true,
      camera: [-1.05, 0.22, 4.1],
    },
  },
  repair: (s) => ({ ...s, shrink: Math.min(s.shrink, Math.floor(1000 * (0.24 / s.mass)) / 1000) }),
  claims: [
    claim(
      md`
Any number of such holes in any places solves the equations of Einstein and Maxwell exactly
      `,
      'theorem',
      md`
Kastor and Traschen 1993, [hep-th/9212035]
      `,
    ),
    claim(
      md`
At the middle of a regular tetrahedron of equal holes a separate piece of horizon must appear, in every cut into moments that shares the symmetry
      `,
      'theorem',
      md`
By symmetry: light that leaves the middle last has four equal ways. Mechanism: [gr-qc/9701003], [2303.15512]
      `,
    ),
    claim(
      md`
The area of the horizon never shrinks
      `,
      'theorem',
      md`
Hawking 1972, [doi:10.1007/BF01877517](https://doi.org/10.1007/BF01877517)
      `,
    ),
    claim(
      md`
With spin the two horizons touch in one point, and afterwards two seams last for a moment
      `,
      'numerical',
      md`
[2407.07962]; the earlier account [1708.08868] had the crease in another place
      `,
    ),
  ],
  oracles: [
    oracle(
      'A spinning hole (spin ½) touches the wall at the time (M)',
      () => contact(0.5),
      -7.461009,
      2e-5,
      md`
[2407.07962] has −7.46091
      `,
    ),
    oracle(
      'The same for spin 1 (M)',
      () => contact(1),
      -7.218907,
      2e-5,
      md`
[2407.07962] has −7.2188
      `,
    ),
    oracle(
      'Four holes: the last light from the middle leaves at the time s',
      () => timeAlong(TETRAHEDRON, 0.1, [-T, -T, -T], 0),
      15.23593,
      1e-3,
      'Fermat’s principle, minimised over whole curves',
    ),
    oracle(
      'Four holes: that from the middle of an edge',
      () => timeAlong(TETRAHEDRON, 0.1, [1, 0, 0], T),
      10.08194,
      1e-3,
      'Fermat’s principle, minimised over whole curves',
    ),
    oracle(
      'Radius of the last hole for mass 2 and h = 0.1',
      () => radius(2, 0.1),
      2.7639320225,
      1e-9,
      '(1 − √(1 − 4hM)) / 2h',
    ),
  ],
  threads: [
    [
      'vases',
      'shows the other horizons of a merger, which one can find without knowing the future',
    ],
    ['company', 'has the same charged holes in a space that does not shrink'],
    ['liquid', 'lets holes merge in many dimensions'],
  ],
  picture: () => import('./picture'),
});
