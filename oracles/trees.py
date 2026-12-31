"""Golden numbers for the view "A sphere sewn from two trees", written from the literature:

  half      the walk (L, R) at half its time. Two Brownian motions of variance t and correlation -cos(theta),
            theta = pi gamma^2 / 4, kept in the quadrant and returning to 0 at the time 1, are one motion in a
            cone of angle theta. Its density at the time 1/2 goes as the square of the heat kernel from the tip,
            r^(2 nu) sin(nu phi)^2 exp(-2 r^2) r dr dphi, nu = pi/theta (Banuelos and Smits 1997;
            Denisov and Wachtel 2015). Means of L = r sin(theta - phi), L^2 and L R by quadrature.
  maps      rooted planar maps with n edges, 2 3^n (2n)! / (n! (n+2)!) (Tutte 1963), and those with a spanning
            tree, C_n C_(n+1) (Mullin 1967).
  kpz       1 - Delta of a line in the original form of Knizhnik, Polyakov and Zamolodchikov (1988):
            Delta = (sqrt(1 - c + 24 x) - sqrt(1 - c)) / (sqrt(25 - c) - sqrt(1 - c)), x = 1/2.
"""
import json
from math import comb, factorial
from pathlib import Path
from mpmath import mp, mpf, pi, sqrt, sin, exp, quad, inf

mp.dps = 25


def gamma(c):
    q = sqrt((25 - mpf(c)) / 6)
    return q - sqrt(q * q - 4)


def half(c):
    theta = pi * gamma(c) ** 2 / 4
    nu = pi / theta
    radial = lambda k: quad(lambda r: r ** (2 * nu + 1 + k) * exp(-2 * r * r), [0, 1, 3, inf])
    angular = lambda f: quad(lambda p: f(p) * sin(nu * p) ** 2, [0, theta / 2, theta])
    r0, a0 = radial(0), angular(lambda p: 1)
    return {
        "c": c,
        "L": float(radial(1) / r0 * angular(lambda p: sin(theta - p)) / a0),
        "LL": float(radial(2) / r0 * angular(lambda p: sin(theta - p) ** 2) / a0),
        "LR": float(radial(2) / r0 * angular(lambda p: sin(theta - p) * sin(p)) / a0),
    }


catalan = lambda n: comb(2 * n, n) // (n + 1)
cs = [-20, -7, -2, 0, 0.8]
gold = {
    "half": [half(c) for c in cs],
    "maps": [
        {"edges": n, "rooted": 2 * 3**n * factorial(2 * n) // (factorial(n) * factorial(n + 2)), "treed": catalan(n) * catalan(n + 1)}
        for n in range(1, 6)
    ],
    "kpz": [
        {"c": c, "power": float(1 - (sqrt(13 - c) - sqrt(1 - mpf(c))) / (sqrt(25 - mpf(c)) - sqrt(1 - mpf(c))))}
        for c in cs
    ],
}
# Two independent excursions are the case c = -2: means 2 sqrt(2/pi) / 2 and 3/4.
assert abs(gold["half"][2]["L"] - float(sqrt(2 / pi))) < 1e-12 and abs(gold["half"][2]["LL"] - 0.75) < 1e-12
Path(__file__).with_suffix(".json").write_text(json.dumps(gold, indent=1) + "\n")
print(json.dumps(gold))
