import { choice, claim, numbers, oracle, slider, view } from '../../app/view';
import { tidy } from '../../maths/lorentz';
import { foretold } from './circles';
import { DUIJVESTIJN, MORON, network } from './rectangle';
import { busiest, tile } from './smith';
import { sew, sewn, walk } from './walk';

export const controls = {
  matter: slider(
    -25,
    0.9,
    0,
    'Matter on the surface, c',
    'Its central charge: at 0 the surface is empty, and near 1 it all but falls apart',
    { step: 0.01 },
  ),
  sewn: slider(0, 1, 1, 'Sewn', 'How far the seam between the two trees is closed', {
    step: 0.001,
  }),
  show: choice(
    { trees: 'Both trees', distances: 'Distances', tiles: 'Tiles' },
    'trees',
    'Show',
    'Branches of the two trees, or the steps from the pearl and the shortest ways to it, or the squares alone',
  ),
  squares: choice(
    { 4096: 'Large', 16384: 'Small', 65536: 'Tiny' },
    '65536',
    'Squares',
    'The same trees, watched more and more closely',
  ),
  seed: slider(1, 999, 10, 'Throw of the dice', 'Two other trees, and with them another sphere', {
    step: 1,
  }),
  /** The times at which the curve is at the poles. */
  poles: numbers([0.2, 0.7], [[0, 1]]),
  /** What the hand has done with the sphere: a rotation (a quaternion) after a boost (a vector). */
  gaze: numbers([0, 0, 0, 1, 0, 0, 0], [[-9, 9]]),
};
const { gaze, poles } = controls;
const plain = {
  matter: 0,
  sewn: 1,
  show: 'trees',
  squares: '65536',
  seed: 10,
  poles: poles.value,
  gaze: gaze.value,
} as const;

/** The side of a square of a cut rectangle, from its network alone, in the units of its code. */
const side = (code: number[][], i: number) => () => {
  const { map, poles, sides } = network(code);
  const { sizes } = tile(map, poles);
  return (sizes[i] * sides.slice(0, code[0].length).reduce((a, b) => a + b)) / (2 * Math.PI);
};

/** Every map with n edges comes with each of its spanning trees: 1 for each word over their number counts the maps. */
export function rootedMaps(n: number): number {
  let count = 0;
  const go = (word: number[], a: number, b: number) => {
    if (word.length === 2 * n) return void (count += 1 / spanning(sewn(word)));
    const left = 2 * n - word.length;
    if (a + b < left) [0, 2].forEach((s) => go([...word, s], a + Number(s === 0), b + Number(s === 2))); // prettier-ignore
    if (a) go([...word, 1], a - 1, b);
    if (b) go([...word, 3], a, b - 1);
  };
  go([], 0, 0);
  return count;
}
/** Kirchhoff's theorem: the spanning trees of a map are a determinant. */
function spanning({ edges, vertices, from, to }: ReturnType<typeof sewn>): number {
  const m = Array.from({ length: vertices }, () => new Array<number>(vertices).fill(0));
  for (let e = 0; e < edges; e++) {
    const [a, b] = [from[e], to[e]];
    // An edge back to its own vertex adds nothing.
    for (const i of [a, b]) m[i][i] += Number(a !== b);
    if (a !== b) m[a][b] = m[b][a] = m[a][b] - 1;
  }
  let det = 1;
  for (let k = 1; k < vertices; k++) {
    // The matrix is positive: no rows need to be exchanged.
    det *= m[k][k];
    for (let i = k + 1; i < vertices; i++)
      for (let j = vertices - 1; j >= k; j--) m[i][j] -= (m[i][k] / m[k][k]) * m[k][j];
  }
  return Math.round(det);
}

export default view({
  mathematics: 'theorem',
  physics: 'toy',
  standing: md`
Gravity in two dimensions has no waves and no force, and we do not live in it. But here the sum over all shapes of space has been made rigorous, and the world sheet of a string is such a surface. Its matter enters only through one number, $c$.
  `,
  cheats: md`
A finite number of squares stands for a limit, and the ball is only a map: in that limit its angles mean something, its size and curvature nothing. It is fixed by our choice that the edges have their mean in the middle. Of each tree 64 branches are drawn, and edges without current have no square: nearly all of them hang on the rest by one point, and a few join points of equal voltage. A pole that you drag slides along the wires from vertex to vertex, and each picture on the way is an exact tiling; but near your hand the ball is drawn along with it, by a conformal map, until you let go. Colours, wires and the slight tilt of the tiles are ours.
  `,
  about: md`
    Take two random trees and zip them together along their outlines. What comes out is a **sphere**. Press _Sew it_ and watch: the {gold|golden tree} and the {white|silver tree} grow towards each other, and the seam between them fills the ball. The colours follow the seam, so that neighbours in colour were sewn at neighbouring times.

    The trees make a network. Put a battery between the {white|pearl} and the {red|ruby}: each wire becomes a **square**, as high as its voltage and as wide as its current, and the squares fit without a gap. Four students found this when they tried to cut a square into unequal squares, and published it in 1940. **Drag the pearl or the ruby**, and all squares are cut anew, while the coloured countries stay roughly where they were. The finer the squares, the less they move: the ball belongs to the trees and not to the battery.

    This is the random surface of **quantum gravity in two dimensions**. Its trees are linked by the matter that lives on it: the more matter, the rougher. A few squares cover half of the ball while thousands crowd into a corner. Turn it so that a crowd faces you and come closer; a conformal map has no scale, and in the limit there is always more.

    How rough it is can be counted. On a smooth ball a circle would meet a number of tiles that grows as the square root of them all. Here the power is smaller, by a law of Knizhnik, Polyakov and Zamolodchikov. _Count along circles_ measures it.

    Choose _Distances_, and only steps count: the colours tell how far it is to the {white|pearl}, and the shortest ways run together before they arrive. In the limit, and for $c=0$, this other face should be the **Brownian sphere**. For any other matter not even its dimension is known [1807.01072]. In October 2026 two more ways to lay such a surface on a ball were proved to converge, for $c=-2$ [2610.10505].
  `,
  controls,
  actions: {
    sew: ['Sew it', 'Closes the seam from the beginning'],
    measure: [
      'Count along circles',
      'On 120 other spheres of each of three sizes, in a few seconds',
    ],
  },
  scenes: {
    'Empty space': plain,
    'Half sewn': { ...plain, matter: -2, seed: 3, sewn: 0.6 },
    'Nearly smooth': { ...plain, matter: -25, seed: 3 },
    'All but torn': { ...plain, matter: 0.8, seed: 2 },
    'A crowd of squares': { ...plain, gaze: [0.7499, 0, 0.0866, 0.6558, 0.1368, -0.1682, -1.184] },
    'Steps from the pearl': { ...plain, show: 'distances' },
  },
  repair: (s) => ({
    ...s,
    seed: Math.round(s.seed),
    poles: s.poles.map((x) => Number(x.toPrecision(5))),
    gaze: tidy(s.gaze),
  }),
  compare: { with: { show: 'tiles' }, name: 'Without the trees' },
  claims: [
    claim(
      md`
The wires of a network between two poles, drawn on the sphere without crossings, are squares that tile a cylinder without gap or overlap
      `,
      'theorem',
      md`
Brooks, Smith, Stone and Tutte 1940, [doi:10.1215/S0012-7094-40-00718-9](https://doi.org/10.1215/S0012-7094-40-00718-9)
      `,
    ),
    claim(
      'Two plane trees and an order in which to sew their outlines give a map on the sphere with a root and a spanning tree, and each such map comes in exactly one way',
      'theorem',
      md`
Mullin, Canad. J. Math. 19 (1967) 174; Bernardi [math/0612003]
      `,
    ),
    claim(
      md`
Two continuous random trees, linked as here, sewn together are the sphere of Liouville quantum gravity with one value of $\gamma$, where $c=25-6(2/\gamma+\gamma/2)^2$
      `,
      'theorem',
      md`
Duplantier, Miller and Sheffield [1409.7055]; for finite spheres Miller and Sheffield [1506.03804]
      `,
    ),
    claim(
      'A close relative of this map, tiled in the same way, converges to that sphere, up to one stretch along the axis of the cylinder',
      'theorem',
      md`
Bertacco, Gwynne and Sheffield [2306.02988], for mated-CRT maps
      `,
    ),
    claim(
      'The map drawn here does so too, and needs no stretch, since both trees play the same part in it',
      'conjecture',
      'Tested here, 2026: with other poles half of the edges move by about 10° on maps of 500 edges and by about 3° on maps of 20 000',
    ),
    claim(
      md`
The tiles that a line meets grow as their number to the power $1-\Delta$, where $\frac{\gamma^2}{4}\Delta^2+(1-\frac{\gamma^2}{4})\Delta=\frac12$
      `,
      'theorem',
      md`
Duplantier and Sheffield [0808.1560], for the limit and a line laid independently of the surface; counted here
      `,
    ),
    claim(
      md`
For $c=0$ the sphere has a metric of its own, and with it is the Brownian sphere, the limit of large random quadrangulations
      `,
      'theorem',
      md`
Miller and Sheffield [1507.00719], [1605.03563], [1608.05391]; Le Gall [1105.4842]; Miermont [1104.1606]
      `,
    ),
    claim(
      'Counting steps along the edges of this map gives that metric in the limit',
      'conjecture',
      md`
A metric exists for every matter below 1 [1905.00383], and shortest ways to a point run together in it [1905.00381]; that these steps lead to it is not proved
      `,
    ),
  ],
  oracles: [
    oracle(
      'Moroń’s rectangle, 33 by 32: its smallest square, from the network alone',
      side(MORON, 7),
      1,
      1e-9,
      'Moroń 1925: nine squares, no two alike',
    ),
    oracle(
      'The smallest square cut into unequal squares: the third of its 21, from the network',
      side(DUIJVESTIJN, 2),
      27,
      1e-9,
      'Duijvestijn 1978, side 112',
    ),
    oracle(
      'Maps with four edges, counted by sewing all pairs of trees in all ways',
      () => rootedMaps(4),
      378,
      1e-9,
      md`
Tutte 1963: $2\cdot3^n\,(2n)!/(n!\,(n+2)!)$
      `,
    ),
    oracle(
      'Area of 1 000 squares by that of their cylinder',
      () => {
        const map = sew(walk(Math.SQRT2, 2 ** 14, 3), 2048, 2);
        const { sizes, current } = tile(map, [busiest(map, 0.2), busiest(map, 0.7)]);
        return (sizes.reduce((s, x) => s + x * x, 0) * current) / (2 * Math.PI) ** 2;
      },
      1,
      1e-9,
      'Brooks, Smith, Stone and Tutte 1940: they fill it',
    ),
    oracle(
      'The power for a circle without matter',
      () => foretold(0),
      (5 - Math.sqrt(13)) / 4,
      1e-12,
      md`
KPZ for $c=0$ and a line: $1-\Delta=(5-\sqrt{13})/4$
      `,
    ),
  ],
  threads: [
    [
      'gem',
      'draws another random surface that becomes the Brownian sphere, without any distortion',
    ],
    ['loom', 'sums over the surfaces of another gravity in two dimensions'],
    ['strings', 'is about world sheets, on which this gravity lives'],
  ],
  picture: () => import('./picture'),
});
