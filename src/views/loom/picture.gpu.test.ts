import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { extent, girth, legs, THICK } from './body';
import loom from './picture';
import { read } from './surface';
import { controls } from './view';

const SIZE = 440;
/** Two pairs of pants in a line, seen from above. */
const spots = [-1.12, 0, 0, 1.12, 0, Math.PI];
const joins = [3, -1, -1, 0, -1, -1];
const camera = [-Math.PI / 2, 1.55, 6];

const stateOf = (length: number, twist: number) => ({
  spots,
  joins,
  shape: [length, twist, 2, 0.5, 2, 0.5, length, twist, 2, 0.5, 2, 0.5],
  chosen: [0],
  length,
  twist,
  camera,
});
const lookAt = (length: number, twist: number) => {
  const surface = read(stateOf(length, twist));
  const lines = legs(surface);
  const [x, y, size] = extent(lines);
  const eye = new Eye(0.3);
  eye.target.set(x, y, 0);
  eye.turn([camera[0], camera[1], camera[2] * size]);
  return { eye, lines };
};

test('the seams of both sides meet the cuff as far apart as the twist says', async () => {
  for (const [length, twist] of [
    [3, 0.8],
    [3, 0.7],
    [5, 1.15],
  ]) {
    const { stage } = await onStage(loom, controls, stateOf(length, twist), {
      width: SIZE,
      height: SIZE,
    });
    const { eye, lines } = lookAt(length, twist);
    for (const side of [-1, 1]) {
      // Just beside the ring. Half of the turn is wound up on either side, nearly all of it by here.
      const x = side * 0.075;
      const { points } = lines[side < 0 ? 0 : 3];
      const k = points.findIndex((p) => Math.abs(p[0]) < Math.abs(x));
      const t =
        (k - (Math.abs(x) - Math.abs(points[k][0])) / Math.abs(points[k][0] - points[k - 1][0])) /
        (points.length - 1);
      const wound = t * t * (3 - 2 * t);
      const half = Math.PI * (twist - 0.5) * wound;
      const pixel = (y: number, z: number) => {
        const p = eye.project([x, y, z]);
        return [SIZE + p.x * SIZE, SIZE + p.y * SIZE];
      };
      const radius = THICK + (girth(length) - THICK) * wound;
      // Two seams come to the top in turn: the one that is up there now.
      const turned = [half, half + Math.PI].find((f) => Math.sin(f) > 0)!;
      const [column, theory] = pixel(-side * radius * Math.cos(turned), radius * Math.sin(turned));
      const [, low] = pixel(-radius, 0);
      const [, high] = pixel(radius, 0);
      const strip = Array.from({ length: Math.round(high - low) - 8 }, (_, i) => {
        const y = Math.round(low) + 4 + i;
        const [r, , b] = stage.read(Math.round(column), y, 1, 1);
        return { y, gold: r / (b + 0.02) };
      });
      const best = strip.reduce((a, b) => (b.gold > a.gold ? b : a));
      const near = strip.filter((p) => p.gold > 0.6 * best.gold && Math.abs(p.y - best.y) < 9);
      const seen = near.reduce((s, p) => s + p.y, 0) / near.length;
      expect(best.gold, 'gold').toBeGreaterThan(1.2);
      // Four pixels are three degrees of this cuff: less than a hundredth of a turn.
      expect(
        Math.abs(seen - theory),
        `length ${length}, twist ${twist}, side ${side}`,
      ).toBeLessThan(4);
    }
  }
});

test('one end pulled to another is sewn to it, and the number changes', async () => {
  const { store, picture } = await onStage(loom, controls, {
    ...stateOf(2, 0.5),
    theory: 'blocks',
    level: 2,
  });
  const { eye, lines } = lookAt(2, 0.5);
  const at = (c: number) => eye.project(lines[c].points.at(-1)!);
  const number = () => picture.facts!()[0].value;
  expect(number()).toBe('1');
  picture.grab!(at(1))!(at(2));
  expect(store.get().joins).toEqual([3, 2, 1, 0, -1, -1]);
  // The spin of the bridge must be whole, and both open ends carry none: three spins go round the loop.
  expect(number()).toBe('3');
  picture.tap!(at(0));
  expect(store.get().joins).toEqual([-1, 2, 1, -1, -1, -1]);
});
