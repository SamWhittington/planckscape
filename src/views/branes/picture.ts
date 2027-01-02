import { Vector3, Vector4 } from 'three';
import { power, sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import {
  Bodies,
  ENAMEL,
  GOLD,
  PORCELAIN,
  type Body,
  type Paint,
  type Shape,
} from '../../look/bodies';
import { ball, sheet, together } from '../../look/shapes';
import { Spring } from '../../maths/spring';
import { remote } from '../../worker/remote';
import enamel from './enamel.glsl';
import { angles, fibration, placesOf, stacks, type Stack, type Vec } from './fibre';
import { Glide } from './glide';
import { drawn } from './pull';
import { meets, spot } from './touch';
import type { controls } from './view';
import type { Solved, Work } from './worker';

type S = StateOf<typeof controls>;
const NOTHING: Shape = {
  places: new Float32Array(9),
  normals: new Float32Array(9),
  index: new Uint32Array(3),
};
const BRASS: Paint = { ...GOLD, front: [0.95, 0.62, 0.24], rough: 0.3 };
const CORAL: Paint = { front: [0.62, 0.05, 0.03], rough: 0.35, coat: 1 };
/** How long the hand must rest before the fine net is worth its while (ms). */
const PAUSE = 220;
/** Within this distance on the sphere a zero joins another; up to twice as far it is drawn towards it, and so gets there without a leap. */
const JOIN = 0.05;
/** Below this share of f or g its beads shrink, and the wires fade: at its end nothing is left of them. */
const FADE = 0.03;
/** What goes further than this at once does not glide there. */
const LEAP = 0.6;

export default function branesPicture(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const uniforms = {
    zerosF: { value: Array.from({ length: 8 }, () => new Vector4()) },
    zerosG: { value: Array.from({ length: 12 }, () => new Vector4()) },
    turned: { value: 0 },
    still: { value: 0 },
  };
  const shell = bodies.add(NOTHING, {
    ...ENAMEL,
    front: [0.003, 0.02, 0.085],
    rough: 0.5,
    coat: 0.7,
    uniforms,
    head: enamel,
    glsl: `
      vec2 t = ratio(normalize(more.xyz));
      vec2 rate = vec2(determinant(mat2(t, dFdx(t))), determinant(mat2(t, dFdy(t))));
      vec3 px = dFdx(at), py = dFdy(at);
      float E = dot(px, px), F = dot(px, py), G = dot(py, py), D = max(E * G - F * F, 1e-20);
      vec3 rise = (px * (G * rate.x - F * rate.y) + py * (E * rate.y - F * rate.x)) / D;
      float steep = max(length(rise), 1e-4), off = t.y / steep, soft = .7 * sqrt(max(E, G));
      float wire = (1. - still) * smoothstep(.0085 + soft, .0085 - soft, abs(off));
      if (t.y < 0.) s.colour = mix(vec3(.012, .1, .19), s.colour, still);
      n = normalize(n + wire * rise / steep * clamp(off / .0085, -1., 1.) * .75);
      s.colour = mix(s.colour, vec3(1, .71, .29), wire);
      s.metal = wire; s.rough = mix(s.rough, .28, wire); s.coat *= 1. - wire;`,
  });
  const studs = bodies.add(NOTHING, BRASS);
  const pearls = bodies.add(NOTHING, PORCELAIN);
  const corals = bodies.add(NOTHING, CORAL);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );

  let s = store.get();
  let body: Solved | null = null;
  const glide = new Glide();
  /**
   * Where the body turns away from the eye a hair's breadth of the hand is a long way on it, and the wires may change all
   * over: zeros, share and phase glide to what the hand asks for, in some frames.
   */
  const lag = new Spring(62, 1e-5, 45);
  let branes: Stack[] = [];
  /** No convex body was found for this state: the one before stays. */
  let lost = false;
  let timer = 0;
  let waiting = false;
  /** What sits on the body: where on the sphere of z, and on the body computed last; and there as it is seen. */
  interface Handle {
    kind: 'f' | 'g' | 'brane';
    i: number;
    z: Vec;
    home: { at: Vector3; out: Vector3 };
    at: Vector3;
    out: Vector3;
  }
  let handles: Handle[] = [];
  /** Which of them are drawn, in what form, how large, and how far above the body. */
  let pieces: { body: Body; on: Handle; form: Shape; r: number; lift: number }[] = [];

  /** All that the picture depends on, as numbers: places of the zeros, share and phase. */
  const numbers = (s: S): number[] => [...placesOf(s.f), ...placesOf(s.g)].flat().concat(s.share, (s.phase * Math.PI) / 180); // prettier-ignore
  /** The same as it is seen. */
  const now = () => {
    const list = numbers(s).map((x, i) => x + lag.off[i]);
    const at = (i: number): Vec => {
      const [x, y, z] = list.slice(3 * i, 3 * i + 3);
      const n = lag.moving ? Math.hypot(x, y, z) : 1;
      return [x / n, y / n, z / n];
    };
    const zeros = Array.from({ length: 20 }, (_, i) => at(i));
    return { f: zeros.slice(0, 8), g: zeros.slice(8), share: Math.min(1, Math.max(0, list[60])), phase: list[61] }; // prettier-ignore
  };
  let shown = now();

  const place = () => {
    if (!body) return;
    handles = [];
    pieces = [];
    const high = new Map<string, number>();
    const key = (p: Vec) => p.map((x) => x.toFixed(6)).join();
    const put = (kind: Handle['kind'], i: number, z: Vec): Handle => {
      const home = spot(body!, z);
      return { kind, i, z, home, at: home.at, out: home.out };
    };
    branes.forEach((b, i) => {
      const h = put('brane', i, b.at);
      // One brane is a flat stud; a stack, on a sharper corner, a ball.
      const r = 0.032 * Math.cbrt(b.count);
      const one = b.count === 1;
      pieces.push({ body: studs, on: h, form: one ? STUD : BALL, r, lift: one ? 0 : -0.25 * r });
      high.set(key(b.at), (one ? 0.5 : 0.75) * r);
      if (!b.f && !b.g) handles.push(h);
    });
    for (const which of ['f', 'g'] as const) {
      // What does not matter is not shown: f vanishes everywhere, or g.
      const much = Math.min(1, (which === 'f' ? shown.share : 1 - shown.share) / FADE);
      if (!much) continue;
      const seen = new Set<string>();
      shown[which].forEach((p, i) => {
        const h = put(which, i, p);
        const k = key(p);
        const up = high.get(k) ?? 0;
        const r = (up ? 0.022 : 0.029) * much;
        if (!seen.has(k)) {
          const lift = up + (up ? 0.2 * r : 0.25 * r);
          pieces.push({ body: which === 'f' ? corals : pearls, on: h, form: BEAD, r, lift });
          // On one stack a coral stands on the pearl.
          high.set(k, lift + 0.9 * r);
        }
        seen.add(k);
        handles.push(h);
      });
    }
    settle();
    for (const b of [studs, corals, pearls]) {
      const list = pieces.filter((p) => p.body === b).map(standing);
      b.shape = list.length ? together(list) : NOTHING;
    }
  };
  /** Takes everything that sits on the body to where that is seen. */
  const settle = () => {
    const all = [...new Set([...pieces.map((p) => p.on), ...handles])];
    const list = (pick: (h: Handle) => readonly number[]) => all.flatMap((h) => [...pick(h)]);
    const [X, N] = glide.seen(list((h) => h.z), 3, list((h) => h.home.at.toArray()), list((h) => h.home.out.toArray())); // prettier-ignore
    all.forEach((h, i) => {
      h.at = new Vector3().fromArray(X, 3 * i);
      h.out = new Vector3().fromArray(N, 3 * i);
    });
  };
  /** The body as it is seen, on its way to the one computed last. */
  const pose = () => {
    if (!body) return;
    shell.move(...glide.seen(body.extra, 4, body.places, body.normals));
    settle();
    for (const b of [studs, corals, pearls]) {
      const list = pieces.filter((p) => p.body === b).map(standing);
      if (!list.length) continue;
      const { places, normals } = together(list);
      b.move(places, normals);
    }
  };
  /** The body as it is seen, for the hand. */
  const surface = () => ({
    ...body!,
    points: glide.moving ? glide.seen(body!.spots, 3, body!.points, body!.points)[0] : body!.points,
  });

  const ask = (fine: boolean) => {
    waiting = false;
    void work.ask('body', [shown.f, shown.g, shown.share, shown.phase], fine).then((answer) => {
      lost = !answer;
      if (answer) {
        body = answer;
        glide.to(body.field);
        shell.shape = body;
        place();
        if (glide.moving) pose();
      }
      if (!fine && !work.busy) {
        waiting = true;
        clearTimeout(timer);
        timer = window.setTimeout(() => ask(true), PAUSE);
      }
      stage.invalidate();
    });
  };

  /** Wires, branes and beads for the numbers as they are seen now; the body follows. */
  const paint = () => {
    shown = now();
    const { f, g, share, phase } = shown;
    const m = fibration(f, g, share, phase);
    branes = stacks(f, g, m);
    uniforms.zerosF.value.forEach((v, k) => v.fromArray(m.f, 4 * k));
    uniforms.zerosG.value.forEach((v, k) => v.fromArray(m.g, 4 * k));
    uniforms.turned.value = phase;
    const painted = branes.every((b) => b.f || b.g) ? 0 : Math.min(1, Math.min(share, 1 - share) / FADE); // prettier-ignore
    uniforms.still.value = 1 - painted;
    place();
    clearTimeout(timer);
    ask(false);
  };

  let held: Vec = [0, 0, 1];
  const move = (kind: 'f' | 'g' | 'brane', i: number, p: Vec) => {
    if (kind === 'brane') {
      // The branes have no names: the one in the hand is the one nearest to where it was.
      store.set(drawn(s, held, p));
      held = p;
      return;
    }
    // All others that are shown, also those that it has joined already.
    const near = (['f', 'g'] as const)
      .filter((which) => (which === 'f' ? s.share > 0 : s.share < 1))
      .flatMap((which) => placesOf(s[which]).filter((_, n) => which !== kind || n !== i))
      .map((q) => [Math.hypot(...q.map((x, k) => x - p[k])), q] as const)
      .sort((a, b) => a[0] - b[0])[0];
    const [far, q] = near ?? [Infinity, p];
    const part = far < 2 * JOIN ? Math.max(0, 2 * (far - JOIN)) / far : 1;
    const list = [...s[kind]];
    // At the same place to the last digit, for only then they are one.
    [list[2 * i], list[2 * i + 1]] = angles(part ? [0, 1, 2].map((k) => q[k] + part * (p[k] - q[k])) as unknown as Vec : q); // prettier-ignore
    store.set({ [kind]: list });
  };

  return {
    look: { curve: 'paint', exposure: 1.05, halo: 0.05 },
    bodies: true,
    set(state, changed) {
      const [from, to] = [numbers(s), numbers(state)];
      s = state;
      eye.turn(s.camera);
      if ([...changed].every((k) => k === 'camera')) return;
      // Another scene is another picture; and once round the phase is the same again.
      const near = from.slice(0, 60).every((x, i) => Math.abs(x - to[i]) < LEAP);
      from[61] -= 2 * Math.PI * Math.round((from[61] - to[61]) / (2 * Math.PI));
      if (body && near) lag.shift(from, to);
      else lag.stop();
      paint();
    },
    get busy() {
      return work.busy || waiting;
    },
    get urged() {
      return glide.moving || lag.moving;
    },
    step(dt) {
      if (!glide.moving && !lag.moving) return false;
      if (lag.moving) {
        lag.step(dt);
        paint();
      }
      if (glide.moving) {
        glide.step(dt);
        pose();
      }
      return true;
    },
    draw(frame) {
      // A picture that is to stay shows what was computed.
      if (stage.resting && lag.moving) {
        lag.stop();
        paint();
      }
      if (stage.resting && glide.moving) {
        glide.stop();
        pose();
      }
      bodies.draw(frame);
    },
    grab(at) {
      if (!body) return undefined;
      const facing = handles.filter((h) => h.out.dot(eye.place.clone().sub(h.at)) > 0);
      // Zeros before branes: they are the smaller things.
      const beads = facing.filter((h) => h.kind !== 'brane');
      const k = eye.nearest(at, beads.map((h) => h.at), 0.05); // prettier-ignore
      const h = k >= 0 ? beads[k] : facing[eye.nearest(at, facing.map((h) => h.at), 0.05)]; // prettier-ignore
      if (!h) return undefined;
      if (h.kind === 'brane') held = branes[h.i].at;
      // The hand may have taken it a little beside its middle, and keeps it so.
      const taken = meets(surface(), eye, at) ?? h.z;
      return (to) => {
        const p = meets(surface(), eye, to)?.map((x, k) => x + h.z[k] - taken[k]);
        if (!p) return;
        const n = Math.hypot(...p);
        move(h.kind, h.i, [p[0] / n, p[1] / n, p[2] / n]);
      };
    },
    facts() {
      const count = new Map<string, number>();
      for (const b of branes) count.set(b.fibre, (count.get(b.fibre) ?? 0) + 1);
      const algebra = new Map<string, number>();
      for (const b of branes)
        if (b.algebra) algebra.set(b.algebra, (algebra.get(b.algebra) ?? 0) + 1);
      const list = (m: Map<string, number>, times: string) =>
        [...m].map(([k, n]) => (n > 1 ? `${n}${times}${k}` : k)).join(', ');
      return [
        {
          name: 'Branes',
          value: `${branes.reduce((n, b) => n + b.count, 0)} at ${branes.length} places`,
          hint: 'The zeros of 4f³ + 27g², counted as often as they are',
        },
        { name: 'Fibres', value: list(count, ' × '), hint: "Kodaira's names" },
        {
          name: 'Gauge algebra beside u(1)s',
          value: list(algebra, ' × ') || 'none',
          hint: 'Of the branes that share a place; the abelian part makes up the rank to 18',
        },
        {
          name: 'Error of the body',
          value: lost
            ? 'none was found: it may be flat'
            : body?.error == null
              ? '…'
              : body.error < 1e-5
                ? `${power(body.error, 1)} of its radius`
                : `${sure(100 * body.error, 0.03)} % of its radius`,
          hint: 'By how much branes moved when the net was made finer',
        },
      ];
    },
    words: () =>
      `A convex body in blue enamel with ${branes.length} brass studs${uniforms.still.value === 1 ? ' at its corners and flat faces' : ', gold wires from stud to stud, and red and white beads'}.`,
    dispose() {
      clearTimeout(timer);
      work.dispose();
      bodies.dispose();
    },
  };
}

/** Forms of the size 1 that stand on the plane z = 0: a rivet, whose rim goes a little into the enamel, and balls. */
const STUD = sheet(
  12,
  28,
  (i, j) => {
    const t = ((11 - i) / 11) * 0.62 * Math.PI;
    const f = (2 * Math.PI * j) / 28;
    const wide = Math.sin(Math.min(t, Math.PI / 2));
    return [wide * Math.cos(f), wide * Math.sin(f), 0.55 * Math.cos(t)];
  },
  true,
);
const BALL = ball([0, 0, 0], 1, 20);
const BEAD = ball([0, 0, 0], 1, 14);

/** A form as it stands on the body. */
function standing({
  on: { at, out },
  form,
  r,
  lift,
}: {
  on: { at: Vector3; out: Vector3 };
  form: Shape;
  r: number;
  lift: number;
}): Shape {
  const side = new Vector3(Math.abs(out.x) < 0.8 ? 1 : 0, Math.abs(out.x) < 0.8 ? 0 : 1, 0)
    .cross(out)
    .normalize();
  const other = out.clone().cross(side);
  const turned = (from: Float32Array, size: number, up: number, p: Vector3 | null) => {
    const to = new Float32Array(from.length);
    for (let i = 0; i < from.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const n = out.getComponent(k);
        to[i + k] =
          (p?.getComponent(k) ?? 0) + up * n + size * (from[i] * side.getComponent(k) + from[i + 1] * other.getComponent(k) + from[i + 2] * n); // prettier-ignore
      }
    return to;
  };
  return {
    places: turned(form.places, r, lift, at),
    normals: turned(form.normals, 1, 0, null),
    index: form.index,
  };
}
