import type { Figure } from '../../app/view';
import { falling, radius, river } from './kernel';
import { metric, timeAt, type Space } from './space';

type Place = readonly [number, number];

/** The integral of f from a to b, by Simpson's rule. */
function integral(f: (x: number) => number, a: number, b: number, n = 24): number {
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i < n; i++)
    sum += (h / 6) * (f(a + i * h) + 4 * f(a + (i + 0.5) * h) + f(a + (i + 1) * h));
  return sum;
}

/**
 * The surface of the star in the conformal diagram, where light runs at 45°. Each region between two horizons is
 * a square, with v (which falling light keeps) to the upper right and u (which rising light keeps) to the
 * upper left. The regions of the way out are the mirror image of those of the way in.
 */
export function surface(space: Space, time: number): Place {
  const { a, turn, horizons } = space;
  const [low, high] = horizons!;
  const r = radius(time, a);
  const [atHigh, atLow] = [high, low].map((h) => 1 / (2 / h ** 2 - (4 * a) / h ** 5));
  // The tortoise coordinate, with its logarithms by hand.
  const smooth = (x: number) => {
    const [p, q] = [x - high || 1e-9, x - low || 1e-9];
    return 1 / metric(x + (p === 1e-9 || q === 1e-9 ? 1e-9 : 0), a) - atHigh / p - atLow / q;
  };
  const tortoise =
    integral(smooth, turn, r) +
    atHigh * Math.log(Math.abs((r - high) / (turn - high)) + 1e-300) +
    atLow * Math.log(Math.abs((r - low) / (turn - low)) + 1e-300);
  const v = -falling(r, a) + integral((x) => 1 / (1 + river(1 / x, a)), turn, r);
  const u = v - 2 * tortoise;
  // Any function that grows will do, but the same for u and v. This one also shows what is quick at the inner
  // horizon of a heavy star.
  const quick = Math.min(3, 8 * Math.abs(atLow));
  const fit = (x: number) => 0.5 + (Math.atan(x / 3) + Math.atan(x / quick)) / (2 * Math.PI);
  const P = fit(v);
  const Q = r > high ? fit(u) : r > low ? 2 - fit(u) : 2 + fit(u);
  return [P - Q, time > 0 ? 6 - P - Q : P + Q];
}

/** The conformal diagram, with the star now, and the light that comes to it straight from above. */
export function penrose(space: Space, time: number): Figure | null {
  if (!space.horizons) return null;
  const at = ([x, y]: Place): Place => [78 + 27 * x, 6 + 27 * y];
  const way = Array.from({ length: 121 }, (_, i) => surface(space, timeAt(i / 60 - 1, space)));
  const [x, y] = surface(space, time);
  // Light from above has one P = (x + y) / 2; it comes from the sky, or from where the model ends.
  const P = (x + y) / 2;
  const from: Place = [P - (P < 1 ? 0 : 2), P + (P < 1 ? 0 : 2)];
  /** A horizon, which has one Q, from the end of the falling light to where the star crosses it. */
  const horizon = (radius: number, Q: number, up: boolean) => {
    const [x, y] = surface(space, -falling(radius, space.a));
    return [1, (x + y) / 2].map((p) => at([p - Q, up ? 6 - p - Q : p + Q]));
  };
  const [low, high] = space.horizons;
  const dot = Array.from({ length: 16 }, (_, i): Place => {
    const [p, q] = at([x, y]);
    return [p + 3.2 * Math.cos((i * Math.PI) / 8), q + 3.2 * Math.sin((i * Math.PI) / 8)];
  });
  return {
    title: 'All of this spacetime, drawn so that light runs at 45°',
    box: [172, 174],
    lines: [
      {
        points: [...way.map(at), at([-2.7, 6]), at([-2.7, 0])],
        colour: 'none',
        fill: 'rgb(233 196 106 / 13%)',
        closed: true,
      },
      { points: ([[0, 0], [1, 1], [0, 2]] as Place[]).map(at), colour: '#a3acbd' }, // prettier-ignore
      { points: ([[0, 4], [1, 5], [0, 6]] as Place[]).map(at), colour: '#a3acbd' }, // prettier-ignore
      { points: ([[0, 2], [-1, 3], [0, 4]] as Place[]).map(at), colour: '#ff8a70' }, // prettier-ignore
      { points: horizon(high, 1, false), colour: '#7ab8ff' },
      { points: horizon(high, 1, true), colour: '#7ab8ff' },
      { points: horizon(low, 2, false), colour: '#c3a1ff' },
      { points: horizon(low, 2, true), colour: '#c3a1ff' },
      { points: way.map(at), colour: '#e9c46a' },
      { points: [at([x, y]), at(from)], colour: '#ffffff', faint: true },
      { points: dot, colour: '#ffffff', fill: '#ffffff', closed: true },
    ],
    words: [
      { at: [108, 30], text: 'this side' },
      { at: [108, 138], text: 'the other' },
      { at: [84, 84], text: 'not known', colour: '#ff8a70' },
      { at: [16, 20], text: 'star', colour: '#e9c46a' },
    ],
  };
}
