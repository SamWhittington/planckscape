import { claim, numbers, oracle, slider, view } from '../../app/view';
import { between, classical, dice, mean, Thrower } from './chords';

export const controls = {
  q: slider(
    0.02,
    0.99,
    0.985,
    'Weight of a crossing, q',
    'Each crossing of two chords multiplies the weight of a diagram by q',
    { step: 0.005 },
  ),
  beta: slider(1, 25, 14, 'Cold, βJ', 'Inverse temperature times the strength of the coupling', {
    step: 0.1,
  }),
  /** The two places on the rim, as shares of a turn. */
  points: numbers([0.09, 0.5], [[0, 1]]),
  seed: numbers([1], [[1, 9999]]),
};
const plain = { points: controls.points.value, seed: [1] } as const;
const heat = { lambda: 0.05, beta: 5 };

export default view({
  mathematics: 'exact',
  physics: 'toy',
  standing: md`
Each diagram is thrown with its exact probability, and the means are exact at every $q$. This solves a quantum system of very many particles in a certain limit. That its chords count a length in a two-dimensional space with gravity is established for $q\to1$ at low temperature; away from there the space is a way of speaking.
  `,
  cheats: md`
A diagram says only which chords cross. That they are drawn straight, and how bright, is our choice; the only thing that means something is how many lie between two places on the rim. The space of smooth lengths is a piece of hyperbolic space; only in the limit of great cold does the rim run once round the whole disc.
  `,
  about: md`
    There is a quantum system without any space: very many particles, all coupled to all at random, the model of Sachdev, Ye and Kitaev. In one limit it can be solved by a game with chords [1811.02584]. Mark points on a circle, whose length is the inverse temperature. Join them in pairs in every possible way. Give each {gold|chord} the same weight, and each _crossing_ a factor $q$. That sum is the partition function, exactly.

    Now take the two {blue|places} on the rim and move them. Count the {blue|chords} that lie between them, and multiply by $\lambda=-\ln q$. This number behaves like a **distance**. For small $q$ few chords cross, and the count is noise. Turn $q$ towards one: hundreds of chords come, then thousands, the noise fades, and what is left is the length of a geodesic in a curved space in which gravity acts. A space has come out of counting [2208.07032].

    It is an old idea of geometry, turned round. Crofton measured the length of a curve by throwing lines at random and counting how many hit it. Here only the lines are given.

    Corrections to this length [2608.07634] and to its growth in real time [2606.20220] are computed now. That it must stop growing in the end, because the number of states is finite, is seen in other ways [2107.06286], [2412.02038]. Whether the same system also describes de Sitter space, the world of an accelerating universe, is disputed; this picture takes no side.
  `,
  controls,
  actions: { again: ['Throw again', 'Another diagram, just as likely'] },
  scenes: {
    'Space appears': { ...plain, q: 0.985, beta: 14 },
    'Only noise': { ...plain, q: 0.5, beta: 6 },
    'Hardly a crossing': { ...plain, q: 0.02, beta: 12 },
    Warm: { ...plain, q: 0.985, beta: 2 },
    'Very cold': { ...plain, q: 0.99, beta: 25, points: [0.03, 0.53] },
  },
  claims: [
    claim(
      md`
In the double-scaled limit the density of states of the SYK model, and with it the partition function, is this sum over chords
      `,
      'theorem',
      md`
Feng, Tian and Wei [1801.10073]; for spins Erdős and Schröder [1407.1552]; the chords: Berkooz, Isachenkov, Narovlansky and Torrents [1811.02584]
      `,
    ),
    claim(
      md`
For $q\to1$ and at low temperature the number of chords times $\lambda$ becomes, up to a constant, the length of a geodesic in Jackiw-Teitelboim gravity
      `,
      'established',
      md`
Lin [2208.07032]; Goel, Narovlansky and Verlinde [2301.05732]
      `,
    ),
    claim(
      md`
The length of a curve is proportional to the mean number of times that random lines cross it
      `,
      'theorem',
      md`
Crofton 1868; for these chords the second derivative of the length is their density up to a factor, worked out here after [2208.07032]
      `,
    ),
    claim(
      md`
Double-scaled SYK describes de Sitter space
      `,
      'contested',
      md`
For, in several ways: [2209.09999], [2310.16994]. Another dual, or de Sitter space elsewhere: [2404.03535], [2505.08116]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Mean length half way round, λ = 0.05, βJ = 5',
      () => mean(heat, 4)[2],
      1.6413,
      1e-3,
      'an independent program with the density of states',
    ),
    oracle('The same a quarter round', () => mean(heat, 4)[1], 1.3115, 1e-3, 'the same'),
    oracle(
      'The same half way, λ = 0.01, βJ = 20',
      () => mean({ lambda: 0.01, beta: 20 }, 2)[1],
      3.909,
      1e-3,
      'the same',
    ),
    oracle(
      '600 throws, half way round, λ = 0.05, βJ = 5',
      () => {
        const [thrower, chance] = [new Thrower(heat), dice(5)];
        let sum = 0;
        for (let i = 0; i < 600; i++) sum += 0.05 * between(thrower.throw(chance), 0.2, 0.7);
        return sum / 600;
      },
      1.6413,
      0.05,
      'the exact mean',
    ),
    oracle(
      'Speed v of the smooth solution for βJ = 10',
      () => classical(10),
      0.8317,
      1e-4,
      md`
$\beta J=\pi v/\cos(\pi v/2)$
      `,
    ),
  ],
  threads: [
    ['carpentry', 'has this space ready made, and sends light through it'],
    ['films', 'measures entanglement by an area'],
  ],
  picture: () => import('./picture'),
});
