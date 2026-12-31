import { camera, claim, oracle, slider, view } from '../../app/view';
import { place } from './kernel';
import { angleOf, arrival, latest } from './message';

export const controls = {
  camera: camera([0.4, 0.28, 17], [6, 36]),
  moment: slider(0, 1, 0.62, 'Moment', 'Beads on both ends mark it; the message runs with it', {
    step: 0.001,
  }),
  early: slider(
    0.1,
    3.5,
    1.6,
    'Sent before the kick by',
    'By the clock of the right end, in units of β/2π',
    { step: 0.01 },
  ),
  kick: slider(
    -0.3,
    0.7,
    0.5,
    'Kick',
    'By how much a link between the ends, switched on for a moment, turns the cut',
    { step: 0.01 },
  ),
};
const plain = { camera: controls.camera.value, moment: 0.62, early: 1.6, kick: 0.5 } as const;
/** The threshold, found by trying. */
const threshold = (K: number, C = 1e4): number => {
  let [a, b] = [0, 12];
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (arrival(-angleOf(m, C), C, K) === null) a = m;
    else b = m;
  }
  return a;
};

export default view({
  mathematics: 'exact',
  physics: 'toy',
  standing: md`
Gravity in two dimensions after Jackiw and Teitelboim: no waves, and all of its dynamics is in the motion of the ends. It describes black holes near the greatest charge, close to their throat, and at low energies the quantum system of Sachdev, Ye and Kitaev. No experiment has made a wormhole; one that was announced as such in 2022 is disputed.
  `,
  cheats: md`
Space has one dimension here. The ends are cut where the glass has a finite width; the wormhole's own lie infinitely far out, and there a message must be sent earlier, by 0.42 β/2π. On the hyperboloid time would come back to its beginning; true anti-de Sitter space is wound round it without end. The message is so light that it moves nothing; a heavy one pushes its end away and closes the way again. What happens at the top, beyond the ends of time, is left away.
  `,
  about: md`
    Two-dimensional gravity can be made **as woodwork**. Its empty space, anti-de Sitter space, is a hyperboloid: time goes round it, space from side to side. The light rays in it are the straight lines that lie on this surface, the {blue|rulings}. A plane cuts it in two {gold|golden edges}, and what is left between them is a wormhole that joins two black holes, each with its own clock. The two brighter rulings that cross in the middle are its horizons.

    Send a {white|message} from the right end: it follows a ruling. Without a kick it always comes too late. The other end has already run out to infinity, and the message falls in. As long as the energy that light meets on its way is not negative on the whole, no wormhole of this kind can be crossed.

    Now **link** the two ends for a moment, as quantum mechanics allows. That sends {red|negative energy} inwards from both sides, and from then on another, turned plane does the cutting: the edges have a crease. The ends live a little longer. Each horizon parts in two, and whatever runs in the strip between them comes out on the other side, as a message does that was sent early enough. It never passed through the space between the two black holes. For whoever sees only the two quantum systems, a state was teleported [1608.05687], [1704.05333].

    How much can pass before the wormhole closes under the weight of the messages is limited [1704.05333]. What passes best through a wormhole in four dimensions is being worked out now [2606.12528].
  `,
  controls,
  actions: { play: ['Send it', 'From the beginning of time to its end'] },
  scenes: {
    'It comes through': { ...plain, moment: 0.86 },
    'No kick: lost': { ...plain, kick: 0, moment: 0.86 },
    'Sent too late': { ...plain, early: 0.9, kick: 0.3, moment: 0.86 },
    'From above': { ...plain, camera: [0.75, 0.9, 17], moment: 0.7 },
  },
  claims: [
    claim(
      md`
The light rays of two-dimensional anti-de Sitter space are the straight lines on a hyperboloid
      `,
      'theorem',
      md`
A quadric with two families of rulings; worked out here for the space of [1704.05333]
      `,
    ),
    claim(
      md`
The ends of the wormhole are plane cuts; a kick turns the plane
      `,
      'exact',
      md`
Maldacena, Stanford and Yang [1704.05333], section 3, eqs. 3.31 to 3.35
      `,
    ),
    claim(
      md`
A link of the right sign between the ends makes the wormhole traversable
      `,
      'established',
      md`
Gao, Jafferis and Wall [1608.05687]
      `,
    ),
    claim(
      md`
For ends far out a message passes if $2\arctan e^{-t}$ is less than the angle of the kick
      `,
      'exact',
      md`
Worked out here from [1704.05333]
      `,
    ),
    claim(
      md`
The experiment of 2022 on a quantum computer showed the dynamics of a traversable wormhole
      `,
      'contested',
      md`
Jafferis and others, [doi:10.1038/s41586-022-05424-3](https://doi.org/10.1038/s41586-022-05424-3); against it [2302.07897]; the answer [2303.15423]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Latest time to send for a kick of 0.02, by trying',
      () => threshold(0.02),
      4.605037,
      5e-4,
      'a separate program that follows rays between the planes',
    ),
    oracle('The same for 0.1', () => threshold(0.1), 2.994798, 5e-4, 'the same'),
    oracle(
      'For 0.5 and the edges as they are drawn',
      () => threshold(0.5, 2.5),
      0.941503,
      1e-5,
      'the same',
    ),
    oracle(
      'The same for 0.3, for ends infinitely far out',
      () => latest(0.3),
      1.88958,
      1e-5,
      md`
$-\ln\tan(K/2)$
      `,
    ),
    oracle(
      'Without a kick nothing passes, however early',
      () => Number(arrival(-angleOf(9, 1e4), 1e4, 0) !== null),
      0,
      0.5,
      md`
[1608.05687]
      `,
    ),
    oracle(
      'A ruling is straight: how far three of its places are from a line',
      () => {
        const [p, q, r] = [-1, 0.2, 1].map((x) => place(0.4 - x, x));
        const [d, e] = [q, r].map((v) => v.map((y, k) => y - p[k]));
        return Math.hypot(
          d[1] * e[2] - d[2] * e[1],
          d[2] * e[0] - d[0] * e[2],
          d[0] * e[1] - d[1] * e[0],
        );
      },
      0,
      1e-12,
      'the hyperboloid is ruled',
    ),
  ],
  threads: [
    ['chords', 'finds this space in a sum over chords'],
    ['black-hole', 'has horizons that nothing crosses twice'],
  ],
  picture: () => import('./picture'),
});
