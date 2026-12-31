"""Numbers of surfaces, for src/views/loom/count.ts.

Homomorphisms into finite groups by counting them one by one; Verlinde's numbers from fusion matrices of
SU(2) at level k (Verlinde, Nucl. Phys. B 300 (1988) 360); Weil-Petersson volumes from Mirzakhani's recursion
in the form of integrals over geodesic lengths, as in Saad, Shenker and Stanford, 1903.11115, section 5, with
V_{1,1} = (L^2 + 4 pi^2)/48; sums over set partitions of Marolf and Maxfield, 2002.08950, eqs. 3.9 and 3.15.
Writes loom.json: python3 oracles/loom.py
"""
import itertools
import json
from fractions import Fraction
from functools import lru_cache
from pathlib import Path

import sympy as sp
from sympy.combinatorics import Permutation, PermutationGroup
from sympy.combinatorics.named_groups import AlternatingGroup, DihedralGroup, SymmetricGroup
from sympy.utilities.iterables import multiset_partitions


def homomorphisms(group, most):
    """Closed surfaces: 2g elements whose commutators multiply to 1, for g = 1 to `most`."""
    elements = [p.array_form for p in group.elements]
    index = {tuple(p): i for i, p in enumerate(elements)}
    times = [[index[tuple(b[x] for x in a)] for b in elements] for a in elements]
    n = len(elements)
    one = index[tuple(range(len(elements[0])))]
    back = [row.index(one) for row in times]
    commutators = [0] * n
    for a in range(n):
        for b in range(n):
            commutators[times[times[a][b]][times[back[a]][back[b]]]] += 1
    ways, out = [int(i == one) for i in range(n)], []
    for _ in range(most):
        new = [0] * n
        for x in range(n):
            for y in range(n):
                new[times[x][y]] += ways[x] * commutators[y]
        ways = new
        out.append(ways[one])
    return out


def blocks(k, spin, genus, ends):
    """Paths through fusion matrices: all spins of a handle, then one factor for each end."""
    size = range(k + 1)
    N = lambda a: sp.Matrix(k + 1, k + 1, lambda b, c: 1 if int(a + b + c) % 2 == 0 and abs(a - b) <= c <= min(a + b, 2 * k - a - b) else 0)
    handle = sum((N(a) * N(a) for a in size), sp.zeros(k + 1, k + 1))
    return int((handle**genus * N(spin) ** ends)[0, 0])


L = sp.symbols("L1:9")
t, x, y = sp.symbols("t x y")
P = sp.pi**2


@lru_cache(None)
def moment(k):
    """The integral of x^(2k+1) H(x, t) over x > 0, eq. 5.33 of Mirzakhani."""
    terms = (sp.zeta(2 * i) * (2 ** (2 * i + 1) - 4) * t ** (2 * k + 2 - 2 * i) / sp.factorial(2 * k + 2 - 2 * i) for i in range(k + 2))
    return sp.expand(sp.factorial(2 * k + 1) * sum(terms))


def double(p):
    total = 0
    for (a, b), c in sp.Poly(p, x, y).terms():
        a, b = a // 2, b // 2
        total += c * sp.factorial(2 * a + 1) * sp.factorial(2 * b + 1) / sp.factorial(2 * a + 2 * b + 3) * moment(a + b + 1).subs(t, L[0])
    return total / 2


@lru_cache(None)
def volume(g, n):
    if (g, n) == (0, 3):
        return sp.Integer(1)
    if (g, n) == (1, 1):
        return (L[0] ** 2 + 4 * P) / 48
    if n == 0:
        return sp.simplify(sp.diff(volume(g, 1), L[0]).subs(L[0], 2 * sp.pi * sp.I) / (2 * sp.pi * sp.I * (2 * g - 2)))
    put = lambda v, new: sp.sympify(v).subs(dict(zip(L, new)), simultaneous=True)
    rest, total = range(1, n), 0
    if g:
        total += double(sp.expand(put(volume(g - 1, n + 1), (x, y, *L[1:n]))))
    for h in range(g + 1):
        for r in range(n):
            for one in itertools.combinations(rest, r):
                two = [i for i in rest if i not in one]
                if 2 * h - 1 + len(one) > 0 and 2 * (g - h) - 1 + len(two) > 0:
                    total += double(sp.expand(put(volume(h, len(one) + 1), (x, *(L[i] for i in one))) * put(volume(g - h, len(two) + 1), (y, *(L[i] for i in two)))))
    for j in rest:
        v = put(volume(g, n - 1), (x, *(L[i] for i in rest if i != j)))
        for (a,), c in sp.Poly(sp.expand(v), x).terms():
            total += c * (moment(a // 2).subs(t, L[0] + L[j]) + moment(a // 2).subs(t, L[0] - L[j])) / 2
    return sp.expand(sp.integrate(sp.expand(total), (L[0], 0, L[0])) / L[0])


Q8 = PermutationGroup([Permutation([[0, 1, 2, 3], [4, 5, 6, 7]]), Permutation([[0, 4, 2, 6], [1, 7, 3, 5]])])
groups = {"S3": SymmetricGroup(3), "D4": DihedralGroup(4), "Q8": Q8, "A4": AlternatingGroup(4), "S4": SymmetricGroup(4), "A5": AlternatingGroup(5)}
lengths = [0.7, 2.3, 1.1, 3.0, 0.4]
kinds = [(0, 4), (0, 5), (1, 1), (1, 2), (1, 3), (2, 0), (2, 1), (2, 2), (3, 0), (3, 1)]


def sums(q, n):
    weight = Fraction(q * q, q - 1)
    total = sum((weight ** len(p) for p in multiset_partitions(list(range(n)))), Fraction(0)) if n else Fraction(1)
    return [q, n, str(total.numerator), str(total.denominator)]


def degree(v, d):
    c = sp.Rational(sp.simplify(v / sp.pi ** (2 * d)))
    return [str(c.p), str(c.q)]


out = {
    "homomorphisms": {name: [str(h) for h in homomorphisms(group, 4)] for name, group in groups.items()},
    "blocks": [[k, spin, g, n, str(blocks(k, spin, g, n))] for k in (1, 2, 3, 5, 8) for spin in {0, 1, min(2, k)} for g in range(4) for n in range(4) if 2 * g - 2 + n > 0],
    "volumes": [
        [g, n, *degree(volume(g, n).subs({s: 0 for s in L}) if n else volume(g, n), 3 * g - 3 + n), float(sp.N(volume(g, n).subs(dict(zip(L, lengths))), 17))]
        for g, n in kinds
    ],
    "lengths": lengths,
    "surfaces": [sums(q, n) for q in (2, 3, 10) for n in range(6)],
}
Path(__file__).with_suffix(".json").write_text(json.dumps(out, indent=1) + "\n")
for row in out["volumes"]:
    print(row)
