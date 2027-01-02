/**
 * Spaces into which light falls, or whose mass is carried off: −F dv² + 2 dv dr + r² dΩ² (Vaidya 1951), where
 * F = 1 − 2m r²/(r³ + 2m core²) and the mass m changes with the time v of light that falls in. With a core there is no
 * singularity (Hayward gr-qc/0506126). Before any light falls, space is flat.
 */
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import { dot, headed, orbit, plus, push, turned, unit, upright } from './motion';
import {
  circling,
  frame,
  place,
  Space,
  Stretch,
  type Band,
  type Drawing,
  type Engine,
  type Line,
  type Ray,
  type Trail,
  type Traveller,
  type Word,
} from './space';

export interface Story {
  /** The mass and its rate. Before v = 0 there is none. */
  mass: (v: number) => number;
  gain: (v: number) => number;
  /** The moments at which the rate changes all at once, in order. */
  turns: readonly number[];
  core?: number;
  /** When the mass has gone again: then there is a new centre. */
  closes?: number;
  /** The first moment of the singularity is bare, and the growth goes on until then. */
  bare?: number;
  /** The last v of the map, and how the epochs are spread over it, once the name of the last ray is known. */
  last: number;
  knots: (horizon: number) => Vec2[];
  reach?: number;
  grid?: readonly number[];
}
/** One who travels here, by their v, its rate and the name of the light that leaves with them. */
export interface Faller extends Traveller {
  v: number;
  k: number;
  U: number;
}
/** A ray on its way out from the centre: its radius at every moment of the grid, and -1 where there is none. */
interface Beam {
  name: number;
  r: Float32Array;
}

const STEPS = 1400;
const FIRST = -40;
/** In the diagram the one bare moment of a singularity is stretched into a line of this length. */
const SPRAY = 0.17;
const GRID = [1, 2, 3, 5, 8, 12, 20, 40];

export class Falling extends Space<Faller> {
  protected readonly core: number;
  protected readonly reach: number;
  /** The name of the last light that escapes for ever; of the first that meets a singularity, if there is no hole. */
  protected horizon = 0;
  protected hides = false;
  protected stretch!: Stretch;
  private beams: Beam[] = [];
  private later: Beam[] = [];
  private spray: Beam[] = [];

  constructor(protected readonly story: Story) {
    super();
    this.core = story.core ?? 0;
    this.reach = story.reach ?? 120;
    this.prepare();
    this.stretch = new Stretch(story.knots(this.horizon));
  }

  /** Whether there is a core in place of a singularity. */
  get smooth(): boolean {
    return this.core > 0;
  }

  F(v: number, r: number): number {
    const m = this.story.mass(v);
    return m ? 1 - (2 * m * r * r) / Math.max(r ** 3 + 2 * m * this.core ** 2, 1e-12) : 1;
  }
  /** F and its slopes in r and in v. */
  slopes(v: number, r: number): Vec3 {
    const [m, rate] = [this.story.mass(v), this.story.gain(v)];
    if (!m && !rate) return [1, 0, 0];
    const c = Math.max(r ** 3 + 2 * m * this.core ** 2, 1e-12);
    const r2 = r * r;
    return [1 - (2 * m * r2) / c, (-2 * m * r * (2 * c - 3 * r2 * r)) / (c * c), (-2 * r2 * r2 * r * rate) / (c * c)]; // prettier-ignore
  }

  /* ---------------------------------------------------------------- names for the light that goes out */

  private moment = (j: number) => FIRST + ((this.story.last - FIRST) * j) / STEPS;

  /** Half a step of light on its way out: dr/dv = F/2. */
  private climb(r: number, v: number, h: number): number {
    const a = this.F(v, Math.max(r, 1e-6)) / 2;
    return r + (h * this.F(v + h / 2, Math.max(r + (h * a) / 2, 1e-6))) / 2;
  }
  /** Follows light from (r, v), forwards, until it falls back or the map ends. */
  private follow(r: Float32Array, x: number, v: number, parts = 8): void {
    for (let j = Math.ceil((v - FIRST) / (this.moment(1) - FIRST) - 1e-6); j <= STEPS; j++) {
      const h = (this.moment(j) - v) / parts;
      for (let i = 0; i < parts && x >= 0 && h > 0; i++) {
        x = this.climb(x, v, h);
        v += h;
        if (x < 1e-4 && !this.core && this.story.mass(v)) x = -1;
      }
      v = this.moment(j);
      r[j] = x;
      if (x < 0) return;
    }
  }
  /** The light that leaves the centre at a moment. */
  private shoot = (name: number): Beam => {
    const r = new Float32Array(STEPS + 1).fill(-1);
    this.follow(r, 0, name);
    return { name, r };
  };

  protected prepare(): void {
    const { closes, bare, last } = this.story;
    const escapes = (u: number) => this.shoot(u).r[STEPS] > 0;
    let [out, back] = [FIRST, -1e-9];
    this.hides = !this.core && !escapes(back);
    for (let i = 0; i < 46 && this.hides; i++) {
      const u = (out + back) / 2;
      if (escapes(u)) out = u;
      else back = u;
    }
    this.horizon = this.hides ? out : 0;
    const names = Array.from({ length: 161 }, (_, i) => this.horizon + (FIRST - this.horizon) * Math.exp(-i / 9)); // prettier-ignore
    if (this.hides)
      for (let i = 160; i >= 0; i--) names.push(this.horizon * (1 - Math.exp(-i / 9)));
    if (this.core) for (let i = 0; i <= 900; i++) names.push((last * i) / 900);
    this.beams = this.closer([...new Set(names)].sort((x, y) => x - y).map(this.shoot), 700);
    if (bare) this.spray = this.fan(bare);
    if (closes) {
      const after = Array.from(
        { length: 241 },
        (_, i) => closes + (last - closes) * (i / 240) ** 2,
      );
      this.later = this.closer(after.map(this.shoot), 200);
    }
  }
  /** More rays where neighbours drift apart. */
  private closer(list: Beam[], most: number): Beam[] {
    const wide = (a: Beam, b: Beam) => {
      for (let j = 0; j <= STEPS; j += 7) {
        const [x, y] = [a.r[j], b.r[j]];
        if (x > 0 && y > 0 && x - y > 0.35 + 0.12 * x) return true;
        if (x > 0.5 && y <= 0 && this.moment(j) > b.name) return true;
      }
      return false;
    };
    for (let pass = 0, room = most; pass < 14; pass++) {
      const next = list.flatMap((b, i): Beam[] => {
        const a = list[i - 1];
        if (!a || room <= 0 || b.name - a.name < 1e-11 * (1 + Math.abs(a.name)) || !wide(a, b)) return [b]; // prettier-ignore
        room--;
        return [this.shoot((a.name + b.name) / 2), b];
      });
      if (next.length === list.length) break;
      list = next;
    }
    return list;
  }
  /**
   * From the bare moment of a singularity a whole fan of rays leaves at once. They are named from 0 to 1, by their radius
   * when the growth ends, or by the moment at which they fall back.
   */
  private fan(end: number): Beam[] {
    const edge = this.beams.at(-1)!.r[Math.round((end - FIRST) / (this.moment(1) - FIRST))];
    const through = (r: number, v: number, name: number): Beam => {
      const beam = { name, r: new Float32Array(STEPS + 1).fill(-1) };
      this.follow(beam.r, r, v);
      let [x, now] = [r, v];
      for (
        let j = Math.floor((v - FIRST) / (this.moment(1) - FIRST) + 1e-6);
        this.moment(j) > 1e-9;
        j--
      ) {
        const h = (this.moment(j) - now) / 24;
        for (let i = 0; i < 24; i++) {
          x = Math.max(this.climb(x, now, h), 0);
          now += h;
        }
        beam.r[j] = x;
      }
      return beam;
    };
    return [
      ...Array.from({ length: 151 }, (_, i) => through(edge * (1 - i / 150) + 2e-4, end, (0.7 * i) / 150)), // prettier-ignore
      ...Array.from({ length: 79 }, (_, i) => through(2e-4, end * (1 - (i + 1) / 80), 0.7 + (0.3 * (i + 1)) / 80)), // prettier-ignore
    ];
  }

  /** The place in the diagram, U and V. */
  protected labels(v: number, r: number): Vec2 {
    const { stretch, story, horizon } = this;
    const V = stretch.at(v);
    if (v <= 0) return [stretch.at(v - 2 * r), V];
    const x = Math.min(STEPS - 1.001, (v - FIRST) / (this.moment(1) - FIRST));
    const j = Math.floor(x);
    const t = x - j;
    const at = (b: Beam) =>
      b.r[j] < 0 ? -1 : b.r[j + 1] < 0 ? b.r[j] * (1 - t) : b.r[j] * (1 - t) + b.r[j + 1] * t;
    const name = (list: Beam[]) => {
      const first = at(list[0]);
      if (r >= first) return list[0].name - 2 * (r - first);
      let [low, high] = [0, list.length - 1];
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (at(list[middle]) > r) low = middle;
        else high = middle;
      }
      const [a, b] = [at(list[low]), Math.max(0, at(list[high]))];
      const share = (a - r) / Math.max(a - b, 1e-12);
      return list[low].name + (list[high].name - list[low].name) * share;
    };
    if (story.closes && v > story.closes && r < at(this.later[0]))
      return [stretch.at(horizon) + stretch.at(name(this.later)) - stretch.at(story.closes), V];
    if (this.spray.length && r < at(this.beams.at(-1)!))
      return [stretch.at(horizon) + SPRAY * Math.min(1, Math.max(0, name(this.spray))), V];
    return [stretch.at(name(this.beams)), V];
  }

  /* ---------------------------------------------------------------- the traveller */

  /** On every path the name of the light that goes out can only grow: where rays lie closer than numbers can tell, this decides. */
  at = (m: Faller): Vec2 => {
    const [U, V] = this.labels(m.v, m.r);
    m.U = Math.max(U, m.U);
    return place(m.U, V);
  };
  around = (m: Faller): number => m.r;

  private settle(m: Faller): void {
    const F = this.F(m.v, m.r);
    const N = 1 + dot(m.J, m.J) / (m.r * m.r);
    m.E = (F * m.k * m.k + N) / (2 * m.k);
    m.p = F * m.k - m.E;
  }
  private still(v: number, r: number): Faller {
    const F = this.F(v, r);
    const k = 1 / Math.sqrt(Math.abs(F) + 1e-9);
    const m: Faller = { v, r, k, U: 0, E: 1, p: 0, n: [1, 0, 0], J: [0, 0, 0], clock: 0 };
    this.settle(m);
    return m;
  }
  put([X, T]: Vec2): Faller | null {
    const [U, V] = [(T - X) / 2, (T + X) / 2];
    if (V < 0.01 || V > 0.985 || U < 0) return null;
    const v = this.stretch.back(V);
    if (v > this.story.last - 2) return null;
    // U falls as r grows.
    const r = Math.max(0.05, this.surface(v) * 1.002);
    const least = this.labels(v, r)[0];
    if (U > least + 1e-9) return null;
    let [low, high] = [r, 400];
    for (let i = 0; i < 50; i++) {
      const middle = (low + high) / 2;
      if (this.labels(v, middle)[0] > U) low = middle;
      else high = middle;
    }
    const found = (low + high) / 2;
    return found > this.reach || this.inside(v, found) ? null : this.still(v, found);
  }
  save = (m: Faller): number[] => [0, 0, m.r, m.v, m.k, 0, ...m.n, ...m.J];
  load(list: readonly number[]): Faller {
    const [, , r, v, k] = list;
    const when = Math.min(this.story.last - 2, Math.max(FIRST, v));
    const radius = Math.min(this.reach, Math.max(0.05, this.surface(when) * 1.002, r));
    const m = this.still(when, radius);
    Object.assign(m, headed(list, radius));
    if (k > 1e-6) m.k = Math.min(1e6, k);
    this.settle(m);
    return m;
  }

  where(m: Faller): string {
    const { closes } = this.story;
    if (this.F(m.v, m.r) < 0) return this.core ? 'Light is trapped here' : 'Black hole';
    if (m.v < 0) return 'Flat space, before the light falls in';
    if (closes && m.v > closes) return 'After the hole';
    return this.hides && m.U > this.stretch.at(this.horizon)
      ? 'Past the horizon already'
      : 'Outside';
  }

  /** Inside of a star there is no view. */
  protected inside(_v: number, _r: number): boolean {
    return false;
  }
  protected surface(_v: number): number {
    return 0;
  }

  /** The rates of (r, v, k, E), of the angle per J and of the light picked up, for mass 1 or 0. */
  private rate = (s: Vec4, l2: number): readonly number[] => {
    const r = Math.max(s[0], 1e-5);
    const [F, Fr, Fv] = this.slopes(s[1], r);
    const k2 = s[2] * s[2];
    return [F * s[2] - s[3], s[2], -0.5 * Fr * k2 + l2 / (r * r * r), 0.5 * Fv * k2, 1 / (r * r)];
  };
  private step(s: Vec4, h: number, l2: number): readonly number[] {
    const on = (k: readonly number[], t: number): Vec4 => [
      s[0] + t * k[0], s[1] + t * k[1], s[2] + t * k[2], s[3] + t * k[3],
    ]; // prettier-ignore
    const A = this.rate(s, l2);
    const B = this.rate(on(A, h / 2), l2);
    const C = this.rate(on(B, h / 2), l2);
    const D = this.rate(on(C, h), l2);
    return A.map((x, i) => (h / 6) * (x + 2 * B[i] + 2 * C[i] + D[i]));
  }

  go(m: Faller, time: number, engine?: Engine): void {
    for (let left = time, n = 0; left > 1e-16 && !m.end && n < 20000; n++) {
      const a = engine?.(m);
      const pull = a ? Math.hypot(...a) : 0;
      const [, Fr, Fv] = this.slopes(m.v, m.r);
      const h = Math.min(
        left,
        (0.015 * (m.r + 0.05)) / (0.3 + Math.abs(m.p)),
        0.05,
        0.08 / (pull + 1e-9),
        // Where light is trapped, or the mass goes fast, k and E change by factors.
        0.06 / (m.k * (Math.abs(Fr) + Math.abs(Fv)) + 1e-9),
      );
      left -= h;
      const half = () => {
        if (!a) return;
        push(m, a, h / 2, m.r);
        m.k = (1 + dot(m.J, m.J) / (m.r * m.r)) / Math.max(m.E - m.p, 1e-9);
      };
      half();
      const l2 = dot(m.J, m.J);
      const d = this.step([m.r, m.v, m.k, m.E], h, l2);
      m.r += d[0];
      m.v += d[1];
      m.k = Math.max(1e-9, m.k + d[2]);
      if (m.r < 0) {
        // Through a smooth centre: what fell in goes out.
        m.r = -m.r;
        m.n = plus([0, 0, 0], m.n, -1);
        m.J = [0, 0, 0];
        m.k = 1 / (this.F(m.v, m.r) * m.k) || 1 / m.k;
      } else if (l2) m.n = unit(turned(m.n, unit(m.J), d[4] * Math.sqrt(l2)));
      this.settle(m);
      half();
      this.settle(m);
      m.clock += h;
      if (!this.core && m.r < 0.02 && this.story.mass(m.v)) m.end = 'singularity';
      else if (m.v > this.story.last - 1) m.end = 'late';
      else if (m.r > this.reach) m.end = 'far';
      else if (this.inside(m.v, m.r)) m.end = 'star';
    }
  }
  boost = (m: Faller, chi: number): void => {
    m.k *= Math.exp(chi);
    this.settle(m);
  };
  /** As if the mass stayed what it is. */
  override circle(m: Faller): boolean {
    const [F, Fr] = this.slopes(m.v, m.r);
    const v2 = circling(F, Fr, m.r, 1);
    if (!(F > 0 && v2 > 0 && v2 < 400)) return false;
    orbit(m, Math.sqrt(v2), m.r);
    m.k = Math.sqrt((1 + v2) / F);
    this.settle(m);
    return true;
  }
  protected override heavy(m: Faller): number {
    return Math.sign(this.slopes(m.v, m.r)[1]);
  }
  weight = (m: Faller): number => {
    const [F, Fr] = this.slopes(m.v, m.r);
    return F > 0 ? Math.abs(Fr) / (2 * Math.sqrt(F)) : Infinity;
  };

  /** Where a ray meets the star, if it does, between two of its places. */
  protected meets(_from: Vec4, _to: Vec4): { share: number; E: number } | null {
    return null;
  }

  look(m: Faller, psi: number, trail?: Trail): Ray {
    const { w, E, p } = upright(m, m.r);
    const c = -Math.cos(psi);
    const l = m.r * Math.abs(Math.sin(psi));
    const { mass, gain, turns, bare } = this.story;
    let s: Vec4 = [m.r, m.v, (m.k / w) * (1 + c), E + c * p];
    let [angle, glow, told] = [0, 0, 0];
    const far = Math.max(150, 3 * m.r);
    // Backwards the name of the light can only fall.
    let most = m.U || 9;
    const tell = (r: number, v: number, turn = angle, p = this.F(v, r) * s[2] - s[3]) => {
      if (!trail) return;
      const [U, V] = this.labels(v, r);
      most = Math.min(most, U);
      trail(r, turn, place(most, V), s[3], p);
    };
    const end = (fate: Ray['fate'], turn: number, E = s[3]): Ray => ({ fate, world: 0, angle: turn, E, glow }); // prettier-ignore
    tell(s[0], s[1]);
    for (let i = 0; i < 900; i++) {
      const [r, v, k] = s;
      const speed = Math.abs(this.F(v, r) * k - s[3]);
      const rate = Math.abs(gain(v));
      // The mass changes little within a step, also where the last of it goes, and no step leaps over a turn.
      const left = Math.min(...turns.map((t) => (t < v ? v - t : 1e9))) + 1e-6;
      const falls = Math.min(left, rate ? Math.min(0.125, (0.1 * mass(v)) / rate + 2e-4) : 1e9) / Math.max(k, 1e-9); // prettier-ignore
      const h = -Math.min(
        l > 1e-12 ? (0.07 * r * r) / l : 1e9,
        (0.08 * r + 1e-4) / Math.max(speed, 1e-9),
        falls,
        (0.3 * r + 0.3) / Math.max(k, 1e-9),
      );
      const d = this.step(s, h, l * l);
      const from = s;
      s = [r + d[0], v + d[1], k + d[2], s[3] + d[3]];
      const turned = angle - d[4] * l;
      // Seen from afar the light that falls in is reddened and thinned, as the fourth power of its k.
      glow -= (h * Math.max(0, gain(v)) * k * k) / (r * r) / Math.max(1, k) ** 4;
      const star = this.meets(from, s);
      if (star) {
        const t = star.share;
        angle -= d[4] * l * t;
        tell(r + t * d[0], v + t * d[1]);
        return end('star', angle, star.E);
      }
      angle = turned;
      if (s[0] < 0) {
        // Through the centre: what goes out had come in.
        angle += Math.PI;
        const F = this.F(s[1], -s[0]);
        s = [-s[0], s[1], F ? Math.max(0, (2 * s[3]) / F - s[2]) : s[2], s[3]];
      }
      // Not every step is told: to find a place in the diagram takes longer than the step.
      if (i % 3 === 0 || angle - told > 0.05) {
        tell(s[0], s[1]);
        told = angle;
      }
      const q = this.F(s[1], s[0]) * s[2] - s[3];
      const sky = angle + Math.atan2(l, -s[0] * q);
      if (!this.core && s[0] < 0.004 && this.story.mass(s[1])) return end('singularity', angle);
      if (bare && s[0] < 0.02 && Math.abs(s[1]) < 0.02) return end('singularity', angle);
      if (s[0] > far && q < 0) return end('sky', sky);
      if (s[1] < -1e-6 && this.flat) {
        // From here back space is flat, and light is straight.
        const c = Math.hypot(q, l / s[0]);
        if (trail)
          for (let j = 1; j < 46; j++) {
            const L = 0.15 * j * 1.16 ** j;
            const [x, y] = [s[0] - q * L, (l / s[0]) * L];
            const R = Math.hypot(x, y);
            tell(
              R,
              s[1] - s[0] - c * L + R,
              angle + Math.atan2(y, x),
              (x * q - (y * l) / s[0]) / R,
            );
          }
        return end('sky', sky);
      }
    }
    return end('unknown', angle);
  }
  /** Before v = 0 there is nothing. */
  protected get flat(): boolean {
    return true;
  }

  /* ---------------------------------------------------------------- the drawing */

  /** Moments whose places are evenly spaced in the diagram. */
  protected moments = (from: number, to: number, n = 160): number[] => {
    const [a, b] = [this.stretch.at(from), this.stretch.at(to)];
    return Array.from({ length: n + 1 }, (_, i) => this.stretch.back(a + ((b - a) * i) / n));
  };
  /** The lines of equal radius, each in pieces where it jumps to another sheet. */
  protected circles(): Line[] {
    return (this.story.grid ?? GRID).flatMap((r) => {
      const pieces: Vec2[][] = [[]];
      for (const v of this.moments(-400, this.story.last - 1, 260)) {
        if (this.inside(v, r)) continue;
        const p = place(...this.labels(v, r));
        const last = pieces.at(-1)!.at(-1);
        if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.1) pieces.push([]);
        pieces.at(-1)!.push(p);
      }
      return pieces.filter((points) => points.length > 1).map((points): Line => ({ kind: 'grid', points })); // prettier-ignore
    });
  }

  draw(): Drawing {
    const { story, stretch, core, hides } = this;
    const { closes, bare, last, mass, gain } = story;
    const at = (v: number) => stretch.at(v);
    const start = at(0);
    const shut = closes ? at(closes) : 1;
    // The last light that escapes; of a bare singularity many rays do before it.
    const gone = bare
      ? this.labels(last - 2, 2 * mass(last) + 5e-4)[0]
      : core
        ? 1
        : at(this.horizon);
    const lines: Line[] = [{ kind: 'infinity', points: [place(0, 0), place(0, 1)] }];
    const words: Word[] = [];
    const first = at(this.horizon);
    /** The greatest U there is at a moment: at the centre, or on the singularity. */
    const top = (v: number): number => {
      const V = at(v);
      if (v <= 0 || core) return V;
      if (closes && v >= closes) return first + V - shut;
      return Math.max(...this.labels(v, Math.min(0.02, 0.5 * mass(v))).slice(0, 1));
    };
    const singular = core ? [] : this.moments(1e-3, (closes ?? last) - 1e-3);
    const all = [...this.moments(-1e4, -1e-6, 30), ...(core ? this.moments(0, 1e4, 60) : singular), ...(closes ? this.moments(closes + 1e-6, 1e4, 60) : [])]; // prettier-ignore
    const rows = all.map((v): Vec3 => [at(v), 0, top(v)]);
    const end: Vec3 = [1, 0, core ? 1 : closes ? first + 1 - shut : gone];
    const bands: Band[] = [{ tone: 0, rows: [[0, 0, 0], ...rows, end] }];
    lines.push({ kind: 'infinity', points: [place(0, 1), place(end[2], 1)] });
    lines.push({ kind: 'centre', points: [place(0, 0), core ? place(1, 1) : place(start, start)] });
    if (!core) {
      const points = singular.map((v) => place(top(v), at(v)));
      if (!closes) points.push(place(gone, 1));
      if (bare) points.unshift(place(start, start), place(start + SPRAY, start));
      lines.push({ kind: 'singularity', points });
      const black = singular.map((v): Vec3 => [at(v), Math.min(gone, top(v)), top(v)]);
      const before = bare ? [] : [[first, first, first] as Vec3, [start, first, start] as Vec3];
      bands.push({
        tone: 'black',
        rows: [...before, ...black, [shut, gone, closes ? first : gone]],
      });
      lines.push({
        kind: 'horizon',
        points: [place(gone, bare ? start : gone), place(gone, shut)],
      });
      words.push({ text: 'Black hole', at: place(gone + 0.5 * (top(0.3 * (closes ?? 40)) - gone), at(0.3 * (closes ?? 40))) }); // prettier-ignore
    }
    if (closes) {
      lines.push({ kind: 'centre', points: [place(first, shut), place(end[2], 1)] });
      lines.push({ kind: 'edge', points: [place(first, shut), place(first, 1)] });
      words.push({ text: 'After the hole', at: place(first + 0.36 * (1 - shut), 0.9) });
    }
    if (bare) {
      lines.push({ kind: 'edge', points: [place(start, start), place(start, 1)] });
      words.push({
        text: 'First light from the singularity',
        at: place(start, 0.9),
        side: [0, -1],
      });
    }
    // Where light falls in, and where it cannot move outwards.
    const pours = this.moments(0, last, 400).filter((v) => gain(v) > 1e-4);
    if (pours.length) {
      bands.push({ tone: 'light', rows: pours.map((v): Vec3 => [at(v), 0, top(v)]) });
      words.push({ text: 'Light falls in', at: place(0.06, at(pours[pours.length >> 1])) });
    }
    if (core) {
      const held = this.moments(0.5, last - 2, 200).flatMap((v): Vec3[] => {
        const inner = this.trapped(v);
        return inner ? [[at(v), this.labels(v, inner[1])[0], this.labels(v, inner[0])[0]]] : [];
      });
      bands.push({ tone: 'black', rows: held });
      const [V, low] = held[held.length >> 1];
      words.push({ text: 'Light is trapped for a time', at: place(low, V), side: [1, 0] });
    }
    words.push({ text: hides || bare ? 'Outside' : 'Flat space again', at: place(0.2, 0.72) });
    lines.push(...this.circles());
    return { bands, lines, words, box: frame(lines), endless: false };
  }
  /** Between which radii light cannot move outwards at a moment. */
  trapped(v: number): Vec2 | null {
    const radii = Array.from({ length: 440 }, (_, i) => (i + 1) / 200).filter(
      (r) => this.F(v, r) < 0,
    );
    return radii.length ? [radii[0], radii.at(-1)!] : null;
  }
}
