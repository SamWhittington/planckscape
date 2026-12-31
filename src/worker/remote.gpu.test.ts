import { expect, test } from 'vitest';
import type { Work } from './fixture';
import { remote } from './remote';

const start = () =>
  remote<Work>(new Worker(new URL('./fixture.ts', import.meta.url), { type: 'module' }));

test('a worker answers, with arrays that are not copied', async () => {
  const work = start();
  const { total, twice } = await work.ask('sum', new Float64Array([1, 2, 3]));
  expect(total).toBe(6);
  expect([...twice]).toEqual([2, 4, 6]);
  await expect(work.ask('broken')).rejects.toThrow('as expected');
  work.dispose();
});

test('of requests that pile up only the last is computed', async () => {
  const work = start();
  const seen: string[] = [];
  const ask = (name: string) => void work.ask('slow', 60, name).then((x) => seen.push(x));
  ask('first');
  ask('second');
  ask('third');
  await work.ask('slow', 1, 'last').then((x) => seen.push(x));
  expect(seen).toEqual(['first', 'last']);
  expect(work.busy).toBe(false);
  work.dispose();
});
