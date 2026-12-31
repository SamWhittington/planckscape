import { expect, test } from 'vitest';
import { body, legs } from './body';
import { cut, LEG, parts, read, settle, sew, write, type Surface } from './surface';

const surface = (joins: number[], spots?: number[]): Surface =>
  read({ spots: spots ?? joins.map((_, i) => ((i * 7) % 5) - 2), joins, shape: [] });

test('genus and ends follow from the Euler number', () => {
  const what = (joins: number[]) => parts(joins).map((p) => [p.genus, p.ends.length]);
  expect(what([-1, -1, -1])).toEqual([[0, 3]]);
  expect(what([1, 0, -1])).toEqual([[1, 1]]);
  expect(what([3, 4, 5, 0, 1, 2])).toEqual([[2, 0]]);
  expect(what([1, 0, -1, -1, -1, -1])).toEqual([
    [1, 1],
    [0, 3],
  ]);
  expect(what([3, 6, 9, 0, 7, 10, 1, 4, 11, 2, 5, 8])).toEqual([[3, 0]]);
});

test('what makes no sense in an address is left open', () => {
  const s = read({ spots: [0, 0, 0, 1], joins: [1, 2, 0], shape: [99] });
  expect(s.joins).toEqual([-1, -1, -1]);
  expect(s.shape.lengths).toEqual([12, 2, 2]);
  expect(
    read({ spots: [1, 2, 3, 4, 5, 6], joins: [0, 3, 17, 1, -5, NaN], shape: [] }).joins,
  ).toEqual([-1, 3, -1, 1, -1, -1]);
});

test('to sew and to cut undo each other, and what is written is read again', () => {
  const s = sew(surface([-1, -1, -1, -1, -1, -1]), 1, 5);
  expect(s.joins).toEqual([-1, 5, -1, -1, -1, 1]);
  expect(read(write(s))).toEqual(s);
  expect(cut(s, 5).joins).toEqual([-1, -1, -1, -1, -1, -1]);
});

test('the pants come to rest, sewn cuffs together and the rest apart', () => {
  let s = surface([3, -1, -1, 0, 6, -1, 4, -1, -1], [0, 0, 0, 0, 0, 1, 0, 0, 2]);
  let speed = 1;
  for (let i = 0; i < 1500; i++) {
    const next = settle(s, 0.015);
    [s, speed] = [{ ...s, spots: next.spots }, next.speed];
  }
  expect(speed).toBeLessThan(0.01);
  const apart = (p: number, q: number) =>
    Math.hypot(s.spots[p][0] - s.spots[q][0], s.spots[p][1] - s.spots[q][1]);
  expect(apart(0, 1)).toBeCloseTo(2 * LEG, 1);
  expect(apart(1, 2)).toBeCloseTo(2 * LEG, 1);
  expect(apart(0, 2)).toBeGreaterThan(2.1);
});

test('the body of one pair of pants is closed but for three cuffs, with its normals outwards', () => {
  const s = surface([-1, -1, -1], [0, 0, 0.3]);
  const { places, normals, index } = body(s, legs(s));
  const names = new Map<string, number>();
  const at = (i: number) => [places[3 * i], places[3 * i + 1], places[3 * i + 2]];
  const weld = Array.from({ length: places.length / 3 }, (_, i) => {
    const key = at(i)
      .map((x) => Math.round(x * 1e4))
      .join()
      .replaceAll('-0', '0');
    if (!names.has(key)) names.set(key, names.size);
    return names.get(key)!;
  });
  const edges = new Map<string, number>();
  let faces = 0;
  for (let i = 0; i < index.length; i += 3) {
    const t = [0, 1, 2].map((k) => weld[index[i + k]]);
    if (new Set(t).size < 3) continue;
    faces++;
    t.forEach((a, k) => {
      const b = t[(k + 1) % 3];
      const key = [Math.min(a, b), Math.max(a, b)].join();
      edges.set(key, (edges.get(key) ?? 0) + 1);
    });
    const [p, q, r] = [0, 1, 2].map((k) => at(index[i + k]));
    const [u, v] = [q.map((x, k) => x - p[k]), r.map((x, k) => x - p[k])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n);
    const along = n.reduce((x, y, k) => x + y * normals[3 * index[i] + k], 0) / size;
    if (size > 1e-7) expect(along).toBeGreaterThan(0.7);
  }
  expect(names.size - edges.size + faces).toBe(-1);
  // Each open cuff is a circle of 40 edges with one face.
  expect([...edges.values()].filter((x) => x === 1)).toHaveLength(120);
  expect([...edges.values()].every((x) => x <= 2)).toBe(true);
});
