import { describe, expect, test } from 'vitest';
import { fromAddress, readState, toAddress } from './address';
import { initial, keeper, Store } from './store';
import { camera, choice, numbers, slider, toggle } from './view';

const controls = {
  spin: slider(0, 0.998, 0.94, 'Spin', ''),
  disc: choice({ none: 'None', thin: 'Thin' }, 'thin', 'Disc', ''),
  rings: toggle(false, 'Rings', ''),
  camera: camera([0, 0.2, 26], [3, 100]),
  holes: numbers([1, 2, 3], [[-5, 5]], [3, 6]),
};
const start = initial(controls);

test('an address says only what is unusual, and gives it back', () => {
  expect(toAddress('hole', controls, start)).toBe('#/hole');
  const state = {
    ...start,
    spin: 0.5,
    disc: 'none' as const,
    rings: true,
    camera: [1, -0.5, 50],
    holes: [1, 1, 1, 2, 2, 2],
  };
  const address = toAddress('hole', controls, state);
  expect(address).toBe('#/hole?spin=0.5&disc=none&rings=yes&camera=1,-0.5,50&holes=1,1,1,2,2,2');
  const { view, query } = fromAddress(address);
  expect(view).toBe('hole');
  expect(readState(controls, query)).toEqual(state);
});

test('it keeps five digits of a number, or as many as a control asks for', () => {
  const fine = { at: numbers([0], [[-9, 9]], [1, 1], 8), eye: numbers([0], [[-9, 9]]) };
  const address = toAddress('hole', fine, { at: [Math.PI], eye: [Math.PI] });
  expect(address).toBe('#/hole?at=3.1415927&eye=3.1416');
});

describe('addresses typed by hand', () => {
  test.each([
    ['spin=7', { spin: 0.998 }],
    ['spin=-1', { spin: 0 }],
    ['spin=fast', {}],
    ['spin=', {}],
    ['spin=NaN', {}],
    ['spin=Infinity', {}],
    ['disc=toString', {}],
    ['disc=__proto__', {}],
    ['rings=1', {}],
    ['camera=0,9,1', { camera: [0, 1.55, 3] }],
    ['camera=0,1', {}],
    ['camera=0,x,2', {}],
    ['holes=9,9,9', { holes: [5, 5, 5] }],
    ['holes=1,1,1,1,1,1,1', {}],
    ['&&&=&spin', {}],
    ['%%%', {}],
  ])('%s', (query, changed) =>
    expect(readState(controls, query)).toEqual({ ...start, ...changed }),
  );

  test.each(['', '#', '#/', '#/no such view?', '#x?y?z', '#/a/b'])(
    '%s names no view of ours',
    (hash) => expect(fromAddress(hash).view).toMatch(/^[\w-]*$/),
  );
});

test('the store tells what has changed, once, and repairs what cannot be', () => {
  const store = new Store<{ a: number; b: number; list: readonly number[] }>(
    { a: 1, b: 2, list: [1] },
    (s) => ({ ...s, b: Math.max(s.a, s.b) }),
  );
  const seen: string[] = [];
  const stop = store.subscribe((_, changed) => seen.push([...changed].join()));
  store.set({ a: 1 });
  store.set({ list: [1] });
  store.set({ a: 3 });
  store.set({ list: [2] });
  stop();
  store.set({ a: 5 });
  expect(seen).toEqual(['a,b', 'list']);
  expect(store.get()).toEqual({ a: 5, b: 5, list: [2] });
});

test('nothing takes a state beyond what its controls allow', () => {
  const store = keeper({ controls }, start);
  store.set({ spin: 7, holes: [9, -9, 0.5], camera: [99, 3, 1] });
  expect(store.get()).toMatchObject({ spin: 0.998, holes: [5, -5, 0.5], camera: [99, 1.55, 3] });
  const before = store.get();
  let told = 0;
  store.subscribe(() => told++);
  // What is no number, or too few or too many of them, leaves things as they were.
  for (const holes of [
    [NaN, 0, 0],
    [Infinity, 0, 0],
    [1, 2],
    [1, 2, 3, 4, 5, 6, 7],
  ])
    store.set({ holes });
  store.set({ spin: NaN });
  expect(store.get()).toEqual(before);
  expect(told).toBe(0);
  // And an address says it all.
  expect(readState(controls, fromAddress(toAddress('hole', controls, before)).query)).toEqual(
    before,
  );
});
