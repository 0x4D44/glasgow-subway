"""Bakes the adults made for this game with clachan's own tools, which are read in place and not changed. Since 24 December 2026 their
recipes and clothes are there too: the sets `people-2` and `people-3` of `tools/people/people.py`.

    python tools/people_glasgow/bake.py --clachan ../../../clachan --out DIR [--only id,id] [--quick] [--reuse] [--jobs 2]
    python tools/people_glasgow/bake.py --clachan ... --out DIR --dress clothes --only moira     # ahead of a bake
    python tools/people_glasgow/bake.py --clachan ... --light --out DIR                # then the light set, from DIR/people.glb

Without `--only`: the twelve of `people_glasgow.glb`; the three of `people_glasgow_2.glb` are `--only minh,lewis,isla`. The other options
go to clachan's `tools/people/bake.py` or `light.py`. Data, caches and Python packages are theirs too (`tools/people/README.md` there):
ICT_FACEKIT, MPFB_DATA, MH_ASSETS, PEOPLE_CACHE, WARDROBE_CACHE, BLENDER."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TWELVE = "moira,eilidh,nadia,shona,amara,catriona,callum,hamish,imran,gregor,jian,winston"


def option(name, value=True):
    """Takes an option of ours out of the command line."""
    if name not in sys.argv:
        return None
    i = sys.argv.index(name)
    got = sys.argv[i + 1] if value else True
    del sys.argv[i : i + (2 if value else 1)]
    return got


clachan = option("--clachan") or os.environ.get("CLACHAN") or os.path.join(HERE, *[".."] * 5, "clachan")
light = option("--light", value=False)
tools = os.path.join(os.path.abspath(clachan), "tools", "people")
if not os.path.exists(os.path.join(tools, "bake.py")):
    sys.exit(f"no clachan at {clachan}: give --clachan")
inside = lambda p: os.path.commonpath([os.path.abspath(p), os.path.abspath(clachan)]) == os.path.abspath(clachan)
if "--out" not in sys.argv or inside(sys.argv[sys.argv.index("--out") + 1]):
    sys.exit("give --out, a folder outside clachan")
if not os.environ.get("PEOPLE_CACHE") or inside(os.environ["PEOPLE_CACHE"]):
    sys.exit("set PEOPLE_CACHE, a folder outside clachan")
sys.dont_write_bytecode = True  # nothing of ours is left in that repository
sys.path[0] = tools

import people  # noqa: E402

if set(TWELVE.split(",")) - {p["id"] for p in people.SET}:
    sys.exit(f"the clachan at {clachan} has not got these people yet")
if light:
    import light as step  # noqa: E402

    sys.argv += [] if "--of" in sys.argv else ["--of", sys.argv[sys.argv.index("--out") + 1]]
else:
    import bake as step  # noqa: E402

    sys.argv += [] if "--only" in sys.argv else ["--only", TWELVE]
sys.argv[0] = step.__file__
step.main()
