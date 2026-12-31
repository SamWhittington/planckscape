"""The bouncing star of Lewandowski, Ma, Yang and Zhang (2210.02253) and light around it, for src/views/bounce.

Units: G = c = hbar = 1; lengths of rays in units of the mass M, a = alpha / M^2, alpha = 16 sqrt(3) pi gamma^3.
Horizons from the closed form of the paper (equation with beta); the photon sphere from r^4 - 3 M r^3 + 3 alpha M^2 = 0;
curvature from the metric. Rays: Hamilton's equations for H = [-(p_t + v p_r)^2 + p_r^2 + L^2 / r^2] / 2 in the flat
slices of falling or rising dust, by an adaptive method of order 8. This knows only the metric. The way through the
region inside the inner horizon changes from one slicing to the other by d t_in - d t_out = 2 |v| / f dr.
Writes bounce.json: python3 oracles/bounce.py
"""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import quad, solve_ivp
from scipy.optimize import brentq

ALPHA = 16 * np.sqrt(3) * np.pi * 0.2375 ** 3


def hole(M):
    """Horizons and photon sphere, in Planck units."""
    m = lambda b: 4 * b ** 4 * ALPHA / (1 - b * b) ** 3 - M * M
    b = brentq(m, 0.5, 1 - 1e-12, xtol=1e-15)
    k = b * np.sqrt(ALPHA) / np.sqrt((1 + b) * (1 - b) ** 3)
    ring = max(x.real for x in np.roots([1, -3 * M, 0, 0, 3 * ALPHA * M * M]) if abs(x.imag) < 1e-9)
    f = 1 - 2 * M / ring + ALPHA * M * M / ring ** 4
    return dict(M=M, inner=k * (1 - np.sqrt(2 * b - 1)), outer=k * (1 + np.sqrt(2 * b - 1)), ring=ring,
                shadow=ring / np.sqrt(f) / M, turn=(ALPHA * M / 2) ** (1 / 3))


def curvature(M):
    """Kretschmann's scalar where the star turns: f''^2 + 4 f'^2 / r^2 + 4 (1 - f)^2 / r^4."""
    r = (ALPHA * M / 2) ** (1 / 3)
    d1, d2 = 2 * M / r ** 2 - 4 * ALPHA * M * M / r ** 5, -4 * M / r ** 3 + 20 * ALPHA * M * M / r ** 6
    return d2 ** 2 + 4 * d1 ** 2 / r ** 2


class Star:
    def __init__(self, M):
        self.a = a = ALPHA / M ** 2
        self.turn = (a / 2) ** (1 / 3)
        roots = sorted(x.real for x in np.roots([1, -2, 0, 0, a]) if abs(x.imag) < 1e-9 and x.real > 0)
        self.inner, self.outer = roots
        self.v = lambda r: np.sqrt(max(0.0, 2 / r - a / r ** 4))
        self.dv = lambda r: 0.0 if self.v(r) == 0 else (-2 / r ** 2 + 4 * a / r ** 5) / (2 * self.v(r))
        self.f = lambda r: 1 - 2 / r + a / r ** 4
        self.fall = lambda r: np.sqrt(max(0.0, 2 * (r ** 3 - a / 2) / 9))

    def shift(self, r):
        """t_in - t_out."""
        g = lambda q: 4 * q * self.v(self.turn + q * q) / self.f(self.turn + q * q)
        return quad(g, 0, np.sqrt(max(0, r - self.turn)), epsabs=1e-12, epsrel=1e-12, limit=400)[0]

    def run(self, sign, y, L, pt, events):
        """Backwards along the ray (t, r, p_r, azimuth) in the slicing whose dust moves with sign v."""
        def rate(_, y):
            t, r, p, _ = y
            v, dv = sign * self.v(r), sign * self.dv(r)
            e = pt + v * p
            return [e, e * v - p, -(e * dv * p + L * L / r ** 3), -L / r ** 2]
        for e in events:
            e.terminal = True
        # The azimuth is counted from the observer, whichever way the light goes.
        return solve_ivp(rate, [0, 1e7], y, method="DOP853", rtol=1e-11, atol=1e-12, events=events, max_step=np.inf)

    def light(self, time, c):
        """Where light comes from that arrives on the star at this time, from a direction with the cosine c outwards."""
        r0 = (self.a / 2 + 4.5 * time ** 2) ** (1 / 3)
        sign = 1 if time > 0 else -1
        u = sign * self.v(r0)
        # In the frame of the dust the light has the energy 1 and moves along -c outwards.
        L, pr = r0 * np.sqrt(1 - c * c), -c
        pt = -1 - u * pr
        if pt >= 0:
            return dict(kind=0)
        t, r, az, p = time, r0, 0.0, pr
        far = lambda _, y: y[1] - 1e6
        if sign > 0:
            within = r0 < self.inner
            # Out of the region inside the inner horizon, the ray is followed in the other slicing.
            still = lambda _, y: (y[2] * 1 + self.v(y[1]) * (pt + self.v(y[1]) * y[2]) * -1) if y[1] < self.inner else 1.0
            star = lambda _, y: (y[0] + self.shift(y[1]) + self.fall(y[1])) if y[1] < self.inner * (1 - 1e-9) else 1.0
            outward = c > u
            if not (within and outward):
                s = self.run(1, [t, r, p, az], L, pt, [far, still, star])
                t, r, p, az = s.y[:, -1]
                if len(s.t_events[0]):
                    return dict(kind=2, energy=-pt, angle=self.last(abs(az), L / -pt))
                if len(s.t_events[2]):
                    return self.hit(r, p - pt * 2 * self.v(r) / self.f(r), pt, az)
            p -= pt * 2 * self.v(r) / self.f(r)
            t += self.shift(r)
        star = lambda _, y: y[0] + self.fall(y[1]) if time > 0 else 1.0
        s = self.run(-1, [t, r, p, az], L, pt, [far, star])
        t, r, p, az = s.y[:, -1]
        if len(s.t_events[1]):
            return self.hit(r, p, pt, az)
        return dict(kind=1, energy=-pt, angle=self.last(abs(az), L / -pt))

    def hit(self, r, p, pt, az):
        """The star on its way in: its dust moves with -v, and sees the energy -(p_t - v p_r)."""
        return dict(kind=3, energy=-(pt - self.v(r) * p), angle=abs(az), at=r)

    @staticmethod
    def last(az, b):
        return az + b / 1e6


if __name__ == "__main__":
    rays = []
    for M, times in [(1, [-6, -1.2, -0.5, 0.3, 0.45, 0.7, 1.3, 2.6, 5]), (2.5, [-8, -1, 0.02, 0.05, 0.2, 2.2, 6]),
                     (8, [-7, -0.1, 0.004, 0.02, 3, 7])]:
        star = Star(M)
        for time in times:
            for c in (0.03, 0.2, 0.45, 0.7, 0.87, 0.985):
                rays.append(dict(M=M, time=time, c=c, **{k: float(v) for k, v in star.light(time, c).items()}))
    for k in range(4):
        print(k, sum(x["kind"] == k for x in rays), next(x for x in rays if x["kind"] == k))
    holes = [{k: float(v) for k, v in hole(M).items()} for M in (0.85, 1, 2, 5, 10)]
    for h in holes:
        print(h)
    print("curvature", [curvature(M) for M in (1, 10)], 5760 / ALPHA ** 2)
    out = dict(alpha=ALPHA, holes=holes, curvature=float(curvature(3)), rays=rays)
    Path(__file__).with_suffix(".json").write_text(json.dumps(out))
