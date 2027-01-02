import {
  FloatType,
  HalfFloatType,
  WebGLRenderer,
  type TextureDataType,
  type Vector3,
  type WebGLRenderTarget,
} from 'three';
import { Developer, LOOK, type Look } from './develop';
import { HELD_MS, Pace, STILL_MS, type Cost } from './pace';
import { Samples } from './samples';

/** One sample of a picture: draw it here, in linear light. */
export interface Frame {
  target: WebGLRenderTarget;
  /** Pixels of the target in use. */
  width: number;
  height: number;
  /** For lens.glsl and for cameras: the middle of the picture in pixels, and its units per pixel. */
  lens: Vector3;
  /** Half the width and the height of the whole picture beside the panel, in its units. */
  half: readonly [number, number];
  /** How many samples of the same picture came before. */
  sample: number;
}

/** What a view shows. It lives outside React, and the stage calls it. */
export interface Picture {
  readonly look?: Partial<Look>;
  /** Drawn as bodies with depth, whose edges the card smooths. */
  bodies?: boolean;
  /** Pixels per CSS pixel at full resolution, where a sample at the usual two would cost too much. */
  readonly density?: number;
  /** Time goes on by dt seconds. True while something moves of itself. */
  step?(dt: number): boolean;
  /** Something that a person has set going: it runs also while all other motion is paused. */
  readonly urged?: boolean;
  /** Numbers are still to come, and with them another picture. */
  readonly busy?: boolean;
  draw(frame: Frame): void;
  dispose(): void;
}

/** Pixels per CSS pixel at full resolution, on every screen: on a coarse one they are averaged. */
const DENSITY = 2;
/** At most so many where a page is zoomed in, and so has more of them. Phones always have, and are spared it. */
const FINEST = 3;
/** Samples of a picture at rest; until the first few are there, the picture before stays. */
const REST = 48;
const FEW = 4;
/** What the hand holds stays this far inside of the edge (CSS pixels). */
const EDGE = 12;
/** No step of time is longer (s): that the page was hidden is not a part of a film. */
const LONGEST = 0.5;
/** The names of renderers that draw without a graphics card. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * The canvas and its one graphics context, for all pictures of the tool. A picture is drawn as
 * samples, each shifted by a part of a pixel, whose mean is shown: while it moves as many in a frame as
 * the machine manages, and dozens once it rests. Nothing is drawn after that. All samples of a frame show
 * the same moment: a mean of several would be blurred.
 */
export class Stage {
  readonly renderer: WebGLRenderer;
  /** Whether pictures are drawn without a graphics card, and so slowly. */
  readonly software: boolean;
  /** The most precise numbers in which this card can keep a mean: 32 bits, or on some phones 16. */
  readonly blends: TextureDataType = HalfFloatType;
  /** CSS pixels, of the canvas and of what the panel covers at the right and at the bottom. */
  width = 1;
  height = 1;
  private covered = { right: 0, bottom: 0 };
  /** Seconds that the picture has run; they pass only while it plays. */
  time = 0;
  private running = true;
  /** Pixels per CSS pixel that can be drawn, and that the page has. */
  private finest = DENSITY;
  private ratio = 0;
  private stopWatching = () => {};

  private picture: Picture | null = null;
  private film: Samples | null = null;
  private readonly developer: Developer;
  private readonly pace = new Pace();
  private readonly observer: ResizeObserver;
  private samples = 0;
  /** So many frames have shown this picture. */
  private frames = 0;
  private density = DENSITY;
  private changed = true;
  private last = 0;
  private request = 0;
  private watch = 0;
  private rest = 0;
  private lent = false;
  /** Whether the picture is drawn to stay, and may cost more. */
  resting = true;
  /** Told by the picture with each sample: the next will be better lit. */
  unlit = false;
  /** So many things are still on their way. */
  private coming = 0;

  constructor(
    private readonly host: HTMLElement,
    /** After every frame: the readings of the picture may have changed. */
    private readonly drawn: () => void = () => {},
  ) {
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    const { canvas } = this;
    const gl = this.renderer.getContext();
    this.software = SOFTWARE.test(nameOf(gl));
    if (gl.getExtension('EXT_float_blend') && gl.getExtension('OES_texture_float_linear'))
      this.blends = FloatType;
    this.developer = new Developer(this.renderer);
    canvas.style.cssText = 'display: block; touch-action: none';
    host.appendChild(canvas);
    // The observer reports the initial size too, before the first paint.
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** Shows a picture in place of the one before, which is disposed of. */
  show(make: ((stage: Stage) => Picture) | null): void {
    this.picture?.dispose();
    this.picture = make?.(this) ?? null;
    this.film?.dispose();
    this.film =
      this.picture && new Samples(this.renderer, this.blends, this.picture, ...this.pixels());
    this.time = 0;
    this.frames = 0;
    this.resting = true;
    this.pace.reset();
    this.invalidate();
  }

  /** The picture is no longer true: draw it anew. */
  invalidate = (): void => {
    this.changed = true;
    this.wake();
  };

  /** The picture needs something that is on its way: it is not at rest before, and is then drawn anew. */
  async wait(coming: Promise<unknown>): Promise<void> {
    this.coming++;
    // Without it, there is still a picture.
    await coming.catch(() => {});
    this.coming--;
    this.invalidate();
  }

  /** Whether something of the picture that is shown now has been seen, and nothing that it needs is still on its way. */
  get seen(): boolean {
    return this.frames > 2 && !this.coming && !this.picture?.busy;
  }

  get playing(): boolean {
    return this.running;
  }
  set playing(on: boolean) {
    this.running = on;
    this.wake();
  }

  /** The panel covers this much of the canvas; the picture moves to the middle of the rest. */
  cover(right: number, bottom: number): void {
    if (right === this.covered.right && bottom === this.covered.bottom) return;
    this.covered = { right, bottom };
    this.invalidate();
  }

  /** A place on the page, in the units of the picture. */
  place(clientX: number, clientY: number): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    const { x, y, unit } = this.middle();
    return { x: (clientX - box.left - x) * unit, y: (box.bottom - clientY - y) * unit };
  }

  /** The place nearest to this one that can be seen: on the canvas, and not behind the panel. */
  nearest({ x, y }: { x: number; y: number }): { x: number; y: number } {
    const { unit, ...middle } = this.middle();
    const wide = Math.max(0, middle.x - EDGE) * unit;
    const high = Math.max(0, this.height - middle.y - EDGE) * unit;
    return { x: Math.min(wide, Math.max(-wide, x)), y: Math.min(high, Math.max(-high, y)) };
  }

  /** The mean light in a rectangle of the picture at rest, for measurements (RGBA, linear). */
  read(x: number, y: number, w: number, h: number): Float32Array {
    const out = new Float32Array(4 * w * h);
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.renderer.setRenderTarget(this.film!.mean);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.FLOAT, out);
    return out;
  }

  /** Draws and waits until the picture is at rest: for tests and stills; or, for tests, as a picture that moves is drawn. */
  settle(samples = REST, resting = true): Frame {
    cancelAnimationFrame(this.request);
    clearTimeout(this.rest);
    this.resting = resting;
    this.samples = 0;
    this.density = this.full;
    let frame!: Frame;
    for (let i = 0; i < samples; i++) frame = this.sample(1 / (i + 1));
    this.develop();
    return frame;
  }

  /** Lends the picture for other work with it, during which the stage stands still. */
  async lend<T>(work: (picture: Picture) => Promise<T>): Promise<T> {
    cancelAnimationFrame(this.request);
    clearTimeout(this.rest);
    this.lent = true;
    try {
      return await work(this.picture!);
    } finally {
      this.lent = false;
      this.invalidate();
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.request);
    cancelAnimationFrame(this.watch);
    clearTimeout(this.rest);
    this.stopWatching();
    this.observer.disconnect();
    for (const x of [this.picture, this.film, this.developer]) x?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  private get full(): number {
    return ((this.picture?.density ?? DENSITY) * this.finest) / DENSITY;
  }

  private wake(): void {
    if (!this.picture || this.width < 2 || this.lent) return;
    // Whatever was going on, refining or nothing, gives way to a frame.
    clearTimeout(this.rest);
    cancelAnimationFrame(this.request);
    this.canvas.removeAttribute('data-still');
    this.request = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    this.request = 0;
    if (!this.picture) return;
    // Not every browser tells when the window is taken to another screen.
    if (window.devicePixelRatio !== this.ratio) this.resize();
    // After a rest time begins anew.
    const dt = this.resting ? 0 : Math.min((now - this.last) / 1000, LONGEST);
    this.last = now;
    this.resting = false;
    const { pace, changed } = this;
    this.changed = false;
    const moves = (this.running || this.picture.urged) && Boolean(this.picture.step?.(dt));
    if (moves) this.time += dt;
    if (changed || moves) {
      if (!pace.calibrated) pace.calibrate(this.software ? this.probe() : 0);
      if (pace.doubtful) pace.measured(this.cost());
      this.density = this.full * pace.moving;
      this.samples = 0;
      // Who asks for another frame while drawing is still on the way: a second sample would show a later moment.
      do this.sample(1 / (this.samples + 1));
      while (this.samples < pace.samples && !this.changed);
      this.develop();
      // The next frame the browser offers tells whether this one kept up.
      cancelAnimationFrame(this.watch);
      this.watch = requestAnimationFrame((next) => pace.took(next - now));
      if (moves || this.changed) return this.wake();
      const held = this.software && this.canvas.dataset.held;
      this.rest = window.setTimeout(this.settling, held ? HELD_MS : STILL_MS);
    } else this.settling();
  };

  /** The picture rests: it is drawn afresh, at full resolution, from many samples. */
  private settling = (): void => {
    this.resting = true;
    this.samples = 0;
    this.density = this.full * this.pace.still;
    this.refine();
  };
  private refine = (): void => {
    this.request = 0;
    if (this.changed) return this.wake();
    const enough = this.software ? 1 : REST;
    this.sample(1 / (this.samples + 1));
    if (this.samples >= Math.min(FEW, enough)) this.develop();
    // Nothing of a picture in poorer light stays in one of few samples.
    if (this.unlit && this.samples >= enough) this.samples = 0;
    if (this.samples < enough) this.request = requestAnimationFrame(this.refine);
    else this.canvas.toggleAttribute('data-still', !this.coming && !this.picture?.busy);
  };

  /** Adds one sample to the mean, with this weight. */
  private sample(weight: number): Frame {
    const d = this.density;
    const { x, y, unit } = this.middle();
    const [width, height] = [Math.ceil(this.width * d), Math.ceil(this.height * d)];
    const half = [x * unit, (this.height - y) * unit] as const;
    this.unlit = false;
    return this.film!.take(this.samples++, weight, width, height, [x * d, y * d, unit / d], half);
  }

  private develop(): void {
    const width = Math.ceil(this.width * this.density);
    const height = Math.ceil(this.height * this.density);
    const look = { ...LOOK, ...this.picture!.look };
    if (look.halo > 0) this.developer.glow(this.film!.mean, width, height);
    this.developer.show(this.film!.mean, width, height, look);
    this.frames++;
    this.drawn();
  }

  /** The middle of the free space (CSS pixels from the lower left), and units of the picture per pixel. */
  private middle(): { x: number; y: number; unit: number } {
    const w = this.width - this.covered.right;
    const h = this.height - this.covered.bottom;
    return { x: w / 2, y: this.covered.bottom + h / 2, unit: 2 / Math.min(w, h) };
  }

  /** What a small frame costs (ms), waited for; the first compiles the shaders and does not count. */
  private probe(): number {
    this.density = this.full * Pace.PROBE;
    const gl = this.renderer.getContext();
    const [, ...times] = [0, 1, 2].map(() => {
      const started = performance.now();
      this.sample(1);
      // The mean is kept in floating numbers and can only be read as such.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4));
      return performance.now() - started;
    });
    return Math.min(...times);
  }

  /** What a sample of the picture as it is costs the card: drawn at two sizes, and waited for. */
  private cost(): Cost {
    const time = (scale: number) => {
      this.density = this.full * scale;
      this.samples = 0;
      this.sample(1);
      // What the page has done until here is not the card's cost.
      const started = performance.now();
      this.read(0, 0, 1, 1);
      return performance.now() - started;
    };
    this.read(0, 0, 1, 1);
    const scale = this.pace.moving;
    // First the small one: with it goes what a new shape costs once.
    const part = time(scale / 2);
    const all = time(scale);
    const more = Math.max(0, all - part) / 0.75;
    return { fixed: Math.max(0, all - more), area: more / scale ** 2 };
  }

  /** Of the whole canvas at full resolution. */
  private pixels(): [number, number] {
    return [Math.ceil(this.width * this.finest), Math.ceil(this.height * this.finest)];
  }

  /** Calls back once when the page is zoomed, or moved to a screen with other pixels. */
  private watchRatio(): void {
    this.stopWatching();
    const list = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const changed = () => this.resize();
    list.addEventListener('change', changed);
    this.stopWatching = () => list.removeEventListener('change', changed);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    const ratio = window.devicePixelRatio;
    if (!w || !h || (w === this.width && h === this.height && ratio === this.ratio)) return;
    if (ratio !== this.ratio) this.watchRatio();
    this.width = w;
    this.height = h;
    this.ratio = ratio;
    const most = matchMedia('(pointer: fine)').matches ? FINEST : DENSITY;
    this.finest = Math.min(most, Math.max(DENSITY, ratio));
    const [width, height] = this.pixels();
    this.renderer.setPixelRatio(Math.min(ratio, this.finest));
    this.renderer.setSize(w, h);
    this.film?.resize(width, height);
    this.developer.resize(width, height);
    this.pace.reset();
    this.invalidate();
  }
}

/** What draws: some browsers tell it only through an extension, and others warn against that. */
function nameOf(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const name = String(gl.getParameter(gl.RENDERER));
  if (name !== 'WebKit WebGL') return name;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const told = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : name;
  // Away from Apple's machines WebKit says this too, whatever draws: then the frame that is timed tells.
  return told === 'Apple GPU' && !/^(Mac|iP)/.test(navigator.platform) ? 'software?' : told;
}
