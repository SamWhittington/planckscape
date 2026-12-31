import { camera, choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { balance, curve, loopOf } from './loop';
import { circles, lineAndCircle, radiated } from './waves';

/** A closed curve on the sphere from its places in space, as longitudes and latitudes by turns. */
const laid = (n: number, f: (t: number) => readonly [number, number, number]) =>
  Array.from({ length: n }, (_, i) => f((2 * Math.PI * i) / n)).flatMap(([x, y, z]) => [
    Number(Math.atan2(y, x).toFixed(3)),
    Number(Math.atan2(z, Math.hypot(x, y)).toFixed(3)),
  ]);
/** The seam of a tennis ball, moved to one side. */
const seam = (aside: number) =>
  laid(20, (t) => {
    const [a, b] = [0.74, 0.26];
    const p = [
      a * Math.cos(t) + b * Math.cos(3 * t),
      a * Math.sin(t) - b * Math.sin(3 * t),
      2 * Math.sqrt(a * b) * Math.sin(2 * t),
    ];
    const d = [
      -a * Math.sin(t) - 3 * b * Math.sin(3 * t),
      a * Math.cos(t) - 3 * b * Math.cos(3 * t),
      4 * Math.sqrt(a * b) * Math.cos(2 * t),
    ];
    const m = Math.hypot(...d);
    // Across the seam on the sphere.
    const q = [p[1] * d[2] - p[2] * d[1], p[2] * d[0] - p[0] * d[2], p[0] * d[1] - p[1] * d[0]];
    return [p[0] + (aside * q[0]) / m, p[1] + (aside * q[1]) / m, p[2] + (aside * q[2]) / m];
  });
const FIRST = laid(12, (t) => [Math.cos(t), Math.sin(t), 0.32 * Math.sin(2 * t + 0.6) - 0.12]);
const SECOND = laid(12, (t) => [0.34 * Math.sin(3 * t), Math.cos(t), Math.sin(t)]);

export const controls = {
  camera: camera([-1.1, 0.32, 5.6], [3, 14]),
  pen: choice(
    { first: 'Blue', second: 'Red' },
    'second',
    'The curve that you draw',
    'Blue waves run one way round the string, red ones the other',
  ),
  tone: slider(
    1,
    64,
    2,
    'Tone of the gravitational waves',
    'By the lowest that the string can give; the glass shows where it goes',
    { step: 1 },
  ),
  first: numbers(FIRST, [[-7, 7]], [10, 48]),
  second: numbers(SECOND, [[-7, 7]], [10, 48]),
};
const plain = { camera: controls.camera.value, pen: 'second', tone: 2 } as const;
/** A great circle, tilted, run through in one sense or the other. */
const ring = (tilt: number, sense = 1) =>
  laid(12, (t) => [
    Math.cos(t),
    sense * Math.sin(t) * Math.cos(tilt),
    sense * Math.sin(t) * Math.sin(tilt),
  ]);

export default view({
  mathematics: 'exact',
  physics: 'established',
  standing: md`
This is the classical string of Nambu and Goto in flat space: the limit of a highly excited string in string theory, and the usual model of a cosmic string. No cosmic string has been seen.
  `,
  cheats: md`
The string is drawn with a thickness that it does not have, and its past in {blue|blue}. It does not feel the gravitational waves that it sends out, and it runs through itself, where a real one might split. Two curves drawn at will belong to no closed string: each is changed, as by the aberration of starlight, until its mean is in the middle. That is why they move when you let go, and if they lay far off, it can make or undo a crossing. A drawn line does not say how much of the string runs in each direction either; we share it out evenly along the line.
  `,
  about: md`
    A string moves in waves that run round it with the speed of light, some one way, some the other. At each place on the string each wave has a direction. All the directions of one wave together make a closed curve on a sphere, and so do those of the other. The **two curves are the whole motion**, if one also knows how fast each is run through, exactly and for ever: there is nothing to simulate.

    Draw a new curve on the glass with the pen that you choose, or pull at one that is there. A closed string at rest needs two curves that each balance round the middle of the sphere. Yours need not: each is moved, as by the aberration of starlight, until it balances.

    Where the {blue|blue} curve crosses the {red|red} one, two waves run in the same direction, and one point of the string moves with the **speed of light**. The string folds back on itself there and cracks like a whip, once in each period. Two curves that divide the sphere usually cross, but they need not: with the seam of a tennis ball and its neighbour the string never cracks.

    The glow on the glass is where the string sends its gravitational waves. In the low tones it shines almost everywhere. Turn to a high tone, and what is left are beams from the cracks [gr-qc/0004075], and from places where the curves nearly meet; those die out in still higher tones. Such bursts are searched for in the data of gravitational-wave detectors [2101.12248]. Loops from simulations begin with kinks. Their own radiation rounds these off into cracks, but in 2024 such cracks were found to be very weak [2411.10366].
  `,
  controls,
  scenes: {
    'It cracks': { ...plain, first: FIRST, second: SECOND },
    'It never cracks': { ...plain, first: seam(0), second: seam(0.24) },
    'Nearly a turning rod': { ...plain, first: ring(0), second: ring(0.25, -1) },
    'It beats like a heart': { ...plain, first: ring(0), second: ring(0.12) },
    'A high tone': { ...plain, first: FIRST, second: SECOND, tone: 40 },
  },
  repair: (s) => ({
    ...s,
    first: s.first.slice(0, 2 * Math.floor(s.first.length / 2)),
    second: s.second.slice(0, 2 * Math.floor(s.second.length / 2)),
  }),
  claims: [
    claim(
      md`
Two closed curves on a sphere, each run through at a given pace and with its mean in the middle, give every motion of a closed string at rest that has no kinks
      `,
      'theorem',
      md`
Kibble and Turok 1982, [doi:10.1016/0370-2693(82)90993-5](<https://doi.org/10.1016/0370-2693(82)90993-5>)
      `,
    ),
    claim(
      md`
Where they cross a point of the string reaches the speed of light
      `,
      'theorem',
      md`
the same; Turok 1984, [doi:10.1016/0550-3213(84)90407-3](<https://doi.org/10.1016/0550-3213(84)90407-3>)
      `,
    ),
    claim(
      md`
Smooth strings without any such point exist
      `,
      'theorem',
      md`
The example here; for strings with kinks Garfinkle and Vachaspati 1987, [doi:10.1103/PhysRevD.36.2229](https://doi.org/10.1103/PhysRevD.36.2229)
      `,
    ),
    claim(
      md`
In high tones the waves are beams from the cracks
      `,
      'established',
      md`
Damour and Vilenkin [gr-qc/0004075], [gr-qc/0104026]
      `,
    ),
    claim(
      md`
The spin is at most that of a rod that turns with its ends at the speed of light, $J\le M^2/4\pi T$ for a closed string of mass $M$ and tension $T$
      `,
      'exact',
      md`
the doubled rod; Goddard, Goldstone, Rebbi and Thorn 1973, [doi:10.1016/0550-3213(73)90223-X](<https://doi.org/10.1016/0550-3213(73)90223-X>)
      `,
    ),
  ],
  oracles: [
    oracle(
      'How far a drawn curve is from balance, once brought to rest',
      () =>
        Math.hypot(
          ...[0, 1, 2].map(
            (k) =>
              balance(curve([0, 0.4, 0.6, 1.2, 1.4, 0.7, 1, 0.1, 0.5, -0.1])).reduce(
                (s, p) => s + p[k],
                0,
              ) / 512,
          ),
        ),
      0,
      1e-12,
      'the boost to the rest frame',
    ),
    oracle(
      'Spin of a doubled rod, by the most',
      () => loopOf(ring(0), ring(0, -1)).spin,
      1,
      1e-4,
      'the leading Regge trajectory',
    ),
    oracle(
      'Cracks of the tennis ball’s seam and its neighbour',
      () => loopOf(seam(0), seam(0.24)).cusps.length,
      0,
      0.5,
      'they do not cross',
    ),
    oracle(
      'Waves of a circle that collapses and opens again, in its second tone',
      () => radiated(...circles(1, 128), 2),
      1.426683,
      0.01,
      'Bessel functions, and an integral over the world sheet',
    ),
    oracle(
      'Waves of a doubled rod that turns, in its second tone',
      () => radiated(...circles(-1, 128), 2),
      13.904485,
      0.05,
      'the same',
    ),
    oracle(
      'Waves of the string of Allen, Casper and Ottewill in its lowest tone',
      () => radiated(...lineAndCircle(64), 1),
      12.947223,
      0.02,
      md`
[gr-qc/9405037], whose sum over all tones is 39.0025; from Bessel functions
      `,
    ),
    oracle(
      'The same in the fifth tone',
      () => radiated(...lineAndCircle(64), 5),
      1.483731,
      0.01,
      'the same',
    ),
  ],
  threads: [
    ['fuzzball', 'winds a string on a circle, and finds the spacetime that it makes'],
    ['threads', 'has particles from strings of another kind'],
  ],
  picture: () => import('./picture'),
});
