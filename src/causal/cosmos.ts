/**
 * Our universe, as the background light measured it: a²(−dη² + dx²), with the growth of a by radiation, matter and
 * the cosmological constant. Light is straight in these coordinates. Times in billions of years, distances in billions
 * of light years.
 */
import type { Vec2, Vec3 } from '../kernel/types';
import { dot, plus, unit } from './motion';
import {
  frame,
  place,
  Space,
  type Drawing,
  type Engine,
  type Line,
  type Ray,
  type Traveller,
  type Word,
} from './space';

/** Planck 2018 (1807.06209, table 2, last column): km/s/Mpc, and shares of the critical density today. */
const HUBBLE = 67.66 / 977.792;
const MATTER = 0.3111;
const LIGHT = 9.1e-5;
const CONSTANT = 1 - MATTER - LIGHT;
/** When space became clear. */
const CLEAR = 1 / 1090.9;
const STEPS = 6000;
const [EARLY, LATE] = [Math.log(1e-8), Math.log(1e5)];

export interface Voyager extends Traveller {
  eta: number;
  /** The speed that space does not take away: a γ β. */
  q: Vec3;
  a: number;
}
/** One moment: the scale a, the time since the beginning, and how far light has come, η. */
export interface Moment {
  a: number;
  time: number;
  eta: number;
}

const rate = (a: number) => HUBBLE * Math.sqrt(LIGHT / a ** 4 + MATTER / a ** 3 + CONSTANT);

export class Cosmos extends Space<Voyager> {
  private readonly table: Moment[] = [];
  readonly now: Moment;
  readonly clear: Moment;
  /** All the way that light can ever go. */
  readonly end: number;

  constructor() {
    super();
    const step = (LATE - EARLY) / STEPS;
    const first = Math.exp(EARLY);
    let time = first ** 2 / (2 * HUBBLE * Math.sqrt(LIGHT));
    let eta = first / (HUBBLE * Math.sqrt(LIGHT));
    const simpson = (f: (a: number) => number, x: number) =>
      (step / 6) * (f(Math.exp(x - step)) + 4 * f(Math.exp(x - step / 2)) + f(Math.exp(x)));
    for (let i = 0; i <= STEPS; i++) {
      const x = EARLY + i * step;
      if (i) {
        time += simpson((a) => 1 / rate(a), x);
        eta += simpson((a) => 1 / (a * rate(a)), x);
      }
      this.table.push({ a: Math.exp(x), time, eta });
    }
    this.end = eta + 1 / (Math.exp(LATE) * rate(Math.exp(LATE)));
    this.now = this.moment('a', 1);
    this.clear = this.moment('a', CLEAR);
  }

  /** The moment at which one of its three numbers has a value. */
  moment(by: keyof Moment, value: number): Moment {
    const { table } = this;
    let [low, high] = [0, table.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (table[middle][by] <= value) low = middle;
      else high = middle;
    }
    const [p, q] = [table[low], table[high]];
    const t = Math.min(1, Math.max(0, (value - p[by]) / (q[by] - p[by])));
    const even = (x: number, y: number) => x * (y / x) ** t;
    return { a: even(p.a, q.a), time: even(p.time, q.time), eta: p.eta + t * (q.eta - p.eta) };
  }

  private squeeze = (x: number) =>
    0.5 + Math.atan((x - 0.5 * this.end) / (0.55 * this.end)) / Math.PI;
  private stretch = (y: number) => this.end * (0.5 + 0.55 * Math.tan(Math.PI * (y - 0.5)));
  private spot = (eta: number, x: number): Vec2 =>
    place(this.squeeze(eta - x), this.squeeze(eta + x));

  at = (m: Voyager): Vec2 => this.spot(m.eta, m.r);
  around = (m: Voyager): number => m.r;
  private make(eta: number, r: number, n: Vec3 = [1, 0, 0], q: Vec3 = [0, 0, 0]): Voyager {
    const { a, time } = this.moment('eta', eta);
    return { eta, r, a, n, q, J: [0, 0, 0], E: 1, p: 0, clock: time };
  }
  put([X, T]: Vec2): Voyager | null {
    const [u, v] = [(T - X) / 2, (T + X) / 2].map(this.stretch);
    const [eta, r] = [(u + v) / 2, (v - u) / 2];
    if (!(r >= 0) || eta < this.clear.eta * 1.05 || eta > this.end * 0.997) return null;
    return this.make(eta, r);
  }
  save = (m: Voyager): number[] => [0, 0, m.r, m.eta, 0, 0, ...m.n, ...m.q];
  load(list: readonly number[]): Voyager {
    const [, , r, eta, , , nx, ny, nz, ...q] = list;
    const n = Math.hypot(nx, ny, nz) > 1e-3 ? unit([nx, ny, nz]) : ([1, 0, 0] as Vec3);
    const when = Math.min(this.end * 0.997, Math.max(this.clear.eta * 1.05, eta));
    return this.make(when, Math.min(500, Math.max(0, r)), n, q as unknown as Vec3);
  }
  where({ clock: t }: Voyager): string {
    if (t < 0.001) return 'The glow of the hot beginning';
    if (t < 0.15) return 'The dark time';
    if (Math.abs(t - this.now.time) < 0.4) return 'Today';
    return t < this.now.time ? 'The age of galaxies' : 'The future';
  }

  /** Time is that of the universe at large, in which the traveller's own clock is slow. */
  go(m: Voyager, time: number, engine?: Engine): void {
    for (let k = 0; k < 4 && !m.end; k++) {
      const h = time / 4;
      const next = this.moment('time', m.clock + h);
      const w = Math.sqrt(1 + dot(m.q, m.q) / m.a ** 2);
      if (engine) m.q = plus(m.q, engine(m), (m.a * h) / w);
      const x = plus(plus([0, 0, 0], m.n, m.r), m.q, (next.eta - m.eta) / (m.a * w));
      m.r = Math.hypot(...x);
      if (m.r > 1e-9) m.n = unit(x);
      [m.eta, m.a, m.clock] = [next.eta, next.a, m.clock + h];
      if (m.eta > this.end * 0.998) m.end = 'late';
    }
  }
  boost = (m: Voyager, chi: number): void => {
    // The part of the speed along the line from the centre, in the frame of somebody who has only the rest of it.
    const out = dot(m.q, m.n) / m.a;
    const side = plus(m.q, m.n, -out * m.a);
    const w = Math.sqrt(1 + dot(side, side) / m.a ** 2);
    m.q = plus(side, m.n, m.a * w * Math.sinh(Math.asinh(out / w) + chi));
  };
  override ahead(): Vec3 {
    return [0.9, 0.3, 0.2];
  }
  weight = (): number => 0;
  /** All light comes from the glow at last, if no galaxy is in the way: the picture finds out which. */
  look(m: Voyager, psi: number): Ray {
    return { fate: 'sky', world: 0, angle: psi, E: m.a / this.clear.a };
  }

  draw(): Drawing {
    const far = Array.from({ length: 121 }, (_, i) => 2000 * (i / 120) ** 3);
    const row = (eta: number): Vec2[] => [...far.map((x) => this.spot(eta, x)), [1, 1]];
    const { end, now, clear } = this;
    // For the diagram as bands: at each V the moment of the beginning bounds U from below, the last one from above.
    const rows = Array.from({ length: 121 }, (_, i): Vec3 => {
      const V = this.squeeze(0) + ((1 - this.squeeze(0)) * (i / 120)) ** 1;
      const v = Math.min(1e7, this.stretch(Math.min(V, 1 - 1e-7)));
      return [V, this.squeeze(-v), this.squeeze(Math.min(v, 2 * end - v))];
    });
    const column = (x: number): Line => ({
      kind: 'grid',
      points: Array.from({ length: 61 }, (_, i) => this.spot((end * i) / 60, x)),
    });
    const lines: Line[] = [
      ...[5, 10, 20, 46, 100].map(column),
      { kind: 'grid', points: row(now.eta) },
      { kind: 'singularity', points: row(0) },
      { kind: 'edge', points: row(clear.eta) },
      { kind: 'ages', points: row(end) },
      { kind: 'centre', points: [this.spot(0, 0), this.spot(end, 0)] },
      { kind: 'horizon', points: [this.spot(end, 0), this.spot(0, end)] },
    ];
    const words: Word[] = [
      { text: 'Today', at: this.spot(now.eta, 30), side: [0, 1] },
      { text: 'The beginning', at: this.spot(0, 22), side: [0, -1] },
      { text: 'The endless future', at: this.spot(end, 30), side: [0, 1] },
      { text: 'Never to be seen', at: this.spot(end * 0.55, end * 0.9) },
    ];
    return {
      bands: [{ tone: 0, rows }],
      lines,
      words,
      box: frame(lines),
      endless: false,
    };
  }
}
