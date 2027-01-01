import {
  DataTexture,
  FloatType,
  NearestFilter,
  RGBAFormat,
  RGFormat,
  Vector2,
  Vector3,
} from 'three';
import { WebGLRenderTarget } from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import lensShader from './lens.glsl';
import shader from './picture.glsl';
import { arrivals, critical, type Arrival } from './rays';
import responseShader from './response.glsl';
import type { controls } from './view';
import { blur, DAMP, frequency, MODES, PLACES, respond, section, WAVES } from './wave';

type S = StateOf<typeof controls>;

/** Units of time (radius of the space over the speed of light) in a second. */
const SPEED = 0.5;
const END = 13;
/** Samples across the window of the lens, and directions across its image. */
const ACROSS = 96;
const COLUMNS = 512;
/** Rays that are drawn, and pieces of each. */
const RAYS = 4;
const PARTS = 65;
/** The flash lasts so long that light is seen within this time of its arrival. */
const NOW = 0.8;
/**
 * The light of an image that still gets the full exposure, by the strongest that this hole ever sends opposite the
 * flash: a large hole swallows all but a millionth. A tenth of it counts as nothing.
 */
const DARK = 0.006;
/** The mean of a wave, by the root of that strongest light, below which it is drawn weaker. */
const FAINT = 0.014;

const direction = ([a, e]: readonly number[]) =>
  new Vector3(Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e));
const target = (width: number, height: number) =>
  new WebGLRenderTarget(width, height, {
    type: FloatType,
    depthBuffer: false,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });

export default function globe(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const table = target(WAVES, MODES);
  const patch = target(ACROSS, ACROSS);
  const rows = target(COLUMNS, ACROSS);
  const answers = new Float32Array(4 * WAVES * MODES);
  const field = new Float32Array(2 * PLACES);
  const wave = new DataTexture(field, PLACES, 1, RGFormat, FloatType);
  const ways = new Float32Array(4 * RAYS * PARTS);
  const threads = new DataTexture(ways, PARTS, RAYS, RGBAFormat, FloatType);
  const ask = new Pass(responseShader, {
    hole: { value: 0 },
    pitch: { value: 0 },
    waves: { value: new Vector3(frequency(0, 0), frequency(1, 0) - frequency(0, 0), DAMP) },
  });
  const transform = new Pass(lensShader, {
    wave: { value: wave },
    before: { value: patch.texture },
    first: { value: 1 },
    aim: { value: new Vector3() },
    pitch: { value: 0 },
    size: { value: new Vector2(COLUMNS, ACROSS) },
  });
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    ...eye.uniforms,
    wave: { value: wave },
    rows: { value: rows.texture },
    threads: { value: threads },
    threadCount: { value: 0 },
    time: { value: 0 },
    flash: { value: new Vector3() },
    toward: { value: new Vector3() },
    aside: { value: new Vector3() },
    look_: { value: new Vector3() },
    grip: { value: new Vector3() },
    loupe: { value: new Vector2() },
    pitch: { value: 0 },
    gain: { value: 1 },
    inside: { value: 0 },
    horizon: { value: 0 },
  });
  const u = pass.uniforms;
  let s = store.get();
  /** Whether the clock runs, and whether a change of the state comes from it. */
  let runs = false;
  let own = false;
  let away = Math.PI;
  let found: Arrival[] = [];
  let mean = 1;
  let strongest = 1;
  let image = { light: [] as number[], peak: 0 };

  /** The black hole or the pitch has changed: the card finds all responses anew. */
  const answer = () => {
    ask.uniforms.hole.value = s.hole;
    ask.uniforms.pitch.value = s.pitch;
    ask.draw(stage.renderer, table);
    stage.renderer.readRenderTargetPixels(table, 0, 0, WAVES, MODES, answers);
    const times = s.hole ? arrivals(Math.PI, s.hole, END).map((a) => a.when) : [Math.PI];
    strongest = Math.max(
      ...times.map((time) => {
        const size = respond(answers, s.pitch, time, field);
        for (let i = 0; i < field.length; i++) field[i] /= size;
        const { light } = section(field, Math.PI, s.pitch, 0.6);
        return Math.max(...light) * (size / s.pitch ** 3) ** 2;
      }),
    );
  };
  /** The wave at one time. */
  const ring = (time: number) => {
    // Before the wave has come out of the globe there is little of it, and that stays dark.
    mean = Math.hypot(
      respond(answers, s.pitch, time, field) / s.pitch ** 3,
      FAINT * Math.sqrt(strongest),
    );
    for (let i = 0; i < field.length; i++) field[i] /= mean * s.pitch ** 3;
    wave.needsUpdate = true;
  };
  /** The wave and its image, and whether there is anything to see in it. */
  const show = (time: number): boolean => {
    ring(time);
    image = section(field, away, s.pitch, s.size);
    return brightest() > DARK;
  };
  /** By the strongest light of this hole. */
  const brightest = () => (Math.max(...image.light) * mean ** 2) / strongest;
  const look = () => {
    const [lens, flash] = [direction(s.lens), direction(s.flash)];
    away = lens.angleTo(flash);
    const toward = flash.clone().addScaledVector(lens, -flash.dot(lens));
    if (toward.lengthSq() < 1e-8) toward.set(lens.y, -lens.x, 0);
    if (toward.lengthSq() < 1e-8) toward.set(1, 0, 0);
    u.toward.value.copy(toward.normalize());
    u.aside.value.crossVectors(lens, toward);
    u.look_.value.copy(lens);
    u.flash.value.copy(flash);
    // The handle hangs down and to the right.
    const side = new Vector3(-lens.y, lens.x, 0).normalize();
    u.grip.value
      .crossVectors(side, lens)
      .multiplyScalar(0.8)
      .addScaledVector(side, 0.6)
      .normalize();
    u.loupe.value.set(s.size, Math.sin(Math.min(s.size, 1.2)));
    u.pitch.value = s.pitch;
    u.time.value = s.time;
    u.inside.value = s.inside ? 1 : 0;
    u.horizon.value = (2 / Math.PI) * Math.atan(s.hole);
    const t = transform.uniforms;
    t.aim.value.set(Math.cos(away), Math.sin(away), s.size);
    t.pitch.value = s.pitch;
    for (const first of [1, 0]) {
      t.first.value = first;
      t.before.value = first ? rows.texture : patch.texture;
      transform.draw(stage.renderer, first ? patch : rows);
    }
  };
  const near = () => found.filter((a) => Math.abs(a.when - s.time) < NOW);
  /** At what angles rays reach the middle of the lens now. */
  const rays = (): string => {
    if (away < s.size && s.time < NOW) return 'from the flash itself';
    // Without a hole all rays meet at the point opposite the flash, and at the flash itself.
    const beat = s.time / Math.PI;
    const meets = Math.round(beat) % 2 ? Math.PI - away : away;
    if (
      !s.hole &&
      beat > 0.5 &&
      Math.abs(beat - Math.round(beat)) * Math.PI < NOW &&
      meets < s.size
    )
      return 'from everywhere';
    const now = near().sort((a, b) => Math.abs(a.when - s.time) - Math.abs(b.when - s.time));
    const all = [...new Set(now.map((a) => sure(a.b, 5e-5)))];
    return all.length ? all.slice(0, 3).join(', ') : 'none';
  };
  /** The rays that reach the lens next, as lines in the globe. */
  const draw = () => {
    const { value: flash } = u.flash;
    const { value: toward } = u.toward;
    // Those that arrive now, or else the first to come.
    const now = near();
    const first = found.find((a) => a.when > s.time)?.when ?? NaN;
    const next = (now.length ? now : found.filter((a) => a.when - first < 1e-6))
      .filter((a) => a.crossings < 3)
      .slice(0, s.inside ? RAYS : 0);
    u.threadCount.value = next.length;
    // Away from the flash, in the plane of flash and lens.
    const lens = u.look_.value;
    const on = lens.clone().addScaledVector(flash, -lens.dot(flash));
    if (on.lengthSq() < 1e-8) on.copy(toward);
    on.normalize();
    next.forEach((a, k) => {
      for (let i = 0; i < PARTS; i++) {
        const along = (i / (PARTS - 1)) * a.crossings;
        const n = Math.min(a.crossings - 1, Math.floor(along));
        const share = 2 * (along - n) - 1;
        const [x, half, late] = a.at(Math.abs(share));
        const angle = a.side * (n * a.angle + a.angle / 2 + Math.sign(share) * half);
        const r = (2 / Math.PI) * Math.atan2(1, Math.max(x, 0));
        const p = flash
          .clone()
          .multiplyScalar(r * Math.cos(angle))
          .addScaledVector(on, r * Math.sin(angle));
        ways.set(
          [p.x, p.y, p.z, n * a.time + a.time / 2 + Math.sign(share) * late],
          4 * (k * PARTS + i),
        );
      }
    });
    threads.needsUpdate = true;
  };

  /** What the hand holds: the lens or the flash; it moves over the globe, or round behind its rim. */
  const onGlobe = (at: Point): Vector3 => {
    const d = eye.ray(at);
    const b = -eye.place.dot(d);
    const h = 1 - eye.place.lengthSq() + b * b;
    return eye.place
      .clone()
      .addScaledVector(d, b - Math.sqrt(Math.max(0, h)))
      .normalize();
  };

  return {
    get look() {
      return { curve: 'light' as const, exposure: 1, halo: 0.07 };
    },
    set(state, changed) {
      s = state;
      const other = changed.has('hole') || changed.has('pitch');
      if (other) answer();
      if (!own) runs &&= !changed.has('time');
      if (other || changed.has('time')) ring(s.time);
      eye.turn(s.camera);
      if ([...changed].every((k) => k === 'camera')) return;
      look();
      image = section(field, away, s.pitch, s.size);
      u.gain.value = mean ** 2 / strongest / Math.max(brightest(), DARK);
      if (['hole', 'lens', 'flash'].some((k) => changed.has(k as keyof S)))
        found = arrivals(away, s.hole, END + 1);
      draw();
    },
    step(dt) {
      if (!runs) return false;
      const time = Math.min(END, s.time + dt * SPEED);
      runs = time < END;
      own = true;
      store.set({ time });
      own = false;
      return true;
    },
    get urged() {
      return runs;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
    },
    grab(at) {
      const lens = direction(s.lens);
      const places = [lens.clone().multiplyScalar(1.13), direction(s.flash)];
      const seen = (p: Vector3) => p.dot(eye.place) > 1;
      const { x, y, depth } = eye.project(places[0]);
      const reach = (0.9 * u.loupe.value.y) / (depth * eye.wide);
      const held =
        seen(lens) && Math.hypot(x - at.x, y - at.y) < reach
          ? 'lens'
          : eye.nearest(at, [places[1]], 0.1) === 0 && seen(places[1])
            ? 'flash'
            : undefined;
      if (!held) return undefined;
      const from = direction(s[held]);
      const start = onGlobe(at);
      return (to) => {
        // The globe turns under the hand by what takes the first touch to this one.
        const d = onGlobe(to);
        const axis = start.clone().cross(d);
        const sine = axis.length();
        const p = from.clone();
        if (sine > 1e-9) p.applyAxisAngle(axis.divideScalar(sine), Math.atan2(sine, start.dot(d)));
        store.set({ [held]: [Math.atan2(p.y, p.x), Math.asin(Math.max(-1, Math.min(1, p.z)))] });
      };
    },
    act: {
      flash() {
        const starts = !runs;
        store.set({ time: starts ? 0 : s.time });
        runs = starts;
      },
      next() {
        runs = false;
        const later = [...found.filter((a) => a.when > s.time + 0.05), ...found];
        const next = later.find(({ when }) => when < END && show(when));
        show(s.time);
        if (next) store.set({ time: next.when });
      },
    },
    facts() {
      const facts: Fact[] = [
        {
          name: 'Brightest in the lens',
          value:
            brightest() > DARK / 10
              ? sure(image.peak, 0.01)
              : near().length
                ? 'too weak to show'
                : 'dark',
          hint: 'Sine of the angle, from straight in, of the brightest place towards the flash, measured in the image, which is made of the wave alone. Rings closer together than a point looks wide run into one',
        },
        {
          name: 'Rays to its middle',
          value: rays(),
          hint: 'The same for rays that arrive within 0.8 of now, the closest first: geometric optics, without the wave. 1 is light along the edge, which is weak',
        },
        {
          name: 'Photon sphere',
          value: s.hole ? sure(critical(s.hole), 5e-5) : 'none',
          hint: 'The same for rays that circle the hole for ever. Those with less fall in. It is not the horizon',
        },
        {
          name: 'A point looks',
          value: `${blur(s.pitch, s.size).toFixed(2)} wide`,
          hint: 'At half its light, near the middle of the image: a higher pitch or a larger lens is sharper',
        },
      ];
      return facts;
    },
    figure: () => ({
      title: 'Across the image, towards the flash',
      box: [200, 78],
      lines: [
        ...near().map(({ b, side }) => ({
          points: [
            [100 + 94 * b * side, 14],
            [100 + 94 * b * side, 72],
          ] as const,
          colour: '#7ab8ff',
          faint: true,
        })),
        {
          points: image.light.map(
            (y, i) =>
              [6 + (188 * i) / (image.light.length - 1), 14 + 54 * y * u.gain.value] as const,
          ),
          colour: '#e9c46a',
        },
      ],
      words: [
        { at: [6, 1], text: '−1' },
        { at: [100, 1], text: '0' },
        { at: [194, 1], text: '1' },
      ],
    }),
    words: () =>
      `A dark glass globe with blue ripples, ${s.time.toFixed(1)} after a flash on it, and a magnifying glass held to it that shows ${brightest() > DARK / 10 ? `light at ${image.peak.toFixed(2)} of its radius` : 'nothing'}.${s.inside ? ' Inside the globe rays of light wind round a dark ball.' : ''}`,
    dispose() {
      for (const x of [table, patch, rows, wave, threads, ask, transform, pass]) x.dispose();
    },
  };
}
