/**
 * A closed surface of flat triangles, known by which edges meet: half-edge 3f + k runs from corner k of the
 * triangle f to the next. Two corners may be joined by several edges.
 */
export interface Net {
  /** Corners and triangles. */
  n: number;
  faces: number;
  from: Int32Array;
  twin: Int32Array;
  /** The length of each half-edge. */
  length: Float64Array;
  /** Points that lie in the triangles without being corners: the triangle of each, and its weights there. */
  within: Int32Array;
  weights: Float64Array;
}
export const next = (h: number): number => (h % 3 === 2 ? h - 2 : h + 1);

/** Turns an edge a–b between the corners c and d of its triangles into d–c, which keeps its number. */
export function flip({ from, twin, length }: Net, h: number, long = 0): void {
  const t = twin[h];
  const [h1, t1] = [next(h), next(t)];
  const [h2, t2] = [next(h1), next(t1)];
  const [a, b, c, d] = [from[h], from[t], from[h2], from[t2]];
  const olds = [h1, h2, t1, t2];
  const news = [t2, h1, h2, t1];
  const twins = olds.map((e) => twin[e]);
  const longs = olds.map((e) => length[e]);
  news.forEach((e, i) => {
    const k = olds.indexOf(twins[i]);
    twin[e] = k < 0 ? twins[i] : news[k];
    twin[twin[e]] = e;
    length[e] = longs[i];
  });
  [from[h], from[h1], from[h2], from[t], from[t1], from[t2]] = [d, c, a, c, d, b];
  length[h] = length[t] = long;
}

/** A place in a plane. */
export type Flat = readonly [number, number];
/** The corner over an edge of length l, at these distances from its ends, in a plane where it runs along x. */
const over = (l: number, fromA: number, fromB: number): Flat => {
  const x = (l * l + (fromA - fromB) * (fromA + fromB)) / (2 * l);
  return [x, Math.sqrt(Math.max(0, fromA * fromA - x * x))];
};
/** Twice the area of a triangle, above zero if it runs counterclockwise. */
export const turned = (a: Flat, b: Flat, c: Flat) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** The weights of a place in a triangle. */
const share = (p: Flat, a: Flat, b: Flat, c: Flat): number[] => {
  const w = [turned(b, c, p), turned(c, a, p), turned(a, b, p)];
  const sum = w[0] + w[1] + w[2];
  return sum > 1e-14 ? w.map((x) => x / sum) : [1 / 3, 1 / 3, 1 / 3];
};
const spot = (w: ArrayLike<number>, at: number, a: Flat, b: Flat, c: Flat): Flat => [
  w[at] * a[0] + w[at + 1] * b[0] + w[at + 2] * c[0],
  w[at] * a[1] + w[at + 1] * b[1] + w[at + 2] * c[1],
];

/**
 * The corners C and D over and under an edge that runs from (0, 0) along x, and how far within the edge the
 * line between them crosses it, as a share of its length: below zero the two triangles are not a convex figure.
 */
function beside({ twin, length }: Net, h: number): { C: Flat; D: Flat; room: number } {
  const t = twin[h];
  const [h1, t1] = [next(h), next(t)];
  const l = length[h];
  const C = over(l, length[next(h1)], length[h1]);
  const [x, y] = over(l, length[t1], length[next(t1)]);
  const cross = (C[0] * y + x * C[1]) / (C[1] + y) / l;
  const room = h1 === t || next(h1) === t ? -1 : Math.min(cross, 1 - cross);
  return { C, D: [x, -y], room };
}

/** Turns an edge on the surface as it is, if its two triangles lie side by side as a convex figure, with this room. */
export function turn(net: Net, h: number, least = 1e-9): boolean {
  const { C, D, room } = beside(net, h);
  if (!(room > least)) return false;
  const { twin, within, weights } = net;
  const t = twin[h];
  const [A, B]: Flat[] = [[0, 0], [net.length[h], 0]]; // prettier-ignore
  const [f, g] = [(h / 3) | 0, (t / 3) | 0];
  for (let i = 0; i < within.length; i++) {
    if (within[i] !== f && within[i] !== g) continue;
    // Weights are in the order of the half-edges of a triangle, here that of h or t.
    const [e, corners] = within[i] === f ? [h, [A, B, C]] : [t, [B, A, D]];
    const p = spot(ordered(weights, i, e), 0, corners[0], corners[1], corners[2]);
    const left = turned(D, C, p) > 0;
    within[i] = left ? f : g;
    put(weights, i, left ? h : t, left ? share(p, D, C, A) : share(p, C, D, B));
  }
  flip(net, h, Math.hypot(C[0] - D[0], C[1] - D[1]));
  return true;
}
const ordered = (w: Float64Array, i: number, h: number) =>
  [0, 1, 2].map((k) => w[3 * i + ((h + k) % 3)]);
const put = (w: Float64Array, i: number, h: number, now: number[]) =>
  now.forEach((x, k) => (w[3 * i + ((h + k) % 3)] = x));

/** Turns edges that may be turned until the triangles are those of Delaunay on the surface itself; `heard` hears of each. */
export function delaunay(
  net: Net,
  dirty: number[],
  heard: (h: number) => void,
  may: (h: number) => boolean = () => true,
): void {
  const { twin, length } = net;
  /** The cotangent of the angle opposite to a half-edge. */
  const lean = (h: number) => {
    const [a, b, c] = [length[h], length[next(h)], length[next(next(h))]];
    const area = Math.max(1e-30, (a + b + c) * (b + c - a) * (a - b + c) * (a + b - c));
    return (b * b + c * c - a * a) / Math.sqrt(area);
  };
  while (dirty.length) {
    const h = dirty.pop()!;
    if (lean(h) + lean(twin[h]) > -1e-9 || !may(h) || !turn(net, h)) continue;
    heard(h);
    for (const e of [h, twin[h]]) dirty.push(next(e), next(next(e)));
  }
}

/** The angle of a triangle at the start of a half-edge. */
function corner(length: Float64Array, h: number): number {
  const [a, b, c] = [length[h], length[next(next(h))], length[next(h)]];
  const near = Math.max(0, (c - a + b) * (c + a - b));
  return 2 * Math.atan2(Math.sqrt(near), Math.sqrt(Math.max(0, a + b - c) * (a + b + c)));
}
/** The angle that is missing round each corner. */
export function missing({ from, length, n, faces }: Net): Float64Array {
  const all = new Float64Array(n).fill(2 * Math.PI);
  for (let h = 0; h < 3 * faces; h++) all[from[h]] -= corner(length, h);
  return all;
}

/**
 * The same surface without the corners that would stand out of the rest by less than `least`: they become points
 * within its triangles. `corners` tells which of the old corners are left.
 */
export function prune(mesh: Net, least: number): { net: Net; corners: Int32Array } {
  const net: Net = {
    ...mesh,
    from: mesh.from.slice(),
    twin: mesh.twin.slice(),
    length: mesh.length.slice(),
    within: new Int32Array(mesh.n).fill(-1),
    weights: new Float64Array(3 * mesh.n),
  };
  const { from, twin, length, within, weights } = net;
  const out = new Int32Array(mesh.n);
  from.forEach((v, h) => (out[v] = h));
  const dead = new Uint8Array(mesh.faces);
  const heard = (h: number) => {
    for (const e of [h, twin[h]]) for (const k of [e, next(e), next(next(e))]) out[from[k]] = k;
  };
  delaunay(net, Array.from({ length: 3 * mesh.faces }, (_, h) => h), heard); // prettier-ignore
  const around = (v: number) => {
    const list = [out[v]];
    for (let h = twin[next(next(out[v]))]; h !== out[v]; h = twin[next(next(h))]) list.push(h);
    return list;
  };
  /** The height of a cone with the angle missing at v, up to the nearest corner. */
  const height = (v: number) => {
    const edges = around(v);
    const angle = edges.reduce((s, h) => s - corner(length, h), 2 * Math.PI);
    return Math.min(...edges.map((h) => length[h])) * Math.sqrt(Math.max(0, angle) / Math.PI);
  };
  const cut = (v: number): void => {
    let edges = around(v);
    while (edges.length > 3) {
      // Each turn takes an edge from it, unless the new one comes back to it round the tip of a cone.
      const rooms = edges.map((e) =>
        [next(next(e)), next(next(twin[e]))].some((k) => from[k] === v) ? -1 : beside(net, e).room,
      );
      const h = edges[rooms.indexOf(Math.max(...rooms))];
      // With no room at all the corner lies on the new edge, and that is as good.
      if (!turn(net, h, -1e-9)) return;
      heard(h);
      edges = around(v);
    }
    // Its three triangles become one, over the edge that the first has opposite to it.
    const outer = edges.map(next);
    if (new Set(outer.map((e) => (e / 3) | 0)).size < 3 || outer.some((e) => outer.includes(twin[e]))) return; // prettier-ignore
    const [l, m, k] = outer.map((e) => length[e]);
    const [A, B, C]: Flat[] = [[0, 0], [l, 0], over(l, k, m)]; // prettier-ignore
    const ends3 = [A, B, C];
    const [r0, r1] = [length[edges[0]], length[edges[1]]];
    const V = over(l, r0, r1);
    const faces = outer.map((e) => (e / 3) | 0);
    const f = faces[0];
    const [e0, e1] = [next(f * 3), next(next(f * 3))];
    for (let i = 0; i < within.length; i++) {
      const j = i === v ? 0 : faces.indexOf(within[i]);
      if (within[i] < 0 && i !== v) continue;
      if (j < 0) continue;
      const p = i === v ? V : spot(ordered(weights, i, outer[j]), 0, ends3[j], ends3[(j + 1) % 3], V); // prettier-ignore
      within[i] = f;
      put(weights, i, 0, share(p, A, B, C));
    }
    const twins = outer.map((e) => twin[e]);
    const ends = outer.map((e) => from[e]);
    [3 * f, e0, e1].forEach((e, i) => {
      from[e] = ends[i];
      length[e] = [l, m, k][i];
      twin[e] = twins[i];
      twin[twins[i]] = e;
      out[ends[i]] = e;
    });
    dead[faces[1]] = dead[faces[2]] = 1;
    delaunay(net, [3 * f, e0, e1], heard);
  };
  for (let round = 0; round < 3; round++)
    for (let v = mesh.n - 1; v >= 0; v--) if (within[v] < 0 && height(v) < least) cut(v);
  const corners = Int32Array.from({ length: mesh.n }, (_, i) => i).filter((i) => within[i] < 0);
  const rank = new Int32Array(mesh.n);
  corners.forEach((v, i) => (rank[v] = i));
  const faces = Int32Array.from({ length: mesh.faces }, (_, f) => f).filter((f) => !dead[f]);
  const place3 = new Int32Array(mesh.faces);
  faces.forEach((f, i) => (place3[f] = i));
  const keep = <T extends Int32Array | Float64Array>(list: T): T =>
    list.filter((_, h) => !dead[(h / 3) | 0]) as T;
  return {
    corners,
    net: {
      n: corners.length,
      faces: faces.length,
      from: keep(from).map((v) => rank[v]),
      twin: keep(twin).map((h) => 3 * place3[(h / 3) | 0] + (h % 3)),
      length: keep(length),
      within: within.map((f) => (f < 0 ? -1 : place3[f])),
      weights,
    },
  };
}

/** The area of the triangles, by Heron's formula. */
export function areaOf({ faces, length }: Net): number {
  let sum = 0;
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [length[3 * f], length[3 * f + 1], length[3 * f + 2]];
    sum += Math.sqrt(Math.max(0, (a + b + c) * (-a + b + c) * (a - b + c) * (a + b - c))) / 4;
  }
  return sum;
}
