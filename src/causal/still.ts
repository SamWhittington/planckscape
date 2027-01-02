/**
 * Spaces that do not change, in their whole extent: −f dt² + dr²/f + s² dΩ² with every horizon of f crossed in
 * every direction. The diagram is made of tiles, one for each interval between two horizons and each side from
 * which it is entered; in every tile light has two labels, u on its way outwards and v inwards.
 *
 * After Schindler and Aguirre (1802.02263), with one change: here a whole row of tiles shares one function of its
 * label, so that no line of light jumps where it crosses a horizon.
 */
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import { around, lapse, steepness, worldAt } from './light';
import { boost, dot, headed, orbit, plus, push, turned, unit, upright } from './motion';
import {
  circling,
  frame,
  inverse,
  place,
  Space,
  type Band,
  type Drawing,
  type Engine,
  type Line,
  type Ray,
  type Trail,
  type Traveller,
  type Word,
} from './space';

/** R and L: r grows to the right or to the left, and time runs up. B and W: r shrinks or grows with time. */
type Kind = 'R' | 'L' | 'B' | 'W';
type Edge = 'up' | 'vp' | 'um' | 'vm';
/** Which label ends at an edge, and where the tile behind it lies. */
const EDGES: readonly (readonly [Edge, 'u' | 'v', number, number])[] = [
  ['up', 'u', 1, 0],
  ['um', 'u', -1, 0],
  ['vp', 'v', 0, 1],
  ['vm', 'v', 0, -1],
];
export interface Tile {
  a: number;
  b: number;
  /** The interval between horizons j − 1 and j. */
  j: number;
  kind: Kind;
}
export interface Walker extends Traveller, Tile {
  u: number;
  v: number;
}

export interface Plan {
  law?: Vec4;
  growth?: number;
  throat?: number;
  /** What r = 0 is: an end, a place like any other, or a way to r < 0. */
  inner?: 'singularity' | 'centre' | 'through';
  /** What lies at r = ∞: flat space, a wall that light reaches in a finite time, or the distant ages. */
  outer?: 'flat' | 'wall' | 'ages';
  /** The scale of the space, and how far one may go. */
  size?: number;
  reach?: number;
  /** Two horizons that have become one: 1/f = two/(r − at)² + one/(r − at) + rest(r). */
  double?: { at: number; one: number; two: number; rest: (r: number) => number };
  /** Where the labels are drawn evenly, and how wide a tile is. */
  even?: number;
  cell?: number;
  /** So many tiles in each direction. */
  span?: number;
  /** The names of its tiles. */
  name: (t: Tile, r: number) => string;
  /** Radii whose lines are drawn. */
  grid?: readonly number[];
}

/** Steps of the table of the tortoise coordinate. */
const N = 6000;
const FAR = 1e5;
const GRID = [0.5, 1, 1.5, 2.5, 3, 4, 6, 8, 12, 20, 40];

export class Still extends Space<Walker> {
  readonly plan: Required<Omit<Plan, 'double'>> & Pick<Plan, 'double'>;
  /** The horizons, and the slope of f at each. */
  readonly horizons: number[] = [];
  private readonly slopes: number[] = [];
  private readonly signs: number[];
  readonly home: number;
  readonly tiles = new Map<string, Tile>();
  /** The slopes at the ends of each column and row of tiles. */
  private readonly ends = {
    u: new Map<number, [number, number]>(),
    v: new Map<number, [number, number]>(),
  };
  private readonly table = { rest: new Float64Array(N + 1), slope: new Float64Array(N + 1) };
  private readonly grain: number;
  private readonly lowest: number;
  private readonly top: number;
  private readonly soft: number;
  private readonly wide: number;
  private zero = 0;
  /** The tortoise coordinate at r = ∞, where it is finite. */
  readonly end: number;

  constructor(plan: Plan) {
    super();
    this.plan = {
      law: [0, 0, 0, 0], growth: 0, throat: 0, inner: 'singularity', outer: 'flat', size: 1, reach: 90,
      even: 0, cell: 0, span: 9, grid: GRID, ...plan,
    }; // prettier-ignore
    const { size, inner, outer, double } = this.plan;
    this.grain = 0.02 * size;
    this.top = Math.asinh(FAR);
    this.lowest = inner === 'through' ? -this.top : 0;
    this.find();
    const middles = [-5 * size, ...this.horizons, 0].map((h, i, all) => {
      const low = i === 0 ? (inner === 'through' ? h : 0) : h;
      const next = i < this.horizons.length ? all[i + 1] : 2 * Math.abs(h) + size;
      return (low + next) / 2;
    });
    this.signs = middles.slice(0, this.horizons.length + 1).map((r) => Math.sign(this.f(r)));
    this.tabulate();
    this.zero = this.F(inner === 'through' ? (double ? size : 0) : 1e-12);
    const last = this.radius(this.top);
    this.end = outer === 'flat' ? Infinity : this.F(last) - 1 / (this.plan.growth * last);
    const all = this.slopes.map(Math.abs).filter((k) => k > 0);
    this.soft = all.length ? Math.min(...all) : 0;
    this.wide = this.plan.cell || (this.soft ? 1 / this.soft : size);
    // Our part lies outside of the holes, and inside of the horizon of the ages.
    this.home = outer === 'ages' ? this.signs.lastIndexOf(1) : this.signs.length - 1;
    this.lay();
  }

  f(r: number): number {
    return lapse(around(r, this.plan.throat), this.plan.law, this.plan.growth);
  }
  slope(r: number): number {
    const s = around(r, this.plan.throat);
    return steepness(s, this.plan.law, this.plan.growth) * this.spread(r);
  }
  sphere(r: number): number {
    return around(r, this.plan.throat);
  }
  /** ds/dr. */
  protected spread(r: number): number {
    return this.plan.throat ? r / this.sphere(r) : Math.sign(r) || 1;
  }
  around = (m: Walker): number => this.sphere(m.r);

  /* ---------------------------------------------------------------- the tortoise coordinate F = ∫ dr/f */

  private radius = (y: number) => this.grain * Math.sinh(y);

  private find(): void {
    const { double, inner } = this.plan;
    if (double) {
      this.horizons.push(double.at);
      this.slopes.push(0);
      return;
    }
    const n = 24000;
    const low = inner === 'through' ? -this.top : 1e-9;
    const step = (this.top - low) / n;
    let was = this.f(this.radius(low));
    for (let i = 1; i <= n; i++) {
      const y = low + i * step;
      const now = this.f(this.radius(y));
      if (was * now < 0) {
        const up = Math.sign(now);
        const r = this.radius(inverse((x) => up * this.f(this.radius(x)), 0, y - step, y, 60));
        this.horizons.push(r);
        this.slopes.push(this.slope(r));
      }
      was = now;
    }
  }
  /** 1/f without its poles, which are integrated by hand. */
  private rest = (r: number): number => {
    const { double, size } = this.plan;
    if (double) return double.rest(r);
    const near = this.horizons.find((h) => Math.abs(r - h) < 2e-5 * size);
    if (near !== undefined)
      return (this.rest(near - 4e-5 * size) + this.rest(near + 4e-5 * size)) / 2;
    return this.horizons.reduce((sum, h, i) => sum - 1 / (this.slopes[i] * (r - h)), 1 / this.f(r));
  };
  private tabulate(): void {
    const { rest, slope } = this.table;
    const step = (this.top - this.lowest) / N;
    const g = (y: number) => this.rest(Math.abs(y) < 1e-9 ? 1e-9 : this.radius(y)) * this.grain * Math.cosh(y); // prettier-ignore
    slope[0] = g(this.lowest);
    for (let i = 1; i <= N; i++) {
      const y = this.lowest + i * step;
      slope[i] = g(y);
      rest[i] = rest[i - 1] + (step / 6) * (slope[i - 1] + 4 * g(y - step / 2) + slope[i]);
    }
  }
  F(r: number): number {
    const { rest, slope } = this.table;
    const step = (this.top - this.lowest) / N;
    const x = Math.min(N - 1e-9, Math.max(0, (Math.asinh(r / this.grain) - this.lowest) / step));
    const i = Math.floor(x);
    const t = x - i;
    const smooth =
      rest[i] * (2 * t ** 3 - 3 * t * t + 1) +
      rest[i + 1] * (3 * t * t - 2 * t ** 3) +
      step * (slope[i] * t * (1 - t) ** 2 + slope[i + 1] * t * t * (t - 1));
    const { double } = this.plan;
    if (double) {
      const d = r - double.at;
      return smooth - double.two / d + double.one * Math.log(Math.abs(d)) - this.zero;
    }
    return this.horizons.reduce(
      (sum, h, i) => sum + Math.log(Math.max(Math.abs(r - h), 1e-300)) / this.slopes[i],
      smooth - this.zero,
    );
  }

  /* ---------------------------------------------------------------- the tiles */

  /** The tile behind each edge of a tile, and the horizon between them. u grows over `up`, v over `vp`. */
  private next({
    kind,
    j,
  }: Pick<Tile, 'kind' | 'j'>): Partial<Record<Edge, { horizon: number; j: number; kind: Kind }>> {
    const to = (dj: number, time: Kind, space: Kind) => {
      const horizon = dj < 0 ? j - 1 : j;
      if (horizon < 0 || horizon >= this.horizons.length) return undefined;
      return { horizon, j: j + dj, kind: this.signs[j + dj] < 0 ? time : space };
    };
    // prettier-ignore
    switch (kind) {
      case 'R': return { up: to(-1, 'B', 'R'), vp: to(1, 'W', 'R'), um: to(1, 'B', 'R'), vm: to(-1, 'W', 'R') };
      case 'L': return { vp: to(-1, 'B', 'L'), up: to(1, 'W', 'L'), vm: to(1, 'B', 'L'), um: to(-1, 'W', 'L') };
      case 'B': return { up: to(-1, 'B', 'R'), vp: to(-1, 'B', 'L'), um: to(1, 'B', 'R'), vm: to(1, 'B', 'L') };
      case 'W': return { up: to(1, 'W', 'L'), vp: to(1, 'W', 'R'), um: to(-1, 'W', 'L'), vm: to(-1, 'W', 'R') };
    }
  }
  tile = (a: number, b: number): Tile | undefined => this.tiles.get(`${a},${b}`);

  private lay(): void {
    const { span } = this.plan;
    const note = (side: 'u' | 'v', i: number, end: 0 | 1, horizon: number) => {
      const both = this.ends[side].get(i) ?? [0, 0];
      both[end] = Math.abs(this.slopes[horizon]) || both[end];
      this.ends[side].set(i, both);
    };
    const todo: Tile[] = [{ a: 0, b: 0, j: this.home, kind: 'R' }];
    for (let t = todo.shift(); t; t = todo.shift()) {
      const { a, b } = t;
      if (this.tile(a, b) || Math.abs(a) > span || Math.abs(b) > span) continue;
      this.tiles.set(`${a},${b}`, t);
      const next = this.next(t);
      for (const [edge, side, da, db] of EDGES) {
        const to = next[edge];
        if (!to) continue;
        note(side, side === 'u' ? a : b, da + db > 0 ? 1 : 0, to.horizon);
        todo.push({ a: a + da, b: b + db, j: to.j, kind: to.kind });
      }
    }
  }

  /** A label, from −∞ to ∞, as a place between 0 and 1: even in the middle, and smooth across the horizons at its ends. */
  private squeeze(x: number, ends: readonly [number, number] = [0, 0]): number {
    const { even, outer, growth } = this.plan;
    // Without horizons and with a wall the diagram is a strip that goes on for ever.
    if (outer === 'wall' && !this.horizons.length && growth) return 0.5 + x / (2 * this.end);
    const s = x / 2;
    const k = (s < 0 ? ends[0] : ends[1]) || this.soft;
    // Even in the middle, and then as the exponential by which light nears a horizon: with no kink between them.
    const tail = k ? Math.expm1(Math.min(k * Math.abs(s), 600)) * Math.exp(-k * even) : 0;
    const h =
      even || !k
        ? s + (Math.sign(s) * tail) / (k || 1)
        : (Math.sign(s) *
            (1 - Math.exp(-2 * k * Math.abs(s))) *
            Math.exp(Math.min(k * Math.abs(s), 600))) /
          (2 * k);
    return 0.5 + Math.atan(h / this.wide) / Math.PI;
  }
  private stretch = (y: number, ends?: readonly [number, number]): number =>
    inverse((x) => this.squeeze(x, ends), y, -4e3, 4e3);
  get strip(): boolean {
    return this.plan.outer === 'wall' && !this.horizons.length;
  }
  private put2(a: number, b: number, u: number, v: number): Vec2 {
    return place(a + this.squeeze(u, this.ends.u.get(a)), b + this.squeeze(v, this.ends.v.get(b)));
  }
  /** The labels at a radius, and at x along it. */
  private labels(kind: Kind, F: number, x: number): Vec2 {
    if (kind === 'R') return [x - F, x + F];
    if (kind === 'L') return [x + F, x - F];
    return kind === 'B' ? [F - x, F + x] : [-F - x, x - F];
  }
  /** The other label of somebody of whom one is known. */
  private match(m: Walker, known: 'u' | 'v'): void {
    // Within the step that goes through a centre r is below 0, and F is odd.
    const F = m.r < 0 && this.plan.inner === 'centre' ? -this.F(-m.r) : this.F(m.r);
    const sum = m.kind === 'B' ? 2 * F : -2 * F;
    const way = m.kind === 'R' ? 2 * F : -2 * F;
    if (m.kind === 'B' || m.kind === 'W') {
      if (known === 'v') m.u = sum - m.v;
      else m.v = sum - m.u;
    } else if (known === 'v') m.u = m.v - way;
    else m.v = m.u + way;
  }
  /** The radii of a tile. */
  limits = (j: number): Vec2 => [
    j ? this.horizons[j - 1] : this.plan.inner === 'through' ? -FAR * this.grain : 0,
    j < this.horizons.length ? this.horizons[j] : FAR * this.grain,
  ];

  at = (m: Walker): Vec2 => this.put2(m.a, m.b, m.u, m.v);

  put([X, T]: Vec2): Walker | null {
    const [U, V] = [(T - X) / 2, (T + X) / 2];
    const [a, b] = this.strip ? [0, 0] : [Math.floor(U), Math.floor(V)];
    const t = this.tile(a, b);
    if (!t) return null;
    const u = this.stretch(U - a, this.ends.u.get(a));
    const v = this.stretch(V - b, this.ends.v.get(b));
    const { size, inner, reach } = this.plan;
    const F = { R: (v - u) / 2, L: (u - v) / 2, B: (u + v) / 2, W: -(u + v) / 2 }[t.kind];
    const up = this.signs[t.j];
    const [low, high] = this.limits(t.j);
    const e = 1e-12 * size;
    const [first, last] = [low + e, high - e].map((r) => up * this.F(r));
    if (up * F < first - 1e-9 || up * F > last + 1e-9) return null;
    const r = inverse((x) => up * this.F(x), up * F, low, high, 80);
    if ((inner === 'singularity' && r < 0.03 * size) || this.sphere(r) > reach) return null;
    const f = this.f(r);
    // Where r is time nobody rests. They move to the side on which they stand, and not to the crossing of the horizons.
    const E = f > 0 ? 0 : (v < u ? -0.3 : 0.3) * Math.sqrt(-f);
    const m: Walker = { ...t, r, u, v, E, p: 0, n: [1, 0, 0], J: [0, 0, 0], clock: 0 };
    this.settle(m);
    return m;
  }

  /** The energy that goes with a speed, or where r is time the speed that goes with an energy. */
  private settle(m: Walker): void {
    const s = this.sphere(m.r);
    const f = this.f(m.r);
    const N = 1 + dot(m.J, m.J) / (s * s);
    if (f > 0) m.E = (m.kind === 'L' ? -1 : 1) * Math.sqrt(m.p * m.p + f * N);
    else m.p = (m.kind === 'W' ? 1 : -1) * Math.sqrt(m.E * m.E - f * N);
  }

  save = (m: Walker): number[] => {
    const time = m.kind === 'R' || m.kind === 'L' ? (m.u + m.v) / 2 : (m.v - m.u) / 2;
    return [m.a, m.b, m.r, time, m.E, m.p, ...m.n, ...m.J];
  };
  load(list: readonly number[]): Walker {
    const [a, b, r, time, E, p] = list;
    const t = this.tile(Math.round(a), Math.round(b)) ?? this.tile(0, 0)!;
    const { size, inner, reach } = this.plan;
    const [low, high] = this.limits(t.j);
    const e = 1e-6 * size;
    const least = inner === 'singularity' ? 0.03 * size : inner === 'centre' ? 1e-4 * size : -reach;
    const radius = Math.min(high - e, reach, Math.max(low + e, least, r));
    const [u, v] = this.labels(t.kind, this.F(radius), time);
    const speed = (x: number) => Math.min(1e3, Math.max(-1e3, x));
    const m: Walker = {
      ...t,
      r: radius,
      u,
      v,
      E: speed(E),
      p: speed(p),
      ...headed(list, this.sphere(radius)),
      clock: 0,
    };
    this.settle(m);
    return m;
  }

  where = (m: Walker): string => this.plan.name(m, m.r);

  /* ---------------------------------------------------------------- moving, of bodies (mass 1) and light (mass 0) */

  /** One step of Runge and Kutta of (r, p) and of one label, the one that is finite here; gives the angle per J. */
  private step(m: Walker, h: number, mass: number, l2: number): number {
    const v = Math.abs(m.E - m.p) >= Math.abs(m.E + m.p);
    const rate = (r: number, p: number): Vec4 => {
      const s = this.sphere(r);
      const N = mass + l2 / (s * s);
      const force = -0.5 * this.slope(r) * N + (this.f(r) * this.spread(r) * l2) / (s * s * s);
      return [p, force, N / Math.max(Math.abs(v ? m.E - p : m.E + p), 1e-12), 1 / (s * s)];
    };
    const A = rate(m.r, m.p);
    const B = rate(m.r + (h / 2) * A[0], m.p + (h / 2) * A[1]);
    const C = rate(m.r + (h / 2) * B[0], m.p + (h / 2) * B[1]);
    const D = rate(m.r + h * C[0], m.p + h * C[1]);
    const sum = (i: 0 | 1 | 2 | 3) => (h / 6) * (A[i] + 2 * B[i] + 2 * C[i] + D[i]);
    const was = m.r;
    m.r += sum(0);
    m.p += sum(1);
    if (v) m.v += sum(2);
    else m.u += sum(2);
    const passed = this.horizons.some((x) => (x - was) * (x - m.r) <= 0 && was !== x);
    if (passed) {
      const way = Math.sign(h);
      const next = this.next(m)[`${v ? 'u' : 'v'}${way > 0 ? 'p' : 'm'}`];
      if (v) m.a += way;
      else m.b += way;
      if (next) [m.j, m.kind] = [next.j, next.kind];
    }
    this.match(m, v ? 'v' : 'u');
    return sum(3);
  }

  go(m: Walker, time: number, engine?: Engine): void {
    const { size, inner, reach } = this.plan;
    for (let left = time, n = 0; left > 1e-16 && !m.end && n < 20000; n++) {
      const s = this.sphere(m.r);
      const l2 = dot(m.J, m.J);
      const a = engine?.(m);
      const pull = a ? Math.hypot(...a) : 0;
      const speed = 1 + Math.abs(m.p) + Math.sqrt(l2) / Math.max(s, 1e-9);
      // No step is long for the space, for the engine, or for the labels where two horizons cross.
      const label = Math.max(Math.abs(m.E - m.p), Math.abs(m.E + m.p));
      const force = 0.5 * Math.abs(this.slope(m.r)) * (1 + l2 / (s * s)) + pull;
      const room = s + (inner === 'centre' ? 0.4 * size : 0);
      const h = Math.min(
        left,
        (0.02 * room) / speed,
        0.05 * size,
        0.08 / (pull + 1e-9),
        // Who hardly moves where two horizons cross stays there for a moment as short as their speed is small.
        Math.max(1e-15, (0.12 * label) / (force + 1e-9)),
      );
      left -= h;
      // Half of the push before the step and half after it, so that an engine that hovers does not drift.
      if (a) push(m, a, h / 2, s);
      const moved = dot(m.J, m.J);
      const angle = this.step(m, h, 1, moved) * Math.sqrt(moved);
      if (moved) m.n = unit(turned(m.n, unit(m.J), angle));
      if (m.r < 0 && inner === 'centre') {
        // Through the centre, and up again on the other side.
        [m.r, m.p] = [-m.r, -m.p];
        m.n = plus([0, 0, 0], m.n, -1);
        [m.u, m.v] = [m.v, m.u];
      }
      if (a) push(m, a, h / 2, this.sphere(m.r));
      this.keep(m);
      m.clock += h;
      if (!this.tile(m.a, m.b)) m.end = 'late';
      else if (inner === 'singularity' && m.r < 0.02 * size) m.end = 'singularity';
      else if (this.sphere(m.r) > reach) m.end = 'far';
    }
  }
  /** A free fall keeps E: so p follows it, except where somebody turns round. */
  private keep(m: Walker): void {
    const s = this.sphere(m.r);
    const f = this.f(m.r);
    const N = 1 + dot(m.J, m.J) / (s * s);
    const D = m.E * m.E - f * N;
    if (f < 0) m.p = (m.kind === 'W' ? 1 : -1) * Math.sqrt(D);
    else if (Math.abs(m.p) > 0.03 && D > 0) m.p = Math.sign(m.p) * Math.sqrt(D);
    else if (f > 0.02 && Math.abs(m.E) > 1e-6) m.E = Math.sign(m.E) * Math.sqrt(m.p * m.p + f * N);
  }

  override ahead(m: Walker): Vec3 {
    const { inner, outer } = this.plan;
    return inner === 'centre' && outer !== 'wall' ? [-1, 0, 0] : super.ahead(m);
  }
  boost = (m: Walker, chi: number): void => {
    boost(m, chi);
    this.settle(m);
  };
  override circle(m: Walker): boolean {
    const [f, s] = [this.f(m.r), this.sphere(m.r)];
    const v2 = circling(f, this.slope(m.r), s, this.spread(m.r));
    if (!(f > 0 && v2 > 0 && v2 < 400)) return false;
    orbit(m, Math.sqrt(v2), s);
    this.settle(m);
    return true;
  }
  weight = (m: Walker): number => {
    const f = this.f(m.r);
    return f > 0 ? Math.abs(this.slope(m.r)) / (2 * Math.sqrt(f)) : Infinity;
  };
  protected override heavy = (m: Walker): number => Math.sign(this.slope(m.r));

  /** The same rays as in light.ts, followed with their labels. */
  look(m: Walker, psi: number, trail?: Trail): Ray {
    const s0 = this.sphere(m.r);
    const { E, p } = upright(m, s0);
    const c = -Math.cos(psi);
    const l = s0 * Math.abs(Math.sin(psi));
    const k: Walker = { ...m, E: E + c * p, p: p + c * E };
    const { size, inner, outer } = this.plan;
    const ages = (this.horizons.at(-1) ?? size) * 50;
    const far = Math.max(outer === 'flat' ? 150 * size : ages, 3 * s0);
    let angle = 0;
    trail?.(k.r, 0, this.at(k), k.E, k.p);
    for (let i = 0; i < 4000; i++) {
      const s = this.sphere(k.r);
      const turn = l > 1e-12 ? (0.06 * s * s) / l : 1e9;
      const label = Math.max(Math.abs(k.E - k.p), Math.abs(k.E + k.p));
      const force = 0.5 * l * l * Math.abs(this.slope(k.r) / (s * s) - (2 * this.f(k.r) * this.spread(k.r)) / s ** 3); // prettier-ignore
      const h = Math.min(turn, (0.08 * s + 1e-4 * size) / Math.max(Math.abs(k.p), 1e-9), (0.15 * label) / (force + 1e-9)); // prettier-ignore
      const was = { ...k };
      let turned = this.step(k, -h, 0, l * l);
      // Nothing turns where r is time: who seems to was behind a horizon and back, and goes there in shorter steps.
      for (let part = h / 4; k.p * was.p < 0 && this.f(k.r) < 0 && part > 1e-12; part /= 4) {
        Object.assign(k, was);
        turned = this.step(k, -part, 0, l * l);
      }
      angle -= turned * l;
      if (k.r < 0 && inner === 'centre') {
        [k.r, k.p] = [-k.r, -k.p];
        angle += Math.PI;
        [k.u, k.v] = [k.v, k.u];
      }
      if (!this.tile(k.a, k.b)) break;
      trail?.(k.r, angle, this.at(k), k.E, k.p);
      const ray = { E: k.E, angle };
      if (Math.abs(k.r) > far && k.p * k.r < 0) {
        const rest = Math.atan2(l, Math.abs(k.r * k.p));
        // In the distant ages r is time, and E belongs to a direction: who is at rest there sends with this.
        const sent =
          this.plan.growth > 0 ? Math.hypot(k.E, Math.sqrt(this.plan.growth) * l) : undefined;
        return {
          sent,
          ...ray,
          fate: 'sky',
          world: worldAt(k.a, k.b, k.r < 0),
          angle: angle + rest,
        };
      }
      if (inner === 'singularity' && k.r < 0.004 * size)
        return { ...ray, fate: 'singularity', world: 0 };
    }
    return { fate: 'unknown', world: 0, E: k.E, angle };
  }

  /* ---------------------------------------------------------------- the drawing */

  /** For a place V of a tile, the values of U that belong to it. */
  private row(t: Tile, V: number): Vec3 {
    const v = this.stretch(V - t.b, this.ends.v.get(t.b));
    const [low, high] = [
      t.j === 0 && this.plan.inner !== 'through' ? 0 : Infinity,
      t.j === this.horizons.length ? this.end : Infinity,
    ];
    const at = (F: number, otherwise: number) => {
      if (!Number.isFinite(F)) return otherwise;
      const u = { R: v - 2 * F, L: v + 2 * F, B: 2 * F - v, W: -2 * F - v }[t.kind];
      return t.a + this.squeeze(u, this.ends.u.get(t.a));
    };
    // On which side of the tile r is least, and where it is greatest.
    const upper = t.kind === 'R' || t.kind === 'B' ? low : high;
    const lower = t.kind === 'R' || t.kind === 'B' ? high : low;
    return [V, at(lower, t.a), at(upper, t.a + 1)];
  }
  /** A line of one radius through a tile. */
  private along(t: Tile, F: number): Vec2[] {
    return Array.from({ length: 121 }, (_, i) => {
      const x = 0.6 * this.wide * Math.sinh((i / 60 - 1) * 9);
      return this.put2(t.a, t.b, ...this.labels(t.kind, F, x));
    });
  }

  draw(): Drawing {
    const { size, inner, outer, grid, law, throat } = this.plan;
    const bands: Band[] = [];
    const lines: Line[] = [];
    const words: Word[] = [];
    const scale = this.horizons.length || law[0] ? 1 : size;
    for (const t of this.tiles.values()) {
      const { a, b, kind, j } = t;
      const corner = (u: number, v: number) => place(a + u, b + v);
      const space = kind === 'R' || kind === 'L';
      const last = j === this.horizons.length;
      const tone = space ? worldAt(a, b, false) : last && outer === 'ages' ? 'ages' : kind === 'B' ? 'black' : 'white'; // prettier-ignore
      const rows = Array.from({ length: 65 }, (_, i) =>
        this.row(t, b + 1e-6 + (i / 64) * (1 - 2e-6)),
      );
      if (!this.strip) bands.push({ tone, rows });
      const edges: Record<Edge, [Vec2, Vec2]> = {
        up: [corner(1, 0), corner(1, 1)],
        vp: [corner(0, 1), corner(1, 1)],
        um: [corner(0, 0), corner(0, 1)],
        vm: [corner(0, 0), corner(1, 0)],
      };
      const next = this.next(t);
      // Each horizon is drawn by the tile below it.
      for (const e of ['up', 'vp'] as const)
        if (next[e]) lines.push({ kind: 'horizon', points: edges[e] });
      for (const e of ['um', 'vm'] as const)
        if (next[e] && !this.tile(a - Number(e === 'um'), b - Number(e === 'vm')))
          lines.push({ kind: 'horizon', points: edges[e] });
      if (j === 0 && inner !== 'through')
        lines.push({
          kind: inner === 'centre' ? 'centre' : 'singularity',
          points: this.along(t, 0),
        });
      const open = [
        ...(last ? [[outer, this.end] as const] : []),
        ...(j === 0 && inner === 'through' ? [['flat', Infinity] as const] : []),
      ];
      open.forEach(([what, F], i) => {
        if (what !== 'flat') return lines.push({ kind: what, points: this.along(t, F) });
        // Infinity is two edges of light: on the side where r is greatest, or least.
        const right = (kind === 'R') === (i === 0 && last);
        const way = right ? [corner(0, 0), corner(0, 1), corner(1, 1)] : [corner(0, 0), corner(1, 0), corner(1, 1)]; // prettier-ignore
        return lines.push({ kind: 'infinity', points: way });
      });
      const [low, high] = this.limits(j);
      for (const q of grid)
        for (const r of throat || inner === 'through' ? [q * scale, -q * scale] : [q * scale])
          if (r > low + 0.02 && r < high - 0.02 && !this.strip)
            lines.push({ kind: 'grid', points: this.along(t, this.F(r)) });
      const [west, east] = [
        Math.min(...rows.map(([V, , high]) => V - high)),
        Math.max(...rows.map(([V, low]) => V - low)),
      ];
      const [V, first, second] = rows[32];
      const T = space ? a + b + 1 : V + (first + second) / 2;
      words.push({ text: this.plan.name(t, size), at: [(west + east) / 2, T], wide: east - west });
    }
    if (this.strip) return this.ribbon();
    return { bands, lines, words, box: frame(lines), endless: this.tiles.size > 6 }; // prettier-ignore
  }
  private ribbon(): Drawing {
    const high = 60;
    const up = (x: number): Vec2[] => [[x, -high], [x, high]]; // prettier-ignore
    const across = Array.from({ length: high }, (_, i): Line => ({ kind: 'grid', points: [[0, 2 * i - high], [1, 2 * i - high]] })); // prettier-ignore
    return {
      bands: [{ tone: 0, rows: [[-high, -high - 1, -high], [high, high - 1, high]] }], // prettier-ignore
      lines: [
        ...[1, 2, 4, 9].map((k): Line => ({ kind: 'grid', points: up(this.F(k * 2) / this.end) })),
        ...across,
        { kind: 'centre', points: up(0) },
        { kind: 'wall', points: up(1) },
      ],
      words: [],
      box: [0, 1, 0, 2],
      endless: true,
    };
  }
}
