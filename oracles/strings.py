"""Gravitational waves of a loop of string whose motion is known in closed form, for src/views/strings/.

Allen, Casper and Ottewill, gr-qc/9405037: a runs up and down a line, b round a circle. The integrals of
Damour and Vilenkin's form are then elementary functions and Bessel functions. Power by G mu^2 in each harmonic;
their sum must be the published 39.0025. Writes strings.json: python3 oracles/strings.py
"""
import json
from pathlib import Path

import numpy as np
from scipy.special import jv, jvp


def tones(count, nodes=600):
    m = np.arange(1, count + 1)
    k = 2 * np.pi * m
    total = np.zeros(count)
    for c, w in zip(*np.polynomial.legendre.leggauss(nodes)):
        s = np.sqrt(1 - c * c)
        up = (np.exp(1j * k * (1 - c) / 2) - 1) / (1j * k * (1 - c))
        down = np.exp(-1j * k * c) * (np.exp(1j * k * (1 + c)) - np.exp(1j * k * (1 + c) / 2)) / (1j * k * (1 + c))
        U = np.array([-s * (up - down), 0 * up])
        V = np.array([c * jv(m, m * s) / s, 1j * jvp(m, m * s)])
        size = (abs(U) ** 2).sum(0) * (abs(V) ** 2).sum(0)
        total += w * 2 * np.pi * 8 * np.pi * m**2 * (size + abs((U.conj() * V).sum(0)) ** 2 - abs((U * V).sum(0)) ** 2)
    return total


if __name__ == "__main__":
    P = tones(800)
    m = np.arange(1, 801)
    # The tail goes like c1 m^(-5/3) + c2 m^-2 + c3 m^(-7/3): fitted, and summed to infinity by Euler and Maclaurin.
    powers = np.array([5 / 3, 2, 7 / 3])
    far = m > 300
    fit = np.linalg.lstsq(m[far, None] ** -powers, P[far], rcond=None)[0]
    gamma = P.sum() + float((fit * 800.5 ** (1 - powers) / (powers - 1)).sum())
    print("all tones", gamma, "published 39.0025")
    assert abs(gamma - 39.0025) < 1e-3
    out = {"tones": [{"m": int(i), "power": float(P[i - 1])} for i in (1, 2, 5, 12, 30)], "all": gamma}
    Path(__file__).with_suffix(".json").write_text(json.dumps(out, indent=1) + "\n")
    print(out)
