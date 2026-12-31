"""The event horizon of merging charged holes, for src/views/merger/charged.ts (G = c = 1).

Kastor and Traschen, hep-th/9212035: ds^2 = -dt^2/U^2 + U^2 dx^2, U = h s + sum m_i / |x - x_i|, s = -t. By
Fermat's principle the horizon passes a place x at the least value S(x) that a curve from far away can bring
there with dS/dl = (h S + V)^2: the curve is a polygon whose corners are moved until S is least. No equation of
rays, and no grid. Writes charged.json: python3 oracles/charged.py
"""
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

radius = lambda m, h: (1 - np.sqrt(1 - 4 * m * h)) / (2 * h)


def directions(n):
    i = np.arange(n) + 0.5
    z, p = 1 - 2 * i / n, np.pi * (1 + 5**0.5) * i
    q = np.sqrt(1 - z * z)
    return np.stack([q * np.cos(p), q * np.sin(p), z], 1)


def least(x, holes, h, corners=110, far=600.0, starts=5):
    """S(x), and the direction from x in which the light of the horizon goes."""
    X, m, x = holes[:, :3], holes[:, 3], np.asarray(x, float)
    c, middle = radius(m.sum(), h) ** 2, (m[:, None] * X).sum(0) / m.sum()
    rho = np.geomspace(far, 0.008, corners)
    V = lambda q: (m / np.sqrt(((q[..., None, :] - X) ** 2).sum(-1))).sum(-1)

    def step(S, v, H):
        a = (h * S + v[0]) ** 2
        b = (h * (S + H / 2 * a) + v[1]) ** 2
        d = (h * (S + H / 2 * b) + v[1]) ** 2
        return S + H / 6 * (a + 2 * b + 2 * d + (h * (S + H * d) + v[2]) ** 2)

    def piece(S, a, b):
        H, v = np.linalg.norm(b - a, axis=-1) / 2, [V(a + u * (b - a)) for u in (0, 0.25, 0.5, 0.75, 1)]
        return step(step(S, v[:3], H), v[2:], H)

    def places(n):
        n = n.reshape(-1, 3)
        return np.concatenate([x + rho[:, None] * n / np.linalg.norm(n, axis=1)[:, None], x[None]])

    def run(P):
        a, b = P[:-1], P[1:]
        H = np.linalg.norm(b - a, axis=1) / 2
        v = np.stack([V(a + u * (b - a)) for u in (0, 0.25, 0.5, 0.75, 1)], 1)
        S = [c / np.linalg.norm(P[0] - middle)]
        for k in range(len(H)):
            s = step(step(S[-1], v[k, :3], H[k]), v[k, 2:], H[k])
            if s > 1e3:
                return None
            S.append(s)
        return np.array(S)

    def cost(n):
        P = places(n)
        S = run(P)
        if S is None:
            return 1e3, np.zeros_like(n)
        a, b, S0 = P[:-1], P[1:], S[:-1]
        e = 1e-5 * np.linalg.norm(b - a, axis=1)
        T = (piece(S0 * (1 + 1e-6), a, b) - piece(S0 * (1 - 1e-6), a, b)) / (2e-6 * S0)
        A = np.append(np.cumprod(T[::-1])[::-1][1:], 1)
        g = np.zeros_like(P)
        for i in range(3):
            d = np.zeros_like(a)
            d[:, i] = e
            g[:-1, i] += A * (piece(S0, a + d, b) - piece(S0, a - d, b)) / (2 * e)
            g[1:, i] += A * (piece(S0, a, b + d) - piece(S0, a, b - d)) / (2 * e)
        away = P[0] - middle
        g[0] -= A[0] * T[0] * c * away / np.linalg.norm(away) ** 3
        n = n.reshape(-1, 3)
        r = np.linalg.norm(n, axis=1)[:, None]
        G = g[:-1] * rho[:, None] / r
        return S[-1], (G - n / r * (G * n / r).sum(1)[:, None]).ravel()

    fan = directions(48)
    straight = [1e3 if (S := run(places(np.repeat(k[None], corners, 0)))) is None else S[-1] for k in fan]
    best = (1e9, None)
    for i in np.argsort(straight)[:starts]:
        o = minimize(cost, np.repeat(fan[i][None], corners, 0).ravel(), jac=True, method="L-BFGS-B", options=dict(maxiter=600, ftol=1e-14, gtol=1e-9))
        if o.fun < best[0]:
            n = o.x.reshape(-1, 3)[-1]
            best = (float(o.fun), (n / np.linalg.norm(n)).tolist())
    return best


t = 1 / np.sqrt(3)
SETS = [
    dict(h=0.1, holes=[[t, t, t, 0.5], [t, -t, -t, 0.5], [-t, t, -t, 0.5], [-t, -t, t, 0.5]]),
    dict(h=0.1, holes=[[0, 0, 1, 1], [0, 0, -1, 1]]),
    dict(h=0.15, holes=[[0.9, 0.1, 0.2, 0.6], [-0.7, 0.8, -0.3, 0.3], [-0.2, -1.0, 0.4, 0.45]]),
    dict(h=0.05, holes=[[1, 0, 0, 0.8], [0.2, 0.9, 0.3, 0.4], [-0.9, 0.3, -0.5, 0.6], [-0.3, -0.8, 0.7, 0.5], [0.2, -0.3, -0.9, 0.7]]),
]


def one(job):
    k, x = job
    S, away = least(x, np.array(SETS[k]["holes"]), SETS[k]["h"])
    return dict(x=[round(float(v), 6) for v in x], S=S, away=away)


def main():
    rng = np.random.default_rng(3)
    jobs = [(k, np.round(rng.uniform(-1.4, 1.4, 3), 3)) for k in range(len(SETS)) for _ in range(14)]
    with ProcessPoolExecutor(8) as pool:
        rows = list(pool.map(one, jobs))
    out = [dict(s, places=[r for (j, _), r in zip(jobs, rows) if j == k]) for k, s in enumerate(SETS)]
    # From the rays through the centre, by symmetry, and one equation in one variable: gravity of exact cases.
    exact = dict(tetrahedron=dict(centre=15.23593, saddle=13.65143, at=0.5549, edge=10.08194), pair=13.511316, triangle=16.13365)
    Path(__file__).with_suffix(".json").write_text(json.dumps(dict(sets=out, exact=exact), separators=(",", ":")) + "\n")
    print(len(rows), "places; S from", min(r["S"] for r in rows), "to", max(r["S"] for r in rows))


if __name__ == "__main__":
    main()
