import { camera, claim, numbers, oracle, toggle, view } from '../../app/view';
import { finite, inversive, LAST_K, LEAST, ratioFor, ratioOf } from './exact';
import { parted, regionOf, SIZE, TABLE, tamed, type Rim } from './curve';
import { cap, joined } from './film';
import { along, crowd } from './kernel';

const disc = (x: number, y: number, r: number) => [x, y, ...new Array<number>(SIZE - 2).fill(r)];
const place = [[-TABLE, TABLE], [-TABLE, TABLE], [0.1, 1.6]] as const; // prettier-ignore
export const controls = {
  camera: camera([-1.25, 0.42, 7], [3, 20], [0.12, 1.5]),
  /** A region: the place of its middle, and its radii in ten even directions. */
  first: numbers(disc(-0.78, 0, 0.7), place, [SIZE, SIZE]),
  second: numbers(disc(0.75, 0, 0.7), place, [SIZE, SIZE]),
  two: toggle(true, 'Two regions', 'Or only the first'),
  threads: toggle(
    false,
    'Threads of light',
    'Across the film, as many as there is room for: they can prove it the least',
  ),
  other: toggle(true, 'The film that loses', 'The other kind of film over the same rims, faintly'),
};
const plain = {
  camera: controls.camera.value,
  first: controls.first.value,
  second: controls.second.value,
  two: true,
  threads: false,
  other: true,
} as const;

/** The film over an ellipse with the half axes a and 1. */
const ellipse = (a: number) => {
  const rims = Array.from({ length: 96 }, (_, i): Rim => {
    const [c, s] = [Math.cos((2 * Math.PI * i) / 96), Math.sin((2 * Math.PI * i) / 96)];
    const l = Math.hypot(c, a * s);
    return { at: [a * c, s], normal: [c / l, (a * s) / l], curvature: a / l ** 3 };
  });
  return cap(rims, [0, 0], Math.sqrt(a))!.F;
};
/** The distance of the middles of two discs of radius 1 that belong to a constant K. */
const distance = (K: number) => Math.sqrt(2 + ratioOf(K) + 1 / ratioOf(K));
/** The K at which one film becomes less than two. */
const snap = () => {
  let [low, high] = [0.01, LAST_K];
  for (let i = 0; i < 50; i++) {
    const K = (low + high) / 2;
    if (finite(K) > 4 * Math.PI) low = K;
    else high = K;
  }
  return low;
};

export default view({
  mathematics: 'numerical',
  error:
    'areas to four thousandths, for a film between two crooked regions side by side to five hundredths; for discs exactly',
  physics: 'toy',
  standing: md`
That entanglement is an area is part of holography: a conjecture with a great many tests, in which the formula itself has been derived [1304.4926]. The space above the table has a negative cosmological constant, unlike ours, and the quantum system must have very many components, strongly coupled. With fewer, the snap is softened.
  `,
  cheats: md`
The film is infinite, for lengths grow without bound towards the table: we show the finite part of its area. The colours are those of soap, which drains and is thin at the top; they mean nothing. Of endlessly many threads 260 are drawn. We compare two kinds of film, one for each region and one that joins both rims once; that nothing else is less is proved only where threads prove it. While a region moves, the last film is carried along with its rim until the next is found, some ten times a second.
  `,
  about: md`
    On the table lives a quantum system. Take a {gold|region} of it, and ask how strongly it is **entangled** with the rest. Holography answers with geometry. Above the table rises a space of constant negative curvature. Stretch a film in it that ends on the rim of the region, and let it become as small as it can: its area, divided by $4G$, is the entanglement entropy [hep-th/0603001].

    Drag a region, pull at its rim, or draw a new one. The film always leaves the table upright. The film of a disc is a half sphere. Of all regions with a rim of the same length the disc is the most entangled.

    Bring _two regions_ together. At first each has its own film, and to leading order they know nothing of one another. Then the films **snap**: one that joins both rims has become smaller. For two equal discs this happens when their middles are 2.195 radii apart. The joined film is there before, up to 2.256 radii, but it loses.

    _Threads of light_ tell the same in another way. Let as many threads as possible run from the region to the rest, nowhere closer together than one for each $4G$ of area. As many as get through, so large is the least film: it is the narrowest place [1604.00354]. Ours are the simplest: geodesics at right angles to the film, which here are half circles. If the film is curved by no more than $|k|=1$, they nowhere come closer on either side, and **that proves that no film is smaller**. Where it bends more they crowd, and turn {red|red}: these threads prove nothing then, though others might. A film that joins two rims always has such a place.

    What quantum gravity adds to films and threads is worked out now [2510.22601], [2610.03929]. As long as both kinds of film exist, a third lies between them, larger than both, over which one would have to climb; it is thought to measure how hard it is to read what lies behind it [1912.00228], [2401.06678].
  `,
  controls,
  actions: {
    draw: ['Draw a region', 'The next stroke on the table goes round it'],
    approach: ['Near and far', 'Moves the second region to the first and away, twice'],
  },
  scenes: {
    Joined: { ...plain },
    'Just too far': { ...plain, second: disc(0.79, 0, 0.7) },
    'Threads prove it': {
      ...plain,
      first: tamed([0, 0, 1.15, 1, 0.75, 0.8, 1.05, 1.2, 1, 0.7, 0.75, 0.95]),
      two: false,
      threads: true,
    },
    'A ring': { ...plain, first: disc(0, 0, 1.3), second: disc(0.12, 0.05, 0.62) },
    'Threads of a joined film': {
      ...plain,
      second: disc(0.7, 0, 0.7),
      threads: true,
      other: false,
    },
  },
  repair: (s) => {
    const short = (list: readonly number[]) => list.map((x) => Math.round(1e4 * x) / 1e4);
    let [first, second] = [short(s.first), short(s.second)];
    // Rounding may break by a hair what was just mended: until nothing changes any more.
    for (let i = 0; i < 9; i++) {
      const before = String([first, second]);
      first = short(tamed(first));
      if (s.two) second = short(parted(first, short(tamed(second))));
      if (String([first, second]) === before) break;
    }
    return { ...s, first, second };
  },
  compare: { with: { threads: true }, name: 'With threads' },
  claims: [
    claim(
      md`
The entanglement entropy of a region is the area of the least film over it by $4G$, to leading order for very many components
      `,
      'established',
      md`
Ryu and Takayanagi [hep-th/0603001]; derived by Lewkowycz and Maldacena [1304.4926]
      `,
    ),
    claim(
      md`
The finite part is $F=\int (n_z/z)^2\,dA$, in the measures of flat space: at least $2\pi$, and that only for a disc
      `,
      'theorem',
      md`
Fonda, Seminara and Tonni [1510.03664], by the energy of Willmore
      `,
    ),
    claim(
      md`
For two discs the joined film exists up to $(d^2-r_1^2-r_2^2)/2r_1r_2=1.546$ and is the lesser of the two kinds up to 1.410
      `,
      'exact',
      md`
Krtouš and Zelnikov [1406.7659]; Fonda, Giomi, Salvio and Tonni [1411.3608], which prints 2.192 for the first distance in radii, where [1406.7659] and our integrals give 2.195
      `,
    ),
    claim(
      md`
The greatest number of threads equals the least area, in units of $4G$
      `,
      'theorem',
      md`
Freedman and Headrick [1604.00354]
      `,
    ),
    claim(
      md`
Geodesics at right angles to a film of least area are such threads if its curvature nowhere exceeds $|k|=1$, and then no film over the same rim is smaller. They thin out as $1/(1+(1-k^2)\sinh^2 s)$
      `,
      'exact',
      md`
Worked out here; for half spheres and strips see Agón, de Boer and Pedraza [1811.08879]
      `,
    ),
    claim(
      md`
A film all of whose curvatures lie below 1 is a dome without holes
      `,
      'theorem',
      md`
After Epstein 1986, [doi:10.1515/crll.1986.372.96](https://doi.org/10.1515/crll.1986.372.96); there are no holes because the geodesics at right angles fill the space once
      `,
    ),
  ],
  oracles: [
    oracle(
      'The film over an ellipse, twice as long as wide: F',
      () => ellipse(2),
      7.454722,
      0.008,
      md`
a separate program without nets; twice the 3.728 of [1411.3608]
      `,
    ),
    oracle(
      'Two discs, 2.1 radii apart: F of the joined film, by triangles',
      () => {
        const [a, b] = [regionOf(disc(0, 0, 1)), regionOf(disc(2.1, 0, 1))];
        const [f, r] = [96, 48].map((n) => joined(a, b, false, n)!.F);
        return f + (f - r) / 3;
      },
      15.8504,
      0.04,
      'elliptic integrals',
    ),
    oracle(
      'The distance at which the films of two discs snap, in radii',
      () => distance(snap()),
      2.1953355103731,
      1e-7,
      'integrals with 30 digits',
    ),
    oracle(
      'The greatest distance at which a joined film exists',
      () => distance(LAST_K),
      2.256444576754,
      1e-6,
      'the same',
    ),
    oracle(
      'The ring to which a conformal map takes these two discs: F, by triangles',
      () => {
        const ring = ratioFor(inversive({ x1: 0, r1: 1, x2: 2.1, r2: 1 }));
        const [a, b] = [regionOf(disc(0, 0, 1)), regionOf(disc(0, 0, ring))];
        const [f, r] = [96, 48].map((n) => joined(a, b, true, n)!.F);
        return f + (f - r) / 3;
      },
      15.8504,
      0.04,
      'the motions of hyperbolic space change no area',
    ),
    oracle(
      'A thread through a half sphere ends where its centre has it end',
      () => {
        // Every geodesic across the unit half sphere goes from a point x of the disc to x / |x|².
        const n = [0.36, 0.48, 0.8] as const;
        const [a, b] = [along(n, n, -18), along(n, n, 18)];
        return Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]) * (LEAST > 0 ? crowd(0, 0) : 0);
      },
      1,
      1e-9,
      'inversion in the half sphere',
    ),
  ],
  threads: [
    ['foam', 'fills a universe with soap, whose films carry spins'],
    ['bubbles', 'hangs films between beads in four dimensions'],
    ['chords', 'counts chords between two points, and finds a length'],
    ['carpentry', 'crosses between two systems that are entangled'],
  ],
  picture: () => import('./picture'),
});
