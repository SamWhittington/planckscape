import { camera, choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { lags, source } from './kernel';
import { ALPHA, metric, space } from './space';

export const controls = {
  camera: camera([0.6, 0.3, 10.5], [4.5, 40]),
  gaze: numbers(
    [0.15, 0.32],
    [
      [-Infinity, Infinity],
      [-1.55, 1.55],
    ],
  ),
  where: choice(
    { map: 'At the river', ride: 'From the star' },
    'map',
    'Look',
    'At a map of space, true to scale; or with the eyes of somebody who rides on the surface of the star',
  ),
  time: slider(-1, 1, -0.3, 'Time', 'From the fall to the flight; at 0 the star turns', {
    step: 0.001,
  }),
  mass: slider(
    0.5,
    10,
    1,
    'Mass',
    'In Planck masses, 0.02 milligrams. The larger, the closer to Einstein',
    { unit: 'mₚ' },
  ),
  classical: toggle(false, 'Without quantum gravity', '', { when: () => false }),
};

/** Where the light comes from that arrives on the star at a time (in units of the mass) with this cosine. */
function light(mass: number, time: number, c: number) {
  const { a, ends, lags: series, horizons } = space(mass);
  lags.splice(0, lags.length, ...series);
  return source(c, time, a, ends, horizons !== null, 600);
}
const ray = 'integration of order 8 that knows only the metric, oracles/bounce.py';

export default view({
  mathematics: 'numerical',
  error: 'the spacetime is exact; the directions of light are good to 10⁻⁴',
  physics: 'contested',
  standing: md`
An exact solution of an effective model from loop quantum cosmology, not derived from the full theory. Most agree on the way down to the turn. What follows is disputed, and the inner horizon is probably unstable.
  `,
  cheats: md`
A hole of a few Planck masses leaves no room for light: a wave short enough to see it by would weigh as much as the hole. What you see are the null lines of the geometry. Dust is cold; its glow, its clouds and the stars on the other side are ours. The eye adapts: colours are shifted as they should be, brightness less. For a hole with the mass of the Sun nothing would show outside: its horizon would shift by one part in $10^{77}$. Only deep inside is the effect large.
  `,
  about: md`
    A star of dust falls together under its own weight. In Einstein's theory nothing stops it. In loop quantum cosmology a universe of dust cannot become denser than a certain limit, but turns and grows again. This model puts such a universe into empty space, as a star, and asks what the space around it must be [2210.02253].

    Think of space as a river that falls towards the star. Every grain is a clock that falls freely. The river is {blue|slower than light} far away and {gold|faster} between the two horizons: there nothing can stand still. In Einstein's theory it would run ever faster. Here gravity turns repulsive, the river slows down, and at the surface of the star it stops. Take the star and press it together: it gives way to a least size, and then leaves on the other side.

    That is another space, not ours. The river now runs outwards through a **white hole**. The small drawing shows all of it, with the star as a {gold|golden line}.

    _Ride on the star_ and look up. After the turn the past of the star itself appears as a ring above you. The old sky remains as a band below it, and as a disc straight above that shrinks to a point. The first of the two {red|red lines} goes on as an inner horizon, which the star crosses. At that moment you see in this point the whole future of the old sky in one flash, with energy without limit, and this is what makes it unstable [2308.10746]. From then on a black disc opens there: its light would come from beyond the red line, from a region that nothing before it determines. We leave it black. Later the other sky opens.

    How it goes on after the turn is open. Some find a shock wave that comes out into our own space after a time that grows with the square of the mass [2109.08667], [2203.04238]; others a smooth white hole, and the shock an artefact of coordinates [2307.07797]. A third group finds a shock if the bounce is not symmetric [2608.05818]. Or the white hole may lie in our own future [2302.03872].
  `,
  controls,
  actions: { fall: ['Let it fall', 'Lets the time run, through the turn and out again'] },
  scenes: {
    'The river falls': { where: 'map', time: -0.3, mass: 1, camera: [0.6, 0.3, 10.5] },
    'The turn': { where: 'map', time: 0, mass: 1, camera: [0.6, 0.3, 8] },
    'On the way down': { where: 'ride', time: -0.62, mass: 1, gaze: [0.15, 0.32] },
    'The old sky closes': { where: 'ride', time: 0.3, mass: 1, gaze: [0.3, 0.35] },
    'In the white hole': { where: 'ride', time: 0.45, mass: 1, gaze: [0, 0.75] },
    'Another sky': { where: 'ride', time: 0.75, mass: 1, gaze: [0, 1.25] },
    'Too light for a hole': { where: 'map', time: -0.2, mass: 0.7, camera: [0.6, 0.3, 10.5] },
    'Ten Planck masses': { where: 'map', time: -0.3, mass: 10, camera: [0.6, 0.3, 8] },
  },
  compare: { with: { classical: true }, name: 'Einstein' },
  claims: [
    claim(
      md`
Outside the star the metric has $f = 1 - 2M/r + \alpha M^2/r^4$, with $\alpha = 16\sqrt3\,\pi\gamma^3$ in Planck units; the picture takes $\gamma = 0.2375$
      `,
      'exact',
      md`
Lewandowski, Ma, Yang and Zhang [2210.02253]
      `,
    ),
    claim(
      md`
Below 0.83 Planck masses the star turns without ever having had a horizon
      `,
      'exact',
      md`
The same, [2210.02253], for this $\gamma$
      `,
    ),
    claim(
      md`
In the time of falling dust space is flat at each moment, but no single such time covers the way in and the way out
      `,
      'exact',
      md`
Fazzini, Rovelli and Soltani [2307.07797]
      `,
    ),
    claim(
      md`
Small disturbances grow without limit at the inner horizon, which probably becomes a singularity
      `,
      'contested',
      md`
[2308.10746]; no such growth is found in the models of [2109.08667]
      `,
    ),
    claim(
      md`
What happens after the turn: a white hole, or a shock wave
      `,
      'contested',
      md`
[2307.07797], [2109.08667], [2203.04238], [2608.05818]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Least mass with a horizon (Planck masses)',
      () => {
        let [lo, hi] = [0.5, 1];
        for (let i = 0; i < 40; i++) {
          const m = (lo + hi) / 2;
          if (space(m).horizons) hi = m;
          else lo = m;
        }
        return hi;
      },
      0.83135932328,
      1e-9,
      '4√α/(3√3), 2210.02253',
    ),
    oracle(
      'Outer horizon for the mass 2 (Planck lengths)',
      () => 2 * space(2).horizons![1],
      3.92271011332359,
      1e-9,
      'the closed form in 2210.02253',
    ),
    oracle(
      'Its inner horizon',
      () => 2 * space(2).horizons![0],
      1.183148068404797,
      1e-9,
      'the same',
    ),
    oracle(
      'Curvature where the star turns, the same for every mass',
      () => {
        // f'' and f' at the least radius of a star of the mass 3, by differences.
        const { a, turn } = space(3);
        const [h, r] = [1e-4, turn];
        const [p, q] = [metric(r + h, a), metric(r - h, a)];
        const [d1, d2] = [(p - q) / (2 * h), (p + q - 2 * metric(r, a)) / h ** 2];
        return (d2 ** 2 + (4 * d1 ** 2) / r ** 2) / 3 ** 4;
      },
      5760 / ALPHA ** 2,
      0.5,
      '5760/α², from the metric',
    ),
    oracle(
      'α/M² for the Sun, times 10⁷⁶',
      () => 1e76 * ALPHA * (2.176434e-8 / 1.98841e30) ** 2,
      1.4,
      0.01,
      'CODATA and the mass of the Sun',
    ),
    oracle(
      'Light of the old sky after the turn: the angle that it has swept round the hole',
      () => light(1, 0.3, 0.45)[0],
      1.989499650419937,
      1e-4,
      ray,
    ),
    oracle('Light of the other sky', () => light(1, 2.6, 0.87)[0], 2.579245814282049, 1e-4, ray),
    oracle(
      'The star sees itself: how large it was',
      () => light(1, 0.7, 0.45)[2],
      1.0360851994592588,
      1e-4,
      ray,
    ),
  ],
  threads: [
    ['black-hole', 'shows a hole as astronomers see it, and the fall into it'],
    ['penrose', 'maps the whole of this spacetime on one page'],
    ['hinge', 'asks whether the atoms behind such models allow curved space at all'],
  ],
  picture: () => import('./picture'),
});
