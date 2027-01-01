import { claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { onwards, Z } from './quantum';
import { universeOf, volumeOf } from './universe';

export const controls = {
  mass: slider(
    0.1251,
    0.2499,
    0.2,
    'Mass of the particle, Gm',
    'All that there is in this universe',
    { step: 0.0001 },
  ),
  grain: slider(
    0.25,
    1,
    0.3,
    'Quantum grain, b',
    'For a fine grain, its square is about four times Newton’s constant, in units of the radius of curvature',
    { step: 0.01 },
  ),
  thick: slider(
    0.008,
    0.05,
    0.028,
    'Thickness of the particle',
    'Only for the eye; the theory has none',
    { step: 0.001 },
  ),
  films: toggle(
    true,
    'Soap films',
    'Surfaces that the knot spans: who crosses one has gone round the particle',
  ),
  /** Where the eye is in the solid, and its turn (a quaternion). */
  place: numbers([0.05, 0.08, 0.02], [[-9, 9]]),
  gaze: numbers([0.36, 0.56, 0.18, 0.72], [[-1, 1]]),
};
const { place, gaze } = controls;
const plain = {
  grain: 0.3,
  thick: 0.028,
  films: true,
  place: place.value,
  gaze: gaze.value,
} as const;
/** The recursion compared with the integral, as a share of the amplitude. */
const residue = (alpha: number, b: number): number => {
  const shift = 2 * Math.PI * b * b;
  const there = Z(alpha + 2 * shift, b);
  return Math.abs(onwards(alpha, b, Z(alpha, b), Z(alpha + shift, b)) / there - 1);
};

export default view({
  mathematics: 'theorem',
  physics: 'toy',
  standing: md`
That these universes exist is a theorem, and so is the shape of each. Gravity in three dimensions is a model: it has no waves, and particles do not attract. The amplitude for negative curvature is exact; that it also counts universes that expand is a conjecture of October 2026.
  `,
  cheats: md`
No direction in this space is time. It is a saddle of the path integral, not a world to live in. The thickness of the particle, its light and the films are ours. All these universes are drawn with the same volume. For masses below $\frac18$ they go on until $\frac1{12}$; the picture stops before.
  `,
  about: md`
    You float in a space that has a volume but no edge. All its matter is **one particle**, whose {gold|way} is knotted as a figure eight and closes on itself. The forest of {gold|golden rods} is this one knot, seen again and again along all the ways that light can take round the universe.

    In three dimensions a mass does not pull. It takes a wedge out of the space around it: once round the particle is not $360°$ but $\gold{\alpha}=2\pi(1-4Gm)$. Keep the volume, and Einstein's equations settle the rest, even which cosmological constant such a universe needs. Take hold of the particle and move it up or down, and its mass changes. If it is heavy, the constant is negative, and all of space curves like a saddle. At $Gm=\frac16$ there is none, and space is exactly **flat**. If it is lighter, the constant is positive, and space is curved like a sphere. Nothing tears on the way.

    The {violet|films} are not matter. They are a surface that the knot spans, and who goes through one has gone round the particle once.

    The curve is this universe in **quantum gravity** with negative cosmological constant: an exact function whose square is the amplitude, with all shapes and not only the one that weighs most. Below $Gm=\frac16$ it is the same function carried on, where that theory has no such space. If the grain is fine, it dies away where space is a saddle and swings where space is a sphere, like the wave of an electron at the place where it must turn back. As a function of the mass it obeys a difference equation, which is the constraint of quantum gravity in this small world [0903.2472].

    In 2026 it was proposed that a product of two such functions, with $b^2$ continued to opposite imaginary values, describes universes with positive cosmological constant, as our own has. This family is one of the examples [2610.30247].
  `,
  controls,
  scenes: {
    'Curved like a saddle': { ...plain, mass: 0.2 },
    'Exactly flat': { ...plain, mass: 1 / 6 },
    'Curved like a sphere': { ...plain, mass: 0.1375 },
    'Four times round makes a whole': { ...plain, mass: 3 / 16, films: false },
    'As heavy as can be': { ...plain, mass: 0.2499, grain: 0.6 },
  },
  repair: (s) => {
    // As many digits as the address keeps: near the cusp the picture magnifies the rest.
    const turn = Math.hypot(...s.gaze) > 1e-3 ? s.gaze : gaze.value;
    const m = Math.hypot(...turn);
    const short = (x: number) => Number(x.toPrecision(5));
    return {
      ...s,
      place: s.place.map(short),
      gaze: turn.map((x) => short(x / m)),
    };
  },
  compare: { with: { films: false }, name: 'Without the films' },
  claims: [
    claim(
      md`
For every angle between 0 and $2\pi/3$ there is one such universe with curvature −1, and one with curvature 1 for each angle from there to $\pi$; they go on to $4\pi/3$
      `,
      'theorem',
      md`
Hilden, Lozano and Montesinos, J. Math. Sci. Univ. Tokyo 2 (1995) 501; Porti, Kobe J. Math. 21 (2004) 61
      `,
    ),
    claim(
      md`
At $\alpha=2\pi/3$ it is flat
      `,
      'theorem',
      'Hilden, Lozano and Montesinos 1995, Proposition 1',
    ),
    claim(
      md`
A particle of mass $m$ makes the angle $2\pi(1-4Gm)$
      `,
      'established',
      md`
Deser, Jackiw and ’t Hooft 1984, [doi:10.1016/0003-4916(84)90085-X](<https://doi.org/10.1016/0003-4916(84)90085-X>)
      `,
    ),
    claim(
      md`
The amplitude is an integral over two double sine functions
      `,
      'established',
      md`
Collier, Eberhardt and Zhang [2401.13900], eq. 4.10; Andersen and Kashaev [1109.6295]
      `,
    ),
    claim(
      md`
It solves the quantised A-polynomial of the knot
      `,
      'established',
      md`
Gukov [hep-th/0306165]; Dimofte, Gukov, Lenells and Zagier [0903.2472]; checked here to nine digits
      `,
    ),
    claim(
      md`
The product of two such amplitudes, with $b^2$ imaginary and of opposite sign, describes universes with positive cosmological constant
      `,
      'conjecture',
      md`
Chandra, Liska and Post [2610.30247]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Volume with a right angle round the particle',
      () => volumeOf(Math.PI / 2),
      0.5074708032,
      1e-8,
      'SnapPy, a quarter of the volume of the figure-eight knot’s complement',
    ),
    oracle(
      'Volume with the angle π',
      () => volumeOf(Math.PI),
      Math.PI ** 2 / 5,
      1e-8,
      'half of a sphere divided by five',
    ),
    oracle(
      'Curvature at the cusp, times the volume to the power 2/3',
      () => -(volumeOf(0) ** (2 / 3)),
      -1.603174,
      1e-6,
      'minus 2.0298832128 to the power 2/3',
    ),
    oracle(
      'Flat space: the cube of the particle’s way by the volume',
      () => universeOf(1 / 6).length ** 3,
      36 * Math.sqrt(3),
      1e-3,
      'Hilden, Lozano and Montesinos 1995',
    ),
    oracle(
      'The amplitude for α = 0, b = 1',
      () => Z(0, 1),
      0.5367896187979,
      1e-9,
      md`
$2\sqrt{2/3}\,\sinh(V/2\pi)$: Garoufalidis and Kashaev [1411.6062], eq. 2, times $\sqrt2$ from eq. 4.10 of [2401.13900]
      `,
    ),
    oracle(
      'Miss of the difference equation, α = 0.7, b = 0.35',
      () => residue(0.7, 0.35),
      0,
      1e-6,
      md`
the operator of [0903.2472]
      `,
    ),
  ],
  threads: [
    ['foam', 'sums over all spins on a foam, for another gravity in three dimensions'],
    ['loom', 'cuts surfaces into pieces and finds the same number'],
    ['gem', 'draws the building blocks of spaces that are curved like a saddle'],
  ],
  picture: () => import('./picture'),
});
