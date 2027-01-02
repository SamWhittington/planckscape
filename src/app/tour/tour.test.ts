import { expect, test } from 'vitest';
import { fromAddress, readState } from '../address';
import { ATLAS, entry } from '../atlas';
import { keeper } from '../store';
import { drifted, lasts, TOUR } from './stops';

test('the tour has seven stops and takes about a minute, and nobody has to read in haste', () => {
  // So the door says.
  expect(TOUR).toHaveLength(7);
  const all = TOUR.reduce((sum, s) => sum + lasts(s), 0);
  expect(all).toBeGreaterThan(50);
  expect(all).toBeLessThan(75);
  for (const s of TOUR) expect(s.words.split(' ').length / lasts(s), s.at).toBeLessThan(3);
  expect(TOUR.at(-1)!.words).toContain('thirty-one');
  expect(ATLAS).toHaveLength(31);
});

test.each(TOUR.map((s) => [s.at, s] as const))('the stop %s is there', async (at, stop) => {
  const { view: id, query } = fromAddress(`#/${at}`);
  const view = await entry(id)!.load();
  const given = readState(view.controls, query);
  const store = keeper(view, given as never);
  // Nothing in the address is unknown or had to be changed.
  for (const part of query.split('&').filter(Boolean)) expect(Object.keys(view.controls)).toContain(part.split('=')[0]); // prettier-ignore
  const state = store.get() as typeof given;
  for (const [k, v] of Object.entries(given))
    if (typeof v === 'object') v.forEach((x, i) => expect((state[k] as number[])[i]).toBeCloseTo(x, 4)); // prettier-ignore
  if (stop.press) expect(Object.keys(view.actions ?? {})).toContain(stop.press[0]);
  // It moves evenly, and stays within what the controls allow.
  expect(drifted(stop, state, 0)).toEqual(Object.fromEntries(Object.keys(stop.drift ?? {}).map((k) => [k, state[k]]))); // prettier-ignore
  const end = drifted(stop, state, 1);
  store.set(end as never);
  for (const [k, v] of Object.entries(end)) expect(store.get()[k as never]).toEqual(v);
  for (const k of Object.keys(stop.during ?? {})) expect(Object.keys(view.controls)).toContain(k);
});
