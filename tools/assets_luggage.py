"""Luggage for the crowd, made in Blender:  models/luggage.glb

    python tools/assets_luggage.py [out.glb]          (a Python with the `bpy` module, Blender 4.2+)

Eight things people take on the train.  Blender axes: x across, y depth, z up (the exporter turns
that into glTF's y up, Blender +y -> glTF -z).  Every object is one mesh with a few material slots:

    lug_main    the cloth or shell: white here, tinted per bag by js/sim/bags.js
    lug_second  panels a shade darker than the main colour (tinted too)
    lug_trim    black webbing, zips, rubber bumpers
    lug_metal   buckles, the trolley's tubes
    lug_wheel   tyres

Origins (what bags.js relies on):
    trolley_*          the floor under the middle of the wheels; the pull handle is a second object,
                       trolley_*_handle, modelled pulled OUT, to be slid down by `extras.travel` to stow it
    holdall, handbag,  the top of the handles (where the hand holds it), the bag below; thin across x,
    shopper, satchel   long along y
    ruck_*             the bottom middle of the face that lies on the wearer's back; the bag is at +y.
                       Modelled W 0.30 x H 0.45 x D 0.16 and scaled to the wearer by bags.js

Each mesh has a vertex colour (dark in creases and near the base) and a map in metres / 0.1 for the weave
bags.js puts on the cloth.
"""
import bpy, bmesh, sys, math, os
from mathutils import Vector, Matrix

OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models', 'luggage.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene


def mat(name, rgb, rough, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m


M = {
    'main': mat('lug_main', (1, 1, 1), 0.7), 'second': mat('lug_second', (0.62, 0.62, 0.62), 0.8),
    'trim': mat('lug_trim', (0.012, 0.012, 0.014), 0.75), 'metal': mat('lug_metal', (0.62, 0.63, 0.65), 0.32, 0.9),
    'wheel': mat('lug_wheel', (0.008, 0.008, 0.008), 0.9),
}


def obj_from(bm, name, m):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); SC.collection.objects.link(o); me.materials.append(M[m]); return o


def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for o2 in SC.objects: o2.select_set(o2 is o)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)


def box(name, m, size, at, bevel=0.0, seg=2, taper=None):
    """a box, size (x, y, z) centred at `at`, edges rounded by `bevel`; taper = (kx, ky): the top face scaled by that much"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if (taper and v.co.z > 0) else (1, 1)
        v.co = Vector((v.co.x * size[0] * k[0], v.co.y * size[1] * k[1], v.co.z * size[2]))
    o = obj_from(bm, name, m); o.location = at
    if bevel > 0:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; apply_mods(o)
    return o


def cyl(name, m, r, depth, at, axis='x', seg=14, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth)
    o = obj_from(bm, name, m); o.location = at
    o.rotation_euler = {'x': (0, math.pi / 2, 0), 'y': (math.pi / 2, 0, 0), 'z': (0, 0, 0)}[axis]
    if bevel > 0:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; apply_mods(o)
    return o


def tube(name, m, pts, r, res=6, flat=None, smooth=True):
    """a tube (or, with flat = (w, t), a strap) along a smooth curve through pts"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.resolution_u = 5
    sp = cu.splines.new('NURBS' if smooth else 'POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    if smooth: sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    if flat:
        cu.extrude = flat[0] / 2; so = cu.modifiers if False else None
        o = bpy.data.objects.new(name, cu); SC.collection.objects.link(o)
        s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = flat[1]; s.offset = 0
    else:
        cu.bevel_depth = r; cu.bevel_resolution = max(0, res // 4); cu.use_fill_caps = True
        o = bpy.data.objects.new(name, cu); SC.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    for o2 in SC.objects: o2.select_set(o2 is o)
    bpy.ops.object.convert(target='MESH'); o = bpy.context.view_layer.objects.active
    apply_mods(o); o.data.materials.clear(); o.data.materials.append(M[m]); return o


def loft(name, m, rings, cap=True):
    """a skin over closed rings (each a list of (x, y, z), the same count), capped at both ends"""
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rings]; n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap: bm.faces.new(list(reversed(vs[0]))); bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from(bm, name, m)


def rring(cx, cy, z, a, b, r, n=4):
    """a rounded rectangle in the plane z: half sizes a (x), b (y), corner radius r, n points a corner"""
    r = min(r, a, b); out = []
    for q, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for k in range(n):
            t = (q + k / (n - 1)) * math.pi / 2
            out.append((cx + sx * (a - r) + r * math.cos(t), cy + sy * (b - r) + r * math.sin(t), z))
    return out


def join(name, parts, origin=(0, 0, 0), angle=38, extras=None):
    for o in parts:   # every part has the vertex colour (how light it is there), or joining would make it black
        if 'Col' not in o.data.color_attributes:
            ca = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            for d in ca.data: d.color = (1, 1, 1, 1)
    for o in SC.objects: o.select_set(o in parts)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active
    o.name = name; o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.transform(Matrix.Translation(-Vector(origin)))
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(angle))
    # the cloth's weave is laid on in metres, from whichever side a face looks (one unit of the map = 10 cm)
    uv = o.data.uv_layers.new(name='UVMap'); vs = o.data.vertices
    for p in o.data.polygons:
        ax = max(range(3), key=lambda i: abs(p.normal[i])); i, j = ((1, 2), (0, 2), (0, 1))[ax]
        for li in p.loop_indices: c = vs[o.data.loops[li].vertex_index].co; uv.data[li].uv = (c[i] * 10, c[j] * 10)
    o.data.color_attributes.active_color = o.data.color_attributes['Col']
    if extras:
        for k, v in extras.items(): o[k] = v
    return o


# ------------------------------------------------------------------------------------------------ wheeled suitcases
def trolley(name, W, H, D, wheel=0.027):
    """a hard-shell spinner case: W across (x), H tall, D deep (y); the pull handle rises from the back (-y)"""
    z0 = wheel * 2 + 0.006; parts = []
    parts.append(box(name + '_shell', 'main', (W, D, H), (0, 0, z0 + H / 2), bevel=min(W, D) * 0.2, seg=3))
    # the ribs moulded into both faces, and the zip that runs round the middle
    for sy in (1, -1):
        for k in range(5):
            x = (k - 2) * W * 0.16
            parts.append(box(f'{name}_rib', 'second', (W * 0.055, 0.008, H * 0.7), (x, sy * (D / 2 + 0.001), z0 + H * 0.5), bevel=0.003, seg=1))
    parts.append(box(name + '_zip', 'trim', (W + 0.004, 0.012, H + 0.004), (0, D * 0.08, z0 + H / 2), bevel=min(W, D) * 0.2, seg=3))
    # carry handles: top and one side
    hx = W * 0.2
    parts.append(tube(name + '_tophandle', 'trim', [(-hx, 0.02, z0 + H - 0.004), (-hx * 0.8, 0.02, z0 + H + 0.026), (hx * 0.8, 0.02, z0 + H + 0.026), (hx, 0.02, z0 + H - 0.004)], 0.008))
    parts.append(tube(name + '_sidehandle', 'trim', [(W / 2 - 0.004, 0.02, z0 + H * 0.5 - hx), (W / 2 + 0.024, 0.02, z0 + H * 0.5 - hx * 0.8), (W / 2 + 0.024, 0.02, z0 + H * 0.5 + hx * 0.8), (W / 2 - 0.004, 0.02, z0 + H * 0.5 + hx)], 0.008))
    # four castors: a fork and twin wheels at each corner
    for sx in (1, -1):
        for sy in (1, -1):
            cx, cy = sx * (W / 2 - 0.045), sy * (D / 2 - 0.04)
            parts.append(box(name + '_fork', 'trim', (0.03, 0.036, 0.03), (cx, cy, z0 - 0.008), bevel=0.006, seg=1))
            for t in (-1, 1):
                parts.append(cyl(name + '_wheel', 'wheel', wheel, 0.011, (cx + t * 0.011, cy, wheel), axis='x', seg=12, bevel=0.003))
    # the sockets the pull handle slides in, and a lock on the side
    tx = W * 0.2
    parts.append(box(name + '_socket', 'trim', (tx * 2 + 0.05, 0.03, 0.012), (0, -D / 2 + 0.03, z0 + H + 0.003), bevel=0.004, seg=1))
    parts.append(box(name + '_lock', 'metal', (0.008, 0.04, 0.022), (-W / 2 - 0.001, D * 0.08, z0 + H * 0.62), bevel=0.002, seg=1))
    body = join(name, parts, extras={'w': W, 'h': z0 + H, 'd': D})
    # the pull handle, out: two tubes and a grip.  travel = how far it slides down to stow
    top = max(0.92, z0 + H + 0.2) if H < 0.6 else z0 + H + 0.3
    travel = top - (z0 + H + 0.03); hp = []
    for sx in (1, -1):
        hp.append(box(name + '_tube', 'metal', (0.018, 0.012, travel + 0.14), (sx * tx, -D / 2 + 0.03, top - 0.012 - (travel + 0.14) / 2), bevel=0.003, seg=1))
    hp.append(box(name + '_grip', 'trim', (tx * 2 + 0.04, 0.026, 0.026), (0, -D / 2 + 0.03, top - 0.013), bevel=0.009, seg=2))
    join(name + '_handle', hp, extras={'travel': travel, 'grip': top - 0.013, 'gripY': -D / 2 + 0.03})
    return body


# ------------------------------------------------------------------------------------------------ bags carried in the hand
def holdall():
    """a sports holdall: a barrel 0.50 long (y), carried by two webbing handles that meet over the middle"""
    L, R, Rz, drop = 0.50, 0.125, 0.115, 0.17; zc = -(drop + Rz)   # the barrel's axis
    rings = []
    for t, k in [(-0.5, 0.55), (-0.47, 0.86), (-0.4, 1), (0, 1.02), (0.4, 1), (0.47, 0.86), (0.5, 0.55)]:
        ring = []
        for i in range(14):
            a = i / 14 * 2 * math.pi; sx, sz = math.cos(a), math.sin(a)
            flat = 0.82 if sz < -0.3 else 1          # it sits flat on its base
            ring.append((R * k * sx, L * t, zc + Rz * k * sz * flat))
        rings.append(ring)
    parts = [loft('holdall_body', 'main', rings)]
    parts.append(box('holdall_zip', 'trim', (0.018, L * 0.8, 0.008), (0, 0, zc + Rz * 1.0), bevel=0.003, seg=1))
    for sy in (1, -1):   # end pockets
        parts.append(box('holdall_end', 'second', (R * 1.2, 0.014, Rz * 1.1), (0, sy * L * 0.492, zc - 0.005), bevel=0.02, seg=2))
    for sx in (1, -1):   # each handle: up one side, over to the grip, down again; and the band it is sewn to
        for sy in (1, -1):
            parts.append(box('holdall_band', 'trim', (0.004, 0.034, Rz * 1.5), (sx * R * 1.0, sy * L * 0.17, zc - Rz * 0.05), bevel=0.0))
        parts.append(tube('holdall_handle', 'trim', [(sx * R * 0.98, -L * 0.17, zc + Rz * 0.55), (sx * R * 0.7, -L * 0.15, zc + Rz * 1.25), (sx * 0.012, -L * 0.07, -0.004),
                                                     (sx * 0.012, L * 0.07, -0.004), (sx * R * 0.7, L * 0.15, zc + Rz * 1.25), (sx * R * 0.98, L * 0.17, zc + Rz * 0.55)], 0, flat=(0.03, 0.004)))
    parts.append(box('holdall_wrap', 'second', (0.05, 0.1, 0.03), (0, 0, -0.012), bevel=0.012, seg=2))   # the grip wrap round both handles
    return join('holdall', parts, extras={'w': R * 2, 'h': Rz * 2, 'd': L, 'drop': drop})


def handbag():
    """a structured handbag: 0.30 long, 0.21 tall, 0.11 thick, narrower at the top, two arched handles"""
    L, Hh, T, drop = 0.30, 0.21, 0.11, 0.13; zt = -drop; zb = zt - Hh
    rings = [rring(0, 0, zb, T * 0.5, L * 0.5, 0.03), rring(0, 0, zb + 0.02, T * 0.52, L * 0.51, 0.03), rring(0, 0, zt - 0.03, T * 0.36, L * 0.46, 0.025), rring(0, 0, zt, T * 0.26, L * 0.44, 0.02)]
    parts = [loft('handbag_body', 'main', rings)]
    parts.append(box('handbag_flap', 'second', (T * 0.6, L * 0.5, 0.07), (0, 0, zt - 0.03), bevel=0.012, seg=2))
    parts.append(box('handbag_clasp', 'metal', (T * 0.64, 0.03, 0.022), (0, 0, zt - 0.062), bevel=0.004, seg=1))
    for sx in (1, -1):
        x = sx * T * 0.2
        parts.append(tube('handbag_handle', 'second', [(x, -L * 0.24, zt - 0.005), (x * 0.8, -L * 0.2, zt + drop * 0.7), (sx * 0.008, -L * 0.07, 0), (sx * 0.008, L * 0.07, 0), (x * 0.8, L * 0.2, zt + drop * 0.7), (x, L * 0.24, zt - 0.005)], 0.006))
        for sy in (1, -1): parts.append(cyl('handbag_ring', 'metal', 0.011, 0.005, (x, sy * L * 0.24, zt - 0.004), axis='x', seg=10))
    for sy in (1, -1):   # feet
        for sx in (1, -1): parts.append(cyl('handbag_foot', 'metal', 0.006, 0.006, (sx * T * 0.3, sy * L * 0.4, zb - 0.002), axis='z', seg=8))
    return join('handbag', parts, extras={'w': T, 'h': Hh, 'd': L, 'drop': drop})


def shopper():
    """a stiff paper carrier with rope handles, open at the top"""
    L, Hh, T, drop = 0.30, 0.36, 0.12, 0.12; zt = -drop; zb = zt - Hh
    bm = bmesh.new(); r0 = [bm.verts.new(p) for p in rring(0, 0, zb, T / 2, L / 2, 0.006, 2)]; r1 = [bm.verts.new(p) for p in rring(0, 0, zt, T / 2 * 1.08, L / 2 * 1.02, 0.006, 2)]
    r2 = [bm.verts.new(p) for p in rring(0, 0, zt - 0.03, T / 2 * 0.9, L / 2 * 0.97, 0.006, 2)]   # the inside, a little way down
    n = len(r0)
    for i in range(n): bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i])); bm.faces.new((r1[i], r1[(i + 1) % n], r2[(i + 1) % n], r2[i]))
    bm.faces.new(list(reversed(r0))); top = bm.faces.new(r2)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = obj_from(bm, 'shopper_body', 'main'); body.data.materials.append(M['second'])
    for p in body.data.polygons:
        if abs(p.normal.z) > 0.9 and p.center.z > zt - 0.05: p.material_index = 1
    parts = [body]
    parts.append(box('shopper_band', 'second', (T * 1.09 + 0.002, L * 1.03 + 0.002, 0.07), (0, 0, zt - Hh * 0.45), bevel=0.0))   # a printed band round it
    for sx in (1, -1):
        x = sx * T * 0.5
        parts.append(tube('shopper_rope', 'trim', [(x, -L * 0.2, zt - 0.02), (x, -L * 0.2, zt + 0.02), (sx * 0.006, -L * 0.08, -0.002), (sx * 0.006, L * 0.08, -0.002), (x, L * 0.2, zt + 0.02), (x, L * 0.2, zt - 0.02)], 0.004))
    return join('shopper', parts, extras={'w': T, 'h': Hh, 'd': L, 'drop': drop}, angle=30)


def satchel():
    """a laptop satchel / briefcase with a flap, two buckles and a top handle"""
    L, Hh, T, drop = 0.40, 0.29, 0.085, 0.05; zt = -drop; zb = zt - Hh
    parts = [box('satchel_body', 'main', (T, L, Hh), (0, 0, zt - Hh / 2), bevel=0.018, seg=2)]
    parts.append(box('satchel_flap', 'second', (T * 0.55, L * 1.01, Hh * 0.62), (T * 0.26, 0, zt - Hh * 0.3), bevel=0.014, seg=2))
    parts.append(box('satchel_lid', 'second', (T * 1.03, L * 1.01, 0.02), (0, 0, zt - 0.008), bevel=0.008, seg=2))
    for sy in (1, -1):
        parts.append(box('satchel_strap', 'trim', (0.006, 0.032, Hh * 0.7), (T / 2 + 0.008, sy * L * 0.27, zt - Hh * 0.36), bevel=0.0))
        parts.append(box('satchel_buckle', 'metal', (0.008, 0.042, 0.03), (T / 2 + 0.012, sy * L * 0.27, zt - Hh * 0.6), bevel=0.003, seg=1))
        parts.append(cyl('satchel_dring', 'metal', 0.012, 0.006, (0, sy * (L / 2 + 0.004), zt - 0.03), axis='y', seg=10))
    parts.append(tube('satchel_handle', 'trim', [(0, -L * 0.16, zt), (0, -L * 0.14, zt + drop * 0.9), (0, -L * 0.06, 0), (0, L * 0.06, 0), (0, L * 0.14, zt + drop * 0.9), (0, L * 0.16, zt)], 0.009))
    return join('satchel', parts, extras={'w': T, 'h': Hh, 'd': L, 'drop': drop})


# ------------------------------------------------------------------------------------------------ rucksacks (the body only: bags.js makes the straps to fit each wearer)
def grid(name, m, P, nu, nv, wrap=False, C=None):
    """a skin over P(i / nu, j / nv) -> (x, y, z); wrap: closed round u.  C(u, v) -> how light it is there (1 = open, less = in a crease), kept as a vertex colour"""
    bm = bmesh.new(); cl = bm.verts.layers.float_color.new('Col'); V = []
    for j in range(nv + 1):
        row = []
        for i in range(nu if wrap else nu + 1):
            v = bm.verts.new(P(i / nu, j / nv)); c = C(i / nu, j / nv) if C else 1.0; v[cl] = (c, c, c, 1); row.append(v)
        V.append(row)
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % nu if wrap else i + 1; bm.faces.new((V[j][i], V[j][k], V[j + 1][k], V[j + 1][i]))
    return obj_from(bm, name, m)


def rope(name, m, pts, nrm, w, t, closed=False, n=None, c=1.0):
    """a cord or a flat tape along pts, nrm the way out of the cloth at each point: w across, t proud of it.  n points round (4 = a tape)"""
    n = n or 4; N = len(pts); pts = [Vector(p) for p in pts]; nrm = [Vector(q).normalized() for q in nrm]
    def P(u, v):
        i = int(round(v * (N if closed else N - 1))) % N
        a = pts[(i - 1) % N] if closed or i > 0 else pts[i]; b = pts[(i + 1) % N] if closed or i < N - 1 else pts[i]
        tg = (b - a).normalized(); s = tg.cross(nrm[i]).normalized(); q = s.cross(tg)
        if n == 4: x, y = [(-0.5, 0), (0.5, 0), (0.42, 1), (-0.42, 1)][int(round(u * 4)) % 4]
        else: x, y = 0.5 * math.cos(u * 2 * math.pi), 0.5 + 0.5 * math.sin(u * 2 * math.pi)
        return pts[i] + s * (x * w) + q * (y * t)
    return grid(name, m, P, n, N if closed else N - 1, wrap=True, C=lambda u, v: c)


class Pack:
    """the body of a rucksack as a surface: at(a, s), a the way round (0 = straight back from the wearer, + to +x, in radians), s 0 at the base to 1 at the top"""
    def __init__(self, W, H, D, prof, top, sag=1.0): self.W, self.H, self.D, self.prof, self.top, self.sag = W, H, D, prof, top, sag

    def size(self, s):
        P = self.prof
        for p, q in zip(P, P[1:]):
            if s <= q[0]:
                k = (s - p[0]) / (q[0] - p[0]); k = k * k * (3 - 2 * k); a, b = p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k; break
        else: a, b = P[-1][1:]
        for e, x in ((self.top, (s - 1 + self.top) / self.top), (0.075, (0.075 - s) / 0.075)):   # rounded over at the top and at the base
            if x > 0: r = max(0.0, 1 - x ** 2.3) ** (1 / 2.3); a *= 0.45 + 0.55 * r if e == 0.075 else 0.1 + 0.9 * r; b *= 0.6 + 0.4 * r if e == 0.075 else 0.16 + 0.84 * r
        return self.W / 2 * a, self.D / 2 * b

    def at(self, a, s, out=0.0):
        hw, hd = self.size(s); c, d = math.sin(a), math.cos(a); e = 2 / 3.1   # a squarish oval
        x = hw * math.copysign(abs(c) ** e, c); y = hd * math.copysign(abs(d) ** e, d)
        back = max(0.0, -d); mid = math.sin(math.pi * min(1, max(0, s)))
        f = (0.0035 * math.sin(3 * a + 9 * s) + 0.0030 * math.sin(5 * a - 14 * s + 1.1) + 0.0018 * math.sin(9 * a + 31 * s)) * mid * (1 - back) * self.sag   # soft cloth, not a moulding
        f += 0.0045 * math.exp(-((s - 0.13) / 0.05) ** 2) * math.sin(7 * a + 2) * (1 - back) * self.sag   # slack gathered above the base
        l = math.hypot(x / hw ** 2, y / hd ** 2) or 1; nx, ny = x / hw ** 2 / l, y / hd ** 2 / l
        return Vector((x + nx * (f + out), self.D / 2 * (self.size(0.4)[1] / (self.D / 2)) - (self.size(0.4)[1] - hd) + y + ny * (f + out), s * self.H))

    def nrm(self, a, s):
        e = 0.01; u = self.at(a + e, s) - self.at(a - e, s); v = self.at(a, min(1, s + e)) - self.at(a, max(0, s - e)); n = v.cross(u)
        if n.length < 1e-9: return Vector((0, 0, 1))
        n.normalize(); o = self.at(a, s) - Vector((0, self.D / 2, self.H * min(0.8, max(0.2, s)))); return n if n.dot(o) > 0 else -n

    def body(self, name, m='main', base=0.0):
        sh = lambda s: 0.66 + 0.34 * min(1, s / 0.22)
        o = grid(name, m, lambda u, v: self.at(u * 2 * math.pi, v), 40, 24, wrap=True, C=lambda u, v: sh(v) * (0.93 + 0.07 * math.sin(3 * u * 2 * math.pi + 9 * v)))
        bm = bmesh.new(); bm.from_mesh(o.data); ed = [e for e in bm.edges if e.is_boundary]; bmesh.ops.holes_fill(bm, edges=ed); bm.to_mesh(o.data); bm.free()
        if base:
            o.data.materials.append(M['second'])
            for p in o.data.polygons:
                if p.center.z < base * self.H: p.material_index = 1
        return o

    def line(self, name, m, path, w, t, n=None, closed=False, out=0.0, c=1.0):
        return rope(name, m, [self.at(a, s, out) for a, s in path], [self.nrm(a, s) for a, s in path], w, t, closed, n, c)

    def pocket(self, name, m, a0, a1, s0, s1, deep, corner=0.3, nu=18, nv=14, sag=0.0):
        """a pocket stitched on: a pillow with rounded corners, deepest a little below its middle; piping round its seam.  Returns the parts and at(u, v) on its face, u and v -1..1"""
        def dom(u, v):
            x = u * math.sqrt(max(0, 1 - corner * v * v)); y = v * math.sqrt(max(0, 1 - corner * u * u)); return (a0 + a1) / 2 + x * (a1 - a0) / 2, (s0 + s1) / 2 + y * (s1 - s0) / 2
        def h(u, v): return deep * (max(0, 1 - abs(u) ** 5) * max(0, 1 - abs(v) ** 5)) ** 0.42 * (1 - 0.18 * v) + sag * deep * 0.12 * math.sin(9 * u + 4 * v) * (1 - u * u) * (1 - v * v)
        def P(u, v): a, s = dom(u, v); return self.at(a, s) + self.nrm(a, s) * (h(u, v) - 0.0015)
        edge = lambda u, v: max(abs(u), abs(v))
        sq = lambda x: math.copysign(1 - (1 - abs(x)) ** 1.7, x)   # closer rows at the seam, where it turns
        o = grid(name, m, lambda u, v: P(sq(u * 2 - 1), sq(v * 2 - 1)), nu, nv, C=lambda u, v: 1.0 - 0.45 * max(0, (edge(sq(u * 2 - 1), sq(v * 2 - 1)) - 0.86) / 0.14))
        q = 14; bd = [(-1 + 2 * i / q, -1) for i in range(q)] + [(1, -1 + 2 * i / q) for i in range(q)] + [(1 - 2 * i / q, 1) for i in range(q)] + [(-1, 1 - 2 * i / q) for i in range(q)]
        pd = [dom(u, v) for u, v in bd]; parts = [o, self.line(name + '_piping', 'trim', pd, 0.006, 0.005, n=5, closed=True)]
        return parts, P


def zipper(name, pts, nrm, pull=0.5):
    """a zip: a dark tape, the teeth a raised line along it, and a metal slider with a cord pull"""
    parts = [rope(name + '_tape', 'trim', pts, nrm, 0.017, 0.0016), rope(name + '_teeth', 'metal', [Vector(p) + Vector(n).normalized() * 0.0012 for p, n in zip(pts, nrm)], nrm, 0.0042, 0.0016, c=0.4)]
    i = int(pull * (len(pts) - 1)); p, n = Vector(pts[i]), Vector(nrm[i]).normalized()
    parts.append(box(name + '_slider', 'metal', (0.010, 0.007, 0.012), p + n * 0.004, bevel=0.002, seg=1))
    dn = [p + n * 0.005 + Vector((0, 0, -k * 0.009)) + n * 0.002 * math.sin(k) for k in range(5)]; parts.append(rope(name + '_pull', 'second', dn, [n] * 5, 0.007, 0.003, n=5))
    return parts


def buckle(name, at, n):
    """a side-release buckle lying on the cloth"""
    o = box(name, 'trim', (0.030, 0.007, 0.034), (0, 0, 0), bevel=0.003, seg=2); o.matrix_world = Matrix.Translation(Vector(at) + n * 0.005) @ n.to_track_quat('Y', 'Z').to_matrix().to_4x4()
    return o


def ruck(name, hike):
    W, H, D = 0.30, 0.45, 0.16; pi = math.pi
    prof = [(0, 0.86, 0.84), (0.12, 0.96, 0.98), (0.34, 1, 1), (0.7, 0.96, 0.92), (1, 0.86, 0.74)] if not hike else [(0, 0.88, 0.88), (0.12, 0.97, 0.98), (0.4, 1, 1), (0.8, 0.98, 0.96), (1, 0.9, 0.9)]
    B = Pack(W, H, D, prof, 0.3 if not hike else 0.12); parts = [B.body(name + '_body', base=0.13)]
    ring = [(2 * pi * i / 48, 0.13) for i in range(48)]; parts.append(B.line(name + '_baseseam', 'trim', ring, 0.006, 0.0035, n=5, closed=True))
    N = 34
    if not hike:
        # two seams up the sides and over the top, corded: the front panel; the main zip runs inside the back one
        def arch(a, top, s0, n=26):
            f = [math.pi * k / n for k in range(n + 1)]; return [(-a * math.copysign(abs(math.cos(t)) ** 0.62, math.cos(t)), s0 + (top - s0) * max(0, math.sin(t)) ** 0.62) for t in f]
        parts.append(B.line(name + '_piping', 'second', arch(0.98, 0.9, 0.135), 0.006, 0.0055, n=5))
        z = arch(1.45, 0.955, 0.42); parts += zipper(name + '_zip', [B.at(a, s, 0.0005) for a, s in z], [B.nrm(a, s) for a, s in z], 0.8)
        pk, P = B.pocket(name + '_pocket', 'main', -0.8, 0.8, 0.165, 0.56, 0.030, sag=1.0); parts += pk
        pts = [P(-0.86 + 1.72 * i / 15, 0.62) for i in range(16)]; nn = [(B.nrm(0.7 * (-0.86 + 1.72 * i / 15), 0.48) + Vector((0, 0, 0.25))) for i in range(16)]; parts += zipper(name + '_pzip', pts, nn, 0.12)
        parts.append(box(name + '_label', 'metal', (0.044, 0.003, 0.018), (0, P(0, 0.1).y + 0.0008, P(0, 0.1).z), bevel=0.002, seg=1))
        # a lash tab above the pocket
        parts.append(box(name + '_tab', 'trim', (0.034, 0.004, 0.044), (0, B.at(0, 0.7).y + 0.001, 0.7 * H), bevel=0.0015, seg=1))
        parts.append(box(name + '_slot', 'second', (0.018, 0.002, 0.005), (0, B.at(0, 0.7).y + 0.0035, 0.7 * H), bevel=0.0))
    else:
        for sx in (1, -1):
            sp = [(sx * 0.42, 0.14 + 0.72 * i / 13) for i in range(14)]; parts.append(B.line(name + '_lidstrap', 'trim', sp, 0.020, 0.003, out=0.001)); parts.append(buckle(name + '_buckle', B.at(sx * 0.42, 0.66), B.nrm(sx * 0.42, 0.66)))
        pk, P = B.pocket(name + '_pocket', 'second', -0.34, 0.34, 0.17, 0.6, 0.026, sag=1.0); parts += pk
        # the lid: a cap over the top with a corded edge and its own zip; a bedroll in two straps underneath
        L = Pack(W * 1.06, H * 0.26, D * 1.12, [(0, 0.98, 0.98), (0.3, 1, 1), (1, 0.9, 0.86)], 0.62, 0.8); lid = [L.body(name + '_lid', 'second'), L.line(name + '_lidseam', 'trim', [(2 * pi * i / 48, 0.16) for i in range(48)], 0.006, 0.004, n=5, closed=True)]
        z = [(-0.95 + 1.9 * i / 19, 0.36) for i in range(20)]; lid += zipper(name + '_zip', [L.at(a, s, 0.0005) for a, s in z], [L.nrm(a, s) for a, s in z], 0.15)
        for o in lid: o.location = o.location + Vector((0, -D * 0.05, H * 0.8))
        parts += lid; rz, ry = -0.058, D * 0.5
        roll = lambda u, v: (W * 1.16 * (v - 0.5), ry + (0.056 + 0.0016 * math.sin(26 * v) - 0.008 * (math.exp(-((v - 0.24) / 0.03) ** 2) + math.exp(-((v - 0.76) / 0.03) ** 2))) * math.cos(u * 2 * pi), rz + (0.056 + 0.0016 * math.sin(26 * v) - 0.008 * (math.exp(-((v - 0.24) / 0.03) ** 2) + math.exp(-((v - 0.76) / 0.03) ** 2))) * math.sin(u * 2 * pi))
        parts.append(grid(name + '_roll', 'main', roll, 18, 16, wrap=True, C=lambda u, v: 0.78 + 0.2 * max(0, math.sin(u * 2 * pi))))
        for sx in (1, -1):   # its ends: the turns of the roll, wound in
            sp = [(sx * W * (0.572 - 0.03 * k / 41), ry + 0.054 * (1 - k / 44) * math.cos(k * 0.45), rz + 0.054 * (1 - k / 44) * math.sin(k * 0.45)) for k in range(42)]; parts.append(rope(name + '_turn', 'main', sp, [(sx, 0, 0)] * 42, 0.011, 0.006, c=0.7))
            parts.append(cyl(name + '_rollend', 'second', 0.05, 0.004, (sx * W * 0.555, ry, rz), axis='x', seg=20))
            st = [(sx * W * 0.30, ry + 0.050 * math.cos(t * pi / 12), rz + 0.050 * math.sin(t * pi / 12)) for t in range(24)]; parts.append(rope(name + '_rollstrap', 'trim', st, [(0, math.cos(t * pi / 12), math.sin(t * pi / 12)) for t in range(24)], 0.02, 0.003, closed=True))
    # a pocket on each side, gathered under an elastic; a bottle in the right one
    for sx in (1, -1):
        c = sx * pi / 2; pk, P = B.pocket(name + '_side', 'trim' if not hike else 'second', c - 0.42, c + 0.42, 0.15, 0.40, 0.022 if sx > 0 else 0.010, corner=0.12, nu=10, nv=8, sag=1.6); parts += pk
        if sx > 0:
            bx = B.at(c, 0.4).x + 0.022; by = B.at(c, 0.4).y
            prf = [(0.0, 0.030), (0.62, 0.031), (0.74, 0.027), (0.82, 0.018), (0.84, 0.021), (0.98, 0.021), (1.0, 0.012)]
            def bot(u, v):
                for p, q in zip(prf, prf[1:]):
                    if v <= q[0]: r = p[1] + (q[1] - p[1]) * (v - p[0]) / (q[0] - p[0]); break
                return (bx + r * math.cos(u * 2 * pi), by + r * math.sin(u * 2 * pi), H * (0.2 + 0.38 * v))
            parts.append(grid(name + '_bottle', 'metal', bot, 14, 14, wrap=True)); parts.append(cyl(name + '_cap', 'trim', 0.0225, 0.022, (bx, by, H * 0.548), axis='z', seg=18, bevel=0.002)); parts.append(cyl(name + '_captop', 'trim', 0.013, 0.004, (bx, by, H * 0.581), axis='z', seg=14))
        if not hike:   # the compression strap across each side
            cs = [(sx * (1.02 + 1.0 * i / 9), 0.66) for i in range(10)]; parts.append(B.line(name + '_comp', 'trim', cs, 0.015, 0.0025)); parts.append(buckle(name + '_cbuckle', B.at(sx * 1.2, 0.66), B.nrm(sx * 1.2, 0.66)))
    hw = W * 0.12; hy = D * 0.2; hz = H * (0.995 if not hike else 1.045); g = [Vector((-hw * math.cos(pi * i / 14), hy, hz - 0.012 + 0.040 * math.sin(pi * i / 14) ** 0.7)) for i in range(15)]
    parts.append(rope(name + '_grab', 'trim', g, [(p - Vector((0, hy, hz - 0.03))) for p in g], 0.022, 0.006))
    return join(name, parts, extras={'w': W, 'h': H, 'd': D})


made = [trolley('trolley_cabin', 0.36, 0.50, 0.22), trolley('trolley_large', 0.45, 0.66, 0.27), holdall(), handbag(), shopper(), satchel(), ruck('ruck_day', False), ruck('ruck_hike', True)]
tris = {o.name: len(o.data.polygons) for o in SC.objects}
for o in SC.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_extras=True, export_animations=False, export_materials='EXPORT', export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
print('LUGGAGE', os.path.abspath(OUT), os.path.getsize(OUT), 'bytes', tris)
