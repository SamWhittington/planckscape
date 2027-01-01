import { camera, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { LONG, twinOf } from './film';
import { apart, later, solid, swing, type Solid } from './kernel';

export const controls = {
  camera: camera([0.9, 0.32, 6.4], [3, 14]),
  faces: slider(4, 12, 7, 'Faces', 'How many faces the grain has, each of area 1', { step: 1 }),
  time: slider(0, LONG, 0, 'Time', 'The parameter that goes with the volume, not the time of a clock', { step: 0.01 }), // prettier-ignore
  twin: toggle(true, 'A twin', 'A second grain that begins a millionth away'),
  seed: numbers([1], [[1, 999]]),
  /** The area vectors at the start, where the hand has set them; without them one of the grown grains. */
  shape: numbers([], [[-4, 4]], [0, 36], 12),
};

const s3 = Math.sqrt(3) / 2;
const PRISM = [0, 0, 1, 0, 0, -1, 1, 0, 0, -0.5, s3, 0, -0.5, -s3, 0];
const CUBE = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
const from = (faces: number, seed: number, shape: readonly number[] = []) => ({ faces, seed: [seed], shape, time: 0 }); // prettier-ignore

/** The volume of a solid with these area vectors. */
const volumeOf = (areas: readonly number[]) => solid(areas)!.volume;
const after = (start: Solid, time: number, steps: number) => {
  let s = start;
  for (let i = 0; i < steps; i++) s = later(s, time / steps)!;
  return s;
};
/** Four faces of area 1, of which the first two and the last two open like the wings of two books that are crossed. */
const crossed = (up: number, turn: number) => {
  const r = Math.sqrt(1 - up * up);
  const [c, d] = [r * Math.cos(turn), r * Math.sin(turn)];
  return [r, 0, up, -r, 0, up, c, d, -up, -c, -d, -up];
};

export default view({
  mathematics: 'numerical',
  error: 'the volume keeps to five digits or more',
  physics: 'proposal',
  standing: md`
That a grain of space in loop quantum gravity has the shapes of a polyhedron as its classical limit is a theorem. That its volume moves it is a way to study the volume, not a law of nature: the time here is not that of a clock, and how the chaos shows in the quantum volumes is open.
  `,
  cheats: md`
The faces shine as if they were very slightly domed, and their colours only tell them apart. Edges and the studs at the centres of the faces have a thickness. All grains are scaled to the same area of skin, but long ones smaller, so that they fit. The twin is drawn with its edges alone.
  `,
  about: md`
    In loop quantum gravity space is made of grains, and each has faces of fixed area. Such a grain is a quantum polyhedron, and its classical shape can still vary: a {blue|stone} with $N$ faces has $2(N-3)$ numbers left to choose. They come in pairs, like places and momenta [1009.3402].

    So the volume of the grain can be used as an energy, and it sets the grain in motion. The law is short: each face turns about the line to its {gold|centre}, at a rate that grows with the distance to it. Edges shrink to nothing, and others open in their place. Areas and volume stay as they are, to the last digits that you see below.

    With _four faces_ the grain swings, and comes back for ever. Count the area that such a swing encloses in whole steps, and you get the volumes that quantum theory allows [1208.2228]; The egg and the ocean shows them as rings. With _five or more_ most grains are chaotic [1212.1930]. The thin {blue|blue edges} are those of a twin that began a millionth away: watch them come out of the gold.

    Pull at a face to turn it, and the others give way until the grain closes again. Close to a prism or a cube it only trembles; such shapes have the greatest volume, and nothing to turn them. Chaos in the classical motion is a hint that the smallest volumes of such grains are not close to zero [1211.7311]. For five faces or more nobody has shown it.
  `,
  controls,
  actions: {
    another: ['Another grain', 'One of many with as many faces, in directions drawn by lot'],
    again: ['From the start', 'Back to the moment when the twin was a millionth away'],
  },
  scenes: {
    'Seven faces': from(7, 1),
    'Four faces, a swing': from(4, 3),
    'Five faces, chaos': from(5, 6),
    'Same volume, calm': from(5, 22),
    'Twins, parted': { ...from(7, 2), time: 44 },
    'A prism, at rest': from(5, 1, PRISM),
    'A cube, at rest': from(6, 1, CUBE),
    'Twelve faces': from(12, 4),
  },
  loose: ['camera', 'time', 'twin'],
  // What the hand has made belongs to one number of faces.
  repair: (s) =>
    s.shape.length && (s.shape.length !== 3 * s.faces || !solid(s.shape)) ? { ...s, shape: [] } : s,
  claims: [
    claim(
      md`
Vectors that sum to zero and do not lie in one plane are the areas and directions of the faces of exactly one convex polyhedron, up to its place
      `,
      'theorem',
      md`
Minkowski 1897; for grains of space [1009.3402]
      `,
    ),
    claim(
      md`
All shapes of a polyhedron with $N$ given areas form a phase space with $2(N-3)$ dimensions, in which the area vectors turn like angular momenta
      `,
      'theorem',
      md`
Kapovich and Millson 1996, [doi:10.4310/jdg/1214459218](https://doi.org/10.4310/jdg/1214459218); [1009.3402]
      `,
    ),
    claim(
      md`
Moved by the volume, each area vector obeys $\dot{\mathbf A}_i=\tfrac12\,\mathbf c_i\times\mathbf A_i$, where $\mathbf c_i$ leads from the centre of mass to the centre of the face
      `,
      'exact',
      md`
derived here from $dV=\tfrac12\sum_i\mathbf c_i\cdot d\mathbf A_i$ and the bracket of [1211.7311], and checked by another program against differences of the volume
      `,
    ),
    claim(
      md`
Grains with five equal faces are mostly chaotic, with calm regions between
      `,
      'numerical',
      md`
Coleman-Smith and Müller [1212.1930]; Haggard [1211.7311]
      `,
    ),
    claim(
      md`
The volumes of a quantum grain with four faces follow from the swing of the classical one, by the rule of Bohr and Sommerfeld
      `,
      'numerical',
      md`
Bianchi and Haggard [1208.2228]
      `,
    ),
    claim(
      md`
Chaos keeps the volumes of larger quantum grains away from zero
      `,
      'conjecture',
      md`
Haggard [1211.7311]
      `,
    ),
  ],
  oracles: [
    oracle('Prism of five faces of area 1', () => volumeOf(PRISM), 3 ** 0.25 / 2, 1e-12, '½ 3^¼, the greatest volume with five equal faces'),
    oracle('Pyramid over a square, all areas 1', () => volumeOf([0, 0, -1, ...[0, 1, 2, 3].flatMap((k) => [Math.cos((k * Math.PI) / 2) * Math.sqrt(15) / 4, Math.sin((k * Math.PI) / 2) * Math.sqrt(15) / 4, 0.25])]), Math.sqrt(15) / 6, 1e-12, '√15/6'),
    oracle('Volume of four crossed faces', () => volumeOf(crossed(0.4, 1)), Math.sqrt((2 / 9) * 2 * 0.4 * 0.84 * Math.sin(1)), 1e-12, 'V² = (2/9) |A₁ · (A₂ × A₃)|'),
    oracle('The swing of four faces, after its period, misses by', () => {
      const start = solid(crossed(0.5, 1.1))!;
      return apart(after(start, swing(start.volume), 400).areas, start.areas);
    }, 0, 1e-7, md`
the period by an integral, after [1208.2228], and the motion by its equations
`),
    oracle('Volume of five faces after 10 units of time', () => {
      const start = solid(twinOf(solid(PRISM)!).areas)!;
      return after(start, 10, 250).volume - start.volume;
    }, 0, 1e-9, 'an energy is conserved'),
  ], // prettier-ignore
  threads: [
    ['egg', 'quantises the grain with four faces, whose swings are its rings'],
    ['foam', 'glues many grains into a universe'],
    ['hinge', 'asks what such grains say of curved space'],
  ],
  picture: () => import('./picture'),
});
