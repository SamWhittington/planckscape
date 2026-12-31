import { camera, claim, oracle, slider, view } from '../../app/view';
import { around, regular } from './kernel';

export const controls = {
  camera: camera([-1.05, 0.55, 6.8], [3, 24]),
  bend: slider(
    0,
    2.4,
    0.3,
    'Deficit angle',
    'The gap that stays open when the atoms are laid out flat: the curvature at the hinge',
    { step: 0.01 },
  ),
  atoms: slider(3, 6, 3, 'Atoms round the hinge', 'How many 4-simplices share the triangle', {
    step: 1,
  }),
  spin: slider(
    2,
    20,
    14,
    'Spin of the outer triangles',
    'Their area in quantum units: the larger, the closer to geometry',
    { step: 1 },
  ),
  turn: slider(
    0,
    1.4,
    0.4,
    'Turn in the fourth dimension',
    'The picture is a shadow of a body in four dimensions; at 0 the hinge is seen edge on',
    { step: 0.01 },
  ),
};

const left = (n: number, j: number, deficit: number) => around(n, j, deficit).sum;
const code = 'a separate program without 6j symbols, oracles/hinge.py';

export default view({
  mathematics: 'exact',
  physics: 'toy',
  standing: md`
This is SU(2) BF theory in four dimensions with the signature of space alone. It has no gravity in it: its equations say that space is flat, and so the cancellation on curved data is what it should do. The models of gravity are built from the same amplitudes, and there it is the question.
  `,
  cheats: md`
The body has four dimensions; you see its shadow in three, laid out flat, with its atoms shrunk so that one sees between them. A quantum state has no such sharp shape: only the boundary is prescribed, as sharply as quantum theory allows. Bars for spins beyond twice the outer one and one more are left away, since none reaches a hundredth of the longest. The common phase of all bars is a convention, and is taken out.
  `,
  about: md`
    In spin foams, spacetime is built from atoms: 4-simplices, the four-dimensional brothers of the tetrahedron. Here a few of them, the {white|porcelain} stones, stand round one triangle, their {gold|hinge}. Two neighbours share a tetrahedron, a {gold|golden} wall. In four dimensions curvature sits on triangles: if the atoms leave a gap when laid out flat, space is curved there. Take a golden wall and open the gap. Its two walls are one and the same tetrahedron.

    What is porcelain is given, the boundary. What is gold is summed over. The area of the hinge is a hidden spin $b$, and each value of it adds one term to the amplitude: a {gold|bar}, up or down. The thick bar at the end is their sum. The {white|bead} marks the value that geometry expects.

    With three atoms, spin 14 and a flat boundary, 40 % is left over. Bend far, and the bars cancel almost completely, though none of them gets small. (For small spins it is not yet so: try spin 2.) The small drawing says why: the bars are the Fourier components of a wave, and their sum is its height where one comes back unturned from a way round the hinge. Bending moves the wave away from there.

    That is as it should be in this theory, which knows only flat space. But the leading models of quantum gravity sum over the same hidden spin. Whether they too suppress curvature is their **flatness problem**. Some find curved space where the angles, or a parameter of the model, are small [2004.07013], [2110.10670]; some say that a condition is missing [2609.37179]; a recent calculation finds the action of Regge with corrections in the angle [2611.25033].

    Take _four atoms_, and nothing cancels, however much you bend: all bars point the same way. An amplitude counts each atom also turned inside out, and two forward and two backward are flat again. This is the other old trouble of these models [2601.23162].
  `,
  controls,
  actions: { swing: ['Bend it and back', 'Opens the gap and closes it again: watch the bars'] },
  scenes: {
    Flat: { bend: 0, atoms: 3, spin: 14, turn: 0.4, camera: [-1.05, 0.55, 6.8] },
    'Gently bent': { bend: 0.6, atoms: 3, spin: 14, turn: 0.4, camera: [-1.05, 0.55, 6.8] },
    'Strongly bent': { bend: 1.7, atoms: 3, spin: 14, turn: 0.4, camera: [-0.8, 0.75, 6.8] },
    'Four atoms': { bend: 1.2, atoms: 4, spin: 14, turn: 0.4, camera: [-1.05, 0.6, 7.2] },
    'Five atoms': { bend: 0.4, atoms: 5, spin: 20, turn: 0.35, camera: [-1.05, 0.65, 7.2] },
  },
  compare: { with: { bend: 0 }, name: 'Flat' },
  claims: [
    claim(
      md`
The amplitude of a 4-simplex with a sharp boundary that fits a Euclidean 4-simplex oscillates, for large spins, with the action of Regge: a cosine, up to a fixed phase, one half for each orientation
      `,
      'theorem',
      md`
Barrett, Fairbairn and Hellmann [0912.4907]; with all factors in [1708.01727]
      `,
    ),
    claim(
      md`
The sum over the spin of the hinge sets the holonomy round it to one, whatever the boundary
      `,
      'exact',
      md`
The same definition of the amplitude [0912.4907]; the set-up with a common triangle is that of [2611.38304], for odd numbers of atoms
      `,
    ),
    claim(
      md`
With three atoms and spin 20, 39 % is left over when flat, 3 % at a deficit angle of 1, and 0.0004 % at 2
      `,
      'exact',
      md`
Computed here and by a program of another kind, oracles/hinge.py, 2026
      `,
    ),
    claim(
      md`
With four or six atoms all terms have the same sign, at every angle and spin that can be set here
      `,
      'numerical',
      md`
Computed here, 2026; that amplitudes add both orientations is shown in [0912.4907]
      `,
    ),
    claim(
      md`
Whether spin foams for gravity contain curved space in the limit of large spins
      `,
      'contested',
      md`
[2004.07013], [2110.10670], [2609.37179], [2611.25033]
      `,
    ),
  ],
  oracles: [
    oracle(
      'One regular 4-simplex with ten spins 1, times 10⁴',
      () => 1e4 * regular(1),
      2.80997012525065,
      1e-9,
      'contraction of five coherent tetrahedra, oracles/hinge.py',
    ),
    oracle(
      'The same with ten spins 4, times 10⁸',
      () => 1e8 * regular(4),
      8.85871270500666,
      1e-9,
      'the same',
    ),
    oracle('Left over, 3 atoms, spin 5, flat', () => left(3, 5, 0), 0.41202670952515, 1e-10, code),
    oracle(
      'Left over, 3 atoms, spin 10, flat',
      () => left(3, 10, 0),
      0.19608397323031,
      1e-10,
      code,
    ),
    oracle('The same, bent by 2', () => Math.abs(left(3, 10, 2)), 0.00102515163407, 1e-10, code),
    oracle('Left over, 4 atoms, spin 10, bent by 1', () => left(4, 10, 1), 1, 1e-12, code),
  ],
  threads: [
    ['egg', 'shows all shapes of one quantum tetrahedron'],
    ['foam', 'glues atoms of three dimensions, where nothing depends on how'],
  ],
  picture: () => import('./picture'),
});
