import { camera, claim, numbers, oracle, slider, view } from '../../app/view';
import type { Vec4 } from '../../kernel/types';
import { advance, begin, PACE, sums } from './solver';

const PAIR = [-5, -0.8, 1.2, 0, 5, 0.8, -1.2, 0];
export const controls = {
  camera: camera([-1.35, 0.62, 29], [8, 60]),
  time: slider(0, 80, 3.1, 'Time', 'At 0 the holes can be moved, and thrown anew', { step: 0.01 }),
  spin: slider(0, 1.5, 0.99, 'Spin of each hole', 'Its angular momentum over twice its mass', {
    step: 0.01,
  }),
  /** For each hole its place and its velocity. */
  holes: numbers(
    PAIR,
    [
      [-8, 8],
      [-8, 8],
      [-3, 3],
      [-3, 3],
      [-8, 8],
      [-8, 8],
      [-3, 3],
      [-3, 3],
      [-8, 8],
      [-8, 8],
      [-3, 3],
      [-3, 3],
      [-8, 8],
      [-8, 8],
      [-3, 3],
      [-3, 3],
    ],
    [4, 16],
  ),
};
const plain = { camera: controls.camera.value, time: 3.1, spin: 0 } as const;

/** One turning, flying drop followed on a coarse grid: how far its density is off after two units of time. */
function flight(): number {
  const [n, half, a] = [30, 4.5, 0.7];
  const d = (2 * half) / n;
  let state: Float64Array = Float64Array.from(begin([[-0.8, 0, 0.8, 0]], a, n, half));
  const steps = Math.ceil(2 / (PACE * d * d));
  for (let i = 0; i < steps; i++) state = advance(state, n, d, 2 / steps);
  const then = begin([[0.8, 0, 0.8, 0]], a, n, half);
  return state.reduce((s, x, i) => (i % 4 ? s : Math.max(s, Math.abs(x - then[i]))), 0);
}
/** How fast a wave of number k on a flat horizon grows. */
function growth(k: number): number {
  const [n, half] = [44, 6];
  const d = (2 * half) / n;
  let state: Float64Array = new Float64Array(4 * n * n);
  // The growing wave: p = -(1 - k)/k . grad m, so that V = p / m is i (1 - k) times R.
  for (let q = 0; q < n * n; q++) {
    const x = ((q % n) + 0.5) * d - half;
    state.set([1e-7 * Math.cos(k * x), -1e-7 * Math.sin(k * x), 0, 0], 4 * q);
  }
  const at = () => state[4 * ((n / 2) * n + n / 2)];
  const before = at();
  const steps = Math.ceil(1 / (PACE * d * d));
  for (let i = 0; i < steps; i++) state = advance(state, n, d, 1 / steps);
  return Math.log(at() / before);
}
const start = (holes: readonly Vec4[], spin: number) => sums(begin(holes, spin));

export default view({
  mathematics: 'numerical',
  error: 'about 1 % for the times at which things happen',
  physics: 'established',
  standing: md`
These are Einstein's equations for black holes in $D$ dimensions, to leading order in $1/D$. The formation of a neck, the bars and their decay have been seen in full simulations in six and more dimensions. Nobody claims that our four dimensions behave so.
  `,
  cheats: md`
You see two of the many dimensions. Height is the size of the horizon in all others, drawn as if they were a dozen. The picture ends where a drop reaches the rim of the region that is computed. In these equations a neck thins for ever; that it breaks, and shows what no horizon should show, is known from other simulations. Thin lines mark where the density has fallen by another factor $e$. {gold|Gold} ones move fast.
  `,
  about: md`
    In very many dimensions the field of a black hole ends abruptly outside its horizon. What is left of gravity is a **liquid**: the horizon is a drop on a plane, with a mass, a pressure and a viscosity, and Einstein's equations are those of its flow [1506.06772].

    Set the time to 0, take a hole and put it elsewhere, pull at the {gold|end of its throw}, and let go. What becomes of the drop depends almost only on its spin by its mass, $J/M$. Below 2 it settles to a round hole. Between 2 and $4/\sqrt3\approx2.31$ it turns for ever as a bar. In a world of finitely many dimensions the bar would slow down, for it sends out gravitational waves; here they are too weak to be seen. Above that it stretches to a dumb-bell and becomes **two holes**, which fly apart, just above only after a very long time [1812.05017].

    That is remarkable. For a horizon to part, its neck must shrink to nothing, and there the curvature grows without bound, in sight of everyone. It is strong evidence that Penrose's cosmic censorship fails in many dimensions [1908.03424], [2011.03049].

    With one sign changed, the same equations are those of a horizon in _anti-de Sitter space_, which by holography is a hot plasma. That one does not hold together in drops: it rings.
  `,
  controls,
  actions: {
    throw: ['Throw', 'Lets the time run'],
    again: ['Take back', 'To the time 0'],
    more: ['Add a hole', 'Up to four'],
  },
  scenes: {
    'They break apart': { ...plain, spin: 0.99, holes: PAIR },
    'They become one': {
      ...plain,
      spin: 0.4,
      time: 3.6,
      holes: [-5, -0.5, 1.2, 0, 5, 0.5, -1.2, 0],
    },
    'A bar that lasts': { ...plain, time: 22, holes: [-5, -1.5, 1.5, 0, 5, 1.5, -1.5, 0] },
    'Three at once': {
      ...plain,
      spin: 0.3,
      time: 0,
      holes: [-5.2, -3, 1, 0.35, 5.2, -3, -0.8, 0.9, 0, 6, -0.2, -1.2],
    },
  },
  claims: [
    claim(
      md`
To leading order in $1/D$ Einstein's equations for such horizons are those of a fluid on a plane
      `,
      'established',
      md`
Emparan, Suzuki and Tanabe [1506.06772]; Bhattacharyya and others [1504.06613]
      `,
    ),
    claim(
      md`
A round hole with $J/M>2$ is unstable; bars exist above 2 and last up to $J/M=4/\sqrt3$
      `,
      'established',
      md`
[1807.01131]; [1812.05017]
      `,
    ),
    claim(
      md`
Collisions with more spin end in two holes
      `,
      'numerical',
      md`
[1812.05017], [1908.03424]; in full gravity in six and seven dimensions [2011.03049]
      `,
    ),
    claim(
      md`
Simulations show cosmic censorship failing in more than four dimensions
      `,
      'numerical',
      md`
Strings of horizon: Lehner and Pretorius [1006.5960]; for collisions the evidence is [1812.05017], [2011.03049]
      `,
    ),
    claim(
      md`
On a flat horizon a wave of number $k$ grows at the rate $k(1-k)$
      `,
      'exact',
      md`
Gregory and Laflamme's instability in this limit, [1506.06772]
      `,
    ),
  ],
  oracles: [
    oracle(
      'A turning drop in flight: how far its shape is off',
      flight,
      0,
      1e-4,
      'the exact hole of Myers and Perry',
    ),
    oracle(
      'Growth of a wave with k = 0.6 on a flat horizon',
      () => growth(0.6),
      0.24,
      0.006,
      md`
$k(1-k)$, [1506.06772]
      `,
    ),
    oracle(
      'Spin by mass of two holes with spin 0.99, speed 1.2, 1.6 apart',
      () =>
        start(
          [
            [-5, -0.8, 1.2, 0],
            [5, 0.8, -1.2, 0],
          ],
          0.99,
        ).spin,
      2.94,
      1e-3,
      md`
$2a+ub/2$, [1908.03424]
      `,
    ),
  ],
  threads: [
    ['merger', 'follows a merger in four dimensions, where horizons cannot part'],
    ['company', 'keeps charged holes at rest'],
    ['globe', 'looks at a plasma and finds the hole in it'],
  ],
  picture: () => import('./picture'),
});
