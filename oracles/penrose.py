"""Journeys through spacetimes and their Penrose diagrams, for src/causal and src/views/penrose.

Units: G = c = 1. Spaces that do not change have ds^2 = -f dt^2 + dr^2 / f + s^2 dOmega^2, s^2 = r^2 + throat^2.
Tortoise coordinates: principal values of int dr / f, by cutting out a small interval around each horizon.
Rays: Hamilton's equations in the coordinates (v, r) of light that falls in, which know only the metric and are regular
on the horizons that one crosses when falling; for the axis of Kerr's hole in those of Boyer and Lindquist. Order 8.
Dust: Oppenheimer and Snyder 1939, integrated as dr/dtau and dv/dtau. Falling light: Vaidya's metric, the last ray found
by bisection; the bare singularity: Papapetrou 1985, see Joshi 2007, section 3.3.
The wave: Garfinkle's scheme on outgoing light cones (gr-qc/9412008), which is not that of src/causal/wave.ts.
Our universe: Friedmann's equation with the numbers of Planck 2018 (1807.06209, table 2, last column).
Writes penrose.json: python3 oracles/penrose.py
"""
import json
import sys
from pathlib import Path

import numpy as np
from mpmath import mp, mpf
from scipy.integrate import quad, solve_ivp
from scipy.interpolate import CubicSpline
from scipy.optimize import brentq

mp.dps = 30
TIGHT = dict(method='DOP853', rtol=1e-12, atol=1e-13)


def metric(law=(0, 0, 0, 0), growth=0, throat=0):
    """f and s as functions of r, for numbers of any kind."""
    M, g, q, A = law
    s = lambda r: (r * r + throat ** 2) ** 0.5 if throat else abs(r)
    f = lambda r: (1 - 2 * M * s(r) ** 2 / (s(r) ** 3 + g) + (q / s(r) ** 2 if q else 0)
                   + (A / s(r) ** 4 if A else 0) - growth * s(r) ** 2)
    return f, s


SPACES = {
    'hole': dict(law=(1, 0, 0, 0)),
    'charged': dict(law=(1, 0, 0.64, 0)),
    'island': dict(law=(1, 0, 0, 0), growth=0.015),
    'twins': dict(law=(1.5, 0, 0, 0), growth=-0.05),
    'tiled': dict(law=(1, 0, 0.9025, 0), growth=0.02),
    'bounce': dict(law=(1, 0, 0, 0), throat=1),
    'loops': dict(law=(1, 0, 0, 0.6)),
    'core': dict(law=(1, 0.4, 0, 0)),
}


def horizons(f, low=1e-3, high=100):
    r = np.geomspace(low, high, 20000)
    y = np.array([f(x) for x in r])
    return [brentq(f, r[i], r[i + 1], xtol=1e-15) for i in np.nonzero(y[1:] * y[:-1] < 0)[0]]


def tortoise(f, roots, a, b):
    """The principal value of int_a^b dr / f: both sides are cut off at the same small distance."""
    e = mpf(10) ** -12
    inside = [r for r in roots if a < r < b]
    exact = [mp.findroot(f, mpf(r)) for r in inside]
    edges = [mpf(a)] + [x for r in exact for x in (r - e, r + e)] + [mpf(b)]
    total = mpf(0)
    for low, high in zip(edges[::2], edges[1::2]):
        # Near a horizon the integrand is 1/distance: pieces that shrink by powers of ten.
        cuts = [low] + [low + mpf(10) ** -k for k in range(11, 0, -1) if mpf(10) ** -k < (high - low) / 2]
        cuts += [high - mpf(10) ** -k for k in range(1, 12) if mpf(10) ** -k < (high - low) / 2] + [high]
        total += mp.quad(lambda r: 1 / f(r), sorted(set(cuts)))
    return float(total)


def ray(name, r0, E, p, psi, far=1e7):
    """Backwards in time from a traveller with the energy E and the speed p upwards; psi is the angle from outwards.
    Along v, falling: only from places to which one falls, so that no horizon of the past is crossed."""
    f, s = metric(**SPACES.get(name, dict(throat=2)))
    c = -np.cos(psi)
    energy, rate, l = E + c * p, p + c * E, s(r0) * np.sin(psi)
    d = 1e-6

    def flow(_, y):
        r, pr, _ = y
        df = (f(r + d) - f(r - d)) / (2 * d)
        ds = (s(r + d) - s(r - d)) / (2 * d)
        return [-(f(r) * pr - energy), (df * pr ** 2 - 2 * l * l * ds / s(r) ** 3) / 2, l / s(r) ** 2]

    # p_r = dv/dlambda = (E + p) / f, or l^2 / s^2 / (E - p), which is the same.
    start = (l / s(r0)) ** 2 / (energy - rate) if abs(energy - rate) > abs(energy + rate) else (energy + rate) / f(r0)
    gone = lambda _, y: abs(y[0]) - far
    lost = lambda _, y: y[0] - 1e-3
    gone.terminal = lost.terminal = True
    y = solve_ivp(flow, [0, 1e9], [r0, start, 0], events=[gone] if name in ('throat', 'bounce') else [gone, lost],
                  **TIGHT).y[:, -1]
    return dict(space=name, r=r0, E=E, p=p, psi=psi, energy=energy, side=int(np.sign(y[0])), angle=y[2] + l / abs(y[0] * energy))


def axis(a, r0, psi):
    """From an eye at rest on the axis of a rotating hole, to the sky: the polar angle, and the azimuth that is gained."""
    f = 1 - 2 * r0 / (r0 ** 2 + a * a)
    E, S0 = np.sqrt(f), r0 ** 2 + a * a
    K = S0 * np.sin(psi) ** 2

    def flow(_, y):
        r, pr, th, pth, _ = y
        S, D = r * r + (a * np.cos(th)) ** 2, r * r - 2 * r + a * a
        R2 = r * r + a * a
        # H = [D pr^2 + pth^2 - ((R2 E)^2 / D - (a E sin th)^2)] / (2 S) = 0, for L = 0.
        V = (R2 * E) ** 2 / D - (a * E * np.sin(th)) ** 2
        dV = 4 * r * R2 * E * E / D - (R2 * E) ** 2 * (2 * r - 2) / D ** 2
        return [-D * pr / S, ((2 * r - 2) * pr ** 2 - dV) / (2 * S), -pth / S,
                (2 * a * a * E * E * np.sin(th) * np.cos(th)) / (2 * S), -a * E * 2 * r / (D * S)]

    rate = -np.cos(psi) * E  # of r, forwards in time
    gone = lambda _, y: y[0] - 1e6
    gone.terminal = True
    y = solve_ivp(flow, [0, 1e8], [r0, rate * S0 / (r0 ** 2 - 2 * r0 + a * a), 0, np.sqrt(K), 0], events=gone, **TIGHT).y[:, -1]
    y_sky = abs(y[2]) + np.sqrt(K) / (y[0] * E)
    return dict(spin=a, r=r0, psi=psi, angle=y_sky, azimuth=y[4])


def falls():
    """How long falls from rest last, and how far a charged one goes in."""
    f, _ = metric(**SPACES['hole'])
    E2 = f(8.0)
    # r = 4 (1 + cos x): dr / sqrt(E^2 - f) is smooth in x.
    time = lambda to: quad(lambda x: 4 * np.sin(x) / np.sqrt(max(E2 - f(4 * (1 + np.cos(x))), 1e-300)), 0, np.arccos(to / 4 - 1))[0]
    g, _ = metric(**SPACES['charged'])
    turn = brentq(lambda r: g(8.0) - g(r), 0.05, 0.399)
    return dict(horizon=time(2.0), centre=time(1e-9), turn=turn)


def dust():
    """The star: when its surface passes the horizon, and when the last light leaves its centre, in the time v."""
    # v is 0 when the surface reaches r = 0. dv/dtau = 1 / (1 + sqrt(2/R)), dR/dtau = -sqrt(2/R).
    v = lambda R: -quad(lambda x: np.sqrt(x / 2) / (1 + np.sqrt(2 / x)), 0, R)[0]
    # Inside: R = (9/2 tau^2)^(1/3), light moves by R per time in units of the star. From the surface at R = 2 back to the centre.
    tau = lambda R: -np.sqrt(2 * R ** 3 / 9)
    size = lambda t: (4.5 * t * t) ** (1 / 3)
    way = lambda a, b: quad(lambda t: 1 / size(t), a, b)[0]
    centre = brentq(lambda t: way(t, tau(2.0)) - 1, -60, tau(2.0) - 1e-9)
    # The light that falls in and reaches the centre at that moment left the surface earlier.
    left = brentq(lambda t: way(t, centre) - 1, -200, centre - 1e-9)
    return dict(passes=v(2.0), last=v(size(left)))


def evaporation(rate=0.008, M=1, full=6, rest=10):
    """Mass M within the time `full`, as x^2 (3 - 2x); then the loss dm/dv = -rate / m^2 from `rest` on. The last ray out."""
    end = rest + M ** 3 / (3 * rate)

    def mass(v):
        if v <= 0 or v >= end:
            return 0.0
        x = min(1, v / full)
        return M * x * x * (3 - 2 * x) if v < rest else np.cbrt(M ** 3 - 3 * rate * (v - rest))

    def escapes(u):
        # Flat until v = 0, where the ray has come to r = -u/2.
        r = -u / 2
        for a, b in ((0, full), (full, rest), (rest, end - 1e-9)):
            fell = lambda v, y: y[0] - 1e-4
            fell.terminal = True
            r = solve_ivp(lambda v, y: [(1 - 2 * mass(v) / max(y[0], 1e-9)) / 2], [a, b], [r], events=fell, max_step=0.2, **TIGHT).y[0, -1]
            if r < 2e-4:
                return -1
        return 1
    low, high = -3.0, -0.1
    for _ in range(40):
        middle = (low + high) / 2
        low, high = (middle, high) if escapes(middle) > 0 else (low, middle)
    return dict(end=end, last=low)


def bare(mu=0.051):
    """Light poured in at the rate mu < 1/16 into one point: the first ray from it has v/r = (1 - sqrt(1 - 16 mu)) / (4 mu)."""
    return dict(mu=mu, slope=(1 - np.sqrt(1 - 16 * mu)) / (4 * mu))


def field(v, pulses):
    s = np.zeros_like(v)
    for A, at, wide in pulses:
        x = (v - at) / wide
        s += np.where(abs(x) < 1, A * np.clip(1 - x * x, 0, 1) ** 4, 0)
    return s


def collapse(pulses, n=3000, length=14.0, stop=8.6):
    """Garfinkle 1995, with s^2 = 4 pi phi^2: h = d(r s)/dr on each cone, g = exp(int (h - s)^2 / r), G = mean of g.
    dr/du = -G/2, dh/du = (g - G)(h - s) / (2r), and u is the proper time at the centre.
    Returns the greatest Ricci scalar at the centre until `stop`, 2 (ds/du)^2, or the mass of the hole that forms."""
    r = np.linspace(0, length / 2, n + 1)[1:]
    grid = lambda x: field(2 * x, pulses)
    d = 1e-5
    h = grid(r) + r * (grid(r + d) - grid(r - d)) / (2 * d)

    def means(r, h):
        """Running means from 0 of a function that is even enough there: trapezoids, with a line through the first two points."""
        h0 = h[0] - r[0] * (h[1] - h[0]) / (r[1] - r[0])
        R, H = np.append(0, r), np.append(h0, h)
        return np.cumsum((H[1:] + H[:-1]) * np.diff(R)) / 2 / r, h0

    def rates(r, h):
        s, h0 = means(r, h)
        k = (h - s) ** 2 / r
        K = np.append(0, k)
        g = np.exp(np.cumsum((K[1:] + K[:-1]) * np.diff(np.append(0, r))) / 2)
        G = np.cumsum((np.append(1, g)[1:] + np.append(1, g)[:-1]) * np.diff(np.append(0, r))) / 2 / r
        return -G / 2, (g - G) * (h - s) / (2 * r), g, G, h0

    u, peak, was, times = 0.0, 0.0, None, []
    while len(r) > 60 and u < stop:
        dr, dh, g, G, h0 = rates(r, h)
        inside = 1 - G / g  # 2m / r
        if inside.max() > 0.995:
            i = int(inside.argmax())
            return dict(hole=True, mass=float(r[i] * inside[i] / 2))
        # No step brings a point of the grid past the centre by more than it can bear, nor changes much where space is tight.
        du = min(0.45 * (r[1] - r[0]) * 2, 0.2 * (r[1] - r[0]) * 2 / max(G[0], 1e-9))
        r2, h2 = r + du / 2 * dr, h + du / 2 * dh
        keep = r2 > 1e-12
        r, h, r2, h2, dr, dh = (x[keep] for x in (r, h, r2, h2, dr, dh))
        dr, dh, *_ = rates(r2, h2)
        r, h = r + du * dr, h + du * dh
        keep = r > 0
        r, h = r[keep], h[keep]
        u += du
        if len(r) < n / 2 and len(r) > 200:
            # Half of the points are gone: new ones between the others.
            fine = np.sort(np.concatenate([r, (r[1:] + r[:-1]) / 2]))
            h, r = CubicSpline(r, h)(fine), fine
        times.append((u, h0))
    t = np.array(times)
    speed = np.gradient(t[:, 1], t[:, 0])
    # The mean of a few steps takes away the noise of points that arrive at the centre.
    speed = np.convolve(speed, np.ones(9) / 9, 'same')[20:-20]
    return dict(hole=False, curvature=float(2 * (speed ** 2).max()))


def universe():
    H = 67.66 / 977.792
    matter, light = 0.3111, 9.1e-5
    rate = lambda a: H * np.sqrt(light / a ** 4 + matter / a ** 3 + 1 - matter - light)
    time = lambda a: quad(lambda x: 1 / rate(np.exp(x)), -40, np.log(a), limit=400, epsabs=1e-13)[0]
    way = lambda a, b: quad(lambda x: np.exp(-x) / rate(np.exp(x)), a, b, limit=400, epsabs=1e-12)[0]
    return dict(age=time(1), clear=time(1 / 1090.9), seen=way(-30, 0), reach=way(0, 30))


def tortoises():
    out = []
    for name, space in SPACES.items():
        f, _ = metric(**space)
        roots = horizons(lambda x: float(f(x)))
        ends = [0.05 if name in ('charged', 'tiled') else 0.3] + roots + [min(40, 3 * roots[-1])]
        for a, h, b in zip(ends, roots, ends[2:]):
            out.append(dict(space=name, horizon=h, a=(a + h) / 2, b=(h + b) / 2, F=tortoise(f, [h], (a + h) / 2, (h + b) / 2)))
    return out


def rays():
    rest = lambda name, r: float(metric(**SPACES.get(name, dict(throat=2)))[0](r) ** 0.5)
    eyes = [('hole', 8.0, rest('hole', 8.0), 0, (0.4, 1.9, 2.5)), ('hole', 1.2, 1, -np.sqrt(2 / 1.2), (0.3, 1.0, 1.6)),
            ('charged', 8.0, rest('charged', 8.0), 0, (1.2, 2.52)),
            ('charged', 0.9, 1, -np.sqrt(2 / 0.9 - 0.64 / 0.81), (0.2, 1.4)),
            ('throat', 5.0, 1, 0, (1.0, 2.6, 2.9)), ('bounce', 6.0, rest('bounce', 6.0), 0, (1.5, 2.3)),
            ('loops', 7.0, rest('loops', 7.0), 0, (0.8, 2.4)), ('core', 7.0, rest('core', 7.0), 0, (2.4,))]
    return [ray(name, r, E, float(p), psi) for name, r, E, p, psis in eyes for psi in psis]


def waves():
    one = lambda A, **more: collapse([(A, 5, 2.2)], **more)
    weak, strong = 0.16, 0.168
    for _ in range(14):
        middle = (weak + strong) / 2
        weak, strong = (weak, middle) if one(middle, n=1500)['hole'] else (middle, strong)
    return dict(critical=(weak + strong) / 2, curvature=[[A, one(A, n=6000)['curvature']] for A in (0.05, 0.1, 0.15)],
                mass=[[A, one(A, n=6000)['mass']] for A in (0.2, 0.3)])


PARTS = dict(tortoise=tortoises, rays=rays, falls=falls, dust=dust, evaporation=evaporation, bare=bare, universe=universe, wave=waves,
             axis=lambda: [axis(a, 11.0, psi) for a, psi in ((0.9, 1.2), (0.9, 2.5), (0.99, 2.66), (0.3, 2.6))])

if __name__ == '__main__':
    # All parts, or those that are named: python3 oracles/penrose.py rays dust
    file = Path(__file__).with_suffix('.json')
    found = {name: PARTS[name]() for name in sys.argv[1:] or PARTS}
    known = json.loads(file.read_text()) if file.exists() else {}
    file.write_text(json.dumps({k: {**known, **found}[k] for k in PARTS if k in {**known, **found}}, indent=1) + '\n')
    print(json.dumps(found))
