import { Matrix3, Vector3, Vector4, type DataTexture } from 'three';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import type { Look } from '../../gpu/develop';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { floats } from '../../gpu/textures';
import { eye, horizon } from '../../light/kerr';
import {
  brink,
  circle,
  drift,
  echo,
  fallTime,
  flux,
  lastStable,
  shadow,
  thinning,
} from '../../light/orbits';
import { heaven, skyUniforms } from '../../look/sky';
import shader from './picture.glsl';
import type { controls } from './view';

export type S = StateOf<typeof controls>;

/** Seconds become times of light across one mass: the innermost gas goes round in some seconds. */
const PACE = 6;
export const OUTER = 17;
/** Tangent of half the angle that the picture shows. */
export const WIDE = 0.38;
/** The fall begins this far away. */
const START = 30;
/** Who falls nears the inner horizon by this share of what is left in a second: in truth it is over in an instant. */
const SLOW = 0.6;
/** So far beside the edge of the dark looks who falls, and no further than its middle. */
const BESIDE = 0.75;

export const inner = (a: number, q2: number) => 1 - Math.sqrt(Math.max(0, 1 - a * a - q2));
/** Where the fall ends: hardly above the inner horizon, or close to the centre. */
export const floor = (a: number, q2: number) => {
  const r = inner(a, q2);
  return Math.max(r + 0.008 * (1 - r), 0.04);
};
export const radiusOf = (s: S): number => {
  const least = floor(s.spin, s.charge ** 2);
  return s.observer === 'falls' ? least + (START - least) * (1 - s.depth) ** 3 : s.camera[2];
};
/** The direction in which who falls sees most: the dark, and the light that burns at its edge. */
const ahead = (r: number, a: number, q2: number): [number, number] => {
  const { west, east } = brink(r, a, q2);
  return [west + Math.min(BESIDE, (east - west) / 2), 0];
};

export default function blackHole(stage: Stage, store: Store<S>): ViewPicture<S> {
  const pass = new Pass(shader, {
    ...skyUniforms(stage),
    lens: { value: new Vector3() },
    hole: { value: new Vector4() },
    eyeAt: { value: new Vector4() },
    gaze: { value: new Matrix3() },
    fall: { value: false },
    straight: { value: false },
    unfold: { value: 0 },
    middle: { value: 0 },
    rims: { value: floats([[1]]) as DataTexture },
    gasAt: { value: floats([[1]]) as DataTexture },
    gas: { value: 0 },
    heat: { value: 5600 },
    orders: { value: false },
    clock: { value: 0 },
    bright: { value: 1 },
    // Where the hole stands in the sky is our choice: towards the galaxy's centre and its north pole.
    heaven: { value: heaven([-1, -0.42, 0.13], [-0.1, 0.75, 0.7]) },
  });
  const u = pass.uniforms;
  const replace = (old: { value: DataTexture }, rows: number[][]) => {
    old.value.dispose();
    old.value = floats(rows);
  };
  let s = store.get();
  /** Whether the fall goes on by itself, whether it also turns the eye, and whether it is just taking a step. */
  let [diving, led, stepping] = [false, false, false];
  let edge: ReturnType<typeof shadow>;
  let theory = { growth: 0, thinner: 0 };
  let exposure = 1;
  let sight: Point | null = null;
  /** The drawings beside the picture: they come after it. */
  let drawings: typeof import('./drawings') | undefined;
  let coming: Promise<void> | undefined;

  /**
   * The fall makes light ahead brighter and light behind darker, and the eye adapts to where it looks: to light
   * sent with E times the frequency seen, or in the dark to that at its edge. In the end it closes.
   */
  const adapt = (r: number, E: number) => {
    const [a, q2] = [s.spin, s.charge ** 2];
    const { blue } = brink(r, a, q2);
    // All that hot gas radiates grows with the fourth power of the shift; what one sees of the stars, hardly more
    // than with the first. Neither goes dark at once where the light at the edge outshines it.
    const least = (most: number, where: number) => most / (1 + (blue / where) ** 2);
    const stars = Math.max(E, 1 / blue, least(0.03, 400));
    const gas = Math.min(40, Math.max(E ** 3, blue ** -3, least(0.02, 60)));
    u.bright.value = s.orders ? 1 : s.gas === 'none' ? stars : gas;
    const end = floor(a, q2);
    const open = Math.min(1, (r - end) / (1.5 * (end - inner(a, q2))));
    exposure = open * open * (3 - 2 * open);
  };
  const fallen = () => s.observer === 'falls' && s.depth === 1;
  const place = () => {
    const [q2, r] = [s.charge ** 2, radiusOf(s)];
    const th = Math.PI / 2 - s.camera[1];
    const falls = s.observer === 'falls';
    // The deeper, the more of the sky is in view.
    const wide = falls ? 0.85 + 0.7 / (1 + (r * horizon(s.spin, q2)) ** 2) : WIDE;
    u.eyeAt.value.set(r, th, s.camera[0] + (falls ? drift(r, s.spin, q2) : 0), wide);
    const [yaw, pitch] = falls ? s.gaze : [0, 0];
    const gaze = new Vector3(
      -Math.cos(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      Math.sin(yaw) * Math.cos(pitch),
    );
    const right = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const up = new Vector3().crossVectors(right, gaze);
    u.gaze.value.set(gaze.x, right.x, up.x, gaze.y, right.y, up.y, gaze.z, right.z, up.z);
    u.fall.value = falls;
    if (falls) return adapt(r, eye(r, th, s.spin, q2, gaze.toArray(), true)[2][0]);
    u.bright.value = exposure = 1;
    edge = shadow(r, th, s.spin, q2, 128);
    u.middle.value = edge.middle;
    if (s.unfold === 0) return;
    replace(u.rims, edge.rims as unknown as number[][]);
    const c = edge.rims[64][0];
    const a = Math.max(s.spin, 1e-3);
    theory = { growth: Math.exp(echo(c, a, q2).growth), thinner: thinning(r, th, a, q2, c) };
  };

  return {
    get look(): Partial<Look> {
      return s.orders
        ? { curve: 'paint', exposure: 0.8 * exposure, halo: 0.03 }
        : { curve: 'light', exposure, halo: 0.08 };
    },
    get urged() {
      return diving;
    },
    set(state, changed) {
      s = state;
      const q2 = s.charge ** 2;
      if (changed.has('spin') || changed.has('charge')) {
        const { r, F } = flux(s.spin, q2, OUTER, 400);
        const most = Math.max(...F);
        replace(
          u.gasAt,
          r.map((x, i) => [(F[i] / most) ** 0.25, ...circle(x, s.spin, q2).slice(0, 2)]),
        );
        u.hole.value.set(s.spin, q2, r[0], OUTER);
      }
      u.gas.value = ['none', 'dense', 'thin'].indexOf(s.gas);
      u.unfold.value = s.unfold;
      u.orders.value = s.orders;
      u.straight.value = s.straight;
      if (s.observer !== 'falls' || (changed.has('depth') && !stepping)) diving = false;
      if (s.observer === 'falls' || s.unfold > 0 || s.straight) sight = null;
      place();
    },
    step(dt) {
      u.clock.value += PACE * dt;
      if (diving) {
        // By the clock of the one who falls, until that would be too fast to see.
        const [a, q2, r] = [s.spin, s.charge ** 2, radiusOf(s)];
        const speed = Math.sqrt((2 * r - q2) * (r * r + a * a)) / (r * r);
        const least = floor(a, q2);
        const next = Math.max(least, r - dt * Math.min(PACE * speed, SLOW * (r - inner(a, q2))));
        diving = next > least;
        const depth = 1 - Math.cbrt((next - least) / (START - least));
        stepping = true;
        store.set(led ? { depth, gaze: ahead(next, a, q2) } : { depth });
        stepping = false;
      }
      return s.gas !== 'none' || diving;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
    },
    act: {
      dive() {
        store.set({ observer: 'falls', unfold: 0, depth: 0.3, gaze: [0, 0] });
        diving = led = true;
      },
    },
    tap(at) {
      const again = sight && Math.hypot(at.x - sight.x, at.y - sight.y) < 0.03;
      sight = again || s.observer === 'falls' || s.unfold > 0 ? null : at;
    },
    live: true,
    figure() {
      // Without gravity there is nothing to fall into.
      if (s.straight) return null;
      coming ??= stage.wait(import('./drawings').then((d) => (drawings = d)));
      return (sight ? drawings?.way(sight, s) : drawings?.course(s)) ?? null;
    },
    grab(from) {
      if (s.observer !== 'falls') return undefined;
      const [yaw, pitch] = s.gaze;
      led = false;
      return (to) =>
        store.set({ gaze: [yaw - (to.x - from.x) * 0.9, pitch - (to.y - from.y) * 0.9] });
    },
    facts() {
      const [a, q2, r] = [s.spin, s.charge ** 2, radiusOf(s)];
      const M = (x: number, digits = 2) => `${x.toFixed(digits)} M`;
      const list = [
        {
          name: 'You are at',
          value: M(r),
          hint: 'Distance as the circumference of a sphere, divided by 2π, without spin',
        },
        {
          name: 'Horizon',
          value: M(1 / horizon(a, q2), 3),
          hint: 'From here on nothing comes back',
        },
        {
          name: 'Inner edge of the disc',
          value: M(lastStable(a, q2), 3),
          hint: 'The last stable circle of matter',
        },
      ];
      if (s.observer === 'falls') {
        const left = fallTime(r, floor(a, q2), Math.PI / 2 - s.camera[1], a, q2);
        const { blue } = brink(r, a, q2);
        list.push(
          {
            name: 'Left on your clock',
            value: M(left),
            hint: 'To the end of the fall. In the hole of our galaxy one M is 21 seconds',
          },
          {
            name: 'Light at the edge',
            value: `${Number(blue.toPrecision(3)).toLocaleString('en-GB')} × its frequency`,
            hint: 'Of the light that circles with the hole. At the inner horizon it has no limit',
          },
        );
        return list;
      }
      const wide = edge.rims[0][1] + edge.rims.at(-1)![1];
      const angle = Math.atan(edge.middle + wide / 2) - Math.atan(edge.middle - wide / 2);
      list.push({
        name: 'Shadow, across',
        value: `${((angle * 180) / Math.PI).toFixed(2)}°`,
        hint: 'Along the equator of the hole',
      });
      if (s.unfold > 0)
        list.push({
          name: 'Each ring thinner by',
          value: `${theory.thinner.toFixed(3)} here, ${theory.growth.toFixed(3)} in theory`,
          hint: 'North of the middle: measured on the rays of this picture, and from the theory of circling light',
        });
      return list;
    },
    words() {
      if (fallen()) return 'The end of a fall into a black hole: all is dark.';
      const what = s.gas === 'none' ? 'A bare black hole' : 'A black hole with a glowing disc';
      return `${what} of spin ${s.spin}, seen from a distance of ${radiusOf(s).toFixed(1)} masses, before the Milky Way.`;
    },
    dispose() {
      for (const t of [u.planck, u.glowMap, u.starCells, u.starList, u.rims, u.gasAt])
        t.value.dispose();
      pass.dispose();
    },
  };
}
