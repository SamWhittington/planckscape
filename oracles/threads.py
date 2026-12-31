"""BPS states of polynomial quadratic differentials P(z) dz^2, for src/views/threads.

A particle is a line of the flat metric |P| |dz|^2 from one simple zero of P to another (Shapere and Vafa,
hep-th/9910182, eqs. 4.3 and 5.1; Klemm et al., hep-th/9604034). Here they are found by brute force: from every
zero three threads are followed to infinity at 720 phases, and wherever the sector in which one ends jumps, the
phase of the jump is narrowed down by bisection. There the thread runs into another zero. Nothing is known here
of triangulations or of their flips. The wall of the cubic is solved from its periods in closed form. Writes
threads.json: python3 oracles/threads.py
"""
import json
from pathlib import Path

import numpy as np
from mpmath import arg, findroot, hyp2f1, mp, mpc, mpf, pi


def trace(zeros, i, m, theta, stride=0.025):
    """Follows the m-th thread of the zero i at each phase: end sector, nearest other zero, its distance, length there."""
    n, middle = len(zeros), zeros.mean()
    far = 12 * abs(zeros - middle).max()
    others = np.delete(np.arange(n), i)
    slope = np.prod(zeros[i] - zeros[others])  # P'(zero)
    angle = 2 / 3 * (theta - np.angle(slope) / 2 + np.pi * m)
    eps = 1e-4 * abs(zeros[others] - zeros[i]).min()
    z, u = zeros[i] + eps * np.exp(1j * angle), np.exp(1j * angle)
    length = 2 / 3 * np.sqrt(abs(slope)) * eps**1.5 * np.ones(len(theta))
    best, at, which = np.full(len(theta), np.inf), np.zeros(len(theta)), np.zeros(len(theta), int)
    live = np.ones(len(theta), bool)
    P = lambda z: np.prod(z[:, None] - zeros, axis=1)

    def way(z, u):  # dz/ds of unit length along exp(i theta) / sqrt(P), on the branch that goes on
        v = np.exp(1j * theta) / np.sqrt(P(z) + 0j)
        v /= abs(v)
        return np.where((v * np.conj(u)).real < 0, -v, v)

    for _ in range(4000):
        gap = abs(z[:, None] - zeros[others])
        near = gap.min(axis=1)
        closer = live & (near < best)
        best[closer], at[closer], which[closer] = near[closer], length[closer], others[gap.argmin(axis=1)][closer]
        h = stride * np.minimum(near, abs(z - zeros[i]) + 1e-9) * live
        k1 = way(z, u)
        k2 = way(z + h / 2 * k1, k1)
        k3 = way(z + h / 2 * k2, k2)
        k4 = way(z + h * k3, k3)
        # The length in the flat metric is one more equation of the same system.
        stages = (1, z), (2, z + h / 2 * k1), (2, z + h / 2 * k2), (1, z + h * k3)
        length += h / 6 * sum(w * np.sqrt(abs(P(x))) for w, x in stages)
        z, u = z + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4), k4
        live &= abs(z - middle) < far
        if not live.any():
            break
    k = np.rint(((n + 2) / 2 * np.angle(z - middle) - theta) / np.pi).astype(int) % (n + 2)
    return k, which, best, at


def states(zeros, count=720):
    found = {}
    grid = np.linspace(0, np.pi, count + 1) + 1.234e-4
    for i in range(len(zeros)):
        for m in range(3):
            k, *_ = trace(zeros, i, m, grid)
            jumps = np.nonzero(k[1:] != k[:-1])[0]
            if not len(jumps):
                continue
            low, high, left = grid[jumps].copy(), grid[jumps + 1].copy(), k[jumps]
            for _ in range(34):
                middle = (low + high) / 2
                same = trace(zeros, i, m, middle)[0] == left
                low, high = np.where(same, middle, low), np.where(same, high, middle)
            _, j, miss, length = trace(zeros, i, m, (low + high) / 2)
            assert (miss < 1e-4).all(), miss
            for a, b, c in zip(j, (low + high) / 2, length):
                found.setdefault(tuple(sorted((i, int(a)))), []).append((float(b % np.pi), float(c)))
    out = []
    for (i, j), seen in found.items():
        assert len(seen) == 2, "a line is found once from each of its ends"
        gap = abs(seen[0][0] - seen[1][0])
        assert min(gap, np.pi - gap) < 1e-6, seen
        out.append([i, j, seen[0][0], (seen[0][1] + seen[1][1]) / 2])
    return sorted(out, key=lambda s: s[2])


def wall():
    """Where the zero at 1/2 + iy lets three particles become two, with the other zeros of the cubic at 0 and 1.

    With P = x (x - 1) (x - c) the periods from 0 to c and from c to 1 are, up to one factor, c^2 F(c) and
    i (1 - c)^2 F(1 - c) with F(c) = 2F1(-1/2, 3/2; 3; c); on the wall their phases agree.
    """
    mp.dps = 30
    F = lambda c: hyp2f1(-0.5, 1.5, 3, c)
    phase = lambda y: 2 * arg(mpc(0.5, y) ** 2 * F(mpc(0.5, y))) - pi / 2
    return float(findroot(phase, mpf("0.23")))


def main():
    r = np.sqrt(3)
    named = {
        "z^3 - 3z": [0, r, -r],
        "z^3 + 1": [-1, 0.5 + r / 2 * 1j, 0.5 - r / 2 * 1j],
        "z^3 - 3z + 3 + 4i": np.roots([1, 0, -3, 3 + 4j]),
        "z^4 - 5z^2 + 4": [1, -1, 2, -2],
    }
    rng = np.random.default_rng(11)
    for n in (2, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6):
        while True:  # zeros that are not too close to one another
            z = rng.uniform(-1, 1, n) + 1j * rng.uniform(-1, 1, n)
            if min(abs(a - b) for k, a in enumerate(z) for b in z[:k]) > 0.35:
                break
        named[f"random {len(named)}, degree {n}"] = z
    out = []
    for name, zeros in named.items():
        zeros = np.array(zeros, complex)
        found = states(zeros)
        n = len(zeros)
        assert n - 1 <= len(found) <= n * (n - 1) // 2
        out.append({"name": name, "zeros": [[z.real, z.imag] for z in zeros], "states": found})
        print(f"{name:24} {len(found)} states at", [round(s[2], 4) for s in found])
    y = wall()
    print("the wall of the cubic at 1/2 + i", y, "(Shapere and Vafa: .231)")
    Path(__file__).with_suffix(".json").write_text(json.dumps({"cases": out, "wall": y}, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
