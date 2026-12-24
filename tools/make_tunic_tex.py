#!/usr/bin/env python3
"""Paint man_student's tunic (cloth_bohotop1) afresh: models/tunic_linen.jpg, our own drawing.

The asset's embroidery is 50 px wide on a 512 px map and its bands wobble where the garment was simplified, so a metre from
the camera it was a smear. Here every texel is carried to its place on the garment in the rest pose (people.glb) and coloured
by where it is: indigo linen, with a braided band that keeps its width all the way round the neckline, the cuffs and the hem.

    python3 -I tools/make_tunic_tex.py [size]      (needs numpy and Pillow)
"""
import json, math, os, struct, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.path.join(HERE, '..', 'models')
SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
MAT, WHO = 'cloth_bohotop1.png', 'person_man_student'

def load():
    b = open(os.path.join(MODELS, 'people.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); base = 28 + n
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1', 5122: '<i2', 5120: 'i1'}[a['componentType']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; s = base + v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or np.dtype(t).itemsize * k
        r = np.stack([np.frombuffer(b, t, k, s + q * st) for q in range(a['count'])]).astype(float)
        return r / {5121: 255, 5123: 65535, 5122: 32767, 5120: 127}[a['componentType']] if a.get('normalized') else r
    for q in j['nodes']:
        if q.get('name') == WHO:
            for c in q['children']:
                for p in j['meshes'][j['nodes'][c]['mesh']]['primitives'] if 'mesh' in j['nodes'][c] else []:
                    if j['materials'][p['material']]['name'] == MAT:
                        at = p['attributes']; return acc(at['POSITION']), acc(at['TEXCOORD_0']), acc(p['indices']).ravel().astype(int).reshape(-1, 3)
    raise SystemExit('garment not found')

def loops(P, T):
    """the garment's open edges as closed loops of points, seams welded"""
    key = {}; w = np.array([key.setdefault(tuple(np.round(p, 4)), len(key)) for p in P]); Q = np.zeros((len(key), 3)); Q[w] = P
    cnt = {}
    for t in w[T]:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if a != b: cnt.setdefault((min(a, b), max(a, b)), []).append((a, b))
    nxt = {}
    for v in cnt.values():
        if len(v) == 1: nxt.setdefault(v[0][0], []).append(v[0][1]); nxt.setdefault(v[0][1], []).append(v[0][0])
    out, seen = [], set()
    for s in nxt:
        if s in seen: continue
        L = [s]; seen.add(s)
        while True:
            c = [q for q in nxt[L[-1]] if q not in seen]
            if not c: break
            L.append(c[0]); seen.add(c[0])
        if len(L) > 5: out.append(Q[L])
    return out

def smooth(L, n=400, k=9):
    """a loop resampled evenly and rounded, so the band's line does not kink at the mesh's corners"""
    C = np.vstack([L, L[:1]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; u = np.linspace(0, d[-1], n, endpoint=False); R = np.stack([np.interp(u, d, C[:, i]) for i in range(3)], 1)
    ker = np.hanning(k + 2)[1:-1]; ker /= ker.sum(); return np.stack([np.convolve(np.r_[R[-k:, i], R[:, i], R[:k, i]], ker, 'same')[k:-k] for i in range(3)], 1), d[-1]

def main():
    P, U, T = load(); LP = loops(P, T); ok = []
    for L in LP:
        S, ln = smooth(L); c = S.mean(0); print('loop', len(L), 'length %.3f' % ln, 'centre', np.round(c, 3))
        if ln > 0.12: ok.append((S, ln))
    N = SIZE; pos = np.full((N, N, 3), np.nan)
    for t in T:                                                                     # rasterise the UV triangles, a texel and a half over their edges
        a, b, c = (U[k] % 1.0001 * N for k in t); x0, x1 = int(max(0, min(a[0], b[0], c[0]) - 3)), int(min(N - 1, max(a[0], b[0], c[0]) + 3)); y0, y1 = int(max(0, min(a[1], b[1], c[1]) - 3)), int(min(N - 1, max(a[1], b[1], c[1]) + 3))
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; l2 = 1 - l0 - l1
        inside = (l0 >= 0) & (l1 >= 0) & (l2 >= 0); ext = max(1e-6, abs(den) / max(np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a))); near = np.minimum(np.minimum(l0, l1), l2) > -2.5 / ext
        blk = pos[y0:y1 + 1, x0:x1 + 1]; put = inside | (near & np.isnan(blk[..., 0])); v = l0[..., None] * P[t[0]] + l1[..., None] * P[t[1]] + l2[..., None] * P[t[2]]; blk[put] = v[put]
    rng = np.random.default_rng(7); yy, xx = np.mgrid[0:N, 0:N]
    # linen: warp and weft threads of uneven thickness, slubs, a slow drift of the dye
    def lines(n, s):
        a = rng.normal(size=N); k = np.ones(s) / s; a = np.convolve(np.r_[a, a, a], k, 'same')[N:2 * N]; return a / a.std()
    slub = np.zeros((N, N))
    for _ in range(1500):
        x, y, L, v = rng.integers(N), rng.integers(N), rng.integers(12, 70), rng.uniform(0.3, 1)
        if rng.random() < 0.5: slub[y, x:x + L] += v
        else: slub[y:y + L, x] += v
    low = np.asarray(Image.fromarray((rng.random((12, 12)) * 255).astype('u1')).resize((N, N), 3)) / 255.0 - 0.5
    weave = 0.035 * lines(N, 2)[None, :] + 0.035 * lines(N, 2)[:, None] + 0.045 * (((xx // 2 + yy // 2) % 2) - 0.5) + 0.11 * slub + 0.07 * low
    col = np.array([62, 84, 118.0])[None, None] * (1 + weave)[..., None]
    M = ~np.isnan(pos[..., 0]); X3 = pos[M]; best = np.full(len(X3), 9.0); arc = np.zeros(len(X3)); which = np.full(len(X3), -1); lens = [q[1] for q in ok]
    for li, (S, ln) in enumerate(ok):
        for s in range(0, len(X3), 40000):
            seg = X3[s:s + 40000]; near = np.where((seg > S.min(0) - 0.06).all(1) & (seg < S.max(0) + 0.06).all(1))[0]
            if not len(near): continue
            D = np.linalg.norm(seg[near][:, None] - S[None], axis=2); k = D.argmin(1); d = D[np.arange(len(k)), k]; up = d < best[s + near]; q = s + near[up]; best[q] = d[up]; which[q] = li
            # along the loop, finer than its samples
            k = k[up]; A = S[k]; B = S[(k + 1) % len(S)]; e = B - A; f = np.clip(((seg[near][up] - A) * e).sum(1) / np.maximum((e * e).sum(1), 1e-12), -0.5, 1); arc[q] = (k + f) / len(S) * ln
    out = col[M]; W = 0.030; gold = np.array([196, 160, 92.0]); wine = np.array([122, 30, 38.0]); ivory = np.array([222, 210, 184.0]); ink = np.array([26, 32, 48.0]); teal = np.array([54, 128, 124.0])
    d, px = best, 0.0009
    def mix(o, c, a): return o + (np.asarray(c) - o) * a[:, None]
    def band(lo, hi): return np.clip((d - lo) / px + 0.5, 0, 1) * np.clip((hi - d) / px + 0.5, 0, 1)
    pitch = np.array([ln / max(1, round(ln / 0.022)) for ln in lens] + [0.022])[which]; u = arc / pitch; fu = (u - np.floor(u)) - 0.5; mid = 0.0165; v = (d - mid) / 0.0095
    out = mix(out, ink, band(-1, W))
    lozenge = np.clip((0.86 - (np.abs(fu) * 2.0 + np.abs(v))) * pitch / 2 / px / 1.5 + 0.5, 0, 1) * band(0.0065, 0.0265); out = mix(out, wine, lozenge)
    inner = np.clip((0.52 - (np.abs(fu) * 2.0 + np.abs(v))) * pitch / 2 / px / 1.5 + 0.5, 0, 1); out = mix(out, ivory, inner * band(0.0065, 0.0265)); core = np.clip((0.26 - (np.abs(fu) * 2.0 + np.abs(v))) * pitch / 2 / px / 1.5 + 0.5, 0, 1); out = mix(out, teal, core)
    hf = np.abs(np.abs(fu) - 0.5) * pitch; dot = np.clip((0.0021 - np.hypot(hf, np.abs(np.abs(d - mid) - 0.0062))) / px + 0.5, 0, 1); out = mix(out, gold, dot)
    # gold cords either side, twisted
    tw = 0.80 + 0.32 * np.abs(np.sin((arc / 0.0042 + d / 0.0045) * math.pi))
    for lo, hi in ((-1, 0.0045), (W - 0.0045, W)): out = mix(out, gold[None] * tw[:, None], band(lo, hi))
    st = 0.93 + 0.14 * ((np.floor(arc / 0.0011) + np.floor(d / 0.0011)) % 2); inb = band(-1, W); out *= (1 + (st - 1) * inb)[:, None]                                         # the stitches
    out = mix(out, out * 0.72, np.clip(1 - np.abs(d - W - 0.0012) / 0.0016, 0, 1))                                                                                            # the band stands a shade proud of the cloth
    lin = (xx[M] > 0.79 * N) & (yy[M] > 0.8 * N); out[lin] = wine * 0.62 * (1 + weave[M][lin])[:, None]                                                                             # the scraps of lining inside the slit: plain
    col[M] = out
    Image.fromarray(np.clip(col, 0, 255).astype('u1')).save(os.path.join(MODELS, 'tunic_linen.jpg'), quality=88, subsampling=0); print('tunic_linen.jpg', os.path.getsize(os.path.join(MODELS, 'tunic_linen.jpg')))

main()
