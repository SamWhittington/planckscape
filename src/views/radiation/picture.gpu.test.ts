import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { across, filmOf } from './film';
import picture, { packetOf } from './picture';
import { controls } from './view';

const SIZE = { width: 600, height: 400 };
/** The film comes from a worker, first coarse and then in full. */
async function seen(state: Parameters<typeof onStage<typeof controls>>[2] = {}) {
  const it = await onStage(picture, controls, state, { ...SIZE, samples: 2 });
  await expect.poll(() => it.picture.busy, { timeout: 20_000 }).toBe(false);
  it.stage.invalidate();
  it.draw(8);
  return it;
}

test('the light on the sheet lies where the wave is, and the horizon at its place', async () => {
  // From straight above, with all of the film past.
  const camera = [-Math.PI / 2, 1.5, 6.5];
  const { stage, store } = await seen({ camera, time: 1 });
  const eye = new Eye(0.3);
  eye.target.set(0, -0.06, 0);
  eye.turn(camera);
  const packet = packetOf(store.get());
  const film = filmOf(packet, 120, 700);
  const [w, h] = [1200, 800];
  const light = (c: number, r: number) => {
    const p = eye.project([1.72 * (2 * c - 1), 1.16 * (1 - 2 * r), 0]);
    const at = [w / 2 + p.x * (h / 2), h / 2 + p.y * (h / 2)].map(Math.round);
    return [...stage.read(at[0] - 2, at[1] - 2, 5, 5)].reduce((s, x, i) => (i % 4 < 3 ? s.with(i % 4, s[i % 4] + x / 25) : s), [0, 0, 0]); // prettier-ignore
  };
  // Compared over a net of places: bright where the film says so. The ranks are compared, since the eye bends the scale.
  const pairs: [number, number][] = [];
  for (let i = 1; i < 20; i++)
    for (let j = 1; j < 14; j++) {
      const [c, r] = [0.04 + 0.046 * i, 0.06 + 0.066 * j];
      if (Math.abs(c - across(film, 0)) < 0.02) continue;
      let sum = 0;
      const [x, y] = [Math.floor(c * 700), Math.floor(r * 120)];
      for (let a = -6; a <= 6; a++) for (let b = -1; b <= 1; b++) sum += film.data[4 * ((y + b) * 700 + x + a) + 1]; // prettier-ignore
      pairs.push([sum, light(c, r)[0]]);
    }
  const rank = (k: 0 | 1) => {
    const order = pairs.map((_, i) => i).sort((a, b) => pairs[a][k] - pairs[b][k]);
    const out: number[] = [];
    order.forEach((i, n) => (out[i] = n));
    return out;
  };
  const [a, b] = [rank(0), rank(1)];
  const middle = (pairs.length - 1) / 2;
  const dot = a.reduce((s, x, i) => s + (x - middle) * (b[i] - middle), 0);
  const size = a.reduce((s, x) => s + (x - middle) ** 2, 0);
  expect(dot / size).toBeGreaterThan(0.8);
  // The red line: more red than what lies beside it, where the sheet is dark.
  const here = light(across(film, 0), 0.96);
  const beside = light(across(film, 0) + 0.03, 0.96);
  expect(here[0]).toBeGreaterThan(4 * beside[0]);
});

test('the words and the beads are there as soon as the film is', async () => {
  const { stage, picture: p } = await seen({ time: 0.5 });
  const eye = new Eye(0.3);
  eye.target.set(0, -0.06, 0);
  eye.turn([...controls.camera.value]);
  const at = eye.project([-1.72, 0, 0]);
  const [x, y] = [600 + at.x * 400, 400 + at.y * 400].map(Math.round);
  // A golden bead at the left end of the present: bright, with more red than blue.
  const around = [...stage.read(x - 5, y - 5, 10, 10)];
  const most = [0, 2].map((k) => Math.max(...around.filter((_, i) => i % 4 === k)));
  expect(most[0]).toBeGreaterThan(0.3);
  expect(most[0]).toBeGreaterThan(1.3 * most[1]);
  expect(p.words!()).toContain('0.2901');
});

test('the present is dragged by its line; beside it the eye turns', async () => {
  const { store, picture: p } = await seen({ time: 0.5 });
  const eye = new Eye(0.3);
  eye.target.set(0, -0.06, 0);
  eye.turn(store.get().camera);
  const at = (time: number, x = 0.5) => eye.project([x, 1.16 * (1 - 2 * time), 0]);
  const hold = p.grab!(at(0.5))!;
  hold(at(0.8));
  expect(store.get().time).toBeCloseTo(0.8, 3);
  hold(at(0.8));
  expect(store.get().time).toBeCloseTo(0.8, 3);
  hold({ x: 0, y: 0.99 });
  expect(store.get().time).toBe(0);
  hold({ x: 0, y: -0.99 });
  expect(store.get().time).toBeGreaterThan(0.95);
  p.drop?.();
  expect(p.grab!(at(0.1))).toBeUndefined();
});

test('the readings are those of the packet, and the film runs once when it is asked to', async () => {
  const { store, picture: p } = await seen({ energy: 3 });
  const fact = (name: string) => p.facts!().find((f) => f.name === name)!.value;
  expect(fact('Particles made')).toBe('0.05555');
  expect(fact('By Hawking’s law')).toBe('0.05555');
  p.act!.run();
  expect(store.get().time).toBe(0);
  let n = 0;
  for (; p.urged && n < 2000; n++) p.step!(1 / 30);
  expect(store.get().time).toBe(1);
  expect(n / 30).toBeGreaterThan(10);
});
