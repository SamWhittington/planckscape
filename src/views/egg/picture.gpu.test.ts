import { afterEach, expect, test } from 'vitest';
import { initial, Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { Stage } from '../../gpu/stage';
import { heights, type Four } from '../../recoupling/node';
import { Shapes } from '../../recoupling/space';
import egg from './picture';
import { controls } from './view';

type S = StateOf<typeof controls>;
const [WIDTH, HEIGHT] = [400, 400];
const host = document.createElement('div');
host.style.cssText = `width: ${WIDTH}px; height: ${HEIGHT}px; position: fixed; left: 0; top: 0`;
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

test.each<[Four, number]>([
  [[6, 6, 6, 7], 0],
  [[7, 9, 14, 10], 0],
  [[7, 9, 14, 10], 0.6],
])(
  'gold lies where the volume is allowed, to a pixel: spins %s, curvature %f',
  async (node, lambda) => {
    stage = new Stage(host);
    stage.playing = false;
    await expect.poll(() => stage!.width).toBe(WIDTH);
    const [a, b, c, d] = node;
    const store = new Store<S>({
      ...initial(controls),
      a,
      b,
      c,
      d,
      lambda,
      sharp: 'shape',
      shape: [0.5, 1],
      camera: [4.4, 0.12, 5.2],
    });
    let picture!: ViewPicture<S>;
    stage.show((s) => {
      picture = egg(s, store);
      picture.set(store.get(), new Set(Object.keys(store.get()) as never));
      return picture;
    });
    stage.settle(16);
    const areas = node.map((j) => j + 0.5) as unknown as Four;
    const r = lambda ? Math.round((4 * Math.max(...areas)) / lambda) : Infinity;
    const shapes = new Shapes(areas, r);
    const [low, high] = shapes.ends;
    // Down the picture where the egg is, away from the window: by theory the height at each pixel, found
    // by the hand of the view and the coordinates of its state; and how golden the pixel is.
    const x = Math.round(2 * WIDTH * 0.31);
    const rows = Array.from({ length: 2 * HEIGHT }, (_, y) => {
      const at = { x: (x + 0.5 - WIDTH) / WIDTH, y: (y + 0.5 - HEIGHT) / HEIGHT };
      const hold = picture.grab!(at);
      if (!hold) return null;
      store.set({ shape: [0.5, 0.123] });
      hold(at);
      const [p, turn] = store.get().shape;
      const [red, , blue] = stage!.read(x, y, 1, 1);
      return { y, q: shapes.place(low + (high - low) * p, turn)[2], gold: red / (blue + 0.02) };
    }).filter((row) => row !== null);
    expect(rows.length).toBeGreaterThan(200);
    const levels = heights(node, r).flatMap((q) => (q ? [q, -q] : [0]));
    let found = 0;
    for (const q of levels) {
      const i = rows.findIndex((row, k) => k > 0 && (rows[k - 1].q - q) * (row.q - q) <= 0);
      if (i < 8 || i > rows.length - 9) continue;
      // The gold of a ring, as its middle: the mean place of what is more golden than the enamel beside it.
      const near = rows.slice(i - 6, i + 7);
      const enamel = Math.min(...near.map((row) => row.gold));
      const weight = near.map((row) => Math.max(0, row.gold - enamel - 0.3));
      const sum = weight.reduce((s, w) => s + w, 0);
      expect(sum, `a ring at ${q}`).toBeGreaterThan(0.5);
      const middle = near.reduce((s, row, k) => s + row.y * weight[k], 0) / sum;
      expect(Math.abs(middle - rows[i].y), `the ring at ${q}`).toBeLessThan(2);
      found++;
    }
    expect(found).toBeGreaterThan(levels.length / 2);
  },
);
