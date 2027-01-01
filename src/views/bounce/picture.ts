import {
  Data3DTexture,
  LinearFilter,
  Matrix3,
  RedFormat,
  RepeatWrapping,
  Vector2,
  Vector3,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Overlay } from '../../gpu/overlay';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { skyUniforms } from '../../look/sky';
import grainFragment from './grain.glsl';
import { radius, river } from './kernel';
import mapShader from './map.glsl';
import { penrose } from './penrose';
import rideShader from './ride.glsl';
import riverVertex from './river.glsl';
import { placeOf, space, timeAt, type Space } from './space';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** Seconds from one end of the slider to the other. */
const LASTS = 22;
const GRAINS = 12000;
/** Tangent of half the angle that somebody on the star sees. */
const WIDE = 0.95;
/** The glow of the star at the radius 1 (K). */
const HEAT = 4300;

/** Numbers from 0 to 1 that look like chance and are always the same. */
function chance(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Where the star stands in the sky is our choice: `out` points from its middle to the rider. */
const heaven = (out: Vector3, up: Vector3) => {
  const z = out.normalize();
  const x = up.projectOnPlane(z).normalize();
  const y = new Vector3().crossVectors(z, x);
  return new Matrix3().set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
};

/** The space, and the time in it. Einstein's theory is the limit in which the star turns nowhere. */
export function now(s: S): { room: Space; time: number; over: boolean } {
  const room = space(s.mass);
  const time = timeAt(s.time, room);
  if (!s.classical) return { room, time, over: false };
  return { room: space(s.mass, 1e-6 * s.mass ** 2), time: Math.min(time, -1e-4), over: time >= 0 };
}

/** A star larger than this (M) would fill the picture: as it grows further the eye steps back. */
const LARGE = 2.9;

export default function bounce(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const next = chance(7);
  const cells = 64;
  const grain = new Data3DTexture(
    Uint8Array.from({ length: cells ** 3 }, () => 256 * next()),
    cells,
    cells,
    cells,
  );
  grain.format = RedFormat;
  grain.minFilter = grain.magFilter = LinearFilter;
  grain.wrapS = grain.wrapT = grain.wrapR = RepeatWrapping;
  grain.needsUpdate = true;

  const shared = {
    ...skyUniforms(stage),
    grain: { value: grain },
    heat: { value: HEAT },
    lens: { value: new Vector3() },
    a: { value: 1 },
    time: { value: 0 },
    star: { value: 1 },
    start: { value: 0 },
  };
  const map = new Pass(mapShader, { ...shared, ...eye.uniforms, shells: { value: new Vector2() } });
  const ride = new Pass(rideShader, {
    ...shared,
    gaze: { value: new Matrix3() },
    wide: { value: WIDE },
    ends: { value: new Vector3() },
    holes: { value: true },
    lags: { value: new Float32Array(4 * 40) },
    heavens: {
      value: [
        heaven(new Vector3(0.1, 0.75, 0.6), new Vector3(1, 0, 0.1)),
        heaven(new Vector3(0.6, -0.55, -0.5), new Vector3(0, 1, -0.2)),
      ],
    },
  });
  const stream = new Overlay(riverVertex, `precision highp float;\n${grainFragment}`, {
    ...eye.uniforms,
    a: shared.a,
    time: shared.time,
    star: shared.star,
    reach: { value: 16 },
    moment: { value: 0.42 },
  });
  {
    const [grains, corners, triangles]: number[][] = [[], [], []];
    for (let i = 0; i < GRAINS; i++) {
      const z = 2 * next() - 1;
      const f = 2 * Math.PI * next();
      const r = Math.sqrt(1 - z * z);
      const late = next();
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        // prettier-ignore
        grains.push(r * Math.cos(f), r * Math.sin(f), z, late);
        corners.push(x, y);
      }
      triangles.push(...[0, 1, 2, 2, 1, 3].map((k) => 4 * i + k));
    }
    stream.set(triangles, { grain: [4, grains], corner: [2, corners] });
  }

  let s = store.get();
  let { room, time, over } = now(s);
  let falling = false;

  return {
    look: { curve: 'light', halo: 0.09 },
    set(state) {
      s = state;
      ({ room, time, over } = now(s));
      shared.a.value = room.a;
      shared.time.value = time;
      shared.star.value = radius(time, room.a);
      const { horizons, ends, lags } = room;
      map.uniforms.shells.value.set(...(horizons ?? [0, 0]));
      ride.uniforms.ends.value.set(...ends);
      ride.uniforms.holes.value = horizons !== null;
      lags.forEach((v, i) => ride.uniforms.lags.value.set(v, 4 * i));
      const [azimuth, elevation, distance] = s.camera;
      eye.turn([azimuth, elevation, distance * Math.max(1, shared.star.value / LARGE)]);
      const [yaw, pitch] = s.gaze;
      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      const ahead = new Vector3(cy * cp, sy * cp, sp);
      const right = new Vector3(sy, -cy, 0);
      const up = new Vector3().crossVectors(right, ahead);
      ride.uniforms.gaze.value.set(ahead.x, right.x, up.x, ahead.y, right.y, up.y, ahead.z, right.z, up.z); // prettier-ignore
    },
    get urged() {
      return falling;
    },
    step(dt) {
      if (falling) {
        const later = Math.min(1, s.time + (2 * dt) / LASTS);
        falling = later < 1;
        store.set({ time: later });
      }
      return falling;
    },
    draw(frame) {
      shared.lens.value.copy(frame.lens);
      shared.start.value = (frame.sample * 0.618034 + 0.5) % 1;
      if (s.where === 'ride') return ride.draw(stage.renderer, frame.target);
      map.draw(stage.renderer, frame.target);
      stream.draw(stage.renderer, frame);
    },
    act: {
      fall() {
        if (s.time > 0.99) store.set({ time: -1 });
        falling = true;
      },
    },
    grab(from) {
      if (s.where === 'ride') {
        const [yaw, pitch] = s.gaze;
        return (near, to = near) =>
          store.set({ gaze: [yaw + (to.x - from.x) * 0.8, pitch - (to.y - from.y) * 0.8] });
      }
      const size = shared.star.value;
      const distance = eye.distance;
      const rim = size / (Math.sqrt(distance ** 2 - size ** 2) * eye.wide);
      const at = Math.hypot(from.x, from.y);
      if (at > Math.max(1.15 * rim, 0.08)) return undefined;
      falling = false;
      let side = s.time < 0 ? -1 : 1;
      let low = false;
      return (to) => {
        // Its edge follows the hand. Pressed as far as it goes, the star turns, and grows on the other side.
        const edge = (rim * Math.hypot(to.x, to.y)) / Math.max(at, 0.02);
        const r = distance * Math.sin(Math.atan(edge * eye.wide));
        const least = r < 1.03 * room.turn;
        if (least && !low) side = -side;
        low = least;
        store.set({ time: side * Math.min(1, placeOf(r, room)) });
      };
    },
    facts() {
      const r = shared.star.value;
      const speed = river(1 / r, room.a);
      const { horizons } = room;
      const place = over
        ? 'ended'
        : !horizons
          ? 'no horizon'
          : r > horizons[1]
            ? time < 0 ? 'outside, on this side' : 'outside, on the other side' // prettier-ignore
            : r > horizons[0]
              ? time < 0 ? 'black hole' : 'white hole' // prettier-ignore
              : 'inside the inner horizon';
      return [
        {
          name: 'Clock on the star',
          value: `${sure(time * s.mass, 5e-3)} tₚ`,
          hint: 'In Planck times; the star turns at 0',
        },
        {
          name: 'Star, radius',
          value: over ? '0' : `${sure(r * s.mass, 5e-3)} ℓₚ`,
          hint: 'In Planck lengths',
        },
        {
          name: 'River at its surface',
          value: over ? '–' : `${sure(time < 0 ? -speed : speed, 5e-3)} c`,
          hint: 'Speed of falling space at the surface, against those who hold still; inwards is negative',
        },
        { name: 'The surface is', value: place },
      ];
    },
    figure: () => (!s.classical ? penrose(room, time) : null),
    words: () =>
      s.where === 'ride'
        ? 'The sky as seen from the surface of a glowing star that collapses and bounces.'
        : `A glowing star of ${shared.star.value.toFixed(2)} times its mass, within thin shells of glass, the horizons; grains of light stream ${time < 0 ? 'inwards' : 'outwards'} along straight lines.`,
    dispose() {
      for (const t of [
        shared.planck,
        shared.glowMap,
        shared.starCells,
        shared.starList,
        shared.grain,
      ])
        t.value.dispose();
      for (const x of [map, ride, stream]) x.dispose();
    },
  };
}
