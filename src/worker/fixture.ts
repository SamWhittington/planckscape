import { serve } from './serve';

const work = {
  sum: (list: Float64Array) => ({
    total: list.reduce((a, b) => a + b, 0),
    twice: list.map((x) => 2 * x),
  }),
  slow(ms: number, name: string) {
    const start = performance.now();
    while (performance.now() - start < ms);
    return name;
  },
  broken(): number {
    throw new Error('as expected');
  },
};
export type Work = typeof work;
serve(work);
