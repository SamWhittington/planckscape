import { choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { fixedPoint, separatrix, track, turning, type Model } from './paths';

const ofTwo = { when: (s: { cutoff: string }) => s.cutoff === 'II' };
export const controls = {
  zoom: slider(0, 61, 0, 'Magnified', 'By so many powers of ten, towards the theory without gravity', { step: 0.1, unit: ' powers of ten' }), // prettier-ignore
  /** The theory that the hand has touched: its λ and g. */
  theory: numbers([-0.22, 0.4], [[-9, 0.4999], [0, 9]]), // prettier-ignore
  cutoff: choice(
    { Ia: 'Ia', Ib: 'Ib', II: 'II', III: 'III' },
    'Ia',
    'Cutoff',
    'Four ways to leave out the slow fluctuations of space. In an exact calculation all would agree',
  ),
  scalars: slider(0, 60, 0, 'Scalars', 'Fields like that of Higgs, which has four', { step: 1, ...ofTwo }), // prettier-ignore
  fermions: slider(0, 30, 0, 'Dirac fermions', 'The known quarks and leptons are 22.5 of them', { step: 0.5, ...ofTwo }), // prettier-ignore
  vectors: slider(0, 24, 0, 'Vectors', 'Fields like those of light and gluons: 12 are known', { step: 1, ...ofTwo }), // prettier-ignore
};

const plain = { cutoff: 'Ia', scalars: 0, fermions: 0, vectors: 0, zoom: 0, theory: [-0.22, 0.4] } as const; // prettier-ignore
const pure = (kind: number): Model => ({ kind, scalars: 0, fermions: 0, vectors: 0 });
const at = (model: Model) => fixedPoint(model)!;

export default view({
  mathematics: 'numerical',
  error: 'the equations are solved to nine digits; what they leave out is not known',
  physics: 'contested',
  standing: md`
That gravity has such a fixed point is a proposal of Weinberg's. This flow keeps two couplings of infinitely many, and space is Euclidean. The four cutoffs disagree by a factor of two, and that is an honest measure of the error. Critics doubt that the flow with $k$ says how gravity changes with energy [1911.02967]; its defenders answer in [2004.06810].
  `,
  cheats: md`
The threads show in which direction theories change, not how fast. Blue and gold tell by which power of the scale the strength of gravity changes. All matter here has no mass, so heavy particles do not drop out at large scales as they would. The red line uses the measured cosmological constant; where it turns depends on the cutoff.
  `,
  about: md`
    Every point of this silk is a theory of gravity at one scale. Upwards gravity is stronger, and to the right the cosmological constant is larger; both are measured in units of the scale itself. The threads run as a theory does when one looks at larger and larger scales. Touch the silk, and a {gold|golden thread} follows one theory both ways, with a pearl for each factor of ten.

    At small scales all threads near the {white|large pearl} spiral out of it. It is a **fixed point**: there gravity looks the same at every smaller scale, and stays finite without strings or loops. This is **asymptotic safety**. In this approximation a theory that begins there has only two numbers left to measure, as its two exponents say.

    The {blue|blue} part is classical physics: $G$ is constant. In the {gold|golden} part it falls like $1/k^2$. Our universe is the {red|red line}. It leaves the fixed point, goes almost exactly to the point without gravity, and turns away before it gets there, since the cosmological constant is not quite nought. _Fly to our world_: one must magnify by sixty powers of ten to see it turn [hep-th/0410119].

    Change the _cutoff_, and the fixed point moves: the small golden beads are where the other three put it. With cutoff II you can add matter. The particles that we know leave a fixed point; too many fermions take it away, and in finer calculations too many scalars do so too [1311.2898].
  `,
  controls,
  actions: {
    fly: ['Fly to our world', 'Down sixty powers of ten to where our universe turns, and back'],
  },
  scenes: {
    'All of pure gravity': { ...plain },
    'Where our world turns': { ...plain, zoom: 60.3, theory: [-1.2e-61, 2.4e-61] },
    'A spiral': { ...plain, theory: [0.32, 0.62] },
    'Another cutoff': { ...plain, cutoff: 'III', theory: [0.02, 0.2] },
    'With known matter': { ...plain, cutoff: 'II', scalars: 4, fermions: 22.5, vectors: 12, theory: [-0.3, 0.5] }, // prettier-ignore
    'Too many fermions': { ...plain, cutoff: 'II', fermions: 12, theory: [-0.3, 0.6] },
  },
  claims: [
    claim(
      md`
Gravity may have a fixed point at small scales, near which a few measured numbers determine everything
      `,
      'conjecture',
      md`
Weinberg 1979, in General Relativity: An Einstein Centenary Survey; reviewed in [2004.06810]
      `,
    ),
    claim(
      md`
With two couplings and the optimised cutoff the fixed point lies at $g=0.707$, $\lambda=0.193$, with the exponents $1.475\pm3.043\,i$; other cutoffs give $g$ from $0.33$ to $0.71$
      `,
      'numerical',
      md`
Codello, Percacci and Rahmede [0805.2909], table II
      `,
    ),
    claim(
      md`
The theory of our universe passes so close to the point without gravity that it turns at $g\approx10^{-60}$
      `,
      'proposal',
      md`
Reuter and Weyer [hep-th/0410119]
      `,
    ),
    claim(
      md`
The known particles are compatible with the fixed point, and there is a largest number of scalars and fermions
      `,
      'numerical',
      md`
Donà, Eichhorn and Percacci [1311.2898], in approximations of this kind
      `,
    ),
    claim(
      md`
The running of $G$ and $\Lambda$ with $k$ is not seen in the scattering of real particles at low energy
      `,
      'contested',
      md`
Donoghue [1911.02967]; discussed in [2004.06810]
      `,
    ),
  ],
  oracles: [
    oracle('Strength g at the fixed point, cutoff Ia', () => at(pure(0)).at[1], 0.70732, 1e-5, md`
[0805.2909], table II: 0.7073; g λ = 0.1367
`),
    oracle('Critical exponent there, its real part', () => at(pure(0)).re, 1.475, 5e-4, md`
[0805.2909], table II
`),
    oracle('The same with cutoff Ib', () => at(pure(1)).re, 1.689, 5e-4, md`
[0805.2909], table II
`),
    oracle('The same with cutoff II', () => at(pure(2)).re, 2.425, 5e-4, md`
[0805.2909], table II
`),
    oracle('The same with cutoff III', () => at(pure(3)).re, 1.752, 5e-4, md`
[0805.2909], table II
`),
    oracle('The line without Λ reaches the fixed point, to within', () => {
      const [, l, g] = separatrix(pure(0)).at(-1)!;
      return Math.hypot(l - at(pure(0)).at[0], g - at(pure(0)).at[1]);
    }, 0, 1e-4, md`
the line that joins both fixed points [hep-th/0110054]
`),
    oracle('There and back along a thread misses by', () => {
      const from = [0.02, 0.35] as const;
      const way = track(pure(0), from, 3).at(-1)!;
      const back = track(pure(0), [way[1], way[2]], -way[0]).at(-1)!;
      return Math.hypot(back[1] - from[0], back[2] - from[1]);
    }, 0, 1e-6, 'the flow can be run backwards'),
    oracle('Our universe turns at (µm)', () => 1e6 * turning(pure(0))!.length, 17.5, 0.1, md`
Λ G = 2.89 · 10⁻¹²² and g² = 8π Λ G, after [hep-th/0410119]
`),
  ], // prettier-ignore
  threads: [
    ['rope', 'sums over histories of space in the way that this flow is meant to define'],
    ['necklace', 'looks for the same fixed point with building blocks'],
    ['atoms', 'gives space a smallest scale instead'],
  ],
  picture: () => import('./picture'),
});
