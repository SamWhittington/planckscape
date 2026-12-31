"""The metric of 24 seven-branes and the convex bodies that carry it, for src/views/branes/.

Metric: ds^2 = Im(conj(w1) w2) |dz|^2, w1 and w2 periods of dx/y on y^2 = x^3 + f(z) x + g(z) (Greene, Shapere, Vafa
and Yau 1990; Vafa hep-th/9602022). Here the periods come from integrals of dx/y between the roots, or from the
hypergeometric function of 1728/j; the page uses the arithmetic-geometric mean.
Distances: the shortest of all ways between two points, found by minimising the length over their shape.
Body: the corners are moved through space until the edges have their lengths (Levenberg and Marquardt); the page
closes pyramids after Bobenko and Izmestiev. Exact cases: Platonic solids, and tetrahedra from a torus over Z2.
Writes branes.json: python3 oracles/branes.py
"""
import json
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spl
from mpmath import mp, mpc, polyroots, quad
from scipy.optimize import minimize
from scipy.spatial import ConvexHull
from scipy.special import hyp2f1

mp.dps = 20
F = [1, 0, 0, 0, 14, 0, 0, 0, 1]
G = [3, 0, 0, 0, -6, 0, 0, 0, 3, 0, 0]  # z^10 - 2 z^6 + z^2, highest first


def area_by_integrals(f, g):
    """Im(conj(w1) w2) from the integrals between the three roots."""
    e = polyroots([1, 0, f, g], maxsteps=200, extraprec=60)

    def half(a, b, c):
        # x = a + (b - a) sin^2 t takes away both ends.
        from mpmath import cos, pi, sin, sqrt
        path = lambda t: a + (b - a) * sin(t) ** 2
        # sqrt((x-a)(x-b)) = i (b-a) sin cos; the last factor is followed from the middle of the way.
        base = sqrt((a + b) / 2 - c)
        def last(t):
            s = sqrt(path(t) - c)
            return s if (s * base.conjugate()).real >= 0 else -s
        return 2 * quad(lambda t: 2 / (1j * last(t)), [0, pi / 4, pi / 2])

    w1, w2 = half(e[0], e[1], e[2]), half(e[1], e[2], e[0])
    return float(abs((w1.conjugate() * w2).imag))


def density(z, f=F, g=G):
    """The square root of Im(conj(w1) w2), from the hypergeometric function."""
    f, g = np.polyval(f, z), np.polyval(g, z)
    # 1 - 1728/j = -27 g^2 / (4 f^3)
    root = np.sqrt(-27 * g * g / (4 * f**3) + 0j)
    x = (1 - root) / 2
    a, b = hyp2f1(1 / 6, 5 / 6, 1, x), hyp2f1(1 / 6, 5 / 6, 1, 1 - x)
    # E4 = a^4 and 3 f = -E4 (2 pi / w1)^4.
    size = (2 * np.pi) ** 2 / np.sqrt(3 * abs(f))
    return np.sqrt(size * abs((np.conj(a) * 1j * b).imag))


NODES, WEIGHTS = np.polynomial.legendre.leggauss(24)
NODES, WEIGHTS = (NODES + 1) / 2, WEIGHTS / 2


def distance(a, b, shapes=5):
    k = np.arange(1, shapes + 1)
    S, C = np.sin(np.pi * np.outer(NODES, k)), np.pi * k * np.cos(np.pi * np.outer(NODES, k))

    def length(c):
        c = c[:shapes] + 1j * c[shapes:]
        z, dz = a + (b - a) * (NODES + S @ c), (b - a) * (1 + C @ c)
        return (WEIGHTS * density(z) * abs(dz)).sum()

    return minimize(length, np.zeros(2 * shapes), method='BFGS', options={'gtol': 1e-10}).fun


def disphenoid(p):
    """y^2 = p(z) covers the sphere twice; its half periods are the edges of the tetrahedron."""
    r = polyroots(p, maxsteps=200, extraprec=60)
    from mpmath import cos, pi, sin, sqrt

    def period(i, j):
        k, l = [m for m in range(4) if m not in (i, j)]
        a, b = r[i], r[j]
        path = lambda t: a + (b - a) * sin(t) ** 2
        def root(t):
            z = path(t)
            m = (a + b) / 2
            s1, s2 = sqrt((z - r[k]) / (m - r[k])), sqrt((z - r[l]) / (m - r[l]))
            return s1 * s2 * sqrt((m - r[k]) * (m - r[l]))
        return quad(lambda t: 2 / root(t), [0, pi / 4, pi / 2]) / sqrt(mpc(p[0]))

    w1, w2 = complex(period(0, 1)), complex(period(1, 2))
    # The three shortest vectors of the lattice up to sign.
    while True:
        if abs(w2) < abs(w1):
            w1, w2 = w2, w1
        n = round((w2 / w1).real)
        if n == 0:
            break
        w2 -= n * w1
    l, m, n = sorted([abs(w1), abs(w2), min(abs(w1 + w2), abs(w1 - w2))])
    x, y, z = l * l, m * m, n * n
    volume = np.sqrt((x + y - z) * (x - y + z) * (-x + y + z) / 72)
    s = (l + m + n) / 2
    return float(volume / (4 * np.sqrt(s * (s - l) * (s - m) * (s - n))) ** 1.5), [m / l, n / l]


def on_sphere(z):
    return np.stack([2 * z.real, 2 * z.imag, abs(z) ** 2 - 1], -1) / (1 + abs(z) ** 2)[..., None]


def body(number):
    """Volume over area^(3/2) of the body of F and G, from about so many points spread evenly in the metric.
    The edges are given, not found: near the branes a few corners sink in, 5 % of them, and the number is good to 3e-4."""
    disc = np.polyadd(4 * np.polymul(np.polymul(F, F), F), 27 * np.polymul(G, G))
    branes = np.roots(disc)
    S = on_sphere(branes)

    def speed(P):
        """ds over the arc of the sphere of z."""
        south = P[:, 2] < 0
        z = np.where(south, (P[:, 0] + 1j * P[:, 1]) / np.where(south, 1 - P[:, 2], 1), 0)
        w = np.where(south, 0, (P[:, 0] - 1j * P[:, 1]) / np.where(south, 1, 1 + P[:, 2]))
        out = np.where(south, density(z) * (1 + abs(z) ** 2) / 2, 0)
        # z -> 1/w turns F and G into themselves up to the order of their coefficients.
        return np.where(south, out, density(w, F[::-1], ([0, 0] + G)[::-1]) * (1 + abs(w) ** 2) / 2)

    k = np.arange(20 * number) + 0.5
    h, t = 1 - 2 * k / len(k), np.pi * (1 + 5**0.5) * k
    Q = np.stack([np.sqrt(1 - h * h) * np.cos(t), np.sqrt(1 - h * h) * np.sin(t), h], -1)
    rho = speed(Q)
    area = 4 * np.pi * (rho**2).mean()
    gap = np.sqrt(area / number) * 0.75
    points = [*S]
    for i in np.random.default_rng(3).permutation(len(Q)):
        if np.linalg.norm(np.array(points) - Q[i], axis=1).min() * rho[i] > gap:
            points.append(Q[i])
    P = np.array(points)
    T = ConvexHull(P).simplices
    E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
    L = lengths(P, E, len(S), speed)
    X = place(P * np.sqrt(area / 4 / np.pi), E, L, 8)
    hull = ConvexHull(X)
    worst = np.abs(np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1) / L - 1).max()
    print('points', len(X), 'on the hull', len(hull.vertices), 'worst edge', worst)
    return hull.volume / hull.area**1.5


def lengths(P, E, branes, speed):
    """The shortest way from end to end, bent to one side by three waves along the great circle: Newton's method."""
    a, b = P[E[:, 0]], P[E[:, 1]]
    om = np.arccos(np.clip((a * b).sum(1), -1, 1))[:, None]
    side = np.cross(a, b) / np.sin(om)
    branch = (E < branes).any(1)[:, None]

    def ways(bend):
        total = 0
        for x, w in zip(NODES, WEIGHTS):
            y = np.where(branch, x**3 * (10 - 15 * x + 6 * x * x), x)
            dy = np.where(branch, 30 * x * x * (1 - x) ** 2, 1)
            c = (np.sin((1 - y) * om) * a + np.sin(y * om) * b) / np.sin(om)
            f = om * sum(bend[:, [k]] * np.sin((k + 1) * np.pi * y) for k in range(3))
            df = om * sum(bend[:, [k]] * (k + 1) * np.pi * np.cos((k + 1) * np.pi * y) for k in range(3))
            q = c * np.cos(f) + side * np.sin(f)
            total = total + w * speed(q)[:, None] * np.sqrt((om * np.cos(f)) ** 2 + df**2) * dy
        return total[:, 0]

    bend, h, I = np.zeros((len(E), 3)), 1e-3, np.eye(3)
    for _ in range(4):
        here = ways(bend)
        one = {(i, s): ways(bend + s * h * I[i]) for i in range(3) for s in (1, -1)}
        slope = np.stack([(one[i, 1] - one[i, -1]) / (2 * h) for i in range(3)], -1)
        curve = np.zeros((len(E), 3, 3))
        for i in range(3):
            curve[:, i, i] = (one[i, 1] + one[i, -1] - 2 * here) / h**2
            for j in range(i):
                both = ways(bend + h * (I[i] + I[j])) - one[i, 1] - one[j, 1] + here
                curve[:, i, j] = curve[:, j, i] = both / h**2
        step = -np.linalg.solve(curve, slope[..., None])[..., 0]
        new = bend + step * np.minimum(1, 0.2 / (1e-9 + np.abs(step).max(1)))[:, None]
        bend = np.where((ways(new) < here)[:, None], new, bend)
    return ways(bend)


def place(X, E, L, steps):
    """Moves the corners through space until the edges have their lengths."""
    start = np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1)
    n, m = len(X), len(E)
    for step in range(1, steps + 1):
        goal = start ** (1 - step / steps) * L ** (step / steps)
        mu = 1e-4
        for _ in range(80 if step == steps else 10):
            d = X[E[:, 0]] - X[E[:, 1]]
            r = (d**2).sum(1) / goal**2 - 1
            if np.abs(r).max() < 1e-10:
                break
            v = 2 * d / goal[:, None] ** 2
            row = np.tile(np.arange(m), 6)
            col = np.concatenate([3 * E[:, i] + c for i in (0, 1) for c in range(3)])
            J = sp.csc_matrix((np.concatenate([v.T.ravel(), -v.T.ravel()]), (row, col)), (m, 3 * n))
            while True:
                dx = spl.spsolve(J.T @ J + mu * sp.identity(3 * n, format='csc'), -J.T @ r)
                Y = X + dx.reshape(-1, 3)
                s = ((Y[E[:, 0]] - Y[E[:, 1]]) ** 2).sum(1) / goal**2 - 1
                if (s @ s) < (r @ r):
                    X, mu = Y, max(mu / 10, 1e-14)
                    break
                mu *= 10
                if mu > 1e8:
                    break
            if mu > 1e8:
                break
    return X


if __name__ == '__main__':
    P4 = [1, 0.4 - 0.2j, -0.7 + 0.9j, 0.3j, 1.1 - 0.5j]
    full, ratios = disphenoid(P4)
    pairs = [(0.3 + 0.2j, 0.42 + 0.31j), (-0.7 + 1.1j, -0.55 + 1.2j), (1.4 - 0.9j, 1.6 - 1.25j)]
    sizes = [body(n) for n in (400, 800, 1600, 3200)]
    print(sizes)
    out = {
        'area': [
            {'f': [0.7, -0.3], 'g': [0.2, 0.5], 'value': area_by_integrals(0.7 - 0.3j, 0.2 + 0.5j)},
            {'f': [1.3, 0.4], 'g': [-0.6, 1.1], 'value': area_by_integrals(1.3 + 0.4j, -0.6 + 1.1j)},
            {'f': [0.001, 0], 'g': [-0.4, 0.2], 'value': area_by_integrals(mpc(0.001), -0.4 + 0.2j)},
        ],
        'check': [density(0.3 + 0.2j) ** 2, area_by_integrals(np.polyval(F, 0.3 + 0.2j), np.polyval(G, 0.3 + 0.2j))],
        'distances': [
            {'from': [a.real, a.imag], 'to': [b.real, b.imag], 'value': distance(a, b), 'unit': float(density(a))}
            for a, b in pairs
        ],
        'disphenoid': {'roots': [[complex(r).real, complex(r).imag] for r in polyroots(P4)], 'fullness': full, 'ratios': ratios},
        'generic': {'values': sizes, 'fullness': sizes[-1]},
    }
    Path(__file__).with_suffix('.json').write_text(json.dumps(out, indent=1) + '\n')
    print(json.dumps(out, indent=1))
