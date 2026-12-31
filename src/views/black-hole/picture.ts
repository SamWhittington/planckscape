import { Matrix3, Vector3, Vector4, type DataTexture } from 'three';
import type { Store } from '../../app/store';
import type { Figure, Point, StateOf, ViewPicture } from '../../app/view';
import type { Look } from '../../gpu/develop';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { floats } from '../../gpu/textures';
import { eye, horizon } from '../../light/kerr';
import { circle, drift, echo, flux, lastStable, shadow, thinning } from '../../light/orbits';
import { path } from '../../light/path';
import { skyUniforms } from '../../look/sky';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** Seconds become times of light across one mass: the innermost gas goes round in some seconds. */
const PACE = 6;
const OUTER = 17;
/** Tangent of half the angle that the picture shows. */
const WIDE = 0.38;
/** The fall begins this far away. */
const START = 30;

/** Where the hole stands in the sky is our choice: towards the galaxy's centre and its north pole. */
const heaven = () => {
  const centre = new Vector3(-1, -0.42, 0.13).normalize();
  const north = new Vector3(-0.1, 0.75, 0.7).projectOnPlane(centre).normalize();
  const east = new Vector3().crossVectors(north, centre);
  return new Matrix3().set(...centre.toArray(), ...east.toArray(), ...north.toArray());
};

/** How deep the fall can be followed: to the inner horizon, or close to the singularity. */
const floor = (a: number, q2: number) =>
  Math.max(1.004 * (1 - Math.sqrt(Math.max(0, 1 - a * a - q2))), 0.12);
export const radiusOf = (s: S): number => {
  const least = floor(s.spin, s.charge ** 2);
  return s.observer === 'falls' ? least + (START - least) * (1 - s.depth) ** 3 : s.camera[2];
};

export default function blackHole(stage: Stage, store: Store<S>): ViewPicture<S> {
  const pass = new Pass(shader, {
    ...skyUniforms(stage.invalidate),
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
    heaven: { value: heaven() },
  });
  const u = pass.uniforms;
  const replace = (old: { value: DataTexture }, rows: number[][]) => {
    old.value.dispose();
    old.value = floats(rows);
  };
  let s = store.get();
  let diving = false;
  let edge: ReturnType<typeof shadow>;
  let theory = { growth: 0, thinner: 0 };
  let exposure = 1;
  let sight: Point | null = null;

  const place = () => {
    const [q2, r] = [s.charge ** 2, radiusOf(s)];
    const th = Math.PI / 2 - s.camera[1];
    const falls = s.observer === 'falls';
    u.eyeAt.value.set(r, th, s.camera[0] + (falls ? drift(r, s.spin, q2) : 0), falls ? 0.85 : WIDE);
    const [yaw, pitch] = falls ? s.gaze : [0, 0];
    const ahead = new Vector3(
      -Math.cos(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      Math.sin(yaw) * Math.cos(pitch),
    );
    const right = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const up = new Vector3().crossVectors(right, ahead);
    u.gaze.value.set(ahead.x, right.x, up.x, ahead.y, right.y, up.y, ahead.z, right.z, up.z);
    u.fall.value = falls;
    // The fall makes light ahead brighter and light behind darker: the eye adapts to where it looks.
    const [E] = eye(r, th, s.spin, q2, ahead.toArray(), true)[2];
    exposure = falls ? Math.min(40, Math.max(0.03, Math.abs(E) ** 3)) : 1;
    if (falls) return;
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
        ? { curve: 'paint', exposure: 0.8, halo: 0.03 }
        : { curve: 'light', exposure, halo: 0.08 };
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
      if (s.observer !== 'falls') diving = false;
      if (s.observer === 'falls' || s.unfold > 0 || s.straight) sight = null;
      place();
    },
    step(dt) {
      u.clock.value += PACE * dt;
      if (diving) {
        // The clock of the one who falls, for whom the last part would be over in an instant.
        const [a, q2, r] = [s.spin, s.charge ** 2, radiusOf(s)];
        const speed = Math.sqrt((2 * r - q2) * (r * r + a * a)) / (r * r);
        const least = floor(a, q2);
        const next = Math.max(least, r - Math.min(speed * dt * PACE, 0.25 * r * dt * 2));
        const depth = 1 - Math.cbrt((next - least) / (START - least));
        diving = depth < 0.999;
        store.set({ depth: diving ? depth : 1 });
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
        diving = true;
      },
    },
    tap(at) {
      const again = sight && Math.hypot(at.x - sight.x, at.y - sight.y) < 0.03;
      sight = again || s.observer === 'falls' || s.unfold > 0 ? null : at;
    },
    figure: () => (sight ? drawing(sight, s) : null),
    grab(from) {
      if (s.observer !== 'falls') return undefined;
      const [yaw, pitch] = s.gaze;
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
      if (s.observer === 'falls') return list;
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

/** The way of the light that is seen at a place of the picture, from the side. */
function drawing(at: Point, s: S): Figure {
  const [a, q2, r] = [s.spin, s.charge ** 2, s.camera[2]];
  const [x, y] = [at.x * WIDE, at.y * WIDE];
  const m = Math.hypot(1, x, y);
  const ray = eye(r, Math.PI / 2 - s.camera[1], a, q2, [-1 / m, -y / m, x / m], false);
  const places = path(ray, a, q2, 60);
  // Seen from 35 degrees above the disc, with the eye far to the right.
  const [up, side, size, half] = [0.6, -1.25, 6.4, 112];
  const look = ([px, py, pz]: readonly number[]) => {
    const [u, v] = [
      px * Math.cos(side) - py * Math.sin(side),
      px * Math.sin(side) + py * Math.cos(side),
    ];
    return {
      at: [half + size * -v, 92 + size * (pz * Math.cos(up) - u * Math.sin(up))] as const,
      near: u * Math.cos(up) + pz * Math.sin(up),
    };
  };
  const ball = 1 / horizon(a, q2);
  const circle = (R: number) =>
    Array.from(
      { length: 73 },
      (_, i) => look([R * Math.cos((i * Math.PI) / 36), R * Math.sin((i * Math.PI) / 36), 0]).at,
    );
  const seen = places.map(look);
  const hidden = (p: (typeof seen)[number]) =>
    p.near < 0 && Math.hypot(p.at[0] - half, p.at[1] - 92) < size * ball;
  // The way in pieces: what is behind the hole is faint.
  const pieces: { points: (readonly [number, number])[]; faint: boolean }[] = [];
  seen.forEach((p) => {
    const faint = hidden(p);
    const last = pieces.at(-1);
    if (last?.faint === faint) last.points.push(p.at);
    else pieces.push({ points: [...(last ? [last.points.at(-1)!] : []), p.at], faint });
  });
  const round = Array.from({ length: 49 }, (_, i): [number, number] => [
    half + size * ball * Math.cos((i * Math.PI) / 24),
    92 + size * ball * Math.sin((i * Math.PI) / 24),
  ]);
  const dark = Math.hypot(...places.at(-1)!) < 2 * ball;
  return {
    title: dark
      ? 'This light would have to come out of the hole: dark'
      : 'The way of the light to your eye, from the side',
    box: [226, 168],
    lines: [
      { points: circle(lastStable(a, q2)), colour: '#8a6a3a', faint: true },
      { points: circle(OUTER), colour: '#8a6a3a', faint: true },
      { points: round, colour: '#5b6577', fill: '#000', closed: true },
      ...pieces.map((p) => ({ ...p, colour: '#e9c46a' })),
    ],
  };
}
