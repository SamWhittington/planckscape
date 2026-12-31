/** A walk (L, R) whose coordinates are the outlines of two trees, and the map that these make when they are sewn together. */
import { chance, type Chance } from '../../maths/random';

/** The matter fixes γ: c = 25 − 6Q², Q = 2/γ + γ/2. */
export const gammaOf = (matter: number): number => {
  const Q = Math.sqrt((25 - matter) / 6);
  return Q - Math.sqrt(Q * Q - 4);
};

export interface Walk {
  L: Float64Array;
  R: Float64Array;
}

/**
 * Two Brownian motions of variance t with the correlation −cos(πγ²/4) that start at 0, stay above it and come
 * back at the time 1, at an even number of steps. A linear map makes them one in a cone of the angle
 * θ = πγ²/4. There the square of the distance r from the tip is that of a Bessel bridge of dimension
 * 2 + 2π/θ, and the angle is θ/π times the polar angle of a Brownian motion on a three-sphere with the clock
 * (π/θ)² ∫dt/r². We start in the middle of the time, where the angle is as if it had run for ever, and go both ways.
 *
 * Every step has random numbers of its own, so that a little more matter changes the walk a little.
 */
export function walk(gamma: number, steps: number, seed: number): Walk {
  const dt = 1 / steps;
  const theta = (Math.PI * gamma * gamma) / 4;
  const nu = Math.PI / theta;
  const [L, R] = [new Float64Array(steps + 1), new Float64Array(steps + 1)];
  const half = steps / 2;
  /** At the step k: the square of the distance from the tip, and the cosine of the polar angle. */
  const put = (k: number, X: number, cos: number) => {
    const angle = (Math.acos(cos) * theta) / Math.PI;
    L[k] = Math.sqrt(X) * Math.sin(theta - angle);
    R[k] = Math.sqrt(X) * Math.sin(angle);
  };
  const die = chance(seed);
  const start = onSphere(die);
  const middle = 0.5 * die.gamma(1 + nu);
  put(half, middle, start);
  for (const way of [1, -1]) {
    let [X, cos] = [middle, start];
    for (let k = 1; k < half; k++) {
      die.turn(way * k);
      // From the time τ before the end to τ − dt.
      const [left, next] = [(half - k + 1) * dt, (half - k) * dt];
      const h = 1 / next - 1 / left;
      const root = Math.sqrt(X / h) / left;
      const after = next * next * h * ((die.normal() + root) ** 2 + 2 * die.gamma(0.5 + nu));
      cos = turned(cos, (nu * nu * dt) / Math.sqrt(X * after), die);
      put(half + way * k, after, cos);
      X = after;
    }
  }
  return { L, R };
}

/** The cosine of the polar angle of a point on the three-sphere, all being as likely. */
function onSphere({ normal, uniform }: Chance): number {
  const [a, b] = [normal(), normal()];
  return a / Math.sqrt(a * a + b * b - 2 * Math.log(uniform()));
}
/** The same after a Brownian motion for the time s, in small straight steps. */
function turned(cos: number, s: number, die: Chance): number {
  // After a long time every direction is as likely.
  if (s > 3) return onSphere(die);
  const parts = Math.ceil(s / 0.05);
  const far = Math.sqrt(s / parts);
  for (let i = 0; i < parts; i++) {
    // Outwards, down along the meridian, and across it in two directions, of which only the length counts.
    const [out, down] = [1 + far * die.normal(), far * die.normal()];
    const across = -2 * far * far * Math.log(die.uniform());
    const size = Math.sqrt(out * out + down * down + across);
    cos = (cos * out - Math.sqrt(Math.max(0, 1 - cos * cos)) * down) / size;
  }
  return cos;
}

/** A map on the sphere, with a tree on its vertices and a tree on its faces that never cross. */
export interface TreeMap {
  edges: number;
  vertices: number;
  faces: number;
  /** For each edge its ends, and the faces to its left and right as one goes from the first end to the second. */
  from: Int32Array;
  to: Int32Array;
  left: Int32Array;
  right: Int32Array;
  /** 0 for the edges of the tree on the vertices, 1 for those that the tree on the faces crosses. */
  kind: Uint8Array;
  /** The steps at which each edge is begun and closed. */
  begun: Int32Array;
  closed: Int32Array;
  /** The vertex and the face at which one is after each step. */
  vertexAt: Int32Array;
  faceAt: Int32Array;
  /** The edge that leads from each vertex, or face, towards the root of its tree; −1 there. */
  down: readonly [Int32Array, Int32Array];
}

/**
 * Sews two trees together (Mullin 1967). The walk is watched on a grid: each step up in L grows an edge of the
 * first tree, each step down goes back along it, and so for R and the second tree. In this order the outlines of the
 * trees are glued. An edge of the first tree has the faces at which the second is when it is begun and closed on
 * its sides; an edge of the second is crossed by one between the two vertices at which the first is. `stride` steps of
 * the walk count as one.
 */
export function sew({ L, R }: Walk, size: number, stride = 1): TreeMap {
  const grid = Math.sqrt(size);
  const steps: number[] = [];
  const at = [0, 0];
  for (let k = stride; k < L.length; k += stride)
    for (;;) {
      // Of all lines of the grid that this step crosses, the first one.
      let [side, best, up] = [-1, 2, 0];
      [L, R].forEach((path, i) => {
        const [a, b] = [path[k - stride] * grid, path[k] * grid];
        const way = b >= at[i] + 1 ? 1 : b <= at[i] - 1 ? -1 : 0;
        const when = way ? (at[i] + way - a) / (b - a) : 2;
        if (when < best) [side, best, up] = [i, when, way];
      });
      if (side < 0) break;
      at[side] += up;
      steps.push(2 * side + (up > 0 ? 0 : 1));
    }
  return sewn(steps);
}

/** The map of a word: 0 and 1 are steps up and down in the first tree, 2 and 3 in the second. */
export function sewn(steps: readonly number[]): TreeMap {
  const n = steps.length / 2;
  const list = () => new Int32Array(n).fill(-1);
  const [from, to, left, right, begun, closed] = [list(), list(), list(), list(), list(), list()];
  const kind = new Uint8Array(n);
  const [vertexAt, faceAt] = [new Int32Array(2 * n), new Int32Array(2 * n)];
  const down: number[][] = [[-1], [-1]];
  const open: number[][] = [[], []];
  const now = [0, 0];
  let e = 0;
  steps.forEach((step, t) => {
    const side = step >> 1;
    if (step & 1) {
      const c = open[side].pop()!;
      closed[c] = t;
      if (side === 0) [left[c], now[0]] = [now[1], from[c]];
      else [to[c], now[1]] = [now[0], right[c]];
    } else {
      const child = down[side].push(e) - 1;
      if (side === 0) [from[e], to[e], right[e], now[0]] = [now[0], child, now[1], child];
      else [from[e], right[e], left[e], now[1]] = [now[0], now[1], child, child];
      [kind[e], begun[e]] = [side, t];
      open[side].push(e++);
    }
    [vertexAt[t], faceAt[t]] = now;
  });
  const [vertices, faces] = down.map((d) => d.length);
  return {
    ...{ edges: n, vertices, faces, from, to, left, right, kind, begun, closed, vertexAt, faceAt },
    down: [Int32Array.from(down[0]), Int32Array.from(down[1])],
  };
}
