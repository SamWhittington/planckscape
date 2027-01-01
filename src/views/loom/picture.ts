import { Vector3 } from 'three';
import { sure, whole } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import type { Vec3 } from '../../kernel/types';
import { Bodies, ENAMEL, GOLD, type Paint } from '../../look/bodies';
import { Letters } from '../../look/letters';
import { ball, together } from '../../look/shapes';
import { fraction, times, type Fraction } from './fraction';
import { body, extent, girth, legs, ring, type Leg, type Pull } from './body';
import * as count from './count';
import { recut } from './pants';
import {
  cut,
  direction,
  MOST,
  of,
  parts,
  read,
  settle,
  sew,
  write,
  type Spot,
  type Surface,
} from './surface';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** How near in the picture the hand must come to a cuff, to the middle of a pair of pants, and to another end. */
const REACH = 0.1;
const HOLD = 0.2;
const CATCH = 0.12;
/** The pants are at rest when nothing moves faster than this. */
const STILL = 0.012;
/** They move by steps of time no longer than this (s). */
const FINE = 0.015;
/** The glyphs of numbers, fractions and powers of π. */
const NUMERALS = '0123456789/.π⁰¹²³⁴⁵⁶⁷⁸⁹';

/**
 * Two hexagons make a pair of pants: one is painted dark, one light. The altitudes divide each into six. A
 * line is as wide as asked for in space, whatever its number does.
 */
const PAINTED: Paint = {
  ...ENAMEL,
  head: `
    float away(float v) {
      vec3 a = dFdx(at), b = dFdy(at);
      float p = dFdx(v), q = dFdy(v), aa = dot(a, a), ab = dot(a, b), bb = dot(b, b);
      /* Where a line cannot be near, the edge of the body does not make one. */
      if (abs(v) > .3) return 1.;
      return abs(v) * sqrt(max(aa * bb - ab * ab, 0.0) / max(bb * p * p - 2.0 * ab * p * q + aa * q * q, 1e-20));
    }`,
  glsl: `
    float pixel = length(fwidth(at)) * .7;
    float thread = away(min(abs(more.x), abs(more.y)) );
    float fine = min(away(more.z), away(more.w));
    float gold = smoothstep(.013 + pixel, .013 - min(pixel, .006), thread);
    float vein = .7 * smoothstep(.005 + pixel, .005 - min(pixel, .004), fine);
    vec3 dark = vec3(.007, .020, .085), light = vec3(.13, .38, .42);
    vec3 base = tinted.x > 0.0 ? dark : light;
    s.colour = outside ? base : vec3(.16, .07, .02);
    float wire = max(gold, vein);
    s.colour = mix(s.colour, vec3(1, .71, .29), wire);
    s.metal = wire; s.glow = vec3(.10, .055, .012) * gold; s.rough = mix(s.rough, .3, wire); s.coat *= 1. - wire;`,
};

export default function loom(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const nothing = ball([0, 0, 0], 1e-6, 3);
  const cloth = bodies.add(nothing, PAINTED);
  const gold = bodies.add(nothing, GOLD);
  const letters = new Letters(
    stage,
    () => {
      told = '';
      reckon();
    },
    NUMERALS,
    128,
  );
  let s = store.get();
  let surface = read(s);
  let lines: Leg[] = [];
  let pull: Pull | null = null;
  /** The pair of pants in the hand, and where it is held. */
  let held: { pants: number; at: Vec3 } | null = null;
  let settling = false;
  let numbers: Fact[] = [];
  let told = '';
  let seen = [0, 0, 1];

  /** Another surface; the cuff in question keeps its numbers in the panel. */
  const put = (next: Surface, chosen = s.chosen[0]) => {
    const { lengths, twists } = next.shape;
    store.set({ ...write(next), chosen: [chosen], length: lengths[chosen], twist: twists[chosen] });
  };
  const place = (spots: readonly Spot[]) => store.set({ spots: spots.flat() });

  /** The eye goes to the middle of the body, at a distance by its size: slowly while things move. */
  const look = (share = 1) => {
    if (pull || held) return;
    const goal = extent(lines);
    seen = share < 1 ? seen.map((x, k) => x + (goal[k] - x) * share) : goal;
    const [x, y, size] = seen;
    eye.target.set(x, y, 0);
    eye.turn([s.camera[0], s.camera[1], s.camera[2] * size]);
  };
  const form = () => {
    lines = legs(surface, pull ?? undefined);
    cloth.shape = body(surface, lines);
    const chosen = s.chosen[0];
    gold.shape = together(
      lines.flatMap((leg, c) => {
        const d = surface.joins[c];
        if (d >= 0 && d < c) return [];
        const picked = c === chosen || (d >= 0 && d === chosen);
        return [ring(leg, surface.shape.lengths[c], (d < 0 ? 0.026 : 0.034) * (picked ? 1.45 : 1))];
      }),
    );
  };
  const reckon = () => {
    numbers = tell(s, surface);
    const word = numbers[0].value;
    if (word === told) return;
    told = word;
    const wide = letters.width(word);
    letters.show([{ text: word, at: [0, -0.86], size: Math.min(0.17, 1.7 / wide), light: 1 }]);
  };
  const tips = (): Vec3[] => lines.map((l) => l.points.at(-1)!);
  /** The cuff at a place of the picture; of two that are sewn the first. */
  const cuffAt = (at: Point, reach: number, not = -1) => {
    const places = tips().map((p, c): Vec3 => (c === not ? [1e9, 0, 0] : p));
    return eye.nearest(at, places, reach);
  };
  const choose = (c: number) => put(surface, c);
  const open = () => surface.joins.flatMap((d, c) => (d < 0 ? [c] : []));
  /** The chosen cuff, or else another one, if it is sewn; −1 if none is. */
  const seam = () =>
    surface.joins[s.chosen[0]] >= 0 ? s.chosen[0] : surface.joins.findIndex((d) => d >= 0);
  /** After a change of the surface all find their places anew. */
  const change = (next: Surface, chosen: number) => {
    settling = true;
    put(next, chosen);
  };

  return {
    look: { curve: 'paint', exposure: 1.05, halo: 0.05 },
    bodies: true,
    set(state, changed) {
      s = state;
      const other = ['spots', 'joins', 'shape', 'chosen'].some((k) => changed.has(k as keyof S));
      if (other) {
        surface = read(s);
        form();
      }
      if (!(changed.size === 1 && (changed.has('camera') || changed.has('spots')))) reckon();
      if (changed.has('camera') || !settling) look(settling ? 0 : 1);
    },
    get urged() {
      return settling || Boolean(pull) || Boolean(held);
    },
    step(dt) {
      if (!stage.canvas.dataset.held && (held || pull)) {
        // The hand has let go.
        held = pull = null;
        settling = true;
        form();
      }
      if (settling || held) {
        let { spots } = surface;
        let speed = 0;
        const steps = Math.max(4, Math.ceil((2 * dt) / FINE));
        for (let i = 0; i < steps; i++) {
          ({ spots, speed } = settle({ ...surface, spots }, (2 * dt) / steps, held?.pants));
          if (held) {
            const [p, at] = [held.pants, held.at];
            spots = spots.map((x, k): Spot => (k === p ? [at[0], at[1], x[2]] : x));
          }
        }
        place(spots);
        look(1 - Math.exp(-6 * dt));
        const goal = extent(lines);
        if (speed < STILL && seen.every((x, k) => Math.abs(x - goal[k]) < 2e-3)) {
          settling = false;
          look();
        }
      }
      return settling || Boolean(pull) || Boolean(held);
    },
    draw(frame) {
      bodies.draw(frame);
      letters.draw(stage.renderer, frame);
    },
    grab(at) {
      const c = cuffAt(at, REACH);
      /** Where the hand is on the table, or at this height above it. */
      const table = (to: Point, z = 0) => eye.onto(to, [0, 0, z], new Vector3(0, 0, 1));
      if (c >= 0 && surface.joins[c] >= 0) {
        choose(c);
        const [tip, way] = [tips()[c], new Vector3(...lines[c].ways.at(-1)!)];
        const start = eye.onto(at, tip);
        const from = surface.shape.twists[c];
        // The side that faces the eye follows the hand round the leg.
        const round = way.clone().cross(eye.ahead).negate();
        const radius = girth(surface.shape.lengths[c]);
        return (to) => {
          const by = eye.onto(to, tip).sub(start).dot(round) / radius;
          store.set({ twist: Math.min(2, Math.max(-1, from - by / (2 * Math.PI))) });
        };
      }
      if (c >= 0) {
        choose(c);
        settling = false;
        return (to) => {
          if (surface.joins[c] >= 0) return;
          const other = cuffAt(to, CATCH, c);
          pull = null;
          if (other >= 0 && surface.joins[other] < 0) return change(sew(surface, c, other), c);
          const p = table(to);
          pull = { cuff: c, to: [p.x, p.y, 0] };
          form();
          stage.invalidate();
        };
      }
      const p = eye.nearest(
        at,
        surface.spots.map(([x, y]): Vec3 => [x, y, 0.3]),
        HOLD,
      );
      if (p < 0) return undefined;
      const from = table(at, 0.3);
      const spot = surface.spots[p];
      return (to) => {
        const q = table(to, 0.3).sub(from);
        held = { pants: p, at: [spot[0] + q.x, spot[1] + q.y, 0] };
        stage.invalidate();
      };
    },
    tap(at) {
      const c = cuffAt(at, REACH);
      if (c < 0 || surface.joins[c] < 0) return;
      change(cut(surface, c), c);
    },
    act: {
      add() {
        const { spots, joins, shape } = surface;
        if (spots.length >= MOST) return;
        const to = joins[s.chosen[0]] < 0 ? s.chosen[0] : (open()[0] ?? -1);
        const n = joins.length;
        const [x, y] = to < 0 ? [2.5, 0] : direction(spots[of(to)], to % 3);
        const [a, b] = to < 0 ? [0, 0] : spots[of(to)];
        const next: Surface = {
          spots: [...spots, [a + 2.3 * x, b + 2.3 * y, Math.atan2(-y, -x)]],
          joins: [...joins, -1, -1, -1],
          shape: { lengths: [...shape.lengths, 2, 2, 2], twists: [...shape.twists, 0.5, 0.5, 0.5] },
        };
        // On at the next open leg, so that the button may be pressed again.
        change(to < 0 ? next : sew(next, to, n), n + 1);
      },
      sew() {
        const [a, ...others] = open();
        if (others.length) change(sew(surface, a, others[0]), a);
      },
      cut() {
        const c = seam();
        if (c >= 0) change(cut(surface, c), c);
      },
      recut() {
        const c = seam();
        const found = c < 0 ? null : recut(surface.joins, surface.shape, c);
        if (found) change({ ...surface, joins: found[0], shape: found[1] }, c);
      },
      remove() {
        const n = surface.spots.length;
        if (n < 2) return;
        const from = 3 * (n - 1);
        const less = [0, 1, 2].reduce((x, i) => cut(x, from + i), surface);
        const { lengths, twists } = less.shape;
        change(
          {
            spots: less.spots.slice(0, -1),
            joins: less.joins.slice(0, from),
            shape: { lengths: lengths.slice(0, from), twists: twists.slice(0, from) },
          },
          Math.min(s.chosen[0], from - 1),
        );
      },
    },
    facts: () => numbers,
    words: () =>
      `A smooth body of blue enamel on a dark table, sewn from ${surface.spots.length} pairs of pants with gold rings at the cuffs and gold threads along the seams. Below it the number ${told}. ${describe(surface)}.`,
    dispose() {
      letters.dispose();
      bodies.dispose();
    },
  };
}

const raised = (n: number) => [...String(n)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** Its parts in words. */
const describe = ({ joins }: Surface): string =>
  parts(joins)
    .map(
      ({ genus, ends }) => `genus ${genus}, ${ends.length ? plural(ends.length, 'end') : 'closed'}`,
    )
    .join(' + ');
/** Numbers of up to four digits need no spaces. */
const plain = (n: bigint) => (n < 10_000n ? String(n) : whole(n));
const written = ([p, q]: Fraction): string => (q === 1n ? plain(p) : `${plain(p)}/${plain(q)}`);

/** What the theory says of the surface; the first is the number under the picture. */
function tell(s: S, { joins, shape }: Surface): Fact[] {
  const list = parts(joins);
  const ends = list.reduce((n, p) => n + p.ends.length, 0);
  const product = <T>(one: T, by: (a: T, b: T) => T, f: (p: (typeof list)[number]) => T) =>
    list.reduce((x, p) => by(x, f(p)), one);
  const surface: Fact = { name: 'Surface', value: describe({ joins } as Surface) };
  const big = (f: (p: (typeof list)[number]) => bigint) => product(1n, (a, b) => a * b, f);
  switch (s.theory) {
    case 'blocks':
      return [
        {
          name: 'Conformal blocks',
          value: whole(big((p) => count.contract(count.blocks(s.level, s.spin), p.joins))),
          hint: 'All ways to put spins on the cuffs that every pair of pants allows',
        },
        {
          name: 'From genus and ends alone',
          value: whole(
            Math.round(
              product(
                1,
                (a, b) => a * b,
                (p) => count.verlinde(s.level, s.spin, p.genus, p.ends.length),
              ),
            ),
          ),
          hint: 'Verlinde’s formula, which knows nothing of the cuffs',
        },
        surface,
      ];
    case 'group':
      return [
        {
          name: 'Homomorphisms',
          value: whole(big((p) => count.homomorphisms(s.group, p.joins))),
          hint: 'Of the fundamental group into the finite group, summed over the holonomies of all cuffs',
        },
        {
          name: 'From genus and ends alone',
          value: whole(big((p) => count.frobenius(s.group, p.genus, p.ends.length))),
          hint: 'The formula of Frobenius, from the dimensions of its representations',
        },
        surface,
      ];
    case 'universes': {
      const q = BigInt(s.weight);
      const lambda = count.universe(s.weight);
      const weight = product(fraction(1n), times, ({ genus }) =>
        genus ? fraction(1n, q ** BigInt(genus - 1)) : fraction(q),
      );
      return [
        {
          name: 'Weight of this surface',
          value: written(weight),
          hint: 'exp(2S₀) to the power 1 − g for each part',
        },
        {
          name: `All surfaces with ${plural(ends, 'end')}`,
          value: written(count.surfaces(s.weight, ends)),
          hint: 'Every way to join the ends, every genus; closed parts are divided out',
        },
        {
          name: `Mean of d${ends === 1 ? '' : raised(ends)}`,
          value: sure(count.poisson(Number(lambda[0]) / Number(lambda[1]), ends), 5e-6),
          hint: 'Over theories with d states, where d is drawn after Poisson',
        },
        surface,
      ];
    }
    case 'volume': {
      const value = product(
        1,
        (a, b) => a * b,
        (p) =>
          count.volume(
            p.genus,
            p.ends.map((c) => shape.lengths[c]),
          ),
      );
      const cusps = product(fraction(1n), times, (p) => count.cusped(p.genus, p.ends.length));
      const power = product(
        0,
        (a, b) => a + b,
        (p) => 2 * (3 * p.genus - 3 + p.ends.length),
      );
      const exact = power
        ? `${cusps[0] === 1n ? '' : plain(cusps[0])}π${raised(power)}${cusps[1] === 1n ? '' : `/${plain(cusps[1])}`}`
        : written(cusps);
      const number = sure(value, Math.max(5e-7, 5e-7 * 10 ** Math.floor(Math.log10(value))));
      return [
        {
          name: ends ? 'Volume' : 'Volume, exactly',
          value: ends ? number : exact,
          hint: 'Of all hyperbolic shapes with ends of these lengths',
        },
        ends
          ? { name: 'With cusps for ends', value: exact, hint: 'All ends shrunk to nothing' }
          : { name: 'Volume', value: number },
        surface,
      ];
    }
  }
}
