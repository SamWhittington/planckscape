import { expect } from 'vitest';
import { Stage, type Frame } from '../gpu/stage';
import { initial, keeper, type Store } from './store';
import type { Controls, StateOf, View, ViewPicture } from './view';

let host: HTMLElement | undefined;
let last: Stage | undefined;

/** For tests in the browser: a view's picture on a stage of its own, at rest, connected to its state. */
export async function onStage<C extends Controls>(
  make: (stage: Stage, store: Store<StateOf<C>>) => ViewPicture<StateOf<C>>,
  controls: C,
  state: Partial<StateOf<C>> = {},
  {
    width = 300,
    height = 300,
    samples = 8,
    repair,
  }: { width?: number; height?: number; samples?: number; repair?: View<C>['repair'] } = {},
) {
  last?.dispose();
  host?.remove();
  host = document.createElement('div');
  host.style.cssText = `width: ${width}px; height: ${height}px; position: fixed; left: 0; top: 0`;
  document.body.append(host);
  const stage = (last = new Stage(host));
  stage.playing = false;
  await expect.poll(() => stage.width).toBe(width);
  const store = keeper({ controls, repair }, { ...initial(controls), ...state });
  let picture!: ViewPicture<StateOf<C>>;
  stage.show((s) => (picture = make(s, store)));
  picture.set(store.get(), new Set(Object.keys(store.get())));
  store.subscribe((s, changed) => picture.set(s, changed));
  const draw = (n = samples): Frame => stage.settle(n);
  /** Light (green, linear) in a rectangle: two pixels for each CSS pixel, from the lower left. */
  const light = (x: number, y: number, w = 1, h = 1): number[] =>
    [...stage.read(x, y, w, h)].filter((_, i) => i % 4 === 1);
  return { stage, store, picture, draw, light, frame: draw() };
}
