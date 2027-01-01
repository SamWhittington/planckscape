import { expect, test } from 'vitest';
import gold from '../../../oracles/globe.json';
import { onStage } from '../../app/onstage';
import globe from './picture';
import { reaching } from './rays';
import { controls } from './view';

const reading = (facts: { name: string; value: string }[], name: string) =>
  facts.find((f) => f.name === name)!.value;

/** The eye far in front of the lens, so that the picture is flat. */
const front = { camera: [0, 0, 12], lens: [0, 0], flash: [3.1416, 0], size: 1 };

test.each([
  [0.3, 7.554, 3],
  [0.15, 5.891, 3],
  [0.3, 8.891, 1.5],
])('the ring in the pixels is where rays say: hole %f, clock %f', async (hole, time, turns) => {
  const { light } = await onStage(globe, controls, { ...front, hole, time });
  // The disc of the lens hangs at 1.13; its rim is |s| = 1, and the image fills 0.97 of it.
  const unit = 300 / (0.3 * (12 - 1.13));
  const rim = 0.97 * Math.sin(1) * unit;
  const { b } = reaching(turns * Math.PI, hole);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0.6, 0.8],
  ]) {
    const along = Array.from(
      { length: Math.round(0.95 * rim) },
      (_, i) => light(Math.round(300 + i * dx), Math.round(300 + i * dy))[0],
    );
    const top = Math.max(...along);
    const lit = along.flatMap((y, i) => (y > 0.7 * top ? [i] : []));
    const middle = (lit[0] + lit.at(-1)!) / 2 / rim;
    expect(Math.abs(middle - b), `towards ${dx}, ${dy}`).toBeLessThan(0.025);
    // Within the ring it is dark.
    expect(Math.max(...along.slice(0, Math.round((b / 3) * rim)))).toBeLessThan(0.03 * top);
  }
});

test('the readings agree with the separate program', async () => {
  const { picture, store } = await onStage(globe, controls);
  for (const { time, off, size, s } of gold.rings['0.3']) {
    store.set({ time, size, lens: [off, 0], flash: [Math.PI, 0] });
    const facts = picture.facts!();
    expect(Number(reading(facts, 'Brightest in the lens'))).toBeCloseTo(Math.abs(s), 1.9);
  }
  store.set({ hole: 0, time: 4.7, lens: [0, 0] });
  expect(reading(picture.facts!(), 'Brightest in the lens')).toBe('dark');
  expect(reading(picture.facts!(), 'Rays to its middle')).toBe('none');
});

test('however little light a large hole lets through, the lens shows it; its faintest echoes it does not', async () => {
  const { picture, store } = await onStage(globe, controls, front);
  const see = (hole: number, time: number) => {
    store.set({ hole, time });
    return reading(picture.facts!(), 'Brightest in the lens');
  };
  // The angles are those of the referee's program, with another solver, to 0.01.
  expect(Number(see(0.8, 9.221))).toBeCloseTo(0.983, 1.7);
  for (const [hole, time] of [
    [0.75, 9.3],
    [0.8, 3.142],
    [1, 3.142],
    [1, 9.377],
    [1.2, 3.142],
  ])
    // prettier-ignore
    expect(Number(see(hole, time)), `${hole} at ${time}`).toBeGreaterThan(0.95);
  expect(see(0.3, 11.622)).toBe('too weak to show');
});

test('the hand moves the lens, and the globe stays under it', async () => {
  const { picture, store } = await onStage(globe, controls, front);
  const move = picture.grab!({ x: 0, y: 0 })!;
  move({ x: 0.1, y: 0 });
  // The place 0.1 to the right on a globe that is seen from 12.
  const [a, e] = store.get().lens;
  const x = Math.sin(a);
  expect(x / (12 - Math.cos(a)) / 0.3).toBeCloseTo(0.1, 3);
  expect(e).toBeCloseTo(0, 6);
  expect(picture.grab!({ x: 0.9, y: 0.9 })).toBeUndefined();
});

test('the button finds the light that comes next', async () => {
  const { picture, store } = await onStage(globe, controls, { time: 5 });
  picture.act!.next();
  expect(store.get().time).toBeCloseTo(7.5539, 3);
  picture.act!.next();
  expect(store.get().time).toBeCloseTo(8.8911, 3);
});
