import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { Chart } from '../../maths/hyperbolic';
import { arcs, dial, room, scale, typeset } from './numbers';
import { across, beyond, first, middle, tileAt, walls } from './tiles';

const number = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const charts = fc
  .tuple(number(-3, 3), number(0.3, 3), number(-3, 3), number(0.87, 3), fc.boolean())
  .map(([x, y, turn, disc, upright]) => new Chart([x, y, turn], upright ? 0 : disc));
const width = (text: string) => 0.55 * text.length;

test('a number stands clear of the walls of its tile', async () => {
  await fc.assert(
    fc.property(charts, fc.array(fc.nat(2), { maxLength: 4 }), (chart, way) => {
      const tile = way.reduce(across, first([1, 1, 1]));
      const [w, h] = [4, 1];
      const { at, size } = room(arcs(chart, tile), chart.to(middle(tile)), w, h);
      expect(size).toBeGreaterThan(0);
      for (const x of [-1, -0.5, 0, 0.5, 1])
        for (const y of [-1, 0, 1]) {
          const t = chart.from([at[0] + (x * w * size) / 2, at[1] + (y * h * size) / 2]);
          for (const wall of walls(tile)) expect(beyond(wall, t)).toBeGreaterThan(-1e-5);
        }
    }),
    {
      // Walls that are all but a diameter.
      examples: [
        [new Chart([1.0171097613401273e-10, 0.3, 0], 1.4747670871073193), []],
        [new Chart([1.9752215447457196e-9, 1.752472821918585, 0], 2.8572493081294827), []],
      ],
    },
  );
});

test('every tile that is large enough has its number, once, and none is smaller than can be read', () => {
  const pixel = 2 / 900;
  const stone = { at: [0, 0], radius: 0.045, outside: true } as const;
  for (const disc of [0.87, 0]) {
    const chart = new Chart([0.5, Math.sqrt(0.75), 0], disc);
    const seen: string[] = [];
    const words = typeset(
      chart,
      first([1, 1, 1]),
      [-1.6, 1.6, -1, 1],
      pixel,
      width,
      stone,
      (tile) => {
        seen.push(tile.cusps.join(' '));
        return { text: '130\u202f329', light: 1 };
      },
    );
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBeLessThan(400);
    expect(words.length).toBeGreaterThan(9);
    for (const { at, size, light } of words) {
      expect(Math.hypot(...at)).toBeGreaterThan(0.045);
      expect(size / pixel).toBeGreaterThan(10);
      expect(light).toBeGreaterThan(0);
    }
  }
});

test('the edge names its cusps, in lowest terms', () => {
  const names = dial(new Chart([0.5, Math.sqrt(0.75), 0], 0.87), 2 / 900).map((w) => w.text);
  for (const name of ['∞', '0', '1', '1/2', '2', '−1', '3/2', '−1/2'])
    expect(names).toContain(name);
  expect(names).not.toContain('2/2');
});

test('a box between walls is as large as halving finds', async () => {
  const wall = fc.record({
    at: fc.tuple(number(-3, 3), number(-3, 3)),
    radius: number(0.01, 4),
    outside: fc.boolean(),
  });
  await fc.assert(
    fc.property(fc.array(wall, { maxLength: 3 }), number(0.3, 9), number(0.3, 9), (walls, w, h) => {
      const fits = (s: number) =>
        walls.every(({ at: [x, y], radius, outside }) =>
          outside
            ? Math.hypot(Math.max(0, Math.abs(x) - (s * w) / 2), Math.max(0, Math.abs(y) - (s * h) / 2)) > radius // prettier-ignore
            : Math.hypot(Math.abs(x) + (s * w) / 2, Math.abs(y) + (s * h) / 2) < radius,
        );
      let [low, high] = [0, 3 / w];
      for (let i = 0; i < 50; i++) {
        const s = (low + high) / 2;
        if (fits(s)) low = s;
        else high = s;
      }
      expect(scale(walls, [0, 0], w, h)).toBeCloseTo(low, 6);
    }),
    { numRuns: 2000 },
  );
});

test('wherever the map is taken, its numbers are found at once, also deep in a cusp', async () => {
  const any = fc
    .tuple(number(-1000, 1000), number(-9.2, 9.2), number(-7, 7), number(1, 5), fc.boolean())
    .map(([x, y, turn, zoom, half]) => new Chart([x, Math.exp(y), turn], half ? 0 : 0.87 * zoom));
  const stone = { at: [0, 0], radius: 0.045, outside: true } as const;
  await fc.assert(
    fc.property(any, (chart) => {
      let tiles = 0;
      const start = tileAt(chart.from([0, 0]), [1, 1, 1]);
      typeset(chart, start, [-1.75, 1.75, -1, 1], 2 / 860, width, stone, () => {
        tiles++;
        return { text: '130\u202f329', light: 1 };
      });
      dial(chart, 2 / 860);
      expect(tiles).toBeLessThan(600);
    }),
    {
      numRuns: 400,
      examples: [
        [new Chart([0.5, 100, 0], 0.87)],
        [new Chart([0.5, 1e4, 0], 0)],
        [new Chart([0, 1e-4, 0], 0)],
        [new Chart([0.5, 1e-4, 0], 4.35)],
      ],
    },
  );
});
