import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import type { Vec3 } from '../../kernel/types';
import { bubble, clusters, places } from './bubble';
import bubbles from './picture';
import { controls } from './view';

const SIZE = 400;
const camera = [-1.35, 0.25, 9];

/** Whether a ray enters the bubble over the line from a to b, drawn from bead to bead. */
function enters(a: Vec3, b: Vec3, others: Vec3[], constant: number, eye: Eye) {
  const s = bubble(a, b, others, constant)!;
  const scale = s.distance / s.height;
  const outline = s.knots.flatMap((k, i, all) => [
    [k.z, k.square],
    ...(all[i + 1] ? [[(k.z + all[i + 1].z) / 2, k.middle]] : []),
  ]);
  const [from, way] = [new Vector3(...a), new Vector3(...b).sub(new Vector3(...a)).normalize()];
  return (at: { x: number; y: number }): boolean => {
    const d = eye.ray(at);
    for (let t = 4; t < 14; t += 0.004) {
      const p = eye.place.clone().addScaledVector(d, t).sub(from);
      const z = p.dot(way);
      const i = outline.findIndex(([h]) => h * scale > z);
      if (i < 1) continue;
      const [[z0, r0], [z1, r1]] = [outline[i - 1], outline[i]];
      const square = r0 + ((r1 - r0) * (z / scale - z0)) / (z1 - z0);
      if (p.lengthSq() - z * z < square * scale * scale) return true;
    }
    return false;
  };
}

test('the outline of a bubble with a neck is where the metric puts it', async () => {
  // The other bubble hangs between the last two, on the right.
  const beads = [-2.2, 0, 0, 2.2, 0, 0, 0.3, 0.1, 0.42];
  const list = places(beads);
  const { stage, light } = await onStage(
    bubbles,
    controls,
    { beads, camera, constant: 0.5 },
    { width: SIZE, height: SIZE },
  );
  const eye = new Eye(0.3);
  eye.turn(camera);
  const inside = enters(list[0], list[1], [list[2]], 0.5, eye);
  let edges = 0;
  const spans: number[] = [];
  for (const x of [230, 270, 310, 350, 390]) {
    const at = (y: number) => ({ x: (x + 0.5 - SIZE) / SIZE, y: (y + 0.5 - SIZE) / SIZE });
    const theory = Array.from({ length: 2 * SIZE }, (_, y) => inside(at(y)));
    spans.push(theory.filter(Boolean).length);
    const column = light(x, 0, 1, 2 * SIZE).map((g, i) => {
      const [r, , b] = stage.read(x, i, 1, 1);
      return Math.max(g, r, b);
    });
    for (const [first, step] of [
      [theory.indexOf(true), 1],
      [theory.lastIndexOf(true), -1],
    ]) {
      expect(first).toBeGreaterThan(10);
      let seen = first - 14 * step;
      while (column[seen] < 0.05) seen += step;
      expect(Math.abs(seen - first), `column ${x}`).toBeLessThanOrEqual(2);
      edges++;
    }
  }
  expect(edges).toBe(10);
  expect(spans[4], 'the neck').toBeLessThan(0.9 * spans[1]);
});

test('a bead in the hand leaps to another, and the gauge group grows', async () => {
  const { store, picture, draw } = await onStage(bubbles, controls, {
    beads: [-2, 0, 0, 0, 0, 1, 2, 0, 0],
    camera,
  });
  const eye = new Eye(0.3);
  eye.turn(camera);
  const hold = picture.grab!(eye.project([2, 0, 0]))!;
  hold(eye.project([-1.98, 0, 0.04])); // seen beside the first bead, though not as far away
  draw();
  expect(picture.facts!().find((f) => f.name === 'Gauge algebra')!.value).toBe('su(2) ⊕ u(1)');
  expect(clusters(places(store.get().beads))).toEqual([2, 1]);
});
