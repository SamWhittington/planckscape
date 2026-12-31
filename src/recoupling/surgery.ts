/**
 * The same invariant from the other side: Witten's Chern-Simons sum for a space made by surgery on
 * unknots that hang together like a tree. Its square is the sum over a foam (Turaev; Walker; Roberts).
 */

/** An unknot with a framing, and those that are linked with it. */
export type Plumbing = readonly [framing: number, ...branches: Plumbing[]];

type Complex = [number, number];

export function plumbing(tree: Plumbing, r: number): number {
  const S = (a: number, b: number) => Math.sqrt(2 / r) * Math.sin((Math.PI * a * b) / r);
  const all = Array.from({ length: r - 1 }, (_, i) => i + 1);
  /** What a branch gives for each colour of the unknot to which it is linked. */
  const branch = (t: Plumbing, root: boolean): Complex[] => {
    const [framing, ...others] = t;
    const below = others.map((b) => branch(b, false));
    const degree = others.length + Number(!root);
    const own = all.map((c, i): Complex => {
      // The twist, up to a phase that is the same for all colours.
      const turn = (Math.PI * framing * c * c) / (2 * r);
      const size = S(1, c) ** (2 - degree);
      return below.reduce(
        ([x, y], b): Complex => [x * b[i][0] - y * b[i][1], x * b[i][1] + y * b[i][0]],
        [size * Math.cos(turn), size * Math.sin(turn)],
      );
    });
    return all.map((a) =>
      own.reduce(
        ([x, y], [u, v], i): Complex => {
          const s = root ? 1 : S(a, i + 1);
          return [x + s * u, y + s * v];
        },
        [0, 0],
      ),
    );
  };
  const [x, y] = branch(tree, true)[0];
  return x * x + y * y;
}

/** The lens space L(p, q): a chain of unknots, whose framings are a continued fraction of p/q. */
export function lens(p: number, q: number): Plumbing {
  const a = Math.ceil(p / q);
  return a * q === p ? [a] : [a, lens(q, a * q - p)];
}

/** The homology sphere of Poincaré: eight unknots that are linked like the diagram of E8. */
const chain = (n: number): Plumbing => (n === 1 ? [2] : [2, chain(n - 1)]);
export const POINCARE: Plumbing = [2, chain(1), chain(2), chain(4)];
