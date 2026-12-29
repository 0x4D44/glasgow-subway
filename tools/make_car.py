"""Builds models/car.glb, the street's parked cars, with numpy alone:  python -I tools/make_car.py models/car.glb

The body is a grid: rings round the car (tail, corner, flank, nose) at a stack of levels from the sill to the roof. Everything on it - shut lines,
lamps, windows, grille, plate hollow, handles - is a Feat: an outline as a signed distance, which cuts the skin exactly along itself and then moves and
tilts it in bands to either side, so a shut line is a real gap between two rolled edges and a lamp is a bowl under a clear cover. The wheel arches are
cut out and lined. Inside are a floor, seats, dashboard and steering wheel, seen through the glass.

Two bodies, nodes car_hatch (3.9 m) and car_estate (4.1 m), and a light version of each for the distance (_far). The front is +x, y up, standing on
y = 0; axles at x = +-1.22. The street recolours mat_carpaint (per car) and gives its own mat_carglass and car_lens."""
import sys, math, json, struct
import numpy as np

out = sys.argv[-1] if sys.argv[-1].endswith('.glb') else 'car.glb'
AX, WR, ARCH = 1.22, 0.315, 0.35      # axle, tyre radius, arch radius
MATS = {
    'mat_carpaint': ((0.3, 0.05, 0.05), 0.3, 0.5), 'mat_carglass': ((0.02, 0.025, 0.03), 0.05, 0.0), 'car_tyre': ((0.018, 0.018, 0.019), 0.88, 0.0),
    'car_rim': ((0.56, 0.57, 0.59), 0.28, 0.85), 'car_trim': ((0.014, 0.014, 0.016), 0.55, 0.0), 'car_lampF': ((0.85, 0.86, 0.84), 0.12, 0.1, (0.2, 0.2, 0.19)),
    'car_lampR': ((0.4, 0.012, 0.014), 0.16, 0.0, (0.2, 0.006, 0.006)), 'car_lampA': ((0.7, 0.3, 0.02), 0.3, 0.0, (0.12, 0.05, 0.0)), 'car_lampH': ((0.05, 0.052, 0.056), 0.1, 0.3),
    'car_lampD': ((0.09, 0.003, 0.005), 0.25, 0.1, (0.03, 0.001, 0.001)), 'car_lens': ((0.9, 0.9, 0.9), 0.04, 0.0), 'car_gap': ((0.006, 0.006, 0.007), 0.95, 0.0), 'car_gloss': ((0.01, 0.01, 0.012), 0.12, 0.0), 'car_mirror': ((0.6, 0.64, 0.68), 0.03, 1.0), 'car_rail': ((0.5, 0.51, 0.53), 0.35, 0.8),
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


def spline(X, q):
    """a monotone cubic through the rows of X at 0, 1, 2 ...: no overshoot, so no waves in the panels"""
    X = np.asarray(X, float); d = np.diff(X, axis=0); t = np.zeros_like(X); t[0], t[-1] = d[0], d[-1]
    with np.errstate(divide='ignore', invalid='ignore'): t[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 / (1 / d[:-1] + 1 / d[1:]), 0)
    q = np.asarray(q, float); i = np.clip(np.floor(q).astype(int), 0, len(d) - 1); u = (q - i)[:, None]
    return (2 * u ** 3 - 3 * u ** 2 + 1) * X[i] + (u ** 3 - 2 * u ** 2 + u) * t[i] + (-2 * u ** 3 + 3 * u ** 2) * X[i + 1] + (u ** 3 - u ** 2) * t[i + 1]


# ---- outlines on the skin: signed distances, positive inside
def fillet(pts, r):
    """a polygon with its corners rounded, to r or to each corner's own radius (x, y, r)"""
    out_ = []; n = len(pts)
    for i in range(n):
        p = np.array(pts[i][:2], float); a, b = np.array(pts[i - 1][:2], float) - p, np.array(pts[(i + 1) % n][:2], float) - p; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; rr = pts[i][2] if len(pts[i]) > 2 else r
        h = math.acos(np.clip(a @ b, -1, 1)) / 2; t = min(rr / math.tan(h), 0.48 * la, 0.48 * lb)
        if rr <= 0 or t < 1e-4: out_.append(p); continue
        for k in np.linspace(0, 1, 7): out_.append((1 - k) ** 2 * (p + a * t) + 2 * k * (1 - k) * p + k * k * (p + b * t))
    return np.array(out_)
def poly(pts, r=0.02):
    V = fillet(pts, r); W = np.roll(V, -1, 0); E = W - V; L = (E * E).sum(1)
    def f(q):
        q = np.asarray(q, float); D = q[:, None] - V[None]; t = np.clip((D * E).sum(2) / L, 0, 1); d = np.sqrt((((D - t[..., None] * E)) ** 2).sum(2).min(1))
        c = ((V[None, :, 1] > q[:, None, 1]) != (W[None, :, 1] > q[:, None, 1])); x = V[:, 0] + (q[:, None, 1] - V[:, 1]) * E[:, 0] / np.where(E[:, 1] == 0, 1e-12, E[:, 1]); return np.where(((q[:, None, 0] < x) & c).sum(1) % 2 == 1, d, -d)
    return f
def disc(x, y, r): return lambda q: r - np.hypot(q[:, 0] - x, q[:, 1] - y)
def both(*fs): return lambda q: np.min([f(q) for f in fs], 0)
def less(f, g): return lambda q: np.minimum(f(q), -g(q))
def rect(x0, x1, y0, y1, r=0.01): return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r)


class Feat:
    """something pressed into, cut out of or let into the skin. f: signed distance in the plane named by kind (S the flank: x, y; R round the tail: girth from its middle, y; N round the nose;
    P from above: x, |z|). bands: (d0, d1, h0, h1, slope0, slope1, material or None to keep it), lowest d first; h is how far the skin moves out there, and the slopes turn its normals.
    where: which of the grid's points it may touch; on: only pieces already of these materials"""
    def __init__(s, kind, f, bands, where=None, on=None, side=0): s.kind, s.f, s.bands, s.where, s.on, s.side = kind, f, bands, where, on, side


G_ = 0.0024      # half the width of a shut line
def seam(kind, f, where=None, on=('mat_carpaint',), mat='car_gap', side=0, g=G_, r=0.007):
    """a shut line along f = 0: a dark gap between two rolled panel edges"""
    return Feat(kind, f, [(-g - r, -g, 0, -0.0035, 0, -1.3, None), (-g, g, -0.005, -0.005, 0, 0, mat), (g, g + r, -0.0035, 0, 1.3, 0, None)], where, on, side)
def inset(kind, f, w, h, mat, rim=None, where=None, on=None, wall=0.0, s=None):
    """an area of another material, its edge band w wide in rim, let in (h < 0) or standing out"""
    s = (h / w if w else 0) if s is None else s; return Feat(kind, f, [(0, w, wall, h, s, s, rim or mat), (w, 9, h, h, 0, 0, mat)], where, on)


def car(estate, far=False):
    """far: the version drawn beyond 24 m, a fraction of the triangles, with nothing inside and nothing pressed into it"""
    m = Mesh(); XF, XR = 1.98, (-2.1 if estate else -1.9); t = XR + 1.9; e_ = estate
    # level: height at the nose, at the tail; reach forward, back; half width; the plan's corner at the nose (along, across) and at the tail; bow of the nose, of the tail
    A = [(0.20, 0.25, 1.84, -1.775 + t, 0.785, 0.5, 0.42, 0.24, 0.27, 0.12, 0.05), (0.235, 0.285, 1.93, -1.85 + t, 0.835, 0.5, 0.42, 0.24, 0.27, 0.12, 0.05), (0.33, 0.36, 1.972, -1.888 + t, 0.862, 0.5, 0.42, 0.24, 0.27, 0.125, 0.052),
         (0.47, 0.50, 1.98, -1.9 + t, 0.868, 0.5, 0.42, 0.24, 0.27, 0.13, 0.054), (0.565, 0.60, 1.968, -1.898 + t, 0.872, 0.5, 0.42, 0.24, 0.27, 0.13, 0.054), (0.595, 0.622, 1.958, -1.882 + t, 0.873, 0.5, 0.42, 0.235, 0.265, 0.13, 0.05), (0.655, 0.70, 1.93, -1.862 + t, 0.876, 0.5, 0.42, 0.23, 0.26, 0.13, 0.05),
         (0.735, 0.825, 1.865, -1.852 + t, 0.882, 0.5, 0.42, 0.22, 0.25, 0.13, 0.048), (0.775, 0.882, 1.765, -1.832 + t, 0.862, 0.46, 0.42, 0.21, 0.24, 0.13, 0.046), (0.812, 0.915, 1.56, -1.812 + t, 0.832, 0.36, 0.4, 0.2, 0.22, 0.12, 0.046),
         (0.86, 0.938, 1.3, -1.8 + t, 0.802, 0.28, 0.32, 0.18, 0.19, 0.12, 0.046), (0.905, 0.955, 1.08, -1.79 + t, 0.78, 0.22, 0.24, 0.16, 0.165, 0.13, 0.046), (0.935, 0.97, 0.985, -1.782 + t, 0.768, 0.18, 0.2, 0.15, 0.15, 0.15, 0.046)]
    k = 0.45 if e_ else 1; b = -1.782 + t
    A += [(1.09, 1.10, 0.755, b + 0.07 * k, 0.735, 0.17, 0.18, 0.15, 0.14, 0.15, 0.046), (1.25, 1.26, 0.51, b + 0.165 * k, 0.692, 0.16, 0.17, 0.15, 0.14, 0.14, 0.046), (1.375, 1.372, 0.315, b + 0.245 * k, 0.652, 0.16, 0.16, 0.15, 0.14, 0.12, 0.045),
          (1.43, 1.42, 0.21, b + 0.285 * k, 0.622, 0.16, 0.16, 0.15, 0.14, 0.11, 0.045), (1.462, 1.448, 0.1, b + 0.335 * k, 0.575, 0.16, 0.17, 0.15, 0.15, 0.1, 0.05), (1.484, 1.464, -0.04, b + 0.45 * k, 0.485, 0.15, 0.17, 0.15, 0.15, 0.08, 0.05), (1.497, 1.474, -0.3, b + 0.8, 0.26, 0.1, 0.1, 0.1, 0.1, 0.05, 0.03), (1.5, 1.478, -0.6, -0.8, 0.0, 0.01, 0.01, 0.01, 0.01, 0, 0)]
    A = np.array(A); top = len(A) - 1; BELT = 12
    lv = np.unique(np.concatenate([np.linspace(0, 12, 19 if far else 55), np.linspace(12, 15, 4 if far else 12), np.linspace(15, 18, 5 if far else 10), np.linspace(18, top, 3 if far else 5)])); T = spline(A, lv); nl = len(lv)
    # round a level: the middle of the tail, its corner, the flank, the nose's corner, the middle of the nose, and back along the other side
    nR, nC, nS, nD, nN = (3, 4, 14, 5, 3) if far else (11, 11, 44, 11, 10)
    def ring(row):
        yF, yR, xF, xR, hw, ax, az, cx, cz, bF, bR = row; L_ = xF - xR; ax, cx = min(ax, L_ * 0.4), min(cx, L_ * 0.4); az, cz = min(az, hw * 0.7), min(cz, hw * 0.7); P = []
        for q in np.linspace(0, 1, nR + 1)[:-1]: P.append((xR, q * (hw - cz)))
        for q in np.linspace(0, math.pi / 2, nC + 1)[:-1]: P.append((xR + cx * (1 - math.cos(q) ** 0.9), hw - cz + cz * math.sin(q) ** 0.9))
        for q in np.linspace(0, 1, nS + 1)[:-1]: P.append((xR + cx + q * (L_ - cx - ax), hw))
        for q in np.linspace(math.pi / 2, 0, nD + 1)[:-1]: P.append((xF - ax * (1 - math.cos(q) ** 0.92), hw - az + az * math.sin(q) ** 0.92))
        for q in np.linspace(1, 0, nN + 1): P.append((xF, q * (hw - az)))
        P = np.array(P); x, z = P[:, 0], P[:, 1]; w = z / max(hw, 1e-6); u = (x - xR) / max(L_, 1e-6)
        x = x + bR * w ** 2 * np.clip(1 - 2.2 * u, 0, 1) ** 2 - bF * w ** 2 * np.clip(1 - 2.6 * (1 - u), 0, 1) ** 2      # the ends bow
        z = z * (1 - 0.05 * np.clip((-x - 0.7) / 1.3, 0, 1) ** 2 - 0.075 * np.clip((x - 0.75) / 1.2, 0, 1) ** 2)          # and the flanks draw in towards them
        s_ = np.clip((x - XR) / (XF - XR), 0, 1); return np.stack([x, yR + (yF - yR) * s_ * s_ * (3 - 2 * s_), z], 1)
    H = np.array([ring(r) for r in T]).transpose(1, 0, 2); nh = len(H)              # [round, level], the half with z > 0
    side = np.exp(-(np.maximum(0, np.abs(H[..., 0]) - 0.75) / 0.45) ** 2)             # the flank's modelling fades towards the ends
    LV = np.broadcast_to(lv, H.shape[:2]); mid = np.zeros(H.shape[:2]); mid[nR + nC // 2: nh - nN - nD // 2] = 1
    H[..., 2] += mid * (0.011 * np.exp(-np.abs(LV - 7) / 0.55) - 0.016 * side * np.exp(-((LV - 5.6) / 1.3) ** 2) + 0.009 * side * np.exp(-np.abs(LV - 3) / 0.5)) * (LV < BELT)     # a shoulder line, hollow doors under it, a line low down
    for sx in (-1, 1):                                                                # the wings swell round the wheels
        d = np.hypot(H[..., 0] - sx * AX, H[..., 1] - WR); H[..., 2] += mid * 0.02 * np.clip(1 - np.abs(d - ARCH) / 0.2, 0, 1) ** 2 * (LV < 8)
    G = np.concatenate([H, (H[1:-1] * (1, 1, -1))[::-1]]); n = len(G); H0 = H[:, int(np.argmin(np.abs(lv - 6)))]; gl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(H0, axis=0), axis=1))])
    gr = np.concatenate([gl, gl[1:-1][::-1]]); gn = gl[-1] - gr
    du = np.roll(G, -1, 0) - np.roll(G, 1, 0); dv = np.empty_like(G); dv[:, 1:-1] = G[:, 2:] - G[:, :-2]; dv[:, 0] = G[:, 1] - G[:, 0]; dv[:, -1] = G[:, -1] - G[:, -2]
    N = np.cross(dv, du); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    if (N[..., 2] * G[..., 2]).sum() < 0: N = -N
    N[:, -2:] = (0, 1, 0)
    # a row to each point: place, normal, girth from the tail and from the nose, level, displacement, tilt
    V = np.concatenate([G, N, np.repeat(gr[:, None], nl, 1)[..., None], np.repeat(gn[:, None], nl, 1)[..., None], np.repeat(lv[None], n, 0)[..., None], np.zeros((n, nl, 4))], 2)
    UV = {'S': lambda v: v[..., [0, 1]], 'R': lambda v: v[..., [6, 1]], 'N': lambda v: v[..., [7, 1]], 'P': lambda v: np.stack([v[..., 0], np.abs(v[..., 2])], -1), 'Z': lambda v: np.stack([np.abs(v[..., 2]), v[..., 1]], -1)}
    def axes(kind, v):
        """the two directions on the skin that the plane's axes run along"""
        sz = 1.0 if v[2] > 0 else -1.0; nn = v[3:6]
        if kind == 'S': a, b_ = np.array([1.0, 0, 0]), np.array([0, 1.0, 0])
        elif kind == 'P': a, b_ = np.array([1.0, 0, 0]), np.array([0, 0, sz])
        elif kind == 'Z': a, b_ = np.array([0, 0, sz]), np.array([0, 1.0, 0])
        else: a = np.array([nn[2] * sz, 0, -nn[0] * sz]); a = a / (np.linalg.norm(a) or 1) * (1 if kind == 'R' else -1) * 1.0; a = a if (a[2] * sz * (1 if kind in 'RN' else 1) >= 0 or abs(nn[2]) > 0.8) else -a; b_ = np.array([0, 1.0, 0]); a = (np.array([1.0 if kind == 'R' else -1.0, 0, 0]) if abs(nn[2]) > 0.8 else a)
        return a - nn * (a @ nn), b_ - nn * (b_ @ nn)
    tail, nose, flank = (lambda v: (v[..., 0] < -1.3) & (v[..., 8] < 14.6 + 3)), (lambda v: v[..., 0] > 1.2), (lambda v: (np.abs(v[..., 5]) > 0.5))
    low = lambda w: (lambda v: w(v) & (v[..., 8] <= BELT + 0.01)); glassy = lambda w: (lambda v: w(v) & (v[..., 8] >= BELT - 0.6) & (v[..., 8] < 16.6))
    F_ = []; add = F_.append; paint = ('mat_carpaint',)
    # ---- cut out: the wheel arches, with a rolled lip
    ar = lambda q: ARCH - np.minimum(np.hypot(q[:, 0] - AX, q[:, 1] - WR), np.hypot(q[:, 0] + AX, q[:, 1] - WR))
    add(Feat('S', ar, [(-0.03, -0.022, 0, 0.005, 0.9, 0.5, None), (-0.022, -0.004, 0.005, 0.006, 0.1, -0.1, None), (-0.004, 0, 0.006, -0.004, -0.6, -2.5, None), (0, 9, 0, 0, 0, 0, 'cut')] if not far else [(0, 9, 0, 0, 0, 0, 'cut')], lambda v: (np.abs(v[..., 2]) > 0.5) & (v[..., 1] < 0.9) & (v[..., 8] < 9)))
    # ---- the glass: rubber round it, let in below the paint
    CP = -1.5 if not e_ else -1.93; yb = 0.985
    dlo = poly([(0.80, yb, 0.02), (0.30, 1.315, 0.09), (0.05, 1.392, 0.12), (-0.9, 1.392, 0.1), (CP + 0.33 if not e_ else CP + 0.13, 1.365, 0.06), (CP, yb + 0.035, 0.05), (CP + 0.1, yb, 0.05)], 0.03)
    scr = poly([(-0.2, 0.96), (0.665, 0.962, 0.05), (0.56, 1.385, 0.05), (-0.2, 1.395)], 0); bk = poly([(-0.2, 1.0), (0.595, 1.005, 0.06), (0.525, 1.35, 0.05), (-0.2, 1.36)], 0)
    fw, bw = glassy(lambda v: (v[..., 0] > 0) & (v[..., 3] > 0.35)), glassy(lambda v: (v[..., 0] < -1.2) & (v[..., 3] < -0.35))
    for kind, f, w, rim in (('S', dlo, glassy(lambda v: np.abs(v[..., 5]) > 0.62), 0.014), ('Z', scr, fw, 0.03), ('Z', bk, bw, 0.032)):
        add(Feat(kind, f, [(0, 0.005, 0.0, -0.004, -0.5, -0.8, 'car_trim'), (0.005, rim, -0.004, -0.004, 0, 0, 'car_gloss'), (rim, 9, -0.0045, -0.0045, 0, 0, 'mat_carglass')], w, paint))
    bars = [(-0.1, 0.05), (-0.98, 0.026)] + ([(-1.05, 0.0)] if 0 else [])
    for x0, wd in bars: add(inset('S', poly([(x0 + wd, yb - 0.05), (x0 + wd - 0.03, 1.45), (x0 - wd - 0.03, 1.45), (x0 - wd, yb - 0.05)], 0), 0.004, 0.003, 'car_gloss', None, glassy(lambda v: np.abs(v[..., 5]) > 0.62), ('mat_carglass',)))
    # ---- the tail
    LG = poly([(0.545, 0.665, 0.03), (0.545, 0.885, 0.025), (0.70, 0.905, 0.04), (1.06, 0.865, 0.05), (1.03, 0.735, 0.05), (0.86, 0.665, 0.05)], 0.03) if not e_ else poly([(0.60, 0.665, 0.03), (0.60, 0.90, 0.03), (0.665, 0.97, 0.03), (0.655, 1.33, 0.015), (0.742, 1.33, 0.015), (0.765, 1.02, 0.05), (1.0, 0.88, 0.05), (0.98, 0.70, 0.05), (0.88, 0.665, 0.04)], 0.03)
    LN = poly([(0.47, 0.598, 0.03), (0.48, 0.685, 0.03), (0.80, 0.738, 0.05), (1.16, 0.768, 0.02), (0.98, 0.655, 0.05), (0.80, 0.602, 0.05)], 0.03)
    bow = 0 if far else 1
    if far:
        add(Feat('S', lambda q: 0.30 - q[:, 1], [(0, 9, 0, 0, 0, 0, 'car_trim')], None, paint)); add(Feat('R', LG, [(0, 9, 0, 0, 0, 0, 'car_lampR')], tail, paint)); add(Feat('N', LN, [(0, 9, 0, 0, 0, 0, 'car_lampF')], nose, paint))
        add(Feat('Z', rect(-1, 0.42, 0.595, 0.70), [(0, 9, 0, 0, 0, 0, 'car_trim')], nose, paint)); add(Feat('Z', rect(-1, 0.55, 0.29, 0.44), [(0, 9, 0, 0, 0, 0, 'car_trim')], nose, paint)); add(Feat('R', lambda q: np.minimum(0.40 - q[:, 1], 9), [(0, 9, 0, 0, 0, 0, 'car_trim')], tail, paint))
        add(Feat('S', lambda q: 0.02 - np.abs(q[:, 0] + 0.1), [(0, 9, 0, 0, 0, 0, 'car_trim')], low(flank), ('none',)))
    else:
        # the tail lamps: a gap round them, a lens over a deep bowl with round reflectors in it
        add(Feat('R', LG, [(-0.009, -0.002, 0, -0.003, 0, -1.2, None), (-0.002, 0.0015, -0.006, -0.006, 0, 0, 'car_gap'), (0.0015, 0.010, -0.002, 0.004, 1.2, 0.3, 'lensR'), (0.010, 9, 0.004, 0.004, 0, 0, 'lensR')], tail, paint))
        cells = [((0.655, 0.80, 0.066), 'car_lampR'), ((0.835, 0.80, 0.058), 'car_lampA')] if not e_ else [((0.698, 1.23, 0.027), 'car_lampR'), ((0.704, 1.12, 0.03), 'car_lampR'), ((0.765, 0.80, 0.066), 'car_lampR')]
        F2 = [inset('R', LG, 0.012, -0.013, 'car_lampD', 'car_lampD', None, None, 0.0, -1.0)]
        for (gx, gy, r_), mt in cells:
            F2.append(Feat('R', disc(gx, gy, r_ + 0.007), [(0, 0.007, 0.004, 0.006, 0.8, -0.8, 'car_rim'), (0.007, 0.02, -0.002, -0.012, -0.9, -0.5, mt), (0.02, 0.024, -0.012, -0.010, 0.8, 0.8, mt), (0.024, r_ * 0.66 + 0.007, -0.012, -0.02, -0.6, -0.25, mt), (r_ * 0.66 + 0.007, r_ * 0.66 + 0.011, -0.016, -0.012, 1.0, 1.0, mt), (r_ * 0.66 + 0.011, 9, -0.012, -0.012, 0.3, 0, mt)]))
        if e_: F2.append(Feat('R', poly([(0.63, 0.685), (0.63, 0.715), (0.95, 0.735), (0.93, 0.70), (0.86, 0.685)], 0.008), [(0, 0.004, 0, 0.004, 1, 1, 'car_rim'), (0.004, 9, 0.004, 0.004, 0, 0, 'car_lampA')])); F2.append(Feat('R', rect(0.63, 0.7, 0.73, 0.88, 0.02), [(0, 0.004, 0, 0.004, 1, 1, 'car_rim'), (0.004, 9, 0.0, 0.0, 0, 0, 'car_lampF')]))
        else: F2.append(Feat('R', rect(0.57, 0.75, 0.68, 0.722, 0.012), [(0, 0.004, 0, 0.004, 1, 1, 'car_rim'), (0.004, 9, 0.0, 0.0, 0, 0, 'car_lampF')])); F2.append(Feat('R', rect(0.775, 0.93, 0.688, 0.724, 0.012), [(0, 0.004, 0, 0.004, 1, 1, 'car_rim'), (0.004, 9, 0.0, 0.0, 0, 0, 'car_lampR')]))
        # the head lamps: the same, with a projector and a reflector
        add(Feat('N', LN, [(-0.009, -0.002, 0, -0.003, 0, -1.2, None), (-0.002, 0.0015, -0.006, -0.006, 0, 0, 'car_gap'), (0.0015, 0.010, -0.002, 0.003, 1.2, 0.3, 'lensF'), (0.010, 9, 0.003, 0.003, 0, 0, 'lensF')], nose, paint))
        F3 = [inset('N', LN, 0.014, -0.018, 'car_lampH', 'car_rim', None, None, 0.0, -1.0)] + [Feat('N', disc(gx, gy, r_), [(0, 0.006, 0.008, 0.012, 0.8, -0.8, 'car_rim'), (0.006, r_ * 0.45, 0.006, -0.012, -0.9, -0.5, 'car_rim'), (r_ * 0.45, 9, 0.0, 0.012, 0.9, 0.0, 'car_lampF')]) for gx, gy, r_ in ((0.62, 0.655, 0.05), (0.775, 0.672, 0.052))] + [Feat('N', disc(0.93, 0.695, 0.032), [(0, 9, 0.0, 0.0, -0.6, 0, 'car_lampA')])]
        # the hatch's own edge, and the plate's hollow in it with a ledge over it
        zt = 0.515 if not e_ else 0.585
        add(seam('Z', poly([(-zt, 0.640), (zt, 0.640, 0.03), (zt, 0.90, 0.05), (0.665, 0.985, 0.05), (0.60, 1.40, 0.03), (0.585, 1.50), (-0.585, 1.50), (-zt, 0.90)], 0.03), lambda v: tail(v) & (v[..., 3] < -0.3)))
        PL = poly([(-0.31, 0.672), (0.31, 0.672, 0.025), (0.285, 0.812, 0.03), (-0.285, 0.812)], 0.025)
        add(Feat('Z', PL, [(-0.012, 0, 0, -0.003, 0, -0.5, None), (0, 0.014, -0.003, -0.024, -1.6, -1.2, None), (0.014, 0.02, -0.024, -0.026, -0.6, 0, None), (0.02, 9, -0.026, -0.026, 0, 0, None)], low(tail), paint))
        # the bumper: its shut line round to the arch, a black lower half, a crease along it, reflectors, a towing eye's cover
        bl = lambda q: 0.624 - 0.02 * np.clip((q[:, 0] - 0.8) / 0.5, 0, 1) - q[:, 1]
        add(seam('R', bl, lambda v: (v[..., 0] < -AX - 0.2) & (v[..., 8] < 8)))
        LB = poly([(-0.5, 0.0), (1.35, 0.0), (1.35, 0.335), (0.80, 0.335, 0.05), (0.62, 0.425, 0.05), (-0.5, 0.425)], 0.04)
        add(Feat('R', LB, [(-0.010, 0, 0, -0.004, 0, -1.0, None), (0, 0.004, -0.008, -0.008, 0, 0, 'car_gap'), (0.004, 0.012, -0.007, -0.004, 0.8, 0, 'car_trim'), (0.012, 9, -0.004, -0.004, 0, 0, 'car_trim')], lambda v: v[..., 0] < -AX - 0.1, paint))
        add(Feat('R', rect(0.63, 0.83, 0.445, 0.485, 0.012), [(-0.006, 0, 0, -0.004, 0, -0.8, None), (0, 0.004, -0.004, 0.003, 1.2, 0.5, 'car_lampR'), (0.004, 9, 0.003, 0.003, 0, 0, 'car_lampR')], low(tail), paint))
        for y_ in (0.31, 0.345, 0.38): add(Feat('R', rect(-1, 0.44, y_ - 0.007, y_ + 0.007, 0.004), [(0, 9, 0, 0, 0, 0, 'car_gap')], low(tail), ('car_trim',)))
        # the nose: grille, lower intake, fog lamps, bonnet
        gz = poly([(-0.41, 0.602), (0.40, 0.602, 0.03), (0.43, 0.69, 0.03), (-0.43, 0.697)], 0.02); add(Feat('Z', gz, [(-0.012, 0, 0, 0.002, 0.8, -0.8, 'car_rim'), (0, 0.01, 0, -0.02, -1.5, -1, 'car_gloss'), (0.01, 9, -0.02, -0.02, 0, 0, 'car_gap')], low(nose), paint))
        for y_ in (0.628, 0.65, 0.672): add(Feat('Z', rect(-1, 1, y_ - 0.006, y_ + 0.006, 0), [(0, 9, 0.014, 0.014, 0.5, 0, 'car_gloss')], low(nose), ('car_gap',)))
        ik = poly([(-0.6, 0.285), (0.60, 0.285, 0.03), (0.53, 0.425, 0.04), (-0.53, 0.425)], 0.02); add(Feat('Z', ik, [(-0.01, 0, 0, -0.003, 0, -0.8, None), (0, 0.014, -0.003, -0.03, -1.5, -1, 'car_trim'), (0.014, 9, -0.03, -0.03, 0, 0, 'car_gap')], low(nose), paint))
        for y_ in (0.32, 0.355, 0.39): add(Feat('Z', rect(-1, 1, y_ - 0.007, y_ + 0.007, 0), [(0, 9, 0.02, 0.02, 0.5, 0, 'car_trim')], low(nose), ('car_gap',)))
        add(Feat('N', poly([(0.69, 0.295), (0.67, 0.41), (0.86, 0.415), (0.95, 0.34), (0.90, 0.295)], 0.03), [(-0.008, 0, 0, -0.003, 0, -0.8, None), (0, 0.012, -0.003, -0.02, -1.5, -1, 'car_trim'), (0.012, 9, -0.02, -0.02, 0, 0, 'car_trim')], low(nose), paint)); add(Feat('N', disc(0.79, 0.355, 0.042), [(0, 0.006, 0.0, 0.01, 1, 0, 'car_rim'), (0.006, 9, 0.004, 0.012, 0.3, 0, 'car_lampF')], low(nose), ('car_trim',)))
        add(Feat('N', lambda q: 0.262 - q[:, 1], [(0, 9, 0, 0, 0, 0, 'car_trim')], low(nose), paint))
        add(seam('N', lambda q: 0.588 + 0.0 * q[:, 0] - q[:, 1], lambda v: (v[..., 0] > AX + 0.2) & (v[..., 7] > 0.95) & (v[..., 8] < 9))); add(seam('P', poly([(1.875, -0.3), (1.875, 0.0), (1.83, 0.42, 0.05), (1.66, 0.665, 0.08), (1.0, 0.765, 0.03), (0.6, 0.74), (0.6, -0.3)], 0.02), lambda v: (v[..., 0] > 0.9) & (v[..., 4] > 0.25) & (v[..., 8] < 12)))
        # the flanks: sill, doors, rubbing strip, handles, fuel flap, side repeater
        add(Feat('S', lambda q: 0.318 - q[:, 1], [(-0.008, 0, 0, -0.004, 0, -1.0, None), (0, 0.003, -0.007, -0.007, 0, 0, 'car_gap'), (0.003, 9, -0.003, -0.003, 0, 0, 'car_trim')], lambda v: (np.abs(v[..., 0]) < 1.2) & (v[..., 8] < 5), paint))
        fd = poly([(0.80, 1.2), (0.80, 0.90), (0.775, 0.62, 0.1), (0.72, 0.352, 0.05), (-0.115, 0.352, 0.04), (-0.095, 0.62, 0.2), (-0.10, 1.2)], 0); rd = both(poly([(-0.10, 1.2), (-0.095, 0.62, 0.2), (-0.115, 0.352, 0.04), (-1.02, 0.352), (-1.06, 0.70, 0.1), (-1.075, 1.2)], 0), lambda q: np.hypot(q[:, 0] + AX, q[:, 1] - WR) - ARCH - 0.045)
        dw = lambda v: (np.abs(v[..., 5]) > 0.35) & (np.abs(v[..., 0]) < 1.25) & (v[..., 8] < BELT + 0.3); add(seam('S', fd, dw)); add(seam('S', less(rd, lambda q: q[:, 0] + 0.108), dw))
        st = poly([(0.775, 0.545), (0.765, 0.59), (-0.94, 0.605), (-0.90, 0.56)], 0.01); add(Feat('S', less(st, lambda q: 0.006 - np.abs(q[:, 0] + 0.1)), [(0, 0.008, 0, 0.007, 1.4, 0.4, 'car_trim'), (0.008, 9, 0.007, 0.007, 0, 0, 'car_trim')], low(flank), paint))
        for x_ in (0.03, -0.90):
            add(Feat('S', poly([(x_ - 0.055, 0.795), (x_ + 0.06, 0.793), (x_ + 0.06, 0.845), (x_ - 0.055, 0.848)], 0.025), [(-0.008, 0, 0, -0.003, 0, -0.6, None), (0, 0.015, -0.003, -0.016, -1.0, -0.6, None), (0.015, 9, -0.016, -0.02, -0.4, 0, None)], low(flank), paint))
        add(seam('S', rect(-1.52, -1.365, 0.735, 0.875, 0.03) if not e_ else rect(-1.55, -1.40, 0.735, 0.875, 0.03), low(flank), side=1)); add(Feat('S', rect(1.0, 1.075, 0.728, 0.75, 0.01), [(0, 0.005, 0, 0.006, 1.2, 0.2, 'car_lampA'), (0.005, 9, 0.006, 0.006, 0, 0, 'car_lampA')], low(flank), paint))
    fine = lambda kind, ax, a, b_: Feat(kind, lambda q: q[:, ax], [(u, u + 0.016, 0, 0, 0, 0, None) for u in np.arange(a, b_, 0.016)])      # cuts and nothing else: the reflectors are smaller than the skin's own squares
    if not far: F2[:0] = [fine('R', 0, 0.54, 1.08), fine('R', 1, 0.65, 1.35 if e_ else 0.92)]; F3[:0] = [fine('N', 0, 0.45, 1.17), fine('N', 1, 0.59, 0.78)]
    # ---- cut and press
    def apply(ft, pieces):
        out_ = []; lims = sorted({b_[0] for b_ in ft.bands} | {b_[1] for b_ in ft.bands if b_[1] < 9})
        for mat, P in pieces:
            if ft.on and mat not in ft.on: out_.append((mat, P)); continue
            d = ft.f(UV[ft.kind](P)); parts = [(P, d)]
            if d.max() <= lims[0]: out_.append((mat, P)); continue
            for L in lims:
                nx = []
                for P_, d_ in parts:
                    if d_.min() >= L - 1e-7 or d_.max() <= L + 1e-7: nx.append((P_, d_)); continue
                    a, b_, da, db = [], [], [], []
                    for i in range(len(P_)):
                        j = (i + 1) % len(P_); u, w = d_[i] - L, d_[j] - L
                        if u >= 0: a.append(P_[i]); da.append(d_[i])
                        if u <= 0: b_.append(P_[i]); db.append(d_[i])
                        if u * w < 0: q = P_[i] + (P_[j] - P_[i]) * (u / (u - w)); a.append(q); da.append(L); b_.append(q); db.append(L)
                    if len(a) > 2: nx.append((np.array(a), np.array(da)))
                    if len(b_) > 2: nx.append((np.array(b_), np.array(db)))
                parts = nx
            for P_, d_ in parts:
                c = d_.mean(); bd = next((b_ for b_ in ft.bands if b_[0] <= c < b_[1]), None)
                if bd is None: out_.append((mat, P_)); continue
                d0, d1, h0, h1, s0, s1, mt = bd
                if mt == 'cut': continue
                if h0 or h1 or s0 or s1:
                    P_ = P_.copy(); u = np.clip((d_ - d0) / (d1 - d0), 0, 1) if d1 < 9 else np.clip((d_ - d0) / 0.03, 0, 1); P_[:, 9] += h0 + (h1 - h0) * u; sl = s0 + (s1 - s0) * u
                    if s0 or s1:
                        q = UV[ft.kind](P_); g1, g2 = (ft.f(q + (1e-3, 0)) - ft.f(q - (1e-3, 0))) / 2e-3, (ft.f(q + (0, 1e-3)) - ft.f(q - (0, 1e-3))) / 2e-3
                        for i in range(len(P_)): a, b_ = axes(ft.kind, P_[i]); P_[i, 10:13] += sl[i] * (a * g1[i] + b_ * g2[i])
                out_.append((mt or mat, P_))
        return out_
    cells_ = {}
    for ix, ft in enumerate(F_):
        d = ft.f(UV[ft.kind](V).reshape(-1, 2)).reshape(n, nl)
        w = ft.where(V) if ft.where else np.ones((n, nl), bool)
        if ft.side: w = w & (V[..., 2] * ft.side > 0)
        q = lambda a: np.stack([a[:, :-1], np.roll(a, -1, 0)[:, :-1], np.roll(a, -1, 0)[:, 1:], a[:, 1:]], 0)
        D, W = q(d), q(w); lo, hi = min(b_[0] for b_ in ft.bands), max(b_[1] for b_ in ft.bands)
        for i, k_ in zip(*np.nonzero((D.max(0) > lo) & (D.min(0) < hi) & W.all(0))): cells_.setdefault((int(i), int(k_)), []).append(ix)
    soup = {}
    for i in range(n):
        j = (i + 1) % n
        for k_ in range(nl - 1):
            P = V[[i, j, j, i], [k_, k_, k_ + 1, k_ + 1]]; c = P.mean(0)
            if (np.cross(P[1, :3] - P[0, :3], P[2, :3] - P[0, :3]) + np.cross(P[2, :3] - P[0, :3], P[3, :3] - P[0, :3])) @ c[3:6] < 0: P = P[::-1]
            pc = [('mat_carpaint', P)]
            for ix in cells_.get((i, k_), ()): pc = apply(F_[ix], pc)
            for mat, P in pc:
                if mat in ('lensR', 'lensF'):                      # the clear cover, and under it the bowl
                    soup.setdefault('car_lens', []).append(P); Q = P.copy(); Q[:, 9:] = 0; sub = [(mat, Q)]
                    for ft in (F2 if mat == 'lensR' else F3): sub = apply(ft, sub)
                    for mt, Q in sub: soup.setdefault({'lensR': 'car_lampD', 'lensF': 'car_lampH'}.get(mt, mt), []).append(Q)
                else: soup.setdefault(mat, []).append(P)
    for mat, L in soup.items():
        Q = np.concatenate(L); F, b_ = [], 0
        for p in L: F += [(b_, b_ + i, b_ + i + 1) for i in range(1, len(p) - 1)]; b_ += len(p)
        nn = Q[:, 3:6] / np.maximum(np.linalg.norm(Q[:, 3:6], axis=1, keepdims=True), 1e-9); p = Q[:, :3] + nn * Q[:, 9:10]; nn = nn - Q[:, 10:13]; m.tri(mat, p, nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9), F)
    # ---- finding the skin again, to set things on it
    B_ = V.reshape(-1, V.shape[2])
    def near(E, a, b_, p, c): d = (E[:, a] - p[0]) ** 2 + (E[:, b_] - p[1]) ** 2; i = np.argsort(d)[:4]; w = 1 / (d[i] + 1e-6); return float((E[i, c] * w).sum() / w.sum())
    BS, BT, BN = B_[(B_[:, 2] > 0.4)], B_[B_[:, 0] < -1.2], B_[B_[:, 0] > 1.2]; BS = BS[BS[:, 5] > 0.4]
    skin = lambda x, y: near(BS, 0, 1, (x, y), 2); tl = lambda z, y: near(BT[(BT[:, 3] < -0.4)], 2, 1, (z, y), 0); ns = lambda z, y: near(BN[(BN[:, 3] > 0.3)], 2, 1, (z, y), 0); roof = lambda x, z: near(B_[(B_[:, 4] > 0.5) & (B_[:, 8] > 14)], 0, 2, (x, z), 1)
    def tube(mat, pts, r, seg=8, sy=1.0):
        """a round bar along points"""
        pts = np.array(pts, float); P = []
        for i, p in enumerate(pts):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d); u = np.cross(d, (0, 1.0, 0) if abs(d[1]) < 0.9 else (1.0, 0, 0)); u /= np.linalg.norm(u); w = np.cross(u, d); P += [p + r * (math.cos(a) * u + sy * math.sin(a) * w) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
        F = [f for i in range(len(pts) - 1) for j in range(seg) for f in ((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg), (i * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg))]
        for o_ in (0, (len(pts) - 1) * seg): F += [f for j in range(1, seg - 1) for f in ((o_, o_ + j, o_ + j + 1), (o_, o_ + j + 1, o_ + j))]
        P = np.array(P); F = np.array(F); c = P[:seg].mean(0); t_ = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]); m.flat(mat, P, F if t_ @ (P[F[0][0]] - c) > 0 else F[:, ::-1], 60)
    def shell(mat, f, nu, nv, sharp=60):
        """a surface over (0..1, 0..1), with both its faces"""
        P = [f(a, b_) for a in np.linspace(0, 1, nu) for b_ in np.linspace(0, 1, nv)]; F = quads(nu, nv); m.flat(mat, P, np.concatenate([F, F[:, ::-1]]), sharp)
    # wheels, and the arches' liners
    for sz in (-1, 1):
        for sx in (-1, 1):
            NA = 12 if far else 32; an = np.linspace(-0.25, math.pi + 0.25, NA); X, Y = sx * AX + ARCH * np.cos(an), WR + ARCH * np.sin(an); Z = np.array([skin(x, max(y, 0.27)) for x, y in zip(X, Y)]) - 0.004
            P = np.array([[(x, y, sz * z), (x, y, sz * 0.5)] for x, y, z in zip(X, Y, Z)]).reshape(-1, 3); F = quads(NA, 2); m.flat('car_gap', P, np.concatenate([F, F[:, ::-1]]), 60)
            P = [(sx * AX, WR, sz * 0.5)] + [(x, y, sz * 0.5) for x, y in zip(X, Y)]; F = np.array([(0, i, i + 1) for i in range(1, NA)]); m.flat('car_gap', P, np.concatenate([F, F[:, ::-1]]), 60)
            wheel(m, sx * AX, sz * 0.762, sz, 7 if e_ else 5, far)
            if not far and sx < 0: rbox(m, 'car_trim', (0.012, 0.17, 0.2), (sx * AX - ARCH + 0.02, 0.235, sz * 0.76), 0.005)      # mud flaps
        # door mirrors: a shell that is fat in front and cut square behind, the glass in it, its foot on the door
        zc, yc, xc = 0.89, 1.04, 0.735; nu, nv = (6, 7) if far else (14, 25)
        def mir(a, b_, zc=zc):
            t_ = 2 * math.pi * b_; e = lambda v: math.copysign(abs(v) ** 0.72, v); c_, s_ = e(math.cos(t_)), e(math.sin(t_)); r = math.sqrt(max(0, 1 - a ** 2.6)); w = 0.108 * (1 - 0.0 * s_); return (xc - 0.035 + 0.135 * a, yc + 0.072 * r * s_ - 0.008 * c_, sz * (zc + w * r * c_ + 0.012 * a))
        shell('mat_carpaint', mir, nu, nv, 70)
        shell('car_trim', lambda a, b_: (xc - 0.036 + 0.012 * a, *mir(0, b_)[1:]) if a < 0.5 else (xc - 0.026, yc + (mir(0, b_)[1] - yc) * 0.86, sz * zc + (mir(0, b_)[2] - sz * zc) * 0.9), 3, nv, 20)
        shell('car_mirror', lambda a, b_: (xc - 0.027, yc + (mir(0, b_)[1] - yc) * 0.87 * a, sz * zc + (mir(0, b_)[2] - sz * zc) * 0.91 * a), 2, nv, 60)
        rbox(m, 'car_trim', (0.085, 0.035, 0.13), (xc + 0.02, 0.985, sz * 0.80), 0.014, None, 2)
        if far: continue
        rbox(m, 'car_lampA', (0.012, 0.012, 0.09), (xc + 0.062, yc + 0.004, sz * (zc + 0.055)), 0.004, Rz(0))
        for x_ in (0.03, -0.90): z = skin(x_, 0.822); rbox(m, 'mat_carpaint', (0.2, 0.027, 0.017), (x_, 0.824, sz * (z + 0.022)), 0.0085, None, 2); [rbox(m, 'mat_carpaint', (0.024, 0.024, 0.03), (x_ + q, 0.824, sz * (z + 0.006)), 0.008) for q in (-0.085, 0.085)]
    rbox(m, 'car_gap', (3.2, 0.1, 1.0), (0, 0.26, 0), 0.02)
    # a spoiler that carries the roof on past the glass, with the high brake lamp in it
    xb = b + 0.285 * k; pr = [(0.13, 1.452), (0.04, 1.448), (-0.045, 1.434), (-0.062, 1.424), (-0.058, 1.412), (-0.02, 1.404), (0.03, 1.396)]; Zs = np.linspace(-1, 1, 5 if far else 25)
    def sp(z, i): x, y = pr[i]; w = abs(z); y += (1.434 - y) * w ** 8 * (i > 2); return (xb + x + 0.055 * w ** 2 + (0.03 * w ** 8), y - 0.004 - 0.017 * w ** 2.5 - 0.004 * w ** 10, z * 0.60)
    if True:
        P = [sp(z, i) for z in Zs for i in range(len(pr))]; F = quads(len(Zs), len(pr)); q_ = np.array(P); nrm = np.cross(q_[F[0][1]] - q_[F[0][0]], q_[F[0][2]] - q_[F[0][0]]); F = F if nrm[1] > 0 else F[:, ::-1]
        for a, s_ in ((0, 1), ((len(Zs) - 1) * len(pr), -1)): cap = np.array([(a, a + i, a + i + 1) for i in range(1, len(pr) - 1)]); F = np.concatenate([F, cap, cap[:, ::-1]])
        m.flat('mat_carpaint', P, F, 40)
        P = [np.array(sp(z, 3)) * (1 - q) + np.array(sp(z, 4)) * q + (-0.0015, 0.004 - 0.012 * q, 0) for z in np.linspace(-0.3, 0.3, 9) for q in (0, 1)]; F = quads(9, 2); m.flat('car_lampR', P, np.concatenate([F, F[:, ::-1]]), 80)
    if far:
        rbox(m, 'car_plateF', (0.012, 0.111, 0.52), (ns(0, 0.5) + 0.008, 0.5, 0), 0); rbox(m, 'car_plateR', (0.012, 0.111, 0.52), (tl(0, 0.74) - 0.004, 0.74, 0), 0); return m
    # the plates; the ledge over the rear one, with its lamps; badges
    xp = tl(0, 0.74); rbox(m, 'car_plateR', (0.008, 0.111, 0.52), (xp + 0.018, 0.735, 0), 0.003); rbox(m, 'car_plateF', (0.012, 0.111, 0.52), (ns(0, 0.5) + 0.006, 0.507, 0), 0.003); rbox(m, 'car_trim', (0.014, 0.125, 0.535), (ns(0, 0.5), 0.507, 0), 0.004)
    shell('mat_carpaint', lambda a, z: (tl((z - 0.5) * 0.56, 0.83) - 0.002 - 0.020 * math.sin(a * math.pi) + 0.012 * (a > 0.8), 0.846 - 0.042 * a - 0.004 * abs(2 * z - 1) ** 6, (z - 0.5) * 0.57 * (1 - 0.04 * a)), 9, 15, 60); shell('car_gap', lambda a, z: (tl(0, 0.83) + 0.03 - 0.036 * a, 0.8035, (z - 0.5) * 0.55), 2, 2, 60)
    for s_ in (-1, 1): rbox(m, 'car_lampF', (0.02, 0.006, 0.05), (xp + 0.004, 0.8015, s_ * 0.15), 0.002)
    yb_ = 0.892; xb_ = tl(0, yb_)
    def oval(x, y, s_, rz=0.05, ry=0.034):
        tilt = -0.35 if s_ < 0 else 0.0
        for r0, r1, d0, d1, mt in ((1.0, 0.8, 0.0, 0.006, 'car_rim'), (0.8, 0.74, 0.006, 0.003, 'car_rim'), (0.74, 0.0, 0.003, 0.004, 'car_gloss')): shell(mt, lambda a, b_: (x + s_ * (d0 + (d1 - d0) * a) + (r0 + (r1 - r0) * a) * ry * math.sin(2 * math.pi * b_) * -s_ * tilt * s_, y + (r0 + (r1 - r0) * a) * ry * math.sin(2 * math.pi * b_), (r0 + (r1 - r0) * a) * rz * math.cos(2 * math.pi * b_)), 2, 25, 40)
    oval(xb_ - 0.004, yb_, -1); oval(ns(0, 0.65) + 0.006, 0.65, 1)
    # wipers: two on the screen, one on the hatch
    def wiper(p0, p1, r=0.007): tube('car_trim', [p0, (np.array(p0) + p1) / 2 + (0.006 * np.sign(p0[0]), 0.004, 0), p1], r, 6, 0.7)
    sx_ = lambda z, y: near(BN if 0 else B_[(B_[:, 0] > 0.1) & (B_[:, 3] > 0.35)], 2, 1, (z, y), 0)
    for z0, z1, y1 in ((-0.6, -0.02, 0.985), (-0.06, 0.55, 0.988)): p0, p1 = np.array([sx_(z0, 0.955) + 0.022, 0.955, z0]), np.array([sx_(z1, y1) + 0.016, y1, z1]); wiper(p0, p1, 0.006); wiper(p0 + (0.012, 0.0, 0.1), (p0 + p1) / 2 + (0.01, 0.006, 0), 0.008)
    hx = lambda z, y: tl(z, y) - 0.012
    tube('car_trim', [(hx(0, 0.985) + 0.02, 0.985, 0), (hx(0, 0.985) - 0.02, 0.985, 0)], 0.022, 14); wiper(np.array([hx(0, 0.985) - 0.012, 0.985, 0]), np.array([hx(0.22, 1.045) - 0.012, 1.045, 0.24]), 0.009); wiper(np.array([hx(0.0, 1.03), 1.028, 0.02]), np.array([hx(0.42, 1.06), 1.062, 0.45]), 0.0065)
    # aerial, exhaust, the washer jets, roof bars on the estate
    xa = b + 0.62; ya = roof(xa, 0); tube('car_trim', [(xa + 0.02, ya - 0.01, 0), (xa - 0.0, ya + 0.022, 0)], 0.02, 10); tube('car_trim', [(xa, ya + 0.015, 0), (xa - 0.2, ya + 0.2, 0)], 0.0035, 6)
    lathe_x(m, (XR + 0.02, 0.275, 0.46))
    if e_:
        for s_ in (-1, 1):
            P = [(x, roof(x, s_ * 0.555) + (0.004 if i in (0, 9) else 0.042), s_ * 0.558) for i, x in enumerate(np.linspace(0.12, -1.72, 10))]; tube('car_rail', P, 0.013, 10, 1.1); [rbox(m, 'car_trim', (0.09, 0.05, 0.026), (x, roof(x, s_ * 0.555) + 0.018, s_ * 0.558), 0.01) for x in (0.1, -0.8, -1.69)]
    # inside
    S = 'car_seat'; rbox(m, S, (2.7, 0.03, 1.36), (-0.3, 0.42, 0), 0.01); rbox(m, S, (0.42, 0.24, 1.36), (0.68, 0.84, 0), 0.07, None, 2); rbox(m, S, (0.55, 0.26, 0.22), (0.36, 0.56, 0), 0.05)
    for sz in (-1, 1): rbox(m, S, (0.05, 0.4, 0.03), (-0.08, 0.7, sz * 0.74), 0.01)
    for x, zs, w in ((-0.02, (-0.37, 0.37), 0.5), (-0.88, (-0.42, 0.0, 0.42), 0.42)):
        for z in zs: rbox(m, S, (0.5, 0.16, w), (x + 0.2, 0.6, z), 0.06, Rz(0.1), 2); rbox(m, S, (0.13, 0.6, w * 0.94), (x - 0.11, 0.88, z), 0.055, Rz(0.22), 2); rbox(m, S, (0.08, 0.15, 0.24), (x - 0.21, 1.25, z), 0.038, Rz(0.15), 2)
    rbox(m, S, (0.55 if e_ else 0.42, 0.03, 1.2), (-1.4, 0.93, 0), 0.01)               # the parcel shelf
    a_ = np.linspace(0, 2 * math.pi, 28, endpoint=False); B = np.linspace(0, 2 * math.pi, 8, endpoint=False); P = np.array([(0.013 * math.sin(b_), (0.18 + 0.013 * math.cos(b_)) * math.sin(a), (0.18 + 0.013 * math.cos(b_)) * math.cos(a)) for a in a_ for b_ in B]); F = [q for i in range(28) for j in range(8) for q in ((i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) % 28 * 8 + (j + 1) % 8), (i * 8 + j, (i + 1) % 28 * 8 + (j + 1) % 8, (i + 1) % 28 * 8 + j))]
    m.flat('car_trim', P @ Rz(-0.4).T + np.array((0.42, 0.93, 0.37)), F, 80); rbox(m, 'car_trim', (0.03, 0.05, 0.34), (0.42, 0.93, 0.37), 0.012, Rz(-0.4)); rbox(m, 'car_trim', (0.03, 0.06, 0.2), (0.28, 1.27, 0), 0.012)
    return m


def lathe_x(m, at):
    A = np.linspace(0, 2 * math.pi, 14, endpoint=False); P = [(x, r * math.cos(a), r * math.sin(a)) for a in A for x, r in ((0.12, 0.03), (0, 0.03), (0, 0.024), (0.1, 0.024))]; F = quads(14, 4, True); m.flat('car_rim', np.array(P) + np.array(at), np.concatenate([F, F[:, ::-1]]), 50)


buf = bytearray(); views, accs, meshes, nodes = [], [], [], []; mi = {k: i for i, k in enumerate(MATS)}
def put(a, target, typ, comp):
    while len(buf) % 4: buf.append(0)
    views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target}); buf.extend(a.tobytes())
    if comp == 5120: views[-1]['byteStride'] = 4
    d = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
    if comp == 5120: d['normalized'] = True
    if typ == 'VEC3' and comp == 5126: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    accs.append(d); return len(accs) - 1
for name, est, far in (('car_hatch', False, False), ('car_estate', True, False), ('car_hatch_far', False, True), ('car_estate_far', True, True)):
    FAR = far; m = car(est, far); prims = []; tris = 0
    for mat, (P, N, F, _) in m.d.items():
        P, N, F = np.concatenate(P).astype(np.float32), np.concatenate(N).astype(np.float32), np.concatenate(F); key = np.round(np.concatenate([P * 2e4, N * 60], 1)).astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P, N, F = P[ix], N[ix], inv.reshape(-1)[F]; tris += len(F)
        prims.append({'attributes': {'POSITION': put(P, 34962, 'VEC3', 5126), 'NORMAL': put(np.c_[np.round(N * 127), N[:, :1] * 0].astype(np.int8), 34962, 'VEC3', 5120)}, 'indices': put(F.astype(np.uint16 if len(P) < 65535 else np.uint32), 34963, 'SCALAR', 5123 if len(P) < 65535 else 5125), 'material': mi[mat]})
    meshes.append({'name': name, 'primitives': prims}); nodes.append({'name': name, 'mesh': len(meshes) - 1}); print(name, tris, 'triangles')
mats = []
for k, v in MATS.items():
    d = {'name': k, 'pbrMetallicRoughness': {'baseColorFactor': [*v[0], 1], 'roughnessFactor': v[1], 'metallicFactor': v[2]}}
    if len(v) > 3: d['emissiveFactor'] = list(v[3])
    mats.append(d)
while len(buf) % 4: buf.append(0)
J = json.dumps({'asset': {'version': '2.0', 'generator': 'tools/make_car.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}, separators=(',', ':')).encode()
J += b' ' * (-len(J) % 4)
with open(out, 'wb') as fh: fh.write(struct.pack('<III', 0x46546C67, 2, 28 + len(J) + len(buf)) + struct.pack('<II', len(J), 0x4E4F534A) + J + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print('wrote', out, len(buf) // 1024, 'kB')
