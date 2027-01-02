import type { Picture, Stage } from '../gpu/stage';
import type { Store } from './store';

export const WINGS = {
  holes: 'Black holes',
  strings: 'Strings',
  loops: 'Loops and foams',
  topology: 'Topology',
  holography: 'Holography',
  chance: 'Chance and the beginning',
} as const;

/** What the list of views shows: in `card.ts` of each view's folder. */
export interface Card {
  /** Place in the atlas. */
  order: number;
  wing: keyof typeof WINGS;
  name: string;
  /** One sentence: what one does here, and what happens. */
  line: string;
  /** The state that the poster in the gallery shows, as in an address; without it that in which the view opens. */
  poster?: string;
}

export const MATHEMATICS = {
  theorem: 'proved',
  exact: 'solved in closed form or in whole numbers',
  numerical: 'converged, with the error stated',
  conjecture: 'tested, not proved',
} as const;
export const PHYSICS = {
  observed: 'tested against nature',
  established: 'follows from a theory that nobody disputes, but untested here',
  toy: 'a solvable cousin of the real problem',
  proposal: 'the answer of one school',
  contested: 'specialists disagree',
} as const;

/** The values that make up a picture, by the names of the controls. */
export type State = Record<string, number | string | boolean | readonly number[]>;

interface Shown {
  label: string;
  /** What it does, for the pointer that rests on it and for screen readers. */
  hint: string;
  /** Shown only while this holds. */
  when?: (state: never) => boolean;
}
export interface Slider extends Shown {
  kind: 'slider';
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
}
export interface Choice<T extends string = string> extends Shown {
  kind: 'choice';
  value: T;
  options: Record<T, string>;
}
export interface Toggle extends Shown {
  kind: 'toggle';
  value: boolean;
}
/** Numbers that are changed in the picture: a camera, points, a drawing. */
export interface Numbers {
  kind: 'numbers';
  value: readonly number[];
  /** Least and greatest value of each number; the last pair holds for all that follow. */
  limits: readonly (readonly [number, number])[];
  /** How many numbers there may be. */
  count: readonly [number, number];
  /** How many digits of each the address keeps: 5, if nothing else is said. */
  digits?: number;
}
export type Control = Slider | Choice | Toggle | Numbers;
export type Controls = Record<string, Control>;
/** The state that goes with the controls. */
export type StateOf<C extends Controls> = {
  -readonly [K in keyof C]: C[K] extends Choice<infer T>
    ? T
    : C[K] extends Slider
      ? number
      : C[K] extends Toggle
        ? boolean
        : readonly number[];
};

type More<S extends Shown> = Partial<Pick<S, 'when'>>;
export const slider = (
  min: number,
  max: number,
  value: number,
  label: string,
  hint: string,
  more: More<Slider> & { step?: number; unit?: string } = {},
): Slider => ({ kind: 'slider', min, max, value, label, hint, step: 0.01, unit: '', ...more });
export const choice = <T extends string>(
  options: Record<T, string>,
  value: NoInfer<T>,
  label: string,
  hint: string,
  more: More<Choice> = {},
): Choice<T> => ({ kind: 'choice', options, value, label, hint, ...more });
export const toggle = (
  value: boolean,
  label: string,
  hint: string,
  more: More<Toggle> = {},
): Toggle => ({ kind: 'toggle', value, label, hint, ...more });
export const numbers = (
  value: readonly number[],
  limits: Numbers['limits'],
  count: Numbers['count'] = [value.length, value.length],
  digits?: number,
): Numbers => ({ kind: 'numbers', value, limits, count, digits });
/** Azimuth and elevation (radians) and distance of the eye: turned by dragging the picture. */
export const camera = (
  value: readonly [number, number, number],
  distance: readonly [number, number],
  elevation: readonly [number, number] = [-1.55, 1.55],
): Numbers => numbers(value, [[-Infinity, Infinity], elevation, distance]);

/** A number that others have published or that follows from a theorem, and ours. */
export interface Oracle {
  name: string;
  run: () => number | Promise<number>;
  expected: number;
  tolerance: number;
  /** Where the expected value comes from. */
  source: string;
}
export const oracle = (
  name: string,
  run: Oracle['run'],
  expected: number,
  tolerance: number,
  source: string,
): Oracle => ({ name, run, expected, tolerance, source });

/** A statement of the view, how sure it is, and where that is shown. */
export interface Claim {
  text: string;
  status: keyof typeof MATHEMATICS | keyof typeof PHYSICS;
  source: string;
}
export const claim = (text: string, status: Claim['status'], source: string): Claim => ({
  text,
  status,
  source,
});

/** A number read off the picture. */
export interface Fact {
  name: string;
  value: string;
  hint?: string;
}

/** A place in the picture, in its units: the space that the panel leaves free is 2 across. */
export interface Point {
  x: number;
  y: number;
}

/** A small drawing beside the picture: lines and dots in a box of the given width and height. */
export interface Figure {
  title: string;
  box: readonly [width: number, height: number];
  lines: {
    points: readonly (readonly [number, number])[];
    colour: string;
    faint?: boolean;
    closed?: boolean;
    fill?: string;
  }[];
  words?: { at: readonly [number, number]; text: string; colour?: string }[];
}

/** What is said of one of several things that a view shows: in front of what it says of all of them. */
export interface Chapter {
  name: string;
  /** Who found it, and when. */
  by: string;
  line: string;
  mathematics: keyof typeof MATHEMATICS;
  error?: string;
  physics: keyof typeof PHYSICS;
  standing: string;
  cheats: string;
  about: string;
  claims: Claim[];
}
/** A small drawing of a scene, as the paths of an SVG of 84 by 62, and the class of each in app.css. */
export type Mini = readonly (readonly [kind: string, path: string])[];

export interface ViewPicture<S> extends Picture {
  /** Take over the state; the names of what has changed. */
  set(state: S, changed: ReadonlySet<keyof S>): void;
  facts?(): Fact[];
  /** What is to be seen, in words, for those who cannot see it. */
  words?(): string;
  /**
   * The hand takes hold of something: what follows it, or nothing, and then the view turns. The hand may go
   * out of the picture, but what it holds stays there: `to` is the nearest place in it. For what only turns
   * or slides under the hand there is `hand`, where that really is.
   */
  grab?(at: Point): ((to: Point, hand?: Point) => void) | undefined;
  /** The hand lets go of it. */
  drop?(): void;
  /** A touch without a movement. */
  tap?(at: Point): void;
  /**
   * Keys, wheel and two fingers where there is no control `camera`: steps to the right and upwards (in
   * radians of the eye), and the factor by which it goes away.
   */
  turn?(right: number, up: number, factor: number): void;
  figure?(): Figure | null;
  /** That drawing moves with the picture: it is asked for with every frame, and always beside the picture. */
  readonly live?: boolean;
  /** What the buttons do. */
  act?: Record<string, () => void>;
}

export interface View<C extends Controls = Controls> {
  mathematics: keyof typeof MATHEMATICS;
  /** The size of the error, where the mathematics is numerical. */
  error?: string;
  physics: keyof typeof PHYSICS;
  /** Why it stands there as physics. */
  standing: string;
  /** Where the picture lies. */
  cheats: string;
  /** What is to be seen and why it matters. */
  about: string;
  controls: C;
  /** Buttons: the names of what the picture can do, with label and hint, and when it can. */
  actions?: Record<string, [label: string, hint: string, when?: (state: StateOf<C>) => boolean]>;
  /** States worth seeing, by name. */
  scenes: Record<string, Partial<StateOf<C>>>;
  /** Their small drawings, where a name alone says too little; and the families in which so many of them are shown. */
  minis?: Record<string, Mini>;
  families?: Record<string, readonly string[]>;
  /** Controls that may move while a scene still counts as the same; without it the camera. */
  loose?: readonly (keyof C)[];
  /** What is told of the thing that is shown now, if they are several. */
  chapter?: (state: StateOf<C>) => Chapter;
  /** Makes a state consistent: what cannot be together is changed. */
  repair?: (state: StateOf<C>) => StateOf<C>;
  /** What the picture is compared with while the key C is held, and in words. */
  compare?: { with: Partial<StateOf<C>>; name: string };
  claims: Claim[];
  oracles: Oracle[];
  /** To the same thing in another view: its folder, and what connects them. */
  threads: [view: string, words: string][];
  picture: () => Promise<{
    default: (stage: Stage, store: Store<StateOf<C>>) => ViewPicture<StateOf<C>>;
  }>;
}
export const view = <C extends Controls>(v: View<C>): View<C> => v;
