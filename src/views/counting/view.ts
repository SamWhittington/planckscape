import { choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import type { Vec2 } from '../../kernel/types';
import { along } from '../../maths/hyperbolic';
import { coefficient, half } from '../../maths/igusa';
import { across, bound, entropy, first, lone, states, type Charges, type Tile } from './tiles';

/** The point between the cusps 0, 1 and ∞, and how far from it one can go. */
const MIDDLE: Vec2 = [0.5, Math.sqrt(0.75)];
const FAR = 6;
const within = (t: Vec2): Vec2 => (along(MIDDLE, t, 0).length > FAR ? along(MIDDLE, t, FAR).at : t);

export const controls = {
  electric: slider(1, 10, 1, 'Electric charge, Q²/2', 'Half the square of the vector Q', {
    step: 1,
  }),
  magnetic: slider(1, 10, 1, 'Magnetic charge, P²/2', 'Half the square of the vector P', {
    step: 1,
  }),
  both: slider(-19, 19, 1, 'Their product, Q·P', 'Its square stays below Q²P²: beyond, there is no black hole', { step: 1 }), // prettier-ignore
  plane: choice(
    { disc: 'Disc', half: 'Half-plane' },
    'disc',
    'Map',
    'Two maps of the same hyperbolic plane',
  ),
  entropy: toggle(false, 'Compare with the area', 'The logarithm of the index and the entropy'),
  vacuum: numbers([-0.35, 0.62], [[-1000, 1000], [1e-4, 1e4]]), // prettier-ignore
  /** The point in the middle of the map, its turn and its zoom. */
  map: numbers([...MIDDLE, 0, 1], [[-1000, 1000], [1e-4, 1e4], [-7, 7], [1, 5]]), // prettier-ignore
  pairs: toggle(true, 'Pairs', '', { when: () => false }),
};
const plain = { plane: 'disc', entropy: false, map: [...MIDDLE, 0, 1] } as const;

const index = (tile: Tile, charges: Charges) =>
  bound(tile).pairs.reduce((sum, p) => sum + states(p), lone(charges));
/** The largest difference between the sum over walls and 1/Φ₁₀ itself, over all tiles up to four walls away. */
const worst = (charges: Charges): number => {
  let most = 0n;
  const visit = (tile: Tile, walls: number, from: number) => {
    const [a, b, c] = tile.f;
    if (Math.max(a, c) < 26 && Math.min(a, c) < 13) {
      const d = coefficient(a, c, a + c - b) - index(tile, charges);
      if (d * d > most * most) most = d;
    }
    for (const k of [0, 1, 2]) if (walls && k !== from) visit(across(tile, k), walls - 1, k);
  };
  visit(first(charges), 4, -1);
  return Number(most);
};

export default view({
  mathematics: 'exact',
  physics: 'established',
  standing: md`
The formula follows from counting branes in string theory, and agrees with supergravity wherever both can be computed. It holds for charges of unit torsion: the numbers $Q_iP_j-Q_jP_i$ have no common factor. Our world does not have this much supersymmetry.
  `,
  cheats: md`
The number is an index: states count with a sign, and pairs that cancel are not seen. The plane is not the space of all vacua, but the one combination of their 134 moduli that the index feels. Where the two halves stand on their wall is our choice, further apart the nearer you are; the reading gives their distance, in a unit that the other moduli set. The engraving below the glass is ornament.
  `,
  about: md`
    Each point of this plane stands for many vacua of the heterotic string on a six-torus: all that this index cannot tell apart. You are the {white|pearl}: drag it, touch a tile to go there, or drag the map. On every tile stands an exact whole number, the index of all states that have the electric charge $Q$ and the magnetic charge $P$ and keep a quarter of the supersymmetry.

    At a {gold|wall} this number changes, unless $Q'\!\cdot P'=0$: then there is no pair, and the stone itself lies on that wall. A bound pair falls apart there into two smaller holes, each of which keeps half of the supersymmetry. As you come near, its two {gold|beads} run to the ends of the wall, and their distance in space grows without bound. Beyond the wall they are gone, and with them $|Q'\!\cdot P'|\;d(Q'^2/2)\;d(P'^2/2)$ states.

    The thin {gold|thread} is the way that the moduli take as one falls into the black hole. It ends at the black stone, in the tile where no pair is left. The number there counts the black hole alone, which exists in every vacuum. If $Q\cdot P$ is even, pairs count negative; tiles with a negative index are {red|garnet}.

    The tiles are the Weyl chambers of a hyperbolic Kac-Moody algebra, and to cross a wall is to reflect in one of its roots [0806.2337]. The [Kac-Moody Atlas](https://samwhittington.github.io/Extended-Kac-Moody-Atlas/) shows such algebras themselves.

    How does gravity know these whole numbers? The pairs have been found as saddles of its path integral, and they vanish at the walls [2507.07166]; between the walls the index does not feel the moduli, which has been shown for each saddle at the classical level [2610.02306]. The exact number has come out of gravity for holes with more supersymmetry [2209.13602]. For these it is still being put together [2211.06873].
  `,
  controls,
  actions: { walk: ['Let the hole draw you in', 'Along the attractor flow, wall after wall'] },
  scenes: {
    'The smallest hole': { ...plain, electric: 1, magnetic: 1, both: 1, vacuum: [-0.35, 0.62] },
    'A pair about to part': { ...plain, electric: 2, magnetic: 2, both: 1, vacuum: [-0.012, 0.8] },
    'Pairs that count negative': { ...plain, electric: 1, magnetic: 1, both: 0, vacuum: [-0.6, 0.4] }, // prettier-ignore
    "Sen's table": { ...plain, electric: 3, magnetic: 3, both: 1, vacuum: [1.3, 0.35] },
    'Far from home': { ...plain, electric: 1, magnetic: 10, both: 6, vacuum: [1.55, 0.8] },
    'The half-plane': { ...plain, plane: 'half', electric: 2, magnetic: 2, both: 1, vacuum: [1.3, 0.6], map: [0.5, 1.1, 0, 1] }, // prettier-ignore
  },
  repair: (s) => {
    const most = Math.ceil(2 * Math.sqrt(s.electric * s.magnetic)) - 1;
    const [x, y, turn, zoom] = s.map;
    return {
      ...s,
      both: Math.max(-most, Math.min(most, s.both)),
      vacuum: within(s.vacuum as Vec2),
      map: [
        ...within([x, y]),
        turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)),
        Math.max(1, Math.min(5, zoom)),
      ],
    };
  },
  compare: { with: { pairs: false }, name: 'The hole alone' },
  claims: [
    claim(
      md`
The index is $(-1)^{Q\cdot P+1}$ times a Fourier coefficient of $1/\Phi_{10}$, the reciprocal of Igusa's cusp form
      `,
      'established',
      md`
Dijkgraaf, Verlinde and Verlinde [hep-th/9607026]; derived in [hep-th/0505094] and [hep-th/0605210]
      `,
    ),
    claim(
      md`
Which expansion of $1/\Phi_{10}$ counts, the moduli decide, through one point of this plane
      `,
      'established',
      md`
Cheng and Verlinde [0706.2363], after [hep-th/0702141]
      `,
    ),
    claim(
      md`
At a wall the index changes by $(-1)^{Q'\cdot P'+1}|Q'\!\cdot P'|\;d(Q'^2/2)\;d(P'^2/2)$, where $d$ are the coefficients of $\eta^{-24}$
      `,
      'established',
      md`
Sen [hep-th/0702141]; from the quantum mechanics of the pair in [0803.3857]
      `,
    ),
    claim(
      md`
The walls are the mirrors of the group that is generated by the reflections of one ideal triangle: the Weyl group of the Cartan matrix with 2 on its diagonal and −2 elsewhere
      `,
      'theorem',
      md`
[0806.2337], section 2
      `,
    ),
    claim(
      md`
The two halves are $|Q'\!\cdot P'|/\sinh d$ apart, in units of $|Q_R\wedge P_R|^{-1/2}$, if the vacuum lies at the distance $d$ from their wall
      `,
      'established',
      md`
Denef [hep-th/0005049]; [0806.2337], eq. 3.9
      `,
    ),
    claim(
      md`
The index of a black hole alone is always positive
      `,
      'theorem',
      md`
Conjectured by Sen [1008.4209], proved by Rosselló [2403.19630]
      `,
    ),
    claim(
      md`
Its logarithm is a quarter of the area of the horizon, $\pi\sqrt{Q^2P^2-(Q\cdot P)^2}$, and corrections that gravity predicts: at these small charges they are large, and the first of them brings the entropy to within a few per cent in Sen's examples
      `,
      'established',
      md`
Sen [0708.1270], section 5.6
      `,
    ),
  ],
  oracles: [
    oracle(
      'The hole alone, Q² = P² = 6, Q·P = 1',
      () => Number(lone([3, 3, 1])),
      11232685725,
      0.5,
      md`
Sen [0708.1270], the table of section 5.6
      `,
    ),
    oracle(
      'The hole alone, Q² = P² = 6, Q·P = 4',
      () => Number(lone([3, 3, 4])),
      110910300,
      0.5,
      'the same',
    ),
    oracle(
      'The hole and its pairs between 0, 1 and ∞, for Q² = 2, P² = 6, Q·P = −2',
      () => Number(index(first([1, 3, -2]), [1, 3, -2])),
      -15493728,
      0.5,
      md`
Sen [1008.4209], table 1
      `,
    ),
    oracle(
      'The hole alone, Q² = 2, P² = 20, Q·P = 6',
      () => Number(lone([1, 10, 6])),
      50064,
      0.5,
      md`
Rosselló [2403.19630], after eq. 2.34
      `,
    ),
    oracle(
      'States of a half-BPS hole with Q² = 10',
      () => Number(half(5)),
      1073720,
      0.5,
      md`
the coefficient of $q^5$ in $\eta^{-24}$, from an independent program
      `,
    ),
    oracle(
      'Sum over walls against 1/Φ₁₀, the largest difference in all tiles up to four walls away',
      () => Math.max(...([[1, 1, 1], [2, 1, 1], [1, 1, 0]] as const).map((c) => Math.abs(worst(c)))), // prettier-ignore
      0,
      0.5,
      md`
[hep-th/0702141]
      `,
    ),
    oracle(
      'Entropy with its first correction, Q² = P² = 6, Q·P = 2',
      () => entropy([3, 3, 2])[1],
      21.94,
      0.006,
      md`
Sen [0708.1270], the table of section 5.6
      `,
    ),
  ],
  threads: [
    ['threads', 'shows how such states are born and lost, one thread for each'],
    ['company', 'holds two holes at the distance that the moduli dictate'],
    ['fuzzball', 'draws single states'],
    ['black-hole', 'looks at a hole from outside'],
  ],
  picture: () => import('./picture'),
});
