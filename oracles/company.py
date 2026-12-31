"""Light among black holes in balance, computed from the metric alone.

    ds^2 = -(dt + w.dx)^2 / F + F dx^2,   F = q1 p2 - q2 p1,   curl w = p.grad q - q.grad p

with q1, q2, p1, p2 = constant + sum charge / distance: Bergshoeff, Kallosh and Ortin, hep-th/9605059 (dyons);
Majumdar 1947, Papapetrou 1947, Hartle and Hawking 1972 for q = (U, 0), p = (0, U), F = U^2 (holes at rest).
Distance of two dyons from the moduli: Denef, hep-th/0005049, <1,2> |Z| / Im(conj(Z1) Z2) with Z = (q - tau p) / sqrt(Im tau).

1. The metric of a pair of dyons solves Einstein's equations with an axion, a dilaton and two electromagnetic
   fields: all ten components, by differences with 30 digits.
2. Rays: Hamilton's equations for g^mn p_m p_n / 2 in four dimensions, derivatives by complex steps, DOP853. Neither the
   medium of refractive index F nor the field B of the atlas appears here.
3. Two equal holes: the ring of light and its cage, from the stationary points of rho U^2 (Dolan and Shipley, 1605.07193).
4. The dark stretches of the line through a pair of holes, for the picture.

    python company.py        writes company.json; about three minutes
"""
import itertools, json, os
import numpy as np
from mpmath import mp, mpf, inverse, matrix, sqrt as root
from scipy.integrate import solve_ivp
from scipy.optimize import brentq

pair = lambda a, b: a[0]*b[2]+a[1]*b[3]-a[2]*b[0]-a[3]*b[1]
det = lambda h: h[0]*h[3]-h[1]*h[2]


def bound(g1, g2, tau, one=1.0):
    """Moduli at infinity as constants of the four functions, and the distance of the two centres."""
    s = one*tau.imag**(one/2)
    z = [(g[0]+1j*g[1]-tau*(g[2]+1j*g[3]))/s for g in (g1, g2)]
    total = z[0]+z[1]
    p = 1j*total/abs(total)/s
    q = tau.conjugate()*p
    return [q.real, q.imag, p.real, p.imag], pair(g1, g2)*abs(total)/(z[0].conjugate()*z[1]).imag


class World:
    def __init__(self, places, charges, far=(1, 0, 0, 1)):
        self.places, self.charges, self.far = [np.array(p, float) for p in places], charges, list(far)

    def functions(self, x):
        r = [np.sqrt(sum((x[k]-c[k])**2 for k in range(3))) for c in self.places]
        return [self.far[k]+sum(g[k]/a for g, a in zip(self.charges, r)) for k in range(4)]

    def drag(self, x):
        """w of every pair of centres in closed form; it has no string, because the distances are those of balance."""
        w = np.zeros(3, dtype=x.dtype)
        for (c1, g1), (c2, g2) in itertools.combinations(zip(self.places, self.charges), 2):
            if pair(g1, g2) == 0:
                continue
            axis = c2-c1
            r12 = np.sqrt(axis@axis)
            n = axis/r12
            a, b = x-c1, x-c2
            r1, r2, z1, z2 = np.sqrt(a@a), np.sqrt(b@b), a@n, b@n
            flat = r1*r1-z1*z1
            w = w-pair(g1, g2)/r12*((flat+z1*z2)/(r1*r2)-1+z1/r1-z2/r2)/flat*np.cross(n, a)
        return w

    def upper(self, x):
        F, w = det(self.functions(x)), self.drag(x)
        g = -np.outer(np.r_[1, w], np.r_[1, w])/F
        g[1:, 1:] += F*np.eye(3)
        return np.linalg.inv(g)

    def ray(self, eye, look, end=1e7):
        """The ray seen at `eye` by somebody at rest in the direction `look`: where it came from."""
        eye, look = np.array(eye, float), np.array(look, float)/np.linalg.norm(look)
        F, w = det(self.functions(eye)), self.drag(eye)
        # Momentum of the arriving light, energy 1 at infinity: p_t = -1, and F (-look) in the frame at rest.
        p = -F*look-w

        def rate(_, y):
            x, p = y[:3], np.r_[-1, y[3:]]
            up = self.upper(x)
            force = []
            for k in range(3):
                z = x.astype(complex)
                z[k] += 1e-30j
                force.append((p@self.upper(z).imag@p)/1e-30/2)
            return np.r_[-(up@p)[1:], force]

        out = lambda _, y: y[:3]@y[:3]-end**2
        near = [lambda _, y, c=c: np.linalg.norm(y[:3]-c)-3e-3 for c in self.places]
        for f in [out, *near]:
            f.terminal = True
        s = solve_ivp(rate, [0, 1e12], np.r_[eye, p], method='DOP853', rtol=1e-11, atol=1e-13, events=[out, *near])
        for i, t in enumerate(s.t_events[1:]):
            if len(t):
                return {'hole': i}
        v = rate(0, s.y[:, -1])[:3]
        return {'to': (v/np.linalg.norm(v)).tolist()}


def einstein(g1, g2, tau, x):
    """Largest component of R_mn - T_mn at x, relative to R_mn, for two dyons on the z axis (Ricci tensor by differences)."""
    mp.dps = 30
    g1, g2 = [[mpf(a) for a in g] for g in (g1, g2)]
    far, r12 = bound(g1, g2, mp.mpc(*map(str, (tau.real, tau.imag))), mpf(1))
    far = [mpf(a) for a in far]

    def functions(x):
        r = [root(x[0]**2+x[1]**2+(x[2]-c)**2) for c in (-r12/2, r12/2)]
        return [far[k]+g1[k]/r[0]+g2[k]/r[1] for k in range(4)]

    def drag(x):
        z1, z2, flat = x[2]+r12/2, x[2]-r12/2, x[0]**2+x[1]**2
        r1, r2 = root(flat+z1*z1), root(flat+z2*z2)
        f = -pair(g1, g2)/r12*((flat+z1*z2)/(r1*r2)-1+z1/r1-z2/r2)/flat
        return [-f*x[1], f*x[0], mpf(0)]

    def metric(x):
        F, t = det(functions(x)), [mpf(1), *drag(x)]
        return [[-t[i]*t[j]/F+(F if i == j and i else 0) for j in range(4)] for i in range(4)]

    n, h = range(4), mpf(10)**-5
    stencil = {-2: mpf(1)/12, -1: -mpf(2)/3, 1: mpf(2)/3, 2: -mpf(1)/12}
    second = {-2: -mpf(1)/12, -1: mpf(4)/3, 0: -mpf(5)/2, 1: mpf(4)/3, 2: -mpf(1)/12}
    at = lambda f, *d: f([a+sum(s*h for k, s in d if k == i+1) for i, a in enumerate(x)])
    combine = lambda terms, scale: [[sum(c*m[a][b] for c, m in terms)/scale for b in n] for a in n]
    zero = [[mpf(0)]*4 for _ in n]
    g = metric(x)
    up = inverse(matrix(g))
    d1 = [zero]+[combine([(c, at(metric, (k, s))) for s, c in stencil.items()], h) for k in (1, 2, 3)]
    d2 = [[zero]*4 for _ in n]
    for k in (1, 2, 3):
        d2[k][k] = combine([(c, at(metric, (k, s))) for s, c in second.items()], h*h)
        for l in range(k+1, 4):
            d2[k][l] = d2[l][k] = combine([(c*e, at(metric, (k, s), (l, t))) for s, c in stencil.items() for t, e in stencil.items()], h*h)
    low = [[[(d1[c][a][b]+d1[b][a][c]-d1[a][b][c])/2 for c in n] for b in n] for a in n]
    high = [[[sum(up[a, e]*low[e][b][c] for e in n) for c in n] for b in n] for a in n]
    ricci = lambda b, d: sum(up[a, c]*((d2[b][c][a][d]+d2[a][d][b][c]-d2[a][c][b][d]-d2[b][d][a][c])/2
                                       + sum(low[e][b][c]*high[e][a][d]-low[e][b][d]*high[e][a][c] for e in n)) for a in n for c in n)
    # The axion and the dilaton, tau = (q.p + i F) / p^2; the two fields, with potentials q2/F and -q1/F and magnetic parts grad q1, grad q2.
    diff = lambda f: [None]+[[sum(c*at(f, (k, s))[i] for s, c in stencil.items())/h for i in range(len(f(x)))] for k in (1, 2, 3)]
    scalar = lambda x: (lambda q: [(q[0]*q[2]+q[1]*q[3])/(q[2]**2+q[3]**2), det(q)/(q[2]**2+q[3]**2)])(functions(x))
    t, dt, w, dw, dq = scalar(x), diff(scalar), drag(x), diff(drag), diff(functions)
    coupling = t[1]/(t[0]**2+t[1]**2)
    T = [[(dt[a][0]*dt[b][0]+dt[a][1]*dt[b][1])/(2*t[1]**2) if a and b else mpf(0) for b in n] for a in n]
    for V, k in ((lambda x: (lambda q: [q[1]/det(q)])(functions(x)), 0), (lambda x: (lambda q: [-q[0]/det(q)])(functions(x)), 1)):
        v, dv = V(x)[0], diff(V)
        f = [[mpf(0)]*4 for _ in n]
        for i in (1, 2, 3):
            f[i][0], f[0][i] = dv[i][0], -dv[i][0]
            for j in (1, 2, 3):
                f[i][j] = dv[i][0]*w[j-1]-dv[j][0]*w[i-1]+v*(dw[i][j-1]-dw[j][i-1])
        for i, j, k3 in ((1, 2, 3), (2, 3, 1), (3, 1, 2)):
            f[i][j] += dq[k3][k]
            f[j][i] -= dq[k3][k]
        mixed = [[sum(up[b, c]*f[a][c] for c in n) for b in n] for a in n]
        square = sum(up[a, c]*mixed[a][b]*f[c][b] for a in n for b in n for c in n)
        for a in n:
            for b in n:
                T[a][b] += coupling*(sum(mixed[a][c]*f[b][c] for c in n)-g[a][b]*square/4)
    R = [[ricci(a, b) for b in n] for a in n]
    return float(max(abs(R[a][b]-T[a][b]) for a in n for b in n)/max(abs(v) for row in R for v in row))


def cage(d):
    """Two holes of mass 1 at the distance d: radius and angular momentum of the ring, and of the pass by which light leaves."""
    h = lambda rho, z: rho*(1+1/np.hypot(rho, z-d/2)+1/np.hypot(rho, z+d/2))**2
    R = np.sort([a.real for a in np.roots([1, -2, 0, d*d]) if abs(a.imag) < 1e-12 and a.real > d/2])
    rho = np.sqrt(R*R-d*d/4)
    # The other pass lies on the line dh/drho = 0 out of the plane of the ring.
    slope = lambda rho, z, e=1e-6: (h(rho+e, z)-h(rho-e, z))/(2*e)
    line = lambda z: brentq(slope, 0.05, (rho[0]+rho[1])/2, args=(z,), xtol=1e-14)
    heights = []
    for z in np.linspace(0, 0.6, 1201):
        try:
            heights.append(h(line(z), z))
        except ValueError:
            break
    side = [b for a, b, c in zip(heights, heights[1:], heights[2:]) if b < a and b < c]
    return {'d': d, 'radius': rho[0], 'ring': h(rho[0], 0), 'outer': h(rho[1], 0), 'side': side[0] if side else None}


def main():
    g1, g2, tau = [1, 2, 0, 3], [2, -1, -3, 3], -0.25+1.4j
    out = {'einstein': einstein(g1, g2, tau, [mpf('5.1'), mpf('-3.3'), mpf('2.8')])}
    print('Einstein equations of the dyons, relative residual', out['einstein'])

    still = lambda *holes: World([h[:3] for h in holes], [[h[3], 0, 0, h[3]] for h in holes])
    far, r12 = bound(g1, g2, tau)
    k = 0.4   # charges need not be whole for this: all lengths scale with them
    way = np.array([2, 1, 2])/3
    dyons = World([-way*k*r12/2, way*k*r12/2], [[k*a for a in g] for g in (g1, g2)], far)
    worlds = {
        'pair': still([-1.6, 0, 0, 1], [1.6, 0, 0, 1]),
        'cage': still([0, 0, -0.5, 1], [0, 0, 0.5, 1]),
        'five': still([-3, 0.4, 1, 1], [2.5, 1, -0.6, 0.7], [0.3, -2.8, 0.2, 1.4], [0.5, 2.6, 2, 0.4], [-0.4, 0.1, -2.9, 0.9]),
        'dyons': dyons,
    }
    rng = np.random.default_rng(11)
    out['rays'] = []
    for name, world in worlds.items():
        fate = {'sky': 0, 'hole': 0}
        for _ in range(26):
            eye = rng.normal(size=3)
            eye *= rng.uniform(14, 26)/np.linalg.norm(eye)
            aim = rng.normal(size=3)
            aim *= rng.uniform(0, 13 if name == 'five' else 9)/np.linalg.norm(aim)
            look = (aim-eye)/np.linalg.norm(aim-eye)
            end = world.ray(eye, look)
            fate['hole' if 'hole' in end else 'sky'] += 1
            out['rays'].append({'world': name, 'eye': eye.tolist(), 'look': look.tolist(), **end})
        print(name, fate)
    out['worlds'] = {n: {'places': [p.tolist() for p in w.places], 'charges': w.charges, 'far': w.far} for n, w in worlds.items()}
    out['dyons'] = {'charges': [g1, g2], 'tau': [tau.real, tau.imag], 'distance': r12, 'far': far}

    out['cages'] = [cage(d) for d in (0.8, 0.9, 1.0, 1.05)]
    print('cages', out['cages'])

    # The pair from the side: on the line through both holes the ray stays in one plane. The dark stretches of that line
    # on the left, as tan of the angle, with those as thin as 0.0002 near the edges of the others.
    world, eye = worlds['pair'], [0, -22, 0]
    dark = lambda s: 'hole' in world.ray(eye, [s, 1, 0], 1e3)

    def edges(grid):
        seen, found = [dark(s) for s in grid], []
        for a, b, p, q in zip(grid, grid[1:], seen, seen[1:]):
            if p != q:
                for _ in range(16):
                    m = (a+b)/2
                    a, b = (m, b) if dark(m) == p else (a, m)
                found.append((a+b)/2)
        return found

    fine = sorted({round(e+k*2e-4, 7) for e in edges(np.linspace(-0.4, 0, 161)) for k in range(-26, 27)})
    all_ = sorted({round(e, 6) for e in edges(sorted({*fine, *np.linspace(-0.4, 0, 161)}))})
    out['dark'] = [list(x) for x in zip(all_[::2], all_[1::2])]
    print('dark from, to', out['dark'])
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'company.json'), 'w') as f:
        json.dump(out, f, indent=1)


main()
