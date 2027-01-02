import { serve } from '../../worker/serve';
import { apart, FINE, further, MIDDLE, ROUGH, solve, type Body, type Step } from './body';
import type { Vec } from './fibre';
import { field } from './glide';
import { skin } from './skin';

export interface Solved extends ReturnType<typeof skin> {
  points: Float64Array;
  spots: Float64Array;
  triangles: Uint32Array;
  /** For the way from one body to the next. */
  field: Float32Array;
  /** By how much the branes may be out of place, where the radius of the body is about 1. */
  error: number | null;
}
type Question = [f: Vec[], g: Vec[], share: number, phase: number];
/** The last body while the hand moved. */
let last: Step | null = null;

const work = {
  /** The body, roughly while the hand moves; then finely, with its error from what a finer net has changed. */
  body(question: Question, fine: boolean): Solved | null {
    let rough: Body | null;
    let branes: number;
    if (fine) {
      // At rest nothing depends on the way there.
      const first = solve(...question, ROUGH);
      [rough, branes] = [first.body, first.branes.length];
    } else {
      last = further(...question, last);
      [rough, branes] = [last.body, last.branes.length];
    }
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
    const shape = skin(body, branes);
    // What goes over is gone here.
    return {
      ...shape,
      field: field(shape),
      points: points.slice(),
      spots: spots.slice(),
      triangles: triangles.slice(),
      error,
    };
  },
};
export type Work = typeof work;
serve(work);
