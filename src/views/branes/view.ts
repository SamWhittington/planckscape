import { camera, claim, numbers, oracle, slider, view } from '../../app/view';
import { missing } from '../../surface/net';
import { fullness, ROUGH, solve } from './body';
import { fibration, periods, placesOf, stacks, type Vec } from './fibre';
import { meshOf } from './mesh';
import { CUBE, ICOSAHEDRON, OCTAHEDRON, PEAR, settled, TETRAHEDRON, type Zeros } from './models';

const LIMITS = Array.from({ length: 24 }, (_, i) =>
  i % 2 ? ([-1.5708, 1.5708] as const) : ([-3.1416, 3.1416] as const),
);
const EYE = [-1.1, 0.3, 5] as const;
export const controls = {
  camera: camera(EYE, [2.4, 16]),
  share: slider(
    0,
    1,
    0.5,
    'Share of f',
    'At 0 only g is left and at 1 only f: then τ is the same everywhere, and every face is flat',
    { step: 0.001 },
  ),
  phase: slider(-180, 180, 180, 'Phase between f and g', 'Turns g² against f³', {
    step: 1,
    unit: '°',
  }),
  f: numbers(CUBE, LIMITS.slice(0, 16)),
  g: numbers(ICOSAHEDRON, LIMITS),
};
const shape = (z: Zeros, share: number, eye: readonly number[] = EYE) => ({
  ...{ f: z.f, g: z.g, share, phase: 180, camera: eye },
});
const both: Zeros = { f: CUBE, g: ICOSAHEDRON };
const full = (z: Zeros, share: number) => () =>
  fullness(solve(placesOf(z.f), placesOf(z.g), share, 1, ROUGH).body!);
/** Four places in general position, from their z = u/v. */
const four = [
  [-0.8842138489625455, -0.3318360677639084],
  [0.6647937224204243, 0.45441884029041835],
  [0.8835337082469704, -0.7666316809863571],
  [-1.0641135817048493, 0.8440489084598473],
].map(([x, y]): Vec => {
  const n = 1 + x * x + y * y;
  return [(2 * x) / n, (2 * y) / n, (x * x + y * y - 1) / n];
});

export default view({
  mathematics: 'numerical',
  error: 'as the reading says: with 24 single branes a few thousandths of the radius',
  physics: 'established',
  standing: md`
The metric solves type IIB supergravity with 24 seven-branes, and it is what remains of a K3 surface with its Ricci-flat metric when the torus in it shrinks. Close to a brane supergravity cannot be trusted, and nowhere has such a world been observed.
  `,
  cheats: md`
Only distances _on_ the body are physical: the space around it, and so its look from outside, is an aid to the eye. Its size is free, and here always the same. Studs, beads and wires have a thickness that we chose, and wires and shades fade where $f$ or $g$ is all but gone. While something changes, the body glides after what is computed by a fraction of a second; at rest it is that and nothing else. A single brane makes no sharp tip, though it may look so: its curvature is spread around it, much of it very close.
  `,
  about: md`
    A seven-brane fills eight of the ten dimensions of string theory and is a point in the two that remain. Carry a string round it, and the coupling $\tau$ of the theory comes back changed by an element of SL(2, ℤ). Each brane also bends the two dimensions by $\pi/6$, seen from afar. A sphere needs $4\pi$, and so there are 24 of them, no more and no fewer.

    They cannot be placed at will. Take $y^2 = x^3 + f x + g$, where $f$ has {red|8 zeros} on the sphere and $g$ has {white|12}; the {gold|branes} sit where $4f^3 + 27g^2$ vanishes. Drag the beads, and the branes answer; or drag a brane, and the beads move as little as they must. In all there are 18 complex numbers to choose.

    The shape is not a drawing of ours. By theorems of Alexandrov and Pogorelov a sphere with curvature nowhere negative is the surface of exactly one convex body, which may be as flat as a sheet, and this is it. Gold wires run where $j(\tau)$ is real. As the picture opens they cut the enamel into 24 light and 24 dark triangles, two for each brane: 24 copies of the fundamental domain of SL(2, ℤ). Turn the phase, and triangles of one shade run together; the 24 copies remain.

    Let a zero of $f$ meet one of $g$, and branes stack up; on a stack of three or more lives a gauge theory in which the order of charges matters. When all of $f$ or $g$ is gone, $\tau$ is constant and the faces are flat [hep-th/9606044]. Eight stacks of three make a cube, twelve pairs an icosahedron, six stacks of four an octahedron, four of six a tetrahedron. A dodecahedron cannot be: its corners lack $\pi/5$, and branes come in steps of $\pi/6$.

    These spheres are also limits of K3 surfaces that lose half of their dimensions [math/0008018]. Which spheres arise so, and how they close up the space of all K3 metrics, was settled only recently [2502.18203], [2512.13315].
  `,
  controls,
  scenes: {
    'Twenty-four': shape(both, 0.5),
    Cube: shape(both, 1, [-0.95, 0.42, 5]),
    Icosahedron: shape(both, 0),
    Octahedron: shape({ f: CUBE, g: OCTAHEDRON }, 0, [-1.25, 0.3, 5.6]),
    Tetrahedron: shape(TETRAHEDRON, 0.5, [-1.3, 0.35, 6.6]),
    'A stack with E₇': shape(PEAR, 0.5, [-1.1, 0.25, 7.6]),
  },
  repair: (s) => ({ ...s, ...settled(s, s.share) }),
  compare: { with: { share: 0 }, name: 'Without f: flat faces' },
  claims: [
    claim(
      md`
Type IIB strings on a sphere need 24 seven-branes; with their metric they are the base of an elliptic K3 surface
      `,
      'established',
      md`
[hep-th/9602022]; the metric: Greene, Shapere, Vafa and Yau, _Nuclear Physics B_ 337 (1990) 1
      `,
    ),
    claim(
      md`
A metric on the sphere without negative curvature is that of exactly one convex body, up to motions and mirror images
      `,
      'theorem',
      md`
Alexandrov 1942, Pogorelov 1952; a proof that is also a way to find the body, for polyhedra: [math/0609447]
      `,
    ),
    claim(
      md`
There are branches of the theory with a constant coupling and stacks of 2, 3 or 4 branes; four stacks of 6 allow any coupling
      `,
      'established',
      md`
[hep-th/9606044], [hep-th/9605150]
      `,
    ),
    claim(
      md`
Ricci-flat metrics on an elliptic K3 surface shrink to this sphere with this metric when the fibres shrink
      `,
      'theorem',
      md`
[math/0008018] for 24 single branes, [1910.11321] for all fibres
      `,
    ),
    claim(
      md`
That a cube, an icosahedron, an octahedron and a regular tetrahedron are among these bodies we found by computing them; we know of no earlier picture. Shapes of polyhedra with given angles: Thurston
      `,
      'numerical',
      md`
the tests below; [math/9801088]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Cube: volume by the power 3/2 of the area',
      full(both, 1),
      6 ** -1.5,
      1e-6,
      'elementary geometry: 6 to the power −3/2',
    ),
    oracle(
      'Icosahedron: the same',
      full(both, 0),
      (5 * (3 + Math.sqrt(5))) / 12 / (5 * Math.sqrt(3)) ** 1.5,
      1e-6,
      'elementary geometry',
    ),
    oracle(
      'Regular tetrahedron: the same',
      full(TETRAHEDRON, 0.5),
      1 / (6 * Math.SQRT2) / Math.sqrt(3) ** 1.5,
      1e-6,
      'elementary geometry',
    ),
    oracle(
      'Four stacks of six at places in general position: the same',
      () => fullness(solve([...four, ...four], [...four, ...four, ...four], 0.5, 0.4, ROUGH).body!),
      0.04154682099549545,
      1e-7,
      'the tetrahedron whose edges are the half periods of a torus, by integrals',
    ),
    oracle(
      'The angle missing at a stack of nine, in units of π/6',
      () => {
        const [f, g] = [placesOf(PEAR.f), placesOf(PEAR.g)];
        const m = fibration(f, g, 0.5, 0.4);
        return missing(meshOf(m, stacks(f, g, m), ROUGH))[0] / (Math.PI / 6);
      },
      9,
      1e-6,
      'Kodaira’s list: a fibre III* counts nine times',
    ),
    oracle(
      'Area of the torus over a point with f = 0.7 − 0.3i, g = 0.2 + 0.5i',
      () => {
        const w = periods([0.7, -0.3], [0.2, 0.5]);
        return 4 * (w[0] * w[3] - w[1] * w[2]);
      },
      25.531226435358946,
      1e-9,
      'integrals of dx/y between the roots of the cubic',
    ),
  ],
  threads: [
    ['k3', 'is a K3 surface with its Ricci-flat metric, before anything shrinks'],
    ['egg', 'has all shapes of a tetrahedron, as grains of space'],
    ['threads', 'draws branes on another Calabi-Yau space, as threads'],
  ],
  picture: () => import('./picture'),
});
