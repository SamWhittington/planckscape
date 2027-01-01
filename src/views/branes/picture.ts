import { Vector3, Vector4 } from 'three';
import { power, sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, ENAMEL, GOLD, PORCELAIN, type Paint, type Shape } from '../../look/bodies';
import { ball, sheet, together } from '../../look/shapes';
import { remote } from '../../worker/remote';
import enamel from './enamel.glsl';
import { angles, fibration, placesOf, stacks, type Stack, type Vec } from './fibre';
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
/** Within this distance on the sphere a zero that is let go near another joins it. */
const JOIN = 0.05;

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
      if (still < .5 && t.y < 0.) s.colour = vec3(.012, .1, .19);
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
  let branes: Stack[] = [];
  /** No convex body was found for this state: the one before stays. */
  let lost = false;
  let timer = 0;
  let waiting = false;
  let handles: { kind: 'f' | 'g' | 'brane'; i: number; at: Vector3; out: Vector3 }[] = [];

  const place = () => {
    if (!body) return;
    const brass: Shape[] = [];
    const beads = { f: [] as Shape[], g: [] as Shape[] };
    handles = [];
    const high = new Map<string, number>();
    const key = (p: Vec) => p.map((x) => x.toFixed(6)).join();
    branes.forEach((b, i) => {
      const { at, out } = spot(body!, b.at);
      // One brane is a flat stud; a stack, on a sharper corner, a ball.
      const r = 0.032 * Math.cbrt(b.count);
      if (b.count === 1) brass.push(stud(at, out, r));
      else
        brass.push(
          ball(
            at
              .clone()
              .addScaledVector(out, -0.25 * r)
              .toArray(),
            r,
            20,
          ),
        );
      high.set(key(b.at), b.count === 1 ? 0.5 * r : 0.75 * r);
      if (!b.f && !b.g) handles.push({ kind: 'brane', i, at, out });
    });
    for (const which of ['f', 'g'] as const) {
      // What does not matter is not shown: f vanishes everywhere, or g.
      if (which === 'f' ? s.share === 0 : s.share === 1) continue;
      const seen = new Set<string>();
      placesOf(s[which]).forEach((p, i) => {
        const { at, out } = spot(body!, p);
        const k = key(p);
        const up = high.get(k) ?? 0;
        const r = up ? 0.022 : 0.029;
        if (!seen.has(k)) {
          const lift = up + (up ? 0.2 * r : 0.25 * r);
          beads[which].push(ball(at.clone().addScaledVector(out, lift).toArray(), r, 14));
          // On one stack a coral stands on the pearl.
          high.set(k, lift + 0.9 * r);
        }
        seen.add(k);
        handles.push({ kind: which, i, at, out });
      });
    }
    const joined = (list: Shape[]) => (list.length ? together(list) : NOTHING);
    studs.shape = joined(brass);
    corals.shape = joined(beads.f);
    pearls.shape = joined(beads.g);
  };

  const ask = (fine: boolean) => {
    waiting = false;
    void work
      .ask('body', [placesOf(s.f), placesOf(s.g), s.share, (s.phase * Math.PI) / 180], fine)
      .then((answer) => {
        lost = !answer;
        if (answer) {
          body = answer;
          shell.shape = body;
          place();
        }
        if (!fine && !work.busy) {
          waiting = true;
          clearTimeout(timer);
          timer = window.setTimeout(() => ask(true), PAUSE);
        }
        stage.invalidate();
      });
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
    const to = near && near[0] < JOIN ? near[1] : p;
    const list = [...s[kind]];
    [list[2 * i], list[2 * i + 1]] = angles(to);
    store.set({ [kind]: list });
  };

  return {
    look: { curve: 'paint', exposure: 1.05, halo: 0.05 },
    bodies: true,
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      if ([...changed].every((k) => k === 'camera')) return;
      const [f, g] = [placesOf(s.f), placesOf(s.g)];
      const phase = (s.phase * Math.PI) / 180;
      const m = fibration(f, g, s.share, phase);
      branes = stacks(f, g, m);
      uniforms.zerosF.value.forEach((v, k) => v.fromArray(m.f, 4 * k));
      uniforms.zerosG.value.forEach((v, k) => v.fromArray(m.g, 4 * k));
      uniforms.turned.value = phase;
      uniforms.still.value = branes.every((b) => b.f || b.g) ? 1 : 0;
      place();
      clearTimeout(timer);
      ask(false);
    },
    get busy() {
      return work.busy || waiting;
    },
    draw: (frame) => bodies.draw(frame),
    grab(at) {
      if (!body) return undefined;
      const facing = handles.filter((h) => h.out.dot(eye.place.clone().sub(h.at)) > 0);
      // Zeros before branes: they are the smaller things.
      const beads = facing.filter((h) => h.kind !== 'brane');
      const k = eye.nearest(at, beads.map((h) => h.at), 0.05); // prettier-ignore
      const h = k >= 0 ? beads[k] : facing[eye.nearest(at, facing.map((h) => h.at), 0.05)]; // prettier-ignore
      if (!h) return undefined;
      if (h.kind === 'brane') held = branes[h.i].at;
      return (to) => {
        const p = meets(body!, eye, to);
        if (p) move(h.kind, h.i, p);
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
      `A convex body in blue enamel with ${branes.length} brass studs${uniforms.still.value ? ' at its corners and flat faces' : ', gold wires from stud to stud, and red and white beads'}.`,
    dispose() {
      clearTimeout(timer);
      work.dispose();
      bodies.dispose();
    },
  };
}

/** A rivet: a flat dome on the surface. */
function stud(at: Vector3, out: Vector3, r: number): Shape {
  const side = new Vector3(Math.abs(out.x) < 0.8 ? 1 : 0, Math.abs(out.x) < 0.8 ? 0 : 1, 0)
    .cross(out)
    .normalize();
  const other = out.clone().cross(side);
  return sheet(
    12,
    28,
    (i, j) => {
      // Its rim goes a little into the enamel.
      const t = ((11 - i) / 11) * 0.62 * Math.PI;
      const f = (2 * Math.PI * j) / 28;
      return at
        .clone()
        .addScaledVector(out, 0.55 * r * Math.cos(t))
        .addScaledVector(side, r * Math.sin(Math.min(t, Math.PI / 2)) * Math.cos(f))
        .addScaledVector(other, r * Math.sin(Math.min(t, Math.PI / 2)) * Math.sin(f))
        .toArray();
    },
    true,
  );
}
