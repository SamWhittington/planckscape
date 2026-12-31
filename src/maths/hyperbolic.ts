/** The hyperbolic plane as the upper half-plane, and maps of it: a disc, or the half-plane upright. */
import type { Vec2 } from '../kernel/types';
import { over, times } from './complex';

/** The length of the straight line from a to b, and the point on it at the distance d from a. */
export function along(a: Vec2, b: Vec2, d: number): { at: Vec2; length: number } {
  const [x, y] = [(b[0] - a[0]) / a[1], b[1] / a[1]];
  const length = 2 * Math.asinh(Math.hypot(x, y - 1) / (2 * Math.sqrt(y)));
  if (length < 1e-9) return { at: b, length };
  // On the light cone a straight line is a plane: the point is a mean of both ends.
  const [u, v] = [length - d, d].map((k) => Math.sinh(k) / Math.sinh(length));
  const [p, q, r] = [u + (v * (x * x + y * y)) / y, (v * x) / y, u + v / y];
  return {
    at: [a[0] + (a[1] * q) / r, (a[1] * Math.sqrt(Math.max(p * r - q * q, 1e-30))) / r],
    length,
  };
}

const arg = ([x, y]: Vec2) => Math.atan2(y, x);
/** 1 + c̄w, and the translation of the disc that takes 0 to c: its slope has the phase −2 arg(1 + c̄w). */
const turned = (c: Vec2, w: Vec2): Vec2 => [
  1 + c[0] * w[0] + c[1] * w[1],
  c[0] * w[1] - c[1] * w[0],
];
const shift = (c: Vec2, w: Vec2): Vec2 => over([w[0] + c[0], w[1] + c[1]], turned(c, w));

export class Chart {
  /** The point in the middle of the picture, and how far the disc is turned: ∞ is up at 0. */
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  /** The radius of the disc in the picture, or 0 for the upright half-plane. */
  readonly disc: number;
  /** How far below the middle the edge of the upright half-plane lies. */
  readonly ground: number;

  constructor([x, y, turn]: readonly number[], disc: number, ground = 0.8) {
    [this.x, this.y, this.turn] = [x, y, turn];
    [this.disc, this.ground] = [disc, ground];
  }

  /** From the half-plane to the picture. */
  to([x, y]: Vec2): Vec2 {
    const [s, h] = [(x - this.x) / this.y, y / this.y];
    if (!this.disc) return [s * this.ground, (h - 1) * this.ground];
    return this.placed(over([s, h - 1], [s, h + 1]));
  }

  /** From the picture to the half-plane. */
  from(p: Vec2): Vec2 {
    let s: Vec2 = [p[0] / this.ground, p[1] / this.ground + 1];
    if (this.disc) {
      const [c, d] = [Math.cos(this.turn) / this.disc, Math.sin(this.turn) / this.disc];
      const w = times([d, -c], p);
      s = times([0, 1], over([1 + w[0], w[1]], [1 - w[0], -w[1]]));
    }
    return [this.x + this.y * s[0], this.y * s[1]];
  }

  /** Where the point p/q of the edge lies; ∞ is 1/0, and in the upright picture it is not to be seen. */
  edge([p, q]: Vec2): Vec2 {
    const s = (p - this.x * q) / this.y;
    return this.disc ? this.placed(over([s, -q], [s, q])) : [(s / q) * this.ground, -this.ground];
  }

  /** The place nearest to p that still shows a point of the plane. */
  within([x, y]: Vec2): Vec2 {
    if (!this.disc) return [x, Math.max(y, 0.01 - this.ground)];
    const r = Math.max(1, Math.hypot(x, y) / (0.995 * this.disc));
    return [x / r, y / r];
  }

  /**
   * The numbers of the map after the hand has pulled it from one place to another: the plane is
   * translated along the straight line between them, so that what was under the hand stays there.
   * Beside the disc, the hand turns it by its rim.
   */
  pulled(from: Vec2, to: Vec2): [x: number, y: number, turn: number] {
    const { disc, ground, x, y, turn } = this;
    if (!disc) {
      const [u, v] = this.from(from);
      const h = v / Math.max(0.03, to[1] / ground + 1);
      return [u - (h * to[0]) / ground, h, turn];
    }
    const [a, b] = [from, this.within(to)].map((p): Vec2 => [p[0] / disc, p[1] / disc]);
    if (Math.hypot(...a) > 1) return [x, y, turn + arg(a) - arg(b)];
    // Backwards, from the end to the start: to the middle, along, and out again.
    const back: Vec2 = [-b[0], -b[1]];
    const step = shift(back, a);
    const half = shift(step, back);
    const w = shift(b, half);
    const z = times([Math.sin(turn), -Math.cos(turn)], w);
    const phase = arg(turned(step, back)) + arg(turned(b, half)) + arg([1 - z[0], -z[1]]);
    return [...this.from([w[0] * disc, w[1] * disc]), turn - 2 * phase];
  }

  /** Turns the disc of the formulas, where ∞ is at 1, into that of the picture. */
  private placed(w: Vec2): Vec2 {
    return times([Math.sin(this.turn) * this.disc, Math.cos(this.turn) * this.disc], w);
  }
}
