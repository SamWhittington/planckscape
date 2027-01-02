/**
 * A wave of a massless field that falls in on itself, and bends space by its own energy: Einstein's equations in
 * spherical symmetry, on lines of light. ds² = −a² du dv + r² dΩ², with the centre on u = v, and the field s obeys
 * R_ab = 2 ∂_a s ∂_b s. Just below the strength at which a black hole forms, the curvature grows almost without end, and
 * in echoes (Choptuik 1993).
 *
 * The scheme is of second order: the three waves r, rs and ln a are carried across each cell of the grid; the mass, and the
 * slope of r along the other light, are integrated outwards from the centre, where the field is even in r.
 */
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import { cross, dot, headed, plus, turned, unit } from './motion';
import {
  place,
  Space,
  Stretch,
  type Drawing,
  type Engine,
  type Ray,
  type Trail,
  type Traveller,
} from './space';

/** One shell of the wave: its strength, and where on the first light it lies. */
export interface Pulse {
  strength: number;
  at: number;
  wide: number;
}
/** One who travels here; a du/dτ is called `up`, and a dv/dτ is its inverse if nothing moves sideways. */
export interface Surfer extends Traveller {
  u: number;
  v: number;
  up: number;
}
/** What is at a place: r, ln a, a², and the slopes of r, ln a and s in u and in v. */
interface Here {
  r: number;
  a2: number;
  ru: number;
  rv: number;
  qu: number;
  qv: number;
  su: number;
  sv: number;
}

const KNOTS: Vec2[] = [[0, 0.16], [5, 0.33], [7.2, 0.44], [9, 0.55], [12.5, 0.66], [16, 0.75], [23, 0.86]]; // prettier-ignore

export class Wave extends Space<Surfer> {
  /** The side of a cell. */
  readonly h: number;
  private readonly W: number;
  /** r, s and ln a at all points of the grid with v ≥ u, and -1 for r where there is no space. */
  private readonly r: Float32Array;
  private readonly s: Float32Array;
  private readonly q: Float32Array;
  /** How far each slice goes, before it meets a singularity; and the last slice that has a centre. */
  private readonly reach: Int32Array;
  private last: number;
  /** The mass at the edge of the grid, slice by slice. */
  private readonly masses: number[] = [];
  /** The first light that does not get out, if there is a hole. */
  readonly horizon: number = Infinity;
  /** The peak of the first collapse: when the curvature at the centre is greatest in it, and how great it is. Later there may be more, in a hole. */
  readonly knot: { at: number; curvature: number };
  private readonly stretch = new Stretch(KNOTS);

  constructor(
    private readonly pulses: readonly Pulse[],
    private readonly cells = 1100,
    readonly length = 23,
    /** Until when the first collapse is over. */
    private readonly first = 8.6,
  ) {
    super();
    this.h = length / cells;
    this.W = cells + 1;
    const points = this.W * this.W;
    this.r = new Float32Array(points).fill(-1);
    this.s = new Float32Array(points);
    this.q = new Float32Array(points);
    this.reach = new Int32Array(this.W).fill(cells);
    this.last = cells;
    const trapped = this.solve();
    if (trapped < Infinity) this.horizon = trapped * this.h;
    this.knot = this.tightest();
  }

  get hole(): boolean {
    return this.horizon < Infinity;
  }
  /** The mass that is left at the edge when the horizon leaves the centre, or at the end. */
  get mass(): number {
    const i = this.hole ? Math.round(this.horizon / this.h) - 1 : this.masses.length - 1;
    return this.masses[Math.max(0, i)];
  }

  private field(v: number): number {
    return this.pulses.reduce((sum, { strength, at, wide }) => {
      const x = (v - at) / wide;
      return sum + (Math.abs(x) < 1 ? strength * (1 - x * x) ** 4 : 0);
    }, 0);
  }

  /** Fills the grid, and returns the first slice on which r stops growing outwards. */
  private solve(): number {
    const { h, W, cells: n } = this;
    const row = () => new Float64Array(W);
    // The slices before this one and before that: r, s, ln a and the mass; and dr/du on the last.
    let [r0, s0, q0] = [row(), row(), row()];
    let [r1, s1, q1, m1, f1] = [row(), row(), row(), row(), row()];
    let [r2, s2, q2, m2, f2] = [row(), row(), row(), row(), row()];
    /** The mass and dr/du at the outer end of a step, from the slope of the field along it. */
    const shell = (r: Float64Array, m: Float64Array, f: Float64Array, j: number, slope: number, a2: number, inner: boolean) => {
      const [x, y] = [r[j - 1], r[j]];
      const square = (x * x + x * y + y * y) / 3;
      let F = f[j - 1];
      for (let k = 0; k < 3; k++) {
        m[j] = m[j - 1] - (h * 2 * square * F * slope * slope) / a2;
        const density = inner ? m[j] / y ** 3 : (m[j] / y ** 3 + m[j - 1] / x ** 3) / 2;
        F = f[j - 1] - ((h / 4) * a2 * density * (x + y)) / 2;
      }
      f[j] = 2 * F - f[j - 1];
    }; // prettier-ignore
    f1[0] = -0.5;
    for (let j = 1; j <= n; j++) {
      // On the first light r is v/2, and Raychaudhuri's equation gives a.
      r1[j] = (j * h) / 2;
      s1[j] = this.field(j * h);
      const slope = (s1[j] - s1[j - 1]) / h;
      q1[j] = q1[j - 1] + (h * (r1[j] + r1[j - 1]) * slope * slope) / 2;
      shell(r1, m1, f1, j, slope, Math.exp(q1[j] + q1[j - 1]), j === 1);
    }
    this.store(0, r1, s1, q1, n);
    this.masses.push(m1[n]);
    let trapped = Infinity;
    for (let i = 1; i <= n; i++) {
      // At the centre: the mean of places of the same time on both sides of it, and of two such pairs.
      const even = (one: Float64Array, two: Float64Array) =>
        i > 1 && i < n - 2 && r0[i + 2] > 0
          ? (4 * one[i + 1] - two[i + 2]) / 3
          : one[Math.min(n, i + 1)];
      if (i < n && !(r1[i + 1] > 0)) {
        this.last = i - 1;
        break;
      }
      [r2[i], s2[i], q2[i], m2[i]] = [0, even(s1, s0), even(q1, q0), 0];
      if (!(Math.abs(q2[i]) < 40)) {
        this.last = i - 1;
        break;
      }
      f2[i] = -0.5 * Math.exp(q2[i]);
      let end = n;
      for (let j = i + 1; j <= n; j++) {
        if (!(r1[j] > 0)) {
          end = j - 1;
          break;
        }
        // From the corners S, E and W of a cell to its corner N.
        const [S, E, w] = [r1[j - 1], r1[j], r2[j - 1]];
        const a2 = Math.exp(q1[j] + q2[j - 1]);
        const density = w > 0 ? (m1[j] / E ** 3 + m2[j - 1] / w ** 3) / 2 : m1[j] / E ** 3;
        const bend = -0.25 * a2 * density * (E + w);
        const r = E + w - S + h * h * bend;
        const waves = E * s1[j] + w * s2[j - 1] - S * s1[j - 1];
        const s = (waves + (h * h * bend * (s1[j] + s2[j - 1])) / 2) / r;
        const sv = (s1[j] - s1[j - 1] + s - s2[j - 1]) / (2 * h);
        const su = (s2[j - 1] - s1[j - 1] + s - s1[j]) / (2 * h);
        const q = q1[j] + q2[j - 1] - q1[j - 1] + h * h * (0.5 * a2 * density - su * sv);
        // Hardly any sphere is left: the singularity.
        if (!(r > 0.05 * h * Math.exp(q2[i])) || !(Math.abs(q) < 60)) {
          end = j - 1;
          break;
        }
        [r2[j], s2[j], q2[j]] = [r, s, q];
        shell(r2, m2, f2, j, (s - s2[j - 1]) / h, Math.exp(q + q2[j - 1]), j === i + 1);
      }
      r2.fill(-1, end + 1);
      r2.fill(-1, 0, i);
      this.store(i, r2, s2, q2, end);
      this.masses.push(m2[end]);
      if (trapped === Infinity) {
        let j = i + 1;
        while (j < end && r2[j + 1] > r2[j]) j++;
        if (end < n || (j < end && j < n - 1)) trapped = i;
      }
      if (end <= i + 1) {
        this.last = i;
        break;
      }
      [r0, r1, r2] = [r1, r2, r0];
      [s0, s1, s2] = [s1, s2, s0];
      [q0, q1, q2] = [q1, q2, q0];
      [m1, m2] = [m2, m1];
      [f1, f2] = [f2, f1];
    }
    return trapped;
  }
  private store(i: number, r: Float64Array, s: Float64Array, q: Float64Array, end: number): void {
    const from = i * this.W;
    for (let j = i; j <= end; j++) {
      this.r[from + j] = r[j];
      this.s[from + j] = s[j];
      this.q[from + j] = q[j];
    }
    this.reach[i] = end;
  }
  /** At the centre Ricci's scalar is −8 s_u s_v/a², and the field is the same on both lines of light. */
  curvature(i: number): number {
    const { s, q, W, h } = this;
    const slope = (s[(i + 1) * W + i + 1] - s[(i - 1) * W + i - 1]) / (2 * h);
    return (2 * slope * slope) / Math.exp(2 * q[i * W + i]);
  }
  private tightest(): { at: number; curvature: number } {
    let at = 2;
    for (let i = 2; i < Math.min(this.last, this.first / this.h); i++)
      if (this.curvature(i) > this.curvature(at)) at = i;
    return { at: at * this.h, curvature: this.curvature(at) };
  }

  /**
   * Between the points of the grid all is linear: what there is, and also the slopes, which are centred differences at the
   * four corners. The slope of a cell alone would jump from cell to cell, and all that one sees through the wave would tremble.
   * At the edge of space there are no neighbours for that.
   */
  private here(u: number, v: number): Here | null {
    const { h, W, cells, r, q, s } = this;
    const x = Math.min(cells - 1.0001, Math.max(0, u / h));
    const y = Math.min(cells - 1.0001, Math.max(0, v / h));
    const i = Math.floor(x);
    const j = Math.min(cells - 1, Math.max(i + 1, Math.floor(y)));
    const [a, b, k] = [x - i, y - j, i * W + j];
    if (Math.min(r[k], r[k + 1], r[k + W], r[k + W + 1]) < 0) return null;
    const inner = i > 1 && i < cells - 2 && j > i + 3 && j < cells - 2 && Math.min(r[k - W], r[k - W + 1], r[k + 2 * W], r[k + 2 * W + 1], r[k - 1], r[k + 2], r[k + W - 1], r[k + W + 2]) >= 0;
    const mix = (F: Float32Array, d = 0) =>
      (1 - a) * ((1 - b) * F[k + d] + b * F[k + 1 + d]) + a * ((1 - b) * F[k + W + d] + b * F[k + W + 1 + d]);
    const du = (F: Float32Array) =>
      inner ? (mix(F, W) - mix(F, -W)) / (2 * h) : ((1 - b) * (F[k + W] - F[k]) + b * (F[k + W + 1] - F[k + 1])) / h;
    const dv = (F: Float32Array) =>
      inner ? (mix(F, 1) - mix(F, -1)) / (2 * h) : ((1 - a) * (F[k + 1] - F[k]) + a * (F[k + W + 1] - F[k + W])) / h;
    return {
      r: mix(r), a2: Math.exp(2 * mix(q)), ru: du(r), rv: dv(r), qu: du(q), qv: dv(q), su: du(s), sv: dv(s),
    };
  } // prettier-ignore
  /** How strongly the field changes at a place, for its picture: √(s_u² + s_v²)/a, and nothing where there is no space. */
  stir(u: number, v: number): number {
    const o = v > u && u >= 0 && v <= this.length ? this.here(u, v) : null;
    return o ? Math.sqrt((o.su * o.su + o.sv * o.sv) / o.a2) : 0;
  }

  /* ---------------------------------------------------------------- the traveller */

  /** E and p from `up`. */
  private settle(m: Surfer, o: Here): void {
    const a = Math.sqrt(o.a2);
    const [U, V] = [m.up / a, 1 / (m.up * a)];
    m.r = o.r;
    const w = Math.sqrt(1 + dot(m.J, m.J) / (o.r * o.r));
    m.p = w * (o.ru * U + o.rv * V);
    m.E = w * (o.rv * V - o.ru * U);
  }
  private make(u: number, v: number, up?: number): Surfer | null {
    const o = this.here(u, v);
    if (!o) return null;
    // At rest r stays; where nothing can, as near to it as the two lights are alike.
    const rest = o.rv > 0 && o.ru < 0 ? Math.sqrt(-o.rv / o.ru) : 1;
    const m: Surfer = {
      u,
      v,
      up: up ?? rest,
      r: o.r,
      E: 1,
      p: 0,
      n: [1, 0, 0],
      J: [0, 0, 0],
      clock: 0,
    };
    this.settle(m, o);
    return m;
  }
  at = (m: Surfer): Vec2 => place(this.stretch.at(m.u), this.stretch.at(m.v));
  around = (m: Surfer): number => m.r;
  put([X, T]: Vec2): Surfer | null {
    const [u, v] = [(T - X) / 2, (T + X) / 2].map(this.stretch.back);
    return u < 0.05 || v > this.length - 0.2 || v < u + 0.3 ? null : this.make(u, v);
  }
  save = (m: Surfer): number[] => [0, 0, m.u, m.v, m.up, 0, ...m.n, ...m.J];
  load(list: readonly number[]): Surfer {
    const [, , u, v, up] = list;
    const late = Math.min(this.length - 0.2, Math.max(0.5, v));
    let early = Math.min(late - 0.3, Math.max(0.05, u));
    // The first slices reach out to everywhere.
    while (!this.here(early, late)) early = Math.max(0.05, early - 0.1);
    const m = this.make(early, late, up > 1e-6 ? Math.min(1e6, up) : undefined)!;
    Object.assign(m, headed(list, m.r));
    this.settle(m, this.here(early, late)!);
    return m;
  }
  where(m: Surfer): string {
    if (Math.abs(m.u - this.knot.at) < 0.15) return 'Now: light of the peak';
    if (m.u > this.horizon) return 'Black hole';
    return m.v < 2.8 ? 'Before the wave' : 'In sight of the wave';
  }
  private inner = (o: Here) => (o.r / 2) * (1 + (4 * o.ru * o.rv) / o.a2);
  boost = (m: Surfer, chi: number): void => {
    m.up *= Math.exp(-chi);
    this.settle(m, this.here(m.u, m.v)!);
  };
  weight = (m: Surfer): number => {
    const o = this.here(m.u, m.v);
    if (!o) return Infinity;
    const mass = this.inner(o);
    return 2 * mass < o.r ? mass / (o.r * o.r) / Math.sqrt(1 - (2 * mass) / o.r) : Infinity;
  };

  /** One step of Runge and Kutta of (u, v) and the lower components of the speed; nothing where there is no space. */
  private step(from: Vec4, h: number, l2: number): Vec4 | null {
    const rate = ([u, v, Pu, Pv]: Vec4): Vec4 | null => {
      // On the other side of the centre the two lights change their parts.
      const [through, o] = [v < u, this.here(Math.min(u, v), Math.max(u, v))];
      if (!o) return null;
      const V2 = l2 && l2 / (o.r * o.r);
      const [a, b] = [(o.ru * V2) / o.r - o.qu * (1 + V2), (o.rv * V2) / o.r - o.qv * (1 + V2)];
      return [(-2 * Pv) / o.a2, (-2 * Pu) / o.a2, through ? b : a, through ? a : b];
    };
    const on = (k: Vec4, t: number): Vec4 => [from[0] + t * k[0], from[1] + t * k[1], from[2] + t * k[2], from[3] + t * k[3]]; // prettier-ignore
    const A = rate(from);
    const B = A && rate(on(A, h / 2));
    const C = B && rate(on(B, h / 2));
    const D = C && rate(on(C, h));
    if (!D) return null;
    const to = from.map((x, i) => x + (h / 6) * (A![i] + 2 * B![i] + 2 * C![i] + D[i])) as unknown as Vec4;
    return to[2] < 0 && to[3] < 0 ? to : null;
  } // prettier-ignore

  go(m: Surfer, time: number, engine?: Engine): void {
    for (let left = time, n = 0; left > 1e-16 && !m.end && n < 20000; n++) {
      const o = this.here(m.u, m.v);
      if (!o) return void (m.end = 'singularity');
      const a = Math.sqrt(o.a2);
      let h = Math.min(left, 0.01, (0.015 * (m.r + 0.05)) / (0.2 + (m.up + 1 / m.up) / a));
      const thrust = engine?.(m);
      const half = (r: number) => {
        if (!thrust) return;
        const out = dot(thrust, m.n);
        m.up *= Math.exp((-out * h) / 2);
        m.J = plus(m.J, cross(m.n, plus(thrust, m.n, -out)), (r * h) / 2);
      };
      half(o.r);
      const l2 = dot(m.J, m.J);
      const w = Math.sqrt(1 + l2 / (o.r * o.r));
      const from: Vec4 = [m.u, m.v, (-a * w) / m.up / 2, (-a * w * m.up) / 2];
      // Next to a singularity only shorter steps lead to where there is still space.
      let to = this.step(from, h, l2);
      while (!to && h > 1e-6) to = this.step(from, (h /= 4), l2);
      if (!to) return void (m.end = 'singularity');
      left -= h;
      const [u, v, Pu, Pv] = to;
      if (v >= this.length - 0.05) return void (m.end = 'late');
      [m.u, m.v, m.up] = [u, v, Math.sqrt(Pv / Pu)];
      if (v < u) {
        // Through the centre, where the two lights change their parts.
        [m.u, m.v, m.up] = [v, u, 1 / m.up];
        m.n = plus([0, 0, 0], m.n, -1);
        m.J = [0, 0, 0];
      } else if (l2) m.n = unit(turned(m.n, unit(m.J), (Math.sqrt(l2) * h) / (o.r * o.r)));
      const now = this.here(m.u, m.v);
      if (!now) return void (m.end = 'singularity');
      half(now.r);
      this.settle(m, now);
      m.clock += h;
    }
  }

  look(m: Surfer, psi: number, trail?: Trail): Ray {
    const c = -Math.cos(psi);
    const l = m.r * Math.abs(Math.sin(psi));
    let o = this.here(m.u, m.v);
    if (!o) return { fate: 'unknown', world: 0, angle: 0, E: 1 };
    let [u, v] = [m.u, m.v];
    const a = Math.sqrt(o.a2);
    let [Pu, Pv] = [(-a * (1 + c)) / m.up / 2, (-a * (1 - c) * m.up) / 2];
    let [angle, glow] = [0, 0];
    const tell = (r: number, turn: number, u: number, v: number, E: number, p: number) =>
      trail?.(r, turn, place(this.stretch.at(u), this.stretch.at(v)), E, p);
    /** Its energy and its rate, from the lower components. */
    const own = (o: Here): Vec2 => [
      (2 * (Pv * o.ru - Pu * o.rv)) / o.a2,
      (-2 * (Pv * o.ru + Pu * o.rv)) / o.a2,
    ];
    tell(o.r, 0, u, v, ...own(o));
    for (let i = 0; i < 700; i++) {
      const r = Math.max(o.r, 1e-4);
      const [ku, kv] = [Math.max(0, (-2 * Pv) / o.a2), Math.max(0, (-2 * Pu) / o.a2)];
      const h = Math.min(
        l > 1e-9 ? (0.1 * r * r) / l : 1e9,
        (0.1 * r + 0.02) / Math.max(ku + kv, 1e-9),
        0.12 / Math.max(ku, kv),
      );
      const force = (o: Here) => {
        if (o.r < 1e-3) return;
        const z = (l * l) / (o.r * o.r);
        Pu -= (h / 2) * ((o.ru * z) / o.r - o.qu * z);
        Pv -= (h / 2) * ((o.rv * z) / o.r - o.qv * z);
      };
      force(o);
      u += ((2 * Pv) / o.a2) * h;
      v += ((2 * Pu) / o.a2) * h;
      // The wave shines with what it carries, reddened and thinned on the way here.
      const red = Math.max(1, (o.a2 * (ku + kv) ** 2) / 4);
      glow += ((o.su * ku + o.sv * kv) ** 2 * h) / red ** 2;
      angle += (l * h) / (r * r);
      if (v < u) {
        [u, v, Pu, Pv] = [v, u, Pv, Pu];
        angle += Math.PI;
      }
      if (u <= 0.02) {
        // Before the first light of the grid space is flat, or nearly, and light straight.
        const [E, q] = own(o);
        const speed = Math.hypot(q, l / o.r);
        if (trail)
          for (let j = 1; j < 40; j++) {
            const L = 0.15 * j * 1.16 ** j;
            const [x, y] = [o.r - q * L, (l / o.r) * L];
            const [R, t] = [Math.hypot(x, y), (u + v) / 2 - speed * L];
            tell(R, angle + Math.atan2(y, x), t - R, t + R, E, (x * q - (y * l) / o.r) / R);
          }
        return { fate: 'sky', world: 0, angle: angle + Math.atan2(l, -o.r * q), E, glow };
      }
      o = this.here(u, v);
      if (!o) break;
      force(o);
      tell(o.r, angle, u, v, ...own(o));
    }
    return { fate: 'unknown', world: 0, angle, E: 1, glow };
  }

  /* ---------------------------------------------------------------- the drawing */

  /** The place of a point of the picture, as u and v. */
  spot = (U: number, V: number): Vec2 => [this.stretch.back(U), this.stretch.back(V)];

  draw(): Drawing {
    const { h, cells, length, hole } = this;
    const at = (x: number) => this.stretch.at(x);
    const [start, edge] = [at(0), at(length)];
    const end = at(this.last * h);
    const ends: Vec2[] = [];
    for (let i = 1; i <= this.last; i++)
      if (this.reach[i] < cells) ends.push([at(i * h), at(this.reach[i] * h)]);
    ends.reverse();
    const first = ends.length ? ends.at(-1)![0] : end;
    const rows: Vec3[] = [
      [start, start, start],
      [end, start, end],
      ...ends.map(([U, V]): Vec3 => [V, start, U]),
      [edge, start, first],
    ];
    const knot = at(this.knot.at);
    // Its light goes on to the sky, or to the singularity.
    const stops = this.reach[Math.round(this.knot.at / h)];
    const far = stops < cells ? at(stops * h) : edge;
    const gone = hole ? at(this.horizon) : 1;
    const seen = this.knot.at < this.horizon;
    const circles = [1, 2, 3, 4, 6, 8].map((r) => {
      const points: Vec2[] = [];
      for (let i = 1; i < this.last; i += 6) {
        let j = i + 1;
        while (j < this.reach[i] && this.r[i * this.W + j] < r) j++;
        if (j < this.reach[i]) points.push(place(at(i * h), at(j * h)));
      }
      return { kind: 'grid' as const, points };
    });
    const lines = [
      ...circles.filter((c) => c.points.length > 1),
      { kind: 'infinity' as const, points: [place(start, start), place(start, edge), place(first, edge)] },
      { kind: 'centre' as const, points: [place(start, start), place(end, end)] },
      { kind: 'edge' as const, points: [place(knot, knot), place(knot, far)] },
      ...(ends.length
        ? [{ kind: 'singularity' as const, points: [place(end, end), ...ends.map(([U, V]) => place(U, V)), place(first, edge)] }]
        : []),
      ...(hole ? [{ kind: 'horizon' as const, points: [place(gone, gone), place(gone, edge)] }] : []),
    ]; // prettier-ignore
    return {
      bands: [
        { tone: 0, rows },
        ...(hole
          ? [{ tone: 'black' as const, rows: [[gone, gone, gone], ...rows.slice(1).map(([V, , U]): Vec3 => [V, Math.min(gone, U), U])] as Vec3[] }]
          : []),
      ], // prettier-ignore
      lines,
      words: [
        { text: 'Peak of the collapse', at: place(knot, knot), side: [1, 0] },
        { text: seen ? 'Its light reaches the sky' : 'Its light does not arrive', at: place(knot, far), side: [-1, 0] },
      ], // prettier-ignore
      box: [0, edge - start, 2 * start, Math.max(2 * end, edge + first)],
      endless: false,
    };
  }
}
