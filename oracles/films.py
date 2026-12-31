"""
Films of least area in hyperbolic space, ds^2 = (dx^2 + dy^2 + dz^2)/z^2, for the view `films`.

Between two circles round one axis the film is a surface of revolution (Krtous and Zelnikov, 1406.7659; Fonda, Giomi,
Salvio and Tonni, 1411.3608). Here it is found by its differential equation alone, from the top of the profile down to
the table, without the elliptic integrals that the view uses, and its area is summed along the way. The threads are
geodesics at right angles to it: how closely they run is found from the places of neighbouring threads.

    python oracles/films.py    writes films.json
"""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq


def branch(top, sense, low=1e-3):
    """
    The profile (rho, z) by its flat length, from rho = 1 at the height `top`, where it is level, outwards (sense 1)
    or inwards, until z = low. The integral of rho/z^2 is least where the way, with the angle psi, turns as the
    slope of ln(rho/z^2) across it; across, to the left, lies (-sin psi, cos psi).
    """
    def slope(_, y):
        r, z, psi, area = y
        return [np.cos(psi), np.sin(psi), -np.sin(psi) / r - 2 * np.cos(psi) / z, r / z**2]

    def table(_, y):
        return y[1] - low

    table.terminal = True
    return solve_ivp(slope, (0, 20), [1, top, 0 if sense > 0 else np.pi, 0], events=table, method="DOP853",
                     rtol=1e-12, atol=1e-13, dense_output=True)


def cut_off(top, low):
    """Ratio of the rims, and (length of the rims)/low - area above low."""
    rims, area = [], 0
    for sense in (1, -1):
        r, z, _, a = branch(top, sense, low).y[:, -1]
        # The film leaves the table upright: rho = R - sense z^2/(2R) + O(z^3).
        rims.append(brentq(lambda R: R - sense * z**2 / (2 * R) - r, 0.5 * r, 2 * r))
        area += a
    return rims[1] / rims[0], 2 * np.pi * (sum(rims) / low - area)


def film(top):
    """Ratio and F, the limit for low -> 0: what is left at low is linear in it, then quadratic."""
    rows = [np.array(cut_off(top, low)) for low in (4e-3, 2e-3, 1e-3)]
    twice = [2 * b - a for a, b in zip(rows, rows[1:])]
    return (4 * twice[1] - twice[0]) / 3


def crowding(top, s, d):
    """|k| at the flat length s of the outer profile, and how closely threads run there after the hyperbolic way d."""
    way = branch(top, 1).sol

    def film_(s, f):
        r, z, *_ = way(s)
        return np.array([r * np.cos(f), r * np.sin(f), z])

    def thread(s, f):
        r, z, psi, _ = way(s)
        n = np.array([-np.sin(psi) * np.cos(f), -np.sin(psi) * np.sin(f), np.cos(psi)])
        q = np.cosh(d) - n[2] * np.sinh(d)
        p = film_(s, f)
        return np.array([p[0] + z * n[0] * np.sinh(d) / q, p[1] + z * n[1] * np.sinh(d) / q, z / q])

    def patch(at, h=1e-4):
        """The hyperbolic area of the image of a small square."""
        a, b = (at(s + h, 0) - at(s - h, 0)) / (2 * h), (at(s, h) - at(s, -h)) / (2 * h)
        return np.linalg.norm(np.cross(a, b)) / at(s, 0)[2] ** 2

    r, z, psi, _ = way(s)
    # The curvature of the circle round the axis is n_z - z n_rho/rho.
    return abs(np.cos(psi) + z * np.sin(psi) / r), patch(film_) / patch(thread)


if __name__ == "__main__":
    rings = [dict(zip(("ratio", "F"), map(float, film(top)))) for top in (0.25, 0.45, 0.6)]
    threads = [
        {"way": d, **dict(zip(("bend", "crowd"), map(float, crowding(0.45, s, d))))}
        for s, d in ((0.05, 0.7), (0.2, -1.1), (0.3, 1.6))
    ]
    out = {
        "rings": rings,
        "threads": threads,
        # Two rims of radius 1: distances of the middles, by closed forms with 30 digits.
        "snap": 2.1953355103731,
        "last": 2.2564445767540,
        # Triangulated by another program (numpy, other nets, extrapolated); 2 * 3.728 in 1411.3608.
        "ellipse": {"2": 7.4523, "1.5": 6.6732},
    }
    Path(__file__).with_suffix(".json").write_text(json.dumps(out, indent=2) + "\n")
    print(json.dumps(out, indent=2))
