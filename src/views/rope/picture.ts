import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  GLSL3,
  Mesh,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import backdrop from '../../look/backdrop.glsl';
import { exponent, height } from './kernel';
import landShader from './land.glsl';
import landVertex from './land.vert.glsl';
import lineShader from './line.glsl';
import lineVertex from './line.vert.glsl';
import {
  exact,
  integral,
  LAID,
  lay,
  passes,
  river,
  slide,
  swing,
  type Piece,
  type Way,
} from './rope';
import type { controls } from './view';

type S = StateOf<typeof controls>;
/** Half the length and width of the landscape that is drawn. */
const SIZE = [4.4, 3.1] as const;
/** Steps downhill until the rope hangs still, and as many in one frame. */
export const STEPS = 900;
const MOST = 40;
const SECONDS = 7;
/** Steps after which a rope is kept, so that one can go back. */
const KEEP = 100;

export const worldOf = ({ q, h }: Pick<S, 'q' | 'h'>) => ({ q, h });
const wayOf = (s: S) => s.way as Way;

export default function rope(stage: Stage, store: Store<S>): ViewPicture<S> {
  // Where most of it happens: near the passes of the upper half.
  const eye = new Eye(0.3, new Vector3(0.5, 0.2, -0.5));
  const night = new Pass(backdrop, { lens: { value: new Vector3() } });
  const shared = { q: { value: 5 }, h: { value: 10 }, size: { value: new Vector2(...SIZE) } };
  const scene = new Scene();
  const body = (
    g: BufferGeometry,
    vertexShader: string,
    fragmentShader: string,
    uniforms: Record<string, IUniform>,
  ) => {
    const mesh = new Mesh(
      g,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader,
        fragmentShader,
        uniforms: { ...shared, ...uniforms },
        side: DoubleSide,
      }),
    );
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const land = body(grid(440, 320), landVertex, landShader, { passes: { value: new Vector4() } });
  const line = (thick: number, plain: number[]) =>
    body(new BufferGeometry(), lineVertex, lineShader, {
      thick: { value: thick },
      plain: { value: new Vector4(...plain) },
    });
  const cord = line(0.034, [0, 0, 0, 0]);
  const rivers = line(0.011, [0.12, 0.36, 0.85, 1]);

  let s = store.get();
  let laid: Piece[][] = [];
  let now: Piece[] = [];
  let done = 0;
  let running = false;
  let own = false;
  let seen = {
    value: [0, 0] as readonly [number, number],
    truth: [0, 0] as readonly [number, number],
    miss: 0,
    turns: 0,
  };

  const copy = (p: readonly Piece[]): Piece[] =>
    p.map((c) => ({ x: c.x.slice(), y: c.y.slice(), angle: c.angle.slice() }));
  /** Lets the rope slide until it is where the state wants it. Whether it is there. */
  const seek = (): boolean => {
    const goal = Math.round(s.slid * STEPS);
    if (goal === done) return true;
    if (goal < done) {
      const k = Math.floor(goal / KEEP);
      now = copy(laid[k]);
      done = k * KEEP;
    }
    for (let i = 0; i < MOST && done < goal; i++) {
      now = slide(now, worldOf(s));
      if (++done % KEEP === 0) laid[done / KEEP] = copy(now);
    }
    show();
    return done === goal;
  };
  const show = () => {
    ribbon(
      cord.geometry,
      now.map(({ x, y }) => ({ n: x.length, at: (i: number) => [x[i], y[i]] })),
    );
    const world = worldOf(s);
    const [value, truth] = [integral(now, world), exact(wayOf(s), world)];
    seen = {
      value,
      truth,
      miss: Math.hypot(value[0] - truth[0], value[1] - truth[1]) / Math.hypot(...truth),
      turns: swing(now, world),
    };
  };

  /** The place on the landscape that is seen at a place of the picture. */
  const touch = (at: Point): [number, number] | null => {
    const d = eye.ray(at);
    const p = eye.place.clone();
    const over = (v: Vector3) => v.z - height(exponent(v.x, v.y, s.q, s.h)[0]);
    for (let i = 0; i < 900 && p.z > -4; i++) {
      if (Math.abs(p.x) < SIZE[0] && Math.abs(p.y) < SIZE[1] && over(p) < 0) return [p.x, p.y];
      p.addScaledVector(d, p.z > 4 ? 0.1 : 0.02);
    }
    return null;
  };

  return {
    look: { curve: 'paint', exposure: 1.25, halo: 0.08 },
    bodies: true,
    get urged() {
      return running;
    },
    get busy() {
      return done !== Math.round(s.slid * STEPS);
    },
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      if (!own && [...changed].some((k) => k !== 'camera')) running = false;
      if (['q', 'h', 'way', 'knots'].some((k) => changed.has(k as keyof S))) {
        [shared.q.value, shared.h.value] = [s.q, s.h];
        const world = worldOf(s);
        const p = passes(world);
        (land.material.uniforms.passes.value as Vector4).set(p[0][0], p[0][1], p[1][0], p[1][1]);
        ribbon(
          rivers.geometry,
          p
            .flatMap((x) => ([1, -1] as const).map((side) => river(x, world, side, true)))
            .map((l) => ({ n: l.length, at: (i: number) => l[i] })),
        );
        now = lay(wayOf(s), s.knots.length > 2 ? s.knots : LAID[wayOf(s)]);
        laid = [copy(now)];
        done = 0;
        show();
      }
    },
    step(dt) {
      if (running) {
        const slid = Math.min(1, s.slid + dt / SECONDS);
        running = slid < 1;
        own = true;
        store.set({ slid });
        own = false;
      }
      return running;
    },
    draw(frame) {
      if (!seek()) stage.invalidate();
      night.uniforms.lens.value = frame.lens;
      night.draw(stage.renderer, frame.target);
      stage.renderer.render(scene, eye.camera(frame));
    },
    grab(at) {
      const p = touch(at);
      if (!p) return undefined;
      // The rope as it lies now becomes one through a few knots, of which the nearest follows the hand.
      const all = now
        .flatMap(({ x, y }) => Array.from(x, (u, i): [number, number] => [u, y[i]]))
        .filter(([x, y]) => Math.abs(x) < 4.2 && Math.hypot(x, y) > 0.12);
      if (!all.length) return undefined;
      const near = all.reduce(
        (a, b, i) =>
          Math.hypot(b[0] - p[0], b[1] - p[1]) < Math.hypot(all[a][0] - p[0], all[a][1] - p[1])
            ? i
            : a,
        0,
      );
      if (Math.hypot(all[near][0] - p[0], all[near][1] - p[1]) > 0.3) return undefined;
      const count = 11;
      const step = all.length / count;
      const knots = Array.from(
        { length: count },
        (_, i) => all[Math.min(all.length - 1, Math.round((i + 0.5) * step))],
      );
      const mine = Math.min(count - 1, Math.floor(near / step));
      return (to) => {
        const r = touch(to);
        if (!r) return;
        knots[mine] = r;
        // Its neighbours come along a little.
        store.set({
          slid: 0,
          knots: knots.flatMap(([x, y]) => [Number(x.toFixed(4)), Number(y.toFixed(4))]),
        });
      };
    },
    act: {
      slide() {
        if (s.slid >= 1) store.set({ slid: 0 });
        running = true;
      },
      again() {
        store.set({ slid: 0, knots: [0, 0] });
      },
    },
    facts() {
      const digits = ([a, b]: readonly [number, number]) => {
        const size = Math.max(Math.abs(a), Math.abs(b), 1e-300);
        const e = Math.floor(Math.log10(size));
        const part = (x: number) => (x / 10 ** e).toFixed(8).replace('-', '−');
        return { text: `${part(a)} ${b < 0 ? '−' : '+'} ${part(Math.abs(b))} i`, e };
      };
      const value = digits(seen.value);
      const power = (e: number) =>
        e
          ? ` · 10${String(e).replace(/[-\d]/g, (c) => ('-0123456789'.includes(c) ? '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)] : c))}`
          : '';
      return [
        {
          name: 'The rope gives',
          value: `${value.text}${power(value.e)}`,
          hint: 'The integral along the rope, computed anew at each step',
        },
        {
          name: 'Airy’s functions give',
          value: `${digits(seen.truth).text}${power(digits(seen.truth).e)}`,
          hint: 'The exact solution of the equation of Wheeler and DeWitt',
        },
        {
          name: 'They differ by',
          value: `${
            seen.miss < 1e-15
              ? '0'
              : seen.miss
                  .toExponential(0)
                  .replace('e', ' · 10^')
                  .replace(/\^([-+]?\d+)/, (_, n: string) =>
                    [...n.replace('+', '')]
                      .map((c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)])
                      .join(''),
                  )
          } of it`,
          hint: 'As a share',
        },
        {
          name: 'The integrand turns',
          value: `${sure(seen.turns, 0.05)} times`,
          hint: 'Along the rope, where it counts: ever less as the rope slides',
        },
      ];
    },
    figure: () => shapeOf(s),
    words: () =>
      `A landscape of dark stone with an abyss in its middle and four passes, and a golden rope that lies across it${s.slid > 0 ? ' and has slid downhill' : ''}.`,
    dispose() {
      for (const m of [land, cord, rivers]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      night.dispose();
    },
  };
}

/** The history of space at the passes that count: a cap of a sphere in imaginary time, then growth in real time. */
function shapeOf(s: S): Figure {
  const [W, H] = [210, 120];
  const unit = Math.min(22, 40 / Math.sqrt(Math.max(1, s.q)));
  const base = 14;
  const side: [number, number][] = [];
  const top = Math.min(Math.PI / 2, Math.asin(Math.min(1, Math.sqrt(s.q))));
  for (let i = 0; i <= 24; i++) {
    const t = (top * i) / 24;
    side.push([Math.sin(t), 1 - Math.cos(t)]);
  }
  if (s.q > 1)
    for (let i = 1; i <= 24; i++) {
      const t = (Math.acosh(Math.sqrt(s.q)) * i) / 24;
      side.push([Math.cosh(t), 1 + t]);
    }
  const at = ([r, t]: readonly [number, number], sign: number) =>
    [W / 2 + sign * unit * r, base + unit * t] as const;
  const ring = (r: number, t: number) =>
    Array.from(
      { length: 41 },
      (_, i) =>
        [
          W / 2 + unit * r * Math.cos((i * Math.PI) / 20),
          base + unit * t + unit * r * 0.16 * Math.sin((i * Math.PI) / 20),
        ] as const,
    );
  const last = side.at(-1)!;
  return {
    title:
      s.q > 1
        ? 'Space at a pass: half a sphere in imaginary time, then it grows. One picture of many'
        : 'Space at a pass: the cap of a sphere in imaginary time. One picture of many',
    box: [W, H],
    lines: [
      ...(s.q > 1 ? [{ points: ring(1, 1), colour: '#8fb4e8', faint: true }] : []),
      { points: ring(...last), colour: '#e9c46a' },
      { points: side.map((p) => at(p, 1)), colour: '#e9c46a' },
      { points: side.map((p) => at(p, -1)), colour: '#e9c46a' },
    ],
  };
}

function grid(m: number, n: number): BufferGeometry {
  const cell = new Float32Array(2 * (m + 1) * (n + 1));
  const index = new Uint32Array(6 * m * n);
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= m; i++)
      cell.set([(2 * i) / m - 1, (2 * j) / n - 1], 2 * (j * (m + 1) + i));
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < m; i++, k += 6) {
      const a = j * (m + 1) + i;
      index.set([a, a + 1, a + m + 2, a, a + m + 2, a + m + 1], k);
    }
  return new BufferGeometry()
    .setAttribute('cell', new BufferAttribute(cell, 2))
    .setIndex(new BufferAttribute(index, 1));
}

/** Lines as strips: each place twice, with the next one to tell the direction. */
function ribbon(
  g: BufferGeometry,
  lines: readonly { n: number; at: (i: number) => readonly [number, number] }[],
): void {
  const count = lines.reduce((s, l) => s + l.n, 0);
  const old = g.getAttribute('place_') as BufferAttribute | undefined;
  if (!old || old.count < 2 * count) {
    // A larger buffer needs a fresh object on the card.
    g.dispose();
    const room = 2 * Math.ceil(1.3 * count + 64);
    g.setAttribute(
      'place_',
      new BufferAttribute(new Float32Array(4 * room), 4).setUsage(DynamicDrawUsage),
    );
    g.setAttribute(
      'side',
      new BufferAttribute(
        Float32Array.from({ length: room }, (_, i) => (i % 2 ? 1 : -1)),
        1,
      ),
    );
    g.setIndex(new BufferAttribute(new Uint32Array(3 * room), 1).setUsage(DynamicDrawUsage));
  }
  const places = g.getAttribute('place_') as BufferAttribute;
  const index = g.getIndex()!;
  let [v, k] = [0, 0];
  for (const { n, at } of lines)
    for (let i = 0; i < n; i++, v += 2) {
      const [a, b] =
        i < n - 1
          ? [at(i), at(i + 1)]
          : [at(i), [2 * at(i)[0] - at(i - 1)[0], 2 * at(i)[1] - at(i - 1)[1]] as const];
      for (const w of [v, v + 1])
        (places.array as Float32Array).set([a[0], a[1], b[0], b[1]], 4 * w);
      if (i < n - 1) {
        (index.array as Uint32Array).set([v, v + 1, v + 2, v + 1, v + 3, v + 2], k);
        k += 6;
      }
    }
  places.needsUpdate = index.needsUpdate = true;
  g.setDrawRange(0, k);
}
