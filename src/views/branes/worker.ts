import { serve } from '../../worker/serve';
import { apart, FINE, MIDDLE, ROUGH, solve, type Body } from './body';
import type { Vec } from './fibre';
import { skin } from './skin';

export interface Solved extends ReturnType<typeof skin> {
  points: Float64Array;
  spots: Float64Array;
  triangles: Uint32Array;
  /** By how much the branes may be out of place, where the radius of the body is about 1. */
  error: number | null;
}
type Question = [f: Vec[], g: Vec[], share: number, phase: number];
let last: { key: string; body: Body | null; branes: number } | null = null;

const work = {
  /** The body, roughly while the hand moves; then finely, with its error from what a finer net has changed. */
  body(question: Question, fine: boolean): Solved | null {
    const key = JSON.stringify(question);
    if (last?.key !== key) {
      const { body, branes } = solve(...question, ROUGH);
      last = { key, body, branes: branes.length };
    }
    const { body: rough, branes } = last;
    let body = rough;
    let error: number | null = null;
    if (fine)
      for (const how of [FINE, MIDDLE]) {
        const better = solve(...question, how).body;
        if (!better) continue;
        body = better;
        if (rough) error = apart(rough, body, branes);
        break;
      }
    if (!body) return null;
    const { points, places: spots, triangles } = body;
    // What goes over is gone here: the rough body is still needed.
    return {
      ...skin(body, branes),
      points: points.slice(),
      spots: spots.slice(),
      triangles: triangles.slice(),
      error,
    };
  },
};
export type Work = typeof work;
serve(work);
