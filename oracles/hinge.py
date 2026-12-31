"""4-simplices glued round one triangle in SU(2) BF theory, for src/views/hinge/kernel.ts.

The hidden spin b of the shared triangle is summed over: Z = sum_b a(b). Here a(b) is found without any 6j
symbol. Round the hinge run three spins j, those of the triangles that the outer tetrahedra share with the
inner ones; one 4-simplex maps V_j x V_j x V_j to itself by a matrix T that commutes with rotations, and so
    Z = Tr T^n = sum_b (2 b + 1) Tr (T_b)^n,       Tr (T_b)^n = Tr_{m = b} T^n - Tr_{m = b + 1} T^n,
where T_b acts on the copies of the spin b, and Tr_m runs over the states with angular momentum m along z.
T is contracted from the coherent tetrahedra of the boundary (Livine and Speziale, 0705.0674) as in
Barrett, Fairbairn and Hellmann 0912.4907; the set-up is that of Dona and Kogios 2611.38304.

Also amplitudes of one regular 4-simplex, by plain contraction, and formula (44) of 1708.01727 for them.
Writes hinge.json: python3 oracles/hinge.py
"""
import json
import math
from fractions import Fraction
from functools import lru_cache
from pathlib import Path

import numpy as np

fact = math.factorial


@lru_cache(None)
def w3j(a, b, c, al, be, ga):
    """Wigner's 3jm symbol by Racah's formula in whole numbers; all arguments are doubled."""
    if al + be + ga or abs(al) > a or abs(be) > b or abs(ga) > c:
        return 0.0
    t1, t2, t3, t4, t5 = (b - al - c) // 2, (a + be - c) // 2, (a + b - c) // 2, (a - al) // 2, (b + be) // 2
    s = sum(Fraction((-1) ** t, fact(t) * fact(t - t1) * fact(t - t2) * fact(t3 - t) * fact(t4 - t) * fact(t5 - t))
            for t in range(max(0, t1, t2), min(t3, t4, t5) + 1))
    f = (a + b - c, a - b + c, b + c - a, a + al, a - al, b + be, b - be, c + ga, c - ga)
    square = s * s * math.prod(fact(x // 2) for x in f) / fact((a + b + c) // 2 + 1)
    return (-1) ** ((a - b - ga) // 2) * math.copysign(math.sqrt(square), s)


@lru_cache(None)
def cube(a, b, c):
    return np.array([[[w3j(a, b, c, x, y, z) for z in range(-c, c + 1, 2)] for y in range(-b, b + 1, 2)]
                     for x in range(-a, a + 1, 2)])


def signs(j):
    """(-1)^(j - m), for m from -j to j."""
    return np.array([(-1.0) ** ((j - m) // 2) for m in range(-j, j + 1, 2)])


def coherent(j, n):
    th, ph = math.acos(max(-1, min(1, n[2]))), math.atan2(n[1], n[0])
    u, d = math.cos(th / 2), math.sin(th / 2) * complex(math.cos(ph), math.sin(ph))
    return np.array([math.sqrt(math.comb(j, k)) * u ** k * d ** (j - k) for k in range(j + 1)])


def tetrahedron(js, ns):
    """The coherent state of a quantum tetrahedron: four coherent spins, averaged over all rotations."""
    v, out = [coherent(j, n) for j, n in zip(js, ns)], 0
    for i in range(max(abs(js[0] - js[1]), abs(js[2] - js[3])), min(js[0] + js[1], js[2] + js[3]) + 1, 2):
        A, B, s = cube(js[0], js[1], i), cube(i, js[2], js[3]), signs(i)
        c = np.sum(np.einsum("abm,a,b->m", A, v[0], v[1]) * s * np.einsum("mcd,c,d->m", B, v[2], v[3])[::-1])
        out = out + (i + 1) * c * np.einsum("abm,m,mcd->abcd", A, s, B[::-1], optimize=True)
    return out


def turned(t, axis, j):
    """The invariant pairing of two spins j, applied to one leg."""
    shape = [1] * t.ndim
    shape[axis] = -1
    return np.flip(t, axis) * signs(j).reshape(shape)


def simplex(alpha):
    """Vertices of a 4-simplex with the angle alpha at the triangle 0 1 2, and all other areas equal."""
    s2 = math.sin(alpha / 2) ** 2
    x = math.sqrt(4 * s2 / (1 + 4 * s2 / 3))
    h, R = math.sqrt(1 - x * x / 3), x / math.sqrt(3)
    P = [[R * math.cos(2 * math.pi * k / 3), R * math.sin(2 * math.pi * k / 3), 0, 0] for k in range(3)]
    return np.array(P + [[0, 0, h, 0], [0, 0, h * math.cos(alpha), h * math.sin(alpha)]])


def area(P, i, j, k):
    u, v = P[j] - P[i], P[k] - P[i]
    return math.sqrt((u @ u) * (v @ v) - (u @ v) ** 2) / 2


def normals(P):
    """N[a][b]: in the space of tetrahedron a (opposite to vertex a), the outward normal to its face towards b."""
    c, N = P.mean(0), {}
    for a in range(5):
        idx = [i for i in range(5) if i != a]
        n = np.linalg.svd(P[idx[1:]] - P[idx[0]])[2][3]
        n = n if n @ (P[idx[0]] - c) > 0 else -n
        Q = np.linalg.svd(n[None, :])[2][1:]
        if np.linalg.det(np.vstack([n[None, :], Q])) < 0:
            Q[0] *= -1
        X, N[a] = (P[idx] - P[idx].mean(0)) @ Q.T, {}
        for k, b in enumerate(idx):
            t = [X[m] for m in range(4) if m != k]
            v = np.cross(t[1] - t[0], t[2] - t[0])
            N[a][b] = v * np.sign(v @ t[0]) / np.linalg.norm(v)
    return N


def outer(j, N):
    """The three tetrahedra that do not contain the hinge, with the pairing on the lower end of each link."""
    t = []
    for k in range(3):
        o = [m for m in range(3) if m != k]
        t.append(tetrahedron([j] * 4, [N[k][3], N[k][4], N[k][o[0]], N[k][o[1]]]))
    return (turned(turned(turned(t[0], 2, j), 3, j), 1, j), turned(turned(t[1], 3, j), 1, j), turned(t[2], 1, j))


def terms(n, j, delta):
    """a(b) for b = 0 ... 3 j; j is a whole spin."""
    t0, t1, t2 = outer(2 * j, normals(simplex((2 * math.pi - delta) / n)))
    trace, m = np.zeros(3 * j + 2, complex), range(-j, j + 1)
    for M in range(3 * j + 1):
        states = np.array([(a, b, M - a - b) for a in m for b in m if abs(M - a - b) <= j])
        a, b, c = states.T[:, :, None]
        A, B, C = states.T[:, None, :]
        T = np.zeros((len(states), len(states)), complex)
        for x in m:  # angular momentum is conserved at each tetrahedron: y and z follow from x
            y, z = a - A - x, b - B + x
            inside = (abs(y) <= j) & (abs(z) <= j)
            y, z = np.where(inside, y, 0), np.where(inside, z, 0)
            T += inside * t0[a + j, A + j, x + j, y + j] * t1[b + j, B + j, x + j, z + j] * t2[c + j, C + j, y + j, z + j]
        trace[M] = np.trace(np.linalg.matrix_power(T, n))
    return (2 * np.arange(3 * j + 1) + 1) * (trace[:-1] - trace[1:])


def regular(J):
    """|A| of one regular 4-simplex with ten spins J / 2."""
    N = normals(simplex(math.acos(1 / 4)))
    t0, t1, t2 = outer(J, N)
    s, S = tetrahedron([J] * 4, [N[3][k] for k in (0, 1, 2, 4)]), tetrahedron([J] * 4, [N[4][k] for k in (0, 1, 2, 3)])
    for axis in range(3):
        s = turned(s, axis, J)
    s = turned(s, 3, J)
    A = np.einsum("aAxy,abcm->Axybcm", t0, s, optimize=True)
    A = np.einsum("Axybcm,bBxz->AyBzcm", A, t1, optimize=True)
    return abs(np.einsum("AyBzcm,cCyz,ABCm->", A, t2, S, optimize=True))


def saddle(j):
    """Formula (44) of 1708.01727 for the regular 4-simplex."""
    D = (1618200 - 316712j * math.sqrt(15)) / 177147
    action = 10 * j * math.acos(-1 / 4)
    return (2 * math.pi / j) ** 6 * 2 ** 4 / (4 * math.pi) ** 8 * 2 / math.sqrt(abs(D)) * abs(math.cos(action - np.angle(D) / 2))


if __name__ == "__main__":
    rings = []
    for n, j, delta in [(3, 1, 0), (3, 1, 1.3), (4, 2, 0.4), (5, 3, 0.9), (3, 5, 0), (6, 5, 0.5), (3, 8, 1), (4, 10, 0),
                        (3, 10, 0), (3, 10, 0.5), (3, 10, 2), (5, 12, 0), (3, 12, 1.5), (3, 20, 1)]:
        a = terms(n, j, delta)
        phase = a[np.argmax(abs(a))]
        phase /= abs(phase)
        assert np.abs((a / phase).imag).max() < 1e-9 * np.abs(a).max()  # real, up to one phase
        P = simplex((2 * math.pi - delta) / n)
        rings.append(dict(n=n, j=j, delta=delta, size=float(np.abs(a).sum()), terms=(a / phase).real.tolist(),
                          classical=float(j * area(P, 0, 1, 2) / area(P, 0, 1, 3))))
        r = rings[-1]
        print(n, j, delta, "left %.3e" % (abs(a.sum()) / r["size"]), "size %.5e" % r["size"], "classical %.4f" % r["classical"])
    one = [dict(j=J / 2, exact=float(regular(J)), saddle=float(saddle(J / 2))) for J in (1, 2, 3, 4, 6, 8)]
    print(one)
    Path(__file__).with_suffix(".json").write_text(json.dumps(dict(rings=rings, regular=one)))
