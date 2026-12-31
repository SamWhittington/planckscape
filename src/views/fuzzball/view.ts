import { camera, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import type { Vec3 } from '../../kernel/types';
import { lay, profile } from './curve';
import { near, travel } from '../../light/bps-string';

const curve = (n: number, f: (t: number) => Vec3) =>
  Array.from({ length: n }, (_, i) =>
    f((2 * Math.PI * i) / n).map((x) => Math.round(1e3 * x) / 1e3),
  ).flat();
const circle = curve(16, (t) => [Math.cos(t), Math.sin(t), 0]);
const wavy = curve(40, (t) => {
  const r = 1 + 0.38 * Math.cos(5 * t);
  return [r * Math.cos(t), r * Math.sin(t), 0.42 * Math.sin(4 * t)];
});
/** Fourteen waves of random strength and phase, always the same. */
const intricate = (() => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const waves = Array.from({ length: 14 }, (_, k) =>
    Array.from({ length: 6 }, () => random() / (1 + 0.12 * k)),
  );
  const at = (t: number, i: number) =>
    waves.reduce(
      (s, w, k) => s + w[2 * i] * Math.cos((k + 1) * t) + w[2 * i + 1] * Math.sin((k + 1) * t),
      0,
    );
  return curve(48, (t) => [at(t, 0), at(t, 1), at(t, 2)]);
})();

export const controls = {
  camera: camera([-1.571, 0.38, 11], [3, 60], [-1.54, 1.54]),
  curve: numbers(wavy, [[-20, 20]], [24, 144]),
  string: toggle(
    true,
    'Show the string',
    'As a golden thread that stops light. Without it only its spacetime is seen',
  ),
  patience: slider(
    5,
    150,
    40,
    'Patience',
    'How long to wait for light, in times of light across the radius of the circle. What comes later is dark',
    { step: 1 },
  ),
  hole: toggle(false, 'The black hole', '', { when: () => false }),
};

/** Where light ends that would pass the middle of the circle at the distance b in its plane, if a string so thick stops it. */
const past = (b: number, thin: number) => {
  const r = 60;
  const side = b / r / (1 + 1 / r ** 2);
  return travel([-r, 0, 0], [Math.sqrt(1 - side * side), side, 0], 1, 40, thin, 4, 6000)[0][3];
};
const edge = (yes: (x: number) => boolean, from: number, to: number) => {
  for (let i = 0; i < 9; i++) {
    const x = (from + to) / 2;
    if (yes(x) === yes(from)) from = x;
    else to = x;
  }
  return (from + to) / 2;
};
const laid = (list: readonly number[]) => {
  const c = profile(list);
  lay(c);
  return c;
};

export default view({
  mathematics: 'exact',
  physics: 'contested',
  standing: md`
The solutions belong to supergravity, the limit of string theory at low energies. That the microstates of a black hole look like this is the fuzzball proposal [hep-th/0502050], [2204.13113]. Its critics find that, without angular momentum, the typical states of these charges are not smooth geometries [1408.4798], and that quantum fluctuations blur the difference from a hole [1804.10616].
  `,
  cheats: md`
Dark means late, not swallowed: light that needs longer than your patience is left out, and light that runs along the string for very long is shown as the mean of the sky. The gold and the thickness of the string are ours, and later echoes of it are drawn fainter. You see three of the four dimensions of space. The two charges are equal here, and the light does not move round the small circle. A drawn curve is lifted out of its plane, or it would cut itself.
  `,
  about: md`
    One closed curve in space is a complete spacetime. It is the shape of a string that is wound on a small circle and carries waves; seen in another way, it is a bound state of D1- and D5-branes. For every curve the solution is exact [hep-th/0109154], and no curve gives a horizon [hep-th/0212210]. _Draw_ one, or pull at the {gold|string}, and see its light.

    The charges fix the length of the curve, if it is run through evenly, as here. The more it winds, the smaller the ball in which it must fit, and the deeper light sinks before it comes out again. A circle is transparent. An intricate curve with the same charges sends nearly all light back late and scrambled: hide the {gold|string} and there is a dark disc, as large as the shadow of the black hole with these charges, whose radius is $\sqrt{Q_1} + \sqrt{Q_5}$. _Compare_ the two.

    That is the fuzzball proposal in one picture: a black hole would be the average over a huge number of such states, none of which has a horizon, and nothing that falls in would be lost. How far this holds is disputed. The state that you draw is a coherent and untypical one, and the hole with these two charges alone has a horizon of no area.

    For holes of finite size, smooth states are known too [1607.03908], and pictures of some have been computed [2103.12075]. Open today is whether there are enough of them, and whether typical states look like this.
  `,
  controls,
  actions: { draw: ['Draw a curve', 'Then draw a closed curve in the picture with one stroke'] },
  scenes: {
    'A wavy circle': { curve: wavy, string: true, patience: 40, camera: [-1.571, 0.38, 11] },
    'The circle': { curve: circle, string: true, patience: 40, camera: [-1.571, 0.38, 11] },
    'An intricate curve': {
      curve: intricate,
      string: true,
      patience: 40,
      camera: [-1.571, 0.38, 11],
    },
    'The same, string hidden': {
      curve: intricate,
      string: false,
      patience: 40,
      camera: [-1.571, 0.38, 11],
    },
  },
  repair: (s) => ({ ...s, curve: s.curve.slice(0, 3 * Math.floor(s.curve.length / 3)) }),
  compare: { with: { hole: true }, name: 'The black hole' },
  claims: [
    claim(
      md`
Every closed curve gives an exact solution of supergravity with the charges of a D1-D5 bound state
      `,
      'exact',
      md`
[hep-th/0109154], [hep-th/0202072]
      `,
    ),
    claim(
      md`
If the curve does not cut itself and is never at rest, the spacetime is smooth, without horizon or singularity
      `,
      'exact',
      md`
[hep-th/0212210]
      `,
    ),
    claim(
      md`
The black hole with the same charges looks from far away like a dark disc of radius $\sqrt{Q_1} + \sqrt{Q_5}$
      `,
      'exact',
      md`
The least value of $\sqrt{(r^2+Q_1)(r^2+Q_5)}/r$, worked out here
      `,
    ),
    claim(
      md`
The microstates of black holes are such horizonless objects
      `,
      'contested',
      md`
For: [hep-th/0502050], [2204.13113]. Against: [1804.10616]
      `,
    ),
    claim(
      md`
Without angular momentum, the smooth geometries do not describe typical states
      `,
      'established',
      md`
[1408.4798]
      `,
    ),
    claim(
      md`
Other horizonless solutions of string theory cast shadows much like those of black holes, because light strays on long chaotic orbits and is strongly reddened
      `,
      'numerical',
      md`
[2103.12075], [2212.06837]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Light in the plane of the circle, with its sense, that comes to 1.1 a: impact parameter (a)',
      () => (laid(circle), edge((b) => past(b, 0.1) === 2, 1.5, 1.7)),
      1.5762,
      0.01,
      'the root of the radial equation u² + (3 - J²) u + 3 - 2J = 0, u = r² - 1, for Q = a²',
    ),
    oracle(
      'Light that circles round the circle for ever, against its sense (a)',
      () => (laid(circle), -edge((b) => past(-b, 0) === 1, 3.3, 2.7)),
      -3,
      0.01,
      'the double root of the same equation: 2√Q + a',
    ),
    oracle(
      'Angular momentum of the circle, over the most',
      () => profile(circle).spin,
      1,
      0.01,
      'the circle encloses the greatest area',
    ),
    oracle(
      'Field in the middle of the circle, Q/a² = 1',
      () => (laid(circle), near([0, 0, 0], 1e6)[0][3] / (2 * Math.PI)),
      1,
      0.01,
      'all of the curve is at the distance a',
    ),
  ],
  threads: [
    ['black-hole', 'has a horizon and looks much the same'],
    ['company', 'bends light by the same law round real horizons'],
  ],
  picture: () => import('./picture'),
});
