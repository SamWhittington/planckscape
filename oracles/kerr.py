"""Light around rotating, charged black holes, for src/light/kerr.ts (G = c = M = 1).

Hamilton's equations in Cartesian Kerr-Schild coordinates, H = (eta^{mn} - f l^m l^n) p_m p_n / 2, by an
adaptive method of order 8. This knows only the metric: no Carter constant, no separation, no Mino time.
The observers' frames are built from the metric too. Writes kerr.json: python3 oracles/kerr.py
"""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp


def metric(r, th, a, q2):
    """Boyer-Lindquist, in the order t, r, theta, phi."""
    s2, S, D = np.sin(th) ** 2, r * r + (a * np.cos(th)) ** 2, r * r - 2 * r + a * a + q2
    m, g = 2 * r - q2, np.zeros((4, 4))
    g[0, 0], g[1, 1], g[2, 2] = -(1 - m / S), S / D, S
    g[0, 3] = g[3, 0] = -a * m * s2 / S
    g[3, 3] = (r * r + a * a + a * a * m * s2 / S) * s2
    return g


def momentum(r, th, a, q2, look, fall):
    """p_mu of the light with frequency 1 that an observer without angular momentum sees towards `look`."""
    g = metric(r, th, a, q2)
    up, D = np.linalg.inv(g), r * r - 2 * r + a * a + q2
    # The observer: at rest above the hole (u proportional to dt), or falling with E = 1, L = 0.
    u = np.array([-1.0, 0, 0, 0]) if not fall else np.array([-1, -np.sqrt((2 * r - q2) * (r * r + a * a)) / D, 0, 0])
    u = up @ u
    u /= np.sqrt(-u @ g @ u)
    frame = []
    for v in (np.array([0, 0, 1.0, 0]), np.array([0, 0, 0, 1.0]), np.array([0, 1.0, 0, 0])):
        for e, sign in [(u, -1)] + [(f, 1) for f in frame]:
            v = v - sign * (v @ g @ e) * e
        frame.append(v / np.sqrt(v @ g @ v))
    south, east, out = frame
    out *= np.sign(D)  # inside the horizon r is a time, and the part of d/dr in space points inwards
    k = u - look[0] * out - look[1] * south - look[2] * east
    return g @ k


def rays(a, q2, r0, th0, look, fall, unit=False):
    """Passages through the equator (r, azimuth) and the direction far away, or None if it is dark."""
    pt, pr, pth, pph = momentum(r0, th0, a, q2, look, fall)
    if unit:  # the same ray, with the energy 1 far away: very blue light would take too long to get there
        pt, pr, pth, pph = np.array([pt, pr, pth, pph]) / abs(pt)
    D, E, L = r0 * r0 - 2 * r0 + a * a + q2, -pt, pph
    # To Kerr-Schild: dT = dt + (2 r - q2)/D dr, dPhi = dphi + a/D dr, X + iY = (r + i a) exp(i Phi) sin(theta).
    prk = pr + ((2 * r0 - q2) * E - a * L) / D
    root = np.sqrt(1 - a * a - q2)
    twist = lambda r: a / (2 * root) * np.log(abs((r - 1 - root) / (r - 1 + root)))
    lead = 0 if fall else twist(r0)  # who falls has azimuth 0 in the coordinate that stays regular
    z, s, c = (r0 + 1j * a) * np.exp(1j * lead) * np.sin(th0), np.sin(th0), np.cos(th0)
    zr, zt = np.exp(1j * lead) * s, (r0 + 1j * a) * np.exp(1j * lead) * c
    J = np.array([[zr.real, zr.imag, c], [zt.real, zt.imag, -r0 * s], [-z.imag, z.real, 0]])
    p = np.linalg.solve(J, [prk, pth, L])
    hole = 1 + root

    def radius(x, y, zz):
        d = x * x + y * y + zz * zz - a * a
        return np.sqrt(0.5 * (d + np.sqrt(d * d + 4 * a * a * zz * zz)))

    def H(x, p):
        r = radius(*x)
        k = r * r + a * a
        f = r * r * (2 * r - q2) / (r**4 + a * a * x[2] ** 2)
        l = E + ((r * x[0] + a * x[1]) * p[0] + (r * x[1] - a * x[0]) * p[1]) / k + x[2] * p[2] / r
        return 0.5 * (-E * E + p @ p - f * l * l)

    def rhs(_, y):
        out = np.empty(6)
        for i in range(6):  # exact derivatives, by a complex step
            q = y.astype(complex)
            q[i] += 1e-40j
            out[i] = H(q[:3], q[3:]).imag / 1e-40
        return np.concatenate([-out[3:], out[:3]])  # backwards in time

    equator = lambda _, y: y[2]
    far = lambda _, y: y[0] ** 2 + y[1] ** 2 + y[2] ** 2 - 1e12
    near = lambda _, y: (radius(*y[:3]) - 1.0002 * hole) if not inside[0] else 1.0
    far.terminal = near.terminal = True
    near.direction = -1
    inside = [r0 < hole]
    y, passages, t = np.array([z.real, z.imag, r0 * c, *p]), [], 0
    if inside[0]:  # first out through the horizon, if the light came that way
        out = lambda _, y: radius(*y[:3]) - 1.001 * hole
        out.terminal = True
        run = solve_ivp(rhs, (0, 400), y, method="DOP853", rtol=1e-12, atol=1e-13, events=[out, equator])
        if not len(run.t_events[0]):
            return [], None
        passages += [e for e in run.y_events[1]]
        inside[0], y = False, run.y[:, -1]
    run = solve_ivp(rhs, (0, 1e7), y, method="DOP853", rtol=1e-12, atol=1e-13, events=[far, near, equator])
    passages += [e for e in run.y_events[2]]
    found = []
    for e in passages:
        r = radius(*e[:3])
        if r > hole:
            found.append([r, float(np.angle((e[0] + 1j * e[1]) / (r + 1j * a)) - twist(r))])
    if not len(run.t_events[0]):
        return found, None
    v = rhs(0, run.y[:, -1])[:3]
    return found, [float(x) for x in v / np.linalg.norm(v)]


def main():
    rng, cases = np.random.default_rng(7), []
    holes = [(0.0, 0.0), (0.5, 0.0), (0.94, 0.0), (0.998, 0.0), (0.6, 0.5), (0.0, 0.9), (-0.7, 0.2)]
    for a, q2 in holes:
        for k in range(12):
            fall = k % 3 == 2
            hole = 1 + np.sqrt(1 - a * a - q2)
            inner = 1 - np.sqrt(1 - a * a - q2)
            r = rng.uniform(inner + 0.35 * (hole - inner), hole) if k % 6 == 5 else rng.uniform(1.3 * hole, 30)
            th = rng.uniform(0.2, 2.9)
            b = rng.normal(size=3) if fall else np.array([-1, *rng.uniform(-9, 9, 2) / max(r, 7)])
            look = b / np.linalg.norm(b)
            passages, far = rays(a, q2, r, th, look, fall)
            cases.append(dict(a=a, q2=q2, r=r, th=th, look=list(look), fall=fall, passages=passages[:4], far=far))
    for a, q2 in [(0.94, 0.0), (0.5, 0.25), (0.3, 0.0), (0.0, 0.0)]:  # where a fall ends
        root = np.sqrt(1 - a * a - q2)
        for k in range(6):
            r, th, b = max(1 - root + 0.008 * root, 0.04) * (1 + 0.3 * (k % 2)), rng.uniform(0.2, 2.9), rng.normal(size=3)
            look = b / np.linalg.norm(b)
            passages, far = rays(a, q2, r, th, look, True, unit=True)
            cases.append(dict(a=a, q2=q2, r=r, th=th, look=list(look), fall=True, passages=passages[:4], far=far))
    Path(__file__).with_suffix(".json").write_text(json.dumps(cases, separators=(",", ":")) + "\n")
    print(len(cases), "rays,", sum(c["far"] is None for c in cases), "dark,", sum(len(c["passages"]) for c in cases), "passages")


if __name__ == "__main__":
    main()
