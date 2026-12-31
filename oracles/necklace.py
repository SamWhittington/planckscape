"""
Causal dynamical triangulations of S1 x S2 with three slices, counted one by one.

The weight of a triangulation is exp(k0 N0 - k3 N3) / N0! for each way to name its vertices
(Brunekreef, Goerlich and Loll, 2310.16744, eq. 23). The slab between two slices is filled by
tetrahedra with 3 + 1, 2 + 2 or 1 + 3 corners below and above; its section at half time consists of
triangles and squares and must be a sphere (Ambjoern, Jurkiewicz and Loll, hep-th/0011276, section 4).
Here all fillings between two small spheres with named vertices are built face by face: no Monte
Carlo moves are used, so that nothing depends on whether such moves reach everything.

And circle packings of a few triangulated spheres, found from the equations of touching by least
squares: cos(r_i + r_j) = c_i . c_j for neighbours, the mean of the points of touch being 0.

Writes necklace.json. Run: python oracles/necklace.py  (five processes, about five minutes)
"""
import itertools
import json
import math
import os
import random
from collections import Counter
from multiprocessing import Pool

import numpy as np
from scipy.optimize import least_squares

FOUR = [(0, 1, 2), (0, 1, 3), (0, 2, 3), (1, 2, 3)]
# Five vertices: two tips and three round the waist, the only such sphere.
FIVE = [(t, *w) for t in (3, 4) for w in ((0, 1), (0, 2), (1, 2))]


def fillings(below, above, first):
    """
    How many slabs there are between two triangulated spheres, by the number of 2 + 2 tetrahedra. `first`:
    only those in which this vertex above stands on the triangle 0 1 2, and this one on 0 1 3.
    """
    low = {v for f in below for v in f}
    shift = len(low)
    high = {v + shift for f in above for v in f}
    lids = {tuple(sorted(f)) for f in below} | {tuple(sorted(v + shift for v in f)) for f in above}
    sides = {e for f in lids for e in itertools.combinations(f, 2)}
    everyone = sorted(low | high)

    def allowed(t):
        """A spatial triangle or edge must lie in its slice."""
        for part in (tuple(v for v in t if v in low), tuple(v for v in t if v in high)):
            if len(part) == 4 or len(part) == 3 and part not in lids or len(part) == 2 and part not in sides:
                return False
        return True

    cells = [t for t in itertools.combinations(everyone, 4) if allowed(t)]
    faces = {t: list(itertools.combinations(t, 3)) for t in cells}
    on = {}
    for t in cells:
        for f in faces[t]:
            on.setdefault(f, []).append(t)
    count = Counter()

    def pieces(some, touch):
        """Whether these hang together."""
        left, stack = set(some[1:]), [some[0]]
        while stack:
            t = stack.pop()
            near = [u for u in left if touch(t, u)]
            left.difference_update(near)
            stack.extend(near)
        return not left

    def manifold(chosen):
        """Every edge between the slices has one ring of cells, every vertex has a disc round it, and the
        section at half time (corners: edges between the slices; edges: mixed faces) is a sphere."""
        edges = {e for t in chosen for e in itertools.combinations(t, 2) if (e[0] in low) != (e[1] in low)}
        mixed = {f for t in chosen for f in faces[t] if f not in lids}
        if len(edges) - len(mixed) + len(chosen) != 2:
            return False
        across = lambda t, u: (g := tuple(v for v in t if v in u)) in mixed
        if not pieces(chosen, across):
            return False
        for e in edges:
            if not pieces([t for t in chosen if e[0] in t and e[1] in t], lambda t, u: across(t, u) and e[0] in u and e[1] in u and len(set(t) & set(u) & set(e)) == 2):
                return False
        for v in everyone:
            link = [tuple(w for w in t if w != v) for t in chosen if v in t]
            sides_ = Counter(e for f in link for e in itertools.combinations(f, 2))
            corners = {w for f in link for w in f}
            rim = [e for e, n in sides_.items() if n == 1]
            ends = Counter(w for e in rim for w in e)
            if len(corners) - len(sides_) + len(link) != 1 or any(n != 2 for n in ends.values()):
                return False
            if not pieces(link, lambda f, g: len(set(f) & set(g)) == 2) or not pieces(rim, lambda d, e: bool(set(d) & set(e))):
                return False
        return True

    # Every face within lies in two cells, every lid in one: always fill the first that is open.
    def fill(chosen, times, open_):
        if not open_:
            if manifold(chosen):
                count[sum(len(set(t) & low) == 2 for t in chosen)] += 1
            return
        f = min(open_)
        for t in on[f]:
            if t in chosen or any(times.get(g, 0) >= (1 if g in lids else 2) for g in faces[t]):
                continue
            now, still = dict(times), set(open_)
            for g in faces[t]:
                now[g] = now.get(g, 0) + 1
                (still.discard if g in lids or now[g] == 2 else still.add)(g)
            fill(chosen + [t], now, still)

    start = [(0, 1, 2, first[0]), (0, 1, 3, first[1])]
    times = Counter(g for t in start for g in faces[t])
    if all(t in cells for t in start) and all(n <= (1 if g in lids else 2) for g, n in times.items()):
        fill(start, dict(times), {g for g in lids if g not in times} | {g for g, n in times.items() if g not in lids and n == 1})
    return count


def slabs(above):
    """All of them, shared among processes. What stands on 0 1 2 may be chosen up to the symmetry of the sphere above."""
    degree = Counter(v + 4 for f in above for v in f)
    jobs, times = [], []
    for d in sorted(set(degree.values())):
        alike = [v for v in degree if degree[v] == d]
        jobs += [(FOUR, above, (alike[0], w)) for w in degree]
        times += [len(alike)] * len(degree)
    with Pool(5) as pool:
        parts = pool.starmap(fillings, jobs, chunksize=1)
    count = Counter()
    for k, part in zip(times, parts):
        for n, c in part.items():
            count[n] += k * c
    return dict(sorted(count.items()))


def sphere_by_flips(n, seed):
    """A triangulated sphere: a double pyramid of n vertices after random flips that keep it simple."""
    rng = random.Random(seed)
    ring = list(range(n - 2))
    t = {frozenset((a, ring[i], ring[(i + 1) % len(ring)])) for i in range(len(ring)) for a in (n - 2, n - 1)}
    for _ in range(40 * n):
        f = rng.choice(sorted(t, key=sorted))
        a, b = rng.sample(sorted(f), 2)
        x, y = [next(iter(g - {a, b})) for g in t if {a, b} <= g]
        if any({x, y} <= g for g in t):
            continue
        t -= {frozenset((a, b, x)), frozenset((a, b, y))}
        t |= {frozenset((x, y, a)), frozenset((x, y, b))}
    return sorted(sorted(f) for f in t)


def packing(triangles):
    """Radii of the circles, by least squares from many starts until all touch."""
    n = 1 + max(max(f) for f in triangles)
    edges = sorted({e for f in triangles for e in itertools.combinations(f, 2)})
    a, b = np.array(edges).T
    rng = np.random.default_rng(1)

    def miss(z):
        c = z[: 3 * n].reshape(n, 3)
        r = np.exp(z[3 * n :])
        c = c / np.linalg.norm(c, axis=1)[:, None]
        # The point of touch lies on the arc between the centres, r_a from one of them.
        s = np.sin(r[a] + r[b])
        p = (np.sin(r[b])[:, None] * c[a] + np.sin(r[a])[:, None] * c[b]) / s[:, None]
        far = np.arccos(np.clip((c[a] * c[b]).sum(1), -1 + 1e-15, 1 - 1e-15))
        return np.concatenate([far - r[a] - r[b], p.mean(0)])

    for _ in range(400):
        # A start without crossings: pull one triangle apart in the plane and put the rest in the mean of its neighbours.
        f = triangles[rng.integers(len(triangles))]
        A, rhs = np.eye(n), np.zeros((n, 2))
        for i in range(n):
            if i in f:
                k = 2 * math.pi * f.index(i) / 3
                rhs[i] = [3 * math.cos(k), 3 * math.sin(k)]
            else:
                near = [e[0] + e[1] - i for e in edges if i in e]
                A[i, near] = -1 / len(near)
        q = np.linalg.solve(A, rhs) * rng.uniform(0.5, 2)
        w = (q**2).sum(1)
        c = np.column_stack([2 * q, w - 1]) / (w + 1)[:, None]
        z = np.concatenate([c.ravel(), np.log(np.full(n, 0.7 / math.sqrt(n)))])
        s = least_squares(miss, z, xtol=1e-15, ftol=1e-15, gtol=1e-15, max_nfev=400)
        r = np.exp(s.x[3 * n :])
        c = s.x[: 3 * n].reshape(n, 3)
        c /= np.linalg.norm(c, axis=1)[:, None]
        apart = np.arccos(np.clip(c @ c.T, -1, 1)) - r[:, None] - r[None] + 10 * np.eye(n)
        # All neighbours touch, and no two circles overlap.
        if np.abs(s.fun).max() < 1e-10 and apart.min() > -1e-9:
            return [float(x) for x in r]
    raise RuntimeError("no packing found")


if __name__ == "__main__":
    c44, c45 = slabs(FOUR), slabs(FIVE)
    print(c44, sum(c44.values()), c45, sum(c45.values()))
    small = []
    for k0, k3 in ((2.0, 1.7), (0.0, 1.4)):
        w4, w5 = (sum(n * math.exp(-k3 * k) for k, n in c.items()) for c in (c44, c45))
        # One of three slices has five vertices, named in 10 ways: 3 * 10 * 4! / 5! = 6. Four tetrahedra more are 3 + 1 or 1 + 3.
        ratio = 6 * (w5 / w4) ** 2 * math.exp(k0 - 4 * k3)
        mean = sum(k * n * math.exp(-k3 * k) for k, n in c44.items()) / w4
        small.append({"k0": k0, "k3": k3, "ratio": ratio, "split": mean})
        print(small[-1])
    packings = []
    for n, seed in ((8, 1), (12, 2), (16, 3)):
        t = sphere_by_flips(n, seed)
        packings.append({"triangles": t, "radii": packing(t)})
        print(n, np.round(packings[-1]["radii"], 6))
    out = {"fillings44": c44, "fillings45": c45, "small": small, "packings": packings}
    with open(os.path.join(os.path.dirname(__file__), "necklace.json"), "w") as f:
        json.dump(out, f, indent=1)
        f.write("\n")
