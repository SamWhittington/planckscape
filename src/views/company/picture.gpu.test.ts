import { afterEach, expect, test } from 'vitest';
import gold from '../../../oracles/company.json';
import { initial, Store } from '../../app/store';
import type { StateOf } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Stage } from '../../gpu/stage';
import { fate, pace, start, stride } from '../../light/bps';
import { arrange, REST } from '../../light/bps-holes';
import company from './picture';
import view, { controls } from './view';

const [WIDTH, HEIGHT] = [500, 300];
/** Tangent of half the angle that the picture shows. */
const WIDE = 0.36;
const host = document.createElement('div');
host.style.cssText = `width: ${WIDTH}px; height: ${HEIGHT}px; position: fixed; left: 0; top: 0`;
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

/** Draws the view in a state, and reads the light of one row or column of pixels. */
async function draw(state: Partial<StateOf<typeof controls>>, samples = 12) {
  stage?.dispose();
  stage = new Stage(host);
  stage.playing = false;
  await expect.poll(() => stage!.width).toBe(WIDTH);
  const store = new Store(view.repair!({ ...initial(controls), ...state }), view.repair);
  stage.show((s) => {
    const p = company(s, store);
    p.set(store.get(), new Set(Object.keys(store.get()) as never));
    return p;
  });
  // The files of the sky arrive in their time.
  await expect
    .poll(() => stage!.renderer.info.memory.textures, { timeout: 5000 })
    .toBeGreaterThan(5);
  await new Promise((next) => setTimeout(next, 300));
  stage.settle(samples);
  return (x: number, y: number, w: number, h: number) => stage!.read(x, y, w, h);
}

test('on the line through a pair, dark and sky are where the geodesics of the metric end', async () => {
  const read = await draw({ camera: [-Math.PI / 2, 0, 22] }, 24);
  const row = read(0, HEIGHT, 2 * WIDTH, 1);
  /** Pixels from the left edge to where the angle from the middle has this tangent. */
  const at = (tan: number) => WIDTH + (tan / WIDE) * HEIGHT;
  const stretches = gold.dark.flatMap(([from, to]) => [
    [at(from), at(to)],
    [at(-to), at(-from)],
  ]);
  let [black, sky] = [0, 0];
  for (let i = 0; i < 2 * WIDTH; i++) {
    const light = row[4 * i + 1];
    // Of a pixel that lies a quarter of its width inside, all samples are dark; if one is not, some are lit.
    if (stretches.some(([from, to]) => i > from + 0.25 && i + 1 < to - 0.25)) {
      expect(light, `pixel ${i}`).toBe(0);
      black++;
    } else if (stretches.every(([from, to]) => i + 1 < from || i > to)) {
      expect(light, `pixel ${i}`).toBeGreaterThan(0);
      sky++;
    }
  }
  expect(black).toBeGreaterThan(500);
  expect(sky).toBeGreaterThan(400);
});

/** Gold against blue on the lower half of the middle column, for two holes of mass 1 seen from above. */
const column = async (d: number) => {
  const holes = [0, 0, -d / 2, 1, 0, 0, d / 2, 1];
  const read = await draw({ holes, camera: [0, ABOVE, FAR] }, 12);
  const light = read(WIDTH, 0, 1, HEIGHT);
  return Array.from({ length: HEIGHT }, (_, i) => light[4 * i] - 2 * light[4 * i + 2]);
};
const [ABOVE, FAR] = [1.3, 25];

test('the golden ring appears where light from its place goes to the eye', async () => {
  const gold = await column(1);
  // In 64 bits: the line of sight, below the middle, that passes the ring at √3/2 m most closely.
  const c = arrange(
    [-0.5, 0.5].map((z) => ({ at: [0, 0, z], charges: REST }) as const),
    REST,
  );
  const eye = new Eye(WIDE);
  eye.turn([0, ABOVE, FAR]);
  const miss = (y: number) => {
    let r = start(eye.place.toArray(), eye.ray({ x: 0, y }).toArray(), c.far, 2, true);
    let least = 1;
    for (let i = 0; i < 400 && !fate(r, c.whole); i++) {
      r = stride(r, pace(r) / 10, c.far, 2, true);
      const [x, u, z] = r[0];
      least = Math.min(least, Math.hypot(Math.hypot(x, u) - Math.sqrt(3) / 2, z));
    }
    return least;
  };
  const rows = Array.from({ length: HEIGHT }, (_, i) => miss((i + 0.5 - HEIGHT) / HEIGHT));
  const place = rows.indexOf(Math.min(...rows));
  const brightest = gold.indexOf(Math.max(...gold));
  expect(Math.max(...gold)).toBeGreaterThan(0.15);
  expect(Math.abs(brightest - place)).toBeLessThan(2);
});

test('closer than √(16/27) m and further than √(32/27) m the holes keep no light', async () => {
  for (const d of [0.76, 1.1]) expect(Math.max(...(await column(d)))).toBeLessThan(0.01);
});
