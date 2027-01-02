/** The Penrose diagram of a space, and the journey in it. */
import { DataTexture, LinearFilter, RedFormat, RGFormat, Vector2, Vector3, Vector4 } from 'three';
import type { Space, Drawing, Line, Tone } from '../../causal/space';
import { Reach } from '../../causal/reach';
import { Wave } from '../../causal/wave';
import { Overlay } from '../../gpu/overlay';
import type { Frame, Stage } from '../../gpu/stage';
import type { Vec2, Vec3 } from '../../kernel/types';
import { Jewels, type Bead, type Wire } from '../../look/jewels';
import { Letters, type Word } from '../../look/letters';
import band from './band.glsl';
import card from './card.glsl';
import { HUES } from './worlds';

/** A part of the picture: its left, right, lower and upper edge. */
export type Pane = readonly [number, number, number, number];
/** What is shown of a journey, in the places of the diagram. */
export interface Journey {
  at: Vec2;
  /** The way until now, and the one ahead with a mark for each tick of the clock. */
  past: readonly Vec2[];
  ahead: readonly Vec2[];
  ticks: readonly Vec2[];
  /** The direction of the speed, of length 1; none once the journey has ended. */
  way?: Vec2;
  rays: readonly (readonly Vec2[])[];
}

const TONES: Record<Exclude<Tone, number>, Vec3> = {
  black: [0.062, 0.009, 0.007],
  white: [0.042, 0.033, 0.016],
  ages: [0.008, 0.02, 0.043],
  star: [0.15, 0.06, 0.024],
  light: [0.085, 0.052, 0.014],
};
const tone = (t: Tone): Vec3 => {
  if (typeof t === 'string') return TONES[t];
  return HUES[t].map((x) => (t ? 0.004 + 0.02 * x : 0.016 + 0.003 * x)) as unknown as Vec3;
};
/** Wires: what each is made of, its radius in pixels of the page, and its light. */
const WIRES: Record<Line['kind'], [Wire['wire'], number, number]> = {
  grid: ['ivory', 0.45, 0.2],
  centre: ['ivory', 0.7, 0.55],
  edge: ['gold', 0.8, 0.95],
  star: ['gold', 0.7, 0.6],
  ages: ['lapis', 1.1, 1],
  infinity: ['lapis', 1.1, 1],
  wall: ['lapis', 2, 1],
  horizon: ['gold', 1, 1],
  singularity: ['coral', 1, 1],
};
const LETTERS = ' abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ,:+−';
/** The size of the letters, the length of the arrow, the radius of the pearl, and the space at the sides and above and below (pixels): of a large diagram and of a small one. */
const LARGE = { type: 14.5, arrow: 52, pearl: 7, sides: 42, ends: 62 };
const SMALL = { type: 11.5, arrow: 34, pearl: 5, sides: 26, ends: 26 };
/** More of a diagram that goes on for ever is not shown at once. */
const MOST = [4.2, 3.7] as const;
const STIR = 320;
/** Between the edge of its card and a small diagram (pixels). */
const CARD = 6;

const vertex = `
in vec2 spot;
in vec3 tone;
out vec2 spot_;
out vec3 tone_;
void main() { spot_ = spot; tone_ = tone; gl_Position = placed(shifted(spot)); }`;

const cardVertex = `
in vec2 spot;
out vec2 spot_;
void main() { spot_ = spot; gl_Position = placed(spot); }`;

const texture = (data: Uint8Array<ArrayBuffer>, side: number, format: typeof RedFormat | typeof RGFormat) => {
  const t = new DataTexture(data, side, side, format);
  t.minFilter = t.magFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}; // prettier-ignore

export class Chart {
  private readonly uniforms = {
    here: { value: new Vector2() },
    reach: { value: texture(new Uint8Array(2), 1, RGFormat) },
    reachAt: { value: new Vector3(0, 0, 1) },
    stir: { value: texture(new Uint8Array(1), 1, RedFormat) },
    stirAt: { value: new Vector4() },
  };
  private readonly bands = new Overlay(vertex, band, this.uniforms);
  private readonly card = new Overlay(cardVertex, card, {
    pane: { value: new Vector4() },
    fine: { value: 1 },
  });
  private readonly lines = new Jewels();
  private readonly journey = new Jewels();
  private readonly letters: Letters;
  private drawing!: Drawing;
  private reach!: Reach;
  /** The least U that there is in the drawing. */
  private first = 0;
  private trip: Journey | undefined;
  /** What the wires were made for: the size of a pixel, and the scale. */
  private made = '';
  /** The pane, its middle in the diagram, and the size of one unit of the diagram. */
  private pane: Pane = [0, 1, 0, 1];
  private middle: Vec2 = [0, 0];
  /** While the hand moves the traveller the map stands still; then it glides after them, over what is left of the way. */
  private held = false;
  private late: Vec2 = [0, 0];
  scale = 1;
  private pixel = 0.002;
  private small = false;

  constructor(private readonly stage: Stage) {
    this.letters = new Letters(stage, () => this.write(), LETTERS, 72);
  }

  open(space: Space): void {
    this.late = [0, 0];
    this.drawing = space.draw();
    this.reach = new Reach(this.drawing);
    this.first = Math.min(...this.drawing.bands.flatMap((b) => b.rows.map(([, low]) => low))) - 1e-3;
    this.made = '';
    const [spots, tones, triangles]: number[][] = [[], [], []];
    for (const { tone: t, rows } of this.drawing.bands)
      rows.forEach(([V, low, high], i) => {
        const k = spots.length / 2;
        spots.push(V - low, V + low, V - high, V + high);
        tones.push(...tone(t), ...tone(t));
        if (i) triangles.push(k - 2, k - 1, k, k, k - 1, k + 1);
      });
    this.bands.set(triangles, { spot: [2, spots], tone: [3, tones] });
    const u = this.uniforms;
    u.stirAt.value.set(0, 0, 0, 0);
    if (!(space instanceof Wave)) return;
    // The wave itself, over the whole diagram.
    const [left, right, bottom, top] = this.drawing.box;
    const from: Vec2 = [(bottom - left) / 2, (bottom + left) / 2];
    const side = Math.max((top - left) / 2 - from[0], (top + right) / 2 - from[1]);
    const data = new Uint8Array(STIR * STIR);
    for (let j = 0; j < STIR; j++)
      for (let i = 0; i < STIR; i++) {
        const [u, v] = space.spot(from[0] + ((i + 0.5) / STIR) * side, from[1] + ((j + 0.5) / STIR) * side);
        data[j * STIR + i] = 255 * (1 - Math.exp(-2.4 * space.stir(u, v)));
      }
    u.stir.value.dispose();
    u.stir.value = texture(data, STIR, RedFormat);
    u.stirAt.value.set(...from, side, side);
  } // prettier-ignore

  show(trip: Journey): void {
    this.trip = trip;
    const [X, T] = trip.at;
    const [U, V] = [(T - X) / 2, (T + X) / 2];
    const { window } = this.reach;
    this.reach.around(U, V);
    const u = this.uniforms;
    u.here.value.set(U, V);
    u.reachAt.value.set(...window.at, window.side / 64);
    if (u.reach.value.image.width !== window.side) {
      u.reach.value.dispose();
      u.reach.value = texture(window.data as Uint8Array<ArrayBuffer>, window.side, RGFormat);
    }
    u.reach.value.image.data = window.data;
    u.reach.value.needsUpdate = true;
    this.place();
  }

  private get look() {
    return this.small ? SMALL : LARGE;
  }
  get arrow(): number {
    return this.look.arrow;
  }
  /** As much of the diagram as is shown at once. */
  private extent(): Vec2 {
    const { box, endless } = this.drawing;
    const size = [box[1] - box[0], box[3] - box[2]];
    return size.map((x, i) => (endless ? Math.min(MOST[i], x) : x)) as unknown as Vec2;
  }
  /** The card that a small diagram needs, at most as large as this (pixels). */
  shape([wide, high]: Vec2): Vec2 {
    const [x, y] = this.extent();
    const { sides, ends } = SMALL;
    const scale = Math.min((wide - sides) / x, (high - ends) / y);
    return [Math.max(120, x * scale + sides), y * scale + ends];
  }

  /** The part of the picture for the diagram, the size of a pixel of the page, and whether it is a small one on a card. */
  fit(pane: Pane, pixel: number, small: boolean): void {
    const same = pixel === this.pixel && small === this.small;
    if (same && pane.every((x, i) => x === this.pane[i])) return;
    [this.pane, this.pixel, this.small] = [pane, pixel, small];
    const u = this.card.uniforms;
    (u.pane.value as Vector4).set(...pane);
    u.fine.value = pixel;
    const [left, right, low, high] = pane;
    this.card.set([0, 1, 2, 2, 1, 3], { spot: [2, [left, low, right, low, left, high, right, high]] });
    this.place();
  } // prettier-ignore

  /** A place of the picture in the diagram, and back. */
  spot = (x: number, y: number): Vec2 => {
    const [left, right, bottom, top] = this.pane;
    return [
      this.middle[0] + (x - (left + right) / 2) / this.scale,
      this.middle[1] + (y - (bottom + top) / 2) / this.scale,
    ];
  };
  seen = ([X, T]: Vec2): Vec2 => {
    const [left, right, bottom, top] = this.pane;
    return [
      (left + right) / 2 + (X - this.middle[0]) * this.scale,
      (bottom + top) / 2 + (T - this.middle[1]) * this.scale,
    ];
  };

  hold(): void {
    this.held = true;
  }
  /** Lets the map go: it glides, or is there at once. */
  drop(glides: boolean): void {
    this.held = false;
    if (!glides) this.late = [0, 0];
    this.place();
  }
  /** Time for the glide; whether it goes on. */
  glide(dt: number): boolean {
    if (this.held || !(this.late[0] || this.late[1])) return false;
    const left = Math.exp(-5 * dt);
    this.late = this.late.map((x) => (Math.abs(x * left) < 1e-3 ? 0 : x * left)) as unknown as Vec2;
    this.place();
    return true;
  }

  /** Where the diagram lies: whole, or if it is endless round the traveller. */
  private place(): void {
    if (!this.trip || !this.drawing) return;
    const { box, endless } = this.drawing;
    const [left, right, low, top] = this.pane;
    // Below a window, on a large upright screen, the buttons of the picture lie in the corner.
    const bottom = this.small || top < low + 400 * this.pixel || top > 0 ? low : low + 36 * this.pixel;
    const size = [box[1] - box[0], box[3] - box[2]];
    const { sides, ends } = this.look;
    const room = [right - left - sides * this.pixel, top - bottom - ends * this.pixel];
    const extent = this.extent();
    this.scale = Math.min(...[0, 1].map((i) => room[i] / extent[i]));
    const middle = [0, 1].map((i) => {
      const even = (box[2 * i] + box[2 * i + 1]) / 2;
      if (!endless || size[i] <= MOST[i]) return even;
      const here = this.trip!.at[i] + (i ? 0.25 : 0);
      // Of a tower of worlds as wide as two of them, the middle stays in sight.
      return size[i] < 7 ? even + 0.45 * (here - even) : here;
    });
    if (this.held) this.late = [0, 1].map((i) => this.middle[i] - middle[i]) as unknown as Vec2;
    else this.middle = [0, 1].map((i) => middle[i] + this.late[i]) as unknown as Vec2;
    for (const x of [this.bands, this.lines, this.journey]) {
      const [cx, cy] = [(left + right) / 2, (bottom + top) / 2];
      x.moved.set(this.middle[0] - cx / this.scale, this.middle[1] - cy / this.scale, this.scale);
    }
    const made = `${this.pixel} ${this.scale} ${this.small}`;
    if (made !== this.made) this.lines.show(this.drawing.lines.flatMap((l) => this.wire(l)));
    this.made = made;
    this.travel(this.trip);
    this.write();
  } // prettier-ignore

  private wire({ kind, points }: Line): Wire[] {
    const [wire, wide, light] = WIRES[kind];
    const radius = (this.small ? 0.8 : 1) * wide * this.pixel;
    const unit = ((this.small ? 0.7 : 1) * this.pixel) / this.scale;
    if (kind === 'singularity') return [{ wire, points: zigzag(points, 5.5 * unit, 2.6 * unit), radius, light }]; // prettier-ignore
    if (kind === 'centre' || kind === 'edge')
      return dashes(points, 6 * unit, 5 * unit).map((points) => ({ wire, points, radius, light }));
    // Lines of one radius grow thin towards their ends.
    const thin = (i: number) =>
      radius * Math.min(1, (5 * Math.min(i, points.length - 1 - i)) / points.length);
    return [
      { wire, points, radius: kind === 'grid' ? points.map((_, i) => thin(i)) : radius, light },
    ];
  }

  private travel({ at, past, ahead, ticks, way, rays }: Journey): void {
    const px = this.pixel;
    const { arrow, pearl } = this.look;
    const things: (Wire | Bead)[] = [
      ...rays.map((points): Wire => {
        // What came from before the drawing begins is not drawn.
        const out = points.findIndex(
          ([X, T], i) =>
            i > 1 && ((T - X) / 2 < this.first || !this.reach.holds((T - X) / 2, (T + X) / 2)),
        );
        return {
          wire: 'lapis',
          points: out < 0 ? points : points.slice(0, out),
          radius: 0.6 * px,
          light: 0.5,
        };
      }),
      { wire: 'ivory', points: ahead, radius: 0.6 * px, light: 0.45 },
      ...ticks.map((at): Bead => ({ bead: 'pearl', at, radius: 2.1 * px, light: 0.95 })),
      { wire: 'ivory', points: past, radius: 1.4 * px },
    ];
    if (way) {
      const long = (arrow * px) / this.scale;
      const tip: Vec2 = [at[0] + way[0] * long, at[1] + way[1] * long];
      things.push(
        { wire: 'gold', points: [at, tip], radius: 1.2 * px },
        { bead: 'gold', at: tip, radius: 0.7 * pearl * px },
      );
    }
    this.journey.show([...things, { bead: 'pearl', at, radius: pearl * px }]);
  }

  /** The names, as far as there is room for them. */
  private write(): void {
    if (!this.trip || !this.drawing) return;
    const size = this.look.type * this.pixel;
    const [left, right, bottom, top] = this.pane;
    const [x0, y0] = this.seen(this.trip.at);
    const taken: Pane[] = [[x0 - size, x0 + size, y0 - size, y0 + size]];
    const words: Word[] = [];
    for (const { text, at, side, wide = Infinity } of this.drawing.words) {
      const half = (this.letters.width(text) * size) / 2;
      if (2 * half > wide * this.scale * 0.94) continue;
      const [px, py] = this.seen(at);
      const x = px + (side?.[0] ?? 0) * (half + size);
      const y = py + (side?.[1] ?? 0) * 1.5 * size;
      const fits = Math.min(right - half - 0.4 * size, Math.max(left + half + 0.4 * size, x));
      const inside = y > bottom + size && y < top - size && Math.abs(fits - x) < 3 * size;
      const box: Pane = [fits - half, fits + half, y - 0.7 * size, y + 0.7 * size];
      const free = taken.every((b) => b[1] < box[0] || b[0] > box[1] || b[3] < box[2] || b[2] > box[3]);
      if (!inside || !free) continue;
      taken.push(box);
      words.push({ text, at: [fits, y], size, light: 0.95 });
    }
    this.letters.show(words);
  } // prettier-ignore

  draw(frame: Frame): void {
    const { target, lens } = frame;
    const { renderer } = this.stage;
    // Nothing of it goes beyond its pane.
    const edge = (x: number, middle: number, most: number) =>
      Math.min(most, Math.max(0, Math.round(middle + x / lens.z)));
    const within = this.small ? CARD * this.pixel : 0;
    const [left, right] = [this.pane[0] + within, this.pane[1] - within].map((x) =>
      edge(x, lens.x, frame.width),
    );
    const [low, high] = [this.pane[2] + within, this.pane[3] - within].map((y) =>
      edge(y, lens.y, frame.height),
    );
    if (this.small) this.card.draw(renderer, frame);
    target.scissorTest = true;
    target.scissor.set(left, low, right - left, high - low);
    for (const x of [this.bands, this.lines, this.journey, this.letters]) x.draw(renderer, frame);
    target.scissorTest = false;
  }

  dispose(): void {
    for (const x of [this.card, this.bands, this.lines, this.journey, this.letters]) x.dispose();
    for (const x of [this.uniforms.reach, this.uniforms.stir]) x.value.dispose();
  }
}

/** Walks along a line: calls back at every `step`, with the place and the direction there. */
function walk(points: readonly Vec2[], step: number, tell: (at: Vec2, way: Vec2, n: number) => void): void {
  let [left, n] = [0, 0];
  for (let i = 1; i < points.length; i++) {
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
    const long = Math.hypot(x1 - x0, y1 - y0);
    const way: Vec2 = [(x1 - x0) / long, (y1 - y0) / long];
    for (; left < long && n < 6000; left += step) tell([x0 + way[0] * left, y0 + way[1] * left], way, n++);
    left -= long;
  }
} // prettier-ignore
/** A line with teeth, as singularities are drawn. */
export function zigzag(points: readonly Vec2[], step: number, high: number): Vec2[] {
  const out: Vec2[] = [points[0]];
  walk(points, step, ([x, y], [dx, dy], n) => {
    const side = n % 2 ? high : -high;
    if (n) out.push([x - dy * side, y + dx * side]);
  });
  return [...out, points.at(-1)!];
}
/** A broken line. */
export function dashes(points: readonly Vec2[], long: number, gap: number): Vec2[][] {
  const out: Vec2[][] = [];
  const [step, each] = [(long + gap) / 8, 8];
  walk(points, step, (at, _, n) => {
    if (n % each === 0) out.push([at]);
    else if ((n % each) * step <= long) out.at(-1)!.push(at);
  });
  return out.filter((d) => d.length > 1);
}
