"""Sums over the spins of foams in closed spaces, for src/recoupling/statesum.ts and src/polytope.

Everything comes from Regina (https://regina-normal.github.io, pip install regina), a program for
three-dimensional topology with its own code for the invariants of Turaev and Viro: triangulations of
known spaces, changed by chance through Pachner moves, and their invariants. Regina also names the
space that is left of the 120-cell when the binary icosahedral group identifies its cells, and knows
whether a triangulation is as small as can be. Writes foam.json: python3 oracles/foam.py
"""
import json
import random
from pathlib import Path

import numpy as np
import regina
from scipy.spatial import ConvexHull

PAIRS = [(0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 3)]


def foam(t):
    """The dual foam: a film for each edge, a border for each triangle, a corner for each tetrahedron."""
    return {
        "cells": t.countVertices(),
        "films": t.countEdges(),
        "borders": [[f.edge(k).index() for k in range(3)] for f in t.triangles()],
        "corners": [{"films": [x.edge(a, b).index() for a, b in PAIRS], "borders": [x.triangle(i).index() for i in range(4)]} for x in t.tetrahedra()],
    }


def values(t, most):
    """Invariants at q = exp(i pi root / r): Regina's root is an integer in the same place."""
    return [[r, root, t.turaevViroApprox(r, root)] for r in range(3, most + 1) for root in ((1, 2) if r % 2 else (1,))]


def walk(t, steps, chance):
    """Changes the triangulation by single Pachner moves, 1-4, 2-3, 3-2 and 4-1, taken by chance."""
    for _ in range(steps):
        places = [*t.triangles(), *t.edges(), *t.vertices()] + ([t.tetrahedron(chance.randrange(t.size()))] if t.size() < 7 else [])
        chance.shuffle(places)
        for x in places:
            if t.size() > 7 and isinstance(x, (regina.Triangle3, regina.Tetrahedron3)):
                continue
            if t.pachner(x):
                break


def multiply(a, b):
    w, x, y, z = a
    return np.array([[w, -x, -y, -z], [x, w, -z, y], [y, z, w, -x], [z, -y, x, w]]) @ b


def quotient_of_120_cell():
    """Seeds at the 120 unit quaternions of the binary icosahedral group; their hull has 600 simplices,
    dual to the corners of the 120-cell; the group identifies them in fives of 120."""
    golden = (1 + 5**0.5) / 2
    group = [np.array([1.0, 0, 0, 0])]
    for x in group:
        for g in ([0.5, 0.5, 0.5, 0.5], [golden / 2, 1 / (2 * golden), 0.5, 0]):
            y = multiply(x, np.array(g))
            if min(np.abs(y - z).sum() for z in group) > 1e-6:
                group.append(y)
    G = np.array(group)
    find = lambda x: int(np.argmin(np.abs(G - x).sum(axis=1)))
    back = [multiply(g * [1, -1, -1, -1], G.T).T for g in G]
    table = [[find(x) for x in row] for row in back]  # g^-1 h
    name = lambda s: min((tuple(sorted(table[g][h] for h in s)), g) for g in s)
    found = sorted({name(s)[0] for s in ConvexHull(G).simplices})
    t = regina.Triangulation3()
    tets = t.newTetrahedra(len(found))
    sides = {}
    for i, s in enumerate(found):
        for f in range(4):
            side = [s[k] for k in range(4) if k != f]
            key, g = name(side)
            sides.setdefault(key, []).append((i, f, {k: key.index(table[g][s[k]]) for k in range(4) if k != f}))
    for (i, f, a), (j, h, b) in sides.values():
        p = [0] * 4
        p[f] = h
        for k, v in a.items():
            p[k] = next(m for m, w in b.items() if w == v)
        tets[i].join(f, tets[j], regina.Perm4(*p))
    known = [x.name() for x in regina.Census.lookup(t.isoSig())]
    return {
        "counts": [t.countVertices(), t.countEdges(), t.countTriangles(), t.size()],
        "same as Regina's Poincare sphere": t.isIsomorphicTo(regina.Example3.poincare()) is not None,
        "census of smallest triangulations": known,
    }


def main():
    chance = random.Random(3)
    E = regina.Example3
    spaces = {
        "sphere": E.simplicialSphere(),
        "poincare": E.poincare(),
        "lens": E.lens(7, 1),
        "twin": E.lens(7, 2),
        "RP3": E.lens(2, 1),
        "L(5, 2)": E.lens(5, 2),
        "ring": E.s2xs1(),
    }
    out = {"foams": []}
    for name, t in spaces.items():
        for steps in (0, 6):
            t = regina.Triangulation3(t)
            walk(t, steps, chance)
            out["foams"].append({"space": name, **foam(t), "values": values(t, 7)})
    out["dodecahedral"] = quotient_of_120_cell()
    Path(__file__).with_suffix(".json").write_text(json.dumps(out) + "\n")
    print(out["dodecahedral"])
    print([(f["space"], len(f["corners"]), round(f["values"][3][2], 10)) for f in out["foams"]])


if __name__ == "__main__":
    main()
