"""The flow of Newton's constant and of the cosmological constant with the scale k, in the Einstein-Hilbert truncation.

t = ln k, g = G k^2, l = lambda = Lambda / k^2; four dimensions, de Donder gauge with alpha = 1, the optimised cutoff
R_k = (k^2 - z) theta(k^2 - z). Codello, Percacci, Rahmede 0805.2909 (version of August 2013), section IV: with
eta = d ln G / dt (minus the eta of that paper, which is d ln Z / dt) and L = (dLambda/dt) / k^2 = dl/dt + 2 l, always
    eta = g (B1 + B2 eta + B3 L),    dg/dt = (2 + eta) g,    dl/dt = -(2 - eta) l + (g/2) (A1 + A2 eta + A3 L),
and the cutoff types differ in the six functions of l alone. They are derived here a second time, from the traces over
the spins of the fields on a sphere ("derive"), and compared with the beta functions that are printed in the paper.
One loop: A2 = A3 = B2 = B3 = 0. Perturbative: besides, A1 and B1 at l = 0.
Matter: Dona, Eichhorn, Percacci 1311.2898, version 4, eqs. "generallambda", "generalg" and the anomalous dimensions.
Our universe: Reuter and Weyer hep-th/0410119, section 3.2, eqs. "25", "26-0" and "100". Names of equations in quotation
marks are the labels in the sources of the papers.
Writes flow.json: python3 oracles/flow.py
"""
import json
import sys
from functools import lru_cache
from pathlib import Path

from mpmath import mp, mpf

mp.dps = 30
pi = mp.pi

# x = 1 - 2 l, X = 1 + 2 l
A_I = dict(A1='(5/x - 4)/pi', A2='-5/(6*pi*x)', A3='0')
TYPES = {
    'Ia': dict(A_I, B1='(5/x - 9/x**2 - 7)/(3*pi)', B2='(6/x**2 - 5/x)/(12*pi)', B3='0'),
    'Ib with fr': dict(A_I, B1='-(6/x + 49/x**2 + 50)/(24*pi)', B2='(9/x + 49/x**2)/(144*pi)', B3='0'),
    'Ib without fr': dict(A1='(5/x - 4)/pi', A2='-(41 - 30*l)/(40*pi*x)', A3='-3/(4*pi*x)',
                          B1='-(6/x + 49/x**2 + 50)/(24*pi)', B2='(209 + 307*l - 560*l**2)/(720*pi*x**2)',
                          B3='(56*l - 19)/(72*pi*x**2)'),
    'II': dict(A_I, B1='-(13/x + 10)/(3*pi)', B2='13/(12*pi*x)', B3='0'),
    'III': dict(A1='(5*X**2 - 4)/pi', A2='-5*X**3/(6*pi)', A3='5*X**2/pi',
                B1='-(13*X + 10)/(3*pi)', B2='13*X**2/(12*pi)', B3='-13*X/(3*pi)')}

# The beta functions in four dimensions as they are printed: numerators and denominators of dl/dt + 2 l and dg/dt - 2 g.
PRINTED = {
    'Ia': ('g/(6*pi)*(3 - 4*l - 12*l**2 - 56*l**3 + (107 - 20*l)/(12*pi)*g)', '-g**2/(3*pi)*(11 - 18*l + 28*l**2)',
           'x**2 - (1 + 10*l)/(12*pi)*g'),
    'Ib with fr': ('1/(24*pi)*((12 - 33*l + 20*l**2 - 200*l**3)*g + (467 - 572*l)/(12*pi)*g**2)',
                   '-1/(24*pi)*(105 - 212*l + 200*l**2)*g**2', 'x**2 - (29 - 9*l)/(72*pi)*g'),
    'Ib without fr': ('g/(24*pi)*(x*(-200*l**3 + 20*l**2 - 33*l + 12) + g/(240*pi)*(-80*l**3 + 36096*l**2 - 43442*l + 12079))',
                      '-g**2/(24*pi)*(x*(200*l**2 - 212*l + 105) + g/(24*pi)*(8*l**2 - 1524*l + 1021))',
                      'x**3 + g/(720*pi)*(61 - 657*l)*x - g**2/(5760*pi**2)*(1406 - 1945*l)'),
    'II': ('1/(6*pi)*((3 - 28*l + 84*l**2 - 80*l**3)*g + (191 - 512*l)/(12*pi)*g**2)', '-x/(3*pi)*(23 - 20*l)*g**2',
           'x*(x - 13/(12*pi)*g)'),
    'III': ('1/(6*pi)*((3 + 14*l + 8*l**2)*g + X**2/(12*pi)*(191 - 60*l - 260*l**2)*g**2)',
            '-1/(3*pi)*((23 + 26*l)*g**2 - (51 + 152*l + 100*l**2)/pi*g**3)',
            '1 - (43 + 120*l + 68*l**2)/(12*pi)*g + 65/(72*pi**2)*X**4*g**2')}

# Table II: lambda, g, real and imaginary part of the exponents; first the whole equations, then one loop.
TABLE = {'Ia': ((0.1932, 0.7073, 1.475, 3.043), (0.1213, 1.1718, 1.868, 1.398)),
         'Ib with fr': ((0.1715, 0.7012, 1.689, 2.486), (0.1012, 1.1209, 1.903, 1.099)),
         'Ib without fr': ((0.1677, 0.7204, 1.794, 2.393), (0.1012, 1.1209, 1.903, 1.099)),
         'II': ((0.0924, 0.5557, 2.425, 1.270), (0.0467, 0.7745, 2.310, 0.382)),
         'III': ((0.2742, 0.3321, 1.752, 2.069), (0.0840, 0.7484, 1.695, 0.504))}


code = lru_cache(None)(lambda formula: compile(formula, formula, 'eval'))


def read(formula, l, g=0):
    l, g = mpf(l), mpf(g)
    return eval(code(formula), dict(l=l, g=g, x=1 - 2 * l, X=1 + 2 * l, pi=+pi))


def coefficients(name, l, matter=(0, 0, 0)):
    """A1 to B3, with the matter of 1311.2898 without anomalous dimensions of its own: it adds to A1 and B1."""
    S, D, V = map(mpf, matter)
    c = {k: read(f, l) for k, f in TYPES[name].items()}
    return dict(c, A1=c['A1'] + (S - 4 * D + 2 * V) / (2 * pi), B1=c['B1'] + (S + 2 * D - 4 * V) / (6 * pi))


def solve(c, l, g, loops=False):
    """dl/dt, dg/dt and the denominator, which is 1 at g = 0 and 0 on the singular line."""
    A1, A2, A3, B1, B2, B3 = (c[k] if k[1] == '1' or not loops else 0 for k in ('A1', 'A2', 'A3', 'B1', 'B2', 'B3'))
    a, b, e = 1 - g * B2, 1 - g * A3 / 2, l + g * A2 / 2
    D = a * b - g * B3 * e
    eta, L = g * (B1 * b + g * B3 * A1 / 2) / D, g * (A1 * a / 2 + e * B1) / D
    return [L - 2 * l, (2 + eta) * g, D]


def beta(name, loops=False, matter=(0, 0, 0), at=None):
    """The flow; with at = 0 the perturbative one."""
    return lambda l, g: solve(coefficients(name, l if at is None else at, matter), l, g, loops)


# The derivation

@mp.workdps(70)  # for the differences of differences
def derive(name, l):
    """The coefficients from dGamma/dt = (1/2) Tr (d/dt R_k) / (Gamma'' + R_k) on a sphere of curvature R, in units of k:
    a field of inverse propagator Z F(z) with z = -nabla^2 has R_k = Z (F(P) - F(z)), P = z + (1 - z) = 1, and
    Tr W = (b0 int z W dz + b2 R int W dz) / (4 pi)^2 with the heat kernel coefficients b0, b2 of the spin."""
    l = mpf(l)
    tensor, vector, scalar = (5, -mpf(5) / 6), (3, mpf(1) / 4), (1, mpf(1) / 6)
    ghost = lambda P, R, l: P - R / 4
    fields = {
        'Ia': [(.5, (9, mpf(3) / 2), lambda P, R, l: P - 2 * l + 2 * R / 3), (.5, scalar, lambda P, R, l: P - 2 * l),
               (-1, (4, mpf(2) / 3), ghost)],
        'Ib with fr': [(.5, tensor, lambda P, R, l: P - 2 * l + 2 * R / 3), (.5, vector, lambda P, R, l: P - 2 * l + R / 4),
                       (1, scalar, lambda P, R, l: P - 2 * l), (-1, vector, ghost), (-1, scalar, lambda P, R, l: P - R / 2)],
        'Ib without fr': [(.5, tensor, lambda P, R, l: P - 2 * l + 2 * R / 3), (.5, scalar, lambda P, R, l: P - 2 * l),
                          (.5, vector, lambda P, R, l: (P - R / 4) * (P - 2 * l + R / 4)),
                          (.5, scalar, lambda P, R, l: P * (P - R / 3) * (P - 2 * l)),
                          (-1, vector, ghost), (-1, scalar, lambda P, R, l: P * (P - R / 2)),
                          # the Jacobians of the decomposition
                          (-.5, vector, ghost), (-.5, scalar, lambda P, R, l: P * (P - R / 3)), (1, scalar, lambda P, R, l: P)],
        # Cutoffs of the whole operators: the curvature is in b2 = tr (R/6 - W). For III the spectrum is cut at 1 + 2 l.
        'II': [(.5, (10, -mpf(13) / 3), lambda P, R, l: P - 2 * l), (-1, (4, mpf(5) / 3), lambda P, R, l: P)],
        'III': [(.5, (10, -mpf(13) / 3), None), (-1, (4, mpf(5) / 3), lambda P, R, l: P)]}[name]
    nodes = [((1 + s) / 2, w / 2) for s, w in zip(*gauss())]
    small = mpf(10) ** -12

    def density(eta, L, R):
        """The coefficients of sqrt(g) k^4 / (4 pi)^2 and of its part with the heat kernel's R, at this R in the propagators."""
        flat = bent = mpf(0)
        for share, (b0, b2), F in fields:
            ghosts = share == -1 or share in (-.5, 1) and name == 'Ib without fr'
            for z, w in nodes:
                if F is None:
                    top = 1 + 2 * l
                    W, z, w = 2 - eta * top * (1 - z) + 2 * L, z * top, w * top
                else:
                    s = mpf(10) ** -12
                    dF = lambda f: (f(s) - f(-s)) / (2 * s)
                    W = 2 * dF(lambda s: F(1 + s, R, l))
                    if not ghosts:
                        # dZ/dt / Z = - eta; the coupling in F runs too, if the cutoff contains it (1 and z differ there).
                        W += -eta * (F(mpf(1), R, l) - F(z, R, l)) + L * dF(lambda s: F(mpf(1), R, l + s) - F(z, R, l + s))
                    W /= F(mpf(1), R, l)
                flat += share * b0 * z * w * W
                bent += share * b2 * w * W
        return flat, bent

    def both(eta, L):
        flat, bent = density(eta, L, mpf(0))
        slope = (density(eta, L, small)[0] - density(eta, L, -small)[0]) / (2 * small)
        return flat / pi, (slope + bent) / pi
    one, eta, L = both(0, 0), both(1, 0), both(0, 1)
    return dict(A1=one[0], A2=eta[0] - one[0], A3=L[0] - one[0], B1=one[1], B2=eta[1] - one[1], B3=L[1] - one[1])


def gauss():
    """Gauss and Legendre with 4 points: exact for all these polynomials in z."""
    a, b = mp.sqrt(mpf(3) / 7 - mpf(2) / 7 * mp.sqrt(mpf(6) / 5)), mp.sqrt(mpf(3) / 7 + mpf(2) / 7 * mp.sqrt(mpf(6) / 5))
    u, v = (18 + mp.sqrt(30)) / 36, (18 - mp.sqrt(30)) / 36
    return (-b, -a, a, b), (v, u, u, v)


# Fixed points

def fixed(f, start):
    """The point where f = 0, and the exponents: minus the eigenvalues of the matrix of derivatives, as in the papers."""
    l, g = mp.findroot(lambda l, g: f(l, g)[:2], start, tol=1e-22)
    d = mpf(10) ** -10
    M = mp.matrix(2, 2)
    for i, (a, b) in enumerate(((d, 0), (0, d))):
        up, down = f(l + a, g + b), f(l - a, g - b)
        up2, down2 = f(l + 2 * a, g + 2 * b), f(l - 2 * a, g - 2 * b)
        for j in range(2):
            M[j, i] = (8 * (up[j] - down[j]) - up2[j] + down2[j]) / (12 * d)
    half, det = (M[0, 0] + M[1, 1]) / 2, M[0, 0] * M[1, 1] - M[0, 1] * M[1, 0]
    root = mp.sqrt(mp.mpc(half ** 2 - det))
    t = sorted((-half - root, -half + root), key=lambda z: (-mp.re(z), -mp.im(z)))
    return dict(l=float(l), g=float(g), exponents=[[float(mp.re(z)), float(mp.im(z))] for z in t])


def quoted(row):
    l, g, a, b = row
    return dict(l=l, g=g, exponents=[[a, b], [a, -b]])


POINTS = [(-0.8, 0.3), (-0.5, 1.2), (-0.3, 1.6), (-0.1, -0.5), (0.05, 0.05), (0.1, 0.9), (0.2, 0.4), (0.3, 0.1), (0.4, -0.3), (0.45, 0.02)]
RULE = ('eta = g*(B1 + B2*eta + B3*L); L = dl/dt + 2*l; dg/dt = (2 + eta)*g; '
        'dl/dt = -(2 - eta)*l + (g/2)*(A1 + A2*eta + A3*L); x = 1 - 2*l, X = 1 + 2*l; '
        'the denominator of the solution is 1 at g = 0 and 0 on the singular line')


def flows():
    out = []
    for name, formulas in TYPES.items():
        derived = printed = mpf(0)
        for l, g in POINTS:
            second = derive(name, l)
            derived = max(derived, *(abs(second[k] - read(f, l)) for k, f in formulas.items()))
            mine = beta(name)(mpf(l), mpf(g))
            a, b, D = (read(f, l, g) for f in PRINTED[name])
            printed = max(printed, abs(a / D - 2 * mpf(l) - mine[0]), abs(b / D + 2 * mpf(g) - mine[1]))
        assert derived < 1e-15, name
        # The fixed point of the perturbative flow is in closed form in the paper, below "exactsol".
        a, b = coefficients(name, 0)['A1'], coefficients(name, 0)['B1']
        rough = float(-a / b / 4), float(-2 / b), 4, 0
        for kind, row in zip(('', ', one loop', ', perturbative'), (*TABLE[name], rough)):
            f = beta(name, bool(kind), at=0 if row is rough else None)
            used = {k: v for k, v in formulas.items() if not kind or k[1] == '1'}
            out.append(dict(
                name=name + kind, rule=RULE + ('; here A2 = A3 = B2 = B3 = 0' if kind else '') + (', and A1 and B1 at l = 0' if row is rough else ''),
                formulas=used, values=[dict(zip(('l', 'g', 'dl', 'dg', 'denominator'), (l, g, *map(float, f(mpf(l), mpf(g))))))
                                       for l, g in POINTS],
                fixed=fixed(f, row[:2]), paper=dict(quoted(row), **({'exponents': [[4, 0], [2, 0]]} if row is rough else {})),
                **({} if kind else dict(error_against_derivation=float(derived), difference_from_printed_formula=float(printed)))))
    return out


# Matter

MODELS = [('no matter', (0, 0, 0)), ('standard model', (4, 22.5, 12)), ('standard model, 1 right-handed neutrino', (4, 23, 12)),
          ('standard model, 2 right-handed neutrinos', (4, 23.5, 12)), ('standard model, 3 right-handed neutrinos', (4, 24, 12)),
          ('standard model and a scalar', (5, 22.5, 12)), ('standard model, 3 right-handed neutrinos, 2 scalars', (6, 24, 12)),
          ('4 generations without right-handed neutrinos', (4, 30, 12)), ('5 generations without right-handed neutrinos', (4, 37.5, 12)),
          ('4 generations with right-handed neutrinos', (4, 32, 12)), ('5 generations with right-handed neutrinos', (4, 40, 12))]


# The anomalous dimensions of 1311.2898 (graviton, ghost, scalar, Dirac, vector), each minus d ln Z / dt, over g, at d = 4,
# and A and B of gravitons and matter with dl/dt = -2 l + g A / 2 + g B l, dg/dt = 2 g + g^2 B.
ETAS = dict(
    h='(125 - 424*l + 768*l**2 - 256*l**3 + 128*l**4)/(120*pi*x**4) + (16*l - 23)/(160*pi*x**3)*h - 5/(24*pi)*c'
      ' - NS*(2 - S)/(120*pi) + 3*ND*(5 + D)/(200*pi) + 3*NV*(8 + V)/(80*pi)',
    c='(13*l - 19)/(6*pi*x**2) + 25/(96*pi*x**2)*h + 13/(96*pi*x)*c',
    S='-2/(3*pi)*((1 - h/8)/x**2 + (1 - S/8)/x)',
    D='(33*(1 - h/7)/x**2 + 9*(1 - D/6)/x - 120*(1 - h/6)/x**2)/(40*pi)',
    V='(9*(1 - h/6)/x**2 - 6*(1 - V/8)/x - 6*(1 - h/8)/x**2)/(4*pi)')
MATTER_B = '(2*NS*(4 - S) + 4*ND*(4 - D) - 4*NV*(8 - V))/(48*pi)'
TWO_FIELDS = {
    'A': '(5*(6 - h)/x - 4*(6 - c) + NS*(6 - S)/2 - 2*ND*(6 - D) + 2*NV*(3 - V))/(6*pi)',
    'B with II': '-(52*(4 - h)/x + 40*(4 - c))/(48*pi) + ' + MATTER_B,
    'B with Ia': '(5*(4 - h)/(12*x) - (4 - c)/3 - (6 - h)/(2*x**2) - (6 - c)/6)/pi + ' + MATTER_B}

def anomalous(l, g, matter, full):
    """The leading terms, or the solution of the linear system which the equations are ("full")."""
    have = dict(zip(('NS', 'ND', 'NV'), map(mpf, matter)), l=mpf(l), x=1 - 2 * mpf(l), pi=+pi)
    at = lambda eta: [g * eval(code(ETAS[k]), have, dict(zip('hcSDV', eta))) for k in 'hcSDV']
    first = at([mpf(0)] * 5)
    if not full:
        return first
    M = mp.eye(5)
    for j in range(5):
        for i, y in enumerate(at([mpf(j == k) for k in range(5)])):
            M[i, j] -= y - first[i]
    return list(mp.lu_solve(M, mp.matrix(first)))


def beta_matter(name, matter, full):
    def f(l, g):
        have = dict(zip('hcSDV', anomalous(l, g, matter, full)), l=l, x=1 - 2 * l, pi=+pi, **dict(zip(('NS', 'ND', 'NV'), map(mpf, matter))))
        A, B = eval(code(TWO_FIELDS['A']), have), eval(code(TWO_FIELDS['B with ' + name]), have)
        return [-2 * l + g * A / 2 + g * B * l, 2 * g + g * g * B, mpf(1)]
    return f


def follow(make, model, start):
    """The fixed point without matter, followed while the matter is switched on; None where it is lost."""
    at, done, step, new = start, mpf(0), mpf(1) / 8, fixed(make((0, 0, 0)), start)
    while done < 1 and any(model):
        at, to = (new['l'], new['g']), min(mpf(1), done + step)
        try:
            next_one = fixed(make([mpf(y) * to for y in model]), at)
            good = next_one['g'] > 0 and abs(next_one['l'] - at[0]) + abs(next_one['g'] - at[1]) < (1 + abs(at[0]) + abs(at[1])) / 2
        except (ValueError, ZeroDivisionError):
            good = False
        if good:
            new, done, step = next_one, to, step * 2
        elif step < 1e-3:
            return None
        else:
            step /= 2
    return new if min(t[0] for t in new['exponents']) > 0 else None


def all_fixed(name, matter):
    """Every fixed point of type Ia or II with g > 0 and l < 1/2: there eta = -2, and l is a root of a cubic polynomial."""
    def cubic(l):
        c = coefficients(name, l, matter)
        return (4 * l * (c['B1'] - 2 * c['B2']) + c['A1'] - 2 * c['A2']) * (1 - 2 * l) ** 2
    at = [mpf(k) / 7 - mpf(1) / 3 for k in range(4)]
    c = list(mp.lu_solve(mp.matrix([[x ** k for k in (3, 2, 1, 0)] for x in at]), mp.matrix([cubic(x) for x in at])))
    while abs(c[0]) < 1e-20:
        c = c[1:]
    out = []
    for l in mp.polyroots(c, maxsteps=500, extraprec=200):
        if abs(mp.im(l)) < 1e-15 and mp.re(l) < 0.499999:
            k = coefficients(name, mp.re(l), matter)
            g = -2 / (k['B1'] - 2 * k['B2'])
            if g > 0:
                out.append(fixed(beta(name, False, matter), (mp.re(l), g)))
    return out


PAPER = {('no matter', 'II', False): (0.010, 0.772, 3.298, 1.954, 0.269, -0.806), ('no matter', 'II', True): (0.009, 0.776, 3.317, 1.925, 0.299, -0.814),
         ('no matter', 'Ia', True): (-0.049, 1.579, 3.991, 1.290, 0.540, -1.390),
         ('standard model', 'II', False): (-2.399, 1.762, 3.961, 1.644, 2.983, -0.139, -0.076, -0.015, -0.133),
         ('standard model', 'II', True): (-2.348, 1.735, 3.922, 1.651, 2.914, -0.129, -0.072, 0.004, -0.145),
         ('standard model', 'Ia', False): (-3.591, 2.627, 3.964, 2.178, 4.434, -0.137, -0.076, -0.004, -0.144),
         ('standard model', 'Ia', True): (-3.504, 2.580, 3.919, 2.187, 4.319, -0.125, -0.073, 0.016, -0.158),
         ('standard model and a scalar', 'II', False): (-2.50, 1.87, 3.96, 1.63, 3.15),
         ('standard model, 3 right-handed neutrinos', 'II', False): (-3.20, 2.15, 3.97, 1.65, 3.71),
         ('standard model, 3 right-handed neutrinos, 2 scalars', 'II', False): (-3.62, 2.50, 3.96, 1.63, 4.28)}


def matter():
    one, two = [], []
    sample = lambda f: [dict(zip(('l', 'g', 'dl', 'dg'), (l, g, *map(float, f(mpf(l), mpf(g))[:2])))) for l, g in ((-0.5, 0.4), (0.1, 0.2))]
    for model, N in MODELS:
        for name in ('Ia', 'II'):
            one.append(dict(model=model, N=N, cutoff=name, fixed=all_fixed(name, N), values=sample(beta(name, False, N))))
    for model, N in MODELS:
        for name in ('Ia', 'II'):
            for full in (False, True):
                point = follow(lambda n: beta_matter(name, n, full), N, (0.01, 0.77) if name == 'II' else (-0.05, 1.5))
                if point:
                    point['anomalous'] = dict(zip('hcSDV', map(float, anomalous(mpf(point['l']), mpf(point['g']), N, full))))
                row = PAPER.get((model, name, full))
                two.append(dict(model=model, N=N, cutoff=name, anomalous_dimensions='solved' if full else 'leading terms', fixed=point,
                                paper=row and dict(l=row[0], g=row[1], exponents=row[2:4], anomalous=dict(zip('hcSDV', row[4:]))),
                                values=sample(beta_matter(name, N, full))))
    return dict(
        N='numbers of real scalars, Dirac fermions and vectors',
        one_field=dict(
            rule='The pure-gravity flow above with A1 + (NS - 4*ND + 2*NV)/(2*pi) and B1 + (NS + 2*ND - 4*NV)/(6*pi): 0805.2909, eq. '
                 'matterergeII; 1311.2898, eqs. generallambda and generalg with eta_h = d ln G/dt and the other eta = 0. '
                 'Matter has a cutoff of type II also where gravitons have type Ia (1311.2898, end of section IV A). '
                 'Listed are all fixed points with g > 0, l < 1/2.', cases=one),
        two_fields=dict(
            rule='1311.2898 as it stands, d = 4, gauge alpha = rho = 1: dl/dt = -2*l + g*A/2 + g*B*l, dg/dt = 2*g + g**2*B with the '
                 'anomalous dimensions h, c, S, D, V of the fluctuations = g * etas; "leading terms": h to V are 0 inside etas; '
                 '"solved": not. h is not d ln G/dt, so that this is another approximation than the pure-gravity flow above, with '
                 'another fixed point without matter. fixed: the one without matter, followed while the matter is switched on.',
            etas=ETAS, formulas=TWO_FIELDS, cases=two))


# Our universe

def ours():
    product, planck = mpf('2.89e-122'), mpf('1.616255e-35')
    # Near g = l = 0: dg/dt = 2 g, dl/dt = -2 l + c g, so that l = (Lambda0 G0) / g + (c / 4) g.
    c = coefficients('Ia', 0)['A1'] / 2
    g = mp.sqrt(4 * product / c)
    l = product / g + c / 4 * g
    return dict(product=float(product), coefficient=float(c / 4), one_over_8_pi=float(1 / (8 * pi)), g=float(g), l=float(l), ratio=float(l / g),
                k_times_planck_length=float(mp.sqrt(g)), length=float(planck / mp.sqrt(g)),
                t_from_planck=float(mp.log(g) / 2), rest=float(beta('Ia')(l, g)[0] / l))


# Trajectories of type Ia

def leap(f, y, T, steps):
    """dy/dt = f(y) over the time T: Gragg's midpoint rule with 2, 4, ... 16 parts of a step, and their limit for 0 (order 16)."""
    H = mpf(T) / steps
    for _ in range(steps):
        rows = []
        for n in range(2, 18, 2):
            h = H / n
            a, b = y, [u + h * v for u, v in zip(y, f(*y))]
            for _ in range(n - 1):
                a, b = b, [u + 2 * h * v for u, v in zip(a, f(*b))]
            row = [[(u + v + h * w) / 2 for u, v, w in zip(a, b, f(*b))]]
            for k, last in enumerate(rows[-1] if rows else []):
                q = (mpf(n) / (n - 2 * k - 2)) ** 2 - 1
                row.append([u + (u - v) / q for u, v in zip(row[k], last)])
            rows.append(row)
        y = rows[-1][-1]
    return y


def paths():
    way = beta('Ia')
    f = lambda l, g: way(l, g)[:2]
    out = []
    for name, start, times in (('left of the separatrix', ('0', '0.05'), (-4, -2, -1, 1, 2, 3, 5)),
                               ('right of the separatrix', ('0.01', '0.05'), (-1.9, -1.5, -1, 1, 2, 3, 5)),
                               ('into the fixed point', ('0.3', '0.5'), (0.25, 0.5, 1, 2, 4))):
        rows, error = [], 0
        for t in times:
            n = 4 + int(8 * abs(t))
            y, rough = (leap(f, [mpf(v) for v in start], t, m) for m in (2 * n, n))
            rows.append([t] + [float(v) for v in y])
            error = max(error, *(abs(a - b) for a, b in zip(y, rough)))
        out.append(dict(name=name, start=[float(v) for v in start], t_l_g=rows, error=float(error)))

    # To the right the way down ends on the singular line, where the denominator D vanishes: with ds = - dt / (D x^2) it
    # would go on, so that halving the last step finds the place.
    def down(l, g, t):
        a, b, D = way(l, g)
        D *= (1 - 2 * l) ** 2
        return [-a * D, -b * D, -D]
    y, step = leap(down, [mpf('0.01'), mpf('0.05'), mpf(0)], mpf('1.5'), 15), mpf('0.05')
    while step > 1e-18:
        ahead = leap(down, y, step, 1)
        if way(*ahead[:2])[2] > 0 and y[0] < ahead[0] < 0.5:
            y = ahead
        else:
            step /= 2
    l, g, t = y
    out[1]['end'] = [float(t), float(l), float(g)]

    # The separatrix leaves (0, 0) along l = g / (8 pi); a mistake at the start dies out on the way up.
    g0 = mpf(10) ** -8
    passes, y = [], leap(f, [g0 / (8 * pi), g0], 6, 60)
    for goal in ('0.001', '0.01', '0.05', '0.1', '0.15'):
        while True:
            ahead = leap(f, y, mpf('0.1'), 1)
            if ahead[0] > mpf(goal):
                break
            y = ahead
        s = mp.findroot(lambda s: leap(f, y, s, 1)[0] - mpf(goal), (0, mpf('0.1')), solver='anderson', tol=1e-25)
        passes.append([float(goal), float(leap(f, y, s, 1)[1])])
    return dict(paths=out, separatrix=dict(dl_by_dg_at_0=float(1 / (8 * pi)), dg_by_dl_at_0=float(8 * pi), l_g=passes))


PARTS = dict(flows=flows, matter=matter, ours=ours, paths=paths)

if __name__ == '__main__':
    # All parts, or those that are named: python3 oracles/flow.py flows paths
    file = Path(__file__).with_suffix('.json')
    found = {name: PARTS[name]() for name in sys.argv[1:] or PARTS}
    known = json.loads(file.read_text()) if file.exists() else {}
    file.write_text(json.dumps({k: {**known, **found}[k] for k in PARTS if k in {**known, **found}}, indent=1) + '\n')
    print(json.dumps(found))
