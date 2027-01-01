import { choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import type { Vec2 } from '../../kernel/types';
import { saddle, spectrum, type Zeros } from './spectrum';

/** Zeros are kept so far apart: where two meet the space itself is singular. And none is further out than this. */
const APART = 0.12;
const FAR = 4;

export const controls = {
  degree: slider(2, 6, 3, 'Zeros', 'The degree of the polynomial P', { step: 1 }),
  phase: slider(0, 180, 24.9, 'Phase', 'The threads are straight lines of this phase', {
    step: 0.1,
    unit: '°',
  }),
  shown: choice(
    { one: 'At this phase', all: 'All at once' },
    'one',
    'Particles',
    'Only those of the phase of the silk, or every one at its own',
  ),
  wall: toggle(false, 'The wall', 'Where the zero that you moved last would let two phases agree', {
    when: (s: { degree: number }) => s.degree === 3,
  }),
  zeros: numbers([1.15, 1.25, -1.55, -0.3, 0.3, -0.95, -1.05, 1.3, 1.75, -0.3, -0.25, 0.45], [[-FAR, FAR]]), // prettier-ignore
  size: numbers([2.4], [[0.8, 8]]),
};
/** One that lies too near to those before it goes to the nearest place round them that is free. */
function spread(list: readonly number[], count: number): number[] {
  const zeros = Array.from({ length: 6 }, (_, i) => [list[2 * i], list[2 * i + 1]]);
  for (let i = 1; i < count; i++) {
    const near = ([x, y]: number[]) =>
      zeros.slice(0, i).find((z) => Math.hypot(z[0] - x, z[1] - y) < 0.99 * APART);
    const [own, other] = [zeros[i], near(zeros[i])];
    if (!other) continue;
    const way = Math.atan2(own[1] - other[1], own[0] - other[0]);
    const free = Array.from({ length: 72 }, (_, k) => {
      // Ring by ring, and on each from the side where it is.
      const [ring, n] = [1 + Math.floor(k / 12), k % 12];
      const a = way + ((n % 2 ? 1 : -1) * Math.ceil(n / 2) * Math.PI) / 6;
      return [other[0] + ring * APART * Math.cos(a), other[1] + ring * APART * Math.sin(a)];
    });
    zeros[i] = free.find((z) => Math.max(...z.map(Math.abs)) <= FAR && !near(z)) ?? own;
  }
  return zeros.flat();
}
const circle = (n: number, r: number, turn = 0) =>
  Array.from({ length: 6 }, (_, k) => (2 * Math.PI * k) / n + turn).flatMap((a) => [
    Number((r * Math.cos(a)).toFixed(3)),
    Number((r * Math.sin(a)).toFixed(3)),
  ]);
const plain = { shown: 'one', wall: false, size: [2.4] } as const;

const R3 = Math.sqrt(3);
const cubic: Zeros = [[0, 0], [R3, 0], [-R3, 0]]; // prettier-ignore
const between = (y: number) => spectrum([[0, 0], [1, 0], [0.5, y]]).length; // prettier-ignore
const round = (n: number): Vec2[] =>
  Array.from({ length: n }, (_, k) => [Math.cos((2 * Math.PI * k) / n), Math.sin((2 * Math.PI * k) / n)]); // prettier-ignore

export default view({
  mathematics: 'theorem',
  physics: 'established',
  standing: md`
In type IIB string theory near such a singularity of the Calabi-Yau space, these are the particles of an Argyres-Douglas theory, a four-dimensional theory with twice the least supersymmetry. Nature shows none.
  `,
  cheats: md`
Each three-sphere has three dimensions; you see the {gold|thread} below it, and a veil whose width goes like the radius of the two-sphere above each point, not to scale. The space goes on for ever. A thread turns gold within a few degrees of its exact phase. Single fibres of the silk are chance; their directions are not.
  `,
  about: md`
    The silk is a plane with the coordinate $z$. Above it stands the Calabi-Yau space $y^2+uv=P(z)$, with a two-sphere over each point, which shrinks to nothing at the {white|zeros} of $P$. The threads are the lines on which $\sqrt{P}\,dz$ has one fixed phase. Three leave every zero.

    Turn the phase: pull the silk round, or press the button. At some phases a thread runs from one zero to another, in {gold|gold}. The two-spheres above it close to a three-sphere of the least volume that it can have. A D3-brane wrapped on it is a **particle**, with the mass and the phase of $\gold{Z}=\int\sqrt{P}\,dz$.

    Drag a zero, and the {gold|threads} and their charges change smoothly, until the charges of two threads with a common end point the same way. There stands a {red|wall}. On one side a third particle is a bound state of the other two; on the other it has fallen apart into them. The number of particles jumps, though the theory did not.

    Between two zeros there is never more than one such thread. So $n$ zeros make at most $n(n-1)/2$ particles. They make at least $n-1$, for so many independent charges there are. The program finds them from one picture of the silk: each particle flips one edge of a triangulated polygon.

    Replace the square root by a cube root, and threads may join in threes. Such webs are counted today [2507.07971], [2610.23752].
  `,
  controls,
  actions: { turn: ['Turn the phase', 'Half a turn; it lingers at every particle'] },
  scenes: {
    'A particle': { ...plain, degree: 3, phase: 24.9, zeros: controls.zeros.value },
    'Two become three': { ...plain, shown: 'all', wall: true, degree: 3, phase: 20, zeros: [-1.3, 0, 1.3, 0, 0, 0.42, ...controls.zeros.value.slice(6)] }, // prettier-ignore
    'As few as can be': { ...plain, shown: 'all', degree: 5, phase: 30, zeros: [-1.9, 0, -0.95, 0, 0, 0, 0.95, 0, 1.9, 0, 0, 1.2] }, // prettier-ignore
    'As many as can be': { ...plain, shown: 'all', degree: 6, phase: 12, zeros: circle(6, 1.5) },
    'Three at once': { ...plain, degree: 6, phase: 90, zeros: circle(6, 1.5) },
  },
  repair: (s) => {
    return {
      ...s,
      zeros: spread(s.zeros, s.degree),
      size: [Math.max(0.8, Math.min(8, s.size[0]))],
    };
  },
  compare: { with: { shown: 'all' }, name: 'Every particle' },
  claims: [
    claim(
      md`
A D3-brane on a three-sphere above a line of constant phase between two zeros is a BPS particle of mass $|\int\sqrt P\,dz|$
      `,
      'established',
      md`
Klemm, Lerche, Mayr, Vafa and Warner [hep-th/9604034]; Shapere and Vafa [hep-th/9910182], section 4
      `,
    ),
    claim(
      md`
Two zeros are joined by at most one such line, and $n$ zeros by $n-1$ to $n(n-1)/2$ of them
      `,
      'theorem',
      md`
[hep-th/9910182], section 5
      `,
    ),
    claim(
      md`
At a wall the third line of a cubic breaks at the zero between its ends, into the other two
      `,
      'theorem',
      md`
[hep-th/9910182], section 5
      `,
    ),
    claim(
      md`
The threads from the zeros triangulate a polygon with $n+2$ corners, and each particle flips one edge as the phase turns
      `,
      'theorem',
      md`
Gaiotto, Moore and Neitzke [0907.3987]; Bridgeland and Smith [1302.7030]
      `,
    ),
    claim(
      md`
Turning the phase once through all flips finds every particle
      `,
      'established',
      md`
the mutation method of [1112.3984]
      `,
    ),
  ],
  oracles: [
    oracle('Particles for P = z³ − 3z', () => spectrum(cubic).length, 2, 0.5, md`
[hep-th/9910182], section 5.1: zeros on a line
      `), // prettier-ignore
    oracle('Particles for P = z³ − 1', () => spectrum(round(3)).length, 3, 0.5, 'the same: zeros on a circle'), // prettier-ignore
    oracle('Particles for P = z⁶ − 1', () => spectrum(round(6)).length, 15, 0.5, 'the same'),
    oracle(
      'Mass of each particle for P = z³ − 1',
      () => Math.hypot(...spectrum(round(3))[0].Z),
      1.4571904,
      1e-6,
      'B(⅓, 3⁄2)/√3, with Euler’s beta function',
    ),
    oracle(
      'The wall for the zeros 0, 1 and ½ + iy: y where two particles become three',
      () => {
        let [low, high] = [0.1, 0.5];
        for (let i = 0; i < 24; i++) {
          const y = (low + high) / 2;
          if (between(y) === 2) low = y;
          else high = y;
        }
        return low;
      },
      0.2310264,
      1e-6,
      md`
0.231 in [hep-th/9910182], section 5.1; more digits from hypergeometric functions
      `,
    ),
    oracle(
      'Miss of the two halves of the threads, z⁶ − 1',
      () => Math.max(...spectrum(round(6)).map((s) => saddle(round(6), s).gap)),
      0,
      1e-9,
      'a line has no gap',
    ),
  ],
  threads: [
    ['counting', 'counts black holes that fall apart in the same way'],
    ['bubbles', 'lets two-spheres vanish where these shrink'],
    ['branes', 'moves other branes on a plane'],
  ],
  picture: () => import('./picture'),
});
