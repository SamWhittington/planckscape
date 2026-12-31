/**
 * Causal dynamical triangulations of S1 x S2 by tetrahedra, with the Metropolis moves of Brunekreef,
 * Goerlich and Loll (2310.16744, section 2.3). A triangulation with N0 vertices and N3 tetrahedra has
 * the weight exp(k0 N0 - k3 N3) / |Aut|, their equation 23, times exp(-e (N3 - N)^2), which holds the
 * volume near N.
 *
 * The four corners of a tetrahedron t stand in time order in `corner[4 t + i]`; `mate[4 t + i]` is the
 * face glued to the one opposite to that corner, itself written as 4 u + j.
 */
export interface Couplings {
  /** In the convention of equation 23. The authors' program calls the same physics k0 + ln 2. */
  k0: number;
  k3: number;
}

type Cell = readonly number[];
/** Tetrahedra named by the labels of their corners, before and after a move. Those with the same index have the same kind. */
interface Move {
  old: number;
  now: Int32Array;
  count: number;
  /** Faces glued among the new ones: tetrahedron, face, tetrahedron, face. */
  inner: Int32Array;
  /** Faces of the rim: old tetrahedron, label opposite, new tetrahedron, face. */
  rim: Int32Array;
  /** For each label: change of the tetrahedra and of the spatial triangles round it, and a new tetrahedron with it. */
  around: Int32Array;
}
/** Kinds: three corners below, two, or one. */
const [BASE, SPLIT, TOP] = [0, 1, 2];

function move(old: readonly Cell[], now: readonly Cell[], kinds: readonly number[]): Move {
  const [inner, rim, around]: number[][] = [[], [], []];
  const face = (c: Cell, i: number) =>
    c
      .filter((_, k) => k !== i)
      .sort()
      .join();
  now.forEach((c, n) =>
    c.forEach((_, i) => {
      const other = (list: readonly Cell[], not: number) => {
        for (const [m, d] of list.entries())
          for (const j of d.keys()) if (m !== not && face(d, j) === face(c, i)) return [m, j];
        return null;
      };
      const within = other(now, n);
      if (within) {
        if (within[0] > n) inner.push(n, i, ...within);
      } else {
        const [m, j] = other(old, -1)!;
        rim.push(m, old[m][j], n, i);
      }
    }),
  );
  for (let l = 0; l < 6; l++) {
    const has = (list: readonly Cell[]) => list.filter((c) => c.includes(l)).length;
    const base = (list: readonly Cell[]) =>
      list.filter((c, i) => kinds[i] === BASE && c.slice(0, 3).includes(l)).length;
    around.push(
      has(now) - has(old),
      base(now) - base(old),
      now.findIndex((c) => c.includes(l)),
    );
  }
  const list = (x: number[]) => Int32Array.from(x);
  return {
    old: old.length,
    now: list(now.flat()),
    count: now.length,
    inner: list(inner),
    rim: list(rim),
    around: list(around),
  };
}
const both = (a: readonly Cell[], b: readonly Cell[], kinds: readonly number[]) =>
  [move(a, b, kinds), move(b, a, kinds)] as const;

/** A vertex 5 in a spatial triangle 0 1 2 between 3 above and 4 below, and its removal. */
// prettier-ignore
const [ADD, REMOVE] = both(
  [[0, 1, 2, 3], [4, 0, 1, 2]],
  [[5, 1, 2, 3], [4, 5, 1, 2], [0, 5, 2, 3], [0, 1, 5, 3], [4, 0, 5, 2], [4, 0, 1, 5]],
  [BASE, TOP, BASE, BASE, TOP, TOP],
);
/** The diagonal 2 3 of a spatial square becomes 0 1. */
// prettier-ignore
const [FLIP] = both(
  [[0, 2, 3, 4], [1, 2, 3, 4], [5, 0, 2, 3], [5, 1, 2, 3]],
  [[0, 1, 2, 4], [0, 1, 3, 4], [5, 0, 1, 2], [5, 0, 1, 3]],
  [BASE, BASE, TOP, TOP],
);
/** The triangle 1 2 3 between two tetrahedra gives way to the edge 0 4, and back; with time upwards or downwards. */
// prettier-ignore
const SHIFT = [
  both([[0, 1, 2, 3], [1, 2, 3, 4]], [[0, 1, 2, 4], [0, 1, 3, 4], [0, 2, 3, 4]], [BASE, SPLIT, SPLIT]),
  both([[3, 0, 1, 2], [3, 4, 1, 2]], [[4, 0, 1, 2], [3, 4, 0, 1], [3, 4, 0, 2]], [TOP, SPLIT, SPLIT]),
] as const;

/** Some of the numbers 0 … n - 1, to choose from by chance: the first of a list of them all. */
class Bag {
  constructor(
    private readonly count: Int32Array,
    readonly list: Int32Array,
    private readonly at: Int32Array,
  ) {
    for (let i = 0; i < list.length; i++) list[i] = at[i] = i;
  }
  get size(): number {
    return this.count[0];
  }
  put(i: number): void {
    this.swap(i, this.count[0]++);
  }
  drop(i: number): void {
    this.swap(i, --this.count[0]);
  }
  /** Puts in one that was not there. */
  take(): number {
    return this.list[this.count[0]++];
  }
  private swap(i: number, k: number): void {
    const { list, at } = this;
    const [j, was] = [list[k], at[i]];
    list[was] = j;
    at[j] = was;
    list[k] = i;
    at[i] = k;
  }
}

export class Universe {
  /** All that changes, in one piece: so a state is kept and brought back at once. */
  private readonly memory: Int32Array;
  readonly corner: Int32Array;
  readonly mate: Int32Array;
  readonly kind: Int32Array;
  /** For each vertex: its slice, the tetrahedra and the spatial triangles round it, one of the former. */
  readonly time: Int32Array;
  readonly order: Int32Array;
  readonly degree: Int32Array;
  private readonly home: Int32Array;
  /** Triangles in each slice. */
  readonly area: Int32Array;
  readonly cells: Bag;
  /** The tetrahedra that stand on a spatial triangle, one for each. */
  readonly bases: Bag;
  readonly vertices: Bag;
  private readonly dice: Int32Array;

  /** Weight of N3 + 1 tetrahedra by that of N3. In 32 bits, so that every browser throws the same. */
  private readonly grow: Float32Array;
  private vertex = 1;
  /** The areas to which the slices are held, and how firmly. */
  private held: Float64Array | null = null;
  private readonly firm = 0.02;

  private readonly mark: Int32Array;
  private stamp = 0;
  private readonly stack: Int32Array;
  private readonly label = new Int32Array(6);
  private readonly cell = new Int32Array(6);
  private readonly outer = new Int32Array(12);

  constructor(
    readonly slices: number,
    /** The number of tetrahedra near which the universe is held. */
    readonly volume: number,
    seed: number,
    readonly spring = 0.2 / volume,
  ) {
    const cells = Math.ceil(1.1 * volume) + 14 * slices + 600;
    const points = cells >> 1;
    this.memory = new Int32Array(13 * cells + 6 * points + slices + 7);
    let at = 0;
    const part = (n: number) => this.memory.subarray(at, (at += n));
    this.dice = part(4);
    [this.corner, this.mate, this.kind] = [part(4 * cells), part(4 * cells), part(cells)];
    [this.time, this.order, this.degree, this.home] = [0, 1, 2, 3].map(() => part(points));
    this.area = part(slices);
    this.cells = new Bag(part(1), part(cells), part(cells));
    this.bases = new Bag(part(1), part(cells), part(cells));
    this.vertices = new Bag(part(1), part(points), part(points));
    [this.mark, this.stack] = [new Int32Array(cells), new Int32Array(cells)];
    this.grow = new Float32Array(cells);
    this.dice.set([seed, 0x9e3779b9, 0x243f6a88, 0xb7e15162]);
    for (let i = 0; i < 20; i++) this.chance();
    this.build();
  }

  couple({ k0, k3 }: Couplings): void {
    this.vertex = Math.fround(Math.exp(k0));
    for (let n = 0; n < this.grow.length; n++)
      this.grow[n] = Math.exp(-k3 - this.spring * (2 * (n - this.volume) + 1));
  }

  /** Draws the areas of the slices to these, or lets them go. */
  hold(areas: Float64Array | null): void {
    this.held = areas;
  }

  save = (): Int32Array => this.memory.slice();
  load = (state: Int32Array): void => this.memory.set(state);

  /** So many attempts, of five kinds that are equally likely. */
  run(attempts: number): void {
    for (let i = 0; i < attempts; i++) {
      const r = 5 * this.chance();
      if (r < 1) this.add();
      else if (r < 2) this.remove();
      else if (r < 3) this.flip();
      else if (r < 4) this.shift(r < 3.5 ? 0 : 1);
      else this.unshift(r < 4.5 ? 0 : 1);
    }
  }

  private add(): void {
    const { corner, mate, grow, label, bases, vertices } = this;
    const [n, t] = [this.cells.size, this.pick(bases)];
    const s = this.time[corner[4 * t]];
    const chance =
      ((bases.size * this.vertex) / (vertices.size + 1)) *
      grow[n] *
      grow[n + 1] *
      grow[n + 2] *
      grow[n + 3];
    if (!this.accept(chance * this.pull(s, 2))) return;
    const u = mate[4 * t + 3] >> 2;
    for (let i = 0; i < 4; i++) label[i] = corner[4 * t + i];
    label[4] = corner[4 * u];
    const v = (label[5] = vertices.take());
    this.time[v] = s;
    this.order[v] = this.degree[v] = 0;
    this.area[s] += 2;
    this.cell[0] = t;
    this.cell[1] = u;
    this.apply(ADD);
  }

  private remove(): void {
    const { corner, mate, grow, degree, label, cell, bases, vertices } = this;
    const v = this.pick(vertices);
    if (this.order[v] !== 6 || degree[v] !== 3) return;
    const [n, s] = [this.cells.size, this.time[v]];
    const chance =
      vertices.size /
      ((bases.size - 2) * this.vertex * grow[n - 1] * grow[n - 2] * grow[n - 3] * grow[n - 4]);
    if (!this.accept(chance * this.pull(s, -2))) return;
    let t = this.home[v];
    if (this.kind[t] === TOP) t = mate[4 * t] >> 2;
    // The triangles v 1 2, 0 v 2 and 0 1 v.
    const i = this.index(t, v);
    label[1] = corner[4 * t + ((i + 1) % 3)];
    label[2] = corner[4 * t + ((i + 2) % 3)];
    label[3] = corner[4 * t + 3];
    label[5] = v;
    const a = mate[4 * t + this.index(t, label[1])];
    label[0] = corner[a];
    if (degree[label[0]] < 4 || degree[label[1]] < 4 || degree[label[2]] < 4) return;
    cell[0] = t;
    cell[2] = a >> 2;
    cell[3] = mate[4 * t + this.index(t, label[2])] >> 2;
    cell[1] = mate[4 * t + 3] >> 2;
    cell[4] = mate[4 * cell[2] + 3] >> 2;
    cell[5] = mate[4 * cell[3] + 3] >> 2;
    label[4] = corner[4 * cell[1]];
    this.area[s] -= 2;
    this.apply(REMOVE);
    vertices.drop(v);
  }

  private flip(): void {
    const { corner, mate, degree, label, cell } = this;
    const t = this.pick(this.bases);
    const i = (3 * this.chance()) | 0;
    const f = mate[4 * t + i];
    if (this.kind[f >> 2] !== BASE) return;
    label[2] = corner[4 * t + ((i + 1) % 3)];
    label[3] = corner[4 * t + ((i + 2) % 3)];
    if (degree[label[2]] < 4 || degree[label[3]] < 4) return;
    [label[0], label[1], label[4]] = [corner[4 * t + i], corner[f], corner[4 * t + 3]];
    [cell[0], cell[1]] = [t, f >> 2];
    [cell[2], cell[3]] = [mate[4 * t + 3] >> 2, mate[4 * cell[1] + 3] >> 2];
    label[5] = corner[4 * cell[2]];
    // The two below must touch as well.
    if (mate[4 * cell[2] + this.index(cell[2], label[0])] >> 2 !== cell[3]) return;
    if (this.joined(label[0], label[1])) return;
    this.apply(FLIP);
  }

  private shift(down: 0 | 1): void {
    if (!this.accept(this.grow[this.cells.size])) return;
    const { corner, mate, label, cell } = this;
    const t = this.stand(down);
    const i = (3 * this.chance()) | 0;
    const f = mate[4 * t + down + i];
    if (this.kind[f >> 2] !== SPLIT) return;
    label[0] = corner[4 * t + down + i];
    label[4] = corner[f];
    if (this.joined(label[0], label[4])) return;
    label[1] = corner[4 * t + down + ((i + 1) % 3)];
    label[2] = corner[4 * t + down + ((i + 2) % 3)];
    label[3] = corner[4 * t + 3 * (1 - down)];
    [cell[0], cell[1]] = [t, f >> 2];
    this.apply(SHIFT[down][0]);
  }

  private unshift(down: 0 | 1): void {
    if (!this.accept(1 / this.grow[this.cells.size - 1])) return;
    const { corner, mate, label, cell } = this;
    const t = this.stand(down);
    const i = (3 * this.chance()) | 0;
    const [one, two] = [down + ((i + 1) % 3), down + ((i + 2) % 3)];
    const [f, g] = [mate[4 * t + two], mate[4 * t + one]];
    const [a, b] = [f >> 2, g >> 2];
    if (this.kind[a] !== SPLIT || this.kind[b] !== SPLIT || corner[f] !== corner[g]) return;
    [label[1], label[2], label[3]] = [corner[4 * t + one], corner[4 * t + two], corner[f]];
    if (mate[4 * a + this.index(a, label[1])] >> 2 !== b) return;
    if (this.joined(label[1], label[2], label[3])) return;
    label[0] = corner[4 * t + down + i];
    label[4] = corner[4 * t + 3 * (1 - down)];
    [cell[0], cell[1], cell[2]] = [t, a, b];
    this.apply(SHIFT[down][1]);
  }

  /** Takes the old tetrahedra out, puts the new ones in, and glues them. */
  private apply({ old, now, count, inner, rim, around }: Move): void {
    const { corner, mate, label, cell, outer } = this;
    for (let k = 0; k < rim.length; k += 4) {
      const t = cell[rim[k]];
      outer[k >> 2] = mate[4 * t + this.index(t, label[rim[k + 1]])];
    }
    for (let n = count; n < old; n++) {
      if (this.kind[cell[n]] === BASE) this.bases.drop(cell[n]);
      this.cells.drop(cell[n]);
    }
    for (let n = old; n < count; n++) {
      const t = (cell[n] = this.cells.take());
      this.kind[t] = count === 3 ? SPLIT : n === 2 || n === 3 ? BASE : TOP;
      if (this.kind[t] === BASE) this.bases.put(t);
    }
    for (let k = 0; k < now.length; k++) corner[4 * cell[k >> 2] + (k & 3)] = label[now[k]];
    for (let k = 0; k < inner.length; k += 4)
      this.glue(4 * cell[inner[k]] + inner[k + 1], 4 * cell[inner[k + 2]] + inner[k + 3]);
    for (let k = 0; k < rim.length; k += 4)
      this.glue(4 * cell[rim[k + 2]] + rim[k + 3], outer[k >> 2]);
    for (let l = 0; l < 6; l++) {
      const n = around[3 * l + 2];
      if (n < 0) continue;
      const v = label[l];
      this.order[v] += around[3 * l];
      this.degree[v] += around[3 * l + 1];
      this.home[v] = cell[n];
    }
  }

  private glue(f: number, g: number): void {
    this.mate[f] = g;
    this.mate[g] = f;
  }

  private index(t: number, v: number): number {
    const { corner } = this;
    const k = 4 * t;
    return corner[k] === v ? 0 : corner[k + 1] === v ? 1 : corner[k + 2] === v ? 2 : 3;
  }

  /** Whether some tetrahedron has the corners a and b, and c if there is one. */
  private joined(a: number, b: number, c = b): boolean {
    const { corner, mate, mark, stack, order } = this;
    if (order[a] > order[b]) [a, b] = [b, a];
    const s = ++this.stamp;
    let n = 1;
    stack[0] = this.home[a];
    mark[stack[0]] = s;
    while (n) {
      const k = 4 * stack[--n];
      const [p, q, r, t] = [corner[k], corner[k + 1], corner[k + 2], corner[k + 3]];
      if ((p === b || q === b || r === b || t === b) && (p === c || q === c || r === c || t === c))
        return true;
      for (let i = 0; i < 4; i++) {
        if (corner[k + i] === a) continue;
        const u = mate[k + i] >> 2;
        if (mark[u] !== s) {
          mark[u] = s;
          stack[n++] = u;
        }
      }
    }
    return false;
  }

  /** A tetrahedron on a spatial triangle chosen by chance: the one above it, or that below. */
  private stand(down: 0 | 1): number {
    const t = this.pick(this.bases);
    return down ? this.mate[4 * t + 3] >> 2 : t;
  }
  private pick(bag: Bag): number {
    return bag.list[(this.chance() * bag.size) | 0];
  }
  private accept(chance: number): boolean {
    return chance >= 1 || this.chance() < chance;
  }
  /** What holding the areas adds to the weight when slice s changes by d triangles. */
  private pull(s: number, d: number): number {
    if (!this.held) return 1;
    return Math.fround(Math.exp(-this.firm * d * (2 * (this.area[s] - this.held[s]) + d)));
  }

  /** Evenly between 0 and 1, by xoshiro128**. */
  private chance(): number {
    const { dice } = this;
    const r = Math.imul(dice[1], 5);
    const out = Math.imul((r << 7) | (r >>> 25), 9);
    const t = dice[1] << 9;
    dice[2] ^= dice[0];
    dice[3] ^= dice[1];
    dice[1] ^= dice[2];
    dice[0] ^= dice[3];
    dice[2] ^= t;
    dice[3] = (dice[3] << 11) | (dice[3] >>> 21);
    return (out >>> 0) / 2 ** 32;
  }

  /** The smallest: every slice the skin of a tetrahedron, 12 tetrahedra between two. */
  private build(): void {
    const { slices } = this;
    const open = new Map<string, number>();
    const put = (kind: number, corners: number[]) => {
      const t = this.cells.take();
      this.kind[t] = kind;
      if (kind === BASE) this.bases.put(t);
      this.corner.set(corners, 4 * t);
      corners.forEach((v, i) => {
        this.home[v] = t;
        this.order[v]++;
        const face = corners
          .filter((w) => w !== v)
          .sort((a, b) => a - b)
          .join();
        if (open.has(face)) this.glue(4 * t + i, open.get(face)!);
        else open.set(face, 4 * t + i);
      });
    };
    for (let v = 0; v < 4 * slices; v++) {
      this.vertices.take();
      this.time[v] = v >> 2;
      this.degree[v] = 3;
    }
    for (let s = 0; s < slices; s++) {
      this.area[s] = 4;
      const next = (v: number) => (v + 4) % (4 * slices);
      for (let i = 0; i < 4; i++) {
        const [a, b, c] = [0, 1, 2, 3].filter((k) => k !== i).map((k) => 4 * s + k);
        put(BASE, [a, b, c, next(c)]);
        put(SPLIT, [a, b, next(b), next(c)]);
        put(TOP, [a, next(a), next(b), next(c)]);
      }
    }
  }
}
