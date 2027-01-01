import { expect, test } from 'vitest';
import { chance } from '../maths/random';
import { onStage } from './onstage';
import type { Controls, Point, State, View } from './view';

const views = import.meta.glob<View>('../views/*/view.ts', { import: 'default' });
/** Places where the hand tries to take something, along each side; things that it takes, and where it pulls each. */
const TRIES = 15;
const THINGS = 6;
const PULLS = 9;
const FAR = [0.2, 0.7, 4];

const numbersOf = (state: Partial<State>) =>
  Object.values(state).flatMap((v) => (typeof v === 'object' ? v : typeof v === 'number' ? v : []));
/** By how much two states differ at most, as a share. */
const apart = (a: State, b: State) => {
  const [x, y] = [numbersOf(a), numbersOf(b)];
  if (x.length !== y.length) return 1;
  return Math.max(...x.map((v, i) => Math.abs(v - y[i]) / (1 + Math.abs(v))));
};

test.each(Object.entries(views).map(([path, load]) => [path.split('/')[2], load] as const))(
  'whatever the hand takes and wherever it pulls: %s',
  async (name, load) => {
    const view = await load();
    const { default: make } = await view.picture();
    const random = chance(name.length).uniform;
    const between = (a: number, b: number) => a + (b - a) * random();
    const names = Object.keys(view.scenes);
    const { stage, store, picture, draw } = await onStage<Controls>(make, view.controls, {}, { repair: view.repair, samples: 1 }); // prettier-ignore

    // The store refuses what is no number: a picture must not even ask for it.
    const wrong: string[] = [];
    const set = store.set.bind(store);
    store.set = (patch) => {
      if (!numbersOf(patch).every(Number.isFinite)) wrong.push(JSON.stringify(patch).slice(0, 200));
      set(patch);
    };
    /** Something is to be seen, and all of it is light: the empty night behind the bodies has 0.02 at most. */
    const look = (what: string) => {
      const { width, height } = draw();
      const light = stage.read(0, 0, width, height).filter((_, i) => i % 4 < 3);
      const most = light.reduce((a, b) => Math.max(a, b), 0);
      expect(light.every(Number.isFinite), `${what}: light`).toBe(true);
      expect(most, `${what}: something to see`).toBeGreaterThan(0.05);
    };

    for (const scene of [names[0], names[1 + Math.floor(random() * (names.length - 1))]]) {
      store.set(view.scenes[scene]);
      // Some go on only while they are drawn.
      await expect.poll(() => (draw(), picture.busy ?? false)).toBe(false);
      const begin = store.get();
      const things: Point[] = [];
      for (let i = 0; i < TRIES ** 2; i++) {
        const at = { x: (i % TRIES) / (TRIES / 2) - 0.93, y: Math.floor(i / TRIES) / (TRIES / 2) - 0.93 }; // prettier-ignore
        if (picture.grab?.(at)) things.push(at);
        picture.drop?.();
      }
      for (let k = 0; k < Math.min(THINGS, things.length); k++) {
        store.set(begin);
        const at = things[Math.floor(random() * things.length)];
        const hold = picture.grab!(at);
        if (!hold) continue;
        for (let p = 0; p < PULLS; p++) {
          const far = FAR[p % FAR.length];
          const hand = { x: at.x + between(-far, far), y: at.y + between(-far, far) };
          const pull = () => hold(stage.nearest(hand), hand);
          pull();
          const then = store.get();
          // A hand that rests moves nothing.
          for (let again = 0; again < 3; again++) pull();
          expect(apart(then, store.get()), `${scene}: a hand at rest`).toBeLessThan(2e-3);
        }
        picture.drop?.();
        look(`${scene}, pulled`);
      }
      store.set(begin);
      for (const [right, up, factor] of [
        [9, 9, 50],
        [-9, -9, 0.01],
        [0.3, 3, 1e-3],
      ]) {
        picture.turn?.(right, up, factor);
        look(`${scene}, turned`);
      }
    }
    for (const act of Object.keys(view.actions ?? {})) {
      picture.act![act]();
      for (let i = 0; i < 4; i++) picture.step?.(0.5);
      look(act);
    }
    expect(wrong).toEqual([]);
  },
  // A machine with a slow card takes its time.
  600_000,
);
