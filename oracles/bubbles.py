"""Spheres in Gibbons-Hawking spaces, for src/views/bubbles/bubble.ts.

From the metric alone, ds^2 = (dtau + w)^2 / V + V dx^2 with V = eps + sum 1/|x - x_i| and tau of period 4 pi
(Gibbons and Hawking, Phys. Lett. B 78 (1978) 430; Sen, hep-th/9707123, eqs. 2 to 7, has 4m for our 1):
over the line between two centres the circle of tau has the circumference 4 pi / sqrt(V), and the line
element is sqrt(V) dl. Lengths, embedded heights, and curvature by differences of 40 digits. Writes bubbles.json: python3 oracles/bubbles.py
"""
import json
import random
from pathlib import Path

import mpmath as mp

mp.mp.dps = 40
# Gauss and Legendre's sixteen places in [-1, 1], and their weights.
ROOTS = [r.real for r in mp.polyroots(mp.taylor(lambda x: mp.legendre(16, x), 0, 16)[::-1], maxsteps=200, extraprec=200)]
NODES = [(r, 2 / ((1 - r**2) * mp.diff(lambda x: mp.legendre(16, x), r) ** 2)) for r in ROOTS]


def sphere(a, b, others, eps):
    a, b = [mp.matrix([mp.mpf(str(x)) for x in p]) for p in (a, b)]
    others = [mp.matrix([mp.mpf(str(x)) for x in p]) for p in others]
    d = mp.norm(b - a)
    way = (b - a) / d

    def V(l):
        return eps + 1 / l + 1 / (d - l) + sum(1 / mp.norm(a + l * way - c) for c in others)

    def radius(l):
        return 2 / mp.sqrt(V(l))

    def climb(l):  # the change of the radius with the length along the sphere
        return mp.diff(radius, l, h=mp.mpf(10) ** -13 * l * (d - l)) / mp.sqrt(V(l))

    def over(f, end=mp.pi):  # an integral over l = d sin(u/2)^2, which tames the poles
        pieces, total = 24, mp.mpf(0)
        for k in range(pieces):
            for p, w in NODES:
                u = end * (k + (1 + p) / 2) / pieces
                total += w * end / (2 * pieces) * f(d * mp.sin(u / 2) ** 2) * d * mp.sin(u) / 2
        return total

    def rise(l):
        return mp.sqrt(V(l) * max(mp.mpf(0), 1 - climb(l) ** 2))

    marks = []
    for share in (0.03, 0.2, 0.5, 0.77, 0.96):
        l = d * mp.mpf(str(share))
        bend = mp.diff(climb, l, h=mp.mpf(10) ** -10) / mp.sqrt(V(l))
        marks.append([float(x) for x in (over(rise, 2 * mp.asin(mp.sqrt(l / d))), l, radius(l), -bend / radius(l))])
    return {
        "ends": [[float(x) for x in p] for p in (a, b)],
        "others": [[float(x) for x in p] for p in others],
        "constant": eps,
        "distance": float(d),
        "length": float(over(lambda l: mp.sqrt(V(l)))),
        "height": float(over(rise)),
        "marks": marks,
    }


chance = random.Random(17)
place = lambda: [round(chance.uniform(-2, 2), 3) for _ in range(3)]
cases = [
    sphere([0, 0, 0], [0, 0, 2], [], 0),
    sphere([0, 0, 0], [0, 0, 2], [], 1),
    sphere([0, 0, 0], [0, 0, 3], [], 8),
    sphere([0, 0, 0], [0, 0, 3], [[0.1, 0, 1.2]], 0),
    *(sphere(place(), place(), [place() for _ in range(n)], eps) for n, eps in ((1, 0), (2, 1), (3, 0.3), (4, 0), (4, 5))),
]
Path(__file__).with_suffix(".json").write_text(json.dumps({"spheres": cases}, indent=1) + "\n")
print(len(cases), "spheres")
