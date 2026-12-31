import { Vector3 } from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { end, place } from './kernel';
import { angleOf, arrival, latest, ray } from './message';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;
/** The planes cut here; the wormhole's ends would lie infinitely far out. */
export const CUT = 2.5;
/** The film runs through these angles of time, in so many seconds. */
const FROM = -1.45;
const TO = 2.05;
const SECONDS = 9;
export const nowOf = (moment: number): number => FROM + (TO - FROM) * moment;

export default function carpentry(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3, new Vector3(0, 0, 0.12));
  const pass = new Pass(shader, {
    ...eye.uniforms,
    lens: { value: new Vector3() },
    C: { value: CUT },
    K: { value: 0 },
    far: { value: 2.25 },
    message: { value: new Vector3() },
    now: { value: 0 },
    came: { value: 0 },
  });
  const u = pass.uniforms;
  let s = store.get();
  let running = false;
  let own = false;
  let there: number | null = null;
  const sent = () => -angleOf(s.early, CUT);
  /** A place on the end at the right, as the eye sees space. */
  const at = (T: number): readonly [number, number, number] => {
    const [a, b, c] = place(T, end(T, CUT, s.kick));
    return [a, c, b];
  };

  return {
    look: { curve: 'paint', exposure: 1.3, halo: 0.1 },
    get urged() {
      return running;
    },
    set(state, changed) {
      s = state;
      if (!own && [...changed].some((k) => k !== 'camera')) running = false;
      eye.turn(s.camera);
      there = arrival(sent(), CUT, s.kick);
      const now = nowOf(s.moment);
      u.K.value = s.kick;
      u.now.value = Math.min(now, s.kick + 1.45);
      u.came.value = there ?? 0;
      u.message.value.set(ray(sent(), CUT), sent(), Math.min(now, there ?? 9));
    },
    step(dt) {
      if (running) {
        const moment = Math.min(1, s.moment + dt / SECONDS);
        running = moment < 1;
        own = true;
        store.set({ moment });
        own = false;
      }
      return running;
    },
    draw(frame) {
      u.lens.value = frame.lens;
      pass.draw(stage.renderer, frame.target);
    },
    grab(p) {
      // The place at which the message is sent, on the lower part of the end at the right.
      if (eye.nearest(p, [at(sent())], 0.12) < 0) return undefined;
      return (to) => {
        let [best, least] = [s.early, Infinity];
        for (let i = 0; i <= 120; i++) {
          const early = 0.1 + (3.4 * i) / 120;
          const { x, y } = eye.project(at(-angleOf(early, CUT)));
          const d = Math.hypot(x - to.x, y - to.y);
          if (d < least) [best, least] = [early, d];
        }
        store.set({ early: Number(best.toFixed(2)) });
      };
    },
    act: {
      play() {
        store.set({ moment: 0 });
        running = true;
      },
    },
    facts() {
      const limit = latest(s.kick, CUT);
      return [
        {
          name: 'The message',
          value: there === null ? 'is lost' : 'comes through',
          hint: 'Sent from the end at the right, along a ruling',
        },
        {
          name: 'Sent before the kick by',
          value: `${s.early.toFixed(2)} β/2π`,
          hint: 'By the clock of that end, in units of the inverse temperature by 2π',
        },
        {
          name: 'It takes at least',
          value: Number.isFinite(limit) ? `${sure(limit, 0.005)} β/2π` : 'it never passes',
          hint: '−ln tan(K/2) − arcoth 2.5 for the edges as they are drawn; without the last term for ends infinitely far out',
        },
        {
          name: 'The kick turns the cut by',
          value: `${((s.kick * 180) / Math.PI).toFixed(1)}°`,
          hint: 'Its strength by the charge of the end',
        },
      ];
    },
    words: () =>
      `A hyperboloid of dark glass with fine lines of light, cut off at both sides by a golden edge${s.kick ? ' that is creased in the middle' : ''}; a message runs along one of its lines and ${there === null ? 'is lost' : 'reaches the other side'}.`,
    dispose: () => pass.dispose(),
  };
}
