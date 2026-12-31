import type { TreeMap } from './walk';

/**
 * The network of a rectangle that is cut into squares, from the sides of these row by row (Bouwkamp's code): each level
 * line is a vertex, each upright one a face, each square an edge. The two sides of the rectangle are one face, as on
 * a cylinder. Returns the map, and its poles: the upper and the lower side.
 */
export function network(code: readonly (readonly number[])[]) {
  const width = code[0].reduce((a, b) => a + b);
  const depth = new Array<number>(width).fill(0);
  const squares = code.flatMap((row) => {
    let x = depth.indexOf(Math.min(...depth));
    return row.map((side) => {
      const square = { x, y: depth[x], side };
      depth.fill(square.y + side, x, x + side);
      x += side;
      return square;
    });
  });
  /** Numbers the lines on which squares lie side by side, from the first ends and the last ones. */
  const lines = (at: 'x' | 'y', along: 'x' | 'y', most: number) => {
    const ends = squares.flatMap((q) => [0, q.side].map((s) => ({ on: q[at] + s, from: q[along], to: q[along] + q.side }))); // prettier-ignore
    const name = ends.map((_, i) => i);
    const root = (i: number): number => (name[i] === i ? i : root(name[i]));
    ends.forEach((a, i) =>
      ends.forEach((b, j) => {
        const meet = a.on === b.on && Math.min(a.to, b.to) > Math.max(a.from, b.from);
        const round = at === 'x' && [a, b].every((e) => e.on === 0 || e.on === most);
        const edge = at === 'y' && a.on === b.on && (a.on === 0 || a.on === most);
        if (meet || round || edge) name[root(i)] = root(j);
      }),
    );
    const roots = [...new Set(ends.map((_, i) => root(i)))];
    const of = Int32Array.from(ends, (_, i) => roots.indexOf(root(i)));
    return { count: roots.length, first: of.filter((_, i) => i % 2 === 0), last: of.filter((_, i) => i % 2 === 1) }; // prettier-ignore
  };
  const height = depth[0];
  const level = lines('y', 'x', height);
  const upright = lines('x', 'y', width);
  const map = {
    ...{ edges: squares.length, vertices: level.count, faces: upright.count },
    ...{ from: level.first, to: level.last, left: upright.first, right: upright.last },
  } as TreeMap;
  return { map, poles: [level.first[0], level.last[squares.findIndex((q) => q.y + q.side === height)]] as const, sides: squares.map((q) => q.side) }; // prettier-ignore
}

/** Moroń's rectangle of 1925, 33 by 32, and Duijvestijn's square of 1978, 112 by 112: no two squares are equal. */
export const MORON = [[18, 15], [7, 8], [14, 4], [10, 1], [9]];
export const DUIJVESTIJN = [[50, 35, 27], [8, 19], [15, 17, 11], [6, 24], [29, 25, 9, 2], [7, 18], [16], [42], [4, 37], [33]]; // prettier-ignore
