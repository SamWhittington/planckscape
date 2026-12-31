"""The universe whose only matter is a particle on a figure-eight knot, for src/views/knot/.

Geometry: Hilden, Lozano and Montesinos, J. Math. Sci. Univ. Tokyo 2 (1995) 501. The group of the knot is
<a, b | w a = b w>, w = a^-1 b a b^-1; both generators are turns by the angle alpha. For each angle this
program finds the representation from the relation alone, in SL(2, C), and from it the length of the longitude;
the volume then follows from Schlaefli's formula. Volumes at 2 pi / n are compared with SnapPy, if it is there.
Amplitude: Collier, Eberhardt and Zhang 2401.13900, eq. 4.10, with Faddeev's integral for the double sine, in
mpmath. Writes knot.json: python3 oracles/knot.py
"""
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from mpmath import acosh, cos, exp, findroot, inf, log, matrix, mp, mpc, mpf, pi, quad, sinh, sqrt

mp.dps = 25


def inverse(m):
    return matrix([[m[1, 1], -m[0, 1]], [-m[1, 0], m[0, 0]]])


def longitude(alpha):
    """Half the complex length of the longitude, from Riley's representation."""
    m = exp(1j * alpha / 2)
    A = matrix([[m, 1], [0, 1 / m]])
    B = lambda y: matrix([[m, 0], [y, 1 / m]])

    def miss(y):
        b = B(y)
        w = inverse(A) * b * A * inverse(b)
        return (w * A - b * w)[0, 1]

    # At the cusp y is a sixth root of unity (Riley 1975): followed from there.
    y = mpc(0.5, sqrt(3) / 2)
    steps = 40
    for i in range(steps + 1):
        m = exp(1j * alpha / 2 * i / steps)
        A = matrix([[m, 1], [0, 1 / m]])
        y = findroot(miss, y, tol=1e-30, maxsteps=60)
    b = B(y)
    w = inverse(A) * b * A * inverse(b)
    # The word read backwards; their product commutes with a and is the longitude.
    v = inverse(b) * A * b * inverse(A)
    long = v * w
    return acosh((long[0, 0] + long[1, 1]) / 2)


def sine(z, b):
    """log S_b(z) for 0 < Re z < Q."""
    Q = b + 1 / b
    f = lambda t: (sinh((2 * z - Q) * t) / (2 * sinh(b * t) * sinh(t / b)) - (2 * z - Q) / (2 * t)) / t
    end = mpf(6)
    points = [mpf(10) ** -8, 1, 2, 4, end]
    tail = lambda t: sinh((2 * z - Q) * t) / (2 * sinh(b * t) * sinh(t / b)) / t
    return -(quad(f, points) + quad(tail, [end, 12, 24, 60]) - (2 * z - Q) / (2 * end))


def amplitude(pair):
    mp.dps = 11
    alpha, b = map(mpf, pair)
    b, Q, h, tilt = mpf(b), mpf(b) + 1 / mpf(b), alpha / (2 * pi * mpf(b)), mpf("0.1")

    def f(s):
        x = s * exp(1j * tilt)
        z = Q / 2 + 1j * x
        return (exp(sine(z + h, b) + sine(z - h, b)) * exp(1j * tilt)).real

    return sqrt(2) * 2 * quad(f, [0, 1.5, 3, 6], maxdegree=5)


if __name__ == "__main__":
    way = [{"alpha": float(a), "length": float(abs(2 * longitude(a).real))} for a in (0.3, 0.8, pi / 2, 1.9)]
    # d(volume) = -(1/2) length d(alpha), and no volume at the flat angle.
    half = lambda t: acosh(1 + cos(t) - cos(2 * t)).real
    volumes = [{"alpha": float(2 * pi / n), "volume": float(quad(half, [2 * pi / n, 1.8, 2, 2 * pi / 3]))} for n in (4, 5, 6, 8, 10)]
    try:
        import snappy

        for v, n in zip(volumes, (4, 5, 6, 8, 10)):
            M = snappy.Manifold("4_1")
            M.dehn_fill((n, 0))
            assert abs(float(M.volume()) - v["volume"]) < 1e-9, (n, M.volume(), v)
    except ImportError:
        print("SnapPy is not there: volumes not compared")
    pairs = ((0, 1), (0, 0.6), (1.2, 0.6), (0.5, 0.45))
    with ProcessPoolExecutor() as pool:
        values = [{"alpha": a, "b": b, "Z": float(z)} for (a, b), z in zip(pairs, pool.map(amplitude, pairs))]
    Path(__file__).with_suffix(".json").write_text(json.dumps({"ways": way, "volumes": volumes, "amplitudes": values}, indent=1) + "\n")
    print(json.dumps(way), json.dumps(volumes), json.dumps(values))
