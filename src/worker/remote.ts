// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Functions = Record<string, (...args: any[]) => any>;

/**
 * Long computations off the page. In a view's folder, worker.ts ends with `serve({ solve })`, and
 * the picture asks
 *
 *     const work = remote<{ solve: typeof solve }>(new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
 *     work.ask('solve', a, b).then(…)
 *
 * While one request runs the next one waits, and a later one takes its place: what is no longer
 * wanted is never computed, and its promise stays silent.
 */
export function remote<F extends Functions>(worker: Worker) {
  type Request = {
    name: string;
    args: unknown[];
    done: (x: never) => void;
    fail: (e: Error) => void;
  };
  let running: Request | null = null;
  let waiting: Request | null = null;
  let id = 0;
  const start = (request: Request | null) => {
    running = request;
    waiting = null;
    if (request) worker.postMessage([++id, request.name, request.args]);
  };
  worker.onmessage = ({ data: [, value, error] }: MessageEvent<[number, never, string?]>) => {
    const { done, fail } = running!;
    const next = waiting;
    start(next);
    if (error !== undefined) fail(new Error(error));
    else done(value);
  };
  return {
    ask<K extends keyof F & string>(
      name: K,
      ...args: Parameters<F[K]>
    ): Promise<Awaited<ReturnType<F[K]>>> {
      return new Promise((done, fail) => {
        const request = { name, args, done, fail };
        if (running) waiting = request;
        else start(request);
      });
    },
    /** Whether an answer is still to come. */
    get busy(): boolean {
      return running !== null;
    },
    dispose: () => worker.terminate(),
  };
}
