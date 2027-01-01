import { camera, choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { amplitudes, steps } from '../../recoupling/coherent';
import { ratio } from '../../recoupling/likeness';
import { heights, sixJs, volume } from '../../recoupling/node';
import { Shapes } from '../../recoupling/space';

const spin = (value: number, which: string) =>
  slider(0.5, 30, value, `Spin ${which}`, `Face ${which} has this area and one half more`, {
    step: 0.5,
  });

export const controls = {
  camera: camera([1.15, 0.38, 5.2], [2.4, 12], [0.05, 1.5]),
  shape: numbers(
    [0.42, 2.45],
    [
      [0, 1],
      [-Math.PI, Math.PI],
    ],
  ),
  a: spin(7, 'one'),
  b: spin(9, 'two'),
  c: spin(14, 'three'),
  d: spin(10, 'four'),
  lambda: slider(
    0,
    1,
    0,
    'Cosmological constant',
    'Its size, of that at which the largest face makes half a turn: it bends the grain',
  ),
  sharp: choice(
    { shape: 'Shape', volume: 'Volume', angles: 'Angles' },
    'shape',
    'What is sharp',
    'A quantum state is never sharp in everything: choose what this one is sure of',
    { when: (s: { lambda: number }) => s.lambda === 0 },
  ),
  regge: toggle(false, 'Ponzano and Regge', '', { when: () => false }),
};

type Sharp = 'shape' | 'volume' | 'angles';
const scene = (
  j: number[],
  shape: number[],
  camera: number[],
  sharp: Sharp = 'shape',
  lambda = 0,
) => ({
  a: j[0],
  b: j[1],
  c: j[2],
  d: j[3],
  shape,
  camera,
  sharp,
  lambda,
});

export default view({
  mathematics: 'exact',
  physics: 'proposal',
  standing: md`
Quanta of area and volume are a result of loop quantum gravity, for operators that do not yet know the dynamics. Whether they survive in what one can measure is disputed, and nobody has measured them.
  `,
  cheats: md`
The tetrahedron beside the egg has a crisp shape, and no quantum state has one: only the light is quantum. Faces have the areas $j + \tfrac12$, as the semiclassical theory wants, and not $\sqrt{j(j+1)}$. Between the sparks, where spins are not whole, the water only joins them smoothly. The egg, the waves and the grain are scaled to fit, and so is the brightness of the light.
  `,
  about: md`
    In loop quantum gravity space is made of grains. The simplest has four faces, and four spins fix their areas. Its shape is still free, and two numbers tell it: so all shapes together form a surface, this egg. Slide the {green|light} along it, and the grain beside it changes its shape while its faces keep their areas.

    Height on the egg is the square of the volume, upwards for one handedness and downwards for the other. Quantum theory allows only the {gold|gold rings}. The {green|light} is a quantum state and shows how likely each shape is; no state is much sharper. Make the _volume_ sharp, and the light runs round a ring. Make _angles_ sharp, {red|the first} in one state and {violet|the second} in another, and you see two belts: no state has both angles sharp, for they do not commute.

    In the shadow of the egg lies a {blue|sea}. The sparks on it are the **6j symbols** $\{j_1\,j_2\,\red{k};\,j_3\,j_4\,\violet{l}\}$, the overlaps of the two kinds of state, and the thread hangs from the crossing of two belts to their number. At the shore the tetrahedra are flat, and there the waves break. In three dimensions these numbers are quantum gravity: the phase of each wave is Einstein's action, in the form that Regge gave it, of a tetrahedron with the six spins as edges. Hold C to put the formula of Ponzano and Regge in the place of the numbers.

    With a _cosmological constant_ the grain bends, into a sphere above the shore and into hyperbolic space below it [1506.03053], and the sea holds the 6j symbols of a quantum group. Near the shore no such grain closes, and the larger the constant, the wider this gap: at the greatest, most of the egg has no grain. How to quantise curved grains, and how to glue them into a spacetime, is worked out now [2407.03242], [2504.06427].
  `,
  controls,
  scenes: {
    'The egg': scene([7, 9, 14, 10], [0.42, 2.45], [1.15, 0.38, 5.2]),
    Volumes: scene([6, 6, 6, 7], [0.5, 0.9], [1.15, 0.38, 5.2], 'volume'),
    'Two angles': scene([28, 24, 30, 22], [0.22, 0.75], [3.6, 0.42, 4.9], 'angles'),
    'Equal faces': scene([10, 10, 10, 10], [0.55, 2.4], [0.75, 0.38, 5.2]),
    'Curved space': scene([7, 9, 14, 10], [0.5, 1.7], [1.15, 0.38, 5.2], 'shape', 0.5),
  },
  repair: (s) => {
    // The spins add up to a whole number, and no face is as large as the other three together.
    const j = [s.a, s.b, s.c, s.d];
    if (j.reduce((x, y) => x + y) % 1) j[3] += j[3] % 1 || j[3] === 30 ? -0.5 : 0.5;
    if (j[3] < 0.5) j[3] = 1;
    const most = j.indexOf(Math.max(...j));
    j[most] = Math.min(j[most], j.reduce((x, y) => x + y) - j[most] - 1);
    const [a, b, c, d] = j;
    return { ...s, a, b, c, d };
  },
  compare: { with: { regge: true }, name: 'For large spins' },
  claims: [
    claim(
      md`
All shapes of a tetrahedron with four given areas form a sphere with an area of its own: $2\pi$ for each quantum state, if the faces have the areas $j+\tfrac12$
      `,
      'theorem',
      md`
Kapovich and Millson 1996, [doi:10.4310/jdg/1214459218](https://doi.org/10.4310/jdg/1214459218); [1009.3402]
      `,
    ),
    claim(
      md`
The egg is a cubic surface, and with a cosmological constant the cubic of Fricke, which holds all flat connections on a sphere with four holes whose turns round the holes are given; the egg is its part for rotations
      `,
      'theorem',
      md`
[1006.3838]; [1506.03053]
      `,
    ),
    claim(
      md`
The volume of a quantum grain with four faces takes only the values of the rings
      `,
      'proposal',
      md`
[gr-qc/9411005], [gr-qc/9711031]; the numbers: [1102.5439]
      `,
    ),
    claim(
      md`
The volume that an observer could measure is discrete too
      `,
      'contested',
      md`
Dittrich and Thiemann doubt it, [0708.1721]; Rovelli defends it, [0708.2481]
      `,
    ),
    claim(
      md`
The light on the egg is that of the coherent state of a tetrahedron, whose parts are Jacobi polynomials
      `,
      'exact',
      md`
[0705.0674]; [0905.3627]
      `,
    ),
    claim(
      md`
For large spins a 6j symbol tends to the wave of Ponzano and Regge, and that of a quantum group to a wave of tetrahedra in a sphere
      `,
      'theorem',
      md`
Roberts, [math-ph/9812013]; Taylor and Woodward, [math/0305113]
      `,
    ),
    claim(
      md`
Four rotations that make no rotation together are, but for degenerate cases, those around the faces of one curved tetrahedron, once the paths around the faces and its handedness are chosen. It may have to run through infinity into a second sheet, or have the rest of a great sphere for a face: those we do not draw. With other paths spherical and hyperbolic change places
      `,
      'theorem',
      md`
Haggard, Han and Riello, [1506.03053]
      `,
    ),
    claim(
      md`
With a cosmological constant the rings are the eigenvalues of the commutator of two loops. It becomes the volume squared when space is flat; for curved grains nobody has agreed on a volume
      `,
      'exact',
      md`
the algebra of these loops: [2407.03242]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Greatest volume, spins 6, 6, 6, 7',
      () => volume(heights([6, 6, 6, 7])[0]),
      6.8173854644,
      1e-10,
      md`
all states of the four spins, by brute force; [1102.5439] prints 6.817
      `,
    ),
    oracle(
      'Smallest volume, the same spins',
      () => volume(heights([6, 6, 6, 7])[5]),
      1.8276060214,
      1e-10,
      'the same; printed as 1.828',
    ),
    oracle(
      'The 6j symbol {200 200 1; 200 200 399}',
      () => {
        const { ks, all } = sixJs([200, 200, 200, 200]);
        return all[399 * ks.length + 1] / Math.sqrt(3 * 799);
      },
      -0.00245654520415,
      1e-14,
      md`
Racah's sum in whole numbers, [doi:10.1103/PhysRev.62.438](https://doi.org/10.1103/PhysRev.62.438)
      `,
    ),
    oracle(
      'The overlap of two sharp angles for the quantum group at r = 30, √([2k+1][2l+1]) times its 6j symbol: k = 2, l = 11, spins 6, 6, 6, 7',
      () => sixJs([6, 6, 6, 7], 30).all[10 * 12 + 1],
      0.357852269774526,
      1e-14,
      md`
Racah's sum with quantum numbers in 40 digits, as in [math/0305113]
      `,
    ),
    oracle(
      'Quanta of area on the egg, spins 6, 6, 6, 7',
      () => new Shapes([6.5, 6.5, 6.5, 7.5]).quanta,
      12,
      1e-3,
      'one for each state of the grain',
    ),
    oracle(
      'How alike two coherent states are, spins 6, 6, 6, 7',
      alike,
      0.6722706370958,
      1e-12,
      md`
built as in [0705.0674] from four spins that point along the normals
      `,
    ),
  ],
  threads: [
    ['foam', 'glues such grains into a universe'],
    ['hinge', 'sets them around a triangle in four dimensions'],
    ['grain', 'lets the volume of such a grain set it in motion'],
  ],
  picture: () => import('./picture'),
});

/** The overlap, squared, of the coherent states of two shapes. */
function alike(): number {
  const space = new Shapes([6.5, 6.5, 6.5, 7.5]);
  const [one, two] = [space.place(8, 1.2), space.place(8.8, 1.6)].map((x) =>
    amplitudes(ratio(...x, [6.5, 6.5, 6.5, 7.5]), steps([6, 6, 6, 7], 12)),
  );
  const real = one.reduce((s, [x, y], i) => s + x * two[i][0] + y * two[i][1], 0);
  const imaginary = one.reduce((s, [x, y], i) => s + x * two[i][1] - y * two[i][0], 0);
  return real ** 2 + imaginary ** 2;
}
