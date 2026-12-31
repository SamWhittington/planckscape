import { Universe } from './universe';

/**
 * Whether this is what it claims to be: every face in two tetrahedra that are glued there, no simplex
 * twice, corners in time order, each slice a sphere, the Euler number 0, every count as it is kept.
 * Returns what is wrong first, or nothing.
 */
export function fault(u: Universe): string | undefined {
  const { corner, mate, kind, time, slices } = u;
  const faces = new Map<string, number>();
  const edges = new Set<string>();
  const around = new Map<number, number>();
  /** Vertices, edges and triangles of each slice. */
  const parts = Array.from({ length: slices }, () => ({
    v: new Set<number>(),
    e: new Set<string>(),
    f: 0,
  }));
  const bodies = new Set<string>();
  const cells = u.cells.list.subarray(0, u.cells.size);
  for (const t of cells) {
    const c = [...corner.subarray(4 * t, 4 * t + 4)];
    if (new Set(c).size !== 4) return 'a corner twice';
    bodies.add([...c].sort((a, b) => a - b).join());
    const s = time[c[0]];
    const late = c.map((v) => (time[v] - s + slices) % slices).join('');
    if (late !== ['0001', '0011', '0111'][kind[t]]) return `times ${late}`;
    if (kind[t] === 0) parts[s].f++;
    for (const [i, v] of c.entries()) {
      around.set(v, (around.get(v) ?? 0) + 1);
      const face = c.filter((w) => w !== v).sort((a, b) => a - b);
      faces.set(face.join(), (faces.get(face.join()) ?? 0) + 1);
      const g = mate[4 * t + i];
      const other = [...corner.subarray(4 * (g >> 2), 4 * (g >> 2) + 4)];
      other.splice(g & 3, 1);
      if (mate[g] !== 4 * t + i || other.sort((a, b) => a - b).join() !== face.join())
        return 'glued wrongly';
      for (const w of c)
        if (v < w) {
          edges.add(`${v} ${w}`);
          if (time[v] === time[w]) parts[time[v]].e.add(`${v} ${w}`);
        }
      parts[time[v]].v.add(v);
    }
  }
  if (bodies.size !== cells.length) return 'a tetrahedron twice';
  if ([...faces.values()].some((n) => n !== 2)) return 'a face not in two';
  if (around.size !== u.vertices.size) return 'vertices';
  for (const [v, n] of around) if (n !== u.order[v]) return 'orders';
  if (around.size - edges.size + faces.size - cells.length !== 0) return 'Euler number';
  for (const [s, { v, e, f }] of parts.entries()) {
    if (v.size - e.size + f !== 2) return `slice ${s} is no sphere`;
    if (f !== u.area[s]) return 'areas';
  }
}

/**
 * Three moments, so few that all their triangulations can be counted: how often there are 13 vertices for
 * each time with 12, and how many tetrahedra tie two moments on average when there are 12.
 */
export function small(k0: number, k3: number, attempts: number, seed = 5) {
  const u = new Universe(3, 36, seed, 0);
  u.couple({ k0, k3 });
  const times = [0, 0];
  let ties = 0;
  for (let i = 0; i < attempts; i += 4) {
    u.run(4);
    const more = u.vertices.size - 12;
    if (more < 2) times[more]++;
    if (!more) ties += u.cells.size - 24;
  }
  return { ratio: times[1] / times[0], ties: ties / times[0] / 3 };
}
