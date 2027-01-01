"""Grains of space: convex polyhedra whose faces keep their areas and which their own volume moves.

A solid is given by its area vectors A_i, outward normals times areas, with sum 0 (Minkowski). Here it is found from them
by Newton's method for the distances h_i of the faces from the origin, along a path of solids with the same normals that
starts with the one around a sphere; the faces are cut out of their planes one by one. Exact at every step:
dA_i / dh_j = l_ij / sin(w_ij), dA_i / dh_i = - sum_j l_ij cot(w_ij), for the edge l_ij and the angle w_ij of the normals.
The dynamics (Bianchi, Dona, Speziale 1009.3402; Haggard 1211.7311, eq. 1): {f, g} = sum_i A_i . (df/dA_i x dg/dA_i), so
that {A^a, A^b} = eps^abc A^c, and dA_i/dt = {A_i, V}. As dV = (1/2) sum_i c_i . dA_i, with the centroids c_i of the faces,
this is dA_i/dt = (1/2) c_i x A_i (see "sign"). Another origin for the c_i turns the whole solid as it moves and leaves
its shape alone; here the origin is the centre of mass of the solid, everywhere.
The pentahedron: Haggard, eqs. 2 and 3 and appendix A. The tetrahedron: Bianchi and Haggard 1208.2228, section IV.
The exponents: Coleman-Smith and Mueller 1212.1930, figure "lyap-combined", read from the drawing commands of the file.
Writes grain.json: python3 oracles/grain.py
"""
import json
import sys
from itertools import permutations
from math import hypot, sqrt
from pathlib import Path

import numpy as np
from mpmath import ellipk, mp, mpf
from scipy.integrate import DOP853, solve_ivp
from scipy.optimize import brentq
from scipy.spatial import ConvexHull, HalfspaceIntersection

mp.dps = 30


# The solid that belongs to given area vectors

def frames(n):
    """Two directions in the plane of each face, and how the other normals look from there."""
    u = np.cross(n, np.eye(3)[np.abs(n).argmin(axis=1)])
    u /= np.linalg.norm(u, axis=1)[:, None]
    v = np.cross(n, u)
    return u, v, (n @ u.T).T.tolist(), (n @ v.T).T.tolist(), (n @ n.T).tolist()


def cut(h, frame, size):
    """Areas, centroids in the plane of the face (from the foot of the perpendicular) and edges of all faces."""
    _, _, U, V, C = frame
    N = len(h)
    areas, middles, edges = [], [], []
    for i in range(N):
        # A large square, of which each other plane cuts off a part. The third number: the plane behind the next edge.
        shape = [(-size, -size, -1), (size, -size, -1), (size, size, -1), (-size, size, -1)]
        for j in range(N):
            if j == i:
                continue
            a, b, c = U[i][j], V[i][j], h[j] - h[i] * C[i][j]
            out = [a * x + b * y - c for x, y, _ in shape]
            if max(out, default=-1) <= 0:
                continue
            new = []
            for k, (x, y, side) in enumerate(shape):
                d, (x2, y2, _), d2 = out[k], shape[(k + 1) % len(shape)], out[(k + 1) % len(shape)]
                if d <= 0:
                    new.append((x, y, side))
                if d <= 0 < d2 or d2 <= 0 < d:
                    s = d / (d - d2)
                    new.append((x + s * (x2 - x), y + s * (y2 - y), j if d <= 0 else side))
            shape = new
        area = mx = my = 0.0
        sides = {}
        for (x, y, side), (x2, y2, _) in zip(shape, shape[1:] + shape[:1]):
            w = x * y2 - x2 * y
            area, mx, my = area + w / 2, mx + w * (x + x2) / 6, my + w * (y + y2) / 6
            sides[side] = sides.get(side, 0) + hypot(x2 - x, y2 - y)
        areas.append(area)
        middles.append((mx / area, my / area) if area > 0 else (0.0, 0.0))
        edges.append(sides)
    return np.array(areas), np.array(middles), edges


def newton(goal, h, n, frame, size, steps=12):
    """The distances h at which the faces have the areas of the goal, or None if that fails."""
    C = frame[4]
    best = None
    for _ in range(steps):
        areas, middles, edges = cut(h.tolist(), frame, size)
        if min(areas) <= 0 or any(-1 in e for e in edges):
            return None
        miss = abs(areas - goal).max()
        if best and miss >= best[0] / 2 and best[0] < 1e-11:
            return best[1:]
        if not best or miss < best[0]:
            best = miss, h, middles, edges
        J = n @ n.T  # takes the three translations, which change no area, out of the kernel
        for i, sides in enumerate(edges):
            for j, l in sides.items():
                s = sqrt(1 - C[i][j] ** 2)
                J[i, j] += l / s
                J[i, i] -= l * C[i][j] / s
        h = h + np.linalg.solve(J, goal - areas)
    return best[1:] if best[0] < 1e-11 else None


def solid(A, guess=None):
    """Volume, centroids of the faces from the centre of mass of the solid, distances from the origin, and edges."""
    A = np.asarray(A, float)
    a = np.linalg.norm(A, axis=1)
    n = A / a[:, None]
    frame = frames(n)
    found = newton(a, guess, n, frame, 100.0) if guess is not None else None
    if not found:
        h = np.ones(len(a))
        start = cut(h.tolist(), frame, 1e4)[0]
        h, start, done, step = h * sqrt(a.sum() / start.sum()), start * a.sum() / start.sum(), 0.0, 0.5
        while done < 1:
            to = min(1.0, done + step)
            found = newton(start + to * (a - start), h, n, frame, 1e3)
            if found:
                done, h, step = to, found[0], 2 * step
            else:
                step /= 2
                assert step > 1e-9, 'no solid'
    h, middles, edges = found
    V = h @ a / 3
    c = h[:, None] * n + middles[:, :1] * frame[0] + middles[:, 1:] * frame[1]
    return V, c - (h * a) @ c / (4 * V), h, edges


def count(edges, tiny=1e-7):
    """Edges and vertices; an edge shorter than this has shrunk to a point."""
    E = sum(l > tiny for sides in edges for l in sides.values()) // 2
    return E, E - len(edges) + 2


def volume_of_hull(A):
    """The same volume by other people's programs: the planes of the solid go to scipy (qhull)."""
    V, _, h, _ = solid(A)
    n = A / np.linalg.norm(A, axis=1)[:, None]
    middle = np.linalg.lstsq(n, h, rcond=None)[0]
    return ConvexHull(HalfspaceIntersection(np.c_[n, -h], middle).intersections).volume


# Area vectors

def closed(directions, areas):
    """The directions, bent a little so that the vectors with these areas close; to the last digit."""
    n = [[mpf(float(x)) for x in row] for row in directions]
    a = [mpf(float(x)) for x in areas]
    for _ in range(400):
        gap = [sum(w * row[k] for w, row in zip(a, n)) / sum(a) for k in range(3)]
        n = [[x - g for x, g in zip(row, gap)] for row in n]
        n = [[x / mp.sqrt(sum(y * y for y in row)) for x in row] for row in n]
    return np.array([[float(w * x) for x in row] for w, row in zip(a, n)])


def chance(seed, areas):
    return closed(np.random.default_rng(seed).normal(size=(len(areas), 3)), areas)


def chain(p, q, areas):
    """Area vectors from the lengths p of A1 + A2, A1 + A2 + A3, ... and the angles q at these (1212.1930, section II)."""
    p, q = np.moveaxis(np.asarray(p, float), -1, 0), np.moveaxis(np.asarray(q, float), -1, 0)
    cross = lambda a, b: np.cross(a, b)
    unit = lambda a: a / np.linalg.norm(a, axis=-1)[..., None]
    z = (p[0] ** 2 + areas[0] ** 2 - areas[1] ** 2) / (2 * p[0])
    A = [np.stack([np.sqrt(areas[0] ** 2 - z * z), 0 * z, z], -1)]
    way = np.stack([0 * z, 0 * z, p[0]], -1)
    A.append(way - A[0])
    m = unit(cross(A[0], way))
    for k in range(1, len(p) + 1):
        long = p[k] if k < len(p) else areas[k + 2] + 0 * z
        e = unit(way)
        along = (long ** 2 - p[k - 1] ** 2 - areas[k + 1] ** 2) / (2 * p[k - 1])
        m = np.cos(q[k - 1])[..., None] * m + np.sin(q[k - 1])[..., None] * cross(e, m)
        A.append(along[..., None] * e + np.sqrt(areas[k + 1] ** 2 - along ** 2)[..., None] * cross(m, e))
        way = way + A[-1]
    return np.stack(A + [-way], -2)


def regular(kind):
    g = (1 + sqrt(5)) / 2
    n = {'cube': [s * np.eye(3)[k] for k in range(3) for s in (1, -1)],
         'octahedron': [(x, y, z) for x in (1, -1) for y in (1, -1) for z in (1, -1)],
         'dodecahedron': [np.roll((0, s, t * g), k) for k in range(3) for s in (1, -1) for t in (1, -1)],
         'tetrahedron': [(1, 1, 1), (1, -1, -1), (-1, 1, -1), (-1, -1, 1)],
         'prism': [(0, 0, 1), (0, 0, -1)] + [(np.cos(x), np.sin(x), 0) for x in (0, 2 * np.pi / 3, 4 * np.pi / 3)],
         'pyramid': [(0, 0, -4), (sqrt(15), 0, 1), (-sqrt(15), 0, 1), (0, sqrt(15), 1), (0, -sqrt(15), 1)]}[kind]
    n = np.array(n, float)
    return closed(n / np.linalg.norm(n, axis=1)[:, None], np.ones(len(n)))


# The parts of the file

def solids():
    cases = [('four equal faces', chance(3, [1] * 4)), ('four faces', chance(5, [1, 1.5, 0.75, 1.25])),
             ('five equal faces', chance(1, [1] * 5)), ('five faces', chance(8, [1, 1.5, 0.75, 1.25, 0.5])),
             ('cube', regular('cube')), ('six equal faces', chance(2, [1] * 6)),
             ('six faces', chance(4, [1, 1.5, 0.75, 1.25, 0.5, 2])), ('seven faces', chance(6, [1, 1.5, 0.75, 1.25, 0.5, 2, 1])),
             ('octahedron', regular('octahedron')), ('eight equal faces', chance(7, [1] * 8)),
             ('ten faces', chance(9, [1, 1.5, 0.75, 1.25, 0.5, 2, 1, 0.8, 1.2, 0.6])),
             ('dodecahedron', regular('dodecahedron')), ('twelve equal faces', chance(11, [1] * 12)),
             ('twelve faces', chance(12, [1, 1.5, 0.75, 1.25, 0.5, 2, 1, 0.8, 1.2, 0.6, 1.1, 0.9]))]
    out = []
    for name, A in cases:
        V, c, _, edges = solid(A)
        E, F = count(edges)
        assert abs(volume_of_hull(A) / V - 1) < 1e-11, name
        out.append(dict(name=name, N=len(A), A=A.tolist(), gap=float(abs(A.sum(axis=0)).max()), volume=V, edges=E, vertices=F,
                        shortest=min(l for s in edges for l in s.values() if l > 1e-7),
                        centroids_from_centre_of_mass_of_solid=c.tolist()))
    return out


def sign():
    """Finite differences of V against (1/2) sum c_i . dA_i; and how the products A_i . A_j change, by the bracket alone."""
    A = chance(4, [1, 1.5, 0.75, 1.25, 0.5, 2])
    N, d = len(A), 1e-4
    _, c, _, _ = solid(A)

    def slope(way):
        V = [solid(A + k * d * way)[0] for k in (-2, -1, 1, 2)]
        return (V[0] - 8 * V[1] + 8 * V[2] - V[3]) / (12 * d)

    # V as a function of the first N - 1 vectors, which are free: the last one closes the sum and has no derivative.
    G = np.zeros((N, 3))
    for i in range(N - 1):
        for k in range(3):
            way = np.zeros((N, 3))
            way[i, k], way[-1, k] = 1, -1
            G[i, k] = slope(way)
    products = lambda rate: (lambda M: M + M.T)(rate @ A.T)
    bracket = products(np.cross(G, A))  # {A^a, V} = eps^abc (dV/dA^b) A^c
    plus, minus = products(np.cross(c, A) / 2), products(np.cross(A, c) / 2)
    return dict(rule='dA_i/dt = {A_i, V} = (1/2) c_i x A_i for {A^a, A^b} = + eps^abc A^c; c_i from the centre of mass of the solid: '
                     'another origin adds a rotation of all vectors, so that only their products A_i . A_j are free of this choice',
                gradient_error=float(abs(G - (c - c[-1]) / 2).max()), error_of_half_c_x_A=float(abs(bracket - plus).max()),
                error_of_half_A_x_c=float(abs(bracket - minus).max()), largest_rate=float(abs(bracket).max()))


def flow(A, times, way=1, tight=1e-15):
    """The vectors at these times. way = -1: backwards, or for the bracket of the other sign.
    Where an edge shrinks to nothing and another one opens, V has a jump in its third derivatives (1211.7311, appendix C):
    the integration ends there and starts again."""
    memory = [None]

    def rate(_, y):
        B = y.reshape(-1, 3)
        _, c, memory[0], _ = solid(B, memory[0])
        return way * np.cross(c, B).ravel() / 2

    how = dict(rtol=max(tight, 2.3e-14), atol=tight)
    go = lambda t, y, to: solve_ivp(rate, [t, to], y, method='DOP853', **how).y[:, -1] if to > t else y
    sides = lambda y: {(i, j): l for i, s in enumerate(solid(y.reshape(-1, 3), memory[0])[3]) for j, l in s.items() if i < j}

    def left(y, before):
        """The shortest of the edges that were there, or minus the length of the new ones."""
        now = sides(y)
        new = sum(l for e, l in now.items() if e not in before and l > 1e-10)
        return -new if new else min(now.get(e, 0) for e in before)

    y, t, out, flips = A.ravel(), 0.0, [], 0
    for end in times:
        while t < end:
            before = [e for e, l in sides(go(t, y, t + 1e-6)).items() if l > 1e-10]
            solver = DOP853(rate, t, y, end, max_step=0.1, **how)
            while solver.status == 'running':
                t, y = solver.t, solver.y
                solver.step()
                if left(solver.y, before) < 0:
                    to = brentq(lambda x: left(go(t, y, x), before), t, solver.t, xtol=1e-14, rtol=1e-14)
                    t, y = to, go(t, y, to)
                    flips += 1
                    break
            else:
                t, y = end, solver.y
        out.append((y.reshape(-1, 3), flips))
    return out


def motion():
    out = []
    for name, A in [('four equal faces', chance(3, [1] * 4)), ('five equal faces', chance(1, [1] * 5)),
                    ('six faces', chance(4, [1, 1.5, 0.75, 1.25, 0.5, 2])), ('eight equal faces', chance(7, [1] * 8))]:
        times = [1, 2, 5, 10]
        ways = {}
        kick = 1e-8 * np.cross(np.random.default_rng(0).normal(size=A.shape), A)
        for key, way in (('after', 1), ('before', -1)):
            fine, rough, other = flow(A, times, way), flow(A, times, way, 1e-13), flow(A + kick - kick.mean(axis=0), times, way, 1e-13)
            ways[key] = [dict(t=way * t, A=B.tolist(), volume=solid(B)[0], flips=flips, error=float(abs(B - C).max()),
                              growth=float(np.linalg.norm(D - C) / np.linalg.norm(kick - kick.mean(axis=0))))
                         for t, (B, flips), (C, _), (D, _) in zip(times, fine, rough, other)]
        out.append(dict(name=name, N=len(A), start=A.tolist(), volume=solid(A)[0], **ways))
    return out


def triple(A, i, j, k):
    return float(np.linalg.det(A[[i, j, k]]))


def haggard(A):
    """Haggard's volume of a pentahedron for the one labelling that can be built: (upper, lower) triangle and the sides.
    a A_1 + b A_2 + c A_3 + A_lower = 0 with a, b, c > 1, and the upper plane must cut all three edges at the tip."""
    found = []
    for upper, lower in permutations(range(5), 2):
        i, j, k = (x for x in range(5) if x not in (upper, lower))
        W = triple(A, i, j, k)
        a, b, c = -triple(A, j, k, lower) / W, triple(A, i, k, lower) / W, -triple(A, i, j, lower) / W
        if min(a, b, c) <= 1:
            continue
        low, middle, high = sorted((a, b, c))
        if low < high * middle / (high + middle - 1) - 1e-9:
            continue
        V = sqrt(2) / 3 * (sqrt(a * b * c) - sqrt((a - 1) * (b - 1) * (c - 1))) * sqrt(abs(W))
        found.append(dict(upper=upper + 1, lower=lower + 1, sides=[i + 1, j + 1, k + 1], alpha_beta_gamma=[a, b, c], W=W, volume=V))
    return found


def pentahedra():
    out = []
    for seed, areas in ((21, [1, 1.5, 0.75, 1.25, 0.5]), (22, [1] * 5), (23, [0.7, 1.1, 1.6, 0.9, 1.3]), (24, [2, 1, 1, 0.5, 1]),
                        (25, [0.4, 1, 1.4, 1.2, 0.8])):
        A = chance(seed, areas)
        V, _, _, edges = solid(A)
        law, = haggard(A)
        triangles = [i + 1 for i, s in enumerate(edges) if len([l for l in s.values() if l > 1e-7]) == 3]
        assert sorted((law['upper'], law['lower'])) == triangles
        out.append(dict(A=A.tolist(), volume=V, triangles=triangles, formula=law, difference=law['volume'] - V))
    return dict(rule='Eq. 3 as printed is for upper = 5, lower = 4, sides 1, 2, 3. Of the 20 pairs (upper, lower) the right one has '
                     'alpha, beta, gamma > 1 and, for the smallest of them, gamma >= alpha beta / (alpha + beta - 1); '
                     'W_123 by its absolute value, as its sign is only the order of the sides.', cases=out)


def known():
    out = {}
    for kind, V in (('tetrahedron', 2 * sqrt(2) / 3 ** 1.75), ('prism', 3 ** 0.25 / 2), ('pyramid', sqrt(15) / 6)):
        A = regular(kind)
        mine, _, _, edges = solid(A)
        out[kind] = dict(A=A.tolist(), exact=V, volume=mine, edges=count(edges)[0], vertices=count(edges)[1])
    # 1212.1930, section III: z = (q1, q2, p1, p2) = (0.3, 0.4, 0.9, 0.91), and the normals that are printed there.
    A = chain([0.9, 0.91], [0.3, 0.4], [1] * 5)
    printed = np.array([[0, 0, -1], [0, 0.803, 0.595], [0.249, -0.114, 0.961], [0.301, -0.921, 0.244], [-0.550, 0.232, -0.801]])
    B = closed(printed / np.linalg.norm(printed, axis=1)[:, None], [1] * 5)
    out['point'] = dict(q=[0.3, 0.4], p=[0.9, 0.91], A=A.tolist(), volume=solid(A)[0], paper=0.396621,
                        printed_normals=printed.tolist(), volume_of_printed_normals=solid(B)[0],
                        p2_of_printed_normals=float(np.linalg.norm(B[3] + B[4])))
    return out


def swing():
    """Four faces of area 1: with x = |A1 + A2|^2, (V dx/dt)^2 = (x (4 - x)^2 - 324 V^4) x / 324, from Q = V^2 of the paper.
    The period of the shape is T = 2 V * 9 * 2 int dx / sqrt(P) between the two middle roots of P, or 2 V * 18 g K(m)."""
    largest = 2 * sqrt(2) / 3 ** 1.75
    out = []
    for V in (0.1, 0.2, 0.3, 0.35, 0.4):
        v = mpf(V)
        r1, (r2, r3, r4) = mpf(0), sorted(mp.re(r) for r in mp.polyroots([1, -8, 16, -324 * v ** 4], maxsteps=200, extraprec=100))
        # x = middle - half cos(s) takes away the roots at both ends.
        middle, half = (r2 + r3) / 2, (r3 - r2) / 2
        x = lambda s: middle - half * mp.cos(s)
        T = 2 * v * 18 * mp.quad(lambda s: 1 / mp.sqrt((x(s) - r1) * (r4 - x(s))), mp.linspace(0, mp.pi, 5))
        g, m = 2 / mp.sqrt((r4 - r2) * (r3 - r1)), (r3 - r2) * (r4 - r1) / ((r4 - r2) * (r3 - r1))
        assert abs(T - 2 * v * 18 * g * ellipk(m)) < 1e-20
        # By the motion itself: start in the middle of the swing; what is missing after T, over the speed there.
        p = 2 / sqrt(3)
        A = chain([p], [np.arcsin(18 * V * V / (p * (4 - p * p)))], [1] * 4)
        product = lambda A: float(A[0] @ A[1])
        speed = (lambda c: float((np.cross(c[0], A[0]) @ A[1] + np.cross(c[1], A[1]) @ A[0]) / 2))(solid(A)[1])
        late = (product(flow(A, [float(T)])[0][0]) - product(A)) / speed
        out.append(dict(V=V, period=float(T), by_motion=float(T) - late, period_for_V2_as_hamiltonian=float(T / (2 * v)),
                        x=[float(r2), float(r3)], start=A.tolist()))
    return dict(orbits=out, largest_volume=largest, period_at_largest_volume=2 * largest * 3 ** 2.5 * np.pi / 2,
                no_such_solid=[V for V in (0.45, 0.6) if V > largest])


# Chaos: many pentahedra at once, with Haggard's formula

LABELS = np.array([[x for x in range(5) if x not in (u, l)] + [u, l] for u, l in permutations(range(5), 2)]).T


def pentagrad(A):
    """V and dV/dA of a batch, for five free vectors. Eq. 3 times W / W, which is then regular where the sides are parallel:
    with w = |W_ijk| and a, b, c = w alpha, w beta, w gamma it is V = sqrt(2)/3 N / D, where
    N = ab + bc + ca - w (a + b + c) + w^2 and D = sqrt(abc) + sqrt((a - w)(b - w)(c - w))."""
    X = np.cross(A[:, :, None], A[:, None])  # X[:, i, j] = A_i x A_j
    W = np.einsum('bijx,bkx->bijk', X, A)
    i, j, k, u, l = LABELS
    w, a, b, c = W[:, i, j, k], -W[:, j, k, l], W[:, i, k, l], -W[:, i, j, l]
    s = np.where(w == 0, np.sign(a), np.sign(w))
    w, a, b, c = s * w, s * a, s * b, s * c
    p, q, r = a - w, b - w, c - w
    # All greater than 1, and each edge at the tip longer than what is cut off: true for one of the twenty labels.
    fit = np.min([p, q, r, a * b * r - p * q * c, b * c * p - q * r * a, c * a * q - r * p * b], axis=0).argmax(axis=1)
    b0 = np.arange(len(A))
    w, a, b, c, p, q, r, s = (x[b0, fit] for x in (w, a, b, c, p, q, r, s))
    i, j, k, u, l = LABELS[:, fit]
    N, big, small = a * b + b * c + c * a - w * (a + b + c) + w * w, np.sqrt(a * b * c), np.sqrt(np.maximum(p * q * r, 0))
    D = big + small
    over = lambda x, y, z: np.sqrt(np.maximum(y * z, 0) / np.maximum(x, 1e-300)) / 2
    bent = over(p, q, r), over(q, r, p), over(r, p, q)
    straight = over(a, b, c), over(b, c, a), over(c, a, b)
    # dV by a, b, c and w, and then each of these by the three vectors of which it is the product.
    to = [(n - N * (x + y) / D) / D for n, x, y in zip((b + c - w, c + a - w, a + b - w), straight, bent)]
    to.append((2 * w - a - b - c + N * sum(bent) / D) / D)
    G = np.zeros_like(A)
    for f, (x, y, z) in zip((-to[0], to[1], -to[2], to[3]), ((j, k, l), (i, k, l), (i, j, l), (i, j, k))):
        f = (sqrt(2) / 3 * s * f)[:, None]
        G[b0, x] += f * X[b0, y, z]
        G[b0, y] += f * X[b0, z, x]
        G[b0, z] += f * X[b0, x, y]
    return sqrt(2) / 3 * N / D, G


def run(A, T, dt):
    """Runge and Kutta, order 4."""
    rate = lambda A: np.cross(pentagrad(A)[1], A)
    for _ in range(round(T / dt)):
        a = rate(A)
        b = rate(A + dt / 2 * a)
        c = rate(A + dt / 2 * b)
        A = A + dt / 6 * (a + 2 * b + 2 * c + rate(A + dt * c))
    return A


FIGURE = {  # heights in the drawing at t = 40, 80, 100: the mean, the lower and the upper end of the bar; the broken line
    0.35: ([(347.90, 334.69, 359.19), (355.44, 340.30, 368.12), (360.88, 342.66, 375.65)], 364.33),
    0.45: ([(320.13, 314.30, 325.55), (319.41, 313.72, 324.72), (319.64, 313.87, 325.02)], 352.28),
    0.55: ([(302.83, 295.04, 309.92), (278.50, 272.22, 284.31), (277.88, 272.17, 283.20)], 316.58),
    0.65: ([(148.56, 141.37, 155.14), (131.05, 123.15, 138.23), (132.64, 125.64, 139.07)], 140.59)}


def parting(each=40, dt=0.02, gap=1e-7):
    dice = np.random.default_rng(5)
    # Even in the phase space: p1, p2 where the triangles close, and any angles.
    p, q = dice.uniform(0, 2, (400000, 2)), dice.uniform(0, 2 * np.pi, (400000, 2))
    keep = (abs(p[:, 0] - p[:, 1]) < 1) & (p.sum(axis=1) > 1)
    A = chain(p[keep], q[keep], [1] * 5)
    V = pentagrad(A)[0]
    A = np.concatenate([A[np.nonzero(abs(V - v) < 0.002)[0][:each]] for v in FIGURE])
    kick = dice.normal(size=A.shape)
    kick -= np.einsum('bix,bix->bi', kick, A)[..., None] * A  # the areas stay
    B = A + gap * kick / np.linalg.norm(kick, axis=(1, 2))[:, None, None]
    first, total, at = pentagrad(A)[0], np.zeros(len(A)), {}
    probe = A[:: each].copy()
    for t in range(1, 101):
        both = run(np.concatenate([A, B]), 1, dt)
        A, B = both[:len(A)], both[len(A):]
        d = np.linalg.norm(B - A, axis=(1, 2))
        total += np.log(d / gap)
        B = A + (B - A) * (gap / d)[:, None, None]
        if t in (40, 60, 80, 100):
            at[t] = total / t
        if t == 5:
            check = max(float(abs(x @ x.T - y @ y.T).max()) for x, y in zip(A[:: each], (flow(P, [5])[0][0] for P in probe)))
    read = lambda y: 10 ** ((y - 86.4) / 180 - 2)
    out = []
    for k, (v, (marks, line)) in enumerate(FIGURE.items()):
        mine = slice(k * each, (k + 1) * each)
        out.append(dict(V=v, orbits=each, mean={t: float(x[mine].mean()) for t, x in at.items()},
                        spread={t: float(x[mine].std(ddof=1)) for t, x in at.items()},
                        error_of_mean={t: float(x[mine].std(ddof=1) / sqrt(each)) for t, x in at.items()},
                        paper={t: dict(zip(('mean', 'low', 'high'), map(read, m))) for t, m in zip((40, 80, 100), marks)},
                        paper_local=read(line)))
    return dict(levels=out, volume_error=float(abs(pentagrad(A)[0] - first).max()), error_against_solid_at_5=check)


PARTS = dict(sign=sign, solids=solids, motion=motion, pentahedron=pentahedra, known=known, swing=swing, parting=parting)

if __name__ == '__main__':
    # All parts, or those that are named: python3 oracles/grain.py solids swing
    file = Path(__file__).with_suffix('.json')
    found = {name: PARTS[name]() for name in sys.argv[1:] or PARTS}
    earlier = json.loads(file.read_text()) if file.exists() else {}
    file.write_text(json.dumps({k: {**earlier, **found}[k] for k in PARTS if k in {**earlier, **found}}, indent=1) + '\n')
    print(json.dumps(found))
