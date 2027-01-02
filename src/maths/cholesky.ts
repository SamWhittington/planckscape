/**
 * Sparse symmetric matrices, solved by L D Lᵀ (Davis 2005): worth its while where one matrix has many right sides, or comes
 * from a net in the plane, which falls into halves along short lines.
 */

/** An order in which to eliminate the corners of a net: those that separate the two halves of a part come last. */
export function dissect(
  n: number,
  neighbours: (i: number, hear: (j: number) => void) => void,
  places: ArrayLike<number>,
): Int32Array {
  const order = new Int32Array(n);
  let done = 0;
  const mark = new Int32Array(n);
  let marks = 0;
  const part = (list: Int32Array) => {
    if (list.length < 12) {
      order.set(list, done);
      done += list.length;
      return;
    }
    const wide = [0, 1, 2].map((k) => {
      let [lo, hi] = [Infinity, -Infinity];
      for (const i of list) {
        const x = places[3 * i + k];
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
      return hi - lo;
    });
    const k = wide.indexOf(Math.max(...wide));
    const sorted = list.slice().sort((a, b) => places[3 * a + k] - places[3 * b + k]);
    const half = sorted.length >> 1;
    marks++;
    for (let i = half; i < sorted.length; i++) mark[sorted[i]] = marks;
    const [rest, wall]: number[][] = [[], []];
    for (let i = 0; i < half; i++) {
      let touches = false;
      neighbours(sorted[i], (j) => (touches ||= mark[j] === marks));
      (touches ? wall : rest).push(sorted[i]);
    }
    part(Int32Array.from(rest));
    part(sorted.slice(half));
    order.set(wall, done);
    done += wall.length;
  };
  part(Int32Array.from({ length: n }, (_, i) => i));
  return order;
}

/** What is left of a matrix when it has been taken apart: plain numbers, that can be sent to another thread. */
export interface Factors {
  column: Int32Array;
  at: Int32Array;
  L: Float64Array;
  D: Float64Array;
}

/**
 * Takes a matrix apart that is given by the entries above its diagonal, column by column, in the order of elimination. The
 * diagonal D is overwritten.
 */
export function factored(
  n: number,
  start: Int32Array,
  row: Int32Array,
  value: Float64Array,
  D: Float64Array,
): Factors {
  const parent = new Int32Array(n).fill(-1);
  const flag = new Int32Array(n);
  const count = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    flag[k] = k;
    for (let p = start[k]; p < start[k + 1]; p++)
      for (let i = row[p]; flag[i] !== k; i = parent[i]) {
        if (parent[i] < 0) parent[i] = k;
        count[i]++;
        flag[i] = k;
      }
  }
  const column = new Int32Array(n + 1);
  for (let k = 0; k < n; k++) column[k + 1] = column[k] + count[k];
  const L = new Float64Array(column[n]);
  const at = new Int32Array(column[n]);
  count.fill(0);
  flag.fill(-1);
  const Y = new Float64Array(n);
  const pattern = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    let top = n;
    flag[k] = k;
    for (let p = start[k]; p < start[k + 1]; p++) {
      let i = row[p];
      Y[i] += value[p];
      let m = 0;
      for (; flag[i] !== k; i = parent[i]) {
        pattern[m++] = i;
        flag[i] = k;
      }
      while (m > 0) pattern[--top] = pattern[--m];
    }
    for (; top < n; top++) {
      const i = pattern[top];
      const y = Y[i];
      Y[i] = 0;
      const stop = column[i] + count[i];
      for (let p = column[i]; p < stop; p++) Y[at[p]] -= L[p] * y;
      const l = y / D[i];
      D[k] -= l * y;
      at[stop] = k;
      L[stop] = l;
      count[i]++;
    }
  }
  return { column, at, L, D };
}

/** Solves for the right side x, in place. */
export function solve({ column, at, L, D }: Factors, x: Float64Array): void {
  const n = D.length;
  for (let k = 0; k < n; k++) {
    const y = x[k];
    if (y) for (let p = column[k]; p < column[k + 1]; p++) x[at[p]] -= L[p] * y;
  }
  for (let k = n - 1; k >= 0; k--) {
    let y = x[k] / D[k];
    for (let p = column[k]; p < column[k + 1]; p++) y -= L[p] * x[at[p]];
    x[k] = y;
  }
}
