/** Journeys in all spaces of this view, as the film shows them. */
import { describe, expect, test } from 'vitest';
import { initial } from '../../app/store';
import type { State } from '../../app/view';
import { Cosmos } from '../../causal/cosmos';
import { Film } from '../../causal/pace';
import type { Space, Traveller } from '../../causal/space';
import { Still } from '../../causal/still';
import type { Vec2 } from '../../kernel/types';
import { chance } from '../../maths/random';
import { paceOf, spaceOf, type S } from './spaces';
import view from './view';

const states = Object.entries(view.scenes).map(
  ([name, scene]) =>
    [name, view.repair!({ ...(initial(view.controls) as State), ...scene } as never) as S] as const,
);
const away = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sizeOf = (space: Space) => (space instanceof Still ? space.plan.size : 1);
const FRAME = 1 / 60;

/** Somebody anywhere in the diagram, with any speed. */
function* anybody(space: Space, many: number): Generator<Traveller> {
  const random = chance(3).uniform;
  const between = (a: number, b: number) => a + (b - a) * random();
  const [left, right, low, high] = space.draw().box;
  for (let tries = 0; many > 0 && tries < 4000; tries++) {
    const m = space.put([between(Math.max(-2, left), Math.min(2, right)), between(Math.max(-1, low), Math.min(3.5, high))]); // prettier-ignore
    if (!m) continue;
    space.boost(m, between(-1.5, 1.5));
    many--;
    const turn = random() < 0.5 ? 0 : between(0, 4) * sizeOf(space);
    yield space.load(space.save(m).map((x, i) => (i === 11 && !(space instanceof Cosmos) ? turn : x)));
  }
} // prettier-ignore

describe.each(states)('the film of %s', (_, s) => {
  const space = spaceOf(s);

  test('never leaps, neither in the diagram nor in space, wherever one goes', () => {
    const size = sizeOf(space);
    for (const m of [space.load(s.flight), ...anybody(space, 24)]) {
      const film = new Film(space, m, size);
      let [was, r, around, clock] = [film.at, m.r, space.around(m), m.clock];
      for (let i = 0; i < 900 && !m.end; i++) {
        const passed = film.go(m, FRAME, paceOf(s, m.clock), i % 5 || s.engine !== 'hover' ? undefined : space.hover); // prettier-ignore
        // A map goes by at half a unit a second, and the last of a way that is caught up a little faster.
        expect(away(film.at, was), `in the diagram at ${space.where(m)}`).toBeLessThan(0.011);
        expect(film.at[1], 'upwards').toBeGreaterThanOrEqual(was[1] - 1e-6);
        const near = (m.r - r) / (around + 0.16 * size);
        expect(Math.abs(near), 'in space').toBeLessThan(0.014);
        expect(m.clock).toBeCloseTo(clock + passed, 9);
        expect([m.r, m.E, m.p, ...m.n, ...m.J].every(Number.isFinite)).toBe(true);
        [was, r, around, clock] = [film.at, m.r, space.around(m), m.clock];
      }
    }
  });

  test('comes to where a journey without a film comes', () => {
    // The wave is known on a grid only, and our universe goes at its own pace.
    if (!(space instanceof Still)) return;
    for (const m of anybody(space, 12)) {
      const alone = { ...m };
      const film = new Film(space, m, space.plan.size);
      for (let i = 0; i < 400 && !m.end; i++) film.go(m, FRAME, paceOf(s, m.clock));
      if (m.end) continue;
      space.go(alone as never, m.clock);
      // Whoever stands at a horizon may stand on either side of it.
      if (alone.end || space.horizons.some((h) => Math.abs(h - m.r) < 1e-2)) continue;
      expect(Math.abs(alone.r - m.r) / (space.plan.size + Math.abs(m.r))).toBeLessThan(2e-3);
      expect(space.where(alone as never)).toBe(space.where(m as never));
    }
  });
});

test('whoever is thrown back at a horizon is in the right part of the diagram afterwards', () => {
  const s = states.find(([name]) => name === 'Charged')![1];
  const space = spaceOf({ ...s }) as Still;
  // With hardly any energy one passes close to where two horizons cross: from a white hole into a black one.
  for (const E of [1e-3, 1e-5, -1e-5, -1e-7]) {
    const m = space.load([0, -1, 1.5, 0, E, 0, 1, 0, 0, 0, 0, 2.5]);
    expect(space.where(m)).toBe('White hole');
    let was = space.at(m);
    while (!m.end && space.where(m) !== 'Black hole') {
      space.go(m, 0.002);
      const now = space.at(m);
      expect(Math.abs(now[0] - was[0])).toBeLessThan(1.001 * (now[1] - was[1]) + 1e-6);
      was = now;
    }
    expect([m.a, m.b]).toEqual([1, 0]);
  }
});
