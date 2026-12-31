import {
  DataTexture,
  FloatType,
  NearestFilter,
  RGBAFormat,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec3 } from '../../kernel/types';
import { soapUniforms } from '../../look/soap';
import {
  algebra,
  bubble,
  clusters,
  KNOTS,
  MOST,
  pairs,
  places,
  REACH,
  type Bubble,
} from './bubble';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** The most bubbles there can be: one for each pair of beads. */
const SPHERES = (MOST * (MOST - 1)) / 2;
/** The radius of a bead, and how near in the picture one that is held leaps to another. */
const BEAD = 0.085;
const LEAP = 0.04;
/** The step from ring to ring, in x: between two rings each bubble has the area 4π times this. */
export const RUNG = 0.25;
/** How fast beads that are let go run together (a share of the distance in a second), and what is near enough. */
const HASTE = 1.1;
const NEAR = 0.05;

const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * The thickness (nm) of a film where the sphere has the curvature K, in units of that of a round sphere
 * of the same area. A neck is thin, and black before it breaks.
 */
const thickness = (K: number) => 640 / (1 + Math.exp(-1.15 * (K - 1.05)));

export default function bubbles(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const width = 2 * (KNOTS + 1);
  const data = new Float32Array(4 * width * SPHERES);
  const table = new DataTexture(data, width, SPHERES, RGBAFormat, FloatType);
  table.minFilter = table.magFilter = NearestFilter;
  const list = (n: number) => Array.from({ length: n }, () => new Vector4());
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    ...eye.uniforms,
    ...soapUniforms(),
    facing: { value: new Vector2() },
    knots: { value: table },
    bubbles: { value: 0 },
    rods: { value: 0 },
    beads: { value: 0 },
    from: { value: list(SPHERES) },
    to: { value: list(SPHERES) },
    bead: { value: list(MOST) },
    clock: { value: 0 },
    rungs: { value: RUNG },
  });
  const u = pass.uniforms;
  let s = store.get();
  let beads = places(s.beads);
  /** The bubbles along the chain, with nothing where one has vanished. */
  let chain: (Bubble | undefined)[] = [];
  let gathering = false;
  let own = false;
  const write = (list: readonly Vec3[]) => {
    own = true;
    store.set({ beads: list.flat().map((x) => Math.min(REACH, Math.max(-REACH, x))) });
    own = false;
  };

  const blow = () => {
    beads = places(s.beads);
    const n = beads.length;
    const constant = s.constant;
    const all = pairs(n, s.every).map(([i, j]) => {
      const others = beads.filter((_, k) => k !== i && k !== j);
      return { i, j, b: bubble(beads[i], beads[j], others, constant) };
    });
    chain = pairs(n, false).map(([i]) => all.find((x) => x.i === i && x.j === i + 1)!.b);
    let count = 0;
    for (const { i, j, b } of all) {
      if (!b) continue;
      const { distance: d, height, widest, knots } = b;
      // Every bubble is drawn from bead to bead, whatever its size in its own space.
      const scale = d / height;
      u.from.value[count].set(...beads[i], 0);
      u.to.value[count].set(...beads[j], (widest * scale) ** 2);
      knots.forEach((k, at) => {
        const texel = 4 * (count * width + 2 * at);
        const square = scale * scale;
        data.set([k.z * scale, k.square * square, k.slope * scale, k.middle * square], texel);
        data.set([thickness(k.curvature * d), k.l, d, 0], texel + 4);
      });
      count++;
    }
    u.bubbles.value = u.rods.value = count;
    u.beads.value = n;
    const together = clusters(beads);
    beads.forEach((b, i) => {
      const same = beads.findIndex((c) => far(b, c) === 0);
      const first = clusters(beads.slice(0, same + 1)).length - 1;
      u.bead.value[i].set(...b, BEAD * Math.cbrt(together[first]));
    });
    table.needsUpdate = true;
  };

  return {
    look: { curve: 'light', exposure: 0.95, halo: 0.06 },
    set(state, changed) {
      s = state;
      if (!own && changed.has('beads')) gathering = false;
      if (['beads', 'constant', 'every'].some((k) => changed.has(k as keyof S))) blow();
      eye.turn(s.camera);
      u.facing.value.set(-Math.cos(s.camera[0]), -Math.sin(s.camera[0]));
    },
    get urged() {
      return gathering;
    },
    step(dt) {
      u.clock.value += dt;
      if (gathering) {
        const middle = [0, 1, 2].map((k) => beads.reduce((m, b) => m + b[k] / beads.length, 0));
        const goal = middle as unknown as Vec3;
        const most = Math.max(...beads.map((b) => far(b, goal)));
        // At an even pace towards the end, not ever more slowly.
        const left = most < NEAR ? 0 : Math.max(0, 1 - HASTE * dt * Math.max(0.35, 0.8 / most));
        write(beads.map((b) => b.map((x, k) => goal[k] + (x - goal[k]) * left) as unknown as Vec3));
        gathering = left > 0;
      }
      return true;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
    },
    grab(at) {
      let i = eye.nearest(at, beads, 0.1);
      if (i < 0) return undefined;
      gathering = false;
      const start = beads[i];
      return (to) => {
        // It leaps to a bead beside which it is seen, however far behind that one lies.
        const others = beads.map((b, k): Vec3 => (k === i ? [1e9, 0, 0] : b));
        const near = eye.nearest(to, others, LEAP);
        const placed = near < 0 ? eye.onto(to, start).toArray() : beads[near];
        write(beads.map((b, k) => (k === i ? placed : b)));
        // Where beads touch, the chain may have been put in another order.
        if (near >= 0) i = beads.findIndex((b) => far(b, placed) < 1e-3);
      };
    },
    act: {
      add() {
        if (beads.length >= MOST) return;
        // On from the last one, turned a little so that the chain winds.
        const [a, b] = beads.slice(-2);
        const step = b.map((x, k) => x - a[k]);
        const long = Math.hypot(...step) || 1;
        const [c, d] = [Math.cos(1.2), Math.sin(1.2)];
        const next = [c * step[0] - d * step[1], d * step[0] + c * step[1], -step[2] + 0.3];
        write([...beads, b.map((x, k) => x + (next[k] * 1.3) / long) as unknown as Vec3]);
      },
      remove() {
        if (beads.length > 2) write(beads.slice(0, -1));
      },
      gather() {
        gathering = !gathering;
      },
    },
    facts() {
      const areas = chain.map((b) => (b ? sure(4 * Math.PI * b.distance, 5e-3) : '0'));
      return [
        {
          name: 'Distances',
          value: chain.map((b) => sure(b?.distance ?? 0, 5e-4)).join(', '),
          hint: 'From bead to bead along the chain',
        },
        {
          name: 'Areas',
          value: areas.join(', '),
          hint: 'Of the bubbles between them: 4π times the distance',
        },
        {
          name: 'Gauge algebra',
          value: algebra(beads, s.constant),
          hint: 'Of M-theory on this space, in the seven dimensions that are left',
        },
      ];
    },
    figure: () => diagram(chain),
    words: () =>
      `${beads.length} golden beads in the dark, joined by thin rods in a chain, with a soap bubble round each rod. ${chain.filter((b) => !b).length} bubbles of the chain have vanished.`,
    dispose() {
      for (const t of [table, u.newton.value, u.swirl.value]) t.dispose();
      pass.dispose();
    },
  };
}

/** The bubbles of the chain at their true sizes, all to one scale, and the Dynkin diagram below them. */
function diagram(chain: (Bubble | undefined)[]): Figure {
  const [w, h] = [200, 110];
  const lines: Figure['lines'] = [];
  const total = chain.reduce((sum, b) => sum + (b?.height ?? 0), 0);
  const widest = Math.max(1e-9, ...chain.map((b) => b?.widest ?? 0));
  const k = Math.min((w - 20) / Math.max(total, 1e-9), 34 / widest);
  let x = (w - k * total) / 2;
  const nodes = chain.map((_, i) => (w * (i + 0.5)) / chain.length);
  for (const b of chain) {
    if (!b) continue;
    const side = (sign: number) =>
      b.knots.map((p): [number, number] => [x + k * p.z, 72 + sign * k * Math.sqrt(p.square)]);
    lines.push({ points: [...side(1), ...side(-1).reverse()], colour: '#7fc4e8', closed: true });
    x += k * b.height;
  }
  const circle = (at: number, r: number) =>
    Array.from({ length: 25 }, (_, i): [number, number] => [
      at + r * Math.cos((i * Math.PI) / 12),
      14 + r * Math.sin((i * Math.PI) / 12),
    ]);
  nodes.slice(1).forEach((at, i) =>
    lines.push({
      points: [
        [nodes[i] + 6, 14],
        [at - 6, 14],
      ],
      colour: '#e9c46a',
    }),
  );
  chain.forEach((b, i) =>
    lines.push({
      points: circle(nodes[i], 6),
      colour: '#e9c46a',
      closed: true,
      ...(!b && { fill: '#e9c46a' }),
    }),
  );
  return { title: 'True sizes, and the Dynkin diagram', box: [w, h], lines };
}
