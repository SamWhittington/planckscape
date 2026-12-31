import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { lattice, seen } from './cloud';
import atoms from './picture';
import { controls } from './view';

test('the beads of the lattice lie where the boost puts them', async () => {
  const [width, height] = [900, 450];
  const camera = [-Math.PI / 2, 1.5, 3.6];
  const rapidity = 0.6;
  const { light } = await onStage(
    atoms,
    controls,
    { rapidity, camera },
    { width, height, samples: 12 },
  );
  const eye = new Eye(0.3);
  eye.turn([camera[0], camera[1], camera[2] * 1.12]);
  const all = seen(lattice, rapidity, 11).filter(
    ([u, v]) => Math.max(Math.abs(u), Math.abs(v)) < 9,
  );
  let lit = 0;
  for (const [u, v] of all) {
    const { x, y } = eye.project(new Vector3((u - v) / 22 - 1.06, (u + v) / 22, 0.0165));
    if (
      light(Math.round(width + x * height) - 1, Math.round(height + y * height) - 1, 3, 3).some(
        (l) => l > 0.05,
      )
    )
      lit++;
  }
  expect(all.length).toBeGreaterThan(250);
  expect(lit / all.length).toBeGreaterThan(0.97);
});

test('the hand flies, a touch chooses another atom, and cold makes few layers', async () => {
  const { picture, store, draw } = await onStage(atoms, controls, {}, { width: 900, height: 450 });
  const drag = picture.grab!({ x: 0, y: 0 } as never)!;
  drag({ x: 0.5, y: 0 } as never);
  expect(store.get().rapidity).toBeCloseTo(0.8, 5);
  const before = store.get().chosen;
  picture.tap!({ x: 1, y: 0.1 } as never);
  expect(store.get().chosen).not.toEqual(before);
  store.set({ room: 'cool', cold: 2, age: 0.5 });
  while (picture.busy) draw(4);
  expect(Number(picture.facts!()[0].value)).toBeLessThan(6);
}, 30000);
