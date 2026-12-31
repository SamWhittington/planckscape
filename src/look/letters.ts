import { CanvasTexture, LinearMipmapLinearFilter } from 'three';
import { Overlay } from '../gpu/overlay';
import type { Vec2 } from '../kernel/types';
import fragmentShader from './letters.glsl';
import type { Stage } from '../gpu/stage';

/** A line of numerals: its middle, the size of the type in the picture, and its strength from 0 to 1. */
export interface Word {
  text: string;
  at: Vec2;
  size: number;
  light: number;
}

const GLYPHS = '0123456789−/∞';
/** The size of the type in the atlas (pixels), and the space round each glyph (ems). */
const EM = 256;
const PAD = 3 / 16;
/** The depth of the line below its base, a thin space and the height of a numeral, in ems. */
const DEEP = 0.25;
const SPACE = 0.2;
export const CAPITAL = 0.66;

const vertexShader = `
in vec2 at, from;
in float strength;
out vec2 at_;
out float light_;
void main() { at_ = from; light_ = strength; gl_Position = placed(at); }`;

/** Numbers in leaf gold, from an atlas of glyphs larger than any on the page: sharp at every size. */
export class Letters extends Overlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly atlas: CanvasTexture;
  private places: { x: number; width: number }[] = [];
  private readonly glyphs: string[];
  private readonly font: string;

  /**
   * The face may still have to be loaded: then `ready` is called when it is there. Many glyphs need a smaller
   * type, so that the atlas is no wider than a card can hold (4096).
   */
  constructor(
    stage: Stage,
    ready: () => void,
    glyphs = GLYPHS,
    private readonly em = EM,
  ) {
    const canvas = document.createElement('canvas');
    const atlas = new CanvasTexture(canvas);
    atlas.minFilter = LinearMipmapLinearFilter;
    super(vertexShader, fragmentShader, { glyphs: { value: atlas } });
    [this.canvas, this.atlas] = [canvas, atlas];
    this.glyphs = [...glyphs];
    this.font = `480 ${em}px 'Newsreader Variable', Georgia, serif`;
    this.cut();
    if (!document.fonts.check(this.font, '0'))
      void stage.wait(
        document.fonts.load(this.font, '0').then(() => {
          this.cut();
          ready();
        }),
      );
  }

  /** The width of a word in ems. */
  width = (text: string): number =>
    [...text].reduce((sum, c) => sum + (this.glyph(c)?.width ?? SPACE), 0);

  show(words: readonly Word[]): void {
    const [at, from, strength, triangles]: number[][] = [[], [], [], []];
    const pad = PAD;
    for (const { text, at: place, size, light } of words) {
      let x = place[0] - (this.width(text) * size) / 2;
      const y = place[1] - (CAPITAL / 2 + DEEP + pad) * size;
      for (const c of text) {
        const g = this.glyph(c);
        const width = g?.width ?? SPACE;
        if (g) {
          const k = strength.length;
          for (const [i, j] of [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
          ]) {
            // prettier-ignore
            at.push(x + (i * (width + 2 * pad) - pad) * size, y + j * (1 + 2 * pad) * size);
            from.push((g.x + i * (width + 2 * pad) * this.em) / this.canvas.width, j);
            strength.push(light);
          }
          triangles.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        }
        x += width * size;
      }
    }
    this.set(triangles, { at: [2, at], from: [2, from], strength: [1, strength] });
  }

  override dispose(): void {
    super.dispose();
    this.atlas.dispose();
  }

  private glyph = (c: string) => this.places[this.glyphs.indexOf(c)];

  /** Draws the atlas: white glyphs on black, side by side. */
  private cut(): void {
    const { em, font, glyphs } = this;
    const pad = PAD * em;
    const pen = this.canvas.getContext('2d')!;
    pen.font = font;
    let x = 0;
    this.places = glyphs.map((c) => {
      const width = pen.measureText(c).width;
      const place = { x, width: width / em };
      x += Math.ceil(width) + 2 * pad;
      return place;
    });
    // A canvas forgets its settings when its size changes.
    [this.canvas.width, this.canvas.height] = [x, em + 2 * pad];
    pen.fillRect(0, 0, x, em + 2 * pad);
    [pen.fillStyle, pen.font] = ['#fff', font];
    glyphs.forEach((c, i) => pen.fillText(c, this.places[i].x + pad, pad + (1 - DEEP) * em));
    this.atlas.dispose();
    this.atlas.needsUpdate = true;
  }
}
