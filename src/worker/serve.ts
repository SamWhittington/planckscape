/** In a worker: answers what `remote` asks. `serve({ solve, draw })`, with plain functions. */
export function serve(functions: Record<string, (...args: never[]) => unknown>): void {
  self.onmessage = async ({ data: [id, name, args] }: MessageEvent<[number, string, never[]]>) => {
    try {
      const value = await functions[name](...args);
      self.postMessage([id, value], { transfer: buffers(value) });
    } catch (e) {
      self.postMessage([id, undefined, String(e)]);
    }
  };
}

/** The memory of typed arrays in an answer goes over without being copied. */
function buffers(value: unknown): ArrayBuffer[] {
  if (ArrayBuffer.isView(value)) return [value.buffer as ArrayBuffer];
  if (value === null || typeof value !== 'object') return [];
  return [...new Set(Object.values(value).flatMap(buffers))];
}
