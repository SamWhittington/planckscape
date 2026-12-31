"""Golden numbers for the view "The gem", written from the literature:

  stones   Convex hulls of points on the sphere: ideal polyhedra in the model of Klein. Their volumes, by the
           angles of ideal tetrahedra (Milnor 1982) in mpmath. That of the regular octahedron is 8 times
           Lobachevsky's function of pi/4; that of the icosahedron is compared with a direct integral of the volume
           element r^2 / (1 - r^2)^2 over all directions. The skin of each is then taken off: its facets are glued ideal triangles, given by
           the lengths between horocycles, which on the sphere are chords. Flips by Ptolemy's theorem (Penner 1987)
           lead to the cells of Epstein and Penner for horocycles that are vanishingly small at all corners but the
           first: these are the points with two shortest ways to it, a cubic tree. The view must find the stone
           from this tree.
  trees    sqrt(Z)/theta J_1(2 theta sqrt(Z)), 2 pi sqrt(Z) the first zero of J_0 (Budd and Curien 2508.18792).
  angles   For five cusps the measure of Weil and Petersson is flat in the angles of a tree with two forks. The
           mean of the angle between them, by quadrature.

Writes gem.json: python3 oracles/gem.py
"""
import json
import math
from pathlib import Path

import numpy as np
from mpmath import mp, mpf, clsin, acos, sqrt as msqrt, pi as mpi, quad, besselj, besseljzero
from scipy.spatial import ConvexHull

mp.dps = 90


def facets(p):
    """Triangles, counterclockwise from outside."""
    out = []
    for a, b, c in ConvexHull(p).simplices:
        n = np.cross(p[b] - p[a], p[c] - p[a])
        out.append((int(a), int(b), int(c)) if n @ (p[a] - p.mean(axis=0)) > 0 else (int(a), int(c), int(b)))
    return out


def volume(p, faces):
    q = [[mpf(float(x)) for x in v] for v in p]
    d = lambda i, j: msqrt(sum((x - y) ** 2 for x, y in zip(q[i], q[j])))
    total = mpf(0)
    for f in faces:
        if 0 in f:
            continue
        a, b, c = f
        s = [d(b, c) * d(0, a), d(c, a) * d(0, b), d(a, b) * d(0, c)]
        for k in range(3):
            x, y, z = s[k], s[(k + 1) % 3], s[(k + 2) % 3]
            total += clsin(2, 2 * acos((y * y + z * z - x * x) / (2 * y * z))) / 2
    return float(total)


def skin(p, faces):
    """The cubic tree of the surface: forks (down, left, right), logarithms of lengths, and edges that end at cusps."""
    nxt, twin, tail, lam, at = {}, {}, {}, {}, {}
    for t, f in enumerate(faces):
        for k in range(3):
            h = 3 * t + k
            nxt[h], tail[h] = 3 * t + (k + 1) % 3, f[k]
            i, j = f[k], f[(k + 1) % 3]
            lam[h] = mp.log(msqrt(sum((mpf(float(x)) - mpf(float(y))) ** 2 for x, y in zip(p[i], p[j]))))
            at[i, j] = h
    for (i, j), h in at.items():
        twin[h] = at[j, i]
    # Tiny horocycles are far apart.
    far = lambda h: mp.exp(lam[h] + 30 * ((tail[h] != 0) + (tail[twin[h]] != 0)))
    moved = True
    while moved:
        moved = False
        for h in range(len(nxt)):
            t = twin[h]
            a, b, c, d = nxt[h], nxt[nxt[h]], nxt[t], nxt[nxt[t]]
            if t in (a, b):
                continue
            e, A, B, C, D = map(far, (h, a, b, c, d))
            if (A * A + B * B - e * e) / (A * B) + (C * C + D * D - e * e) / (C * D) >= 0:
                continue
            new = mp.log(mp.exp(lam[b] + lam[d]) + mp.exp(lam[a] + lam[c])) - lam[h]
            nxt[b], nxt[c], nxt[h], nxt[d], nxt[a], nxt[t] = c, h, b, a, t, d
            tail[h], tail[t] = tail[d], tail[b]
            lam[h] = lam[t] = new
            moved = True
    # A folded triangle holds one other corner; the horocycles there are such that its two equal sides are 1.
    corner = {}
    for h in range(len(nxt)):
        if tail[h] == 0 and tail[nxt[h]] == 0 and tail[nxt[nxt[h]]] != 0:
            assert twin[nxt[h]] == nxt[nxt[h]], "a corner with more than one way to the first"
            corner[h] = tail[nxt[nxt[h]]]
    first = min(corner, key=lambda h: corner[h])
    forks, lengths, ends, base = [], [0.0], [0], lam[first]
    open_ = [(twin[first], 0)]
    while open_:
        h, e = open_.pop()
        if h in corner:
            ends.append(e)
            continue
        right, left = nxt[h], nxt[nxt[h]]
        lengths.append(float(lam[left] - base))
        lengths.append(float(lam[right] - base))
        forks.append([e, len(lengths) - 2, len(lengths) - 1])
        open_ += [(twin[right], len(lengths) - 1), (twin[left], len(lengths) - 2)]
    return {"forks": forks, "lengths": lengths, "ends": ends}


def even(kind):
    g = (1 + math.sqrt(5)) / 2
    if kind == "octahedron":
        v = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    else:
        v = [(0, s, t * g) for s in (1, -1) for t in (1, -1)]
        v += [(b, c, a) for a, b, c in v] + [(c, a, b) for a, b, c in v]
    v = np.array(v, float)
    return v / np.linalg.norm(v, axis=1)[:, None]


rng = np.random.default_rng(3)
stones = []
for name, n in [("octahedron", 6), ("icosahedron", 12), ("random", 5), ("random", 9), ("random", 25), ("random", 60)]:
    if name == "random":
        p = rng.normal(size=(n, 3))
        p /= np.linalg.norm(p, axis=1)[:, None]
    else:
        # Off by a hair: in the regular ones a corner has several shortest ways to the first.
        p = even(name) + 1e-7 * rng.normal(size=(n, 3))
        p /= np.linalg.norm(p, axis=1)[:, None]
    f = facets(p)
    assert len(f) == 2 * n - 4
    stones.append({"name": name, "corners": n, "volume": volume(p, f), **skin(p, f)})


def integral(p, n=2_000_000):
    e = ConvexHull(p).equations
    d = np.random.default_rng(1).normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    r = 1 / np.max((d @ e[:, :3].T) / -e[:, 3], axis=1)
    return 4 * math.pi * np.mean((r / (1 - r * r) - np.arctanh(r)) / 2)


assert abs(stones[0]["volume"] - float(4 * clsin(2, mpi / 2))) < 1e-10
assert abs(stones[1]["volume"] - integral(even("icosahedron"))) < 0.06

root = besseljzero(0, 1) / (2 * mpi)
trees = [{"theta": t, "value": float(root / mpf(t) * besselj(1, 2 * mpf(t) * root))} for t in (0.1, 1, 2, 3, 3.1415)]
# Below an edge of the type theta two ends fill the angles a + b between theta and pi.
two = lambda t: (mpi**2 - t**2) / 2
weight = lambda k: quad(lambda b: b**k * (mpi - b) * two(b), [0, mpi])
angles = {"mean": float(weight(1) / weight(0)), "square": float(weight(2) / weight(0))}
gold = {"stones": stones, "trees": trees, "angles": angles}
Path(__file__).with_suffix(".json").write_text(json.dumps(gold) + "\n")
print([(s["name"], s["corners"], s["volume"], len(s["forks"])) for s in stones], trees, angles)
