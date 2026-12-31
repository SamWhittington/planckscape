"""The quantum tetrahedron and its 6j symbols, for src/recoupling.

Every number is computed from its definition in the literature, by the slowest and plainest way, and
never from our closed forms. Spins are given twice as large, as whole numbers. Writes node.json:
python3 oracles/node.py (numpy, scipy and mpmath; about a minute)
"""
import json
from fractions import Fraction
from math import acos, comb, cos, factorial, pi, sin, sqrt
from pathlib import Path

import mpmath as mp
import numpy as np
from scipy.linalg import null_space
from scipy.sparse import coo_matrix

mp.mp.dps = 40


def volumes(js):
    """Eigenvalues of (sqrt 2 / 3) sqrt |eps_ijk J1^i J2^j J3^k| on four spins that add up to nothing.

    Bianchi and Haggard, 1102.5439, eq. 13, as it stands: on the states of J1 x J2 x J3 x J4 with
    total m = 0, of which those that the raising operator destroys have total spin 0.
    """
    a, b, c, d = js
    states = [(p, q, r, -p - q - r) for p in range(-a, a + 1, 2) for q in range(-b, b + 1, 2) for r in range(-c, c + 1, 2) if abs(p + q + r) <= d]
    place = {s: i for i, s in enumerate(states)}
    up = lambda j, m: sqrt((j - m) * (j + m + 2)) / 2  # <m + 1| J+ |m>
    # Raising the total m from 0: its kernel is the space of invariants.
    raised, rows, cols, values = {}, [], [], []
    for s, i in place.items():
        for k in range(4):
            if s[k] < js[k]:
                t = s[:k] + (s[k] + 2,) + s[k + 1 :]
                rows.append(raised.setdefault(t, len(raised)))
                cols.append(i)
                values.append(up(js[k], s[k]))
    N = null_space(coo_matrix((values, (rows, cols)), shape=(len(raised), len(states))).toarray(), rcond=1e-10)
    # The triple product, by raising and lowering operators: (i/2) sum over cyclic (x, y, z) of Jz_x (J+_y J-_z - J-_y J+_z).
    Q = np.zeros((len(states), N.shape[1]), complex)
    for s, i in place.items():
        for x, y, z in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            for sign in (1, -1):
                t = list(s)
                t[y] += 2 * sign
                t[z] -= 2 * sign
                if abs(t[y]) > js[y] or abs(t[z]) > js[z]:
                    continue
                f = up(js[y], s[y] if sign > 0 else t[y]) * up(js[z], t[z] if sign > 0 else s[z])
                Q[place[tuple(t)]] += sign * 0.5j * s[x] / 2 * f * N[i]
    found = np.linalg.eigvalsh(N.conj().T @ Q)
    return sorted((sqrt(2) / 3 * sqrt(abs(q)) for q in found), reverse=True)


class Level:
    """6j symbols of U_q(su2) at q = exp(i pi / r): Racah's sum with quantum numbers, as in Taylor and
    Woodward, math/0305113, section 1; r = None is the classical symbol."""

    def __init__(self, r):
        self.r = r
        number = (lambda n: mp.mpf(n)) if r is None else (lambda n: mp.sin(mp.pi * n / r) / mp.sin(mp.pi / r))
        self.number = number
        self.f = [mp.mpf(1)]
        for n in range(1, r or 400):
            self.f.append(self.f[-1] * number(n))

    def fits(self, a, b, c):
        return (a + b + c) % 2 == 0 and abs(a - b) <= c <= a + b and (self.r is None or a + b + c <= 2 * self.r - 4)

    def sixj(self, a, b, c, d, e, g):
        f, triads = self.f, [(a, b, c), (a, e, g), (d, b, g), (d, e, c)]
        if not all(self.fits(*t) for t in triads):
            return mp.mpf(0)
        T, Q = [sum(t) // 2 for t in triads], [(a + b + d + e) // 2, (b + c + e + g) // 2, (c + a + g + d) // 2]
        total = mp.mpf(0)
        for t in range(max(T), min(Q) + 1):
            if self.r and t + 1 >= self.r:
                break  # [r] = 0
            total += (-1) ** t * f[t + 1] / mp.fprod([f[t - x] for x in T] + [f[x - t] for x in Q])
        for x, y, z in triads:
            total *= mp.sqrt(f[(x + y - z) // 2] * f[(x - y + z) // 2] * f[(-x + y + z) // 2] / f[(x + y + z) // 2 + 1])
        return total

    def channel(self, a, b, c, d):
        return [k for k in range(0, a + b + 1) if self.fits(a, b, k) and self.fits(c, d, k)]

    def heights(self, a, b, c, d):
        """A quarter of i times the commutator of the squares of J1 + J2 and J2 + J3, whose eigenvalues
        (as loops around two punctures, divided by the size of a small curvature) are 2 - 2 cos(2 pi (k + 1/2) / r)."""
        ks, ls = self.channel(a, b, c, d), self.channel(a, d, c, b)
        e = 2 * mp.pi / self.r
        loop = lambda k: (2 - 2 * mp.cos(e * (k + 1) / 2)) / e**2
        U = mp.matrix(len(ks), len(ls))
        for i, k in enumerate(ks):
            for j, l in enumerate(ls):
                U[i, j] = mp.sqrt(self.number(k + 1) * self.number(l + 1)) * self.sixj(a, b, k, c, d, l)
        X, Y = mp.diag([loop(k) for k in ks]), U * mp.diag([loop(l) for l in ls]) * U.T
        # The commutator of loops is divided by its own quantum of action, sin(e/2) for e/2.
        C = (X * Y - Y * X) * (e / 2 / mp.sin(e / 2)) / 4
        return [float(q) for q in sorted((mp.re(x) for x in mp.eighe(1j * C, eigvals_only=True)), reverse=True)]


def clebsch(j1, m1, j2, m2, J, M):
    """<j1 m1 j2 m2 | J M> by Racah's formula, in whole numbers up to the last root."""
    if m1 + m2 != M or not abs(j1 - j2) <= J <= j1 + j2 or (j1 + j2 + J) % 2:
        return 0.0
    f = lambda n: factorial(n // 2)
    head = Fraction((J + 1) * f(J + j1 - j2) * f(J - j1 + j2) * f(j1 + j2 - J), f(j1 + j2 + J + 2))
    head *= f(J + M) * f(J - M) * f(j1 - m1) * f(j1 + m1) * f(j2 - m2) * f(j2 + m2)
    total = Fraction(0)
    for k in range(0, j1 + j2 - J + 1, 2):
        parts = (k, j1 + j2 - J - k, j1 - m1 - k, j2 + m2 - k, J - j2 + m1 + k, J - j1 - m2 + k)
        if min(parts) >= 0:
            total += Fraction((-1) ** (k // 2), int(np.prod([f(x) for x in parts], dtype=object)))
    return float(total) * sqrt(head)


def coherent(js, normals):
    """Parts, in the basis of J1 + J2, of the invariant part of four spins each pointing along its normal
    (Livine and Speziale, 0705.0674): how likely each k is."""

    def pointing(j, n):  # amplitudes for m = -j ... j
        th, ph = acos(max(-1, min(1, n[2]))), np.arctan2(n[1], n[0])
        return [sqrt(comb(j, i)) * cos(th / 2) ** i * (sin(th / 2) * np.exp(1j * ph)) ** (j - i) for i in range(j + 1)]

    a, b, c, d = js
    A, B, C, D = (pointing(j, n) for j, n in zip(js, normals))
    out = []
    for k in Level(None).channel(*js):
        total = 0
        for M in range(-k, k + 1, 2):
            left = sum(clebsch(a, m, b, M - m, k, M) * A[(a + m) // 2] * B[(b + M - m) // 2] for m in range(-a, a + 1, 2) if abs(M - m) <= b)
            right = sum(clebsch(c, m, d, -M - m, k, -M) * C[(c + m) // 2] * D[(d - M - m) // 2] for m in range(-c, c + 1, 2) if abs(M + m) <= d)
            total += (-1) ** ((k - M) // 2) / sqrt(k + 1) * left * right
        out.append(total)
    out = np.array(out)
    return out / np.linalg.norm(out)


def frame(js, p, turn):
    """Four vectors of lengths j + 1/2 that close; A1 + A2 has the length p, and A1 (A2 x A3) the sign of sin(turn)."""
    a, b, c, d = ((j + 1) / 2 for j in js)
    z, w = (p * p + a * a - b * b) / (2 * p), (p * p + d * d - c * c) / (2 * p)
    x, y = sqrt(a * a - z * z), sqrt(d * d - w * w)
    A = [np.array([x, 0, z]), np.array([-x, 0, p - z]), None, np.array([-y * cos(turn), y * sin(turn), -w])]
    A[2] = -(A[0] + A[1] + A[3])
    return A


def sphere(rng):
    """Four points on the 3-sphere: the squared chords of the sides 01, 12, 23, 30 and diagonals 02, 13 of
    their quadrilateral, times 1/e, and the determinant of their products over e^3, for a random e."""
    v = rng.normal(size=(4, 4))
    v /= np.linalg.norm(v, axis=1)[:, None]
    e = rng.uniform(0.2, 2)
    side = lambda i, j: float(np.sum((v[i] - v[j]) ** 2) / e)
    return [e, [side(0, 1), side(1, 2), side(2, 3), side(3, 0)], side(0, 2), side(1, 3), float(np.linalg.det(v @ v.T) / e**3)]


def main():
    rng = np.random.default_rng(4)
    out = {"volumes": [[js, volumes(js)] for js in ([1, 1, 1, 1], [1, 1, 2, 2], [1, 2, 2, 3], [2, 2, 2, 2], [1, 2, 3, 4], [2, 2, 2, 4], [4, 5, 6, 7], [12, 12, 12, 14])]}
    symbols = []
    for r, js in ((None, (12, 12, 12, 14)), (None, (9, 14, 17, 12)), (None, (4, 4, 7, 7)), (None, (60, 70, 80, 50)), (30, (12, 12, 12, 14)), (62, (18, 14, 30, 28)), (240, (60, 68, 72, 52)), (3000, (12, 12, 12, 14))):
        level = Level(r)
        ks, ls = level.channel(*js), level.channel(js[0], js[3], js[2], js[1])
        for _ in range(12):
            k, l = int(rng.choice(ks)), int(rng.choice(ls))
            symbols.append([r, js, k, l, float(level.sixj(js[0], js[1], k, js[2], js[3], l) * mp.sqrt(level.number(k + 1) * level.number(l + 1)))])
    out["symbols"] = symbols
    out["heights"] = [[r, js, Level(r).heights(*js)] for r, js in ((30, (12, 12, 12, 14)), (45, (12, 12, 12, 14)), (19, (5, 8, 7, 4)))]
    states = []
    for js, p, turn in (((5, 7, 8, 6), 4.1, 0.9), ((5, 7, 8, 6), 6.0, -2.2), ((8, 3, 4, 7), 4.4, 1.7), ((12, 12, 12, 14), 8.0, 1.2)):
        A = frame(js, p, turn)
        height = float(A[0] @ np.cross(A[1], A[2]))
        c = coherent(js, [v / np.linalg.norm(v) for v in A])
        other = frame(js, p * 1.1, turn + 0.4)
        overlap = abs(np.vdot(c, coherent(js, [v / np.linalg.norm(v) for v in other]))) ** 2
        states.append([js, p, turn, height, [float(abs(x) ** 2) for x in c], float(overlap)])
    out["states"] = states
    out["sphere"] = [sphere(rng) for _ in range(40)]
    Path(__file__).with_suffix(".json").write_text(json.dumps(out) + "\n")
    print({k: len(v) for k, v in out.items()})
    print([round(v, 6) for v in out["volumes"][-1][1]])


if __name__ == "__main__":
    main()
