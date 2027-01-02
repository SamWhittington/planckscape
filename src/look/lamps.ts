/** Few directions that carry all the light of the studio: for bodies that move, whose light is found anew in every frame. */
import studio from './studio.glsl';

/** A direction; whose light comes from there, as dome.glsl numbers it; how much of it, and of the room, in a mean of all rays. */
export interface Ray {
  at: readonly number[];
  whose: number;
  much: number;
  open: number;
}
/** All light of the room from one of many even directions. */
export const ALL = -2;
const NIGHT = -1;

/** The edges of the lamps are soft by this much: what studio() makes of the roughness that dome.glsl asks for. */
const SOFT = 0.012 + 0.9 * 0.12;

/** The numbers of the lamps, as the shader has them: with spaces, or without, as the build leaves it. */
export const read = (name: string, text = studio): number[][] =>
  [...new RegExp(`${name}\\[5\\] ?=([^;]*);`).exec(text)![1].matchAll(/vec\d\(([^()]*)\)/g)].map((m) => m[1].split(',').map(Number)); // prettier-ignore

/** The middles of n parts of a lamp from which as much light comes, along a side, and how wide it would be without soft edges. */
function parts(half: number, n: number): { at: number[]; wide: number } {
  const [out, N] = [half + SOFT, 400];
  const sums = [0];
  for (let i = 0; i < N; i++) {
    const t = Math.min(1, (1 - Math.abs((2 * i + 1) / N - 1)) * (out / (2 * SOFT)));
    sums.push(sums[i] + t * t * (3 - 2 * t));
  }
  const at = Array.from({ length: n }, (_, k) => {
    const goal = ((k + 0.5) / n) * sums[N];
    const i = sums.findIndex((s) => s > goal) - 1;
    return ((2 * (i + (goal - sums[i]) / (sums[i + 1] - sums[i]))) / N - 1) * out;
  });
  return { at, wide: (2 * out * sums[N]) / N };
}

const [AT, WIDE, SIZE] = ['LAMP_AT', 'LAMP_WIDE', 'LAMP_SIZE'].map((name) => read(name));
/** So many directions for the dim room itself, and for each lamp along both of its sides. */
function sketch(round: number, each: readonly (readonly [number, number])[]): readonly Ray[] {
  const rays = [
    ...Array.from({ length: round }, (_, k): Ray => {
      const z = 1 - (2 * k + 1) / round;
      const [r, f] = [Math.sqrt(1 - z * z), 2.399963229728653 * k];
      const at = [r * Math.cos(f), r * Math.sin(f), z];
      return { at, whose: NIGHT, much: (4 * Math.PI) / round, open: 4 / round };
    }),
    ...AT.flatMap((at, whose) => {
      const wide = WIDE[whose];
      const high = [0, 1, 2].map((k) => at[(k + 1) % 3] * wide[(k + 2) % 3] - at[(k + 2) % 3] * wide[(k + 1) % 3]); // prettier-ignore
      const [a, b] = each[whose].map((n, side) => parts(SIZE[whose][side], n));
      return a.at.flatMap((x) =>
        b.at.map((y): Ray => {
          // A piece of the lamp's plane is seen under its size by the cube of the distance.
          const c = 1 / Math.sqrt(1 + x * x + y * y);
          const much = (a.wide * b.wide * c ** 3) / (a.at.length * b.at.length);
          return {
            at: at.map((v, k) => (v + x * wide[k] + y * high[k]) * c),
            whose,
            much,
            open: 0,
          };
        }),
      );
    }),
  ];
  return rays.map((ray) => ({
    ...ray,
    much: rays.length * ray.much,
    open: rays.length * ray.open,
  }));
}
export const SKETCH = sketch(16, [[3, 2], [2, 3], [1, 3], [3, 2], [1, 3]]); // prettier-ignore
/** Where no card draws, and each direction costs much. */
export const LITTLE = sketch(14, [[2, 1], [1, 2], [1, 2], [2, 1], [1, 2]]); // prettier-ignore
