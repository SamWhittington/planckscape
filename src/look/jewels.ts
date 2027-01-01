import { Overlay } from '../gpu/overlay';
import type { Vec2 } from '../kernel/types';
import fragmentShader from './jewels.glsl';

const STUFF = { gold: 0, ivory: 1, veil: 2, coral: 3, lapis: 4 };
const BEAD = { gold: 8, pearl: 9, night: 10 };
/** A round wire along a line, as thick as its radius says, everywhere or from point to point. */
export interface Wire {
  wire: keyof typeof STUFF;
  points: readonly Vec2[];
  radius: number | readonly number[];
  /** From 0, invisible, to 1; more is brighter. */
  light?: number;
}
export interface Bead {
  bead: keyof typeof BEAD;
  at: Vec2;
  radius: number;
  light?: number;
}

const vertexShader = `
in vec2 at, away;
in vec4 make; /* radius, stuff, light, side */
out vec2 across_, along_;
out float radius_, light_;
flat out int stuff_;
void main() {
  stuff_ = int(make.y);
  radius_ = max(make.x, 1e-6);
  light_ = make.z;
  /* A little wider than it is, for a smooth edge, and a bead for its shadow. */
  float wide = (stuff_ < 8 ? 1.0 : 1.6) + pixel / radius_;
  across_ = stuff_ < 8 ? vec2(make.w * wide, 0) : away * wide;
  along_ = away * make.w;
  gl_Position = placed(shifted(at) + away * radius_ * wide);
}`;
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const; // prettier-ignore

/** Wires and beads over a picture, drawn in the order given, all in the light of bench.glsl. */
export class Jewels extends Overlay {
  constructor() {
    super(vertexShader, fragmentShader);
  }

  show(things: readonly (Wire | Bead)[]): void {
    const [at, away, make, triangles]: number[][] = [[], [], [], []];
    const vertex = (
      p: Vec2,
      dx: number,
      dy: number,
      radius: number,
      stuff: number,
      light: number,
      side = 1,
    ) => {
      at.push(p[0], p[1]);
      away.push(dx, dy);
      make.push(radius, stuff, light, side);
    };
    for (const thing of things) {
      const { light = 1 } = thing;
      const first = make.length / 4;
      if ('bead' in thing)
        for (const [x, y] of CORNERS) vertex(thing.at, x, y, thing.radius, BEAD[thing.bead], light);
      else
        thing.points.forEach((p, i, all) => {
          const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
          const [x, y] = [b[0] - a[0], b[1] - a[1]];
          const m = Math.hypot(x, y) || 1;
          const radius = typeof thing.radius === 'number' ? thing.radius : thing.radius[i];
          for (const side of [-1, 1])
            vertex(p, (-y / m) * side, (x / m) * side, radius, STUFF[thing.wire], light, side);
        });
      for (let k = first; k < make.length / 4 - 2; k += 2)
        triangles.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    this.set(triangles, { at: [2, at], away: [2, away], make: [4, make] });
  }
}
