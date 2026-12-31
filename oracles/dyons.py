"""Quarter-BPS dyons of the heterotic string on T^6, for src/views/counting (exact whole numbers).

1/Phi_10 is expanded by brute force from the product of Gritsenko and Nikulin (Dabholkar, Murthy and
Zagier, 1208.4074, eq. 5.13), and the same Phi_10 is built a second time as a sum, the additive lift of
eta^18 theta_1^2 (eqs. 5.11 and 5.12): the product of the two series must be one. Nothing here knows the walls:
the count in another tile is the coefficient of the charges as an S-duality brings them there. The
way of the moduli into a black hole is taken from the supergravity solution. Writes dyons.json: python3 oracles/dyons.py
"""
import json
from collections import defaultdict
from math import comb, gcd, isqrt
from pathlib import Path

import numpy as np
from mpmath import eta, expjpi, log, mp, mpc, mpf, pi, sqrt

mp.dps = 30
N = 7  # powers of p and q kept, after the overall 1/(pq)

# Sen, 0708.1270, table in section 5.6: Q^2, P^2, Q.P, d(Q, P), ln d, and the entropy without and with
# its first correction.
SEN_ENTROPY = [
    [2, 2, 0, 50064, 10.82, 6.28, 10.62],
    [4, 4, 0, 32861184, 17.31, 12.57, 16.90],
    [6, 6, 0, 16193130552, 23.51, 18.85, 23.19],
    [6, 6, 1, 11232685725, 23.14, 18.59, 22.88],
    [6, 6, 2, 4173501828, 22.15, 17.77, 21.94],
    [6, 6, 3, 920577636, 20.64, 16.32, 20.41],
    [6, 6, 4, 110910300, 18.52, 14.05, 18.40],
]
# Sen, 1008.4209, table 1: the index in the tile between 0, 1 and infinity, for Q.P = -2, 0, 1, 2, 3, 4.
SEN_TILE = {
    (2, 2): [-209304, 50064, 25353, 648, 327, 0],
    (2, 4): [-2023536, 1127472, 561576, 50064, 8376, -648],
    (4, 4): [-16620544, 32861184, 18458000, 3859456, 561576, 12800],
    (2, 6): [-15493728, 16491600, 8533821, 1127472, 130329, -15600],
    (4, 6): [-53249700, 632078672, 392427528, 110910300, 18458000, 1127472],
    (6, 6): [2857656828, 16193130552, 11232685725, 4173501828, 920577636, 110910300],
}


def times(a, b, most):
    """Product of two Laurent series, as dictionaries of exponents, without powers of q above `most`."""
    out = defaultdict(int)
    for (n, l), u in a.items():
        for (m, k), v in b.items():
            if n + m <= most:
                out[n + m, l + k] += u * v
    return {e: v for e, v in out.items() if v}


def inverse(a, most):
    """1/a for a series in q alone with constant term 1."""
    out = [1] + [0] * most
    for n in range(1, most + 1):
        out[n] = -sum(a.get((k, 0), 0) * out[n - k] for k in range(1, n + 1))
    return {(n, 0): v for n, v in enumerate(out) if v}


def elliptic_genus(most):
    """c(4n - l^2) of 2 phi_{0,1} = 8 sum (theta_i(z)/theta_i(0))^2: 1208.4074, eq. 4.30, in powers of q^(1/2)."""
    top, reach = 2 * most, isqrt(2 * most) + 2
    # In h = q^(1/2): theta_3 = sum h^(n^2) y^n; theta_2 = h^(1/4) y^(1/2) sum h^(n(n+1)) y^n, halved here.
    total = defaultdict(int)
    for sign in (1, -1):
        up = {(n * n, n): sign ** abs(n) for n in range(-reach, reach + 1) if n * n <= top}
        down = defaultdict(int)
        for (e, _), v in up.items():
            down[e, 0] += v
        down = inverse(down, top)
        for e, v in times(times(up, up, top), times(down, down, top), top).items():
            total[e] += 8 * v
    up = {(n * (n + 1), n): 1 for n in range(-reach - 1, reach + 1) if n * (n + 1) <= top}
    down = {(n * (n + 1), 0): 1 for n in range(reach + 1) if n * (n + 1) <= top}
    down = inverse(down, top)
    for (e, l), v in times(times(up, up, top), times(down, down, top), top).items():
        total[e, l + 1] += 2 * v
    c = {}
    for (e, l), v in total.items():
        if v:
            assert e % 2 == 0
            assert c.setdefault(2 * e - l * l, v) == v  # it depends on 4n - l^2 only
    return c


def product(c):
    """prod (1 - p^k q^l y^m)^(-c(4kl - m^2)) over k, l >= 0, not both 0: exponents (of p, of q, of y)."""
    out = {(0, 0, 0): 1}
    for k in range(N + 1):
        for l in range(N + 1):
            if k == l == 0:
                continue
            for m in range(-isqrt(4 * k * l + 1), isqrt(4 * k * l + 1) + 1):
                e = c.get(4 * k * l - m * m, 0)
                if e == 0:
                    continue
                top = min(N // k if k else N, N // l if l else N)
                # The coefficient of x^j in (1 - x)^(-e), for e of either sign.
                row = [comb(e + j - 1, j) if e > 0 else (-1) ** j * comb(-e, j) for j in range(top + 1)]
                new = defaultdict(int)
                for (a, b, u), v in out.items():
                    for j, w in enumerate(row):
                        if w and a + k * j <= N and b + l * j <= N:
                            new[a + k * j, b + l * j, u + m * j] += v * w
                out = {x: v for x, v in new.items() if v}
    return out


def igusa_as_sum():
    """Phi_10 = sum of a(n, r, m) q^n y^r p^m with a = sum over d | (n, r, m) of d^9 C((4nm - r^2)/d^2)."""
    most = (N + 1) ** 2
    form = {(0, 1): 1, (0, 0): -2, (0, -1): 1}  # eta^18 theta_1^2 / q, up to the sign of theta_1^2
    for n in range(1, most):
        for s in (1, -1):
            form = times(times(form, {(0, 0): 1, (n, s): -1}, most), {(0, 0): 1, (n, s): -1}, most)
        form = times(form, {(n * j, 0): (-1) ** j * comb(20, j) for j in range(21) if n * j <= most}, most)
    C = {}
    for (n, l), v in form.items():
        if n + 1 <= most:
            assert C.setdefault(4 * (n + 1) - l * l, v) == v
    out = {}
    for n in range(1, N + 2):
        for m in range(1, N + 2):
            for r in range(-isqrt(4 * n * m), isqrt(4 * n * m) + 1):
                g = gcd(gcd(n, m), r)
                v = sum(d**9 * C.get((4 * n * m - r * r) // d**2, 0) for d in range(1, g + 1) if g % d == 0)
                if v:
                    out[m, n, r] = v
    return out


def check_that_both_agree(R):
    """(sum) x (product) = p q (y - 2 + 1/y), to the order kept."""
    one = defaultdict(int)
    for (m, n, r), v in igusa_as_sum().items():
        for (a, b, u), w in R.items():
            if m + a <= N + 1 and n + b <= N + 1:
                one[m + a, n + b, r + u] += v * w
    assert {k: v for k, v in one.items() if v} == {(1, 1, 1): 1, (1, 1, 0): -2, (1, 1, -1): 1}


def half(most):
    """Coefficients of eta^(-24): states of a half-BPS hole with Q^2/2 = -1, 0, 1, ..."""
    out = [1] + [0] * most
    for k in range(1, most + 1):
        for _ in range(24):
            for j in range(k, most + 1):
                out[j] += out[j - k]
    return out


def entropy(n, m, l):
    """Without and with the first correction, 0708.1270, eq. 5.6.57 with K_0 = 1/(4 pi) and g = eta^24.

    The correction is taken at the attractor point, where the leading term is extremal."""
    root = sqrt(4 * n * m - l * l)
    tau = mpc(l, root) / (2 * m)
    g = eta(tau) * eta(-tau.conjugate())
    return pi * root, pi * root - 24 * log(g.real) - 12 * log(2 * tau.imag)


def flows(count=12):
    """Attractor flows of single holes in the plane of X, from the solution of supergravity (0706.2363, section 4).

    Harmonic functions H = (D, C) + (Q, P)/r with values in R^(2,3), <Q, C> = <P, D> and |C ^ D| = 1. At every
    radius the moduli follow from H: the axion-dilaton from its Gram matrix, and the plane on which charges are
    projected as its span. Then X is put together from its definition, 0806.2337, eq. 3.6, with Q and P exchanged.
    """
    rng = np.random.default_rng(3)
    eta_ = np.diag([1.0, 1, -1, -1, -1])
    gram = lambda a, b: a @ eta_ @ b.T
    point = lambda X: [float(X[0, 1] / X[1, 1]), float(np.sqrt(np.linalg.det(X)) / X[1, 1])]
    out = []
    while len(out) < count:
        q = rng.integers(-3, 4, (2, 5)).astype(float)
        h = rng.normal(size=(2, 5)) * [2, 2, 0.5, 0.5, 0.5]
        L, S = gram(q, q), gram(h, h)
        if min(L[0, 0], np.linalg.det(L), S[0, 0], np.linalg.det(S)) <= 0.05:
            continue
        # Rotate (D, C) in their plane until <Q, C> = <P, D>, which the equations demand.
        root = np.linalg.cholesky(S)
        frame = np.linalg.solve(root, h)
        M = gram(q, frame)
        shape = rng.normal(size=(2, 2))
        # h = A frame with det A = 1, and q . h^T symmetric: M A^T = (M A^T)^T.
        a, b, c = shape[0, 0], shape[0, 1], shape[1, 0]
        x, y = M[0], M[1]  # x . (row 2 of A) = y . (row 1 of A)
        if abs(x[1]) < 0.1:
            continue
        A = np.array([[a, b], [c, 0]])
        A[1, 1] = (y @ A[0] - x[0] * A[1, 0]) / x[1]
        det = np.linalg.det(A)
        if det <= 0.05:
            continue
        h = A @ frame / np.sqrt(det)
        M0 = gram(q, h)
        if np.linalg.det(M0) <= 0.01 or M0[0, 0] <= 0:
            continue
        way = []
        for u in (0, 0.05, 0.2, 1, 5, 1e9):
            H = h + u * q
            S = gram(H, H)
            tau = S / np.sqrt(np.linalg.det(S))
            seen = gram(q, H) @ np.linalg.inv(S) @ gram(H, q)  # products of the projected charges
            size = np.sqrt(np.linalg.det(seen))
            way.append(point(seen / np.sqrt(size) + np.sqrt(size) * tau))
        # The distance of (Q, 0) from (0, P), if they are bound: P.Q/|x| = -<C, Q> (eq. 4.24).
        apart = -L[0, 1] * np.sqrt(np.linalg.det(M0)) / M0[0, 1] if L[0, 1] * M0[0, 1] < 0 else None
        out.append([L[0, 0], L[1, 1], L[0, 1], way, None if apart is None else float(apart)])
    return out


def main():
    c = elliptic_genus(N * N + 2)
    R = product(c)
    check_that_both_agree(R)
    rows = defaultdict(list)
    for (a, b, u), v in R.items():
        rows[a, b].append((u, v))

    def count(n, m, l, side=-1):
        """The index for Q^2/2, P^2/2, Q.P: 1/(y - 2 + 1/y) in powers of 1/y (side -1), or of y (side 1)."""
        s = sum(v * max(0, side * (l - u)) for u, v in rows[m + 1, n + 1])
        return s if l % 2 else -s

    for q2, p2, qp, d, *_ in SEN_ENTROPY:
        assert count(q2 // 2, p2 // 2, qp) == d
    for (q2, p2), row in SEN_TILE.items():
        assert [count(q2 // 2, p2 // 2, l) for l in (-2, 0, 1, 2, 3, 4)] == row

    # Other tiles: S-duality takes Q to a Q + b P and P to c Q + d P, and tau to (a tau + b)/(c tau + d). The
    # count at tau in the tile that the matrix brings to (0, 1, infinity) is the coefficient of the new charges.
    tiles = []
    reach = range(-3, 4)
    matrices = [(a, b, c_, d) for a in reach for b in reach for c_ in reach for d in reach if a * d - b * c_ == 1]
    for n, m, l in [(1, 1, 0), (1, 1, 1), (2, 1, 1), (2, 2, 1), (3, 1, 2), (1, 2, -1), (2, 2, 3), (3, 3, 1)]:
        for a, b, c_, d in matrices:
            image = (
                a * a * n + b * b * m + a * b * l,
                c_ * c_ * n + d * d * m + c_ * d * l,
                2 * a * c_ * n + 2 * b * d * m + (a * d + b * c_) * l,
            )
            if max(image[:2]) < N:
                tiles.append([[n, m, l], [a, b, c_, d], str(count(*image))])

    small = [[n, m, l, str(count(n, m, l)), str(count(n, m, l, 1))] for n in range(-1, 5) for m in range(-1, 5) for l in range(-5, 6)]
    charges = [(q2 // 2, p2 // 2, l) for q2, p2, l, *_ in SEN_ENTROPY] + [(2, 5, 3), (6, 4, 4)]
    out = {
        "genus": [[D, c[D]] for D in sorted(c) if D <= 4 * N],
        "half": [str(x) for x in half(60)],
        "small": small,
        "large": [[n, m, l, str(count(n, m, l))] for n, m, l in ((6, 6, 0), (6, 5, 3), (6, 6, 5), (5, 6, 1))],
        "tiles": tiles,
        "flows": flows(),
        "entropy": [[n, m, l, *(float(x) for x in entropy(n, m, l))] for n, m, l in charges],
        "senEntropy": [[str(x) if i == 3 else x for i, x in enumerate(row)] for row in SEN_ENTROPY],
        "senTile": [[q2, p2, l, str(v)] for (q2, p2), row in SEN_TILE.items() for l, v in zip((-2, 0, 1, 2, 3, 4), row)],
    }
    Path(__file__).with_suffix(".json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(len(small), "coefficients,", len(tiles), "tiles; both of Sen's tables agree")
    for row, e in zip(SEN_ENTROPY, out["entropy"]):
        print(row, [round(x, 3) for x in e[3:]], float(log(mpf(row[3]))))


if __name__ == "__main__":
    main()
