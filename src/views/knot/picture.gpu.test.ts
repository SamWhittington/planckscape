import { WebGLRenderer } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { onCard } from '../../gpu/compute';
import * as kernel from './kernel';
import source from './kernel.ts?glsl';
import knot from './picture';
import { universeOf } from './universe';
import { controls } from './view';

test('the card walks through walls as 64 bits do', () => {
  const gl = new WebGLRenderer().getContext() as WebGL2RenderingContext;
  for (const mass of [0.22, 1 / 6, 0.14]) {
    const space = universeOf(mass);
    space.walls.forEach((l, i) => (kernel.walls[i] = l));
    space.moves.flat().forEach((r, i) => (kernel.moves[i] = r));
    space.lines.forEach((l, i) => (kernel.lines[i] = l));
    const rays = Array.from({ length: 200 }, (_, i) => {
      const [z, f] = [(i + 0.5) / 100 - 1, 2.4 * i];
      return [
        Math.sqrt(1 - z * z) * Math.cos(f),
        Math.sqrt(1 - z * z) * Math.sin(f),
        z,
        0,
      ] as const;
    });
    const walk = `Ray walk(vec4 d) {
      Ray r = tidy(bend.x, vec4(0, 0, 0, 1), d);
      for (int i = 0; i < 5; i++) {
        Reach w = leaves(r.m0, r.m1);
        r = onwards(bend.x, r.m0, r.m1, reach(bend.x, w.m0));
        r = enters(bend.x, r.m0, r.m1, w.m1);
      }
      return r;
    }`;
    const answer = onCard(
      gl,
      `uniform vec4 bend;\n${source} ${walk}`,
      'walk(x(0)).m0',
      rays.flat(),
      1,
      {
        bend: [space.k, 0, 0, 0],
        walls: kernel.walls.flat(),
        moves: kernel.moves.flat(),
        lines: kernel.lines.flat(),
      },
    );
    let off = 0;
    rays.forEach((d, i) => {
      let [p, v] = kernel.tidy(space.k, [0, 0, 0, 1], d);
      for (let n = 0; n < 5; n++) {
        const [T, wall] = kernel.leaves(p, v);
        [p, v] = kernel.onwards(space.k, p, v, kernel.reach(space.k, T));
        [p, v] = kernel.enters(space.k, p, v, wall);
      }
      if (Math.max(...p.map((x, a) => Math.abs(x - answer[4 * i + a]))) > 2e-3) off++;
    });
    // Rays that pass an edge may take the other wall.
    expect(off, `${mass}`).toBeLessThan(4);
  }
});

test('in flat space the particle is as wide in the picture as the cube of the theorem says', async () => {
  // Volume 2/3, the particle at the distance 1/3 from the middle (Hilden, Lozano and Montesinos).
  const distance = (1 / 3) * 1.5 ** (1 / 3);
  const thick = 0.05;
  // From the middle straight up at the second line; it runs along (-a, 1, 0) with a^2 = 1/2.
  const { light } = await onStage(
    knot,
    controls,
    { mass: 1 / 6, thick, films: false, place: [0, 0, 0], gaze: [0, 0, 0, 1] },
    { width: 400, height: 400, samples: 16 },
  );
  const half = Math.tan(Math.asin(thick / distance)) / 0.85;
  // Along a row through the middle the rod is cut at a slant: its angle to the row is that of (-a, 1).
  const slant = Math.sin(Math.atan2(1, -Math.SQRT1_2));
  const row = light(0, 400, 800);
  const dark = Math.min(...row);
  const from = Math.round(400 - (400 * half) / slant);
  const to = Math.round(400 + (400 * half) / slant);
  const edge = (i: number) => Math.abs(row[i + 3] - row[i - 3]);
  const near = (i: number) => Math.max(...Array.from({ length: 9 }, (_, j) => edge(i + j - 4)));
  const typical = [...row.keys()]
    .slice(60, 180)
    .map(edge)
    .sort((a, b) => a - b)[60];
  expect(near(from)).toBeGreaterThan(4 * typical);
  expect(near(to)).toBeGreaterThan(4 * typical);
  expect(dark).toBeGreaterThanOrEqual(0);
});

test('one may float for long and stays in the universe, and the wave is there', async () => {
  const { picture } = await onStage(knot, controls);
  for (let i = 0; i < 300; i++) picture.step!(0.1);
  await expect.poll(() => picture.figure!()?.lines.length, { timeout: 8000 }).toBeGreaterThan(4);
  expect(picture.facts!()[1].value).toBe('72.00°');
});
