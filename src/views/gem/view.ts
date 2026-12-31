import { claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { icosphere } from '../../maths/icosphere';
import { tidy } from '../../maths/lorentz';
import { clausen } from './rivin';
import { END, trees } from './sample';
import { hull, stoneOf, volume } from './stone';

export const controls = {
  corners: slider(
    4,
    200,
    100,
    'Corners',
    'The cusps of the surface: at each it runs out to infinity',
    { step: 1 },
  ),
  cut: slider(
    0,
    1,
    1,
    'Cut',
    'The corners come one after another, and each splits off an old one',
    {
      step: 0.001,
    },
  ),
  seed: slider(1, 999, 14, 'Throw of the dice', 'Another surface, by the measure of gravity', {
    step: 1,
  }),
  rings: toggle(
    true,
    'Circles of one size',
    'In each facet the circle that touches its three sides',
  ),
  /** Corners that the hand has moved: which, its height and its azimuth. */
  moved: numbers([], [[-4, 200]], [0, 60]),
  /** What the hand has done with the stone: a rotation (a quaternion) after a boost (a vector). */
  gaze: numbers([0, 0, 0, 1, 0, 0, 0], [[-9, 9]]),
};
const { gaze } = controls;
const plain = { corners: 100, cut: 1, seed: 14, rings: true, moved: [], gaze: gaze.value } as const;

const short = (x: number) => Number(x.toPrecision(5));
const ICOSAHEDRON = icosphere(0).points;
const even = ICOSAHEDRON.flatMap(([x, y, z], i) => [i, short(z), short(Math.atan2(y, x))]);
const OCTAHEDRON = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
const volumeOf = (points: readonly number[]) => volume(points, hull(points));

export default view({
  mathematics: 'theorem',
  physics: 'toy',
  standing: md`
In Jackiw and Teitelboim's gravity in two dimensions space is curved like a saddle, equally everywhere, and the sum over its shapes is an integral with just this measure. A closed sphere with cusps is an ingredient of that sum, not yet an amplitude: that would have edges, and handles too.
  `,
  cheats: md`
Hyperbolic space is a stage on which the surface can be shown without distortion, not a bulk. We draw it in the model of Klein, where straight lines are straight but sizes shrink towards the edge, so equal facets look unequal: the circles tell. The light in the stone, its colour and its strong fire belong to a glass in ordinary space, and are ours. While the stone is being cut, or after a corner has been moved, the surface is no longer one that chance has chosen.
  `,
  about: md`
    A random surface cannot be drawn on paper without bending or stretching it. This one can be shown as it is. It is the skin of a **cut stone**, and by a theorem of Rivin there is no other convex stone with the same skin [math/0005234].

    The surface is a sphere, curved everywhere like a saddle, that runs out to infinity at each {gold|corner}. Every facet is the same triangle: its corners are infinitely far away, and yet its area is just $\pi$. The {gold|golden circles} are all of one size. They look small where hyperbolic space is far from the middle. Where two of them do not touch at an edge, the triangles are glued with a shift, and **these shifts are all that there is** to the shape of the surface, once it is known which triangles are neighbours.

    **Drag a corner**, and you move through the space of all such shapes. _Let it grow_ cuts one corner after another. Turn the stone and come closer: you travel through hyperbolic space, and crowds of tiny facets open up into large ones.

    Which shape comes up is left to chance, by the measure of Weil and Petersson. It is the one over which **quantum gravity in two dimensions** integrates, in the model of Jackiw and Teitelboim [1903.11115]. Budd and Curien found in 2025 that this measure is as simple as can be: the places that have two shortest ways to one corner form a tree with angles, and all angles that are allowed are equally likely [2508.18792]. So we can draw a surface exactly. Then a convex problem has to be solved to find its stone, and the reading _Solver misses by_ says how well that went.

    In the same work they proved what the surface becomes when its corners are many: seen from far away it is the **Brownian sphere**, the same random space that comes out of gravity without matter in the neighbouring view.
  `,
  controls,
  actions: { grow: ['Let it grow', 'Cuts the stone from four corners to all'] },
  scenes: {
    'A hundred corners': plain,
    'Eight corners': { ...plain, corners: 8, seed: 7 },
    'As even as can be': {
      ...plain,
      corners: 12,
      seed: 2,
      moved: even,
      gaze: [0.19426, 0.097129, 0.097129, 0.97129, 0, 0, 0],
    },
    'Half cut': { ...plain, seed: 7, cut: 0.25 },
    'Two hundred corners': { ...plain, corners: 200, seed: 5 },
    'A crowd of corners': {
      ...plain,
      seed: 6,
      gaze: [0.129, 0, -0.856, 0.5006, -2.13, -1.239, -0.3208],
    },
  },
  repair: (s) => {
    // Three numbers belong together, and the first is the number of a corner.
    const moved = s.moved.slice(0, 3 * Math.floor(s.moved.length / 3)).map(short);
    const fits = moved.every(
      (x, i) => i % 3 !== 0 || (Number.isInteger(x) && x >= 0 && x < s.corners),
    );
    return {
      ...s,
      corners: Math.round(s.corners),
      seed: Math.round(s.seed),
      moved: fits ? moved.map((x, i) => (i % 3 === 1 ? Math.max(-1, Math.min(1, x)) : x)) : [],
      gaze: tidy(s.gaze),
    };
  },
  compare: { with: { rings: false }, name: 'Without the circles' },
  claims: [
    claim(
      'Every complete surface of curvature −1 and finite area that is a sphere with at least three cusps is the skin of exactly one convex stone in hyperbolic space with its corners at infinity. The stone may be flat, with two sides',
      'theorem',
      md`
Rivin [math/0005234]; found by minimising a convex function in Springborn [1707.06848]
      `,
    ),
    claim(
      md`
All triangles with their corners at infinity are congruent: their area is $\pi$, and the circle that touches the sides has the radius $\frac12\log3$
      `,
      'theorem',
      md`
Gauss and Bonnet; the group of the hyperbolic plane takes any three points at infinity to any other three, see [1707.06848]
      `,
    ),
    claim(
      md`
The measure of Weil and Petersson is, up to a factor, that of Lebesgue in the angles of a tree
      `,
      'theorem',
      md`
Budd and Curien [2508.18792], Theorem 3
      `,
    ),
    claim(
      md`
With distances divided by $n^{1/4}$ and the cusps cut off, the surface with $n$ cusps becomes the Brownian sphere, up to a fixed scale
      `,
      'theorem',
      md`
Budd and Curien [2508.18792], Theorem 2
      `,
    ),
    claim(
      'The path integral of Jackiw and Teitelboim’s gravity runs over surfaces of constant curvature with the measure of Weil and Petersson',
      'established',
      md`
Saad, Shenker and Stanford [1903.11115]
      `,
    ),
    claim(
      md`
With up to 200 corners the solver always came to an end. Its median error in a shift is below $10^{-8}$; but with 100 corners or more, about one throw in twenty misses by $10^{-4}$ or worse, because corners crowd so closely that 64 bits hardly tell them apart. About one in a hundred is off by a tenth or more: then the stone is not that surface
      `,
      'numerical',
      'Counted here over 9 692 throws with 5 to 200 corners, 2026; the reading shows the error of each',
    ),
  ],
  oracles: [
    oracle(
      'Volume of the regular octahedron with corners at infinity',
      () => volumeOf(OCTAHEDRON),
      3.66386237670888,
      1e-9,
      'Milnor 1982: eight times Lobachevsky’s function of 45°',
    ),
    oracle(
      'Volume of the regular icosahedron with corners at infinity',
      () => volumeOf(ICOSAHEDRON.flat()),
      13.529628198,
      1e-6,
      'angles in 90 digits, and an integral over space, oracles/gem.py',
    ),
    oracle(
      'A random stone with 60 corners: the greatest error of a shift',
      () => stoneOf(60, 1).miss,
      0,
      1e-8,
      'Rivin 1994: the skin of the stone is the surface that was given',
    ),
    oracle(
      'Its facets, found again as a convex hull',
      () => hull(stoneOf(60, 1).corners).length,
      116,
      0,
      'Euler: two for each corner, less four',
    ),
    oracle(
      'Weight of all trees below an edge of the type 1 radian',
      () => trees(1),
      0.13601896830677584,
      1e-14,
      md`
Budd and Curien [2508.18792], by the Bessel function $J_1$ in 90 digits
      `,
    ),
    oracle(
      'The equation of these trees: an end, or a fork with two trees',
      () => {
        // The mean over a grid of squares; those that the edge of the triangle cuts count by their share.
        const [n, theta] = [600, 1];
        const h = Math.PI / n;
        let sum = END;
        for (let i = 0; i < n; i++)
          for (let j = 0; i + j < n; j++) {
            const low = (i + j + 1) * h;
            const whole = i + j < n - 1 ? 1 : 0.5;
            const share = low > theta + h ? 1 : low < theta - h ? 0 : low > theta ? 1 - (theta + h - low) ** 2 / (2 * h * h) : (low + h - theta) ** 2 / (2 * h * h); // prettier-ignore
            sum += whole * share * h * h * trees((i + 0.5) * h) * trees((j + 0.5) * h);
          }
        return sum / trees(theta);
      },
      1,
      1e-4,
      md`
Budd and Curien [2508.18792]; the critical point
      `,
    ),
    oracle(
      'Volume of hyperbolic space over the regular ideal triangle',
      () => (3 * clausen((2 * Math.PI) / 3)) / 2,
      1.0149416064096537,
      1e-12,
      'the tetrahedron of greatest volume, Milnor 1982',
    ),
  ],
  threads: [
    ['trees', 'is another random surface with the same limit, laid on a ball'],
    ['loom', 'gives the volume of all such surfaces, by the same measure'],
    ['knot', 'is about whole universes with the curvature of this stone'],
  ],
  picture: () => import('./picture'),
});
