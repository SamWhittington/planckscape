import { DataTexture, LinearFilter, RepeatWrapping, RGFormat } from 'three';
import type { Frame, Stage } from '../gpu/stage';

/** Even noise that repeats, the same at every start. */
function dust(): DataTexture {
  const size = 256;
  let seed = 7;
  const data = Uint8Array.from({ length: 2 * size * size }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const t = new DataTexture(data, size, size, RGFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** What silk.glsl has to be told, and how it is told for each sample. */
export const silk = () => ({
  grain: { value: 0.002 },
  offset: { value: 0 },
  noise: { value: dust() },
});
export function weave(
  { grain, offset }: ReturnType<typeof silk>,
  stage: Stage,
  frame: Frame,
): void {
  grain.value = 1.15 * (stage.place(1, 0).x - stage.place(0, 0).x);
  offset.value = (0.5 + frame.sample * 0.6180339887) % 1;
}
