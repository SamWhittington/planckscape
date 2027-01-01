/**
 * All that can have reached an event, and all that it can still reach: in the diagram the two wedges of its light, but
 * without what lies behind a singularity or inside of a hole that has gone. Found on a grid, from cell to cell: a place
 * belongs to the past if the one above it does to the upper left or to the upper right.
 */
import type { Vec2 } from '../kernel/types';
import type { Drawing } from './space';

/** Cells for one unit of U and of V, and how far from the event they go. */
const FINE = 64;
const FAR = 3.2;

export class Reach {
  private readonly cells: Uint8Array;
  private readonly from: Vec2;
  private readonly size: readonly [number, number];
  /** The part of the grid that was asked for last: its corner in U and V, its side in cells, and for each cell past and future. */
  readonly window = {
    at: [0, 0] as Vec2,
    side: 2 * Math.ceil(FAR * FINE),
    data: new Uint8Array(8 * Math.ceil(FAR * FINE) ** 2),
  };

  constructor(drawing: Drawing) {
    // The first bands cover the whole of the diagram; later ones only mark a part of it.
    const bands = drawing.bands.filter((b) => b.tone !== 'light' && b.tone !== 'star');
    const rows = bands.flatMap((b) => b.rows);
    const least = [1, 0].map((i) => Math.min(...rows.map((r) => r[i])));
    const most = [2, 0].map((i) => Math.max(...rows.map((r) => r[i])));
    this.from = [Math.floor(least[0]), Math.floor(least[1])];
    this.size = [0, 1].map((i) => (Math.ceil(most[i]) - this.from[i]) * FINE) as unknown as Vec2;
    const [wide] = this.size;
    this.cells = new Uint8Array(wide * this.size[1]);
    for (const { rows } of bands)
      rows.forEach(([v1, low1, high1], i) => {
        if (!i) return;
        const [v0, low0, high0] = rows[i - 1];
        const row = (v: number) => Math.round((v - this.from[1]) * FINE);
        for (let j = row(v0); j < row(v1); j++) {
          const t = ((j + 0.5) / FINE + this.from[1] - v0) / (v1 - v0);
          const column = (u0: number, u1: number) =>
            Math.round((u0 + t * (u1 - u0) - this.from[0]) * FINE);
          this.cells.fill(
            1,
            j * wide + column(low0, low1),
            j * wide + Math.max(column(low0, low1), column(high0, high1)),
          );
        }
      });
  }

  private there(i: number, j: number): boolean {
    const [wide, high] = this.size;
    return i >= 0 && j >= 0 && i < wide && j < high && this.cells[j * wide + i] > 0;
  }

  /** Whether a place lies in the diagram, to within a cell. */
  holds(U: number, V: number): boolean {
    const [i, j] = [U, V].map((x, k) => Math.floor((x - this.from[k]) * FINE));
    return [0, 1, -1].some((d) => this.there(i + d, j) || this.there(i, j + d));
  }

  /** Fills the window round an event with what is in its past (first number) and in its future (second). */
  around(U: number, V: number): void {
    const { side, data } = this.window;
    const half = side / 2;
    const [iu, iv] = [U, V].map((x, k) => Math.floor((x - this.from[k]) * FINE));
    this.window.at = [(iu - half) / FINE + this.from[0], (iv - half) / FINE + this.from[1]];
    data.fill(0);
    const put = (a: number, b: number, k: 0 | 1) => (data[2 * (b * side + a) + k] = 255);
    for (const [way, k] of [
      [-1, 0],
      [1, 1],
    ] as const) {
      put(half, half, k);
      for (let b = half; b >= 0 && b < side; b += way)
        for (let a = half; a >= 0 && a < side; a += way) {
          const on = (x: number, y: number) =>
            (x - half) * way >= 0 && (y - half) * way >= 0 && data[2 * (y * side + x) + k] > 0;
          if ((on(a - way, b) || on(a, b - way)) && this.there(a - half + iu, b - half + iv))
            put(a, b, k);
        }
    }
  }
}
