import { Stage } from '../gpu/stage';
import type { Store } from './store';
import type { Controls, Fact, Figure, Numbers, Point, StateOf, View, ViewPicture } from './view';

/** How fast a turn dies away (per second), and the slowest that still counts (radians per second). */
const DRAG = 4;
const LEAST = 0.02;
/** Readings change at most this often (ms). */
const CALM = 120;
/** A touch that moves less than this is a tap (CSS pixels). */
const STILL = 4;
/** How much nearer a turn of the wheel brings the eye; and two fingers on a trackpad, as far as they spread. */
const WHEEL = 0.004;
const PINCH = 0.01;

/** What Safari tells of two fingers on a trackpad, in place of a wheel. */
interface Gesture extends UIEvent {
  scale: number;
}

/** What the picture says about itself. */
export interface Report {
  facts: Fact[];
  words: string;
}

/** The small drawing beside the picture, for the one part of the page that shows it: it may change with every frame. */
export class Drawing {
  now: { figure: Figure; live: boolean } | null = null;
  private readonly listeners = new Set<() => void>();
  get = () => this.now;
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  };
  set(figure: Figure | null, live = false): void {
    if (!figure && !this.now) return;
    this.now = figure && { figure, live };
    for (const f of this.listeners) f();
  }
}

type S = StateOf<Controls>;

/** The stage with the picture of a view on it: connects the hand, the keys and the state. */
export class Show {
  readonly stage: Stage;
  private view: View | null = null;
  private store: Store<S> | null = null;
  private picture: ViewPicture<S> | null = null;
  private stop = () => {};
  private readonly pointers = new Map<number, Point>();
  private hold: ReturnType<NonNullable<ViewPicture<S>['grab']>>;
  private spin = { azimuth: 0, elevation: 0, at: 0, frame: 0 };
  private read = 0;
  /** Where the first pointer went down, until it has moved. */
  private touch: Point | null = null;
  private told = 0;
  /** Counts the views asked for: one that arrives after a later one is not shown. */
  private asked = 0;
  /** How far apart two fingers were at the last word of them, as a share of the first. */
  private spread = 1;

  constructor(
    host: HTMLElement,
    private readonly tell: (report: Report) => void,
    private readonly drawing: Drawing,
  ) {
    this.stage = new Stage(host, () => this.drawn());
    this.stage.playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { canvas } = this.stage;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('lostpointercapture', this.up);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    // Without these Safari magnifies the page with the picture on it, which blurs it.
    canvas.addEventListener('gesturestart', this.pinch as EventListener, { passive: false });
    canvas.addEventListener('gesturechange', this.pinch as EventListener, { passive: false });
    canvas.addEventListener('keydown', this.key);
  }

  /** Shows a view in a state; the one before goes. */
  async open(view: View, store: Store<S>): Promise<void> {
    const mine = ++this.asked;
    const { default: make } = await view.picture();
    if (mine !== this.asked) return;
    this.close();
    this.view = view;
    this.store = store;
    this.stage.show((stage) => (this.picture = make(stage, store)));
    this.picture!.set(store.get(), new Set(Object.keys(store.get())));
    this.stop = store.subscribe((state, changed) => {
      this.picture?.set(state, changed);
      this.stage.invalidate();
    });
  }

  close(): void {
    this.stop();
    cancelAnimationFrame(this.spin.frame);
    // What the hand held goes with its picture.
    this.release();
    this.pointers.clear();
    this.touch = null;
    this.stage.show(null);
    this.drawing.set(null);
    this.picture = null;
    this.store = null;
    this.view = null;
  }

  dispose(): void {
    this.asked++;
    this.close();
    this.stage.dispose();
  }

  /** The state of the picture that is shown. */
  get shown(): Store<S> | null {
    return this.store;
  }

  act(name: string): void {
    this.picture?.act?.[name]?.();
    this.stage.invalidate();
  }

  /** While held, the picture without the effect that it is about. */
  compare(on: boolean): void {
    const other = this.view?.compare?.with;
    if (!other || !this.store || !this.picture) return;
    const state = on ? { ...this.store.get(), ...other } : this.store.get();
    this.picture.set(state as S, new Set(Object.keys(other)));
    this.stage.invalidate();
  }

  /** Ends all motion, films too, and waits until the picture is at rest. */
  async rest(): Promise<void> {
    const { stage, store, picture } = this;
    stage.playing = false;
    if (store) picture?.set(store.get(), new Set(Object.keys(store.get())));
    stage.invalidate();
    while (!('still' in stage.canvas.dataset)) await new Promise((next) => setTimeout(next, 50));
  }

  private drawn(): void {
    const now = performance.now();
    clearTimeout(this.read);
    const draw = (p = this.picture) => this.drawing.set(p?.figure?.() ?? null, p?.live);
    if (this.picture?.live) draw();
    const tell = () => {
      this.told = performance.now();
      const p = this.picture;
      if (!p?.live) draw();
      this.tell({ facts: p?.facts?.() ?? [], words: p?.words?.() ?? '' });
    };
    if (now - this.told > CALM) tell();
    else {
      // Until the page has shown the news it is not at rest: it says `told` itself (App.tsx).
      delete this.stage.canvas.dataset.told;
      this.read = window.setTimeout(tell, CALM);
    }
  }

  private get eye(): Numbers | undefined {
    const c = this.view?.controls.camera;
    return c?.kind === 'numbers' && c.value.length === 3 ? c : undefined;
  }

  /** Turns the eye round the picture, and moves it nearer or further. */
  private turn(azimuth: number, elevation: number, factor = 1): void {
    if (this.picture?.turn) return this.picture.turn(azimuth, elevation, factor);
    const eye = this.eye;
    if (!eye || !this.store) return;
    const [a, e, d] = this.store.get().camera as readonly number[];
    const fit = (x: number, k: number) => Math.min(eye.limits[k][1], Math.max(eye.limits[k][0], x));
    const camera = [(a + azimuth) % (2 * Math.PI), fit(e + elevation, 1), fit(d * factor, 2)];
    this.store.set({ camera } as Partial<S>);
  }

  private release(): void {
    if (this.hold) this.picture?.drop?.();
    this.hold = undefined;
    delete this.stage.canvas.dataset.held;
  }

  private down = (e: PointerEvent): void => {
    const { canvas } = this.stage;
    // The other buttons, and this one with Ctrl on a Mac, open the menu of the browser.
    if (e.button !== 0 || e.ctrlKey) return;
    canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cancelAnimationFrame(this.spin.frame);
    this.spin = { ...this.spin, azimuth: 0, elevation: 0 };
    this.touch = this.pointers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
    this.release();
    if (this.pointers.size === 1)
      this.hold = this.picture?.grab?.(this.stage.place(e.clientX, e.clientY));
    canvas.dataset.held = this.hold ? 'thing' : 'view';
  };

  private move = (e: PointerEvent): void => {
    const last = this.pointers.get(e.pointerId);
    if (!last) return;
    // It was let go where the page did not see it.
    if (!e.buttons) return this.up(e);
    const now = { x: e.clientX, y: e.clientY };
    if (this.touch && Math.hypot(now.x - this.touch.x, now.y - this.touch.y) < STILL) return;
    this.touch = null;
    if (this.hold) {
      const hand = this.stage.place(now.x, now.y);
      this.hold(this.stage.nearest(hand), hand);
    } else if (this.pointers.size === 2) {
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1];
      const span = (p: Point) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      this.turn(0, 0, span(last) / span(now));
    } else {
      const unit = 3 / Math.min(this.stage.width, this.stage.height);
      const [azimuth, elevation] = [(last.x - now.x) * unit, (now.y - last.y) * unit];
      this.turn(azimuth, elevation);
      const dt = Math.max(0.004, (e.timeStamp - this.spin.at) / 1000);
      this.spin = {
        ...this.spin,
        azimuth: azimuth / dt,
        elevation: elevation / dt,
        at: e.timeStamp,
      };
    }
    this.pointers.set(e.pointerId, now);
  };

  private up = (e: PointerEvent): void => {
    if (!this.pointers.delete(e.pointerId) || this.pointers.size) return;
    const coasts = !this.hold && e.timeStamp - this.spin.at < 60 && this.stage.playing;
    this.release();
    if (this.touch && e.type === 'pointerup' && this.picture?.tap) {
      this.picture.tap(this.stage.place(this.touch.x, this.touch.y));
      this.stage.invalidate();
    }
    this.touch = null;
    if (coasts) this.coast(performance.now());
  };

  /** Let go in motion, the view turns on for a moment. */
  private coast(last: number): void {
    this.spin.frame = requestAnimationFrame((now) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      const fade = Math.exp(-DRAG * dt);
      this.spin.azimuth *= fade;
      this.spin.elevation *= fade;
      this.turn(this.spin.azimuth * dt, this.spin.elevation * dt);
      if (Math.hypot(this.spin.azimuth, this.spin.elevation) > LEAST) this.coast(now);
    });
  }

  private wheel = (e: WheelEvent): void => {
    e.preventDefault();
    const lines = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 24 : 1;
    const by = Math.max(-60, Math.min(60, e.deltaY * lines));
    // Browsers tell of two fingers on a trackpad as of a wheel with Ctrl; a wheel itself goes in large steps.
    const fingers = e.ctrlKey && Math.abs(by) < 40;
    this.turn(0, 0, Math.exp(by * (fingers ? PINCH : WHEEL)));
  };

  private pinch = (e: Gesture): void => {
    e.preventDefault();
    // Two fingers on a screen are two pointers already.
    if (e.type === 'gesturechange' && e.scale > 0 && !this.pointers.size)
      this.turn(0, 0, this.spread / e.scale);
    this.spread = e.scale || 1;
  };

  private key = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = 0.06;
    const moves: Record<string, [number, number, number]> = {
      ArrowLeft: [-step, 0, 1],
      ArrowRight: [step, 0, 1],
      ArrowUp: [0, step, 1],
      ArrowDown: [0, -step, 1],
      '+': [0, 0, 0.92],
      '=': [0, 0, 0.92],
      '-': [0, 0, 1 / 0.92],
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    this.turn(...moves[e.key]);
  };
}
