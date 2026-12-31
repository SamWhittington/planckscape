import { camera, choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import type { Vec3, Vec4 } from '../../kernel/types';
import { start, trace } from '../../light/bps';
import { arrange, bound, cage, DILATON, DYONS, REST, type Company } from '../../light/bps-holes';

const PAIR = [-1.6, 0, 0, 1, 1.6, 0, 0, 1];
const scene = (
  holes: number[],
  elevation: number,
  distance: number,
  colours: 'sky' | 'hole' | 'turns' = 'sky',
) => ({
  charges: 'alike' as 'alike' | 'twisted',
  holes,
  last: [0],
  mass: 1,
  colours,
  magnify: 0,
  camera: [-1.571, elevation, distance],
});
const twisted = (s: { charges: string }) => s.charges === 'twisted';
export const controls = {
  camera: camera([-1.571, 0.21, 29], [7, 150], [-1.54, 1.54]),
  holes: numbers(
    PAIR,
    Array.from({ length: 20 }, (_, i) => (i % 4 === 3 ? [0.1, 3] : [-14, 14])),
    [8, 20],
  ),
  last: numbers([0], [[0, 4]]),
  place: numbers([0, 0], [[-4, 4]]),
  charges: choice(
    { alike: 'Alike', twisted: 'Twisted' },
    'alike',
    'Charges',
    'Alike, holes stay wherever you put them. Twisted, two of them hold each other at one distance',
  ),
  mass: slider(0.1, 3, 1, 'Mass of the hole last touched', 'Its charge changes with it', {
    step: 0.05,
    when: (s: { charges: string }) => !twisted(s),
  }),
  axion: slider(
    -0.8,
    0.44,
    0.25,
    'Axion of empty space',
    'It sets the distance of the two. At one half their bond breaks',
    { when: twisted },
  ),
  colours: choice(
    { sky: 'The sky', hole: 'By hole', turns: 'By turns' },
    'sky',
    'Colours',
    'What is behind; the hole in which a line of sight ends; or how far its light has turned',
  ),
  magnify: slider(
    0,
    2.6,
    0,
    'Magnify, powers of ten',
    'About the place that you touched last. Drag to move on',
    { step: 0.02 },
  ),
  straight: toggle(false, 'Without gravity', '', { when: () => false }),
};

const still = (...holes: readonly number[][]) =>
  arrange(
    holes.map(([x, y, z, m]) => ({ at: [x, y, z] as Vec3, charges: [m, 0, 0, m] as Vec4 })),
    REST,
  );
const follow = (c: Company, eye: Vec3, look: Vec3) =>
  trace(
    start(eye, look, c.far, c.count, c.still),
    c.far,
    c.count,
    c.whole,
    c.one,
    c.two,
    c.still,
    8,
    9000,
  );
/** Where a test changes its answer. */
const edge = (yes: (x: number) => boolean, from: number, to: number) => {
  for (let i = 0; i < 40; i++) {
    const x = (from + to) / 2;
    if (yes(x) === yes(from)) from = x;
    else to = x;
  }
  return (from + to) / 2;
};
/** Light with the impact parameter b that passes one hole of mass 1, seen from far away, where F is nearly 1. */
const past = (b: number) =>
  follow(still([0, 0, 0, 1]), [-1e5, 0, 0], unit([1, b / 1e5 / 1.00001 ** 2, 0]));

export default view({
  mathematics: 'exact',
  physics: 'established',
  standing: md`
Holes with as much charge as mass follow from general relativity and electromagnetism alone. The molecule belongs to supergravity with four supersymmetries, the limit of the heterotic string at low energies on a torus of six dimensions, a solvable cousin of our world.
  `,
  cheats: md`
No hole in the sky is known to carry as much charge as mass. Distances are those of the coordinates; measured with a rod, the way to such a horizon is endless. Light that circles for ever never reaches an eye: the gold shows where it runs, as thin dust in its way would, and the flashes are ours. Horizons are black; their colours and degrees are painted on. The molecule with these small charges would measure some Planck lengths, where classical pictures end; with large ones it has the same shape.
  `,
  about: md`
    These holes neither attract nor repel each other: their charge balances their weight. They stay wherever you put them, and the spacetime around any number of them is known exactly. Every point of this picture is one ray of light, followed back through it.

    Beside the shadow of each hole stands a thin shadow of its neighbour, whose light came round the first. Beside that stands a thinner one of the first again, and so on without end: along a line, the shadow is built like Cantor's set [1603.04469]. _Colours by hole_ tell in which hole a line of sight ends, and where on its horizon; every sliver is a picture of a whole horizon. Touch an edge to see the way of its light, and _magnify_ it.

    Bring two equal holes to a distance between 0.770 and 1.089 times the mass of one. Now light can circle on a {gold|ring} between them and stays there for ever, even if it is disturbed. The {gold|glow} tells which share of all directions is caught at each place, at most one in 78. Empty space allows no such cage; it takes an electromagnetic field [1605.07193]. What becomes of waves that gather in one is open [2502.18643], and so is how a pair of holes rings [2612.37551].

    _Twist_ the charges, and each hole carries electric and magnetic charges that the other does not share. Then the two hold each other at one distance, like the atoms of a molecule: you can turn it, but not stretch it. Its length is set by fields that fill empty space in string theory. One of them, an axion $a$, is yours to choose. At $a = 1/2$, for these charges, the bond breaks and the holes part without end: a wall of marginal stability [hep-th/0005049]. The fields of both together carry angular momentum, which drags light along, so left and right no longer look alike.
  `,
  controls,
  actions: {
    more: ['Add a hole', 'Up to five; then drag it to its place'],
    fewer: ['Take one away', 'The last one that came'],
  },
  scenes: {
    'Two holes': scene(PAIR, 0.21, 29),
    'Three, by hole': scene([-2, -1, -1, 1, 2, -0.6, -0.8, 1, 0.1, 1.5, 1.8, 1], 0.21, 34, 'hole'),
    'Five, by turns': scene(
      [
        ...[-3.4, 0.4, 1, 1, 2.7, 1, -0.8, 0.8, 0.4, -2.8, 0.4, 0.5],
        ...[0.6, 2.4, 3, 0.7, -0.6, 0.1, -3.2, 1],
      ],
      0.21,
      52,
      'turns',
    ),
    'The cage of light': scene([0, 0, -0.5, 1, 0, 0, 0.5, 1], 0.35, 25),
    'The molecule': { ...scene(PAIR, 0.21, 32), charges: 'twisted', axion: 0.05 },
  },
  repair(s) {
    const holes = s.holes.slice(0, 4 * Math.floor(s.holes.length / 4));
    const last = Math.min(Math.round(s.last[0]), holes.length / 4 - 1);
    return { ...s, last: [last], holes: holes.map((x, i) => (i === 4 * last + 3 ? s.mass : x)) };
  },
  compare: { with: { straight: true, magnify: 0 }, name: 'Without gravity' },
  claims: [
    claim(
      md`
Any number of holes with as much charge as mass can rest anywhere; their spacetime is known in closed form
      `,
      'exact',
      md`
Majumdar 1947, [doi:10.1103/PhysRev.72.390](https://doi.org/10.1103/PhysRev.72.390); Hartle and Hawking 1972, [doi:10.1007/BF01645696](https://doi.org/10.1007/BF01645696)
      `,
    ),
    claim(
      md`
Along a line the shadow of a pair is built like Cantor's set. In parts of its edge every point borders on both holes and on the sky
      `,
      'conjecture',
      md`
Shown by the order in which light visits the holes [1603.04469], and by a numerical test [1807.10741]
      `,
    ),
    claim(
      md`
Light circles two equal holes stably only if their distance $d$ obeys $\sqrt{16/27} < d/m < \sqrt{32/27}$, with $m$ the mass of each
      `,
      'exact',
      md`
[1603.04469], [1605.07193]
      `,
    ),
    claim(
      md`
Around bodies at rest or rotating steadily with an axis, light has no stable orbit where space is empty of matter and fields
      `,
      'theorem',
      md`
[1605.07193]
      `,
    ),
    claim(
      md`
The spacetime of holes with twisted charges, $F = q_1 p_2 - q_2 p_1$, is an exact solution of supergravity
      `,
      'exact',
      md`
[hep-th/9605059]. A separate program finds all ten of Einstein's equations fulfilled to 18 digits
      `,
    ),
    claim(
      md`
The vacuum fixes the distance of two such holes: $r = \langle\Gamma_1, \Gamma_2\rangle\, |Z_1 + Z_2| \,/\, 2\, \mathrm{Im}\, (\bar Z_1 Z_2)$
      `,
      'exact',
      md`
[hep-th/0005049]
      `,
    ),
    claim(
      md`
Molecules with a large hole in them are not among the microstates that the protected index of this theory counts
      `,
      'established',
      md`
[0903.2481]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Edge of the shadow of one hole (M)',
      () => edge((b) => past(b)[1] < 0, 3, 5),
      4,
      1e-6,
      'the closed form for a hole with as much charge as mass',
    ),
    oracle(
      'How much a small deviation grows in half a turn round one hole',
      () => Math.exp((Math.PI * Math.log(100)) / (past(4.00001)[2] - past(4.001)[2])),
      Math.exp(Math.PI / Math.SQRT2),
      0.01,
      'the same: exp(π/√2)',
    ),
    oracle(
      'Ring of light, distance m: its radius (m)',
      () => cage(1, 1, 1)!.ring[0],
      Math.sqrt(3) / 2,
      1e-6,
      md`
[1605.07193]: $\sqrt3/2$
      `,
    ),
    oracle(
      'Least angular momentum that stays in the cage, distance m (m)',
      () => cage(1, 1, 1)!.least,
      (5 ** 1.25 * ((1 + Math.sqrt(5)) / 2) ** 1.5) / 2,
      1e-4,
      md`
the same: $\frac12\, 5^{5/4} \varphi^{3/2}$, with the golden ratio $\varphi$
      `,
    ),
    oracle(
      'Greatest distance with a ring of light (m)',
      () => edge((d) => cage(1, 1, d) !== null, 1, 1.2),
      Math.sqrt(32 / 27),
      1e-3,
      md`
the same: $\sqrt{32/27}$
      `,
    ),
    oracle(
      'Edge of the dark beside a pair (tangent of the angle)',
      () =>
        edge(
          (s) =>
            follow(still(PAIR.slice(0, 4), PAIR.slice(4)), [0, -22, 0], unit([-s, 1, 0]))[1] < 0,
          0.3625,
          0.36,
        ),
      0.362245,
      1e-5,
      'geodesics computed from the metric alone',
    ),
    oracle(
      'Length of the molecule at the axion 1/4 (Planck lengths)',
      () => Math.SQRT2 * bound(...DYONS, 0.25, DILATON).distance,
      Math.sqrt(240.5) / 0.9375,
      1e-9,
      md`
[hep-th/0005049], worked out by hand
      `,
    ),
  ],
  threads: [
    ['black-hole', 'looks closely at a single hole, which rotates'],
    ['merger', 'sets such holes free in a shrinking space, where they merge'],
    ['fuzzball', 'bends light by the same law, without any horizon'],
  ],
  picture: () => import('./picture'),
});

function unit([x, y, z]: Vec3): Vec3 {
  const m = Math.hypot(x, y, z);
  return [x / m, y / m, z / m];
}
