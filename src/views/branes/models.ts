import { angles, forced, placesOf, type Vec } from './fibre';

/** Zeros of f and g, as longitudes and latitudes by turns; those of f come first. */
export interface Zeros {
  f: readonly number[];
  g: readonly number[];
}
/** Zeros nearer to each other than this on the sphere are one: addresses keep only five digits. */
const ONE = 4e-4;

const flat = (list: readonly (readonly number[])[]) =>
  list.flatMap(([x, y, z]) => {
    const n = Math.hypot(x, y, z);
    return angles([x / n, y / n, z / n]).map((a) => Number(a.toPrecision(5)));
  });
const signs = [1, -1];
const golden = (1 + Math.sqrt(5)) / 2;
export const CUBE = flat(signs.flatMap((x) => signs.flatMap((y) => signs.map((z) => [x, y, z]))));
export const ICOSAHEDRON = flat(
  signs.flatMap((a) =>
    signs.flatMap((b) => [
      [0, a, b * golden],
      [a, b * golden, 0],
      [b * golden, 0, a],
    ]),
  ),
);
const AXES = signs.flatMap((a) => [
  [a, 0, 0],
  [0, a, 0],
  [0, 0, a],
]);
export const OCTAHEDRON = flat([...AXES, ...AXES]);
const CORNERS = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
];
export const TETRAHEDRON: Zeros = {
  f: flat([...CORNERS, ...CORNERS]),
  g: flat([...CORNERS, ...CORNERS, ...CORNERS]),
};
/** Five zeros of g and three of f at the top, and the others below it on two rings. */
const ring = (n: number, z: number, turn: number) =>
  Array.from({ length: n }, (_, k) => {
    const t = turn + (2 * Math.PI * k) / n;
    return [Math.sqrt(1 - z * z) * Math.cos(t), Math.sqrt(1 - z * z) * Math.sin(t), z];
  });
const top = (n: number) => Array.from({ length: n }, () => [0, 0, 1]);
export const PEAR: Zeros = {
  f: flat([...top(3), ...ring(5, -0.35, 0.3)]),
  g: flat([...top(5), ...ring(5, 0.1, 0), ...ring(2, -0.9, 0.4)]),
};

/** A place for a zero at which no more than ten branes come together: nearer than that is infinitely far. */
export function settled({ f, g }: Zeros, share: number): Zeros {
  const [F, G] = [placesOf(f), placesOf(g)];
  const all: { list: Vec[]; i: number }[] = [
    ...F.map((_, i) => ({ list: F, i })),
    ...G.map((_, i) => ({ list: G, i })),
  ];
  const clusters: { at: Vec; f: number; g: number }[] = [];
  let changed = false;
  for (const { list, i } of all) {
    const which = list === F ? 'f' : 'g';
    for (let k = 0; ; k++) {
      const p = list[i];
      const c = clusters.find((c) => Math.hypot(...p.map((x, a) => x - c.at[a])) < ONE);
      if (!c) {
        clusters.push({ at: p, f: 0, g: 0, [which]: 1 });
        break;
      }
      if (forced({ ...c, [which]: c[which] + 1 }, share) < 12) {
        c[which]++;
        if (c.at !== p) {
          changed ||= c.at.some((x, a) => x !== p[a]);
          list[i] = c.at;
        }
        break;
      }
      // A step aside, in another direction each time.
      const [l, b] = angles(p);
      const turn = 2.4 * k;
      const [x] = placesOf([l + (0.05 * Math.cos(turn)) / Math.max(0.05, Math.cos(b)), b + 0.05 * Math.sin(turn)]); // prettier-ignore
      list[i] = x;
      changed = true;
    }
  }
  return changed ? { f: F.flatMap(angles), g: G.flatMap(angles) } : { f, g };
}
