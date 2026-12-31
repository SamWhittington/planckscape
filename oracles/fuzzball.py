"""Light in the spacetime of a closed string profile, computed from the metric in six dimensions.

    ds^2 = (H1 H5)^(-1/2) (-(dt - A)^2 + (dy + B)^2) + (H1 H5)^(1/2) dx.dx
    H5 = 1 + (Q5/L) Int dv / |x-X|^2,  H1 = 1 + (Q5/L) Int |X'|^2 dv / |x-X|^2,  A = -(Q5/L) Int X' dv / |x-X|^2

Lunin and Mathur, hep-th/0109154 and hep-th/0202072; Q1 = Q5 = Q, |X'| = 1, L = 2 pi. The profile is a closed polygon in
three of the four dimensions. A ray without momentum along y does not feel B, which is left out here.

1. Rays: Hamilton's equations for g^mn p_m p_n / 2, integrals over the profile by Gauss-Legendre rules with 96 points
   a side, derivatives by complex steps, DOP853. Direction in which each ray ends, its delay,
   its least distance from the profile, and by how much it magnifies a small turn of the line of sight.
2. The circle, rays in its plane: the impact parameters between which light reaches the profile,
   from u^2 (u+1) k^2 = u (u^2 + (1+2Q-J^2) u + Q (2+Q-2J)), u = r^2 - 1. The first is a circle of light.
3. The hole with the same charges, H = 1 + Q/r^2: its shadow has the radius 2 sqrt(Q).

    python fuzzball.py        writes fuzzball.json; about a minute
"""
import json, os
import numpy as np
from scipy.integrate import solve_ivp

Q = 1.0
node, weight = np.polynomial.legendre.leggauss(96)


def polygon(points):
    """Closed polygon through the points, centred on the mean of its corners, of length 2 pi."""
    X = np.array(points, float)
    X -= X.mean(axis=0)
    return X*2*np.pi/np.linalg.norm(np.roll(X, -1, axis=0)-X, axis=1).sum()


class World:
    def __init__(self, X):
        way = np.roll(X, -1, axis=0)-X
        size = np.linalg.norm(way, axis=1)
        t = (node+1)/2
        self.X = (X[:, None]+t[:, None]*way[:, None]).reshape(-1, 3)
        self.dv = (size[:, None]*weight/2).ravel()
        self.e = np.repeat(way/size[:, None], len(node), axis=0)

    def upper(self, x):
        """Inverse metric in (t, x1, x2, x3)."""
        d = x-self.X
        w = Q/(2*np.pi)*self.dv/(d*d).sum(axis=1)
        H, A = 1+w.sum(), -(w[:, None]*self.e).sum(axis=0)
        t = np.r_[1, -A]
        g = -np.outer(t, t)/H
        g[1:, 1:] += H*np.eye(3)
        return np.linalg.inv(g)

    def ray(self, eye, look, end=2e4):
        eye, look = np.array(eye, float), np.array(look, float)
        # Light with p_t = -1 that arrives from `look`: -p/|p| in the frame at rest, found from the null condition.
        up = self.upper(eye)
        low = np.linalg.inv(up)
        unit = [np.r_[0, row] for row in np.eye(3)]
        rest = np.r_[1, 0, 0, 0]/np.sqrt(-low[0, 0])
        frame = [u+(u@low@rest)*rest for u in unit]
        frame = [u/np.sqrt(u@low@u) for u in frame]
        k = rest-sum(l*f for l, f in zip(look, frame))
        p = low@k
        p = p/-p[0]

        def rate(_, y):
            x, p = y[1:4], np.r_[-1, y[4:]]
            up = self.upper(x)
            force = []
            for i in range(3):
                z = x.astype(complex)
                z[i] += 1e-30j
                force.append((p@self.upper(z).imag@p)/1e-30/2)
            return np.r_[-(up@p), force]

        out = lambda _, y: y[1:4]@y[1:4]-end**2
        out.terminal, out.direction = True, 1
        s = solve_ivp(rate, [0, 1e9], np.r_[0, eye, p[1:]], method='DOP853', rtol=1e-10, atol=1e-12, events=out)
        y = s.y[:, -1]
        v = rate(0, y)[1:4]
        near = min(np.sqrt(((q[1:4]-self.X)**2).sum(axis=1).min()) for q in s.y.T)
        return v/np.linalg.norm(v), float(-y[0]-np.linalg.norm(eye)-end), float(near)


def window(Q):
    """Impact parameters, against and with the sense of the circle, between which rays in its plane reach it."""
    b = 2*np.sqrt(Q)
    return [-(b+1), b-1 if Q >= 4 else 1+Q/2]


def main():
    t = 2*np.pi*np.arange(32)/32
    curves = {
        'circle': np.c_[np.cos(t), np.sin(t), 0*t],
        'wavy': np.c_[(1+.38*np.cos(5*t))*np.cos(t), (1+.38*np.cos(5*t))*np.sin(t), .42*np.sin(4*t)],
    }
    rng = np.random.default_rng(4)
    out = {'charge': Q, 'curves': {}, 'rays': [], 'windows': [[q, *window(q)] for q in (0.5, 1.0, 4.0)]}
    for name, points in curves.items():
        X = polygon(points)
        out['curves'][name] = X.tolist()
        world = World(X)
        for _ in range(14):
            eye = rng.normal(size=3)
            eye *= rng.uniform(9, 16)/np.linalg.norm(eye)
            aim = rng.normal(size=3)
            aim *= rng.uniform(0.2, 3.4)/np.linalg.norm(aim)
            look = (aim-eye)/np.linalg.norm(aim-eye)
            to, delay, near = world.ray(eye, look)
            turned = look+1e-6*np.cross(look, eye/np.linalg.norm(eye)+aim)
            turn = np.linalg.norm(turned/np.linalg.norm(turned)-look)
            grows = np.linalg.norm(world.ray(eye, turned/np.linalg.norm(turned))[0]-to)/turn
            out['rays'].append({'curve': name, 'eye': eye.tolist(), 'look': look.tolist(), 'to': to.tolist(), 'delay': delay, 'near': near, 'grows': float(grows)})
            print(name, np.round(to, 5), round(delay, 4), 'near', round(near, 4), 'grows', round(float(grows), 1), flush=True)
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fuzzball.json'), 'w') as f:
        json.dump(out, f, indent=1)


main()
