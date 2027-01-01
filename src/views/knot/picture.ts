import { Matrix4, Quaternion, Vector3, Vector4 } from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, StateOf, ViewPicture } from '../../app/view';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec4 } from '../../kernel/types';
import { remote } from '../../worker/remote';
import * as kernel from './kernel';
import shader from './picture.glsl';
import { angleOf, FLAT, universeOf, volumeOf } from './universe';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;
/** Tangent of half the angle that the picture shows. */
const WIDE = 0.85;
/** How far one drifts in a second. */
const DRIFT = 0.035;

/** Where the eye is, and how it is turned against axes that were carried there straight from the middle. */
interface Pose {
  at: Vec4;
  turn: Quaternion;
}

export default function knot(stage: Stage, store: Store<S>): ViewPicture<S> {
  const rows = (n: number) => ({ value: Array.from({ length: n }, () => new Vector4()) });
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    walls: rows(12),
    moves: rows(48),
    lines: rows(4),
    k: { value: 0 },
    wide: { value: WIDE },
    tube: { value: 0 },
    veil: { value: 1 },
    at: { value: new Vector4() },
    right: { value: new Vector4() },
    up: { value: new Vector4() },
    ahead: { value: new Vector4() },
  });
  const u = pass.uniforms;
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let space = universeOf(s.mass);
  let pose: Pose = { at: [0, 0, 0, 1], turn: new Quaternion() };
  let wave: { alpha: number; Z: number }[] = [];
  /** Sets what the page itself has asked for apart from what others have. */
  let own = false;

  const table = (list: { value: Vector4[] }, own: Vec4[], from: readonly Vec4[]) =>
    from.forEach((r, i) => {
      list.value[i].set(...r);
      own[i] = r;
    });

  /** A direction at the middle carried straight to a place, and back. */
  const carry = (v: Vector3, x: Vec4): Vec4 => {
    const { k } = space;
    const c = (k * (v.x * x[0] + v.y * x[1] + v.z * x[2])) / (1 + x[3]);
    return [v.x - c * x[0], v.y - c * x[1], v.z - c * x[2], -c * (1 + x[3])];
  };
  const back = (d: Vec4, x: Vec4): Vector3 => {
    const c = d[3] / (1 + x[3]);
    return new Vector3(d[0] - c * x[0], d[1] - c * x[1], d[2] - c * x[2]);
  };
  const axis = ({ at, turn }: Pose, x: number, y: number, z: number): Vec4 =>
    carry(new Vector3(x, y, z).applyQuaternion(turn), at);

  /** The pose after a way ahead, which may lead through walls. The particle itself is passed at a distance. */
  const float = (from: Pose, way: number): Pose => {
    const { k } = space;
    let p = from.at;
    let d = axis(from, 0, 0, Math.sign(way));
    let [right, up] = [axis(from, 1, 0, 0), axis(from, 0, 1, 0)];
    const free = kernel.reach(k, kernel.strikes(k, p, d, kernel.sine(k, 2 * s.thick))[0]);
    let left = Math.min(Math.abs(way), Math.max(0, free - 1e-3));
    for (let i = 0; i < 20 && left > 0; i++) {
      const [T, wall] = kernel.leaves(p, d);
      const here = Math.min(left, kernel.reach(k, T));
      [p, d] = kernel.onwards(k, p, d, here);
      left -= here;
      if (left <= 0) break;
      const passed = (v: Vec4) => kernel.enters(k, p, v, wall)[1];
      [right, up] = [passed(right), passed(up)];
      [p, d] = kernel.enters(k, p, d, wall);
    }
    const [r, w] = [back(right, p).normalize(), back(up, p).normalize()];
    const turn = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(r, w, new Vector3().crossVectors(r, w)),
    );
    return { at: p, turn };
  };

  const show = () => {
    const [p] = kernel.tidy(space.k, pose.at, [1, 0, 0, 0]);
    pose.at = p;
    u.at.value.set(...p);
    u.right.value.set(...axis(pose, 1, 0, 0));
    u.up.value.set(...axis(pose, 0, 1, 0));
    u.ahead.value.set(...axis(pose, 0, 0, 1));
  };
  const keep = () => {
    own = true;
    const { at, turn } = pose;
    store.set({ place: [at[0] / at[3], at[1] / at[3], at[2] / at[3]], gaze: turn.toArray() });
    own = false;
    show();
  };
  /** Looks to the right and up by these angles. */
  const look = (from: Quaternion, right: number, up: number) => {
    const by = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), right);
    pose.turn = from
      .clone()
      .multiply(by)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -up))
      .normalize();
  };

  return {
    look: { curve: 'light', exposure: 1.1, halo: 0.1 },
    get busy() {
      return work.busy;
    },
    set(state, changed) {
      s = state;
      if (changed.has('grain'))
        void work.ask('amplitude', s.grain, 240).then((list) => {
          wave = list;
          stage.invalidate();
        });
      if (changed.has('mass')) {
        space = universeOf(s.mass);
        table(u.walls, kernel.walls, space.walls);
        table(u.moves, kernel.moves, space.moves.flat());
        table(u.lines, kernel.lines, space.lines);
        u.k.value = space.k;
      }
      u.tube.value = s.thick;
      u.veil.value = s.films ? 1 : 0;
      if (!own && (changed.has('place') || changed.has('gaze')))
        pose = {
          at: [...s.place, 1] as unknown as Vec4,
          turn: new Quaternion(...s.gaze).normalize(),
        };
      // Where the walls have moved over the eye, it comes in through another one.
      for (let i = 0; i < 6; i++) {
        const out = space.walls.map((l) => kernel.along(l, pose.at));
        const worst = out.indexOf(Math.max(...out));
        if (out[worst] <= 1e-9) break;
        const [p] = kernel.tidy(space.k, pose.at, [1, 0, 0, 0]);
        const through = (x: number, y: number, z: number) =>
          kernel.enters(space.k, p, axis({ at: p, turn: pose.turn }, x, y, z), worst);
        const [q, right] = through(1, 0, 0);
        const [, up] = through(0, 1, 0);
        const [r, w] = [back(right, q).normalize(), back(up, q).normalize()];
        pose = {
          at: q,
          turn: new Quaternion().setFromRotationMatrix(
            new Matrix4().makeBasis(r, w, new Vector3().crossVectors(r, w)),
          ),
        };
      }
      show();
    },
    step(dt) {
      pose = float(pose, DRIFT * dt);
      show();
      // Frames that come slowly must not run into one another.
      if (dt > 0.03) stage.invalidate();
      return true;
    },
    draw(frame) {
      u.lens.value = frame.lens;
      pass.draw(stage.renderer, frame.target);
    },
    grab(at) {
      const d = new Vector3(at.x * WIDE, at.y * WIDE, 1).normalize();
      // The nearest piece of the particle, through the walls, may be taken hold of: then it is its mass that moves.
      if (meets(d)) {
        const { mass } = s;
        return (near, to = near) =>
          store.set({ mass: Math.min(0.2499, Math.max(0.1251, mass + 0.03 * (to.y - at.y))) });
      }
      const from = pose.turn.clone();
      return (near, to = near) => {
        look(from, -WIDE * (to.x - at.x), -WIDE * (to.y - at.y));
        keep();
      };
    },
    turn(right, up, factor) {
      if (factor !== 1) pose = float(pose, -0.6 * Math.log(factor));
      else look(pose.turn.clone(), right, up);
      keep();
    },
    facts() {
      const { k, length, volume } = space;
      const flat = Math.abs(angleOf(s.mass) - FLAT) < 2e-6;
      return [
        {
          name: 'Space',
          value: flat ? 'flat' : k < 0 ? 'curved like a saddle' : 'curved like a sphere',
          hint: 'The same everywhere, except on the particle',
        },
        {
          name: 'Angle round the particle',
          value: `${((space.alpha * 180) / Math.PI).toFixed(2)}°`,
          hint: '360° (1 − 4Gm)',
        },
        {
          name: 'Curvature',
          value: flat ? '0' : sure(k, 5e-6),
          hint: 'Times the volume to the power 2/3',
        },
        {
          name: 'Volume, at curvature ±1',
          value: flat ? 'as you like' : sure(volume, 5e-9),
          hint: 'In units of the radius of curvature',
        },
        {
          name: 'Way round the particle’s loop',
          value: sure(length, 5e-6),
          hint: 'In units of the cube root of the volume',
        },
      ];
    },
    figure: () => (wave.length ? drawing(wave, s) : null),
    words: () =>
      `Inside a closed universe that is curved like a ${space.k < 0 ? 'saddle' : 'sphere'}: one knotted golden particle, seen many times, and the films that it spans.`,
    dispose() {
      work.dispose();
      pass.dispose();
    },
  };

  /** Whether the first thing that this ray meets within a few cells is the particle. */
  function meets(v: Vector3): boolean {
    const { k } = space;
    let [p, d] = [pose.at, carry(v.applyQuaternion(pose.turn), pose.at)] as [Vec4, Vec4];
    let far = 0;
    for (let i = 0; i < 6 && far < 1.6; i++) {
      const [T, wall] = kernel.leaves(p, d);
      if (kernel.strikes(k, p, d, kernel.sine(k, 1.3 * s.thick))[0] < T) return true;
      const here = kernel.reach(k, T);
      far += here;
      [p, d] = kernel.onwards(k, p, d, here);
      [p, d] = kernel.enters(k, p, d, wall);
    }
    return false;
  }
}

/** The quantum amplitude of this universe over the mass of its particle, and the classical volume's share in it. */
function drawing(wave: { alpha: number; Z: number }[], s: S): Figure {
  const [W, H] = [232, 104];
  const most = Math.max(...wave.map((p) => Math.abs(p.Z)));
  const x = (alpha: number) => W - 6 - ((W - 12) * alpha) / Math.PI;
  const y = (Z: number) => H / 2 + ((H / 2 - 8) * Z) / most;
  const alpha = angleOf(s.mass);
  const now = wave.reduce((a, b) =>
    Math.abs(b.alpha - alpha) < Math.abs(a.alpha - alpha) ? b : a,
  );
  // Steepest descent (2401.13900, section 4.4), and the same with two saddles where space is a sphere.
  const guess = wave.flatMap(({ alpha: a }) => {
    const D = (3 - 2 * Math.cos(a)) * (1 + 2 * Math.cos(a));
    if (Math.abs(D) < 0.5) return [];
    const V = volumeOf(a) / (2 * Math.PI * s.grain ** 2);
    const Z =
      Math.SQRT2 * Math.abs(D) ** -0.25 * (D > 0 ? Math.exp(-V) : 2 * Math.cos(V - Math.PI / 4));
    return [{ a, y: y(Math.max(-1.15 * most, Math.min(1.15 * most, Z))), left: D < 0 }];
  });
  const half = (left: boolean) =>
    guess.filter((g) => g.left === left).map((g): [number, number] => [x(g.a), g.y]);
  return {
    title: 'The exact quantum amplitude, over the mass. Faint: what the volume alone foretells',
    box: [W, H],
    lines: [
      {
        points: [
          [x(FLAT), 4],
          [x(FLAT), H - 4],
        ],
        colour: '#5b6577',
        faint: true,
      },
      {
        points: [
          [6, y(0)],
          [W - 6, y(0)],
        ],
        colour: '#5b6577',
        faint: true,
      },
      { points: half(true), colour: '#8fb4e8', faint: true },
      { points: half(false), colour: '#8fb4e8', faint: true },
      { points: wave.map((p) => [x(p.alpha), y(p.Z)] as const), colour: '#e9c46a' },
      {
        points: Array.from(
          { length: 13 },
          (_, i) =>
            [
              x(now.alpha) + 3 * Math.cos((i * Math.PI) / 6),
              y(now.Z) + 3 * Math.sin((i * Math.PI) / 6),
            ] as const,
        ),
        colour: '#ffffff',
        fill: '#ffffff',
        closed: true,
      },
    ],
    words: [
      { at: [x(FLAT) - 36, 6], text: 'sphere', colour: '#8b97a9' },
      { at: [x(FLAT) + 5, 6], text: 'saddle', colour: '#8b97a9' },
    ],
  };
}
