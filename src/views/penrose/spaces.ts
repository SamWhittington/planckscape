/** The spacetimes of this view, and how fast time goes in each. */
import type { StateOf } from '../../app/view';
import { Axis } from '../../causal/axis';
import { Cosmos } from '../../causal/cosmos';
import { Falling } from '../../causal/falling';
import type { Space } from '../../causal/space';
import { Star } from '../../causal/star';
import { Still, type Plan, type Tile } from '../../causal/still';
import { Wave } from '../../causal/wave';
import type { Vec2, Vec4 } from '../../kernel/types';
import type { controls } from './view';

export type S = StateOf<typeof controls>;
export type Name = S['space'];

const hole = (t: Tile) => (t.kind === 'B' ? 'Black hole' : 'White hole');
/** Which of the universes outside of a hole with two horizons this is. */
const universe = ({ a, b }: Tile) =>
  a === 0 && b === 0 ? 'Our universe' : a + b > 1 ? 'A later universe' : a + b < 0 ? 'An earlier universe' : 'Another universe'; // prettier-ignore
const twice = (inside: string) => (t: Tile) =>
  t.j === 2 ? universe(t) : t.j === 1 ? hole(t) : inside;
const law = (q = 0, A = 0): Vec4 => [1, 0, q, A];

/** Two horizons that have become one: 1/f = r²/(r − 1)². */
const DOUBLE: Plan['double'] = { at: 1, one: 2, two: 1, rest: () => 1 };
/** The throat just closed by a horizon: 1/f = 1 + (4 + 2s)/r² with s² = r² + 4. */
const SEAM: Plan['double'] = {
  at: 0, one: 0, two: 8, rest: (r) => 1 + 2 / (Math.sqrt(r * r + 4) + 2),
}; // prettier-ignore

const charged = (charge: number): Plan => {
  const common = { law: law(charge ** 2) };
  if (charge > 1) return { ...common, cell: 12, name: () => 'Everywhere open to view' };
  const inside = 'By the singularity';
  if (charge === 1)
    return { ...common, double: DOUBLE, cell: 7, name: (t) => (t.j ? universe(t) : inside) };
  return { ...common, even: 40, cell: 4, name: twice(inside) };
};
const bounce = (throat: number): Plan => {
  const common: Omit<Plan, 'name'> = { law: law(), throat, inner: 'through', cell: 6 };
  if (throat > 2) return { ...common, name: (_, r) => (r > 0 ? 'Our universe' : 'The other side') };
  if (throat === 2) return { ...common, double: SEAM, name: (t) => (t.j ? universe(t) : 'A later universe') }; // prettier-ignore
  const name = (t: Tile) => (t.j === 1 ? hole(t) : t.a || t.b ? 'Another universe' : 'Our universe'); // prettier-ignore
  return { ...common, even: 13, name };
};

/** Light that falls in until v = 6 and makes the mass 1; from v = 10 on it is carried off, at the rate −rate/m². */
function dying(rate: number, core = 0): Falling {
  const closes = 10 + 1 / (3 * rate);
  const mass = (v: number) => {
    if (v <= 0 || v >= closes) return 0;
    return v < 6 ? (v / 6) ** 2 * (3 - v / 3) : v < 10 ? 1 : Math.cbrt(1 - 3 * rate * (v - 10));
  };
  const gain = (v: number) => {
    if (v <= 0 || v >= closes - 1e-6) return 0;
    return v < 6 ? (v / 6) * (1 - v / 6) : v < 10 ? 0 : -rate / mass(v) ** 2;
  };
  const turns = [0, 6, 10, closes];
  const smooth: Vec2[] = [[-14, 0.1], [0, 0.26], [6, 0.38], [0.5 * closes, 0.56], [closes, 0.72], [closes + 40, 0.88]]; // prettier-ignore
  const knots = (u: number): Vec2[] => [[-14, 0.1], [u, 0.26], [0, 0.42], [6, 0.51], [0.4 * closes, 0.6], [closes, 0.72], [closes + 20, 0.82], [closes + 60, 0.92]]; // prettier-ignore
  const last = Math.max(160, closes + 90);
  return core
    ? new Falling({ mass, gain, turns, core, last, knots: () => smooth })
    : new Falling({ mass, gain, turns, closes, last, knots });
}
/** Light that falls in evenly until the mass is 1. Below 1/16 the first moment of the singularity is bare. */
function pour(rate: number): Falling {
  const full = 1 / rate;
  const bare = rate < 1 / 16;
  const late: Vec2[] = [[full, 0.58], [full + 25, 0.74], [full + 70, 0.88]]; // prettier-ignore
  return new Falling({
    mass: (v) => (v <= 0 ? 0 : Math.min(1, rate * v)),
    gain: (v) => (v > 0 && v < full ? rate : 0),
    turns: [0, full],
    bare: bare ? full : undefined,
    last: 170,
    knots: (u) => (bare ? [[-12, 0.14], [0, 0.34], [full / 2, 0.46], ...late] : [[-12, 0.1], [u, 0.26], [0, 0.4], ...late]),
  }); // prettier-ignore
}

/** The strength at which a wave of this shape becomes a hole (oracles/penrose.py finds 0.16389, on a finer grid). */
export const CRITICAL = 0.1638759;

/** How each is made, of which controls, and its pace: units of its time for each second. */
const MAKE: Record<Name, { from?: readonly (keyof S)[]; pace: number; make: (s: S) => Space }> = {
  hole: {
    pace: 1.6,
    make: () =>
      new Still({
        law: law(),
        even: 9,
        cell: 6,
        name: (t) =>
          ({ R: 'Our universe', L: 'Another universe', B: 'Black hole', W: 'White hole' })[t.kind],
      }),
  },
  star: { pace: 2.4, make: () => new Star() },
  charged: { from: ['charge'], pace: 1.3, make: (s) => new Still(charged(s.charge)) },
  kerr: {
    from: ['spin'],
    pace: 2,
    make: (s) =>
      new Axis(s.spin, {
        even: 40,
        cell: 4,
        reach: 60,
        name: (t, r) =>
          t.j ? twice('')(t) : r < 0 ? 'Through the ring' : 'Within the inner horizon',
      }),
  },
  flat: {
    pace: 2.4,
    make: () =>
      new Still({ inner: 'centre', size: 3, cell: 5, reach: 400, name: () => 'Everywhere' }),
  },
  growing: {
    pace: 3,
    make: () =>
      new Still({
        growth: 0.01,
        inner: 'centre',
        outer: 'ages',
        size: 5,
        cell: 10,
        reach: 300,
        name: (t) =>
          ({ R: 'Your part', L: 'Out of touch for ever', B: 'The past', W: 'The future' })[t.kind],
      }),
  },
  walled: {
    pace: 2.4,
    make: () =>
      new Still({
        growth: -0.01,
        inner: 'centre',
        outer: 'wall',
        size: 5,
        reach: 500,
        name: () => 'Everywhere',
      }),
  },
  island: {
    from: ['growth'],
    pace: 1.8,
    make: (s) =>
      new Still({
        law: law(),
        growth: s.growth,
        outer: 'ages',
        even: 2.5,
        cell: 5,
        reach: 200,
        name: (t) =>
          t.j === 1
            ? t.a || t.b
              ? 'Another part of space'
              : 'Our part of space'
            : t.j
              ? t.kind === 'W'
                ? 'The far future'
                : 'The far past'
              : hole(t),
      }),
  },
  twins: {
    from: ['mass'],
    pace: 1.4,
    make: (s) =>
      new Still({
        law: [s.mass, 0, 0, 0],
        growth: -0.05,
        outer: 'wall',
        reach: 300,
        name: (t) =>
          ({ R: 'Our side', L: 'The other side', B: 'Black hole', W: 'White hole' })[t.kind],
      }),
  },
  tiled: {
    from: ['charge'],
    pace: 1.5,
    make: (s) =>
      new Still({
        law: law(s.charge ** 2),
        growth: 0.02,
        outer: 'ages',
        even: 40,
        cell: 4,
        reach: 200,
        span: 6,
        name: (t) =>
          [
            () => 'By the singularity',
            () => hole(t),
            () => (t.a || t.b ? 'Another universe' : 'Our part of space'),
            () => (t.kind === 'W' ? 'The far future' : 'The far past'),
          ][t.j](),
      }),
  },
  cosmos: { pace: 0, make: () => new Cosmos() },
  evaporation: { from: ['rate'], pace: 2.2, make: (s) => dying(s.rate) },
  core: { from: ['core'], pace: 2.2, make: (s) => dying(0.009, s.core) },
  pour: { from: ['pour'], pace: 2, make: (s) => pour(s.pour) },
  wave: {
    from: ['near', 'late'],
    pace: 0.9,
    make: (s) =>
      new Wave([
        { strength: CRITICAL * (1 - 10 ** s.near), at: 5, wide: 2.2 },
        { strength: s.late, at: 12.5, wide: 1.6 },
      ]),
  },
  throat: {
    from: ['throat'],
    pace: 2.6,
    make: (s) =>
      new Still({
        throat: s.throat,
        inner: 'through',
        cell: 6,
        name: () => 'Both sides, open to each other',
      }),
  },
  bounce: { from: ['least'], pace: 1.4, make: (s) => new Still(bounce(s.least)) },
  loops: {
    from: ['loops'],
    pace: 1.3,
    make: (s) =>
      new Still({ law: law(0, s.loops), even: 40, cell: 4, name: twice('The quantum core') }),
  },
};
const last = new Map<string, Space>();
/** So many are kept: the one that is shown, and those to which one may go back. */
const KEPT = 4;

/** The space of a state: made once, for some take as long as a few frames. */
export function spaceOf(s: S): Space {
  const { from = [], make } = MAKE[s.space];
  const key = [s.space, ...from.map((k) => s[k])].join(' ');
  const space = last.get(key) ?? make(s);
  last.delete(key);
  last.set(key, space);
  if (last.size > KEPT) last.delete(last.keys().next().value!);
  return space;
}
/** How much time passes in a second. In our universe it goes the faster the older it is. */
export const paceOf = ({ space }: S, clock: number): number =>
  MAKE[space].pace || Math.min(4, Math.max(2e-5, 1.8 * clock));
