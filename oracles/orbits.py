"""Circular orbits, circling light and the disc of a rotating hole, for src/light/orbits.ts (G = c = M = 1).

Closed forms of the literature with 40 digits, typed from the papers and not from our code. Writes
orbits.json: python3 oracles/orbits.py
"""
import json
from pathlib import Path

from mpmath import acos, cbrt, cos, diff, ellipk, ellippi, findroot, log, mp, mpf, pi, quad, radians, sin, sqrt

mp.dps = 40


def light_circle(a, sign):
    """Bardeen, Press and Teukolsky 1972, eq. 2.18; sign -1 with the spin."""
    return 2 * (1 + cos(mpf(2) / 3 * acos(sign * a)))


def last_stable(a):
    """The same, eq. 2.21."""
    z1 = 1 + cbrt(1 - a * a) * (cbrt(1 + a) + cbrt(1 - a))
    z2 = sqrt(3 * a * a + z1 * z1)
    return 3 + z2 - sqrt((3 - z1) * (3 + z1 + 2 * z2))


def bound(r, a):
    """Conserved numbers of light that stays at r: Gralla and Lupsasca, 1910.12881, eqs. 38 and 39."""
    D = r * r - 2 * r + a * a
    return a + r / a * (r - 2 * D / (r - 1)), r**3 / a**2 * (4 * D / (r - 1) ** 2 - r)


def echo(r, a):
    """Growth, turn and delay per half turn: Gralla and Lupsasca, 1910.12873, eqs. 45 to 48."""
    lam, eta = bound(r, a)
    d = (1 - (eta + lam**2) / a**2) / 2
    up, um = d + sqrt(d * d + eta / a**2), d - sqrt(d * d + eta / a**2)
    D = r * r - 2 * r + a * a
    k, w = up / um, sqrt(-um * a * a)
    half = 2 * ellipk(k) / w
    growth = 4 * r * sqrt(1 - D / (r * (r - 1) ** 2)) * ellipk(k) / w
    turn = a * (2 * r - a * lam) / D * half + lam * 2 * ellippi(up, k) / w
    # The integral of a^2 cos^2 over half a turn, by quadrature.
    cos2 = quad(lambda x: up * sin(x) ** 2 / (w * sqrt(1 - k * sin(x) ** 2)), [-pi / 2, 0, pi / 2])
    delay = (r * r + a * a) * (r * r + a * a - a * lam) / D * half + a * (lam - a) * half + a * a * cos2
    return growth, turn, delay


def disc_flux(r, a):
    """Page and Thorne 1974, eq. 15n: energy per face, time and area, for one unit of matter per time."""
    x, x0 = sqrt(r), sqrt(last_stable(a))
    t = acos(a) / 3
    x1, x2, x3 = 2 * cos(t - pi / 3), 2 * cos(t + pi / 3), -2 * cos(t)
    term = lambda p, q, s: 3 * (p - a) ** 2 / (p * (p - q) * (p - s)) * log((x - p) / (x0 - p))
    f = x - x0 - 3 * a / 2 * log(x / x0) - term(x1, x2, x3) - term(x2, x1, x3) - term(x3, x1, x2)
    return 3 / (8 * pi) * f / (x**4 * (x**3 - 3 * x + 2 * a))


def energy(r, a):
    return (r**1.5 - 2 * sqrt(r) + a) / (r**0.75 * sqrt(r**1.5 - 3 * sqrt(r) + 2 * a))


def shadow(a, inclination):
    """Width and height of the shadow for a distant observer at this angle from the axis."""
    s, c = sin(inclination), cos(inclination)

    def north2(r):
        lam, eta = bound(r, a)
        return eta + (a * c) ** 2 - (lam * c / s) ** 2

    east = lambda r: -bound(r, a)[0] / s
    lo, hi = light_circle(a, -1), light_circle(a, 1)
    grid = [lo + (hi - lo) * mpf(k) / 400 for k in range(401)]
    ends = [findroot(north2, p, solver="anderson") for p in zip(grid, grid[1:]) if north2(p[0]) * north2(p[1]) < 0]
    top = findroot(lambda r: diff(north2, r), sum(ends) / 2)
    return abs(east(ends[0]) - east(ends[-1])), 2 * sqrt(north2(top))


def main():
    f = float
    out = {
        "circles": [[f(a), f(light_circle(a, -1)), f(light_circle(a, 1)), f(last_stable(a))] for a in map(mpf, ("0.0001", "0.3", "0.5", "0.9", "0.998"))],
        "circling": [[r, *(f(x) for x in bound(mpf(r), mpf("0.94")))] for r in (2, 3)],
        "echo": [f(x) for x in echo(mpf("2.35"), mpf("0.94"))],
        "flux": [
            [f(a), f(disc_flux(2 * last_stable(a), a)), f(findroot(lambda r: diff(lambda x: disc_flux(x, a), r), guess)), f(1 - energy(last_stable(a), a))]
            for a, guess in ((mpf("1e-6"), 9.5), (mpf("0.9"), 3.4), (mpf("0.998"), 1.6))
        ],
        "shadow": [[f(a), d, *(f(x) for x in shadow(a, radians(d)))] for a, d in ((mpf("0.94"), 17), (mpf("0.5"), 60), (mpf("0.99"), 80))],
    }
    Path(__file__).with_suffix(".json").write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out))


if __name__ == "__main__":
    main()
