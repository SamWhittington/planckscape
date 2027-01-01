import { camera, choice, claim, oracle, slider, view } from '../../app/view';
import { closedBetween, curveFrom, type Space, stageOf } from './kernel';

const two = (s: { holes: string }) => s.holes === 'two';
export const controls = {
  camera: camera([-1.1, 0.3, 4.3], [1.5, 30]),
  holes: choice(
    { one: 'One hole', two: 'Two holes' },
    'one',
    'Inside',
    'One hole, seen by those who fall in; or two, at a moment of rest',
  ),
  height: slider(
    -1.2,
    2.4,
    0.7657742,
    'The bead',
    'Where on the axis the surface starts, in units of the mass',
    { step: 0.001, unit: 'M' },
  ),
  distance: slider(0.3, 1.2, 0.65, 'Distance of the holes', 'In units of the whole mass', {
    step: 0.005,
    unit: 'M',
    when: two,
  }),
  share: slider(0.05, 0.5, 0.2, 'Mass of the smaller', 'As a share of the whole', {
    step: 0.01,
    when: two,
  }),
  cut: slider(0, 200, 120, 'Cut open', 'How much of the round is left away', {
    step: 1,
    unit: '°',
  }),
};

const one: Space = { kind: 'falling', holes: [{ z: 0, m: 1 }] };
const pair: Space = {
  kind: 'resting',
  holes: [
    { z: 0, m: 0.8 },
    { z: 0.65, m: 0.2 },
  ],
};
const magic = (near: number) => closedBetween(one, near - 0.01, near + 0.01, 4, 1)[0];
/** How close to the axis the curve from this height comes back. */
const miss = (z: number) =>
  Math.min(
    ...curveFrom(pair, z)
      .filter((p) => p.s > 0.3)
      .map((p) => p.P),
  );

export default view({
  mathematics: 'numerical',
  error: 'heights to seven digits',
  physics: 'established',
  standing: md`
These surfaces follow from general relativity alone. Nobody outside can see them; they matter for how horizons are found in simulations and how two become one.
  `,
  cheats: md`
The surfaces depend on how one cuts spacetime into moments: here those of observers who fall from rest, or one moment at which two holes stand still. For two holes the space is stretched, and its true areas are larger than drawn. The enamel, the wires and the cut are ours.
  `,
  about: md`
    A flash of light sent outwards from a closed surface makes a larger surface: that is what outwards means. Inside a black hole it is not so. Between the two lie surfaces on which outgoing light neither spreads nor shrinks. The best known is the horizon itself, the border of the trapped region.

    It is not alone. Start at any height on the axis and follow the rule; the wall that you get is unique. Usually it swerves away from the axis and runs off. At certain heights it comes back at a right angle and closes: {gold|small rings} on the axis mark them. The first such vase crosses itself once, the next twice, and so on, apparently without end [2005.05350].

    With _two holes_ the same rule finds the horizon of each. Bring them closer, and all at once there are two surfaces more that hold both: an outer one, which is the horizon of the merged hole as simulations see it, and an inner one. They were born as a pair. The inner one meets the two old horizons at the moment when these touch. But that is not their end: they pass through each other, and each vanishes later together with another such surface [2104.10265], [2104.11344].

    How many there are is open, and so is what they mean. For rotating holes the first were found in 2022 [2210.15685].
  `,
  controls,
  // The bead stays on the piece of the axis that is there.
  repair: (s) => {
    const [low, high] = stageOf(s).axis;
    return { ...s, height: Math.min(high, Math.max(low, s.height)) };
  },
  actions: { next: ['Next closed surface', 'Down the axis to the next height at which it closes'] },
  scenes: {
    'One loop': { holes: 'one', height: 1.0374341, cut: 120, camera: [-1.1, 0.3, 5.6] },
    'Two loops': { holes: 'one', height: 0.7657742, cut: 120, camera: [-1.1, 0.3, 4.3] },
    'Four loops': { holes: 'one', height: 0.5359712, cut: 120, camera: [-1.1, 0.3, 3.1] },
    'Runs off': { holes: 'one', height: 0.86, cut: 120, camera: [-1.1, 0.3, 9] },
    'Around two holes': {
      holes: 'two',
      height: 0.7760027,
      distance: 0.65,
      share: 0.2,
      cut: 120,
      camera: [-1.1, 0.3, 7],
    },
    'The inner one': {
      holes: 'two',
      height: 0.7304755,
      distance: 0.65,
      share: 0.2,
      cut: 120,
      camera: [-1.1, 0.3, 7],
    },
  },
  claims: [
    claim(
      md`
At certain heights, and only there, the surface closes; each crosses itself once more than the last
      `,
      'numerical',
      md`
[2005.05350]
      `,
    ),
    claim(
      md`
Inside the inner horizon of a charged hole the number of loops is finite
      `,
      'numerical',
      md`
[2111.09373]
      `,
    ),
    claim(
      md`
When two holes merge, an outer and an inner common horizon appear together, and the inner one later meets the two old ones
      `,
      'numerical',
      md`
[2104.10265], [2104.11344]
      `,
    ),
  ],
  oracles: [
    oracle(
      'First height at which it closes (M)',
      () => magic(1.037)?.z,
      1.0374341,
      1e-6,
      'an independent integration of order 8; published as 1.037 in 2005.05350',
    ),
    oracle(
      'Second height (M)',
      () => magic(0.766)?.z,
      0.7657742,
      1e-6,
      'the same; published as 0.766',
    ),
    oracle('Its area, in units of 16π M²', () => magic(0.766)?.area, 0.11132, 1e-5, 'the same'),
    oracle(
      'Two holes: distance from the axis at which the curve from the published height 0.775299193 returns',
      () => miss(0.775299193),
      0,
      1e-4,
      'Booth, Hennigar and Pook-Kolb 2021',
    ),
    oracle('And from 0.7304755', () => miss(0.7304755), 0, 1e-4, 'the same'),
  ],
  threads: [
    ['black-hole', 'shows the hole from outside, and the fall into it'],
    ['merger', 'shows the event horizon of two holes that become one'],
  ],
  picture: () => import('./picture'),
});
