/**
 * Station adverts. The hall GLBs bake a low-resolution placeholder atlas into the 'advert_atlas' material, and every
 * hall shows the same eight cells. At hall load this swaps in one shared 2048^2 atlas of 16 portrait posters
 * (models/adverts.jpg, packed by tools/build_adverts.py) and re-points each poster quad at a cell, shuffled per station.
 *
 * Track walls (a wall with a track, not a platform, in front of it) then get cross-track adverts instead of the baked
 * portraits: a flat wall carries a dense framed row (mostly portrait, a landscape every few frames), a coved wall a spaced
 * run of landscape billboards (models/adverts_land.jpg) bent to the measured wall-and-vault profile. Two gaps per track
 * wall are left for the station's "Did you know?" panels (stationview.js looks for free wall the same way).
 */
import { quadGroups, hallPosterZone, hallWallClutter, measureHallWalls } from './hall.js';

export const ADVERT_GRID = 4;
export const ADVERT_CELLS = ADVERT_GRID * ADVERT_GRID;
const CELL_INSET = 8 / 2048;   // the atlas keeps an 8 px gutter round each poster (tools/build_adverts.py:GUTTER)

/** Loads the shared atlas (glTF UV convention: origin top-left, no flip). Never disposed with a hall (userData.shared). */
export function loadAdvertAtlas(THREE, url) {
  return new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.userData.shared = true;
    try { crispMips(t); } catch (e) { /* the driver's own mipmaps do */ }
    return t;
  });
}

/**
 * The atlas's smaller sizes, made here and not by the driver. The driver averages in linear light, where white paper outweighs black ink, so at a few metres every thin stroke
 * faded out of the letters: "thin poster text breaks up at a slant and from a distance". Averaged as the eye sees tone, and each of the first sizes sharpened a little,
 * the strokes keep their weight. The first image stays level 0; the rest add a third to it, as mipmaps always do.
 */
export const MIP_SHARP = [0, 0.55, 0.55, 0.45, 0.3];
function crispMips(t) {
  const im = t.image; if (!im || typeof document === 'undefined' || !im.width) return;
  const mips = [im]; let src = im, w = im.width, h = im.height;
  for (let l = 1; w > 1 || h > 1; l++) {
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
    const k = MIP_SHARP[l] || 0; src = c; if (k) { const s = sharpen(g, w, h, k); src = s.plain; }   /* (the next size is drawn from the unsharpened one, or the halo would grow size by size) */
    mips.push(c);
  }
  t.mipmaps = mips; t.generateMipmaps = false; t.needsUpdate = true;
}
/** unsharp mask in place; returns the untouched copy as `plain` */
function sharpen(g, w, h, k) {
  const plain = document.createElement('canvas'); plain.width = w; plain.height = h; plain.getContext('2d').drawImage(g.canvas, 0, 0);
  const I = g.getImageData(0, 0, w, h), d = I.data, s = new Uint8ClampedArray(d), W = w * 4;
  for (let y = 1; y < h - 1; y++) for (let i = y * W + 4, e = i + W - 8; i < e; i++) { if ((i & 3) === 3) continue; d[i] = s[i] + k * (s[i] - (s[i - 4] + s[i + 4] + s[i - W] + s[i + W]) * 0.25); }
  g.putImageData(I, 0, 0); return { plain };
}

export const LAND_POSTERS = 16;   // posters in the landscape atlas: all 16 cells are distinct (12 originals + 4 Daily Flange)

/** Deterministic per-station order of n cells (string-seeded Fisher-Yates). */
export function advertOrder(seed, n = ADVERT_CELLS) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const o = [...Array(n).keys()];
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

/**
 * Re-points one geometry's poster quads at atlas cells: the k-th quad (sorted by wall side, then along the hall) gets
 * order[k % 16]. Each quad's own UV orientation is kept (the generator reverses U on these signs). Returns quads mapped.
 */
export function mapAdvertQuads(geo, order) {
  const pos = geo.attributes.position, uv = geo.attributes.uv; if (!pos || !uv) return 0;
  const quads = quadGroups(geo).map((vs) => {
    let x = 0, z = 0; for (const i of vs) { x += pos.getX(i); z += pos.getZ(i); }
    return { vs, side: Math.sign(x), z: z / vs.length };
  }).sort((a, b) => a.side - b.side || a.z - b.z);
  const w = 1 / ADVERT_GRID;
  quads.forEach((q, k) => {
    const cell = order[k % order.length], u0 = (cell % ADVERT_GRID) * w + CELL_INSET, v0 = Math.floor(cell / ADVERT_GRID) * w + CELL_INSET, span = w - 2 * CELL_INSET;
    let umin = 1e9, umax = -1e9, vmin = 1e9, vmax = -1e9;
    for (const i of q.vs) { const u = uv.getX(i), v = uv.getY(i); umin = Math.min(umin, u); umax = Math.max(umax, u); vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); }
    const du = umax - umin || 1, dv = vmax - vmin || 1;
    for (const i of q.vs) uv.setXY(i, u0 + (uv.getX(i) - umin) / du * span, v0 + (uv.getY(i) - vmin) / dv * span);
  });
  uv.needsUpdate = true;
  return quads.length;
}

/** The share of the baked glow (emissive 0x898989 on top of the lightmap) a hall poster keeps: at full glow a poster's white ground rendered at 255 and
 *  the bloom pass wrapped it in a halo on the tiles that no fixture explained (blind reviews r170, both: "blows out a halo onto the tiles"). */
export const ADVERT_GLOW = 0.2;
/** ...and the paper itself a little below white: at 0.45 glow under a 3.7x lightmap the white ground still sat at 255, "close to clipping" (blind reviews r172, r173). */
export const ADVERT_PAPER = 0.82;

/** the atlas cell a poster quad shows, read back off its texture coordinates */
const cellOf = (uv, vs) => { let u = 0, v = 0; for (const i of vs) { u += uv.getX(i) / vs.length; v += uv.getY(i) / vs.length; } return Math.min(ADVERT_GRID - 1, Math.floor(u * ADVERT_GRID)) + ADVERT_GRID * Math.min(ADVERT_GRID - 1, Math.floor(v * ADVERT_GRID)); };
/** the poster for a new frame at z on a wall: one not up in this hall yet, else the one whose nearest copy hangs farthest off (the two walls of a hall are seen together, and were filled from two
 *  separate shuffles: at Hillhead one dentist beamed from both sides of the same view) */
function pickCell(order, up, z) {
  let best = order[0], bd = -1; for (const c of order) { let d = Infinity; for (const q of up) if (q.cell === c) d = Math.min(d, Math.abs(q.z - z)); if (d > bd) { bd = d; best = c; } }
  up.push({ cell: best, z }); return best;
}

/** Swaps the shared atlas into a loaded hall template and gives its posters this station's mix. Returns quads mapped. */
export function applyAdverts(tpl, atlas, stationId) {
  if (!tpl || !atlas || tpl.userData.advertsApplied) return 0; tpl.userData.advertsApplied = true;
  const order = advertOrder(String(stationId)); let n = 0;
  tpl.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.material || Array.isArray(m.material) || m.material.name !== 'advert_atlas') return;
    const mat = m.material; if (mat.emissive && !mat.userData.glowCut) { mat.userData.glowCut = true; mat.emissive.multiplyScalar(ADVERT_GLOW); if (mat.color) mat.color.multiplyScalar(ADVERT_PAPER); }
    for (const k of ['map', 'emissiveMap']) {   // the posters glow a little with their own texture (assets_lib.py PALETTE['advert_atlas'] em='tex'): swap both or the old art ghosts through
      if (!mat[k] || mat[k] === atlas) continue; mat[k].dispose(); mat[k] = atlas; mat.needsUpdate = true;
    }
    n += mapAdvertQuads(m.geometry, order);
  });
  return n;
}

/** Frames the hall's baked posters (POSTER_FRAME). Run after trackWallAdverts: that drops the baked portraits on a track wall, and a frame built before
 *  the drop stayed on the wall round nothing - "a large blank grey framed rectangle" at Kelvinbridge (blind review r172). Returns frames made. */
export function framePosters(THREE, tpl) {
  if (!tpl || tpl.userData.postersFramed) return 0; tpl.userData.postersFramed = true; const ms = [];
  tpl.traverse((m) => { if (m.isMesh && m.geometry && m.material && !Array.isArray(m.material) && /^(advert_atlas|route_map_panel)$/.test(m.material.name)) ms.push(m); });   /* (the line diagram too: it was a bare slip of paper on the tiles) */
  let n = 0; for (const m of ms) { if (m.material.name === 'advert_atlas') { m.material.polygonOffset = true; m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -5; }   /* (in front of the lamps' glow on the wall) */ const f = posterFrames(THREE, m.geometry); if (f) { m.add(f); n++; }
    if (m.material.name === 'advert_atlas') { paperGrid(THREE, m.geometry); m.material.vertexColors = true; } } return n;
}

/** The paper itself, for a point fu, fv of the sheet (fv 0 at the top): how much light it gets - the frame stands proud and shades the paper under its top edge and, less, along its sides - and how far
 *  the sheet leans off true there, [along, up] in radians: pasted paper is never quite flat, and the lamps' gloss bends with it. */
export const PAPER_CUTS = [0, 0.018, 0.05, 0.17, 0.33, 0.5, 0.67, 0.83, 0.95, 0.982, 1];
function paperAt(fu, fv, seed) {
  const s = seed * 1.7, lip = (t, a, b) => (t <= 0.018 ? a + (b - a) * t / 0.018 : t <= 0.05 ? b + (1 - b) * (t - 0.018) / 0.032 : 1), top = lip(fv, 0.5, 0.8), side = Math.min(lip(fu, 0.72, 0.92), lip(1 - fu, 0.72, 0.92)), foot = lip(1 - fv, 0.8, 0.97);
  const w = Math.sin(fu * 5.1 + s) * Math.sin(fv * 3.7 + s * 2.3) + 0.6 * Math.sin(fu * 9.7 - fv * 6.1 + s * 3.1);
  return { k: top * side * foot * (0.985 + 0.02 * w), a: 0.02 * Math.sin(fv * 7.3 + s) * Math.cos(fu * 4.1 + s * 1.9), b: 0.024 * Math.sin(fu * 6.7 + s * 1.3) + 0.012 * Math.cos(fv * 9.1 + s) };
}
const tilted = (n, t) => { const v = [n[0] + (n[2]) * t.a, n[1] + t.b, n[2] - (n[0]) * t.a], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };   /* (a wall runs along x or z, so its other axis is its normal's x and z exchanged) */

/** Cuts each flat 4-point poster into a grid fine enough to carry paperAt: every attribute shared out across it, a colour added */
function paperGrid(THREE, geo) {
  const A = geo.attributes, names = Object.keys(A).filter((k) => k !== 'color'), quads = quadGroups(geo).filter((vs) => vs.length === 4), I = geo.index; if (!quads.length || !I || !A.uv || !A.normal) return;
  const used = new Set(I.array), out = {}, col = [], idx = [], C = PAPER_CUTS, n = C.length; for (const k of names) out[k] = []; let q = 0;
  for (const vs of quads) { if (!vs.some((i) => used.has(i))) continue; q++;
    /* the corners by their place on the poster: u across, v down (glTF), whichever way the quad was wound */
    const us = vs.map((i) => A.uv.getX(i)), ws = vs.map((i) => A.uv.getY(i)), um = (Math.min(...us) + Math.max(...us)) / 2, vm = (Math.min(...ws) + Math.max(...ws)) / 2, at = (r, d) => vs.find((i, k) => (us[k] > um) === r && (ws[k] > vm) === d), P = [at(false, false), at(true, false), at(true, true), at(false, true)]; if (P.includes(undefined)) continue;
    const base = out.position.length / 3, g = (k, i, c) => A[k].getComponent(i, c);
    for (const fv of C) for (const fu of C) { const t = paperAt(fu, fv, q);
      for (const k of names) { const v = []; for (let c = 0; c < A[k].itemSize; c++) v.push((g(k, P[0], c) * (1 - fu) + g(k, P[1], c) * fu) * (1 - fv) + (g(k, P[3], c) * (1 - fu) + g(k, P[2], c) * fu) * fv); out[k].push(...(k === 'normal' ? tilted(v, t) : v)); }
      col.push(t.k, t.k, t.k); }
    /* wound as the quad was: the sheets are drawn from one side only */
    const p = (i) => new THREE.Vector3().fromBufferAttribute(A.position, i), cr = (a, b, c) => p(b).sub(p(a)).cross(p(c).sub(p(a))); let t0 = 0; while (!vs.includes(I.getX(t0))) t0 += 3; const same = cr(I.getX(t0), I.getX(t0 + 1), I.getX(t0 + 2)).dot(cr(P[0], P[1], P[2])) > 0;
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const a = base + r * n + c, b = a + 1, d = a + n, e = d + 1; if (same) idx.push(a, b, e, a, e, d); else idx.push(a, e, b, a, d, e); } }
  if (!idx.length) return;
  for (const k of names) geo.setAttribute(k, new THREE.Float32BufferAttribute(out[k], A[k].itemSize)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeBoundingBox(); geo.computeBoundingSphere();
}

/** The frame round each hall poster: a brushed-metal border 3.5 cm wide standing 6 mm proud of the paper, shaded lighter along the top edge and darker along the
 *  bottom as if lit from above. Without one the posters lay flush on the tiles "like a glowing sticker" (blind review r170). Unlit (vertex colours), so it needs
 *  no lightmap texel; built in the poster mesh's own space and added as its child. */
/* (6 mm proud and open at the sides, it read as a drawn outline: "the posters have no frame depth" - blind reviews r236. Now 2 cm proud, closed round
    its outer edge, with an inner lip stepping down to the paper in shadow) */
export const POSTER_FRAME = { w: 0.035, lip: 0.006, proud: 0.02, grey: [0.17, 0.18, 0.19], shade: { top: 1.0, side: 0.82, bottom: 0.62, edge: 0.5, inner: 0.3 } };
function posterFrames(THREE, geo) {
  const P = geo.attributes.position, N = geo.attributes.normal; if (!P) return null;
  const F = POSTER_FRAME, pos = [], col = [], ix = [], up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), h = new THREE.Vector3(), u = new THREE.Vector3();
  for (const vs of quadGroups(geo)) {
    if (vs.length !== 4) continue; c.set(0, 0, 0); n.set(0, 0, 0);
    for (const i of vs) { c.add(v.fromBufferAttribute(P, i)); if (N) n.add(v.fromBufferAttribute(N, i)); } c.multiplyScalar(0.25);
    if (n.lengthSq() < 1e-6) continue; n.normalize(); if (Math.abs(n.x) > 0.4 && n.x * c.x > 0) n.negate();   /* (some sheets' normals point into the wall, and the frame's face was built behind the tiles: only its edges showed, a thin outline standing off the sheet - blind reviews r267) */ h.crossVectors(up, n); if (h.lengthSq() < 1e-6) continue; h.normalize(); u.crossVectors(n, h).normalize();   /* in the poster's own plane: on a coved wall (Kelvinbridge) the posters lean back, and a frame built upright stood beside its poster as an empty grey box - blind review r172 */
    let hw = 0, hh = 0; for (const i of vs) { v.fromBufferAttribute(P, i).sub(c); hw = Math.max(hw, Math.abs(v.dot(h))); hh = Math.max(hh, Math.abs(v.dot(u))); }
    if (hw < 0.1 || hh < 0.1) continue;
    const at = (a, b, d = F.proud) => [c.x + h.x * a + u.x * b + n.x * d, c.y + h.y * a + u.y * b + n.y * d, c.z + h.z * a + u.z * b + n.z * d];
    const quad = (p0, p1, p2, p3, k) => { const base = pos.length / 3; pos.push(...p0, ...p1, ...p2, ...p3); for (let j = 0; j < 4; j++) col.push(F.grey[0] * k, F.grey[1] * k, F.grey[2] * k); ix.push(base, base + 1, base + 2, base, base + 2, base + 3); };
    const strip = (a0, b0, a1, b1, a2, b2, a3, b3, k) => quad(at(a0, b0), at(a1, b1), at(a2, b2), at(a3, b3), k);
    /* a wall from the frame's face down to depth d0 along the edge (a0,b0)-(a1,b1): the outer edge to the tiles, the inner lip to the paper */
    const wall = (a0, b0, a1, b1, d0, k) => quad(at(a0, b0), at(a1, b1), at(a1, b1, d0), at(a0, b0, d0), k);
    const iw = hw - F.lip, ih = hh - F.lip, ow = hw + F.w, oh = hh + F.w, S = F.shade;
    strip(-ow, oh, ow, oh, iw, ih, -iw, ih, S.top);   /* (mitred at the corners) */
    strip(-iw, -ih, iw, -ih, ow, -oh, -ow, -oh, S.bottom);
    strip(-ow, -oh, -iw, -ih, -iw, ih, -ow, oh, S.side);
    strip(iw, -ih, ow, -oh, ow, oh, iw, ih, S.side);
    for (const [a0, b0, a1, b1, k] of [[-ow, oh, ow, oh, S.top], [-ow, -oh, ow, -oh, S.bottom], [-ow, -oh, -ow, oh, S.side], [ow, -oh, ow, oh, S.side]]) wall(a0, b0, a1, b1, 0, k * S.edge);
    for (const [a0, b0, a1, b1] of [[-iw, ih, iw, ih], [-iw, -ih, iw, -ih], [-iw, -ih, -iw, ih], [iw, -ih, iw, ih]]) wall(a0, b0, a1, b1, 0.001, S.inner);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'poster_frame', vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = 'poster_frame'; mesh.userData.noBake = true; return mesh;
}

/** Hall sides (-1 left, +1 right) whose wall has a track in front of it rather than a platform: where cross-track adverts go. */
export function trackWalls(info) {
  const hw = (info && info.hallHalfWidth) || [4.25, 4.25], out = [];
  for (const s of [-1, 1]) {
    const W = s < 0 ? hw[0] : hw[1];
    const platformAtWall = ((info && info.platforms) || []).some(([a, b]) => (s < 0 ? Math.min(a, b) <= -W + 0.5 : Math.max(a, b) >= W - 0.5));
    if (!platformAtWall) out.push(s);
  }
  return out;
}

/**
 * Fills the free wall intervals (sorted [z0, z1]) with frames, cycling through `pattern` (entries {kind, w}); a frame that
 * does not fit falls back to the narrowest kind before the interval is given up. Each interval's run is centred in it.
 * Returns [{kind, z0, z1}].
 */
export function planRow(free, pattern, gap) {
  const out = [], narrow = pattern.reduce((a, b) => (b.w < a.w ? b : a)); let k = 0;
  for (const [a, b] of free) {
    const run = []; let z = a;
    for (;;) {
      let it = pattern[k % pattern.length];
      if (z + it.w > b) { if (z + narrow.w > b) break; it = narrow; }
      run.push({ kind: it.kind, z0: z, z1: z + it.w }); z += it.w + gap; k++;
    }
    if (!run.length) continue;
    const shift = (b - run[run.length - 1].z1) / 2;
    for (const r of run) out.push({ kind: r.kind, z0: r.z0 + shift, z1: r.z1 + shift });
  }
  return out;
}

/** Complement of the merged `taken` intervals inside [lo, hi], keeping `margin` clear of each, dropping pieces under minW. */
export function freeIntervals(taken, lo, hi, margin, minW) {
  const out = []; let a = lo;
  for (const [s0, e0] of [...taken].sort((p, q) => p[0] - q[0])) { if (s0 - margin - a >= minW) out.push([a, s0 - margin]); a = Math.max(a, e0 + margin); }
  if (hi - a >= minW) out.push([a, hi]);
  return out;
}

/**
 * The wall's cross-section on one side, measured on the loaded shell from y0 upward: [{x, y, s}] with x = |wall x| and s
 * the arc length from y0. Stops where the vault leans more than `maxLean` from vertical (a poster would face the floor).
 */
export function wallProfile(tpl, side, y0, rise = 2.4, step = 0.08, maxLean = 0.9) {
  const pts = [];
  for (let y = y0; y <= y0 + rise + 1e-6; y += step) {
    const m = measureHallWalls(tpl, y); if (!m) break;
    const x = side < 0 ? -m.l : m.r, p = pts[pts.length - 1];
    if (p) { const dx = p.x - x, dy = y - p.y; if (Math.atan2(Math.abs(dx), dy) > maxLean) break; pts.push({ x, y, s: p.s + Math.hypot(dx, dy) }); }
    else pts.push({ x, y, s: 0 });
  }
  return pts;
}

/** How far up the profile the wall stays within `lean` radians of upright, and the least height a cross-track poster is cut down to for it */
export const POSTER_LEAN = 0.3, POSTER_MIN_H = 1.05;
export function uprightTo(pts, lean = POSTER_LEAN) {
  for (let i = 1; i < pts.length; i++) if (Math.atan2(Math.abs(pts[i - 1].x - pts[i].x), pts[i].y - pts[i - 1].y) > lean) return pts[i - 1].s;
  return pts[pts.length - 1].s;
}

/** Point on the profile at arc length s (below the profile: straight down from its foot; above: clamped). */
function profileAt(pts, s) {
  if (s <= 0) return { x: pts[0].x, y: pts[0].y + s };
  for (let i = 1; i < pts.length; i++) if (pts[i].s >= s) { const a = pts[i - 1], b = pts[i], t = (s - a.s) / (b.s - a.s || 1); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
  const l = pts[pts.length - 1]; return { x: l.x, y: l.y };
}

/**
 * Appends one sheet bent to the profile: z0..z1 along the hall, arc length s0..s1 up the wall, `inset` metres in from the
 * wall surface. uvRect = [u0, v0, u1, v1] (v0 = top edge, glTF convention); omit it for an untextured frame. Text reads
 * left-to-right for a viewer facing the wall.
 */
function addSheet(buf, pts, side, z0, z1, s0, s1, inset, uvRect) {
  const own = pts.map((p) => p.s).filter((s) => s > s0 + 0.01 && s < s1 - 0.01), cuts = uvRect ? PAPER_CUTS.slice(1, -1).map((t) => s0 + (s1 - s0) * t).filter((s) => own.every((o) => Math.abs(o - s) > 0.004)) : [];
  const ss = [s0, ...own.concat(cuts).sort((a, b) => a - b), s1], zs = uvRect ? PAPER_CUTS.map((t) => z0 + (z1 - z0) * t) : [z0, z1], n = zs.length, base = buf.pos.length / 3; if (uvRect) buf.seed = (buf.seed || 0) + 1;
  for (const s of ss) {
    const p = profileAt(pts, s);
    for (const z of zs) {
      buf.pos.push(side * (p.x - inset), p.y, z); lightAt(buf, z);
      if (uvRect) { const [u0, v0, u1, v1] = uvRect, fu = side > 0 ? (z - z0) / (z1 - z0) : (z1 - z) / (z1 - z0), fv = 1 - (s - s0) / (s1 - s0), t = paperAt(fu, fv, buf.seed + 40); buf.uv.push(u0 + (u1 - u0) * fu, v0 + (v1 - v0) * fv); buf.col.push(t.k, t.k, t.k); buf.tilt.push(t); }
      else buf.uv.push(0, 0);
    }
  }
  for (let r = 0; r < ss.length - 1; r++) for (let c = 0; c < n - 1; c++) { const a = base + r * n + c; buf.idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
}
/** the place on the hall's lightmap for the last point pushed: buf.lit = [z0, uv there, z1, uv there] on the wall behind the frame */
function lightAt(buf, z) { const L = buf.lit; if (!L) return; const t = (z - L[0]) / (L[2] - L[0]); buf.uv1.push(L[1][0] + (L[3][0] - L[1][0]) * t, L[1][1] + (L[3][1] - L[1][1]) * t); }

/** (y, z) -> where the wall on this side takes its baked light from, [u, v] on the hall's lightmap, or null. The new posters were not in the bake, and lit themselves at full: white sheets at 245 of 255 on a
 *  wall at 60, like windows, and in that glare the thin strokes of their lettering burnt away. They now hang in the light of the wall behind them, pools and all. */
function wallLight(tpl, side) {
  const shell = tpl.getObjectByName('hall_shell'), T = []; if (!shell) return () => null;
  shell.traverse((m) => { const g = m.isMesh && m.geometry, U = g && g.attributes.uv1; if (!U || !m.material || !/^(wall|dado|vault)_/.test(m.material.name || '')) return; const P = g.attributes.position, I = g.index, n = I ? I.count : P.count, e = m.matrixWorld.elements;
    for (let t = 0; t + 2 < n; t += 3) { const v = [0, 1, 2].map((k) => { const i = I ? I.getX(t + k) : t + k, x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], U.getX(i), U.getY(i)]; }); if (v.every((p) => p[0] * side > 1)) T.push(v); } });
  return (y, z) => { let best = null, bx = 0;
    for (const [a, b, c] of T) { const d1y = b[1] - a[1], d1z = b[2] - a[2], d2y = c[1] - a[1], d2z = c[2] - a[2], det = d1y * d2z - d2y * d1z; if (Math.abs(det) < 1e-9) continue; const ry = y - a[1], rz = z - a[2], s = (ry * d2z - d2y * rz) / det, u = (d1y * rz - ry * d1z) / det; if (s < -1e-6 || u < -1e-6 || s + u > 1 + 1e-6) continue;
      const x = Math.abs(a[0] + s * (b[0] - a[0]) + u * (c[0] - a[0])); if (x > bx) { bx = x; best = [a[3] + s * (b[3] - a[3]) + u * (c[3] - a[3]), a[4] + s * (b[4] - a[4]) + u * (c[4] - a[4])]; } }
    return best; };
}

/** A rail bent to the profile like addSheet: its face `i1` in from the wall and its sides back to `i0`, so it stands out of the wall in depth */
function addRail(buf, pts, side, z0, z1, s0, s1, i0, i1) {
  addSheet(buf, pts, side, z0, z1, s0, s1, i1);
  const ss = [s0, ...pts.map((p) => p.s).filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1];
  const P = (s, ins, z) => { const p = profileAt(pts, s); buf.pos.push(side * (p.x - ins), p.y, z); buf.uv.push(0, 0); lightAt(buf, z); };
  for (const z of [z0, z1]) { const base = buf.pos.length / 3; for (const s of ss) { P(s, i0, z); P(s, i1, z); }
    for (let r = 0; r < ss.length - 1; r++) { const a = base + r * 2; buf.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  for (const s of [s0, s1]) { const base = buf.pos.length / 3; P(s, i0, z0); P(s, i1, z0); P(s, i1, z1); P(s, i0, z1); buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
}

/** UV rectangle [u0, v0, u1, v1] of an atlas cell, inside its gutter (v0 = top edge) */
export const cellRect = (cell) => { const w = 1 / ADVERT_GRID, u0 = (cell % ADVERT_GRID) * w + CELL_INSET, v0 = Math.floor(cell / ADVERT_GRID) * w + CELL_INSET; return [u0, v0, u0 + w - 2 * CELL_INSET, v0 + w - 2 * CELL_INSET]; };

/** Removes the triangles of the given vertex groups from an indexed geometry. */
function dropQuads(THREE, geo, groups) {
  if (!groups.length || !geo.index) return;
  const gone = new Set(groups.flat()), idx = geo.index, keep = [];
  for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!gone.has(a)) keep.push(a, b, c); }
  geo.setIndex(new THREE.BufferAttribute(geo.attributes.position.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
}

/** the little light of its own a cross-track poster keeps, over the wall's: it has the platform's lamps square on, which the wall's bake, lit from above, does not show */
export const TRACK_GLOW = 0.22;
export const INFO_GAPS = [-7, 7], INFO_GAP_W = 3.0, ROW_HALF = 20.5;

/**
 * Cross-track adverts for a loaded hall template (in place, once). Drops the baked portrait quads standing on a track wall
 * or over a mural, then builds the new frames under 'hall_signs' so the info-panel placement sees them as taken wall.
 * atlases = { portrait, landscape } (either may be null). Returns { walls, frames, dropped }.
 */
export function trackWallAdverts(THREE, tpl, info, atlases, stationId) {
  const res = { walls: 0, frames: 0, dropped: 0 };
  if (!tpl || !info || !atlases || tpl.userData.trackAdverts) return res; tpl.userData.trackAdverts = true;
  const signs = tpl.getObjectByName('hall_signs'), wallX = tpl.userData.wallX; if (!signs || !wallX) return res;
  tpl.updateMatrixWorld(true);
  const sides = trackWalls(info), zone = hallPosterZone(info), coved = !!info.coved;
  // 1. baked portrait quads: drop those on a track wall, and those overlapping a mural on a platform wall (ALM-BUG-FLU-00010)
  const art = { [-1]: hallWallClutter(tpl, -1, -wallX.l, zone.y0, zone.y1, 0.35, ['hall_art']), [1]: hallWallClutter(tpl, 1, wallX.r, zone.y0, zone.y1, 0.35, ['hall_art']) };
  const up = [];   // up: the portraits left hanging in the hall
  signs.traverse((m) => {
    if (!m.isMesh || !m.material || m.material.name !== 'advert_atlas') return;
    const pos = m.geometry.attributes.position, e = m.matrixWorld.elements, drop = [];
    for (const vs of quadGroups(m.geometry)) {
      let x = 0, z0 = 1e9, z1 = -1e9; for (const i of vs) { const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), wx = e[0] * px + e[4] * py + e[8] * pz + e[12], wz = e[2] * px + e[6] * py + e[10] * pz + e[14]; x += wx; z0 = Math.min(z0, wz); z1 = Math.max(z1, wz); }
      const side = x < 0 ? -1 : 1;
      if (sides.includes(side) || art[side].some(([a, b]) => z0 < b && z1 > a)) drop.push(vs); else if (m.geometry.attributes.uv) up.push({ cell: cellOf(m.geometry.attributes.uv, vs), z: (z0 + z1) / 2 });
    }
    dropQuads(THREE, m.geometry, drop); res.dropped += drop.length;
  });
  if (!sides.length) return res;
  // 2. the new frames
  const pMap = atlases.portrait, lMap = atlases.landscape; if (!pMap && !lMap) return res;
  const pOrder = advertOrder(stationId + '/track'), lOrder = advertOrder(stationId + '/land', LAND_POSTERS), lUp = [];
  const buf = () => ({ pos: [], uv: [], idx: [], uv1: [], col: [], tilt: [], lit: null }), B = { portrait: buf(), landscape: buf(), frame: buf() };
  for (const side of sides) {
    const pts = wallProfile(tpl, side, zone.y0); if (pts.length < 3) continue; const light = wallLight(tpl, side);
    /* no higher than the wall stands near upright: bent on over the vault's shoulder, the top of a sheet lay almost edge-on to the eye, and across the track its headline was a squashed strip
       under a crease ("the far posters lose their headlines at the curved top" - blind review r149) */
    const avail = Math.min(pts[pts.length - 1].s - 0.06, Math.max(POSTER_MIN_H, uprightTo(pts) - 0.05));
    const hp = Math.min(1.5, avail), hl = Math.min(coved ? 1.75 : 1.5, avail);
    const pattern = coved || !pMap ? [{ kind: 'landscape', w: hl * 1.5 }] : !lMap ? [{ kind: 'portrait', w: hp * 2 / 3 }]
      : [{ kind: 'portrait', w: hp * 2 / 3 }, { kind: 'portrait', w: hp * 2 / 3 }, { kind: 'portrait', w: hp * 2 / 3 }, { kind: 'landscape', w: hl * 1.5 }];
    if (coved && !lMap) continue;
    const taken = [...hallWallClutter(tpl, side, side < 0 ? -wallX.l : wallX.r, zone.y0 - 0.02, zone.y0 + Math.max(hp, hl) + 0.02), ...INFO_GAPS.map((z) => [z - INFO_GAP_W / 2, z + INFO_GAP_W / 2])];
    const row = planRow(freeIntervals(taken, -ROW_HALF, ROW_HALF, 0.25, Math.min(...pattern.map((p) => p.w))), pattern, coved ? 1.0 : 0.3);
    for (const f of row) {
      const land = f.kind === 'landscape', h = land ? hl : hp;
      const zm = (f.z0 + f.z1) / 2, cell = land ? pickCell(lOrder, lUp, zm) : pickCell(pOrder, up, zm);
      { const y = profileAt(pts, h * 0.5).y, a = light(y, f.z0), b = light(y, f.z1), L = a && b ? [f.z0, a, f.z1, b] : null; B[f.kind].lit = B.frame.lit = L; if (!L) B.unlit = true; }
      addSheet(B[f.kind], pts, side, f.z0, f.z1, 0, h, 0.02, cellRect(cell));
      /* a frame of four rails 4.5 cm wide standing 2.5 cm proud of the paper. A flat metal sheet behind the poster reflected the dark hall and vanished
         into the wall: "the posters have no frame depth" (blind reviews r236) */
      { const fw = 0.045, i0 = 0.004, i1 = 0.045;
        addRail(B.frame, pts, side, f.z0 - fw, f.z0 + 0.006, -fw, h + fw, i0, i1); addRail(B.frame, pts, side, f.z1 - 0.006, f.z1 + fw, -fw, h + fw, i0, i1);
        addRail(B.frame, pts, side, f.z0, f.z1, -fw, 0.006, i0, i1); addRail(B.frame, pts, side, f.z0, f.z1, h - 0.006, h + fw, i0, i1); }
      res.frames++;
    }
    res.walls++;
  }
  // 3. meshes, in hall_signs' own frame
  const inv = new THREE.Matrix4().copy(signs.matrixWorld).invert();
  const glow = (map) => new THREE.MeshStandardMaterial({ name: 'advert_track', map, color: new THREE.Color().setScalar(ADVERT_PAPER), emissive: 0xffffff, emissiveMap: map, emissiveIntensity: TRACK_GLOW, roughness: 0.35, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  const mats = { portrait: pMap && glow(pMap), landscape: lMap && glow(lMap), frame: new THREE.MeshStandardMaterial({ name: 'advert_frame', color: 0xb4b8be, metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide }) };
  for (const k of ['frame', 'portrait', 'landscape']) {
    const b = B[k]; if (!b.idx.length || !mats[k]) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setIndex(b.idx);
    if (b.uv1.length === b.uv.length && !B.unlit) g.setAttribute('uv1', new THREE.Float32BufferAttribute(b.uv1, 2)); if (b.col.length === b.pos.length) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.applyMatrix4(inv); g.computeVertexNormals(); if (b.tilt.length * 3 === b.pos.length) { const N = g.attributes.normal; b.tilt.forEach((t, i) => N.setXYZ(i, ...tilted([N.getX(i), N.getY(i), N.getZ(i)], t))); }
    const mesh = new THREE.Mesh(g, mats[k]); mesh.name = 'track_adverts_' + k; mesh.receiveShadow = true; signs.add(mesh);
  }
  return res;
}
