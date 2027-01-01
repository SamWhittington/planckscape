import { describe, expect, test } from 'vitest';
import { Reach } from './reach';
import { Still } from './still';
import type { Band, Drawing } from './space';

/** Whether an event is in the past, and in the future, of another. */
function relation(reach: Reach, here: readonly [number, number], there: readonly [number, number]) {
  reach.around(...here);
  const { at, side, data } = reach.window;
  const [i, j] = [0, 1].map((k) => Math.floor((there[k] - at[k]) * 64));
  const k = 2 * (j * side + i);
  return [data[k] > 0, data[k + 1] > 0];
}
const drawing = (...bands: Band[]): Drawing => ({
  bands,
  lines: [],
  words: [],
  box: [0, 1, 0, 2],
  endless: false,
});

describe('what an event can reach', () => {
  test('in a whole diagram is the wedge of its light', () => {
    const reach = new Reach(drawing({ tone: 0, rows: [[0, 0, 0], [1, 0, 1]] })); // prettier-ignore
    expect(relation(reach, [0.3, 0.6], [0.1, 0.4])).toEqual([true, false]);
    expect(relation(reach, [0.3, 0.6], [0.5, 0.8])).toEqual([false, true]);
    expect(relation(reach, [0.3, 0.6], [0.5, 0.55])).toEqual([false, false]);
  });
  test('does not go through the end of a hole that has gone', () => {
    // Below V = 0.6 there is space up to U = 0.5, of which U > 0.3 is the hole; above it up to U = 0.3, and then more.
    const reach = new Reach(
      drawing({ tone: 0, rows: [[0, 0, 0], [0.45, 0, 0.45], [0.6, 0, 0.31], [0.6001, 0, 0.3], [1, 0, 0.7]] }), // prettier-ignore
    );
    const late = [0.45, 0.95] as const;
    // What fell in lies under the light of the late event, and yet not in its past.
    expect(relation(reach, late, [0.4, 0.46])).toEqual([false, false]);
    expect(relation(reach, late, [0.2, 0.5])).toEqual([true, false]);
  });
  test('stops behind a singularity, but goes round it', () => {
    const S = new Still({ law: [1, 0, 0.9025, 0], growth: 0.02, outer: 'ages', even: 10, cell: 6, span: 4, name: () => '' }); // prettier-ignore
    const reach = new Reach(S.draw());
    // From a universe one storey up: what lies below the hole is seen, and the one beside it not.
    const here = [2.5, 2.5] as const;
    expect(relation(reach, here, [1.5, 0.5])[0]).toBe(true);
    expect(relation(reach, here, [0.5, 0.5])[0]).toBe(true);
    expect(relation(reach, here, [2.9, 0.1])[0]).toBe(false);
  });
});
