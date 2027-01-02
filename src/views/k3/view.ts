import { camera, choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { gauss, localAt, square } from './curvature';
import { sample, solve, type Quartic } from './metric';
import { shaped } from './shape';
import { beside, mesh } from './surface';

export const controls = {
  camera: camera([-1.05, 0.42, 4.6], [1.5, 14]),
  a: slider(-0.85, 1.8, 0, 'a', 'How much of x²y² + y²z² + z²x² is in the quartic', {
    step: 0.005,
  }),
  b: slider(-4, 1, -1.5, 'b', 'How much of (x² + y² + z²) w²', { step: 0.005 }),
  c: slider(
    -2,
    4,
    1,
    'c',
    'How much of w⁴; at 0 a sphere has shrunk to a point in the middle, and this place is left out',
    { step: 0.005 },
  ),
  metric: choice(
    { flat: 'Ricci-flat', study: 'Of the space around' },
    'flat',
    'Metric',
    'The one that string theory asks for, or that which the surface has from the projective space in which it lies',
  ),
  aim: slider(-180, 180, 35, 'Direction of the geodesic', 'Turns it round its bead', {
    step: 1,
    unit: '°',
  }),
  length: slider(0, 30, 14, 'Its length', 'In units in which a complex line has the area π', {
    step: 0.1,
  }),
  start: numbers([0.4, -1.1, 0.7], [[-8, 8]], [3, 3]),
};

const fermat: Quartic = { a: 0, b: 0, c: -1 };
const cage: Quartic = { a: 0.6, b: -1.8, c: 1 };
const fitted = new Map<Quartic, ReturnType<typeof solve>>();
const metric = (q: Quartic) => {
  if (!fitted.has(q)) fitted.set(q, solve(q, 4, sample(q, 450)));
  return fitted.get(q)!;
};
const plain = { metric: 'flat', aim: 35, length: 14, start: controls.start.value } as const;

export default view({
  mathematics: 'numerical',
  error:
    'σ, always on screen: a thousandth where the surface is smooth, several hundredths near a node',
  physics: 'established',
  standing: md`
That strings may move on Ricci-flat K3 surfaces follows from string theory at large size, and Yau proved that the metrics exist. Nobody has observed such a dimension.
  `,
  cheats: md`
A K3 has four dimensions, and we show two of them: the points with real coordinates. Distances _on_ the surface are true in the metric, not the shape that it has in the space around it. The metric is an approximation. Close to a node it is poor, and the curvature there is wrong, mostly too low: compare its sum with the exact one. σ tells how far off the metric is on the whole, and may miss a thin neck. Each piece of the gold line is a geodesic, but on saddles small errors grow fast: where a long one ends cannot be trusted. While you pull, the quartic follows your hand by a fraction of a second, and the line is the geodesic nearest to where it lay before; when you let go it runs out anew in its own direction.
  `,
  about: md`
    String theory needs six dimensions more than we see, or four if one is content with six. The simplest closed space for them that is curved and yet solves Einstein's equations without matter is the K3 surface: with fewer than four dimensions every such space is flat. That its metric exists was proved in 1978. No formula for it is known.

    Here is one that is computed. Take the solutions of a quartic equation in complex numbers. _Pull at the surface_: it follows the hand, the equation changes, and the metric is found anew. It is written as $K = \tfrac1k \ln p$ with a polynomial $p$ of degree $k$ in the coordinates and as much in their conjugates [math/0512625], and its numbers are chosen so that the volume is as even as it can be [0908.2635]. The reading $\sigma$ is what is left of the error. It falls by a factor from degree to degree.

    What you see are the points with real coordinates. Complex conjugation keeps the metric, and so this surface is totally geodesic: the {gold|gold line} is a geodesic of the surface and of the whole K3 at once. Touch the surface to start it elsewhere. The colour is the curvature, {red|red} as on a sphere, {blue|blue} as on a saddle.

    Pull until a neck is thin, and the curvature gathers there. The waist of the neck is the equator of a sphere that reaches into the other two dimensions and shrinks to a point. With it goes the mass of a brane wrapped on it, and in type IIA theory without a B field there a gauge symmetry appears. On the far side the necks are gone, and the space is smooth again.

    Metrics of this kind, with six dimensions, are now computed to find how strongly particles couple, and with it their masses [2410.19728], [2402.01615]; how they depend on the shape [2606.28487], and what else they are good for [2605.23900], are open questions.
  `,
  controls,
  repair: (s) => ({ ...s, c: beside(s.c) }),
  actions: {
    sharpen: ['Refine to degree 8', 'A better metric for this surface; it takes some seconds'],
  },
  scenes: {
    'Twelve necks': { ...plain, a: 0, b: -1.5, c: 1, camera: [-1.05, 0.42, 4.6] },
    'About to close': { ...plain, a: 0, b: -1.43, c: 1, camera: [-1.05, 0.42, 4.6] },
    'Eight spheres': { ...plain, a: 0, b: -1.36, c: 1, length: 8, camera: [-1.05, 0.42, 4.6] },
    'Six windows': { ...plain, a: 0.6, b: -1.8, c: 1, camera: [-0.95, 0.4, 4.8] },
    'Fermat’s quartic': { ...plain, a: 0, b: 0, c: -1, camera: [-1.05, 0.42, 4.9] },
    'Close to Kummer’s': {
      ...plain,
      a: -0.85,
      b: -0.8,
      c: 0.52,
      length: 10,
      camera: [-0.8, 0.3, 4.6],
    },
  },
  compare: { with: { metric: 'study' }, name: 'Not Ricci-flat' },
  claims: [
    claim(
      md`
A K3 surface has exactly one Ricci-flat metric in each Kähler class
      `,
      'theorem',
      md`
Yau, _Communications on Pure and Applied Mathematics_ 31 (1978) 339
      `,
    ),
    claim(
      md`
Algebraic metrics come as near to it as one likes, for a smooth quartic with an error that falls exponentially with the degree
      `,
      'numerical',
      md`
[0908.2635]; metrics of this form: [math/0512625]
      `,
    ),
    claim(
      md`
The real points are the fixed points of an isometry, and so totally geodesic; they are a special Lagrangian surface
      `,
      'theorem',
      md`
Bryant [math/9902076]
      `,
    ),
    claim(
      md`
The real surface of $x^4 + y^4 + z^4 = w^4$ has exactly the area $2\pi$, twice that of a complex line
      `,
      'exact',
      md`
our calculation, by integrals of Dirichlet's kind: the file oracles/k3.py, 2026; the picture gives it too
      `,
    ),
  ],
  oracles: [
    oracle(
      'Euler number of the K3, as the mean of its curvature squared',
      () => {
        const s = sample(fermat, 700, 4);
        return s.weight.reduce(
          (sum, w, n) => sum + w * square(localAt(fermat, metric(fermat), s.points.subarray(8 * n, 8 * n + 8), false, true)), // prettier-ignore
          0,
        );
      },
      24,
      1,
      'the theorem of Gauss, Bonnet and Chern; the spread is that of 2800 random points',
    ),
    oracle(
      'Area of the real surface of Fermat’s quartic, by 2π',
      () => shaped(fermat, metric(fermat), mesh(fermat, 50)).area / (2 * Math.PI),
      1,
      3e-3,
      'exact: √2 Γ(1/4) Γ(3/4) = 2π',
    ),
    oracle(
      'Curvature summed over the surface with six windows, by 2π',
      () => shaped(cage, metric(cage), mesh(cage, 60)).bend / (2 * Math.PI),
      -8,
      0.06,
      'the theorem of Gauss and Bonnet: five handles',
    ),
    oracle(
      'Curvature on its corner',
      () => gauss(localAt(cage, metric(cage), [0.94405744, 0, 0.94405744, 0, 0.94405744, 0, 1, 0], true, true)), // prettier-ignore
      2.345,
      0.15,
      'an independent program with degree 6, by differences; here degree 4',
    ),
    oracle(
      'σ of degree 4 for Fermat’s quartic',
      () => metric(fermat).sigma,
      1.6e-3,
      2e-4,
      'an independent fit to other points',
    ),
  ],
  threads: [
    ['branes', 'is what remains of a K3 when the torus in it shrinks'],
    ['threads', 'has spheres that vanish in another Calabi-Yau space'],
  ],
  picture: () => import('./picture'),
});
