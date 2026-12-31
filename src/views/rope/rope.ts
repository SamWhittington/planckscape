import { airy } from './airy';
import { exponent, slope } from './kernel';

/** The ways to lay the rope: from no duration on, or from end to end past the abyss at N = 0. */
export type Way = 'half' | 'above' | 'below';
/** A piece of the rope: places N = x + iy by turns, and the angle of each, followed along the rope. */
export interface Piece {
  x: Float64Array;
  y: Float64Array;
  angle: Float64Array;
}
export interface World {
  /** Size of the universe at the end, a^2, and Planck's constant. */
  q: number;
  h: number;
}
type Complex = readonly [number, number];
const times = ([a, b]: Complex, [c, d]: Complex): Complex => [a * c - b * d, a * d + b * c];

/** Distance of points along the rope; the rope is dead where the integrand is smaller than exp(-46). */
const FINE = 0.012;
const DEAD = -46;
/** Beyond these places the rope runs straight to where the integrand vanishes. */
export const END = 4.6;
const FAR = 4;

/** Knots between which the rope is laid at first: x and y by turns. */
export const LAID: Record<Way, number[]> = {
  half: [0, 0.3, 1.2, 0.35, 2.6, 0.3, 3.8, 0.3],
  above: [-3.6, 0.4, -1.6, 0.45, 0, 0.45, 1.6, 0.45, 3.6, 0.4],
  below: [-3.6, 0.2, -1.9, -0.5, 0, -1.6, 1.9, -0.5, 3.6, 0.2],
};

/** The whole rope through these knots. */
export function lay(way: Way, knots: readonly number[]): Piece[] {
  const inner = Array.from({ length: knots.length / 2 }, (_, i): [number, number] => [
    knots[2 * i],
    knots[2 * i + 1],
  ]);
  const ray = (sense: number) =>
    Array.from({ length: 9 }, (_, i): [number, number] => {
      const r = (FAR * i) / 8;
      return [sense * (END + r * Math.cos(Math.PI / 6)), 0.35 + r * Math.sin(Math.PI / 6)];
    });
  const start: [number, number][] =
    way === 'half'
      ? [
          [0, 0.008],
          [0, 0.05],
        ]
      : ray(-1).reverse();
  const p = [...start, ...inner, ...ray(1)];
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    // Catmull and Rom's cubic between b and c, with the slopes limited where the knots are uneven.
    const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const n = Math.max(2, Math.ceil(long / FINE));
    const [m1, m2] = [
      [a, b, c],
      [b, c, d],
    ].map(([e, , g]) => {
      const m = Math.hypot(g[0] - e[0], g[1] - e[1]) || 1;
      return [((g[0] - e[0]) / m) * long, ((g[1] - e[1]) / m) * long];
    });
    for (let k = 0; k < n; k++) {
      const u = k / n;
      const v = 1 - u;
      const f = [v * v * (1 + 2 * u), u * v * v, u * u * (3 - 2 * u), -u * u * v];
      x.push(f[0] * b[0] + f[1] * m1[0] + f[2] * c[0] + f[3] * m2[0]);
      y.push(f[0] * b[1] + f[1] * m1[1] + f[2] * c[1] + f[3] * m2[1]);
    }
  }
  x.push(p.at(-1)![0]);
  y.push(p.at(-1)![1]);
  // The angle of N is known at the right end, and followed to the left, whichever way round 0 the rope goes.
  const angle = new Float64Array(x.length);
  angle[x.length - 1] = Math.atan2(y.at(-1)!, x.at(-1)!);
  for (let i = x.length - 2; i >= 0; i--) {
    const step = Math.atan2(y[i], x[i]) - angle[i + 1];
    angle[i] = angle[i + 1] + step - 2 * Math.PI * Math.round(step / (2 * Math.PI));
  }
  return [even({ x: Float64Array.from(x), y: Float64Array.from(y), angle })];
}

/** The same piece with points at equal distances. */
function even({ x, y, angle }: Piece): Piece {
  const n = x.length;
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  const count = Math.max(8, Math.ceil(s[n - 1] / FINE) + 1);
  const out: Piece = {
    x: new Float64Array(count),
    y: new Float64Array(count),
    angle: new Float64Array(count),
  };
  for (let k = 0, i = 0; k < count; k++) {
    const goal = (k / (count - 1)) * s[n - 1];
    while (i < n - 2 && s[i + 1] < goal) i++;
    const u = s[i + 1] > s[i] ? Math.min(1, (goal - s[i]) / (s[i + 1] - s[i])) : 0;
    for (const c of ['x', 'y', 'angle'] as const) {
      const list = { x, y, angle }[c];
      out[c][k] = list[i] + u * (list[i + 1] - list[i]);
    }
  }
  return out;
}

/** One step downhill for every point; what lies too deep is cut off, and the rope may fall into pieces. */
export function slide(rope: readonly Piece[], { q, h }: World): Piece[] {
  const out: Piece[] = [];
  for (const piece of rope) {
    const { x, y, angle } = piece;
    for (let i = 0; i < x.length; i++) {
      const [a, b] = slope(x[i], y[i], q, h);
      const m = Math.hypot(a, b);
      const r = Math.hypot(x[i], y[i]);
      // Downhill is against the complex conjugate of the slope; slower near the abyss.
      const most = 2 * Math.min(1, 0.3 * r + 0.02);
      const f = -0.006 / Math.max(1, m / most);
      const [nx, ny] = [x[i] + f * a, y[i] - f * b];
      const turn = Math.atan2(x[i] * ny - y[i] * nx, x[i] * nx + y[i] * ny);
      [x[i], y[i], angle[i]] = [nx, ny, angle[i] + turn];
    }
    const next = even(piece);
    const n = next.x.length;
    const live = (i: number) => exponent(next.x[i], next.y[i], q, h)[0] > DEAD;
    for (let i = 0; i < n; i++) {
      if (!live(i)) continue;
      let j = i;
      while (j < n && live(j)) j++;
      const [from, to] = [Math.max(0, i - 1), Math.min(n, j + 1)];
      if (j - i > 2)
        out.push({
          x: next.x.slice(from, to),
          y: next.y.slice(from, to),
          angle: next.angle.slice(from, to),
        });
      i = j;
    }
  }
  return out;
}

/** Nodes and weights of Gauss and Legendre's rule with eight places. */
const NODES = [0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975362];
const WEIGHTS = [0.362683783378362, 0.31370664587788727, 0.22238103445337448, 0.10122853629037626];

/** The integral along the rope, with its factor: the amplitude of the universe. */
export function integral(rope: readonly Piece[], { q, h }: World): Complex {
  let [re, im] = [0, 0];
  for (const { x, y, angle } of rope)
    for (let i = 0; i + 1 < x.length; i++) {
      const [mx, my] = [(x[i] + x[i + 1]) / 2, (y[i] + y[i + 1]) / 2];
      const [dx, dy] = [(x[i + 1] - x[i]) / 2, (y[i + 1] - y[i]) / 2];
      const middle = Math.atan2(my, mx);
      const near = (angle[i] + angle[i + 1]) / 2;
      const f0 = middle + 2 * Math.PI * Math.round((near - middle) / (2 * Math.PI));
      let [sr, si] = [0, 0];
      for (let k = 0; k < 8; k++) {
        const u = k < 4 ? NODES[k] : -NODES[k - 4];
        const [a, b] = [mx + u * dx, my + u * dy];
        const f = f0 + Math.atan2(mx * b - my * a, mx * a + my * b);
        const [r, t] = exponent(a, b, q, h);
        const size = WEIGHTS[k & 3] * Math.exp(r) * (a * a + b * b) ** -0.25;
        sr += size * Math.cos(t - f / 2);
        si += size * Math.sin(t - f / 2);
      }
      re += sr * dx - si * dy;
      im += sr * dy + si * dx;
    }
  const m = Math.sqrt((3 * Math.PI) / (2 * h));
  return times([re, im], [m * Math.SQRT1_2, m * Math.SQRT1_2]);
}

/** The same exactly, by Airy's functions: solutions of the equation of Wheeler and DeWitt. */
export function exact(way: Way, { q, h }: World): Complex {
  const c = ((6 * Math.PI ** 5) / h) ** (1 / 3);
  const z = (size: number) => ((6 * Math.PI ** 2) / h) ** (2 / 3) * (1 - size);
  const [begin, end] = [airy(z(0)), airy(z(q))];
  if (way === 'half') return [c * begin.Ai * end.Ai, c * begin.Ai * end.Bi];
  if (way === 'above') return [2 * c * begin.Ai * end.Ai, 0];
  return [0, c * (begin.Ai * end.Bi + begin.Bi * end.Ai)];
}

/** The four passes, where dI/dN = 0; two of them on each side for a universe that has begun to grow. */
export function passes({ q }: World): Complex[] {
  if (q > 1) {
    const r = Math.sqrt(q - 1);
    return [
      [r, 1],
      [-r, 1],
      [r, -1],
      [-r, -1],
    ];
  }
  const r = Math.sqrt(1 - q);
  return [
    [0, 1 - r],
    [0, 1 + r],
    [0, r - 1],
    [0, -1 - r],
  ];
}

/** Through how many turns the integrand swings along the rope, where it is not negligible. */
export function swing(rope: readonly Piece[], { q, h }: World): number {
  let most = -Infinity;
  for (const { x, y } of rope)
    for (let i = 0; i < x.length; i++) most = Math.max(most, exponent(x[i], y[i], q, h)[0]);
  let sum = 0;
  for (const { x, y } of rope)
    for (let i = 1; i < x.length; i++) {
      const [a, b] = [exponent(x[i - 1], y[i - 1], q, h), exponent(x[i], y[i], q, h)];
      if (b[0] > most - 7) sum += Math.abs(b[1] - a[1]);
    }
  return sum / (2 * Math.PI);
}

/** The river that runs down from a pass on one side, or the ridge that climbs from it. */
export function river(pass: Complex, { q, h }: World, side: 1 | -1, down: boolean): Complex[] {
  const e = 1e-4;
  const [a] = [slope(pass[0] + e, pass[1], q, h)];
  // Near a pass I = I0 + c n^2 / 2 with c = I'': down where c n^2 is negative.
  const c = Math.atan2(a[1] / e, a[0] / e);
  const f = ((down ? Math.PI : 0) - c) / 2;
  let [x, y] = [pass[0] + side * 0.01 * Math.cos(f), pass[1] + side * 0.01 * Math.sin(f)];
  const out: Complex[] = [pass, [x, y]];
  const way = (u: number, v: number): Complex => {
    const [p, r] = slope(u, v, q, h);
    const m = (down ? -1 : 1) / (Math.hypot(p, r) || 1);
    return [m * p, -m * r];
  };
  for (let i = 0; i < 1600; i++) {
    const s = 0.02 * Math.min(1, 0.5 * Math.hypot(x, y) + 0.02);
    const k1 = way(x, y);
    const k2 = way(x + (s / 2) * k1[0], y + (s / 2) * k1[1]);
    [x, y] = [x + s * k2[0], y + s * k2[1]];
    out.push([x, y]);
    if (Math.hypot(x, y) < 0.03 || Math.abs(x) > 7 || Math.abs(y) > 5) break;
  }
  return out;
}
