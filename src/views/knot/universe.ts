/**
 * A closed universe of three dimensions whose only matter is one particle on a figure-eight knot
 * (Hilden, Lozano and Montesinos 1995; the parametrisation by s is a simplification of theirs).
 *
 * Its curvature is the same everywhere, but round the particle the angle is not 2 pi but alpha =
 * 2 pi (1 - 4 G m). It is one solid with twelve walls that are glued in pairs, in coordinates in
 * which straight lines are straight for every curvature k: a place is X = (x, y, z, w) with
 * k (x^2 + y^2 + z^2) + w^2 = 1, a wall a row l with l.X = 0. The unit of length is that in which
 * the volume of the universe is 1: so nothing happens where k passes through 0.
 */
export type Row = readonly [number, number, number, number];
export type Matrix = readonly [Row, Row, Row, Row];

export interface Universe {
  alpha: number;
  /** Curvature, in units of the volume. */
  k: number;
  /** Twelve walls, in pairs; inside, l.X < 0. */
  walls: Row[];
  /** What brings one who has passed the wall back in through its partner. */
  moves: Matrix[];
  /** How often a wall winds round the particle: 1, -1 or 0. */
  winds: number[];
  /** The particle runs along two edges of the solid: for each two rows that vanish on it. */
  lines: Row[];
  /** Length of the particle's way, in units of the volume. */
  length: number;
  /** With curvature 1 or -1; in flat space there is no such unit. */
  volume: number;
}

/** The angles between which the universe exists: a cusp, flat space, and where we stop. */
export const FLAT = (2 * Math.PI) / 3;
export const angleOf = (mass: number): number => 2 * Math.PI * (1 - 4 * mass);

/** arccosh, or beyond flat space arccos, of 1 + cos t - cos 2t: half the length of the particle's way. */
export function halfLength(t: number): number {
  // 1 + cos t - cos 2t - 1 = (1 - cos t)(1 + 2 cos t), without the loss of digits near its zero.
  const e = (1 - Math.cos(t)) * 4 * Math.sin((FLAT + t) / 2) * Math.sin((FLAT - t) / 2);
  return e > 0
    ? Math.log1p(e + Math.sqrt(e * (2 + e)))
    : 2 * Math.asin(Math.sqrt(Math.min(1, -e / 2)));
}

/** The volume by Schläfli's formula, with curvature 1 or -1: the integral of `halfLength` from flat space. */
export function volumeOf(alpha: number): number {
  const wide = Math.sqrt(Math.abs(FLAT - alpha));
  const n = 160;
  let sum = 0;
  // In u with t = FLAT -+ u^2 the integrand is smooth, and even: Simpson's rule.
  for (let i = 0; i <= n; i++) {
    const u = (wide * i) / n;
    const f = 2 * u * halfLength(FLAT - Math.sign(FLAT - alpha) * u * u);
    sum += f * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
  }
  return (sum * wide) / (3 * n);
}

const dot = (a: Row, b: Row) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
export const apply = (m: Matrix, x: Row): Row => [
  dot(m[0], x),
  dot(m[1], x),
  dot(m[2], x),
  dot(m[3], x),
];
const column = (m: Matrix, j: number): Row => [m[0][j], m[1][j], m[2][j], m[3][j]];
const times = (a: Matrix, b: Matrix): Matrix => {
  const rows = [0, 1, 2, 3].map((j) => apply(a, column(b, j)));
  return [0, 1, 2, 3].map((i) => rows.map((r) => r[i])) as unknown as Matrix;
};
/** The turn by an angle about the line on which the rows n1 and n2 vanish. */
function turn(n1: Row, n2: Row, angle: number, k: number): Matrix {
  const [c, s] = [Math.cos(angle) - 1, Math.sin(angle)];
  const up = (n: Row, i: number) => n[i] * (i === 3 ? k : 1);
  return [0, 1, 2, 3].map((i) =>
    [0, 1, 2, 3].map(
      (j) =>
        Number(i === j) +
        c * (up(n1, i) * n1[j] + up(n2, i) * n2[j]) +
        s * (up(n2, i) * n1[j] - up(n1, i) * n2[j]),
    ),
  ) as unknown as Matrix;
}

export function universeOf(mass: number): Universe {
  // At exactly flat space a limit is needed; so close to it nothing can be told from it.
  const angle = angleOf(mass);
  const alpha = Math.abs(angle - FLAT) < 1e-6 ? FLAT - 1e-6 : angle;
  const s = Math.sqrt(3 - 2 * Math.cos(alpha));
  const a = Math.sqrt(s / (2 + s));
  const volume = volumeOf(alpha);
  const k = -Math.sign(FLAT - alpha) * volume ** (2 / 3);
  const c = Math.sqrt((s - 2) / (s * k));
  const [w, h] = [Math.hypot(1, a), Math.sqrt(1 + k * c * c)];
  const axes: [Row, Row][] = [
    [
      [1 / w, -a / w, 0, 0],
      [0, 0, 1 / h, c / h],
    ],
    [
      [1 / w, a / w, 0, 0],
      [0, 0, 1 / h, -c / h],
    ],
  ];
  const [A, B] = axes.map(([n1, n2]) => turn(n1, n2, alpha, k));
  const [a_, b_] = axes.map(([n1, n2]) => turn(n1, n2, -alpha, k));
  const word = (...letters: Matrix[]) => letters.reduce(times);
  // Each with its inverse; the particle is wound round by the first two pairs only.
  const pairs: [Matrix, Matrix, number][] = [
    [A, a_, 1],
    [B, b_, -1],
    [word(B, A), word(a_, b_), 0],
    [word(A, B), word(b_, a_), 0],
    [word(B, A, b_, a_), word(A, B, a_, b_), 0],
    [word(a_, b_, A, B), word(b_, a_, B, A), 0],
  ];
  const all = pairs.flatMap(([g, i, wind]) => [
    { to: g, back: i, wind },
    { to: i, back: g, wind: -wind },
  ]);
  /** The plane half way between the middle of the solid and where a motion takes it. */
  const wall = (g: Matrix): Row => {
    const [x, y, z, t] = column(g, 3);
    const r2 = x * x + y * y + z * z;
    const d = -r2 / (1 + t);
    const long = Math.sqrt(r2 + k * d * d);
    return [x / long, y / long, z / long, d / long];
  };
  const walls = all.map((g) => wall(g.to));
  return {
    alpha,
    k,
    walls,
    moves: all.map((g) => g.back),
    winds: all.map((g) => g.wind),
    lines: axes.flat(),
    volume,
    length: (2 * halfLength(alpha)) / volume ** (1 / 3),
  };
}
