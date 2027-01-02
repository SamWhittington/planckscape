import { describe, expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import type { StateOf } from '../../app/view';
import type { Vec2 } from '../../kernel/types';
import penrose from './picture';
import { spaceOf } from './spaces';
import view, { controls } from './view';

type S = StateOf<typeof controls>;
const [WIDTH, HEIGHT] = [500, 300];
const REST = [1, 0, 0, 0, 0, 0];
/** The picture with the sky in place: until its files are there it is not at rest. */
async function draw(state: Partial<S>, samples = 8, size = [WIDTH, HEIGHT]) {
  const it = await onStage(penrose, controls, state, { width: size[0], height: size[1], samples: 1, repair: view.repair }); // prettier-ignore
  it.stage.invalidate();
  await expect.poll(() => 'still' in it.stage.canvas.dataset).toBe(true);
  it.draw(samples);
  /** Red, green and blue at a place of the picture, whose height is 2. */
  const colour = (x: number, y: number) => {
    const at = [size[0] + x * Math.min(...size), size[1] + y * Math.min(...size)].map(Math.round);
    return [...it.stage.read(at[0] - 1, at[1] - 1, 3, 3)].reduce((sum, c, i) => {
      if (i % 4 < 3) sum[i % 4] += c / 9;
      return sum;
    }, [0, 0, 0]); // prettier-ignore
  };
  return { ...it, colour };
}

test.each([
  [0.015, 4.05],
  [0.03, 3.5],
])(
  'the hole in the window is as large as theory says, where space grows by %f',
  async (growth, r) => {
    const wide = 2.4;
    const state = { space: 'island', growth, show: 'window', lanterns: false, nets: false, gaze: [0, 0, wide], flight: [0, 0, r, 0, 1, 0, ...REST] } as const; // prettier-ignore
    const { light } = await draw(state, 12);
    const row = light(0, HEIGHT, 2 * WIDTH);
    // All that comes from the past of the hole has one dull colour.
    const dull = row[WIDTH];
    const same = (x: number) => Math.abs(x / dull - 1) < 1e-3;
    let [west, east] = [WIDTH, WIDTH];
    while (same(row[west])) west--;
    while (same(row[east])) east++;
    // Light can circle at r = 3M; the angle of that which hardly escapes from there:
    const f = (r: number) => 1 - 2 / r - growth * r * r;
    const sine = (3 / Math.sqrt(f(3)) / r) * Math.sqrt(f(r));
    const across = (2 * HEIGHT * Math.tan(Math.asin(sine))) / wide;
    expect(Math.abs(east - west - 1 - across)).toBeLessThan(2.5);
  },
);

test('a traveller who goes fast sees the stars ahead brighter and bluer', async () => {
  const look = async (rapidity: number, yaw: number) => {
    const flight = [0, 0, 6, 0, Math.cosh(rapidity), Math.sinh(rapidity), ...REST];
    const { stage } = await draw(
      { space: 'flat', show: 'window', lanterns: false, gaze: [yaw, 0, 0.8], flight },
      6,
    );
    const { width, height } = stage.settle(6);
    const all = stage.read(0, 0, width, height);
    const sum = [0, 1, 2].map((k) => all.reduce((s, c, i) => s + (i % 4 === k ? c : 0), 0));
    return sum[2] / sum[0];
  };
  // Outwards, where they go, and inwards.
  expect(await look(1, Math.PI)).toBeGreaterThan(1.5 * (await look(0, Math.PI)));
  expect(await look(1, 0)).toBeLessThan(0.7 * (await look(0, 0)));
});

describe('the diagram', () => {
  // Flat space: a triangle between X = 0 and 1, and T = 0 and 2, in a picture that is 2 high.
  const size = [300, 600];
  const scale = Math.min((2 - (42 * 2) / 300) / 1, (4 - (62 * 2) / 300) / 2);
  const seen = ([X, T]: Vec2): Vec2 => [(X - 0.5) * scale, (T - 1) * scale];
  const state = { space: 'flat', show: 'map', flight: [0, 0, 6, 0, 1, 0, ...REST] } as const;

  test('shows what can have reached an event in blue and what it can reach in gold, and nothing else so', async () => {
    const { colour, store } = await draw(state, 8, size);
    const s = store.get();
    const space = spaceOf(s);
    const [X, T] = space.at(space.load(s.flight));
    const [past, future, beside] = [[-0.07, -0.3], [-0.07, 0.3], [0.2, 0.03]].map(([x, t]) => colour(...seen([X + x, T + t]))); // prettier-ignore
    expect(past[2]).toBeGreaterThan(2.5 * past[0]);
    expect(future[0]).toBeGreaterThan(1.7 * future[2]);
    expect(Math.abs(beside[0] / beside[2] - 1)).toBeLessThan(0.3);
  });

  test('has the traveller where the hand puts them, and nobody beyond its edge', async () => {
    const { store, picture } = await draw(state, 1, size);
    const where = () => {
      const s = store.get();
      const space = spaceOf(s);
      return space.at(space.load(s.flight));
    };
    const at = (p: Vec2) => ({ x: seen(p)[0], y: seen(p)[1] });
    const hold = picture.grab!(at([0.5, 0.95]))!;
    hold(at([0.4, 1.3]));
    expect(where()[0]).toBeCloseTo(0.4, 3);
    expect(where()[1]).toBeCloseTo(1.3, 3);
    // Beyond the edge there is no event: they stay as near as they can.
    hold(at([0.95, 1.9]));
    const [X, T] = where();
    expect(X + T).toBeLessThan(2);
    expect(X + T).toBeGreaterThan(1.9);
    picture.drop!();
  });

  test('has an arrow whose tip sets the speed, less than that of light', async () => {
    const { store, picture, stage } = await draw(state, 1, size);
    const s = store.get();
    const space = spaceOf(s);
    const [x, y] = seen(space.at(space.load(s.flight)));
    const pixel = stage.place(1, 0).x - stage.place(0, 0).x;
    // At rest the arrow points upwards along a line of equal radius.
    const [X, T] = space.at(space.load([0, 0, 6, 1e-3, 1, 0, ...REST]));
    const [X0, T0] = space.at(space.load(s.flight));
    const long = (52 * pixel) / Math.hypot(X - X0, T - T0);
    const tip = { x: x + long * (X - X0), y: y + long * (T - T0) };
    const hold = picture.grab!(tip)!;
    hold({ x: x + 1, y });
    const [, , , , E, p] = store.get().flight;
    // As steep as 0.985: its rapidity, and that of who rests there, whose path leans a little.
    expect(p / E).toBeGreaterThan(0.9);
    expect(p / E).toBeLessThan(1);
    picture.drop!();
  });
});

test('time carries the traveller to the singularity, and a journey begins anew', async () => {
  const { store, picture } = await draw({ flight: [0, 0, 3, 0, 1, 0, ...REST] }, 1);
  const begun = store.get().flight;
  for (let i = 0; i < 600 && picture.step!(1 / 30); i++);
  const fact = (name: string) => picture.facts!().find((f) => f.name === name)?.value;
  expect(fact('You are')).toBe('Black hole');
  expect(fact('Your journey')).toBe('ends at the singularity');
  expect(picture.step!(1)).toBe(false);
  // From rest at 3 M it takes half a cycloid: π √(27/8).
  expect(Number.parseFloat(fact('On your clock')!)).toBeCloseTo(Math.PI * Math.sqrt(27 / 8), 1);
  picture.act!.again();
  expect(store.get().flight.slice(0, 3)).toEqual(begun.slice(0, 3));
  expect(fact('Your journey')).toBeUndefined();
});

test('whoever orbits stays on the circle, and whoever hovers at their radius', async () => {
  const { store, picture } = await draw({ space: 'twins', flight: [0, 0, 9, 0, 1, 0, ...REST] }, 1);
  store.set({ space: 'hole', flight: [0, 0, 9, 0, 1, 0, ...REST] });
  picture.act!.circle();
  for (let i = 0; i < 90; i++) picture.step!(1 / 30);
  expect(store.get().flight[2]).toBeCloseTo(9, 3);
  expect(store.get().flight[6]).toBeLessThan(0.99);
  store.set({ engine: 'hover', flight: [0, 0, 5, 0, 1, 0, ...REST] });
  for (let i = 0; i < 90; i++) picture.step!(1 / 30);
  expect(store.get().flight[2]).toBeCloseTo(5, 3);
});

test.each(['Charged', 'de Sitter', 'Island', 'Rotating'])(
  'no frame flashes on the way through a horizon: %s',
  async (scene) => {
    const size = [240, 160];
    const { stage, picture, store } = await draw(
      { ...view.scenes[scene], show: 'window', lanterns: true },
      1,
      size,
    );
    const s = store.get();
    const space = spaceOf(s);
    // To a little before the first horizon, without drawing.
    const ours = space.where(space.load(s.flight));
    const there = () => space.where(space.load(store.get().flight));
    const before: (readonly number[])[] = [];
    while (there() === ours && picture.step!(1 / 60)) before.push(store.get().flight);
    store.set({ flight: before.at(-45)! });
    const look = (): Float32Array => {
      const { width, height } = stage.settle(1, false);
      const light = stage.read(0, 0, width, height);
      const [side, wide] = [20, width / 20];
      const out = new Float32Array((width * height) / side ** 2);
      for (let i = 0; i < width * height; i++)
        out[Math.floor(Math.floor(i / width) / side) * wide + Math.floor((i % width) / side)] +=
          Math.min(1, light[4 * i + 1]) / side ** 2;
      return out;
    };
    // The eye gets used to the light, and lanterns are lit, before anything is measured.
    for (let i = 0; i < 25; i++) look();
    let last = look();
    const leaps: number[] = [];
    for (let i = 0; i < 110 && picture.step!(1 / 60); i++) {
      const now = look();
      const all = now.reduce((a, b) => a + b, 1);
      leaps.push(now.reduce((sum, x, k) => sum + Math.abs(x - last[k]), 0) / all);
      last = now;
    }
    expect(there(), 'behind the horizon').not.toBe(ours);
    // Much may change, but never in one frame alone.
    leaps.slice(1, -1).forEach((leap, i) => {
      const beside = Math.max(leaps[i], leaps[i + 2]);
      expect(leap, `frame ${i + 1} of ${leaps.map((x) => (100 * x).toFixed(0)).join(' ')}`).toBeLessThan(0.1 + 1.8 * beside); // prettier-ignore
    });
  },
);

test('every one of the spacetimes is seen from its window, and no shader complains', async () => {
  const wrong: string[] = [];
  const { error, warn } = console;
  console.error = console.warn = (...all: unknown[]) =>
    void wrong.push(all.join(' ').slice(0, 300));
  try {
    const size = [240, 160];
    const { stage, store } = await draw({ show: 'window' }, 1, size);
    for (const [name, scene] of Object.entries(view.scenes)) {
      store.set(scene);
      const { width, height } = stage.settle(2);
      const light = stage.read(0, 0, width, height).filter((_, i) => i % 4 < 3);
      expect(light.every(Number.isFinite), name).toBe(true);
      expect(
        light.reduce((a, b) => Math.max(a, b), 0),
        name,
      ).toBeGreaterThan(0.1);
    }
  } finally {
    Object.assign(console, { error, warn });
  }
  expect(wrong).toEqual([]);
});
