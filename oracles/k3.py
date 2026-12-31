"""Ricci-flat metrics on quartic K3 surfaces, for src/views/k3/.

x^4 + y^4 + z^4 + a (x^2 y^2 + ...) + b (x^2 + y^2 + z^2) w^2 + c w^4 = 0, metrics K = (1/k) ln p with p a real form
of degree (k, k): Donaldson math/0512625, Headrick and Nassar 0908.2635. Written from these papers: all monomials
with a pseudo-inverse in place of a basis, curvature by finite differences in place of closed forms.

Exact: a Ricci-flat metric has det g = eta |Omega|^2 with a constant eta = vol / int |Omega|^2, and vol = 2 pi^2 since
the class is that in which a line has the area pi. For x^4 + y^4 + z^4 = w^4 both integrals are of Dirichlet's kind:
int |Omega|^2 = pi^2 g^4 / 64 with g = Gamma(1/4) / Gamma(3/4), and int |Omega| over the real points is
Gamma(1/4)^3 / (8 Gamma(3/4)). So the real surface has the area sqrt(2) Gamma(1/4) Gamma(3/4) = 2 pi.
Writes k3.json: python3 oracles/k3.py
"""
import itertools
import json
from pathlib import Path

import numpy as np
from mpmath import gamma, mp, mpf, pi, sqrt

mp.dps = 20


def terms(a, b, c):
    e = np.eye(4, dtype=int)
    t = [(4 * e[i], 1.0) for i in range(3)] + [(4 * e[3], c)]
    t += [(2 * e[i] + 2 * e[j], a) for i, j in ((0, 1), (0, 2), (1, 2))]
    return t + [(2 * e[i] + 2 * e[3], b) for i in range(3)]


def P(q, z):
    return sum(c * np.prod(z**e, -1) for e, c in q)


def dP(q, z):
    out = np.zeros(z.shape, complex)
    for e, c in q:
        for i in range(4):
            if e[i]:
                f = e.copy()
                f[i] -= 1
                out[..., i] += c * e[i] * np.prod(z**f, -1)
    return out


def sample(q, n, rng):
    """Random lines meet the surface in points spread as the volume of Fubini and Study."""
    a, b = rng.normal(size=(2, n, 4)) + 1j * rng.normal(size=(2, n, 4))
    a /= np.linalg.norm(a, axis=1)[:, None]
    b -= (a.conj() * b).sum(1)[:, None] * a
    b /= np.linalg.norm(b, axis=1)[:, None]
    t = np.exp(2j * np.pi * np.arange(5) / 5)
    C = np.stack([P(q, a + s * b) for s in t], 1) @ np.array([[s ** (-k) / 5 for k in range(5)] for s in t])
    M = np.zeros((n, 4, 4), complex)
    M[:, 1, 0] = M[:, 2, 1] = M[:, 3, 2] = 1
    M[:, :, 3] = -C[:, :4] / C[:, 4:5]
    z = (a[:, None] + np.linalg.eigvals(M)[:, :, None] * b[:, None]).reshape(-1, 4)
    for _ in range(3):
        d = dP(q, z)
        z = z - (P(q, z) / (abs(d) ** 2).sum(1))[:, None] * d.conj()
    return z


def frame(q, z):
    """The patch where the largest entry is 1; two tangents; |Omega|^2 in their coordinates."""
    r = np.arange(len(z))
    i = abs(z).argmax(1)
    z = z / z[r, i][:, None]
    d = dP(q, z)
    size = abs(d)
    size[r, i] = -1
    j = size.argmax(1)
    T = np.zeros((len(z), 2, 4), complex)
    free = np.array([[k for k in range(4) if k not in (u, v)] for u, v in zip(i, j)])
    for a in range(2):
        T[r, a, free[:, a]] = 1
        T[r, a, j] = -d[r, free[:, a]] / d[r, j]
    return z, T, 1 / abs(d[r, j]) ** 2


def determinant(g):
    return (g[0, 0] * g[1, 1]).real - abs(g[0, 1]) ** 2


def fubini(z, T):
    s = (abs(z) ** 2).sum(1)
    v = np.einsum('nai,ni->an', T, z.conj())
    return np.einsum('nai,nbi->abn', T, T.conj()) / s - v[:, None] * v[None].conj() / s**2


class Metric:
    def __init__(self, q, k, points, seed):
        self.q, self.k = q, k
        A = [m for m in itertools.product(range(k + 1), repeat=4) if sum(m) == k]
        seen, self.orbits = set(), []
        for a in A:
            for b in A:
                if (a, b) in seen or any((x + y) % 2 for x, y in zip(a, b)):
                    continue
                turn = [tuple(o) + (3,) for o in itertools.permutations(range(3))]
                orbit = {tuple(tuple(m[i] for i in o) for m in pair) for o in turn for pair in ((a, b), (b, a))}
                seen |= orbit
                self.orbits.append(sorted(orbit))
        z, T, density = frame(q, sample(q, points // 4, np.random.default_rng(seed)))
        w = density / determinant(fubini(z, T))
        w /= w.sum()
        I, I1, I2 = self.forms(z, T)
        size = 1 / np.sqrt((I**2).mean(1))
        I, I1, I2 = I * size[:, None], I1 * size[:, None, None], I2 * size[:, None, None, None]
        c = np.linalg.lstsq((I / (abs(z) ** 2).sum(1) ** k).T, np.ones(len(z)), rcond=1e-12)[0]
        for _ in range(12):
            g = self.metric(c, I, I1, I2)
            eta = determinant(g) / density
            mean = (w * eta).sum()
            inverse = np.moveaxis(np.linalg.inv(np.moveaxis(g, 2, 0)), 0, 2)
            p, p1 = c @ I, np.tensordot(c, I1, 1)
            J = np.zeros(I.shape)
            for a in range(2):
                for b in range(2):
                    p2 = np.tensordot(c, I2[:, a, b], 1)
                    d = I2[:, a, b] / p - p2 * I / p**2 - (I1[:, a] * p1[b].conj() + p1[a] * I1[:, b].conj()) / p**2
                    d = (d + 2 * p1[a] * p1[b].conj() * I / p**3) / k
                    J += (inverse[b, a] * d).real * eta
            J = J / mean - np.outer(J @ w, eta) / mean**2
            step = np.linalg.lstsq((J * np.sqrt(w)).T, -(eta / mean - 1) * np.sqrt(w), rcond=1e-9)[0]
            old = (w * (eta / mean - 1) ** 2).sum()
            for part in 0.5 ** np.arange(12):
                new = determinant(self.metric(c + part * step, I, I1, I2)) / density
                if new.min() > 0 and (w * (new / (w * new).sum() - 1) ** 2).sum() < old:
                    c = c + part * step
                    break
        eta = determinant(self.metric(c, I, I1, I2)) / density
        self.sigma = float((w * abs(eta / (w * eta).sum() - 1)).sum())
        self.c = c * size

    def forms(self, z, T):
        k = self.k
        powers = np.stack([z**e for e in range(k + 1)])
        names = sorted({m for o in self.orbits for pair in o for m in pair})
        at = {m: i for i, m in enumerate(names)}
        S = np.stack([np.prod([powers[m[i], :, i] for i in range(4)], 0) for m in names])
        D = np.zeros((len(names), 2, len(z)), complex)
        for m, i in at.items():
            for l in range(4):
                if m[l]:
                    f = m[l] * np.prod([powers[m[v] - (v == l), :, v] for v in range(4)], 0)
                    D[i] += f * T[:, :, l].T
        I = np.zeros((len(self.orbits), len(z)))
        I1 = np.zeros((len(self.orbits), 2, len(z)), complex)
        I2 = np.zeros((len(self.orbits), 2, 2, len(z)), complex)
        for n, o in enumerate(self.orbits):
            i, j = [at[a] for a, _ in o], [at[b] for _, b in o]
            I[n] = (S[i] * S[j].conj()).sum(0).real
            for a in range(2):
                I1[n, a] = (D[i, a] * S[j].conj()).sum(0)
                for b in range(2):
                    I2[n, a, b] = (D[i, a] * D[j, b].conj()).sum(0)
        return I, I1, I2

    def metric(self, c, I, I1, I2):
        p, p1, p2 = c @ I, np.tensordot(c, I1, 1), np.tensordot(c, I2, 1)
        return (p2 / p - p1[:, None] * p1[None].conj() / p**2) / self.k

    def gauss(self, x, h=0.004):
        """Gauss curvature of the real surface at x (w = 1), by differences in its tangent plane (Brioschi)."""
        n = dP(self.q, np.append(x, 1.0).astype(complex)).real[:3]
        n /= np.linalg.norm(n)
        u = np.cross(n, [1, 0, 0] if abs(n[0]) < 0.7 else [0, 1, 0])
        u /= np.linalg.norm(u)
        v = np.cross(n, u)

        def g(i, j):
            y = x + i * h * u + j * h * v
            for _ in range(8):
                d = dP(self.q, np.append(y, 1.0).astype(complex)).real[:3]
                y = y - P(self.q, np.append(y, 1.0)) / (d @ n) * n
            T = np.stack([t - (d @ t) / (d @ n) * n for t in (u, v)])
            T = np.append(T, np.zeros((2, 1)), 1)[None].astype(complex)
            m = self.metric(self.c, *self.forms(np.append(y, 1.0)[None].astype(complex), T))[:, :, 0].real
            return np.array([m[0, 0], m[0, 1], m[1, 1]])

        G = {(i, j): g(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)}
        E, F, H = G[0, 0]
        Eu, Fu, Hu = (G[1, 0] - G[-1, 0]) / (2 * h)
        Ev, Fv, Hv = (G[0, 1] - G[0, -1]) / (2 * h)
        Evv = (G[0, 1] + G[0, -1] - 2 * G[0, 0])[0] / h**2
        Huu = (G[1, 0] + G[-1, 0] - 2 * G[0, 0])[2] / h**2
        Fuv = (G[1, 1] - G[1, -1] - G[-1, 1] + G[-1, -1])[1] / (4 * h * h)
        A = [[-Evv / 2 + Fuv - Huu / 2, Eu / 2, Fu - Ev / 2], [Fv - Hu / 2, E, F], [Hv / 2, F, H]]
        B = [[0, Ev / 2, Hu / 2], [Ev / 2, E, F], [Hu / 2, F, H]]
        return (np.linalg.det(A) - np.linalg.det(B)) / (E * H - F * F) ** 2


def root(q, d):
    """The outermost point of the real surface in the direction d."""
    d = np.array(d, float) / np.linalg.norm(d)
    ts = np.array([-2, -1, 0, 1, 2.0])
    f = [P(q, np.append(t * d, 1.0)) for t in ts]
    r = np.roots(np.linalg.solve(np.vander(ts, 5), f))
    r = r[abs(r.imag) < 1e-9].real
    return max(r) * d if len(r) else None


if __name__ == '__main__':
    g = gamma(mpf(1) / 4) / gamma(mpf(3) / 4)
    eta = 2 * pi**2 / (pi**2 * g**4 / 64)
    exact = sqrt(eta) * gamma(mpf(1) / 4) ** 3 / (8 * gamma(mpf(3) / 4))
    out = {'fermat': {'area': float(exact), 'over2pi': float(exact / 2 / pi)}, 'cases': []}
    for a, b, c in ((0.6, -1.8, 1.0), (0.0, -1.5, 1.0), (0.0, 0.0, -1.0)):
        q = terms(a, b, c)
        z, T, density = frame(q, sample(q, 400000, np.random.default_rng(5)))
        w = density / determinant(fubini(z, T))
        m = Metric(q, 6, 9000, 7)
        points = [root(q, d) for d in ([1, 1, 1], [1, 0.6, 0.2], [1, 0.8, 0.5], [0.9, 1, 0.1], [1, 0.9, 0.7])]
        points = [p for p in points if p is not None]
        case = {'q': [a, b, c], 'sigma': m.sigma, 'eta': 1 / float(w.mean()), 'error': float(w.std() / np.sqrt(len(w)) / w.mean()),
                'points': [[*map(float, p), float(m.gauss(p))] for p in points]}
        out['cases'].append(case)
        print(case)
    Path(__file__).with_suffix('.json').write_text(json.dumps(out, indent=1) + '\n')
