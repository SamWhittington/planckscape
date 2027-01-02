import { expect, test } from 'vitest';
import { horizon } from '../../light/kerr';
import { fallTime } from '../../light/orbits';
import { initial } from '../../app/store';
import { course } from './drawings';
import { floor, inner, radiusOf } from './picture';
import view from './view';

const state = (more: object) => ({ ...initial(view.controls), ...more });
/** The dot is the last line of the drawing; its middle. */
const dot = (s: ReturnType<typeof state>) => {
  const { points } = course(s).lines.at(-1)!;
  const mean = (k: 0 | 1) =>
    points.slice(1).reduce((sum, p) => sum + p[k], 0) / (points.length - 1);
  return [mean(0), mean(1)];
};
/** Height of a level line of this colour. */
const level = (s: ReturnType<typeof state>, colour: string) =>
  course(s).lines.find((l) => l.colour === colour && l.points.length === 2)?.points[0][1];
const [RED, BLUE, VIOLET] = ['#ff8a70', '#9fb4d8', '#c3a1ff'];

test('the dot stands as high as one is far from the centre, between the lines of the horizons', () => {
  for (const spin of [0, 0.5, 0.94])
    for (const depth of [0, 0.2, 0.45, 0.6, 0.7, 0.8, 0.9, 0.99, 1]) {
      const s = state({ observer: 'falls', spin, depth });
      const [r, outer] = [radiusOf(s), 1 / horizon(spin, 0)];
      const [zero, one] = [level(s, RED)!, level(s, BLUE)!];
      // By the scale that the centre and the horizon give.
      expect(((dot(s)[1] - zero) / (one - zero)) * outer).toBeCloseTo(r, 6);
      if (spin > 0.4) expect((level(s, VIOLET)! - zero) / (one - zero)).toBeCloseTo(inner(spin, 0) / outer, 6); // prettier-ignore
      expect(course(s).title).toMatch(depth === 1 ? /end of your fall/ : r < outer ? /^Within the horizon/ : /^You fall/); // prettier-ignore
    }
});

test('along the other axis runs the clock of the one who falls', () => {
  // Without spin and charge it is known in closed form: (2/3) r^(3/2) / √(2M) from the radius r to the centre.
  const exact = (r: number, end: number) => ((2 / 3) * (r ** 1.5 - end ** 1.5)) / Math.SQRT2;
  for (const depth of [0.3, 0.6, 0.85]) {
    const s = state({ observer: 'falls', spin: 0, depth });
    const [r, end] = [radiusOf(s), floor(0, 0)];
    expect(fallTime(r, end, 1, 0, 0)).toBeCloseTo(exact(r, end), 3);
    const top = Math.max(4, 1.35 * r);
    expect((dot(s)[0] - 12) / 164).toBeCloseTo(1 - exact(r, end) / exact(top, end), 4);
  }
  for (const [spin, charge] of [
    [0.94, 0],
    [0.3, 0.8],
  ]) {
    // prettier-ignore
    const s = state({ observer: 'falls', spin, charge, depth: 0.5 });
    const [r, end, th] = [radiusOf(s), floor(spin, charge ** 2), Math.PI / 2 - s.camera[1]];
    const left = (x: number) => fallTime(x, end, th, spin, charge ** 2, 4000);
    expect((dot(s)[0] - 12) / 164).toBeCloseTo(1 - left(r) / left(Math.max(4, 1.35 * r)), 4);
  }
});

test('who hovers sees the place change with the distance, and everything stays in the box', () => {
  for (const r of [2.2, 5, 27, 200])
    for (const s of [
      state({ camera: [0.25, 0.17, r] }),
      state({ camera: [0, -1.5, r], spin: 0.998 }),
    ]) {
      // prettier-ignore
      const { box, lines, title } = course(s);
      expect(title).toMatch(/^You hover/);
      for (const [x, y] of lines.flatMap((l) => l.points)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(box[0]);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(box[1]);
      }
      const [zero, one] = [level(s, RED)!, level(s, BLUE)!];
      expect((dot(s)[1] - zero) / (one - zero) / horizon(s.spin, 0)).toBeCloseTo(r, 4);
    }
});

test('no line runs through a name, and the dot goes its way without a leap', () => {
  for (const spin of [0, 0.5, 0.94, 0.998]) {
    let before: number[] | null = null;
    for (let i = 0; i <= 1500; i++) {
      const s = state({ observer: 'falls', spin, depth: i / 1500 });
      const { lines, words } = course(s);
      const levels = lines.filter((l) => l.points.length === 2 && l.colour !== '#e9c46a');
      // The names of the lines stand at the left, with letters 7 high.
      for (const { at, text } of words!.filter((w) => w.at[0] === 14))
        for (const { points } of levels) {
          const over = points[0][1] - at[1];
          expect(over < 0 || over > 7, `${text}, spin ${spin}, depth ${i / 1500}`).toBe(true);
        }
      const now = dot(s);
      if (before) expect(Math.hypot(now[0] - before[0], now[1] - before[1])).toBeLessThan(1);
      before = now;
    }
  }
});
