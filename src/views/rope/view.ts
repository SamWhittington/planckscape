import { camera, choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { airy } from './airy';
import { exponent } from './kernel';
import { exact, integral, LAID, lay, slide, type Way } from './rope';

export const controls = {
  camera: camera([-1.42, 1.12, 13.5], [6, 28]),
  way: choice(
    { half: 'From 0', above: 'Above 0', below: 'Below 0' },
    'half',
    'How the rope is laid',
    'From duration 0 to infinity, or from end to end, past 0 on one side or the other',
  ),
  slid: slider(0, 1, 0, 'How far it has slid', 'Every place of the rope goes straight downhill', {
    step: 0.001,
  }),
  q: slider(
    0.3,
    8,
    5,
    'Size of the universe, a²',
    'At the end, in units of the radius of de Sitter space squared',
    { step: 0.01 },
  ),
  h: slider(
    4,
    40,
    10,
    'Quantum grain, ħ',
    'Planck’s constant times 8πG, in units of that radius squared',
    { step: 0.1 },
  ),
  /** Where the rope has been put by hand; two zeros if nowhere. */
  knots: numbers([0, 0], [[-9, 9]], [2, 22]),
};
const plain = { camera: controls.camera.value, q: 5, h: 10, slid: 0, knots: [0, 0] } as const;
/** The real or imaginary part of the integral after so many steps downhill. */
const after = (way: Way, q: number, steps: number, part: 0 | 1): number => {
  let rope = lay(way, LAID[way]);
  for (let i = 0; i < steps; i++) rope = slide(rope, { q, h: 10 });
  return integral(rope, { q, h: 10 })[part];
};

export default view({
  mathematics: 'exact',
  physics: 'contested',
  standing: md`
The integrals are exact. Whether this is how the universe began nobody knows, and which rope is the right one is disputed to this day. The model keeps one number of all that a universe has, its size.
  `,
  cheats: md`
The duration $N$ runs on a clock that goes faster the larger space is. The landscape rises as the logarithm of the logarithm of the integrand, so that heights and depths fit in one picture. Its mountains have no top and its abyss has no floor. The drawing of space beside it shows one of infinitely many histories that a pass stands for; that the universe began as half a sphere is a way of speaking.
  `,
  about: md`
    In quantum gravity the beginning of the universe is a sum over all histories that space can have. In the simplest model space is a round sphere and nothing else, and the sum becomes **one integral** over its duration $\gold{N}$, which may be a complex number. The landscape shows how large the integrand is for each $N$. The {gold|rope} is the path of the integral; each {gold|bead} is one turn of its phase.

    High up the integrand is large and turns round and round, and nearly everything cancels. Let the rope go: every place slides downhill. By Cauchy's theorem the integral does not change in any digit, while the turns die out. At last the rope hangs over the {white|passes}, and only they count. Each is a classical universe that begins with no size, in imaginary time. You can also take the rope and lay it elsewhere. The number changes only if you pull it across the abyss at $N=0$.

    Which rope is the right one? _From nothing on_ it comes to hang over an upper pass, which weighs $e^{-4\pi^2/\hbar}$ if the universe grows larger than the radius of de Sitter space: the weight of Vilenkin's universe, which tunnels out of nothing [1703.02076]. _Below the abyss_ it hangs over all four, and the lower two dominate with the inverse weight, that of Hartle and Hawking [1705.05340]. Its square goes as $e^{S}$, with the entropy $S$ of de Sitter space.

    Around the upper passes large ripples of space are more likely than small ones, says one side [1705.00192]; the other answers that the constraints of gravity ask for the lower path [2405.10307]. Other boundary conditions [2609.21585] and other dimensions [2609.33452] are being tried now.

    A universe that begins in a singularity instead is thought to behave there like a ball on a billiard table in hyperbolic space. That table is in the [Kac-Moody Atlas](https://samwhittington.github.io/Extended-Kac-Moody-Atlas/#A1+1/billiard).
  `,
  controls,
  actions: {
    slide: ['Let it slide', 'Down to the passes'],
    again: ['Lay it anew', 'As it was at first'],
  },
  scenes: {
    'From nothing on': { ...plain, way: 'half' },
    'Hanging still': { ...plain, way: 'half', slid: 1 },
    'Above: it falls apart': { ...plain, way: 'above', slid: 1 },
    'Below: all four passes': { ...plain, way: 'below', slid: 1 },
    'A small universe': { ...plain, way: 'half', q: 0.7, slid: 1 },
  },
  repair: (s) => ({ ...s, knots: s.knots.slice(0, 2 * Math.floor(s.knots.length / 2)) }),
  claims: [
    claim(
      md`
The sum over round spheres of all sizes becomes one integral over the lapse, with the exponent that is drawn
      `,
      'exact',
      md`
Halliwell and Louko 1989, [doi:10.1103/PhysRevD.39.2206](https://doi.org/10.1103/PhysRevD.39.2206); [1703.02076], eqs. 25 and 26
      `,
    ),
    claim(
      md`
Its value is made of products of Airy functions, which solve the equation of Wheeler and DeWitt
      `,
      'exact',
      md`
Derived here from [1703.02076], and compared to 18 digits
      `,
    ),
    claim(
      md`
A rope from 0 on ends over one upper pass alone, if the universe at the end is larger than the radius of de Sitter space
      `,
      'exact',
      md`
[1703.02076]
      `,
    ),
    claim(
      md`
This is the true amplitude for the beginning of the universe
      `,
      'contested',
      md`
For: [1703.02076], [1708.05104]. Against: [1705.05340], [1804.01102], [2405.10307]
      `,
    ),
    claim(
      md`
The squared amplitude of the lower passes goes as $e^{S}$ to leading order, with $S$ the entropy of de Sitter space
      `,
      'established',
      md`
Hartle and Hawking 1983, [doi:10.1103/PhysRevD.28.2960](https://doi.org/10.1103/PhysRevD.28.2960)
      `,
    ),
    claim(
      md`
The square of the amplitude is the probability of a universe
      `,
      'contested',
      md`
[2602.02682] argues that, with the norms put right, every closed universe has a probability of nearly one
      `,
    ),
  ],
  oracles: [
    oracle(
      'From nothing on, a² = 5, ħ = 10: the real part, after 300 steps downhill',
      () => after('half', 5, 300, 0),
      0.00546225871306883,
      1e-13,
      'Airy’s functions with 25 digits',
    ),
    oracle(
      'The same, the imaginary part',
      () => after('half', 5, 300, 1),
      0.00390605983922558,
      1e-13,
      'the same',
    ),
    oracle(
      'Below the abyss: the imaginary part',
      () => after('below', 5, 200, 1),
      30.439706460843,
      1e-9,
      'an integral with 25 digits along another path',
    ),
    oracle(
      'Above, by Airy’s functions',
      () => exact('above', { q: 5, h: 10 })[0],
      0.0109245174261377,
      1e-14,
      'the same',
    ),
    oracle(
      'Weight of an upper pass: its exponent for ħ = 10',
      () => exponent(2, 1, 5, 10)[0],
      -(4 * Math.PI ** 2) / 10,
      1e-12,
      md`
$-12\pi^2/\hbar\Lambda$, [1703.02076]
      `,
    ),
    oracle('Airy’s function Ai at −10', () => airy(-10).Ai, 0.04024123848644319, 1e-14, 'mpmath'),
  ],
  threads: [
    ['necklace', 'lets a universe fluctuate, one tetrahedron at a time'],
    ['bounce', 'has another way for a beginning: an end before it'],
    ['flow', 'asks what gravity is at the scales where such a sum begins'],
  ],
  picture: () => import('./picture'),
});
