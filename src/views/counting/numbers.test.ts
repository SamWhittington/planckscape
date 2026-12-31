import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { Chart } from '../../maths/hyperbolic';
import { arcs, dial, room, typeset } from './numbers';
import { across, beyond, first, middle, walls } from './tiles';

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
      // A wall that is all but a diameter.
      examples: [[new Chart([1.0171097613401273e-10, 0.3, 0], 1.4747670871073193), []]],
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
