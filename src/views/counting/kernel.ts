/** The half-plane of the vacua, tiled between cusps, and the size of the index in each tile. */
import type { Vec2, Vec3, Vec4 } from '../../kernel/types';

/**
 * A point x, y in the first tile, the numbers at its cusps 0, 1 and ∞ (see dyons.ts), and how the way there
 * turned the plane about the point: a step v, as a complex number, becomes (c + is) v, or (c + is) v̄ if the last is −1.
 */
export type Folded = readonly [number, number, Vec3, Vec3];

/**
 * Brings a point into the tile between 0, 1 and ∞ by reflections in walls, and with it the numbers at
 * the cusps of the tile in which it was. Given are those of the first tile. At a cusp p next to ∞ the
 * number is a polynomial in p, so that a whole fan of tiles is passed at once.
 */
export function fold(x0: number, y0: number, f0: number, f1: number, fi: number): Folded {
  let x = x0;
  let y = y0;
  let a = f0;
  let b = f1;
  let c = fi;
  let c1 = 1;
  let s1 = 0;
  let hand = 1;
  for (let i = 0; i < 48; i++) {
    const k = 2 * Math.floor(x / 2);
    const slope = b - a - c;
    b = a + (k + 1) * (slope + (k + 1) * c);
    a = a + k * (slope + k * c);
    x -= k;
    if (x > 1) {
      x = 2 - x;
      a = 2 * (b + c) - a;
      c1 = -c1;
      hand = -hand;
    }
    const r = x * x + y * y;
    if (r >= x) break;
    // Below the wall from 0 to 1: a turn of the tile brings the nearer of these cusps to ∞.
    const old = a;
    // Both turns are 1/z² times a length, where z is the way from the cusp; for the second it is taken to the left.
    const p = x < 0.5 ? x : 1 - x;
    const q = x < 0.5 ? -y : y;
    const turn = (p * p - q * q) / (p * p + q * q);
    const lean = (2 * p * q) / (p * p + q * q);
    const before = c1;
    c1 = before * turn - s1 * lean;
    s1 = before * lean + s1 * turn;
    if (x < 0.5) {
      x = 1 - x / r;
      y = y / r;
      a = b;
      b = c;
      c = old;
    } else {
      const s = (1 - x) ** 2 + y * y;
      x = (1 - x) / s;
      y = y / s;
      a = c;
      c = b;
      b = old;
    }
  }
  return [x, y, [a, b, c], [c1, s1, hand]];
}

/** The direction away from the nearest wall, at a point x, y of the first tile, before the plane was folded so. */
export function away(x: number, y: number, way: Vec3): Vec2 {
  const [p, q, r] = walls(x, y);
  let u = (2 * x - 1) * y;
  let v = y * y - x * x + x;
  if (p <= q && p <= r) {
    u = -y;
    v = x - 1;
  } else if (q <= r) {
    u = y;
    v = -x;
  }
  const size = Math.sqrt(u * u + v * v);
  return [(way[0] * u + way[1] * v) / size, (way[2] * (way[0] * v - way[1] * u)) / size];
}

/** The sines (hyperbolic) of the distances to the walls opposite to the cusps 0, 1 and ∞. */
export function walls(x: number, y: number): Vec3 {
  return [(1 - x) / y, x / y, (x * x + y * y - x) / y];
}

/**
 * The point as seen from the nearest cusp, brought to ∞: the logarithm of its height, which is constant
 * on the horocycles about that cusp, and its place along them, from 0 at one wall to 1 at the next.
 */
export function seen(x: number, y: number): Vec2 {
  const r = x * x + y * y;
  const s = (1 - x) ** 2 + y * y;
  if (r >= 1 && s >= 1) return [Math.log(y), x];
  if (r <= s) return [Math.log(y / r), x / r];
  return [Math.log(y / s), (1 - x) / s];
}

/**
 * The logarithm of the states of a half-BPS hole with Q²/2 = f ≥ 1: the first term of Rademacher's
 * series, 2π f^(−13/2) I₁₃(4π√f), with Debye's expansion of the Bessel function.
 */
export function lnHalf(f: number): number {
  const z = (4 * Math.PI * Math.sqrt(f)) / 13;
  const s = Math.sqrt(1 + z * z);
  const t = 1 / s;
  const more = (t * (3 - 5 * t * t)) / 312 + (t * t * (81 - 462 * t * t + 385 * t ** 4)) / 194688;
  const bessel = 13 * (s + Math.log(z / (1 + s))) - 0.5 * Math.log(26 * Math.PI * s);
  return Math.log(2 * Math.PI) - 6.5 * Math.log(f) + bessel + Math.log(1 + more);
}

/**
 * The index in a tile with these numbers at its cusps: the logarithm of its size, and its sign. Of the
 * pairs bound there the last one outweighs all before it; `alone` is the logarithm of the index of the
 * black hole alone, and `even` says whether Q·P is, when pairs count negative.
 */
export function index(f: Vec3, alone: number, even: boolean): Vec4 {
  const far = Math.max(f[0], f[1], f[2]);
  const near = Math.min(f[0], f[1], f[2]);
  const middle = f[0] + f[1] + f[2] - far - near;
  const product = far - near - middle;
  if (product < 0.5) return [alone, 1, 0, 0];
  const last = Math.log(product) + lnHalf(near) + lnHalf(middle);
  const share = Math.exp(Math.min(40, alone - last));
  const sum = even ? share - 1 : share + 1;
  return [last + Math.log(Math.abs(sum)), Math.sign(sum), product, 0];
}
