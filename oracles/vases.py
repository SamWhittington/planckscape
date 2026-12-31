"""Closed marginally outer trapped surfaces around an axis, for src/views/vases (G = c = 1).

Booth, Hennigar and Mondal, 2005.05350 (one hole, in the slices of observers who fall from rest), and with
Pook-Kolb 2104.11343 (two holes at a moment of rest). An integration of order 8 by scipy, and halving. Writes
vases.json: python3 oracles/vases.py
"""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp


def falling(m):
    """Flat space with the extrinsic curvature of Painleve and Gullstrand."""

    def turn(P, Z, a):
        r, c, s = np.hypot(P, Z), np.cos(a), np.sin(a)
        radial = (P * c + Z * s) / r
        return -np.sqrt(2 * m) / (2 * r**1.5) * (radial**2 + 4 * (1 - radial**2))

    return turn, lambda P, Z: 1.0


def resting(m1, m2, d):
    """Brill and Lindquist: psi^4 times flat space, holes at z = 0 and z = d."""

    def psi(P, Z):
        return 1 + m1 / (2 * np.hypot(P, Z)) + m2 / (2 * np.hypot(P, Z - d))

    def turn(P, Z, a):
        r1, r2 = np.hypot(P, Z) ** 3, np.hypot(P, Z - d) ** 3
        dP = -m1 * P / (2 * r1) - m2 * P / (2 * r2)
        dZ = -m1 * Z / (2 * r1) - m2 * (Z - d) / (2 * r2)
        return 4 * (-np.sin(a) * dP + np.cos(a) * dZ) / psi(P, Z)

    return turn, psi


def shoot(space, z, length=60, far=12):
    turn, psi = space
    e = 1e-5
    G = turn(e, z, 0.0)
    f = lambda s, y: [np.cos(y[2]), np.sin(y[2]), turn(*y[:3]) - np.sin(y[2]) / y[0], 2 * np.pi * y[0] * psi(y[0], y[1]) ** 4]
    nearest = lambda s, y: np.cos(y[2])
    nearest.direction = 1
    away = lambda s, y: np.hypot(y[0], y[1]) - far
    axis = lambda s, y: y[0] - 1e-8
    away.terminal = axis.terminal = True
    axis.direction = -1
    return solve_ivp(f, (e, length), [e, z + G * e * e / 4, G * e / 2, 0], method="DOP853", rtol=1e-12, atol=1e-13, events=[nearest, axis, away], dense_output=True)


def side(run, k):
    e = run.y_events[0]
    return np.sign(np.sin(e[k, 2])) if len(e) > k else 0


def close(space, lo, hi, k):
    a = side(shoot(space, lo), k)
    for _ in range(60):
        z = (lo + hi) / 2
        c = side(shoot(space, z), k)
        if c == 0:
            break
        lo, hi = (z, hi) if c == a else (lo, z)
    return (lo + hi) / 2


def loops(run, end):
    p = run.sol(np.linspace(1e-5, end, 1200))[:2].T
    n = 0
    for i in range(len(p) - 2):
        a, u, q, v = p[i], p[i + 1] - p[i], p[i + 2 : -1], p[i + 3 :] - p[i + 2 : -1]
        if len(q) == 0:
            break
        w = u[0] * v[:, 1] - u[1] * v[:, 0]
        d = q - a
        t, s = (d[:, 0] * v[:, 1] - d[:, 1] * v[:, 0]) / w, (d[:, 0] * u[1] - d[:, 1] * u[0]) / w
        n += int(((t > 0) & (t < 1) & (s > 0) & (s < 1)).sum())
    return n


def common(d):
    """Whether equal holes (mass 1/2 each) at this distance have a horizon round both, from above both their own."""
    space, last = resting(0.5, 0.5, d), None
    for z in np.linspace(d + 0.2, d + 0.36, 65):
        # Round both: the curve comes back to the axis below the lower hole.
        below = [q for q in shoot(space, z, 5, 6).y_events[0] if q[1] < -0.05]
        now = np.sign(np.sin(below[0][2])) if below else None
        if last and now and last != now:
            return True
        last = now
    return False


def main():
    space, one = falling(1.0), []
    for k, guess in ((1, 1.0374), (2, 0.7658), (3, 0.625), (4, 0.536), (5, 0.4735), (6, 0.42675), (7, 0.39017)):
        z = close(space, guess - 2e-3, guess + 2e-3, k)
        run = shoot(space, z)
        end = run.t_events[0][k] if len(run.t_events[0]) > k else run.t[-1]
        one.append(dict(z=round(z, 9), area=round(float(run.sol(end)[3] / (16 * np.pi)), 7), loops=loops(run, end)))
    lo, hi = 0.74, 0.8
    for _ in range(11):
        d = (lo + hi) / 2
        lo, hi = (d, hi) if common(d) else (lo, d)
    # The heights of 2104.11343 for the masses 0.8 at z = 0 and 0.2 at z = 0.65.
    published = [0.7304755, 0.775299193, -0.416830101, 0.31478148, 0.7756759, 0.7756696814, 0.730402549931]
    out = dict(one=one, critical=round(lo, 4), published=published)
    Path(__file__).with_suffix(".json").write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out))


if __name__ == "__main__":
    main()
