"""Builds models/car.glb, the street's parked cars, with numpy alone:  python -I tools/make_car.py models/car.glb

The body is one smooth skin: a stack of closed plan outlines (superellipses) from the sill to the roof, splined
in height, so the nose, wings, screen pillars and roof run into one another as they do on a pressed steel car.
Glass, lamps, grille and trim are areas of that same skin, so they sit flush in it; the wheel arches are cut out of
it and lined. Inside are a floor, seats, dashboard and steering wheel, seen through the glass.
(The earlier model, extruded and bevelled in Blender, had opaque glass, block lamps and shut lines that ran down
across the tyres: "primitive cars" in every blind review to r266.)

Two bodies, nodes car_hatch and car_estate, and a light version of each for the distance (_far). Length 4.1 m along +x (the front), width 1.78 m along z, y up, standing on
y = 0; axles at x = +-0.33 of the length. Materials by name, which the street recolours or keeps: mat_carpaint (per
car), mat_carglass, car_tyre, car_rim, car_trim, car_lampF, car_lampR, car_lampA, car_lampH (the dark lamp bowls),
car_seat, car_plateF, car_plateR."""
import sys, math, json, struct
import numpy as np

out = sys.argv[-1] if sys.argv[-1].endswith('.glb') else 'car.glb'
AX, WR, ARCH = 4.1 * 0.33, 0.315, 0.372      # axle, tyre radius, arch radius
MATS = {
    'mat_carpaint': ((0.3, 0.05, 0.05), 0.3, 0.5), 'mat_carglass': ((0.02, 0.025, 0.03), 0.05, 0.0), 'car_tyre': ((0.018, 0.018, 0.019), 0.88, 0.0),
    'car_rim': ((0.56, 0.57, 0.59), 0.28, 0.85), 'car_trim': ((0.014, 0.014, 0.016), 0.55, 0.0), 'car_lampF': ((0.85, 0.86, 0.84), 0.12, 0.1, (0.2, 0.2, 0.19)),
    'car_lampR': ((0.4, 0.012, 0.014), 0.16, 0.0, (0.2, 0.006, 0.006)), 'car_lampA': ((0.7, 0.3, 0.02), 0.3, 0.0, (0.12, 0.05, 0.0)), 'car_lampH': ((0.05, 0.052, 0.056), 0.1, 0.3),
    'car_seat': ((0.045, 0.046, 0.05), 0.9, 0.0), 'car_plateF': ((0.85, 0.85, 0.83), 0.5, 0.0), 'car_plateR': ((0.85, 0.65, 0.05), 0.5, 0.0)}

FAR = False       # building the light version


class Mesh:
    """triangles by material, with their own normals"""
    def __init__(s): s.d = {}
    def tri(s, mat, P, N, F):
        L = s.d.setdefault(mat, [[], [], [], 0]); L[0].append(np.asarray(P, float)); L[1].append(np.asarray(N, float)); L[2].append(np.asarray(F, int) + L[3]); L[3] += len(P)
    def flat(s, mat, P, F, sharp=50):
        """indexed faces, normals smoothed across edges shallower than sharp degrees"""
        P = np.asarray(P, float); F = np.asarray(F, int); T = P[F]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); a = np.linalg.norm(n, axis=1); k = a > 1e-10; F, n, a = F[k], n[k], a[k]; u = n / a[:, None]
        by = {}
        for i, f in enumerate(F):
            for v in f: by.setdefault(tuple(np.round(P[v], 5)), []).append(i)
        c = math.cos(math.radians(sharp)); V, N = [], []
        for i, f in enumerate(F):
            for v in f:
                q = [j for j in by[tuple(np.round(P[v], 5))] if u[j] @ u[i] > c]; m = n[q].sum(0); V.append(P[v]); N.append(m / (np.linalg.norm(m) or 1))
        s.tri(mat, V, N, np.arange(len(V)).reshape(-1, 3))


def quads(nu, nv, closed=False):
    F = []
    for i in range(nu if closed else nu - 1):
        for j in range(nv - 1):
            a, b = i * nv + j, ((i + 1) % nu) * nv + j; F += [(a, b, b + 1), (a, b + 1, a + 1)]
    return np.array(F)


def rbox(m, mat, size, at, r=0.02, rot=None, seg=1):
    """a box with rounded edges"""
    n = 2 if FAR else seg * 2 + 2; h = np.array(size) / 2; r = 0 if FAR else min(r, *(h * 0.98)); P, F = [], []; t = np.linspace(-1, 1, n)
    for ax in range(3):
        for sg in (-1, 1):
            b = len(P); u, v = (ax + 1) % 3, (ax + 2) % 3
            for i in t:
                for j in t:
                    c = np.zeros(3); c[ax] = sg; c[u] = i; c[v] = j; core = np.sign(c) * (h - r) * np.minimum(1, np.abs(c) * 1.6); d = c * np.array([1, 1, 1.0]); e = np.where(np.abs(c) > 0.62, c, 0); e = e / (np.linalg.norm(e) or 1); P.append(core + e * r)
            for i in range(n - 1):
                for j in range(n - 1):
                    a = b + i * n + j; q = [(a, a + n, a + n + 1), (a, a + n + 1, a + 1)]; F += q if sg > 0 else [f[::-1] for f in q]
    P = np.array(P)
    if rot is not None: P = P @ rot.T
    m.flat(mat, P + np.array(at), F, 60)


def Rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
def Rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1.0, 0, 0], [0, c, -s], [0, s, c]])


def lathe(m, mat, prof, at, side, seg=26, sharp=35):
    """a profile (radius, out along z) turned about the wheel's axle"""
    A = np.linspace(0, 2 * math.pi, seg, endpoint=False); P = np.array([[r * math.cos(a), r * math.sin(a), z * side] for a in A for r, z in prof]) + np.array(at); F = quads(seg, len(prof), True)
    m.flat(mat, P, F if side < 0 else F[:, ::-1], sharp)


def wheel(m, x, z, side, spokes, far=False):
    at = (x, WR, z); w = 0.1
    if far:
        lathe(m, 'car_tyre', [(0.212, w - 0.01), (0.3, w - 0.01), (0.315, w - 0.05), (0.315, -w)], at, side, 16); lathe(m, 'car_lampH', [(0, 0.03), (0.212, 0.03)], at, side, 12)
        for k in range(5): a = k * 1.2566 + 0.25; rbox(m, 'car_rim', (0.17, 0.05, 0.02), (x + 0.12 * math.cos(a), WR + 0.12 * math.sin(a), z + side * 0.07), 0, Rz(a))
        return
    lathe(m, 'car_tyre', [(0.212, w - 0.012), (0.225, w + 0.002), (0.262, w + 0.004), (0.292, w - 0.006), (0.309, w - 0.026), (0.315, w - 0.05), (0.315, -w + 0.05), (0.305, -w + 0.02), (0.22, -w)], at, side)
    lathe(m, 'car_rim', [(0.19, -0.07), (0.196, w - 0.03), (0.206, w - 0.012), (0.216, w - 0.004), (0.221, w - 0.012), (0.216, w - 0.03)][::1], at, side)
    lathe(m, 'car_lampH', [(0.0, 0.0), (0.15, 0.002), (0.155, -0.02)], at, side, 28)        # the brake disc
    lathe(m, 'car_trim', [(0.0, -0.03), (0.2, -0.03)], at, side, 24)                        # the dark behind it
    lathe(m, 'car_rim', [(0.0, w - 0.022), (0.03, w - 0.024), (0.036, w - 0.03), (0.062, w - 0.036), (0.066, w - 0.07)], at, side, 24)
    for k in range(spokes):
        for off in (-0.13, 0.13):                                                          # a pair of blades to each spoke
            a0 = 2 * math.pi * k / spokes + 0.25; P = []
            for r, wd, zf, th in ((0.05, 0.016, w - 0.036, 0.035), (0.12, 0.013, w - 0.03, 0.03), (0.2, 0.0135, w - 0.022, 0.028)):
                a = a0 + off * (0.55 + 0.45 * (r - 0.05) / 0.15) * (1.5 if spokes < 6 else 1.05); ca, sa = math.cos(a), math.sin(a)
                for s_, d in ((-1, 0.004), (-0.55, 0), (0.55, 0), (1, 0.004), (1, th), (-1, th)): P.append((r * ca - s_ * wd * sa, r * sa + s_ * wd * ca, (zf - d) * side))
            F = []
            for i in range(2):
                for j in range(6): a, b = i * 6 + j, i * 6 + (j + 1) % 6; F += [(a, b, b + 6), (a, b + 6, a + 6)]
            F = np.array(F); m.flat('car_rim', np.array(P) + np.array(at), F[:, ::-1] if side > 0 else F, 40)


def spline(y, X):
    """a monotone cubic through (y, X) rows: no overshoot, so no waves in the panels"""
    y = np.asarray(y, float); X = np.asarray(X, float); h = np.diff(y); d = np.diff(X, axis=0) / h[:, None]; t = np.zeros_like(X); t[0], t[-1] = d[0], d[-1]
    for i in range(1, len(y) - 1):
        w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; k = d[i - 1] * d[i] > 0
        with np.errstate(divide='ignore', invalid='ignore'): t[i] = np.where(k, (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]), 0)
    def f(q):
        q = np.asarray(q, float); i = np.clip(np.searchsorted(y, q, 'right') - 1, 0, len(h) - 1); u = ((q - y[i]) / h[i])[:, None]; H = h[i][:, None]
        return (2 * u ** 3 - 3 * u ** 2 + 1) * X[i] + (u ** 3 - 2 * u ** 2 + u) * H * t[i] + (-2 * u ** 3 + 3 * u ** 2) * X[i + 1] + (u ** 3 - u ** 2) * H * t[i + 1]
    return f


def car(estate, far=False):
    """far: the version drawn beyond 30 m, a sixth of the triangles, with nothing inside"""
    m = Mesh(); L2 = 2.05
    # level: height at the front, at the tail; reach forward, back; half width; squareness of the plan's nose and tail
    rr = -1.66 if estate else -1.42
    LV = [(0.19, 0.21, 1.86, -1.88, 0.79, 4.6, 5.0), (0.235, 0.25, 1.965, -1.965, 0.86, 4.6, 5.0), (0.33, 0.34, 2.035, -2.03, 0.886, 4.5, 5.0), (0.48, 0.515, 2.05, -2.068, 0.896, 4.4, 5.0),
          (0.6, 0.575, 2.03, -2.022, 0.884, 4.3, 5.0), (0.7, 0.75, 1.975, -2.012, 0.893, 4.2, 5.0), (0.765, 0.86, 1.89, -1.985, 0.88, 4.2, 4.9), (0.815, 0.915, 1.75, -1.955, 0.852, 4.3, 4.8),
          (0.862, 0.945, 1.5, -1.935, 0.818, 4.4, 4.7), (0.91, 0.958, 1.2, -1.92, 0.793, 4.5, 4.7), (0.94, 0.972, 1.02, -1.905, 0.778, 4.6, 4.7),
          (1.06, 1.08, 0.82, -1.87 if estate else -1.80, 0.742, 4.6, 4.7), (1.2, 1.215, 0.575, -1.82 if estate else -1.67, 0.697, 4.5, 4.6), (1.32, 1.325, 0.35, -1.76 if estate else -1.54, 0.65, 4.2, 4.4),
          (1.385, 1.38, 0.19, rr - 0.05, 0.605, 3.8, 4.0), (1.425, 1.415, 0.02, rr + 0.07, 0.53, 3.3, 3.5), (1.45, 1.435, -0.2, rr + 0.32, 0.38, 2.8, 2.9), (1.461, 1.443, -0.5, -1.05, 0.12, 2.3, 2.3), (1.463, 1.445, -0.7, -0.85, 0.0, 2, 2)]
    k0 = np.arange(len(LV)); f = spline(k0, LV); lv = np.unique(np.concatenate([np.linspace(0, 10, 16 if far else 34), np.linspace(10, 14, 6 if far else 13), np.linspace(14, 18, 5 if far else 8)])); T = f(lv)
    n = 60 if far else 132; ph = np.linspace(0, 2 * math.pi, n, endpoint=False)
    def at(p, row):
        """a point of the skin at plan angle p (0 the nose, pi the tail, +z side first) on level row"""
        yF, yR, xF, xR, hw, nF, nR = row; c, s = math.cos(p), math.sin(p); b_ = min(1, max(0, (0.64 - hw) / 0.4)); b_ = b_ * b_ * (3 - 2 * b_); mid = -0.15 * (1 - b_) + (xF + xR) / 2 * b_; mid = min(max(mid, xR + 0.02), xF - 0.02) if xF - xR > 0.05 else (xF + xR) / 2
        e = nF if c >= 0 else nR; a = xF - mid if c >= 0 else mid - xR; x = mid + a * math.copysign(abs(c) ** (2 / e), c); z = hw * math.copysign(abs(s) ** (2 / e), s)
        u = (x - xR) / (xF - xR) if xF - xR > 1e-6 else 0.5; return x, yR + (yF - yR) * (u * u * (3 - 2 * u)), z
    # plan angles spaced evenly by distance round the waist, so the sides are as finely divided as the corners
    row = f(np.array([4.0]))[0]; q = np.linspace(0, 2 * math.pi, 4001); C = np.array([at(p, row) for p in q]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); ph = np.interp(np.linspace(0, s[-1], n, endpoint=False), s, q)
    G = np.array([[at(p, r) for r in T] for p in ph])                        # G[angle, level]
    def flare(G):
        """the wing swells a little round each wheel"""
        for sx in (-1, 1): d = np.hypot(G[..., 0] - sx * AX, G[..., 1] - WR); k = np.clip(1 - np.abs(d - ARCH) / 0.16, 0, 1) ** 2 * (np.abs(G[..., 2]) > 0.6) * (G[..., 1] < 0.86); G[..., 2] += np.sign(G[..., 2]) * 0.014 * k
        return G
    G = flare(G)
    du = np.roll(G, -1, 0) - np.roll(G, 1, 0); dv = np.empty_like(G); dv[:, 1:-1] = G[:, 2:] - G[:, :-2]; dv[:, 0] = G[:, 1] - G[:, 0]; dv[:, -1] = G[:, -1] - G[:, -2]
    N = np.cross(dv, du); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9); N[:, -3:] = (0, 1, 0)
    if (N[..., 2] * G[..., 2]).sum() < 0: N = -N
    N[:, -3:] = (0, 1, 0)
    # what the skin is made of: convex outlines cut out of it, each a list of functions of (x, y, |z|) that are positive inside, the first that holds a piece winning
    Cx, bx = (lambda y: (-1.735 if estate else -1.5) + (0.24 if estate else 0.62) * (y - 0.96)), (lambda y: -0.1 + 0.08 * (y - 0.96))
    def window(e): return [lambda x, y, a: y - 0.987 + e, lambda x, y, a: 1.345 + e - y, lambda x, y, a: 0.70 - 1.72 * (y - 0.96) + 1.6 * e - x, lambda x, y, a: x - Cx(y) + e]
    def screen(e): return [lambda x, y, a: y - 0.975 + e, lambda x, y, a: 1.362 + e - y, lambda x, y, a: 0.69 - 0.3 * (y - 0.96) + e - a, lambda x, y, a: x - 0.05]
    def back(e): return [lambda x, y, a: y - 1.0 + e, lambda x, y, a: 1.34 + e - y, lambda x, y, a: 0.672 - 0.3 * (y - 0.96) + e - a, lambda x, y, a: -1.25 - x]
    bar = lambda x0, w: [lambda x, y, a: x - x0 - bx(y) + w, lambda x, y, a: x0 + bx(y) + w - x]
    lamp = lambda e: [lambda x, y, a: y - 0.628 + e - 0.09 * (a - 0.45), lambda x, y, a: 0.728 + e + 0.05 * (a - 0.45) - y, lambda x, y, a: a - 0.47 - 0.5 * (0.73 - y) + e, lambda x, y, a: x - 1.66 + e + 0.5 * (0.68 - y)]
    rear = lambda e: [lambda x, y, a: y - 0.715 + e, lambda x, y, a: 0.885 + e - y, lambda x, y, a: a - 0.52 + e, lambda x, y, a: -1.78 + e - 0.3 * (y - 0.8) - x]
    # the tail lamp's cells: a reversing light and an indicator along its foot, the dark dividers between, the red above
    cell = lambda a0, a1: [lambda x, y, a: y - 0.727, lambda x, y, a: 0.768 - y, lambda x, y, a: a - a0, lambda x, y, a: a1 - a, lambda x, y, a: -1.8 - x]
    seam = [lambda x, y, a: y - 0.722, lambda x, y, a: 0.779 - y, lambda x, y, a: a - 0.525, lambda x, y, a: -1.8 - x]
    UP = ([('car_trim', window(0) + bar(0, 0.042))] + ([('car_trim', window(0) + bar(-1.02, 0.035))] if estate else []) + [('mat_carglass', window(0)), ('car_trim', window(0.018))])
    UP = UP + [('mat_carglass', screen(0)), ('car_trim', screen(0.022)), ('mat_carglass', back(0)), ('car_trim', back(0.022))]
    LOW = [('car_trim', [lambda x, y, a: 0.292 - y]), ('car_lampH', lamp(0)), ('car_trim', lamp(0.007)), ('car_lampF', cell(0.535, 0.605)), ('car_lampA', cell(0.62, 0.72)), ('car_lampH', seam), ('car_lampR', rear(0)), ('car_trim', rear(0.007)),
           ('car_trim', [lambda x, y, a: y - 0.658, lambda x, y, a: 0.712 - y, lambda x, y, a: 0.43 + 0.5 * (y - 0.68) - a, lambda x, y, a: x - 1.5]),
           ('car_trim', [lambda x, y, a: y - 0.325, lambda x, y, a: 0.462 - y, lambda x, y, a: 0.66 - 0.6 * (y - 0.325) - a, lambda x, y, a: x - 1.5]), ('car_trim', [lambda x, y, a: 0.415 - y, lambda x, y, a: -1.7 - x])]
    def split(poly, g):
        """a polygon of (point, normal) cut by g = 0: the piece where g is positive, and the rest"""
        v = [g(p[0], p[1], abs(p[2])) for p in poly]; A, B = [], []
        if min(v) >= 0: return poly, []
        if max(v) <= 0: return [], poly
        for i, p in enumerate(poly):
            q, a, b = poly[(i + 1) % len(poly)], v[i], v[(i + 1) % len(poly)]
            if a >= 0: A.append(p)
            if a <= 0: B.append(p)
            if a * b < 0: A.append(p + (q - p) * (a / (a - b))); B.append(A[-1])
        return A, B
    arch = [lambda x, y, a, c=c: math.hypot(x - c, y - WR) - ARCH for c in (-AX, AX)]; soup = {}; nl = len(T)
    for i in range(n):
        j = (i + 1) % n
        for k in range(nl - 1):
            quad = [np.concatenate([G[a], N[a]]) for a in ((i, k), (j, k), (j, k + 1), (i, k + 1))]; c = np.mean(quad, 0)
            if (np.cross(quad[1][:3] - quad[0][:3], quad[2][:3] - quad[0][:3]) + np.cross(quad[2][:3] - quad[0][:3], quad[3][:3] - quad[0][:3])) @ c[3:] < 0: quad = quad[::-1]
            if abs(c[2]) > 0.5 and c[1] < 0.8:
                for g in arch: quad = split(quad, g)[0] if quad else quad
            left = [quad] if quad else []; up = c[1] > 0.93
            for mat, gs in UP if up else LOW:
                rest = []
                for poly in left:
                    for g in gs:
                        poly, o = split(poly, g)
                        if len(o) > 2: rest.append(o)
                        if len(poly) < 3: break
                    if len(poly) > 2: soup.setdefault(mat, []).append(poly)
                left = rest
            soup.setdefault('mat_carpaint', []).extend(left)
    for mat, L in soup.items():
        V = np.concatenate([np.array(p) for p in L]); F, b = [], 0
        for p in L: F += [(b, b + i, b + i + 1) for i in range(1, len(p) - 1)]; b += len(p)
        m.tri(mat, V[:, :3], V[:, 3:] / np.maximum(np.linalg.norm(V[:, 3:], axis=1, keepdims=True), 1e-9), F)

    FG = flare(np.array([[at(p, r) for r in f(np.linspace(0.5, 10.2, 90))] for p in np.interp(np.linspace(0, s[-1], 700, endpoint=False), s, q)])).reshape(-1, 3)
    def skin(x, y, sz=1):
        """the skin's half width beside (x, y)"""
        E = FG[(FG[:, 2] * sz > 0.3) & (np.abs(FG[:, 0] - x) < 0.1)]; d = (E[:, 0] - x) ** 2 + (E[:, 1] - y) ** 2; q_ = np.argsort(d)[:4]; w = 1 / (d[q_] + 1e-6); return float((np.abs(E[q_, 2]) * w).sum() / w.sum())
    def end(z, y, sg):
        """how far the nose (sg 1) or the tail (-1) reaches at (z, y)"""
        E = FG[(FG[:, 0] * sg > 1.2) & (np.abs(FG[:, 2] - z) < 0.12)]; d = (E[:, 2] - z) ** 2 + (E[:, 1] - y) ** 2; q_ = np.argsort(d)[:4]; w = 1 / (d[q_] + 1e-6); return float((E[q_, 0] * w).sum() / w.sum())
    def strip(pts, wd, mat='car_trim', lift=0.0025):
        """a line laid on the car's side: (x, y) points, both sides"""
        for sz in (-1, 1):
            P, F = [], []
            for i, (x, y) in enumerate(pts):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; t = np.array([b[0] - a[0], b[1] - a[1]], float); t /= np.linalg.norm(t) or 1
                for s_ in (-1, 1): xx, yy = x - t[1] * wd / 2 * s_, y + t[0] * wd / 2 * s_; P.append((xx, yy, sz * (skin(xx, yy, sz) + lift)))
            for i in range(len(pts) - 1): a = 2 * i; F += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
            F = np.array(F); P = np.array(P); t = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]); m.flat(mat, P, F if t[2] * sz > 0 else F[:, ::-1], 80)
    ln = lambda *p: [(p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t) for i in range(len(p) - 1) for t in np.linspace(0, 1, 9)[: 9 if i == len(p) - 2 else 8]]
    # shut lines: the front door's leading edge, the pillar, the rear door's edge round the arch, the sill
    strip(ln((0.9, 0.955), (0.86, 0.72), (0.84, 0.45), (0.8, 0.335)), 0.007); strip(ln((-0.1, 0.96), (-0.13, 0.6), (-0.15, 0.335)), 0.007)
    strip(ln((-1.13, 0.965), (-1.12, 0.84)) + [(-AX + 0.415 * math.cos(a), WR + 0.415 * math.sin(a)) for a in np.linspace(0.98, 0.1, 8)], 0.007); strip(ln((0.8, 0.335), (-0.93, 0.335)), 0.007)
    pb = [p for p in np.interp(np.linspace(0, s[-1], 260, endpoint=False), s, q)]; pb = sorted((p if p < math.pi else p - 2 * math.pi) for p in pb); rb = f(np.array([6.9, 6.97]))
    P = [np.array(at(p, r)) + (0, 0.0025, 0) for p in pb if at(p, rb[0])[0] > 0.98 for r in rb]; F = quads(len(P) // 2, 2); m.flat('car_trim', P, np.concatenate([F, F[:, ::-1]]), 80)      # the bonnet's edge, round the nose and along the wings
    strip(ln((-1.52, 0.72), (-1.52, 0.82), (-1.64, 0.82), (-1.64, 0.72), (-1.52, 0.72)), 0.005)   # the fuel flap (on both sides: the cars are never seen from both)
    for sz in (-1, 1):
        for x in (0.02, -1.0): z = skin(x, 0.83, sz); rbox(m, 'car_trim', (0.19, 0.04, 0.006), (x, 0.826, sz * (z + 0.001)), 0.003); rbox(m, 'mat_carpaint', (0.17, 0.022, 0.026), (x, 0.832, sz * (z + 0.016)), 0.01)
        z = skin(1.28, 0.75, sz); rbox(m, 'car_lampA', (0.07, 0.02, 0.008), (1.16, 0.775, sz * (skin(1.16, 0.775, sz) + 0.002)), 0.004)
        # door mirrors
        zz = sz * 0.905; rbox(m, 'mat_carpaint', (0.12, 0.125, 0.19), (0.7, 1.03, zz), 0.045, None, 2); rbox(m, 'car_lampH', (0.012, 0.1, 0.16), (0.638, 1.03, zz), 0.005); rbox(m, 'car_trim', (0.06, 0.035, 0.16), (0.71, 0.975, sz * 0.82), 0.01)
        # arch liners, and a rolled lip round the cut
        for sx in (-1, 1):
            NA = 12 if far else 30; A = np.linspace(-0.12, math.pi + 0.12, NA); X, Y = sx * AX + ARCH * np.cos(A), WR + ARCH * np.sin(A); Z = np.array([skin(x, max(y, 0.24), sz) for x, y in zip(X, Y)])
            P = np.array([[(x, y, sz * z), (x, y, sz * 0.5)] for x, y, z in zip(X, Y, Z)]).reshape(-1, 3); F = quads(NA, 2); m.flat('car_trim', P, np.concatenate([F, F[:, ::-1]]), 60)
            P = [(sx * AX, WR, sz * 0.5)] + [(x, y, sz * 0.5) for x, y in zip(X, Y)]; F = np.array([(0, i, i + 1) for i in range(1, NA)]); m.flat('car_trim', P, np.concatenate([F, F[:, ::-1]]), 60)       # and the wall behind the wheel
            R0, R1 = ARCH - 0.004, ARCH + 0.012; P = np.array([[(sx * AX + r * math.cos(a), WR + r * math.sin(a), sz * (z + o)) for r, o in ((R0, -0.012), (R0, 0.004), (R1, 0.003))] for a, z in zip(np.clip(A, -0.05, math.pi + 0.05), Z)]).reshape(-1, 3); F = quads(NA, 3)
            t = np.cross(P[F[2][1]] - P[F[2][0]], P[F[2][2]] - P[F[2][0]]); m.flat('mat_carpaint', P, F if t[2] * sz > 0 else F[:, ::-1], 50)
            wheel(m, sx * AX, sz * 0.755, sz, 7 if estate else 5, far)
        # head lamps: two bright projectors and a running light in the dark bowl; a bright bar in the tail lamp
        nose = lambda z, y: end(z, y, 1)
        for z, r in ((0.55, 0.036), (0.67, 0.036)):
            x = nose(sz * z, 0.695); P = [(0.012 * 1.6, 0, 0)] + [(q * 0.012, r * rr_ * math.cos(a), r * rr_ * math.sin(a)) for rr_, q in ((0.6, 1.2), (1, 0)) for a in np.linspace(0, 2 * math.pi, 20, endpoint=False)]
            F = [(0, 1 + i, 1 + (i + 1) % 20) for i in range(20)] + [q for i in range(20) for q in ((1 + i, 21 + i, 21 + (i + 1) % 20), (1 + i, 21 + (i + 1) % 20, 1 + (i + 1) % 20))]; m.flat('car_lampF', np.array(P) + np.array([x + 0.001, 0.695, sz * z]), F, 60)
        P = [(nose(sz * z, 0.638) + 0.004, 0.638 + dy, sz * z) for z in np.linspace(0.49, 0.72, 7) for dy in (-0.008, 0.008)]; F = quads(7, 2); m.flat('car_lampF', P, F if sz > 0 else F[:, ::-1], 80)
    # both faces of the running-light strips are drawn by the street's double-sided lamp material only where it faces out, so give the other winding too
    tail = lambda z, y: end(z, y, -1)
    for sz in (-1, 1):
        P = [(tail(sz * z, 0.83) - 0.004, 0.83 + dy, sz * z) for z in np.linspace(0.535, 0.72, 6) for dy in (-0.005, 0.005)]; F = quads(6, 2); m.flat('car_lampF', P, np.concatenate([F, F[:, ::-1]]), 80)
    hb = -1.76 if estate else -1.54
    rbox(m, 'car_lampR', (0.03, 0.022, 0.3), (hb + 0.03, 1.352, 0), 0.008); rbox(m, 'car_trim', (0.02, 0.05, 0.16), (tail(0, 0.72) - 0.004, 0.72, 0), 0.006); rbox(m, 'car_rim', (0.012, 0.07, 0.07), (tail(0, 0.83) - 0.004, 0.84, 0), 0.005); rbox(m, 'car_rim', (0.012, 0.06, 0.06), (nose(0, 0.69) + 0.006, 0.69, 0), 0.005)
    rbox(m, 'car_plateF', (0.012, 0.111, 0.52), (nose(0, 0.52) + 0.008, 0.535, 0), 0.003); rbox(m, 'car_plateR', (0.012, 0.111, 0.52), (tail(0, 0.6) - 0.01, 0.6, 0), 0.003)
    # the tailgate's shut line down each side and across the foot; the bonnet's across the scuttle; bars in the intake
    for sz in (-1, 1):
        P = [(tail(sz * 0.735, y) - 0.003, y, sz * z) for y in np.linspace(0.5, 0.95, 10) for z in (0.732, 0.738)]; F = quads(10, 2); m.flat('car_trim', P, np.concatenate([F, F[:, ::-1]]), 80)
    P = [(tail(z, 0.5) - 0.003, 0.5 + d, z) for z in np.linspace(-0.735, 0.735, 21) for d in (-0.003, 0.003)]; F = quads(21, 2); m.flat('car_trim', P, np.concatenate([F, F[:, ::-1]]), 80)
    for y in (0.37, 0.4, 0.43): P = [(nose(z, y) + 0.006, y + d, z) for z in np.linspace(-0.56, 0.56, 13) for d in (-0.004, 0.004)]; F = quads(13, 2); m.flat('car_lampH', P, np.concatenate([F, F[:, ::-1]]), 80)
    # wipers at the foot of the screen
    for z0, z1 in ((-0.55, 0.02), (-0.02, 0.5)):
        a, b = np.array([0.985 - 0.12 * z0 * z0, 0.968, z0]), np.array([0.975 - 0.12 * z1 * z1, 0.985, z1]); d = b - a; ln_ = np.linalg.norm(d); ay = math.atan2(-d[0], d[2]); R = np.array([[math.cos(ay), 0, -math.sin(ay)], [0, 1, 0], [math.sin(ay), 0, math.cos(ay)]]); rbox(m, 'car_trim', (0.018, 0.014, ln_), (a + b) / 2 + (0.012, 0.006, 0), 0.005, R)
    # roof aerial, exhaust, underside
    rbox(m, 'car_trim', (0.12, 0.05, 0.035), (rr + 0.3, 1.455, 0), 0.015)
    rbox(m, 'car_trim', (3.5, 0.06, 1.0), (0, 0.24, 0), 0.02); lathe_x(m, (-2.03, 0.26, 0.52))
    if far: return m
    if estate:
        for sz in (-1, 1): rbox(m, 'car_trim', (1.7, 0.018, 0.022), (-0.74, 1.452, sz * 0.53), 0.008); [rbox(m, 'car_trim', (0.06, 0.05, 0.02), (x, 1.43, sz * 0.53), 0.006) for x in (0.06, -0.74, -1.54)]
    # inside
    S = 'car_seat'; rbox(m, S, (3.0, 0.03, 1.36), (-0.3, 0.42, 0), 0.01); rbox(m, S, (0.42, 0.24, 1.36), (0.78, 0.84, 0), 0.07, None, 2); rbox(m, S, (0.55, 0.26, 0.22), (0.42, 0.56, 0), 0.05)
    for sz in (-1, 1): rbox(m, S, (0.05, 0.5, 0.03), (0, 0.7, sz * 0.8), 0.01)
    for x, zs, w in ((-0.02, (-0.37, 0.37), 0.5), (-0.98, (-0.42, 0.0, 0.42), 0.42)):
        for z in zs: rbox(m, S, (0.5, 0.16, w), (x + 0.2, 0.6, z), 0.06, Rz(0.1), 2); rbox(m, S, (0.13, 0.6, w * 0.94), (x - 0.11, 0.9, z), 0.055, Rz(0.22), 2); rbox(m, S, (0.09, 0.17, 0.25), (x - 0.22, 1.27, z), 0.04, Rz(0.15), 2)
    rbox(m, S, (0.5 if estate else 0.35, 0.03, 1.2), (-1.42, 0.93, 0), 0.01)               # the parcel shelf
    A = np.linspace(0, 2 * math.pi, 28, endpoint=False); B = np.linspace(0, 2 * math.pi, 8, endpoint=False); P = np.array([(0.013 * math.sin(b), (0.18 + 0.013 * math.cos(b)) * math.sin(a), (0.18 + 0.013 * math.cos(b)) * math.cos(a)) for a in A for b in B]); F = [q for i in range(28) for j in range(8) for q in ((i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) % 28 * 8 + (j + 1) % 8), (i * 8 + j, (i + 1) % 28 * 8 + (j + 1) % 8, (i + 1) % 28 * 8 + j))]
    m.flat('car_trim', P @ Rz(-0.4).T + np.array((0.5, 0.93, 0.37)), F, 80); rbox(m, 'car_trim', (0.03, 0.05, 0.34), (0.5, 0.93, 0.37), 0.012, Rz(-0.4)); rbox(m, 'car_trim', (0.03, 0.06, 0.2), (0.3, 1.27, 0), 0.012)
    return m


def lathe_x(m, at):
    A = np.linspace(0, 2 * math.pi, 14, endpoint=False); P = [(x, r * math.cos(a), r * math.sin(a)) for a in A for x, r in ((0.12, 0.03), (0, 0.03), (0, 0.024), (0.1, 0.024))]; F = quads(14, 4, True); m.flat('car_rim', np.array(P) + np.array(at), np.concatenate([F, F[:, ::-1]]), 50)


buf = bytearray(); views, accs, meshes, nodes = [], [], [], []; mi = {k: i for i, k in enumerate(MATS)}
def put(a, target, typ, comp):
    while len(buf) % 4: buf.append(0)
    views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target}); buf.extend(a.tobytes()); d = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
    if typ == 'VEC3' and comp == 5126: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    accs.append(d); return len(accs) - 1
for name, est, far in (('car_hatch', False, False), ('car_estate', True, False), ('car_hatch_far', False, True), ('car_estate_far', True, True)):
    FAR = far; m = car(est, far); prims = []; tris = 0
    for mat, (P, N, F, _) in m.d.items():
        P, N, F = np.concatenate(P).astype(np.float32), np.concatenate(N).astype(np.float32), np.concatenate(F); key = np.round(np.concatenate([P * 2e4, N * 60], 1)).astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P, N, F = P[ix], N[ix], inv.reshape(-1)[F]; tris += len(F)
        prims.append({'attributes': {'POSITION': put(P, 34962, 'VEC3', 5126), 'NORMAL': put(N, 34962, 'VEC3', 5126)}, 'indices': put(F.astype(np.uint16 if len(P) < 65535 else np.uint32), 34963, 'SCALAR', 5123 if len(P) < 65535 else 5125), 'material': mi[mat]})
    meshes.append({'name': name, 'primitives': prims}); nodes.append({'name': name, 'mesh': len(meshes) - 1}); print(name, tris, 'triangles')
mats = []
for k, v in MATS.items():
    d = {'name': k, 'pbrMetallicRoughness': {'baseColorFactor': [*v[0], 1], 'roughnessFactor': v[1], 'metallicFactor': v[2]}}
    if len(v) > 3: d['emissiveFactor'] = list(v[3])
    mats.append(d)
while len(buf) % 4: buf.append(0)
J = json.dumps({'asset': {'version': '2.0', 'generator': 'tools/make_car.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}, separators=(',', ':')).encode()
J += b' ' * (-len(J) % 4)
with open(out, 'wb') as fh: fh.write(struct.pack('<III', 0x46546C67, 2, 28 + len(J) + len(buf)) + struct.pack('<II', len(J), 0x4E4F534A) + J + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print('wrote', out, len(buf) // 1024, 'kB')
