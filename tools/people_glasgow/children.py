"""New hair for children of the older cast, grown by clachan's wardrobe on the head they have.

    node tools/people_rehair.mjs --dump DIR          # their skin and clothes, out of models/people.glb
    python tools/people_glasgow/children.py --clachan ../../../clachan DIR
    node tools/people_rehair.mjs --src DIR --deps <node packages>

A child of the cast is MakeHuman's base mesh shaped by the numbers in `tools/assets_people_mpfb.py`, made `H` metres tall. The same
numbers give the same body here, so hair grown on it fits once it is scaled: the head in the game's file is found within a millimetre.
clachan's data and caches: see `bake.py`. Writes DIR/<id>.hair.json and .hair.bin."""
import json
import os
import sys
from types import SimpleNamespace

HERE = os.path.dirname(os.path.abspath(__file__))
i = sys.argv.index("--clachan") if "--clachan" in sys.argv else sys.exit("give --clachan")
clachan = os.path.abspath(sys.argv[i + 1])
del sys.argv[i : i + 2]
sys.dont_write_bytecode = True
sys.path[0] = os.path.join(clachan, "tools", "people")

import numpy as np  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

import mh  # noqa: E402
import wardrobe  # noqa: E402,F401
from wardrobe import scalp, styles  # noqa: E402

# macro and race as in assets_people_mpfb.py; the style, its colour (linear, over near-white strands) and what differs from clachan's own
WHO = {
    "girl_small": dict(macro=dict(gender=0, age=0.07, weight=0.5, muscle=0.35), race=dict(caucasian=1.0), style="bunches", colour=(0.40, 0.265, 0.145), seed=5),
    "girl_school_kilt": dict(macro=dict(gender=0, age=0.14, weight=0.45, muscle=0.35), race=dict(caucasian=1.0), style="pony", colour=(0.34, 0.205, 0.110), seed=3),
}


# A child's hair starts lower on the brow than a grown woman's, for the same place on the base mesh: down by this much (dm) in front, by nothing from the ears back.
scalp.HAIRLINES["child"] = [(a, y - 0.20 * float(np.clip((62 - a) / 20, 0, 1))) for a, y in scalp.HAIRLINES["female"]]


@styles.style("bunches")
def _bunches(s, rng, col, cache):
    """Parted down the middle and tied at each side: clachan's ponytail twice, each over its own half of the head."""
    whole, base, tails, ties = scalp.field, [], [], []
    for side in (1, -1):
        half = lambda q, line, wobble=0.0: np.minimum(whole(q, line, wobble), side * q[..., 0] + 0.085 + 0.012 * np.sin(q[..., 2] * 23 + q[..., 1] * 17))
        scalp.field = half
        try:
            gs, at, out = styles.gather(s, rng, (side * 0.60, 7.98, -0.34), "child")
        finally:
            scalp.field = whole
        out = styles.unit(out * [1, 0.2, 0.6] + np.array([0, 0.10, -0.15]))
        c = at + out * 0.09
        t = styles.tail(s, rng, c, out, 70, 2.0, 0.30, 0.05, 1.5, parts=1)
        base += gs
        tails += t
        ties.append(styles._tie(cache, c, out, 0.12, 0.045, rgb=(0.30, 0.02, 0.03)))
    # (everything hangs from the head: at this length a bunch swings little, and the cast's clips have no bones for it)
    cap, wisps = styles._prim("hair_cap", base, "straight", col, cache), styles._prim("hair_wisps", styles._wisps(s, rng, "child", 20, 0.34), "straight", col, cache)
    return styles.Made([cap, wisps, styles._prim("hair_tail", tails, "straight", col, cache), *ties], {}, line="child", base=0.9)


@styles.style("pony")
def _pony(s, rng, col, cache):
    """A ponytail as a child has it: high, and shorter than a grown woman's."""
    was = scalp.HAIRLINES["female"]
    scalp.HAIRLINES["female"] = scalp.HAIRLINES["child"]  # (clachan's ponytail names its line itself)
    try:
        return styles._ponytail(s, rng, col, cache, tie=(0, 8.02, -0.38), length=2.9, amp=0.06, period=1.7)
    finally:
        scalp.HAIRLINES["female"] = was


def tidy(s, p, out=0.10, angle=44):
    """Without the few hairs that lie on the forehead, well below the hairline: one by itself looks like a scratch."""
    q = s.neutral_at(p.v)
    bare = (scalp.polar(q)[0] < angle) & (scalp.field(q, "child") < -out)
    gone = np.zeros(p.card.max() + 1, bool)
    gone[p.card[bare]] = True
    p.f = p.f[~gone[p.card[p.f[:, 0]]]]


def similarity(game, body):
    """Scale and shift that lay the game's head on the body's (dm), nearest points to nearest points. The cast faces -z, clachan's bodies +z."""
    g = game * [-1, 1, -1]
    h = g[g[:, 1] > g[:, 1].max() * 0.84]
    q = scalp.neutral()[: mh.BODY_VERTS]
    P = body[q[:, 1] > 5.6]
    k = np.ptp(body[:, 1]) / np.ptp(g[:, 1])
    t = np.array([0, body[:, 1].max() - k * g[:, 1].max(), 0])
    tree = cKDTree(P)
    for _ in range(60):
        d, j = tree.query(h * k + t)
        keep = d < np.quantile(d, 0.9)
        a, c = h[keep], P[j[keep]]
        ma, mc = a.mean(0), c.mean(0)
        k = ((a - ma) * (c - mc)).sum() / ((a - ma) ** 2).sum()
        t = mc - k * ma
    off = np.median(tree.query(h * k + t)[0]) / k
    assert off < 0.0015, f"the head is {off * 1000:.1f} mm off: not this child's numbers"
    return k, t, off


def main():
    out = sys.argv[1]
    for name, w in WHO.items():
        if len(sys.argv) > 2 and name not in sys.argv[2].split(","):
            continue
        d = json.load(open(os.path.join(out, name + ".json")))
        parts = {p["name"]: (np.array(p["v"], float).reshape(-1, 3), np.array(p["f"]).reshape(-1, 3)) for p in d["parts"]}
        body = mh.Body(w["macro"], w["race"])
        skin = next(v for n, (v, _) in parts.items() if n.startswith("skin_"))
        k, t, off = similarity(skin, body.v[: mh.BODY_VERTS])
        lay = lambda v: v * [-1, 1, -1] * k + t
        over = [SimpleNamespace(v=lay(v), f=f) for n, (v, f) in parts.items() if n.startswith("cloth_") and lay(v)[:, 1].max() > 2.6]
        s = scalp.Scalp(body, over)
        m = styles.STYLES[w["style"]](s, np.random.default_rng(w["seed"]), w["colour"], styles.CACHE)
        styles.cull(s, m.prims)
        for p in m.prims:
            if p.name in ("hair_cap", "hair_wisps"):
                tidy(s, p)
        blob, sheets = bytearray(), []

        def put(x, kind):
            at = len(blob)
            blob.extend(np.ascontiguousarray(x, kind).tobytes())
            return at

        for p in m.prims:
            at = dict(v=put((p.v - t) / k * [-1, 1, -1], "<f4"), n=put(p.n * [-1, 1, -1], "<f4"), uv=put(p.uv, "<f4"), w=put(p.w, "<f4"), f=put(p.f, "<u4"))
            sheets.append(dict(name=p.name, at=at, verts=len(p.v), tris=len(p.f), joints=p.joints, factor=[float(x) for x in p.factor[:3]], picture=p.tex["base"]))
        open(os.path.join(out, name + ".hair.bin"), "wb").write(blob)
        json.dump(dict(style=w["style"], parts=sheets), open(os.path.join(out, name + ".hair.json"), "w"), indent=1)
        print(f"{name}: head {off * 1000:.2f} mm off, " + ", ".join(f"{x['name']} {x['tris']}" for x in sheets), flush=True)


main()
