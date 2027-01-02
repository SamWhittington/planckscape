import { camera, choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { eye, trace } from '../../light/kerr';
import { circling, echo, lastStable, lightCircles, shadow } from '../../light/orbits';

export const controls = {
  camera: camera([0.25, 0.17, 27], [2.2, 200], [-1.54, 1.54]),
  gaze: numbers(
    [0, 0],
    [
      [-9, 9],
      [-1.5, 1.5],
    ],
  ),
  spin: slider(0, 0.998, 0.94, 'Spin', 'Angular momentum in units of the most it can have', {
    step: 0.002,
  }),
  charge: slider(0, 0.99, 0, 'Charge', 'In the same units. Real holes have hardly any'),
  observer: choice(
    { hovers: 'Hovers', falls: 'Falls' },
    'hovers',
    'You',
    'Held at a distance, or falling from rest far away',
  ),
  depth: slider(
    0,
    1,
    0.45,
    'How deep',
    'From 30 masses away to the inner horizon, or with little spin and charge to just before the centre',
    {
      step: 0.001,
      when: (s: { observer: string }) => s.observer === 'falls',
    },
  ),
  gas: choice(
    { none: 'None', dense: 'Dense', thin: 'Thin' },
    'dense',
    'Gas',
    'A dense disc hides what lies behind it; thin gas shines through itself',
  ),
  unfold: slider(
    0,
    30,
    0,
    'Unfold the ring',
    'Stretches the distance from the ring of light: each ring within it becomes as wide as the last',
    {
      step: 0.1,
      when: (s: { observer: string }) => s.observer === 'hovers',
    },
  ),
  orders: toggle(
    false,
    'Colour by half turns',
    'Light that went half round the hole once, twice, three times …',
  ),
  straight: toggle(false, 'Without gravity', '', { when: () => false }),
};

const degree = Math.PI / 180;
/** Width of the shadow of a hole seen from the distance r, times r. */
const width = (a: number, q2: number, th: number) => {
  const r = 1e8;
  const { rims } = shadow(r, th, a, q2, 3);
  return r * (rims[0][1] + rims[2][1]);
};

export default view({
  mathematics: 'exact',
  physics: 'observed',
  standing: md`
Outside the horizon this geometry has passed every test, from the orbits of stars to gravitational waves and the images of the Event Horizon Telescope. The inside is theory.
  `,
  cheats: md`
The hole has stood alone for ever; a real one is a collapsed star. The colours are those of a disc of 5600 K, and its threads are drawn, not simulated. A real disc hides most of the ring. Within the horizon the film runs ever slower. It ends at the inner horizon, which nature would not leave intact, or, with little spin and charge, just before the centre, where we close the eye.
  `,
  about: md`
    Every point of this picture is one ray of light, followed back through the exact spacetime of a rotating, charged black hole to the {gold|gas}, to a star, or into the dark.

    The disc behind the hole appears above and below it, because its light bends over the poles. One side is brighter: there the gas comes towards you at up to 0.6 of the speed of light. Take the gas away, and you see the **shadow** of the hole. It is not the horizon but wider, 2.6 times without spin and more with it; the disc in front hides part of it.

    At its edge sits a thin {gold|ring}. It is made of light that went round the hole half a turn or more. Within it lies a thinner ring of light that made one more half turn, and so on without end; each is a complete, squeezed picture of the whole sky. _Unfold the ring_ stretches them apart. Theory says by which factor each is thinner than the last, $\gold{e^{\gamma}}$, and the picture measures it. The proposed space telescope BHEX wants to do the same with a real hole [2406.12917].

    The small drawing tells where you are: your distance from the centre against the time of one who falls, with both horizons and the {red|singularity}. _Fall in_, and nothing special happens at the horizon. You see the sky all the way: it does not shrink to a point behind you, as is often said. If the hole rotates, the dark stays a disc with the whole world around it. At one edge you meet the light that went round with the hole, bluer and bluer, until beside it all else is dark. In nature such streams would end your fall [0811.1926].
  `,
  controls,
  actions: { dive: ['Fall in', 'Let go, from rest far away, and drag to look around'] },
  scenes: {
    'The disc': {
      observer: 'hovers',
      gas: 'dense',
      unfold: 0,
      orders: false,
      spin: 0.94,
      charge: 0,
      camera: [0.25, 0.17, 27],
    },
    'The bare hole': {
      observer: 'hovers',
      gas: 'none',
      unfold: 0,
      orders: false,
      spin: 0.94,
      charge: 0,
      camera: [0.25, 0.17, 27],
    },
    'The ring unfolded': {
      observer: 'hovers',
      gas: 'thin',
      unfold: 16,
      orders: true,
      spin: 0.94,
      charge: 0,
      camera: [0.25, 0.5, 27],
    },
    'Like M87*': {
      observer: 'hovers',
      gas: 'thin',
      unfold: 0,
      orders: false,
      spin: 0.9,
      charge: 0,
      camera: [0.25, 1.27, 40],
    },
    Inside: {
      observer: 'falls',
      gas: 'dense',
      unfold: 0,
      orders: false,
      spin: 0.94,
      charge: 0,
      depth: 0.77,
      gaze: [0.69, 0],
    },
  },
  repair: (s) => ({
    ...s,
    charge: Math.min(s.charge, Math.floor(100 * Math.sqrt(0.9965 - s.spin ** 2)) / 100),
    unfold: s.observer === 'falls' ? 0 : s.unfold,
    camera: s.unfold > 0 ? [s.camera[0], s.camera[1], Math.max(8, s.camera[2])] : s.camera,
  }),
  compare: { with: { straight: true, unfold: 0, observer: 'hovers' }, name: 'Without gravity' },
  claims: [
    claim(
      md`
The shadow of a hole without spin has the radius $3\sqrt3\,M$; the horizon has $2M$
      `,
      'theorem',
      md`
Synge 1966, [doi:10.1093/mnras/131.3.463](https://doi.org/10.1093/mnras/131.3.463)
      `,
    ),
    claim(
      md`
Gas shines as Novikov, Page and Thorne computed for a thin disc, from the last stable circle outwards
      `,
      'established',
      md`
Page and Thorne 1974, [doi:10.1086/152990](https://doi.org/10.1086/152990)
      `,
    ),
    claim(
      md`
Each ring of light is thinner than the one before, far enough in, by a factor that depends only on the hole and the direction
      `,
      'theorem',
      md`
[1907.04329], [1910.12873]
      `,
    ),
    claim(
      md`
Towards the inner horizon of a rotating hole, light that goes round with it fast enough is seen ever bluer, without bound; all other light is not
      `,
      'theorem',
      md`
From the equations of Carter 1968, [doi:10.1103/PhysRev.174.1559](https://doi.org/10.1103/PhysRev.174.1559)
      `,
    ),
    claim(
      md`
At the inner horizon the smallest disturbance makes the curvature grow without bound, though space and time themselves can still be continued a little
      `,
      'established',
      md`
Poisson and Israel 1990, [doi:10.1103/PhysRevD.41.1796](https://doi.org/10.1103/PhysRevD.41.1796); [1710.01722]
      `,
    ),
    claim(
      md`
The ring in the images of the Event Horizon Telescope is gas near the hole, blurred, and not yet this thin ring
      `,
      'observed',
      md`
[1906.11238]; [1906.00873]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Shadow without spin, across (M)',
      () => width(0, 0, Math.PI / 2),
      2 * Math.sqrt(27),
      1e-4,
      'Synge 1966: 6√3',
    ),
    oracle(
      'Shadow of spin 0.94 seen from 17°, across (M)',
      () => width(0.94, 0, 17 * degree),
      9.732092776,
      1e-6,
      'the closed form of the critical curve with 40 digits',
    ),
    oracle(
      'Last stable circle, spin 0.9 (M)',
      () => lastStable(0.9, 0),
      2.32088304176,
      1e-9,
      md`
Bardeen, Press and Teukolsky 1972, [doi:10.1086/151796](https://doi.org/10.1086/151796)
      `,
    ),
    oracle(
      'Circling light against the spin 0.9 (M)',
      () => lightCircles(0.9, 0)[1],
      3.9102679391,
      1e-9,
      'the same',
    ),
    oracle(
      'Angular momentum of light circling at 2 M, spin 0.94',
      () => circling(2, 0.94, 0)[0],
      1.43531914894,
      1e-9,
      md`
[1910.12881]
      `,
    ),
    oracle(
      'Exponent of the rings, spin 0.94, radius 2.35 M',
      () => echo(2.35, 0.94, 0).growth,
      2.490274,
      1e-6,
      md`
[1910.12873]
      `,
    ),
    oracle(
      'A ray through the disc of a hole of spin 0.94: second passage (M)',
      second,
      3.21129597574709,
      1e-7,
      'elliptic functions with 40 digits',
    ),
  ],
  threads: [
    ['vases', 'shows surfaces inside this hole'],
    ['company', 'sets two holes side by side'],
    ['merger', 'lets one swallow the other'],
    ['fuzzball', 'has no horizon, and can look much the same'],
    ['radiation', 'shows how a horizon makes particles out of empty space'],
    ['penrose', 'maps all of space and time round such a hole, and lets you fly there'],
  ],
  picture: () => import('./picture'),
});

/** Light at the place (3.1, 4.3) M on the sky of a very distant observer, 17 degrees from the axis. */
function second(): number {
  const [th, a, r] = [17 * degree, 0.94, 1e9];
  const [east, north] = [3.1 / r, 4.3 / r];
  const m = Math.hypot(1, east, north);
  const light = trace(
    eye(r, th, a, 0, [-1 / m, -north / m, east / m], false),
    a,
    0,
    1.4,
    1e9,
    false,
    false,
    40,
    40000,
  );
  return light[0][0];
}
