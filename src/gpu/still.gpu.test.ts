import { expect, test } from 'vitest';
import { onStage } from '../app/onstage';
import type { Controls, View } from '../app/view';
import { still } from './still';
import type { Stage } from './stage';

const views = import.meta.glob<View>('../views/*/view.ts', { import: 'default' });
const SIZE = [480, 270] as const;
const TILE = [130, 100] as const;
/** Side of the blocks in which two pictures are compared (pixels): grain is gone in their mean, a seam is not. */
const BLOCK = 6;
const go = new AbortController().signal;

const blocks = async (stage: Stage, tile: readonly [number, number]) => {
  const canvas = await still(stage, SIZE, 16, go, undefined, tile);
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, ...SIZE);
  const across = SIZE[0] / BLOCK;
  const means = new Float32Array((across * SIZE[1]) / BLOCK);
  for (let i = 0; i < SIZE[0] * SIZE[1]; i++) {
    const [x, y] = [i % SIZE[0], Math.floor(i / SIZE[0])];
    const at = Math.floor(y / BLOCK) * across + Math.floor(x / BLOCK);
    means[at] += (data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) / 3 / BLOCK ** 2;
  }
  return means;
};
const open = async (load: () => Promise<View>) => {
  const { controls, picture } = await load();
  const { default: make } = await picture();
  return onStage<Controls>(make, controls);
};

test.each(Object.entries(views).map(([path, load]) => [path.split('/')[2], load] as const))(
  'a still has no seams: %s',
  async (_, load) => {
    const { stage } = await open(load);
    stage.invalidate();
    await expect.poll(() => 'still' in stage.canvas.dataset).toBe(true);
    const [whole, tiles] = [await blocks(stage, SIZE), await blocks(stage, TILE)];
    expect(Math.max(...whole) - Math.min(...whole)).toBeGreaterThan(20);
    // Where they differ, and by how much, if they do.
    const seams = [...whole].flatMap((x, i) =>
      Math.abs(x - tiles[i]) < 3 ? [] : [[i, x, tiles[i]]],
    );
    expect(seams).toEqual([]);
  },
);

test('a still can be stopped, and the stage goes on', async () => {
  const { stage } = await open(views['../views/egg/view.ts']);
  const stop = new AbortController();
  const shares: number[] = [];
  const done = (share: number) => {
    shares.push(share);
    stop.abort();
  };
  await expect(still(stage, SIZE, 1, stop.signal, done, TILE)).rejects.toThrow();
  expect(shares).toHaveLength(1);
  await expect.poll(() => stage.canvas.dataset.still).toBe('');
});
