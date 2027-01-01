"""Hawking's radiation where space has a grain, for src/views/radiation.

Corley and Jacobson, hep-th/9601073: the field (equation 6), its norm (7), the stationary problem (17), the number (23 and
29), the speed of space v = sign(x) sqrt(tanh((2 kappa x)^2)) / 2 - 1 (34). "fast", F^2 = k^2 + k^4 / 12: Corley,
hep-th/9710075, equation 6. "slow", F^2 = 4 sin^2(k / 2): the lattice of Jacobson and Mattingly, hep-th/9908099, but with
x continuous. With pi = (d_t + v d_x) phi the norm that stays is i int (phi* pi - pi* phi) dx, which is
int 2 F (|phi+|^2 - |phi-|^2) dk / (2 pi) for phi+- = (phi +- i pi / F) / 2, F > 0. T = kappa / (2 pi).

Two ways that share only v and F:
 - "created": for each Killing frequency the wave exp(-i omega t) phi(x) that leaves a single outgoing wave at late
   times: plane waves with smooth cuts plus a remainder close to the horizon, derivatives by Fourier sums, solved by
   least squares. |beta|^2 is the flux of the wave of negative norm over the outgoing flux, N its mean over the packet;
 - "evolve": the packet itself, taken back in time by Chebyshev's series for the exponential of the whole operator, which
   has no error of a time step; derivatives by Fourier sums on a ring, whose seam the packet does not reach.

In the output k belongs to exp(i k x - i omega t) with omega > 0, so waves of negative norm have k < 0 (their complex
conjugates have -k, -omega and the same velocity). "own" is the velocity through space, +-F'(k); "velocity" is
d omega / dk at fixed v = dx / dt = own + v. The errors are absolute: of N, the largest difference between the two ways;
of the spectrum, between two grids of "created", and "evolved" is that from the packets themselves, whose Fourier sums
at one k are less sharp. Writes radiation.json: python3 oracles/radiation.py (about a minute)
"""
import json
import os
from pathlib import Path

for name in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ[name] = '1'

import numpy as np
from scipy.fft import fft, ifft, next_fast_len
from scipy.integrate import solve_ivp
from scipy.linalg import lstsq
from scipy.optimize import brentq
from scipy.special import erfc, jv

KINDS = ('slow', 'fast')
PACKETS = [(0.16, 1.5), (0.16, 3), (0.1, 2), (0.24, 1.5), (0.24, 4)]  # kappa, q = omega0 / T
SHOWN = [(0.16, 1.5), (0.24, 4)]  # those with a spectrum
WIDTH = 0.24
F = dict(slow=lambda k: 2 * abs(np.sin(k / 2)), fast=lambda k: abs(k) * np.sqrt(1 + k * k / 12))
SLOPE = dict(slow=lambda k: np.sign(np.sin(k / 2)) * np.cos(k / 2),
             fast=lambda k: np.sign(k) * (1 + k * k / 6) / np.sqrt(1 + k * k / 12))
EARLY = dict(slow=-0.5, fast=-1.5)  # the speed of space where the short waves come from


def speed(x, kappa):
    return np.sign(x) * np.sqrt(np.tanh((2 * kappa * x) ** 2)) / 2 - 1


def temperature(kappa):
    return kappa / (2 * np.pi)


def flat(kappa):
    """From this distance on v is constant to all digits."""
    return 4.3 / (2 * kappa)


def waves(kind, omega):
    """k, sign of the norm and v of the plane waves: omega = sign F(k) + v k. "back" is the long wave that falls in."""
    def root(sign, v, a, b):
        return brentq(lambda k: sign * F[kind](k) + v * k - omega, a, b, xtol=1e-15, rtol=1e-15), sign, v
    v, far = EARLY[kind], dict(slow=6, fast=30)[kind]
    top = dict(slow=2 * np.pi / 3, fast=2.3)[kind]
    return dict(out=root(1, -0.5, 0, top), back=root(1, -0.5, -3, 0), plus=root(1, v, top, far), minus=root(-1, v, -far, -top))


def drift(kind, wave):
    k, sign, v = wave
    return sign * SLOPE[kind](k) + v


class Horizon:
    """The stationary problem on |x| < inner, where the remainder lives, with room for the cuts around it."""

    def __init__(self, kind, kappa, step=1 / 8, soft=2.0, room=4.0):
        self.kind, inner = kind, flat(kappa) + room
        half = inner + 12.4 * soft + 1
        n = 2 * int(np.ceil(half / step))
        self.x = x = (np.arange(n) - n // 2) * step
        k, v, one = 2 * np.pi * np.fft.fftfreq(n, step), speed(x, kappa), np.eye(n)
        slope = np.where(np.arange(n) == n // 2, 0, 1j * k)
        D = ifft(slope[:, None] * fft(one, axis=0), axis=0)
        # (-i omega + d_x v)(-i omega + v d_x) phi + F^2 phi = 0, in powers of omega
        self.first = -1j * (D * v + v[:, None] * D)
        self.second = (D * v ** 2) @ D + ifft((F[kind](k) ** 2)[:, None] * fft(one, axis=0), axis=0)
        self.near, self.rows = abs(x) < inner, abs(x) < half - 12.4 * soft
        cut = lambda y: erfc((0.3 * flat(kappa) - y) / soft) * erfc((y - half + 6.2 * soft) / soft) / 4
        self.cuts = {-0.5: cut(x), -1.5: cut(-x)}  # the waves outside, and those inside

    def fluxes(self, omega):
        """Of the waves that were there early, for one unit that leaves: minus is |beta|^2."""
        L = self.second + omega * self.first - omega ** 2 * np.eye(len(self.x))
        found = waves(self.kind, omega)
        source = {n: (L @ (self.cuts[v] * np.exp(1j * k * self.x))) * self.rows for n, (k, _, v) in found.items()}
        names = ('back', 'plus', 'minus')
        M = np.column_stack([L[:, self.near]] + [source[n] for n in names])
        size = dict(zip(names, lstsq(M, -source['out'], cond=1e-15, lapack_driver='gelsy')[0][-3:]), out=1)
        flux = {n: abs(size[n]) ** 2 * F[self.kind](w[0]) * abs(drift(self.kind, w)) for n, w in found.items()}
        return {n: float(flux[n] / flux['out']) for n in names}


def shape(kind, kappa, q):
    k0 = waves(kind, q * temperature(kappa))['out'][0]
    return k0, WIDTH * k0


def created(kind, kappa, q, **how):
    """N and the thermal number, as means over the norm of the packet; |beta|^2 over Planck's law is smooth in omega."""
    T, (k0, s), horizon = temperature(kappa), shape(kind, kappa, q), Horizon(kind, kappa, **how)
    k = np.linspace(0, k0 + 7 * s, 4001)[1:]
    omega, weight = F[kind](k) - k / 2, F[kind](k) * np.exp(-((k - k0) / s) ** 2)
    a, b = omega[np.searchsorted(k, k0 - 3.5 * s)], omega[-1]
    nodes = (a + b) / 2 + (b - a) / 2 * np.cos(np.pi * (np.arange(14) + 0.5) / 14)
    ratio = [horizon.fluxes(w)['minus'] * np.expm1(w / T) for w in nodes]
    fit = np.polynomial.Chebyshev.fit(nodes, ratio, 13, domain=[a, b])
    planck = 1 / np.expm1(omega / T)
    mean = lambda y: float((y * weight).sum() / weight.sum())
    return mean(planck * fit(np.maximum(omega, a))), mean(planck)


def evolve(kind, kappa, q, ratios=()):
    """The packet itself: N, the norm early / late, and |beta|^2 at omega = ratio T."""
    T, (k0, s), edge = temperature(kappa), shape(kind, kappa, q), flat(kappa)
    step = min(0.4, 0.072 / kappa)  # pi / step near 2 pi or 4 pi, where the slow F = 0, makes the ring unstable
    found = waves(kind, q * T)
    late, *early = [abs(drift(kind, found[name])) for name in ('out', 'plus', 'minus')]
    reach = 6.2 / s  # half the length of the packet; the early ones are longer, as they are faster
    x0, back = edge + reach, 1.05 * (edge / min(early) + reach / late)
    time = x0 / late + np.log(4 / k0) / kappa + back
    far = max(early) * (back + reach / late) + edge
    left, right = (-edge - 25, far) if kind == 'slow' else (-far - 12, x0 + reach)
    n = next_fast_len(int((right - left) / step))
    x, k = left + np.arange(n) * step, 2 * np.pi * np.fft.fftfreq(n, step)
    f, slope = F[kind](k), np.where(np.arange(n) * 2 == n, 0, 1j * k)
    # A ring has to come back from -1/2 to -3/2 somewhere: in its first 12 units.
    v = np.where(x < left + 12, -0.5 - erfc(left + 6 - x) / 2, speed(x, kappa))
    # The sum over the waves k > 0, close enough to the integral for the whole ring.
    ks = np.arange(1, 4 * n) * (np.pi / (2 * n * step))
    ks = ks[ks < k0 + 7 * s]
    c = np.exp(-((ks - k0) / s) ** 2 / 2 - 1j * ks * x0)
    state = np.zeros((2, n), complex)
    for part in np.array_split(np.arange(len(ks)), 20):
        state += np.array([c[part], -1j * F[kind](ks[part]) * c[part]]) @ np.exp(1j * np.outer(ks[part], x))
    state = fft(state)

    def norms(u):
        some = f > 1e-9
        return [float((abs(f * u[0] + sign * 1j * u[1])[some] ** 2 / f[some]).sum()) for sign in (1, -1)]

    def density(u, wave):
        """The norm of the plane wave in d omega."""
        phi, pi = (np.exp(-1j * wave[0] * x) @ ifft(y) for y in u)
        return abs(F[kind](wave[0]) * phi + wave[1] * 1j * pi) ** 2 / F[kind](wave[0]) / abs(drift(kind, wave))

    def change(u):
        """-(d/dt) / most, on the Fourier sums."""
        flow = fft(v * ifft(np.array([slope * u[0], u[1]])))
        return np.array([flow[0] - u[1], slope * flow[1] + f ** 2 * u[0]]) / most

    start, most = norms(state), 1.02 * (1.5 * np.pi / step + f.max())
    each = [waves(kind, r * T) for r in ratios]
    before = [density(state, w['out']) for w in each]
    # Nothing of a slow packet is ever deep inside, but the seam and the horizon enclose a room where noise of k near
    # 2 pi would grow like exp(0.1 t): it is wiped out there before it can cross that room.
    wipe = erfc(-(x + edge + 7) / 1.5) / 2 if kind == 'slow' else None
    steps = int(np.ceil(time / 2.5 if kind == 'slow' else time * most / 300))
    z = time * most / steps
    series = jv(np.arange(int(z + 12 * z ** (1 / 3) + 10)), z)
    for _ in range(steps):  # exp(-A t) = J_0 + 2 sum J_m U_m with U_m+1 = 2 (-A / most) U_m + U_m-1
        a, b = state, change(state)
        state = series[0] * a + 2 * series[1] * b
        for j in series[2:]:
            a, b = b, 2 * change(b) + a
            state += 2 * j * b
        if wipe is not None:
            state = fft(wipe * ifft(state))
    end = norms(state)
    return dict(N=end[1] / (end[0] - end[1]), norm=(end[0] - end[1]) / (start[0] - start[1]),
                spectrum=[density(state, w['minus']) / b for w, b in zip(each, before)])


def ray(kind, kappa, omega, x, times, tol=1e-13):
    """Hamilton's equations for omega = F(k) + v(x) k, back in time."""
    def steep(x):
        y = 2 * kappa * abs(x)
        return kappa * (y / np.sqrt(np.tanh(y * y)) / np.cosh(y * y) ** 2 if 0 < y < 15 else float(y == 0))

    k = brentq(lambda k: F[kind](k) + speed(x, kappa) * k - omega, 0, 2, xtol=1e-15, rtol=1e-15)
    rhs = lambda t, y: [SLOPE[kind](y[1]) + speed(y[0], kappa), -steep(y[0]) * y[1]]
    run = solve_ivp(rhs, (0, times[-1]), [x, k], method='DOP853', rtol=tol, atol=tol / 10, t_eval=times, max_step=1)
    drifted = abs(F[kind](run.y[1]) + speed(run.y[0], kappa) * run.y[1] - omega).max()
    return k, run.y.T, drifted


def above(*errors, least):
    """The largest error, rounded up to one digit."""
    worst = max(max(errors), least)
    size = 10.0 ** np.floor(np.log10(worst))
    return float(f'{np.ceil(worst / size - 1e-9) * size:.0e}')


def main():
    packets, norms, spectra, lines, paths = [], [], [], [], []
    wrong = dict(N=[], stationary=[], evolved=[], norm=[], ray=[])
    for kind in KINDS:
        for kappa, q in PACKETS:
            N, thermal = created(kind, kappa, q)
            ratios = [round(q * (0.64 + 0.09 * j), 6) for j in range(9)] if (kappa, q) in SHOWN else []
            found = evolve(kind, kappa, q, ratios)
            wrong['N'] += [abs(N - found['N']), abs(N - created(kind, kappa, q, step=1 / 6, soft=2.4, room=6)[0])]
            wrong['norm'].append(abs(found['norm'] - 1))
            packets.append(dict(kind=kind, kappa=kappa, q=q, k0=round(shape(kind, kappa, q)[0], 12), N=round(N, 7),
                                thermal=round(thermal, 9)))
            norms.append(dict(kind=kind, kappa=kappa, q=q, ratio=round(found['norm'], 9)))
            if ratios:
                one, two = Horizon(kind, kappa), Horizon(kind, kappa, step=1 / 6, soft=2.4, room=6)
                beta = [[h.fluxes(r * temperature(kappa))['minus'] for r in ratios] for h in (one, two)]
                wrong['stationary'] += [abs(a - b) for a, b in zip(*beta)]
                wrong['evolved'] += [abs(a - b) for a, b in zip(beta[0], found['spectrum'])]
                spectra.append(dict(kind=kind, kappa=kappa, q=q, pairs=[[r, round(b, 9)] for r, b in zip(ratios, beta[0])]))
            print(packets[-1], 'evolved', found['N'], 'norm', found['norm'], flush=True)
        kappa, omega = 0.16, 1.5 * temperature(0.16)
        lines.append(dict(kind=kind, kappa=kappa, omega=omega, **{
            name: dict(k=round(w[0], 12), norm=w[1], v=w[2], own=round(float(drift(kind, w) - w[2]), 12),
                       velocity=round(float(drift(kind, w)), 12)) for name, w in waves(kind, omega).items()}))
        times = [-40, -80, -110, -125, -135, -145, -160, -180, -210, -240]
        k, path, drifted = ray(kind, kappa, omega, 60, times)
        wrong['ray'] += [drifted, abs(path - ray(kind, kappa, omega, 60, times, 1e-11)[1]).max()]
        paths.append(dict(kind=kind, kappa=kappa, omega=omega, x=60, k=round(k, 12),
                          path=[[t, round(float(x), 9), round(float(k), 10)] for t, (x, k) in zip(times, path)]))
    print({name: max(errors) for name, errors in wrong.items()})
    out = dict(packets=dict(error=above(*wrong['N'], least=1e-7), values=packets),
               spectrum=dict(error=above(*wrong['stationary'], least=1e-9), evolved=above(*wrong['evolved'], least=1e-9),
                             values=spectra),
               norm=dict(error=above(*wrong['norm'], least=1e-9), values=norms),
               waves=dict(error=1e-12, values=lines),
               rays=dict(error=above(*wrong['ray'], least=1e-9), values=paths))
    Path(__file__).with_suffix('.json').write_text(json.dumps(out, indent=1) + '\n')


if __name__ == '__main__':
    main()
