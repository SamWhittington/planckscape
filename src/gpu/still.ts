import { WebGLRenderTarget } from 'three';
import { Developer, LOOK } from './develop';
import { Samples } from './samples';
import type { Stage } from './stage';

/** A card draws so many pixels at once, whatever the size of the whole. */
const TILE = [1920, 1080] as const;
/** The halo comes from the whole picture, drawn this wide or high at most, with so many samples. */
const SMALL = 1920;
const FEW = 16;

/**
 * The picture that the stage shows, drawn afresh at any size, tile by tile. `done` hears which share
 * is there; the signal ends it.
 */
export function still(
  stage: Stage,
  [width, height]: readonly [number, number],
  samples: number,
  signal: AbortSignal,
  done: (share: number) => void = () => {},
  [w, h]: readonly [number, number] = TILE,
): Promise<HTMLCanvasElement> {
  return stage.lend(async (picture) => {
    const { renderer, blends } = stage;
    const look = { ...LOOK, ...picture.look };
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width, height];
    const pen = canvas.getContext('2d')!;
    const unit = 2 / Math.min(width, height);
    const half = [(width * unit) / 2, (height * unit) / 2] as const;
    const developer = new Developer(renderer);
    const film = new Samples(renderer, blends, picture, w, h);
    const print = new WebGLRenderTarget(w, h, { depthBuffer: false });
    /** Rows of pixels as the card gives them, from below, and as a page wants them. */
    const from = new Uint8Array(4 * w * h);
    const image = new ImageData(w, h);

    const scale = Math.min(1, SMALL / Math.max(width, height));
    const [sw, sh] = [Math.ceil(width * scale), Math.ceil(height * scale)];
    const whole = new Samples(renderer, blends, picture, sw, sh);
    try {
      for (let i = 0; i < FEW; i++)
        whole.take(
          i,
          1 / (i + 1),
          sw,
          sh,
          [(width * scale) / 2, (height * scale) / 2, unit / scale],
          half,
        );
      developer.resize(sw, sh);
      developer.glow(whole.mean, sw, sh);

      const [across, down] = [Math.ceil(width / w), Math.ceil(height / h)];
      for (let tile = 0; tile < across * down; tile++) {
        const [x, y] = [w * (tile % across), h * Math.floor(tile / across)];
        for (let i = 0; i < samples; i++)
          film.take(i, 1 / (i + 1), w, h, [width / 2 - x, height / 2 - y, unit], half);
        const part = [x / width, y / height, w / width, h / height] as const;
        developer.draw(film.mean, w, h, look, print, part);
        renderer.readRenderTargetPixels(print, 0, 0, w, h, from);
        for (let row = 0; row < h; row++)
          image.data.set(from.subarray(4 * w * row, 4 * w * (row + 1)), 4 * w * (h - 1 - row));
        pen.putImageData(image, x, height - y - h);
        done((tile + 1) / (across * down));
        // The page and the card draw a breath.
        await new Promise((next) => setTimeout(next));
        signal.throwIfAborted();
      }
      return canvas;
    } finally {
      for (const x of [developer, film, print, whole]) x.dispose();
    }
  });
}
