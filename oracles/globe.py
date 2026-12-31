"""The answer of a sphere with a black hole behind it, rays around the hole, and the ring in a lens, for
src/views/globe (radius of anti-de Sitter space 1, G = c = 1).

Hashimoto, Kinoshita and Murata, 1811.12617: metric (SchAdS4), wave equation (scalareq0), the response as the
coefficient of 1/r^3 (phiinf0), null geodesics (dotrsq), the photon sphere (ellps), the lens (lenstrans0) in
geodesic polar coordinates about the point of observation. The wave equation is solved as a boundary value
problem by Chebyshev collocation, the rays by quadrature in 30 digits. Writes globe.json (about two minutes):
python3 oracles/globe.py
"""
import json
from pathlib import Path

import mpmath as mp
import numpy as np
from numpy.polynomial import polynomial as P
from scipy.special import eval_legendre


def cheb(n):
    """Chebyshev points on [-1, 1] and the matrix of the derivative (Trefethen 2000)."""
    x = np.cos(np.pi * np.arange(n + 1) / n)
    c = np.r_[2, np.ones(n - 1), 2] * (-1.0) ** np.arange(n + 1)
    X = np.tile(x, (n + 1, 1)).T
    D = np.outer(c, 1 / c) / (X - X.T + np.eye(n + 1))
    return x, D - np.diag(D.sum(1))


def answers(ells, w, rh, n=260):
    """G for a list of l. phi = exp(i w s) chi, ds = dx / h, x = 1 / r; chi = 1 - i w x - l(l+1) x^2 / 2 + x^3 y
    is smooth at the horizon, and G = y(0) + the third coefficient of exp(i w s) (1 - i w x - ...)."""
    mu = rh * (1 + rh**2)
    h, dh = np.array([1, 0, 1, -mu], complex), np.array([0, 2, -3 * mu], complex)
    x, D = cheb(n)
    x = (x + 1) / 2 / rh
    D = D * 2 * rh
    X, H, dH = np.diag(x), P.polyval(x, h), P.polyval(x, dh)
    base = np.diag(x * H) @ D @ D + np.diag(4 * H + x * dH + 2j * w * x) @ D + np.diag(3 * dH + 4j * w)
    out = []
    for l in ells:
        L = l * (l + 1)
        A = np.array([1, -1j * w, -L / 2])
        # x h A'' + (x h' + 2 i w x - 2 h) A' - (2 i w + L x) A, whose first three coefficients vanish
        rest = P.polymul([0, 1], P.polymul(h, P.polyder(A, 2)))
        rest = P.polyadd(rest, P.polymul(P.polysub(P.polyadd(P.polymul([0, 1], dh), [0, 2j * w]), 2 * h), P.polyder(A)))
        rest = P.polysub(rest, P.polymul([2j * w, L], A))
        assert np.abs(rest[:3]).max() < 1e-6 * abs(w) ** 3
        y = np.linalg.solve(base - L * X, -P.polyval(x, rest[3:]))
        # exp(i w (x - x^3 / 3 + ...)) = 1 + a x + a^2 x^2 / 2 + (a^3 / 6 - a / 3) x^3
        a = 1j * w
        out.append(y[-1] + a**3 / 6 - a / 3 + A[1] * a**2 / 2 + A[2] * a)
    return np.array(out)


def empty(l, w):
    """The same without a hole, from Gamma functions (the spectrum is w = l + 3 + 2 n)."""
    g = mp.gamma
    return mp.mpf(8) / 3 * g((l + 3 - w) / 2) * g((l + 3 + w) / 2) / g((l - w) / 2) / g((l + w) / 2)


def ray(b, rh):
    """Angle and time from edge to edge of the ray with l / w = b, and the closest radius."""
    mu, b = mp.mpf(rh) * (1 + mp.mpf(rh) ** 2), mp.mpf(b)
    F = lambda r: r**2 + 1 - mu / r
    r0 = max(mp.re(z) for z in mp.polyroots([1 - b**2, 0, -(b**2), b**2 * mu], maxsteps=200, extraprec=60))
    # r = r0 / (1 - u^2): the root at r0 is gone
    speed = lambda u: 4 * u * r0 / (1 - u * u) ** 2 / mp.sqrt(1 - b**2 * F(r0 / (1 - u * u)) / (r0 / (1 - u * u)) ** 2)
    cut = [mp.mpf(10) ** -10, 0.01, 0.1, 0.5, 1 - mp.mpf(10) ** -10]
    angle = mp.quad(lambda u: speed(u) * b * (1 - u * u) ** 2 / r0**2, cut)
    time = mp.quad(lambda u: speed(u) / F(r0 / (1 - u * u)), cut)
    return angle, time


def photon(rh):
    return rh * (rh**2 + 1) / ((rh**2 + mp.mpf(1) / 3) * mp.sqrt(rh**2 + mp.mpf(4) / 3))


def reach(angle, rh):
    """The ray that goes round by this angle."""
    edge = photon(mp.mpf(rh))
    b = lambda q: edge + (1 - edge) * mp.exp(-q)
    lo, hi = mp.mpf("0.02"), mp.mpf(18)
    for _ in range(46):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if ray(b(mid), rh)[0] < angle else (lo, mid)
    return b(lo), ray(b(lo), rh)[1]


def drive(l, pitch):
    """The flash drives angular momenta up to the pitch + 8 evenly, and those beyond pitch + 42 not at all."""
    u = np.clip((l - pitch - 8) / 34, 1e-9, 1 - 1e-9)
    return 1 / (1 + np.exp(np.clip(1 / (1 - u) - 1 / u, -600, 600)))


def ring(rh, pitch, cases, damp=0.35, width=0.25, step=0.25):
    """Where the image is brightest, |s| = sin of the angle, for cases (time, angle of the lens from the point
    opposite the flash, radius of the lens). The flash is exp(-i pitch t - t^2 / 2 width^2)."""
    W = pitch + step * np.arange(-80, 81) + 1j * damp
    ells = np.arange(int(pitch) + 42)
    G = np.array([answers(ells, w, rh) for w in W])
    out = []
    for time, off, size in cases:
        a = (np.exp(-((W - pitch) ** 2) * width**2 / 2 - 1j * W * time)[:, None] * G).sum(0) * drive(ells, pitch) * (2 * ells + 1)
        t = (np.arange(121) - 60) / 60 * size
        X, Y = np.meshgrid(t, t, indexing="ij")
        r = np.hypot(X, Y) + 1e-12
        away = np.pi - off
        c = np.cos(r) * np.cos(away) + np.sin(r) * X / r * np.sin(away)
        O = sum(a[l] * eval_legendre(l, c) for l in ells) * np.where(r < size, np.cos(np.pi * r / 2 / size) ** 2, 0)
        s = np.linspace(-1, 1, 2001)
        I = np.abs(np.exp(1j * pitch * np.outer(s, t)) @ O.sum(1)) ** 2
        out.append({"time": time, "off": off, "size": size, "s": round(float(s[I.argmax()]), 4)})
    return out


def wave(rh, pitch, times, angles, damp=0.4, width=0.25, step=0.125):
    """The response at some angles from the flash, by the root of its mean square over the sphere."""
    W = pitch + step * np.arange(-176, 177) + 1j * damp
    ells = np.arange(int(pitch) + 42)
    G = np.array([answers(ells, w, rh) for w in W])
    out = []
    for time in times:
        a = (np.exp(-((W - pitch) ** 2) * width**2 / 2 - 1j * W * time)[:, None] * G).sum(0) * drive(ells, pitch) * (2 * ells + 1)
        mean = np.sqrt((np.abs(a) ** 2 / (2 * ells + 1)).sum())
        O = sum(a[l] * eval_legendre(l, np.cos(angles)) for l in ells) / mean
        out.append({"time": time, "mean": mean * step, "wave": [[z.real, z.imag] for z in O]})
    return {"hole": rh, "pitch": pitch, "angles": angles, "at": out}


if __name__ == "__main__":
    mp.mp.dps = 30
    answer = []
    for rh in (0.1, 0.3, 0.7, 1.2):
        for w in (80 + 0.35j, 40 + 0.35j, 109 + 0.35j):
            for l in (0, 25, 50, 75, 100, 140):
                n = 540 if rh < 0.2 else 300
                g, finer = (answers([l], w, rh, k)[0] for k in (n, n + 60))
                size = abs(w) ** 3 + l**3
                assert abs(g - finer) < 1e-7 * size, (rh, w, l, g, finer)
                answer.append({"hole": rh, "l": l, "w": [w.real, w.imag], "G": [finer.real, finer.imag]})
    nothing = [{"l": l, "w": [30, 0.5], "G": [float(z.real), float(z.imag)]} for l in (0, 1, 13, 60, 91) for z in [empty(l, mp.mpc(30, 0.5))]]
    rays = []
    for rh in (0.15, 0.3, 0.5, 1.0):
        for turns in (1.2, 1.5, 3, 4):
            b, time = reach(turns * mp.pi, rh)
            rays.append({"hole": rh, "turns": turns, "b": float(b), "time": float(time)})
    photons = [{"hole": rh, "b": float(photon(mp.mpf(rh)))} for rh in (0.05, 0.15, 0.3, 0.5, 1.0, 1.2)]
    rings = {
        "0.3": ring(0.3, 80, [(7.5539, 0, 0.6), (8.8911, 0, 0.6), (9.17244, 0.4, 0.6), (4.03, 1.0, 0.5)]),
        "0.15": ring(0.15, 80, [(5.8908, 0, 0.6), (8.1917, 0, 0.6)]),
    }
    waves = wave(0.3, 80, [1.5, 4.0, 7.554, 12.0], [0.7, 1.1, 1.4, 1.9, 2.3, 2.8, 3.1])
    path = Path(__file__).with_suffix(".json")
    path.write_text(json.dumps({"answer": answer, "empty": nothing, "rays": rays, "photon": photons, "rings": rings, "waves": waves}, indent=1) + "\n")
