import { expect, test } from 'vitest';
import { onStage } from './onstage';
import type { Controls, Point, View } from './view';

const views = import.meta.glob<View>('../views/*/view.ts', { import: 'default' });

/** What a hand does, by the share of its way: it sets a control, or pulls at the thing that lies nearest to a place. */
type Hand = (share: number) => Record<string, number>;
interface Pull {
  view: string;
  name: string;
  scene?: string;
  sets?: Hand;
  takes?: { at: Point; by: Point };
  /** By how much the light of a frame may differ from that before at most, as a share of all the light. */
  most: number;
}
const PULLS: Pull[] = [
  { view: 'branes', name: 'the share of f', sets: (t) => ({ share: 0.5 + 0.3 * t }), most: 0.05 },
  { view: 'branes', name: 'the phase', sets: (t) => ({ phase: 60 + 80 * t }), most: 0.055 },
  { view: 'branes', name: 'a bead', takes: { at: { x: 0.1, y: 0.1 }, by: { x: 0.35, y: 0.2 } }, most: 0.1 }, // prettier-ignore
  { view: 'k3', name: 'its necks', takes: { at: { x: 0.15, y: 0.05 }, by: { x: 0.25, y: 0.15 } }, most: 0.14 }, // prettier-ignore
  { view: 'k3', name: 'its windows', scene: 'Six windows', takes: { at: { x: 0, y: 0 }, by: { x: -0.12, y: -0.1 } }, most: 0.15 }, // prettier-ignore
  { view: 'films', name: 'a region', takes: { at: { x: 0.45, y: -0.25 }, by: { x: 0.45, y: 0.05 } }, most: 0.12 }, // prettier-ignore
  { view: 'films', name: 'a rim', takes: { at: { x: -0.05, y: -0.05 }, by: { x: 0.25, y: 0.1 } }, most: 0.13 }, // prettier-ignore
  { view: 'trees', name: 'a pole', takes: { at: { x: -0.3, y: -0.5 }, by: { x: 0.4, y: 0.3 } }, most: 0.25 }, // prettier-ignore
];
/** Frames while the hand moves, and how long those may take that come before a worker has answered (ms). */
const FRAMES = 60;
const PAUSE = 25;

test.each(PULLS.map((p) => [`${p.view}, ${p.name}`, p] as const))(
  'no frame leaps while one pulls at %s',
  async (_, { view: id, scene, sets, takes, most }) => {
    const view = await views[`../views/${id}/view.ts`]();
    const { default: make } = await view.picture();
    const { stage, store, picture } = await onStage<Controls>(make, view.controls, scene ? view.scenes[scene] : {}, { repair: view.repair, samples: 1, width: 400, height: 400 }); // prettier-ignore
    if (sets) store.set(sets(0) as object);
    await expect.poll(() => (stage.settle(1), picture.busy ?? false)).toBe(false);
    // With all the light that a picture at rest has.
    stage.settle(16);
    /** The picture as it moves, in squares of some pixels: thin lines that shift by less are no leap. */
    const look = (): Float32Array => {
      const { width, height } = stage.settle(1, false);
      const light = stage.read(0, 0, width, height);
      const size = 20;
      const out = new Float32Array((width / size) * (height / size));
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const at = 4 * (y * width + x);
          // As the eye sees it: bright lamps count no more than what is white.
          const green = Math.min(1, light[at + 1]);
          out[Math.floor(y / size) * (width / size) + Math.floor(x / size)] += green / size ** 2;
        }
      return out;
    };
    let hold: ((to: Point) => void) | undefined;
    let from: Point = { x: 0, y: 0 };
    if (takes) {
      // The nearest place where there is something to take.
      const places = Array.from({ length: 41 * 41 }, (_, i) => ({ x: (i % 41) / 20 - 1, y: Math.floor(i / 41) / 20 - 1 })); // prettier-ignore
      const far = (p: Point) => Math.hypot(p.x - takes.at.x, p.y - takes.at.y);
      for (from of places.sort((a, b) => far(a) - far(b))) if ((hold = picture.grab?.(from))) break;
      expect(hold, 'something to take').toBeDefined();
    }
    const leaps: number[] = [];
    // Lent, the stage stands still: time goes on here alone.
    await stage.lend(async () => {
      let last = look();
      const all = last.reduce((a, b) => a + b, 0);
      for (let k = 1; k <= FRAMES + 30; k++) {
        const t = Math.min(1, k / FRAMES);
        if (sets) store.set(sets(t) as object);
        if (takes && k <= FRAMES) hold!({ x: from.x + t * takes.by.x, y: from.y + t * takes.by.y });
        if (takes && k === FRAMES) picture.drop?.();
        await new Promise((next) => setTimeout(next, PAUSE));
        picture.step?.(1 / 60);
        const now = look();
        leaps.push(now.reduce((sum, x, i) => sum + Math.abs(x - last[i]), 0) / all);
        last = now;
      }
    });
    const [leap, sum] = [Math.max(...leaps), leaps.reduce((a, b) => a + b, 0)];
    console.info(`${id}: ${(100 * leap).toFixed(1)} % at most, ${(100 * sum).toFixed(0)} % in all`);
    expect(sum, 'something moved').toBeGreaterThan(0.1);
    expect(leap, leaps.map((x) => (100 * x).toFixed(1)).join(' ')).toBeLessThan(most);
  },
  120_000,
);
