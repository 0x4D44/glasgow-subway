import { paintMural } from './murals.js';
// Per-station halls (models/station_<id>.glb, A3) - layout maths, loading, and light/portal extraction.
// Hall frame: origin = hall centre on the centre line at rail-head level, tracks along Z at x = trackX[0], trackX[1]
// (outer circle uses the +x track, inner the -x track), platforms z in [-22.5, 22.5], hall shell z in [-27, 27],
// end_walls to z = +-30 (3 m bore stubs).
export const HALL_HALF = 27, HALL_FULL = 33.15, PLAT_HALF = 22.5;

/**
 * Chooses how to orient the hall for a line so the platform side matches the data (S: +1 right of travel).
 * Local frame: x_l right of travel with own track at 0, z_l = -u (travel = -z_l). Hall -> local: x_l = sigma*(x_h - ownX),
 * z_l = sigma*z_h; sigma = -1 means the hall is rotated 180 degrees about Y.
 */
export function layoutFor(info, line, Sdata) {
  const [tl, tr] = info.trackX;
  const ownX = line === 'inner' ? tl : tr, otherX = line === 'inner' ? tr : tl;
  const opts = [];
  for (const flip of [false, true]) {
    const sg = flip ? -1 : 1, loc = (x) => sg * (x - ownX);
    const plats = info.platforms.map(([a, b]) => ({ x0: Math.min(loc(a), loc(b)), x1: Math.max(loc(a), loc(b)) }));
    const adj = [];
    for (const p of plats) {
      if (p.x0 > 1.0 && p.x0 < 1.6) adj.push({ ...p, S: 1, edge: p.x0, far: p.x1 });
      else if (p.x1 < -1.0 && p.x1 > -1.6) adj.push({ ...p, S: -1, edge: p.x1, far: p.x0 });
    }
    opts.push({ flip, sg, plats, adj });
  }
  let pick = opts.find((o) => o.adj.some((a) => a.S === Sdata)) || opts.find((o) => o.adj.length) || opts[0];
  const a = pick.adj.find((x) => x.S === Sdata) || pick.adj[0] || { S: Sdata, edge: Sdata * 1.25, far: Sdata * 4.5, x0: 1.25, x1: 4.5 };
  const sg = pick.sg;
  return {
    flip: pick.flip, sg, ownX, S: a.S, xe: a.edge, xo: a.far, platLocal: pick.plats, adj: a,
    otherTrackX: sg * (otherX - ownX), island: info.type === 'island' || info.type === 'split',
    toLocal: (hx, hz) => [sg * (hx - ownX), sg * hz],
  };
}

export async function loadGLB(THREE, GLTFLoader, url) {
  const g = await new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));
  g.scene.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.map) m.map.anisotropy = 16; });   // (clamped to the device's maximum) the frieze lettering and the signs seen along the wall smeared to mush at a grazing angle without it (blind reviews r137 - r138)
  return g.scene;
}

/** Frees GPU resources of a loaded template (geometries, materials, textures). */
export function disposeTemplate(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap', 'lightMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } }
  });
}

/** light colour / crowd density hints derived from data/station_looks.json */
export function lookHints(look) {
  const h = { light: 0xffe3b0, crowd: 1 };
  if (!look) return h;
  const l = (look.lighting || '').toLowerCase();
  if (/led|downlight|fluorescent/.test(l)) h.light = 0xf2f6ff;
  if (/warm|tungsten|incandescent/.test(l)) h.light = 0xffd9a0;
  const f = ((look.features || []).join(' ') + ' ' + (look.platform && look.platform.note || '')).toLowerCase();
  if (/congested|busy|crowd|interchange|university|stadium/.test(f)) h.crowd = 1.5;
  if (/quiet|small|compact/.test(f)) h.crowd = 0.7;
  return h;
}

/**
 * Wall furniture layout fix (applied once to a loaded hall template, in place; the GLB is pre-built).
 * Name bands sat at 1.9-2.4 m (coved halls 1.45-1.95 m) and the wall posters at ~1.05-2.35 m, so they overlapped. The vertical wall only
 * reaches 2.9 m (coved: 2.3 m, then the vault curves away), so there is no room ABOVE the band: drop the name band onto the dado and
 * stand the posters on top of it, shrunk to fit the free wall (aspect kept).
 * Returns the free-wall rectangle {y0, y1} (hall y, platform = 0.695) that wall panels may use.
 */
/** Vertex-index lists of the geometry's connected pieces (each wall poster is its own quad inside one merged mesh). */
export function quadGroups(geo) {
  const idx = geo.index, n = geo.attributes.position.count, parent = new Int32Array(n).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const tri = idx ? idx.count / 3 : n / 3;
  for (let t = 0; t < tri; t++) { const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2; parent[find(b)] = find(a); parent[find(c)] = find(a); }
  const groups = new Map(); for (let i = 0; i < n; i++) { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(i); }
  return [...groups.values()];
}
export const MURAL_LIFT = 0.008;   // m
export function hallPosterZone(info) { return info && info.coved ? { y0: 1.35, y1: 2.25 } : { y0: 1.55, y1: 2.75 }; }
/** The name band, redrawn at 4x the baked texture (1024 x 128, two names): close to the wall the letters were a soft blur (blind reviews r137 - r138, "smeared").
 *  Same layout as tools/assets_tex.py band_img: the baked colour behind, white rules top and bottom, the name twice, each fitted to 86% of its half. */
/* sx: the horizontal squeeze that undoes the band's stretch. A half of this canvas is 4:1, but a 36 m x 0.5 m band showing six names lays each
   half over 6 m, 12:1, and the letters came out three times their width (blind review r153: "frieze lettering stretches badly", KELVINBRIDGE) */
function bandCanvas(name, img, sx = 1) {
  const W = 4096, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (!g) return null;
  let bg = 'rgb(59,64,72)'; try { const t = document.createElement('canvas'); t.width = t.height = 4; const tg = t.getContext('2d'); tg.drawImage(img, 4, (img.height || 128) * 0.3, 4, 4, 0, 0, 4, 4); const d = tg.getImageData(1, 1, 1, 1).data; bg = `rgb(${d[0]},${d[1]},${d[2]})`; } catch (e) { /* keep the default */ }
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(0, 0, W, 24); g.fillRect(0, H - 24, W, 24);
  const txt = name.toUpperCase(); let fs = Math.round(H * 0.62); g.font = `bold ${fs}px "Helvetica Neue", Arial, "Liberation Sans", sans-serif`;
  const tw = g.measureText(txt).width * sx, fit = (W / 2) * 0.86; if (tw > fit) { fs = Math.floor(fs * fit / tw); g.font = `bold ${fs}px "Helvetica Neue", Arial, "Liberation Sans", sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.scale(sx, 1); for (let k = 0; k < 2; k++) g.fillText(txt, W * (k + 0.5) / 2 / sx, H / 2 + fs * 0.04); g.restore();
  return c;
}
/* the name band ran to the end of its wall and stopped, its white edging open like a cut ribbon (review r138): the edging is turned down each end, 40 mm wide and 3 mm proud.
   g: one upright quad of 4 points; the ends are drawn from the picture's own white line, with the light the wall has there */
function bandEnds(g) {
  const P = g.attributes.position, I = g.index; if (P.count !== 4 || !I || g.userData.ends || !g.attributes.uv) return; g.userData.ends = true; g.computeBoundingBox(); const b = g.boundingBox, ax = b.max.z - b.min.z > b.max.x - b.min.x ? 'z' : 'x', L = b.max[ax] - b.min[ax]; if (L < 1) return;
  const at = (hi, up) => { for (let i = 0; i < 4; i++) { const u = ax === 'z' ? P.getZ(i) : P.getX(i); if ((u > (b.min[ax] + b.max[ax]) / 2) === hi && (P.getY(i) > (b.min.y + b.max.y) / 2) === up) return i; } return -1; };
  const c = [at(false, false), at(true, false), at(true, true), at(false, true)]; if (c.includes(-1)) return; const f = 0.04 / L, out = {}; const names = Object.keys(g.attributes); for (const k of names) out[k] = Array.from({ length: 4 * g.attributes[k].itemSize }, (_, i) => g.attributes[k].getComponent(Math.floor(i / g.attributes[k].itemSize), i % g.attributes[k].itemSize));
  const idx = Array.from(I.array), side = (i, j, k) => { const v = (q) => [P.getX(q), P.getY(q), P.getZ(q)], [p, q, r] = [v(i), v(j), v(k)], d = [0, 1, 2].map((m) => q[m] - p[m]), e = [0, 1, 2].map((m) => r[m] - p[m]); return Math.sign(ax === 'z' ? d[1] * e[2] - d[2] * e[1] : d[0] * e[1] - d[1] * e[0]); }, fwd = side(idx[0], idx[1], idx[2]) === side(c[0], c[1], c[2]);   /* (wound the way the band is) */
  const uv = g.attributes.uv, vTop = uv.getY(c[3]), vBot = uv.getY(c[0]);
  for (const s of [0, 1]) { const base = out.position.length / 3; for (const [e, up] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const t = s ? 1 - f * (1 - e) : f * e, lo = up ? c[3] : c[0], hi = up ? c[2] : c[1];
      for (const k of names) { const A = g.attributes[k]; for (let q = 0; q < A.itemSize; q++) { let v = A.getComponent(lo, q) * (1 - t) + A.getComponent(hi, q) * t; if (k === 'position' && q === (ax === 'z' ? 0 : 2)) v -= Math.sign(v) * 0.003;   /* (toward the middle of the hall: the band's normals and its winding both point into the wall) */  if (k === 'uv') v = q ? vTop + (vBot - vTop) * 0.02 : uv.getX(lo); out[k].push(v); } } }
    idx.push(...(fwd ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => base + i)); }
  for (const k of names) g.setAttribute(k, new g.attributes[k].constructor(new Float32Array(out[k]), g.attributes[k].itemSize)); g.setIndex(idx);
}
/* the platform route strips: the baked 1024 x 128 diagram, thin-lined with 9 px names, read at platform distance as "a blank, washed-out white
   smear" (blind review r146). Redrawn at 2048 x 256 into the hall's own texture (same layout, so the panel's UVs hold): a heavy line, the
   names large and alternating above and below it, and this station picked out - the stop ringed in orange, its name on an orange tab */
function hallRouteMap(tpl, here) {
  if (typeof document === 'undefined') return; let map = null;
  tpl.traverse((m) => { if (!map && m.isMesh && m.material && m.material.name === 'route_map_panel' && m.material.map) map = m.material.map; });
  if (!map) return;
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (!g) return;
  const orange = 'rgb(232,102,26)', navy = 'rgb(24,44,110)', F = (px) => `bold ${px}px Inter, "DejaVu Sans", Arial, sans-serif`;
  const names = ['Govan', 'Ibrox', 'Cessnock', 'Kinning Park', 'Shields Rd', 'West St', 'Bridge St', 'St Enoch', 'Buchanan St', 'Cowcaddens', "St George's X", 'Kelvinbridge', 'Hillhead', 'Kelvinhall', 'Partick'];
  const key = (t) => String(t || '').toLowerCase().replace(/street/g, 'st').replace(/road/g, 'rd').replace(/cross/g, 'x').replace(/[^a-z]/g, '');
  const hi = names.findIndex((nm) => key(nm) === key(here));
  g.fillStyle = 'rgb(246,244,238)'; g.fillRect(0, 0, W, H); g.fillStyle = navy; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10);
  const x0 = 80, x1 = W - 80, Y = 128; g.fillStyle = orange; g.fillRect(x0 - 30, Y - 9, x1 - x0 + 60, 18);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  names.forEach((nm, i) => { const x = x0 + (x1 - x0) * i / (names.length - 1), up = i % 2 === 0, me = i === hi;
    g.beginPath(); g.arc(x, Y, me ? 19 : 13, 0, Math.PI * 2); g.fillStyle = me ? orange : '#fff'; g.fill(); g.lineWidth = me ? 7 : 6; g.strokeStyle = navy; g.stroke();
    g.font = F(me ? 30 : 27); const ty = up ? Y - 62 : Y + 64, tw = g.measureText(nm).width;
    if (me) { g.fillStyle = orange; g.fillRect(x - tw / 2 - 10, ty - 22, tw + 20, 44); g.fillStyle = '#fff'; } else g.fillStyle = navy;
    g.fillText(nm, x, ty); });
  map.image = c; map.anisotropy = Math.max(map.anisotropy || 1, 8); map.needsUpdate = true;
}

/* the hanging station name boards, 3 m wide over the middle of the platform, ran into the curve of the vault: one corner and half the roundel were inside the ceiling (blind reviews r265, all three).
   Each board, with its orange back and the rod it hangs by, is drawn in to 2.4 m and let down until both top corners clear the ceiling by 6 cm */
function clearNameBoards(tpl, info) {
  if (!info || info.ceilingY == null) return; const B = [];
  tpl.traverse((m) => { if (!m.isMesh || !m.material || !/^board_/.test(m.material.name || '')) return; const P = m.geometry.attributes.position;
    for (const vs of quadGroups(m.geometry)) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z = 0; for (const i of vs) { x0 = Math.min(x0, P.getX(i)); x1 = Math.max(x1, P.getX(i)); y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); z += P.getZ(i) / vs.length; }
      if (x1 - x0 < 2 || y0 < 2.5 || B.some((b) => Math.abs(b.x0 - x0) < 0.05 && Math.abs(b.z - z) < 0.2)) continue; B.push({ x0, x1, y0, y1, z }); } });
  /* the OUTER / INNER plates at the platform ends hung just where the way-out sign behind them starts: 15 cm higher, as far as the ceiling lets them */
  tpl.traverse((m) => { const mn = m.isMesh && m.material && m.material.name || ''; if (!/^(dirsign_|steel_dark$)/.test(mn)) return; const P = m.geometry.attributes.position; let any = false;
    for (const vs of quadGroups(m.geometry)) { if (!vs.every((i) => Math.abs(Math.abs(P.getZ(i)) - 19) < 0.1 && P.getY(i) > 2.7)) continue; const x = P.getX(vs[0]), c = B.map((b) => (b.x0 + b.x1) / 2).sort((p, q) => Math.abs(p - x) - Math.abs(q - x))[0];
      const up = Math.max(0, Math.min(0.15, Math.min(ceilingAtHallX(info, c - 0.9), ceilingAtHallX(info, c + 0.9)) - 3.4)); if (!up) continue; for (const i of vs) P.setY(i, P.getY(i) + up); any = true; }
    if (any) { P.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); } });
  const K = 0.8; for (const b of B) { b.cx = (b.x0 + b.x1) / 2; const hw = (b.x1 - b.x0) / 2 * K, c = Math.min(ceilingAtHallX(info, b.cx - hw), ceilingAtHallX(info, b.cx + hw)); b.top = Math.min(b.y1, Math.max(c - 0.06, 2.75 + (b.y1 - b.y0) * K)); }
  if (!B.length) return;
  tpl.traverse((m) => { const mn = m.isMesh && m.material && m.material.name || ''; if (!/^(board_|sign_orange$|steel_dark$)/.test(mn)) return; const P = m.geometry.attributes.position; let any = false;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = B.find((q) => Math.abs(q.z - z) < 0.12 && x > q.x0 - 0.02 && x < q.x1 + 0.02 && y > q.y0 - 0.02); if (!b) continue;
      if (mn === 'steel_dark') { if (Math.abs(x - b.cx) < 0.05 && Math.abs(y - b.y1) < 0.02) { P.setY(i, b.top); any = true; } continue; }
      if (y > b.y1 + 0.02) continue; P.setXYZ(i, b.cx + (x - b.cx) * K, b.top - (b.y1 - y) * K, z); any = true; }
    if (any) { P.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); } });
}
/** The halls' arched ceilings were built as flat strips 5 - 6 degrees wide, and against the walls, where the ellipse turns hardest, every panel joint kinked at each one ("faceted ceiling curve" -
 *  blind reviews r265, r266). Each strip between two points of the arch is cut into CUTS along the true curve, the texture and lightmap coordinates shared out along it, with the curve's own normals;
 *  the sliver this opens over the end walls' tops (drawn to the old chords) is closed at each end. Strips that are not on the arch (the flat soffit, the walls below the spring) stay as they are. */
export function roundCeiling(geo, info) {
  if (!info || info.ceilingY == null) return 0; geo.computeBoundingBox(); const bb = geo.boundingBox, top = info.ceilingY;
  return roundArch(geo, (x) => { const c = info.coved ? { cx: x < 0 ? -1.6 : 1.6, a: (x < 0 ? -bb.min.x : bb.max.x) - 1.6, y0: 2.3 } : { cx: (bb.min.x + bb.max.x) / 2, a: (bb.max.x - bb.min.x) / 2, y0: 2.9 }; c.b = top - c.y0; return c; });
}
/** the cutting itself, for any geometry of strips along z whose ends lie on the ellipse arch(x) = { cx, y0, a, b } gives for a strip at x (the saloon's dome too: trainview.js) */
export function roundArch(geo, arch, CUTS = 5) {
  const P = geo.attributes.position, I = geo.index; if (!P || !I || Object.values(geo.attributes).some((A) => A.isInterleavedBufferAttribute)) return 0;
  const names = Object.keys(geo.attributes), out = {}; for (const nm of names) out[nm] = []; const idx = []; let nv = 0, cut = 0;
  const get = (nm, i) => { const A = geo.attributes[nm]; return Array.from({ length: A.itemSize }, (_, c) => A.getComponent(i, c)); }, mix = (a, b, t) => a.map((v, c) => v + (b[c] - v) * t);
  const add = (vals) => { for (const nm of names) out[nm].push(...vals[nm]); return nv++; };
  for (let t = 0; t + 5 < I.count; t += 6) { const six = [0, 1, 2, 3, 4, 5].map((k) => I.getX(t + k)), four = [...new Set(six)]; const keep = () => { const mp = new Map(four.map((i) => [i, add(Object.fromEntries(names.map((nm) => [nm, get(nm, i)])))])); for (const i of six) idx.push(mp.get(i)); };
    if (four.length !== 4) { keep(); continue; } const zs = four.map((i) => P.getZ(i)), zm = (Math.min(...zs) + Math.max(...zs)) / 2, near = four.filter((i) => P.getZ(i) < zm), far = four.filter((i) => P.getZ(i) >= zm); if (near.length !== 2 || far.length !== 2) { keep(); continue; }
    const xm = (P.getX(near[0]) + P.getX(near[1])) / 2, E = arch(xm), ang = (i) => { const ex = (P.getX(i) - E.cx) / E.a, ey = (P.getY(i) - E.y0) / E.b; if (Math.abs(Math.hypot(ex, ey) - 1) >= (E.tol || 0.02)) return null; const q = Math.atan2(ey, ex); return q < -1 ? q + 2 * Math.PI : q; };   /* (the left spring, a hair under the axis, comes out as -pi) */
    near.sort((a, b) => P.getX(a) - P.getX(b)); far.sort((a, b) => P.getX(a) - P.getX(b)); const a0 = ang(near[0]), a1 = ang(near[1]); if (a0 == null || a1 == null || Math.abs(a1 - a0) < 0.01 || Math.abs(a1 - a0) > 0.6) { keep(); continue; }
    /* which way round the strip's own triangles face, so the new ones face the same way */
    const w = (p, q, u) => (P.getX(q) - P.getX(p)) * (P.getZ(u) - P.getZ(p)) - (P.getZ(q) - P.getZ(p)) * (P.getX(u) - P.getX(p)), flip = w(six[0], six[1], six[2]) > 0 !== w(near[0], near[1], far[1]) > 0; cut++;
    const row = [near, far].map(([i, j]) => Array.from({ length: CUTS + 1 }, (_, k) => { const f = k / CUTS, th = a0 + (a1 - a0) * f, V = {}; for (const nm of names) V[nm] = mix(get(nm, i), get(nm, j), f); V.position = [E.cx + E.a * Math.cos(th), E.y0 + E.b * Math.sin(th), P.getZ(i)];
      if (V.normal) { const nx = Math.cos(th) / E.a, ny = Math.sin(th) / E.b, l = Math.hypot(nx, ny) * (nx * V.normal[0] + ny * V.normal[1] < 0 ? -1 : 1); V.normal = [nx / l, ny / l, 0]; } return add(V); }));
    for (let k = 0; k < CUTS; k++) { const [a, b, c, d] = [row[0][k], row[0][k + 1], row[1][k + 1], row[1][k]]; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); }
    for (const R of row) for (let k = 1; k < CUTS; k++) idx.push(R[0], R[k], R[k + 1], R[0], R[k + 1], R[k]); }
  if (!cut) return 0; for (const nm of names) { const A = geo.attributes[nm]; geo.setAttribute(nm, new A.constructor(new Float32Array(out[nm]), A.itemSize)); }
  geo.setIndex(idx); geo.computeBoundingBox(); geo.computeBoundingSphere(); return cut;
}
const imgName = (t) => (t.name || '') + ((t.image && t.image.name) || '') + ((t.userData && t.userData.mimeType) || '');
export function fixHallSigns(tpl, info) {
  if (!tpl || tpl.userData.signsFixed) return; tpl.userData.signsFixed = true; try { clearNameBoards(tpl, info); } catch (e) { console.warn('[sim] name boards', e && e.message); }
  try { hallRouteMap(tpl, info && info.name); } catch (e) {}
  try { pitFaces(tpl); } catch (e) { console.warn('[sim] platform fronts', e && e.message); }
  const coved = !!(info && info.coved), dy = coved ? -0.7 : -0.95, zone = hallPosterZone(info), H = zone.y1 - zone.y0;
  tpl.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.material) return;
    const mn = m.material.name || '', pos = m.geometry.attributes.position; if (!pos) return;
    if (/^(vault|soffit|ceiling)_/.test(mn) && m.geometry.attributes.normal) { smoothNormals(m.geometry, 0.8); try { roundCeiling(m.geometry, info); } catch (e) { console.warn('[sim] ceiling', e && e.message); } }
    /* Hillhead's and Buchanan Street's walls changed from square tiles to brick bond 2.45 m up, through the middle of a row (blind reviews r265, r266: "tile size changes at a seam"): one tile from floor to ceiling */
    if (/^wall_/.test(mn) && m.material.map && /brick/.test(imgName(m.material.map))) { let dm = null; tpl.traverse((q) => { if (q.isMesh && q.material && q.material.name === 'dado_' + mn.slice(5) && q.material.map) dm = q.material.map; }); if (dm && !/brick/.test(imgName(dm))) { m.material.map = dm; m.material.needsUpdate = true; } }
    if (/^vault_/.test(mn) && m.material.map && !m.material.map.userData.painted && typeof document !== 'undefined') {   // the baked enamel was one perfectly uniform panel, repeated: the vault read as bare grey ribs (graphics review r54: "no tile or material").
      // Repaint it as 4 panels by 3 sheets (2.6 m round the arc x 4 m along): each sheet its own tone, joints both ways, fixings at the corners, faint weathering.
      const mp = m.material.map; mp.image = enamelPanels(); mp.userData.painted = true; mp.wrapS = mp.wrapT = 1000; mp.repeat.set(0.25, 0.25); mp.needsUpdate = true; }   // the vault was built as flat facets: each lit as its own band (graphics review r15: "flat-shaded facet bands")
    if (/^bandmat_/.test(mn)) { for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + dy); pos.needsUpdate = true;
      // the band carries the name twice per texture width (gaps at u = 0 and 0.5): stretch its u to a whole number of names, so it never ends on half a letter (graphics review r13: "a white block on the St Enoch frieze")
      let sx = 1; const uv = m.geometry.attributes.uv; if (uv) { let u0 = Infinity, u1 = -Infinity; for (let i = 0; i < uv.count; i++) { u0 = Math.min(u0, uv.getX(i)); u1 = Math.max(u1, uv.getX(i)); }
        const span = u1 - u0; if (span > 0.05) { const ns = Math.max(0.5, Math.round(span / 0.5) * 0.5); for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) - u0) * ns / span); uv.needsUpdate = true;
          const mp = m.material.map; if (mp && ns > 1 && mp.wrapS !== 1000) { mp.wrapS = 1000; mp.needsUpdate = true; }
          m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox, L = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), hb = bb.max.y - bb.min.y;
          if (hb > 0.05 && L > 0.5) sx = Math.min(1.5, Math.max(0.15, 4 / ((L / (ns * 2)) / hb))); } }   /* (a half holds one name: L / (ns * 2) metres of it per name) */
      bandEnds(m.geometry);
      { const mp = m.material.map; if (mp && !mp.userData.painted && info && info.name && typeof document !== 'undefined') { const c = bandCanvas(info.name, mp.image, sx); if (c) { mp.image = c; mp.userData.painted = true; mp.anisotropy = 16; mp.needsUpdate = true; } } } }   /* (1000: THREE.RepeatWrapping) */
    else if (/^art_/.test(mn)) {   // the mural was built in the very plane of its own backing plate's face (and 2 mm off the name band): it flickered through both.
      // Stand it 8 mm clear of the plate, towards the middle of the hall, and let it win any tie in depth that is left.
      let cx = 0; for (let i = 0; i < pos.count; i++) cx += pos.getX(i); const s = Math.sign(cx) || 1;
      for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) - s * MURAL_LIFT); pos.needsUpdate = true;
      m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -8; m.material.needsUpdate = true;
      { const mp = m.material.map, sid = mn.slice(4), kind = ['partick', 'govan', 'kelvinhall'].includes(sid) ? sid : 'hillhead';   // repaint it (murals.js); the baked picture stays if there is no canvas
        if (mp && !mp.userData.painted) { const c = paintMural(kind); if (c) { mp.image = c; mp.userData.painted = true; mp.needsUpdate = true; } } }
    }
    else if (/^(stencil_|tactile_|livery_white)/.test(mn)) {   // painted on, or laid on: the DANGER / LIVE RAIL stencil and the tactile strip lie in the faces they are
      // painted on, and the platform screen doors' white sill (Ibrox, Govan, Partick: material livery_white) lies in the floor, the edge and the tactile strip -
      // 208 + 208 + 192 coplanar overlapping triangles at Ibrox. They flickered through each other as the camera panned (user report, Ibrox). The paint and the sill win.
      if (mn === 'stencil_danger' && m.material.map && !m.material.map.userData.painted && typeof document !== 'undefined') { const mp = m.material.map; mp.image = dangerStencil(); mp.userData.painted = true; mp.needsUpdate = true; }   /* (the baked stencil printed a literal '4' for the bolt: 'DANGER 4 LIVE RAIL 4' - graphics review r10) */
      m.material.polygonOffset = true; const lv = /^livery/.test(mn); m.material.polygonOffsetFactor = lv ? -4 : -2; m.material.polygonOffsetUnits = lv ? -16 : -8; /* (the sill over the tactile strip it overlaps) */ m.material.needsUpdate = true;
    }
    else if (mn === 'advert_atlas') {   // each poster is a separate quad: find them as connected vertex groups, stand each one in the poster zone
      for (const vs of quadGroups(m.geometry)) {
        let y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const i of vs) { const y = pos.getY(i), z = pos.getZ(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        // the quad runs along the hall (z) and up the wall (y); the long hall axis here is z
        const h = y1 - y0; if (h < 0.5) continue; const k = Math.min(1, H / h), zc = (z0 + z1) / 2;
        for (const i of vs) { pos.setY(i, zone.y0 + (pos.getY(i) - y0) * k); pos.setZ(i, zc + (pos.getZ(i) - zc) * k); }
      }
      pos.needsUpdate = true;
    }
    else return;
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
  });
}

/**
 * Where the hall's side walls really are (hall-frame x), measured on the loaded shell. info.hallHalfWidth is the nominal half-width (island halls
 * 4.25) but the walls are built further out (5.02), which left the wall posters hanging ~0.8 m in front of the wall. Casts a ray along +-x at height y
 * for several z and takes the outermost shell surface hit (median over z). Returns { l, r } (l < 0 < r) or null.
 */
export function measureHallWalls(tpl, y = 1.8, zs = [-17, -9, 3.3, 9, 17]) {
  const shell = tpl && tpl.getObjectByName('hall_shell'); if (!shell) return null;
  tpl.updateMatrixWorld(true);
  const outL = zs.map(() => 0), outR = zs.map(() => 0), P = new Array(9);
  shell.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
    const pos = m.geometry.attributes.position, idx = m.geometry.index, e = m.matrixWorld.elements, nT = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < nT; t++) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k, px = pos.getX(vi), py = pos.getY(vi), pz = pos.getZ(vi);
        P[k * 3] = e[0] * px + e[4] * py + e[8] * pz + e[12]; P[k * 3 + 1] = e[1] * px + e[5] * py + e[9] * pz + e[13]; P[k * 3 + 2] = e[2] * px + e[6] * py + e[10] * pz + e[14];
      }
      if (y < Math.min(P[1], P[4], P[7]) || y > Math.max(P[1], P[4], P[7])) continue;
      const zlo = Math.min(P[2], P[5], P[8]), zhi = Math.max(P[2], P[5], P[8]);
      const d1y = P[4] - P[1], d1z = P[5] - P[2], d2y = P[7] - P[1], d2z = P[8] - P[2], det = d1y * d2z - d2y * d1z; if (Math.abs(det) < 1e-9) continue;
      for (let j = 0; j < zs.length; j++) {
        const z = zs[j]; if (z < zlo || z > zhi) continue;
        const ry = y - P[1], rz = z - P[2], s = (ry * d2z - d2y * rz) / det, u = (d1y * rz - ry * d1z) / det;     // barycentric in the (y, z) plane
        if (s < -1e-6 || u < -1e-6 || s + u > 1 + 1e-6) continue;
        const x = P[0] + s * (P[3] - P[0]) + u * (P[6] - P[0]);
        if (x < 0) { if (x < outL[j]) outL[j] = x; } else if (x > outR[j]) outR[j] = x;
      }
    }
  });
  const med = (a) => { a = a.filter((v) => v !== 0).sort((p, q) => Math.abs(p) - Math.abs(q)); return a.length ? a[a.length >> 1] : 0; };
  const l = med(outL), r = med(outR);
  return l < -1 && r > 1 ? { l, r } : null;
}

/**
 * z-intervals (hall frame) of the wall already taken inside the height band [y0, y1]: adverts, murals, route strips, wall clocks and boxes.
 * side -1 = the hall's left wall, +1 = the right wall; wallX = that wall's |x|. Anything within `reach` of the wall surface counts. Merged, ascending.
 */
export function hallWallClutter(tpl, side, wallX, y0, y1, reach = 0.35, nodes = ['hall_signs', 'hall_art', 'hall_furniture']) {
  const out = []; if (!tpl) return out; tpl.updateMatrixWorld(true);
  for (const nm of nodes) {
    const node = tpl.getObjectByName(nm); if (!node) continue;
    node.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, e = m.matrixWorld.elements, nT = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < nT; t++) {
        let xmin = 1e9, xmax = -1e9, ymin = 1e9, ymax = -1e9, zmin = 1e9, zmax = -1e9;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k, px = pos.getX(vi), py = pos.getY(vi), pz = pos.getZ(vi);
          const x = side * (e[0] * px + e[4] * py + e[8] * pz + e[12]), yy = e[1] * px + e[5] * py + e[9] * pz + e[13], z = e[2] * px + e[6] * py + e[10] * pz + e[14];
          xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, yy); ymax = Math.max(ymax, yy); zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
        }
        if (xmin < wallX - reach || xmax > wallX + 0.05 || ymax < y0 || ymin > y1) continue;
        out.push([zmin, zmax]);
      }
    });
  }
  out.sort((a, b) => a[0] - b[0]);
  const merged = []; for (const [a, b] of out) { const l = merged[merged.length - 1]; if (l && a <= l[1] + 0.02) l[1] = Math.max(l[1], b); else merged.push([a, b]); }
  return merged;
}

/**
 * Island platforms are only 3.2 m wide, so they get no benches or bins (a seat plus a bin leaves ~1.2 m to walk past). The hall GLB bakes all its
 * furniture into one mesh: drop the triangles of the seats (timber + orange frame) and bins (dark steel) standing on the deck of an island platform
 * (a platform with a track on both sides). Wall clocks, speaker boxes and the glass screens are untouched. Applied once to the loaded template.
 * Returns the number of triangles removed.
 */
export function stripIslandFurniture(THREE, tpl, info) {
  if (!tpl || !info || tpl.userData.islandStripped) return 0; tpl.userData.islandStripped = true;
  const tx = info.trackX; if (!tx || tx.length < 2) return 0;
  const isl = (info.platforms || []).map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).filter(([a, b]) => a > tx[0] + 0.5 && b < tx[1] - 0.5);
  const node = tpl.getObjectByName('hall_furniture'); if (!isl.length || !node) return 0;
  tpl.updateMatrixWorld(true);
  const py = info.platformTopY != null ? info.platformTopY : 0.695, y0 = py - 0.03, y1 = py + 1.8; let dropped = 0;
  node.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.index || !m.material || !/^(wood_bench|sign_orange|steel_dark)/.test(m.material.name || '')) return;
    const g = m.geometry, pos = g.attributes.position, idx = g.index, e = m.matrixWorld.elements, nT = idx.count / 3, keep = [];
    for (let t = 0; t < nT; t++) {
      const a = idx.getX(t * 3), b = idx.getX(t * 3 + 1), c = idx.getX(t * 3 + 2); let xmin = 1e9, xmax = -1e9, ymin = 1e9, ymax = -1e9;
      for (const vi of [a, b, c]) {
        const px = pos.getX(vi), pyy = pos.getY(vi), pz = pos.getZ(vi), x = e[0] * px + e[4] * pyy + e[8] * pz + e[12], yy = e[1] * px + e[5] * pyy + e[9] * pz + e[13];
        xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, yy); ymax = Math.max(ymax, yy);
      }
      if (ymin >= y0 && ymax <= y1 && isl.some(([pa, pb]) => xmin >= pa - 0.03 && xmax <= pb + 0.03)) dropped++; else keep.push(a, b, c);
    }
    if (keep.length === idx.count) return;
    g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  });
  return dropped;
}

/**
 * The platform benches' backrests (a timber board 0.57 - 0.87 m above the deck, against the wall) stood across the station's name band, so the
 * name read "OVAN" over a bench (graphics review r6). The seats stay; the boards go: the benches become backless platform seats. Applied once.
 */
export function stripBenchBacks(THREE, tpl, info) {
  if (!tpl || tpl.userData.benchBacks) return 0; tpl.userData.benchBacks = true;
  const node = tpl.getObjectByName('hall_furniture'); if (!node) return 0;
  tpl.updateMatrixWorld(true);
  const py = info && info.platformTopY != null ? info.platformTopY : 0.695, y0 = py + 0.55, y1 = py + 0.9; let dropped = 0;
  node.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.index || !m.material || !/^wood_bench/.test(m.material.name || '')) return;
    const g = m.geometry, pos = g.attributes.position, idx = g.index, e = m.matrixWorld.elements, nT = idx.count / 3, keep = [];
    for (let t = 0; t < nT; t++) {
      const a = idx.getX(t * 3), b = idx.getX(t * 3 + 1), c = idx.getX(t * 3 + 2); let ymin = 1e9, ymax = -1e9;
      for (const vi of [a, b, c]) { const yy = e[1] * pos.getX(vi) + e[5] * pos.getY(vi) + e[9] * pos.getZ(vi) + e[13]; ymin = Math.min(ymin, yy); ymax = Math.max(ymax, yy); }
      if (ymin >= y0 && ymax <= y1) dropped++; else keep.push(a, b, c);
    }
    if (keep.length === idx.count) return;
    g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  });
  return dropped;
}

/**
 * The platform seats were baked as an orange box with a timber block on it, the wood stretched along it (graphics review r28: "two orange slabs
 * with a plank on top", "chunky blocks for slats"). Each seat's triangles are cut out and a seat is built in their place: five slats with gaps,
 * cast end frames on splayed legs, and a soft shade under it. Its uv1 is the bake's texel on the old seat top, so the hall's lightmap pass lights
 * it like the seat it replaces. Applied once, after stripBenchBacks. Returns the number of seats rebuilt.
 */
let _grain = null;
function grainTex(THREE) {
  if (_grain || typeof document === 'undefined') return _grain;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const g = cv.getContext('2d');
  g.fillStyle = '#9a6a3e'; g.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 60; i++) { const x = (i * 37.3) % 64, w = 0.6 + ((i * 13) % 5) * 0.5, l = ((i * 29) % 7) / 7; g.fillStyle = `rgba(${l > 0.5 ? '70,40,18' : '170,120,72'},${0.18 + l * 0.2})`;
    g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= 512; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 1.5, y); g.lineTo(x + w, 512); g.lineTo(x + w, 0); g.fill(); }
  for (let k = 0; k < 3; k++) { const y = 60 + k * 170; g.fillStyle = 'rgba(60,32,14,0.35)'; g.beginPath(); g.ellipse(20 + k * 13, y, 2.5, 7, 0, 0, Math.PI * 2); g.fill(); }
  _grain = new THREE.CanvasTexture(cv); _grain.colorSpace = THREE.SRGBColorSpace; _grain.wrapS = _grain.wrapT = THREE.RepeatWrapping; _grain.anisotropy = 4; return _grain;
}
export function rebuildBenches(THREE, tpl, info) {
  if (!tpl || tpl.userData.benchesRebuilt) return 0; tpl.userData.benchesRebuilt = true;
  const node = tpl.getObjectByName('hall_furniture'); if (!node) return 0;
  tpl.updateMatrixWorld(true);
  const py = info && info.platformTopY != null ? info.platformTopY : 0.695, v = new THREE.Vector3();
  // the timber's triangles, clustered into seats (world boxes, merged where within 0.3 m)
  const seats = []; let frameMat = null;
  node.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.index || !m.material || Array.isArray(m.material)) return;
    if (/^sign_orange/.test(m.material.name || '') && !frameMat) frameMat = m.material;
    if (!/^wood_bench/.test(m.material.name || '')) return;
    const g = m.geometry, P = g.attributes.position, U1 = g.attributes.uv1, ix = g.index;
    for (let t = 0; t < ix.count; t += 3) {
      const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; let uy = 0;
      for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, ix.getX(t + j)).applyMatrix4(m.matrixWorld); b[0] = Math.min(b[0], v.x); b[1] = Math.max(b[1], v.x); b[2] = Math.min(b[2], v.y); b[3] = Math.max(b[3], v.y); b[4] = Math.min(b[4], v.z); b[5] = Math.max(b[5], v.z); }
      if (b[2] < py - 0.1 || b[3] > py + 0.9) continue;
      let s = seats.find((q) => b[0] < q.b[1] + 0.3 && b[1] > q.b[0] - 0.3 && b[4] < q.b[5] + 0.3 && b[5] > q.b[4] - 0.3);
      if (!s) seats.push(s = { b: b.slice(), u: [0, 0, 0] }); else for (let k = 0; k < 6; k++) s.b[k] = (k % 2 ? Math.max : Math.min)(s.b[k], b[k]);
      if (U1 && b[3] - b[2] < 0.01) { const ar = (b[1] - b[0]) * (b[5] - b[4]);   /* the biggest flat top's centre texel: an average over the seat's triangles fell between atlas charts, on black */
        if (ar > s.u[2]) { s.u[0] = 0; s.u[1] = 0; for (let j = 0; j < 3; j++) { const i = ix.getX(t + j); s.u[0] += U1.getX(i) / 3; s.u[1] += U1.getY(i) / 3; } s.u[2] = ar; } }
    }
  });
  const ok = seats.filter((s) => s.b[3] - py > 0.3 && s.b[3] - py < 0.6 && Math.max(s.b[1] - s.b[0], s.b[5] - s.b[4]) > 0.9);
  if (!ok.length) return 0;
  // cut the old seats (timber and orange frame) out of the baked furniture
  const inside = (b, x0, x1, y0, y1, z0, z1) => x0 >= b[0] - 0.14 && x1 <= b[1] + 0.14 && z0 >= b[4] - 0.14 && z1 <= b[5] + 0.14 && y0 >= py - 0.06 && y1 <= b[3] + 0.05;
  node.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.index || !m.material || Array.isArray(m.material) || !/^(wood_bench|sign_orange)/.test(m.material.name || '')) return;
    const g = m.geometry, P = g.attributes.position, ix = g.index, keep = [];
    for (let t = 0; t < ix.count; t += 3) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const tri = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
      for (const i of tri) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
      if (!ok.some((s) => inside(s.b, x0, x1, y0, y1, z0, z1))) keep.push(...tri);
    }
    if (keep.length !== ix.count) g.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  });
  // the new seats, built in the template's frame under a group that undoes the furniture node's transform
  const G = new THREE.Group(); G.name = 'hall_benches'; G.applyMatrix4(new THREE.Matrix4().copy(node.matrixWorld).invert()); node.add(G);
  const wood = new THREE.MeshStandardMaterial({ name: 'wood_bench_slat', map: grainTex(THREE), color: 0xb89c84, roughness: 0.62, vertexColors: true });
  const iron = new THREE.MeshStandardMaterial({ name: 'bench_frame', color: new THREE.Color(frameMat && frameMat.color ? frameMat.color.getHex() : 0xd9561e).multiplyScalar(0.85), roughness: 0.42, metalness: 0.35, vertexColors: true });
  const shade = typeof document === 'undefined' ? null : (() => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 64); g.filter = 'blur(8px)'; g.fillStyle = '#bbb'; g.fillRect(16, 14, 96, 36); const t = new THREE.CanvasTexture(cv); return t; })();
  const aoMat = new THREE.MeshBasicMaterial({ name: 'bench_shade', color: 0x000000, transparent: true, opacity: 0.55, alphaMap: shade, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const s of ok) {
    const alongZ = s.b[5] - s.b[4] >= s.b[1] - s.b[0], L = alongZ ? s.b[5] - s.b[4] : s.b[1] - s.b[0], D = Math.min(0.46, Math.max(0.36, alongZ ? s.b[1] - s.b[0] : s.b[5] - s.b[4]));
    const ca = alongZ ? (s.b[4] + s.b[5]) / 2 : (s.b[0] + s.b[1]) / 2, cb = alongZ ? (s.b[0] + s.b[1]) / 2 : (s.b[4] + s.b[5]) / 2, top = Math.min(py + 0.47, s.b[3]);
    const uv = s.u[2] ? [s.u[0], s.u[1]] : null;
    const box = (a, y, b, sa, sy, sb, rot = 0, mat = iron) => {   // a along the seat, b across it
      const g = new THREE.BoxGeometry(alongZ ? sb : sa, sy, alongZ ? sa : sb); if (rot) g.rotateX(0).applyMatrix4(new THREE.Matrix4().makeRotationAxis(alongZ ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), alongZ ? rot : -rot));
      g.translate(alongZ ? cb + b : ca + a, y, alongZ ? ca + a : cb + b);
      if (uv) { const n = g.attributes.position.count, a1 = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a1[2 * i] = uv[0]; a1[2 * i + 1] = uv[1]; } g.setAttribute('uv1', new THREE.BufferAttribute(a1, 2)); }
      /* each face shaded by where it points and how near the floor it sits: the seat takes one lightmap texel, so its top, sides and underside
         all came out one flat orange - "untextured bench" (blind review r205) */
      { const N = g.attributes.normal, Pp = g.attributes.position, c = new Float32Array(N.count * 3);
        for (let i = 0; i < N.count; i++) { const ny = N.getY(i), k = (ny > 0.5 ? 1 : ny < -0.5 ? 0.3 : 0.5 + 0.22 * Math.abs(alongZ ? N.getZ(i) : N.getX(i))) * (0.5 + 0.5 * Math.min(1, Math.max(0, (Pp.getY(i) - py) / 0.45)));
          c[3 * i] = c[3 * i + 1] = c[3 * i + 2] = k; }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
      const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; G.add(m); return m; };
    const n = 5, gap = 0.022, w = (D - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) { const m = box(0, top - 0.018, -D / 2 + w / 2 + i * (w + gap), L - 0.04, 0.036, w, 0, wood);
      const uvA = m.geometry.attributes.uv; for (let k = 0; k < uvA.count; k++) uvA.setX(k, uvA.getX(k) * 0.25 + i * 0.19); }   /* (each slat its own strip of the grain) */
    const legs = L > 2.3 ? [-L / 2 + 0.16, 0, L / 2 - 0.16] : [-L / 2 + 0.16, L / 2 - 0.16];
    for (const a of legs) {
      box(a, top - 0.055, 0, 0.05, 0.04, D - 0.02);                                      // the bearer under the slats
      for (const sd of [-1, 1]) { const h = top - 0.075 - py; box(a, py + h / 2, sd * (D / 2 - 0.09), 0.045, h, 0.05, sd * 0.13); box(a, py + 0.012, sd * (D / 2 - 0.05), 0.08, 0.024, 0.1); }   // splayed legs, feet
      box(a, py + 0.16, 0, 0.035, 0.035, D - 0.2);                                       // low stretcher
    }
    if (shade) { const g = new THREE.PlaneGeometry(alongZ ? D + 0.5 : L + 0.5, alongZ ? L + 0.5 : D + 0.5).rotateX(-Math.PI / 2).translate(alongZ ? cb : ca, py + 0.006, alongZ ? ca : cb);
      const m = new THREE.Mesh(g, aoMat); m.renderOrder = 1; m.userData.noBake = true; G.add(m); }
  }
  return ok.length;
}

/**
 * Logos and lettering are baked as ONE quad on a double-sided material, so walking round behind a sign (entrance pylon roundel, fascia boards,
 * wall bands, train-side roundels) showed the texture mirror-imaged. Draw only the face that reads correctly (the generator reverses U, so that is
 * the quad's BACK face, i.e. THREE.BackSide): the sign is simply absent from behind instead of mirrored. (Verified per triangle across every shipped GLB:
 * the quads are all wound the same way, texture reading correctly from the back.)
 */
const SIGN_MAT = /^(sign_roundel|sign_name_board|board_|bandmat_|dirsign_|route_map_panel|advert_atlas|art_|ent_mural)/;
export function frontFaceSigns(root, skip = null) {
  if (!root) return 0; let n = 0; const seen = new Set();
  root.traverse((m) => {
    if (!m.isMesh || !m.material) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (seen.has(mat) || !SIGN_MAT.test(mat.name || '') || (skip && skip.test(mat.name))) continue; seen.add(mat);
      if (mat.side !== 1) { mat.side = 1; mat.needsUpdate = true; n++; }   // THREE.BackSide: these quads read correctly from their BACK face (U is reversed in the generator), so the front face is the mirrored one
    }
  });
  return n;
}

/** Ceiling height (hall frame, rail head = 0) above hall-frame x: mirrors ceil_z() in tools/assets_station.py */
export function ceilingAtHallX(info, x) {
  const soffit = info.ceilingY, hw = info.hallHalfWidth || [8, 8], hl = hw[0], hr = hw[1];
  if (info.coved) {
    const ax = Math.abs(x); if (ax <= 1.6 || (info.type === 'split' && x > 0)) return soffit;
    const HWs = x < 0 ? hl : hr, u = Math.min(1, (ax - 1.6) / Math.max(0.01, HWs - 1.6)); return 2.3 + (soffit - 2.3) * Math.sqrt(Math.max(0, 1 - u * u));
  }
  const cxx = (hr - hl) / 2, aa = (hl + hr) / 2; return 2.9 + (soffit - 2.9) * Math.sqrt(Math.max(0, 1 - ((x - cxx) / aa) ** 2));
}

// ---------------------------------------------------------------- baked lighting (tools/assets_bake.py)
/** Runtime knobs for the baked halls: `gain` scales every hall lightmap (the bake is normalised per hall, `scale` in its json
 *  undoes that), `direct` is what is left of the moving pool lamps' diffuse light on a baked surface (their light is already in the
 *  bake, with shadows; the lamps still give the gloss highlights), `ambient` likewise for the flat ambient light. */
/* the platform floors' polish: a painted hall overhead - a dim vault, cream walls at the horizon, strip lights running along the hall - as the floor's
   reflection, so at a glancing angle the floor carries soft streaks of the lamps down the platform (blind reviews r224: "lighting mostly flat ambient, no light pools
   on the floor"). Painted in the hall's own frame (strips along its z); each floor mesh turns it to the hall's heading as it is drawn */
export const HALL_FLOOR_GLOSS = { env: 0.9, rough: 0.2, strips: [-3.0, -1.5, 1.5, 3.0], h: 3.1 };
let floorEnvTex = null;
function hallFloorEnv(THREE) {
  if (floorEnvTex || typeof document === 'undefined') return floorEnvTex;
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#4a4a48'); gr.addColorStop(0.36, '#6b6862'); gr.addColorStop(0.5, '#8d877b'); gr.addColorStop(0.52, '#3a3836'); gr.addColorStop(1, '#262524');
  g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = '#fff6e4';
  for (let px = 0; px < W; px++) { const ph = (px / W - 0.5) * Math.PI * 2, cx = Math.cos(ph);
    for (const a of HALL_FLOOR_GLOSS.strips) { const t = a / cx; if (!(t > 0) || t > 80) continue; const e = Math.atan2(HALL_FLOOR_GLOSS.h, t), row = (0.5 - e / Math.PI) * H, th = Math.max(1.2, 0.14 / t / Math.PI * H);
      g.globalAlpha = Math.min(1, 0.35 + 6 / t); g.fillRect(px, row - th / 2, 1, th); } }
  g.globalAlpha = 1;
  floorEnvTex = new THREE.CanvasTexture(cv); floorEnvTex.mapping = THREE.EquirectangularReflectionMapping; floorEnvTex.colorSpace = THREE.SRGBColorSpace;
  return floorEnvTex;
}
const FLOOR_GLOSS_RE = /^floor_/;
function floorHeading(renderer, scene, camera, geometry, material) {
  const e = this.matrixWorld.elements, y = Math.atan2(e[8], e[10]);
  for (const m of Array.isArray(material) ? material : [material]) if (m && m.userData.floorGloss && m.envMapRotation) m.envMapRotation.set(0, -y, 0);
}
export const HALL_BAKE = { gain: 1.5, adapt: 0.4, direct: 0.0, ambient: 0.0, spec: 0.1, people: 1.0, ambientCut: 1.0, spot: 0.3 };

/** a hall's light level: the bake is normalised per hall (its median texel ~0.45), `scale` takes it back to the bake's absolute level.
 *  Raised to `adapt` (< 1), the stations keep some of their real difference in brightness but not all of it, as an eye or camera
 *  adapts between them: St Enoch baked twice as bright as Hillhead and its white walls blew out. */
export const hallLevel = (lm) => HALL_BAKE.gain * Math.pow(lm.scale, HALL_BAKE.adapt);

/** The train's own lights, baked the same way (tools/assets_train.py bake_train). `gain`/`adapt` as for the halls. Its outward faces keep the
 *  scene's lighting (TRAIN_SKIP). `spill` is light from outside coming in at the windows (a station's, set each frame by the simulator from
 *  the hall probe): baked train surfaces take that in place of the ambient, so the saloon is its own lamps in a tunnel and brighter at a platform. */
export const TRAIN_BAKE = { gain: 1.0, adapt: 0.4, spill: 0.35 };
export const TRAIN_SKIP = /^(livery_white|subway_orange|skirt_black|glass|rubber_black|bellows_dark|sign_|steel_dark|headlight|taillight|strip_light|led_warm|led_diffuser|screen_|dest)/;
export const TRAIN_SPILL = { value: null };   // a THREE.Color, made on first use
export const trainLevel = (lm) => TRAIN_BAKE.gain * Math.pow(lm.scale, TRAIN_BAKE.adapt);

/** the halls' glazed and enamelled surfaces, and what they reflect: the rows of strip lights at their real places (each hall's own, stripRows), in a room of its own mean brightness. gain: a tube
 *  against that mean; tilt: how far each tile leans off true (radians, half range), which breaks the streaks up tile by tile. Before this nothing on a wall reflected anything: "a uniform, clean CG grid",
 *  "flat black band" (every blind review of the halls to r255) */
export const GLAZE = { gain: 30, tilt: 0.03, floor: 0.02, base: 0.55, level: 0.16 };
const GLAZE_RE = [[/^(wall_|dado_|tile_white)/, 0.14], [/^bandmat/, 0.2], [/^(plastic_black|plastic_grey|sign_)/, 0.3], [/^edge_/, 0.4]];
/** the x of each row of strip lights in a hall, and the height of their faces, off the hall's own geometry (hall frame) */
function stripRows(tpl) {
  const n = new Map(); let y = Infinity; tpl.traverse((o) => { if (!o.isMesh || !o.material || o.material.name !== 'strip_light' || !o.geometry.attributes.position) return; const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 4) / 4; n.set(k, (n.get(k) || 0) + 1); y = Math.min(y, P.getY(i)); } });
  const xs = [...n.keys()].sort((a, b) => a - b), rows = []; for (const x of xs) { const l = rows[rows.length - 1]; if (l && x - l[1] < 0.6) l[1] = x; else rows.push([x, x]); }
  return rows.length ? { xs: rows.map(([a, b]) => (a + b) / 2).slice(0, 6), y } : null;
}
/** the pool lamps' (point lights') diffuse and the ambient are taken off a baked surface; spot lights (train headlights) stay */
function bakedShader(sh) {
  sh.uniforms.uBakeDirect = { value: HALL_BAKE.direct }; sh.uniforms.uBakeAmb = { value: HALL_BAKE.ambient }; sh.uniforms.uBakeSpec = { value: HALL_BAKE.spec }; sh.uniforms.uBakeSpot = { value: HALL_BAKE.spot };
  sh.uniforms.uSpill = this.userData.spill || { value: ZERO3 };
  sh.uniforms.uGrime = { value: this.userData.grime || 0 };
  sh.uniforms.uKnee = { value: this.userData.knee || 0 }; sh.uniforms.uLmMin = { value: this.userData.lmMin || 0 };
  sh.uniforms.uChroma = { value: this.userData.chroma ?? 0.55 };   /* (the vaults and soffits keep only 15%: the orange bounce still laid a red-brown blotch over the ceiling above the Kelvinbridge sign - blind reviews r137 - r139) */   /* (ceilings: a soft knee on the bake, so the downlights' hot spots on the panels beside them fade out instead of ending in a hard-edged disc that read as a pasted-on halo sprite - graphics review r10) */
  // (the pool lamps hang 0.35 m below their fittings, so their gloss on the enamel ceiling was a hot white blot: toned down by uBakeSpec, and further on the ceilings (uKnee), where it was a grey glow with no lamp near it - blind reviews r267; the headlight
  // on top of the baked light blew the white end wall out to flat white 10 m ahead of the cab at St Enoch: its diffuse is scaled by uBakeSpot)
  // the bake's bounce off the orange bands and friezes tinted the pale vaults pink-brown (graphics review r2, Kelvinbridge): keep 55% of the lightmap's chroma
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', THREE_CHUNK.lib.ShaderChunk.lights_fragment_maps.replace('vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;', 'vec3 lmT = max( lightMapTexel.rgb, vec3( uLmMin ) ); if ( uKnee > 0.0 ) { float lmL = dot( lmT, vec3( 0.2126, 0.7152, 0.0722 ) ), lmE = max( lmL - uKnee, 0.0 ); lmT *= ( min( lmL, uKnee ) + lmE / ( 1.0 + 3.0 * lmE / uKnee ) ) / max( lmL, 1e-4 ); }\nvec3 lightMapIrradiance = mix( vec3( dot( lmT, vec3( 0.2126, 0.7152, 0.0722 ) ) ), lmT, uChroma ) * lightMapIntensity;'));
  /* wear: the halls' floors and tiles were "clean, even, repeated at one scale - no grime, wear or variation" (blind reviews r106, r108):
   * broad scuffed and damp tones in world space, worn paler along the walking line, darker where the walls meet the floor */
  { const G = this.userData.glaze; sh.uniforms.uGlz = { value: G ? [G.rough, this.lightMapIntensity * GLAZE.level, G.y, G.tile] : [0, 0, 0, 0] }; sh.uniforms.uGlx = { value: G ? G.xs.concat([1e3, 1e3, 1e3, 1e3, 1e3, 1e3]).slice(0, 6) : [1e3, 1e3, 1e3, 1e3, 1e3, 1e3] }; }
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; varying vec3 vHL; varying vec3 vHN; varying vec3 vHE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHN = normal; vHE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vHL = transformed; vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uGrime; varying vec3 vHW; varying vec3 vHL; varying vec3 vHN; varying vec3 vHE; uniform vec4 uGlz; uniform float uGlx[6];
vec3 glzTilt = vec3(0.0); float glzOn = 1.0;
/* what a ray from p (hall frame) along r meets: a tube if it runs up through one of the rows, else ceiling, wall or floor */
float glzSky(vec3 p, vec3 r, float rough) {
  float base = ${GLAZE.base.toFixed(3)} * mix(0.6, 1.1, smoothstep(-0.4, 0.5, r.y)); if (r.y < 0.02) return base;
  float t = (uGlz.z - p.y) / r.y; if (t < 0.0 || t > 60.0) return base; vec2 q = p.xz + r.xz * t; float w = 0.1 + t * rough * 0.55, seg = abs(mod(q.y + 1.5, 3.0) - 1.5), z = smoothstep(1.05 + w, 1.05 - w, seg) * smoothstep(27.0, 25.0, abs(q.y)), b = 0.0;
  for (int i = 0; i < 6; i++) { float d = (q.x - uGlx[i]) / w; b += exp(-d * d); }
  return base + ${GLAZE.gain.toFixed(1)} * (0.09 / w) * b * z; }
float hH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hH(i), hH(i + vec3(1,0,0)), f.x), mix(hH(i + vec3(0,1,0)), hH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hH(i + vec3(0,0,1)), hH(i + vec3(1,0,1)), f.x), mix(hH(i + vec3(0,1,1)), hH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
if (uGlz.y > 0.0) { vec3 gn = normalize(vHN); gn *= gl_FrontFacing ? 1.0 : -1.0; gn = normalize(gn + glzTilt); vec3 gr = reflect(normalize(vHL - vHE), gn); radiance += vec3(1.0, 0.985, 0.95) * uGlz.y * glzOn * glzSky(vHL, gr, uGlz.x); }
#endif`)
    .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
if (uGlz.w > 0.0) {   /* each tile its own lean, its own firing, and here and there one replaced in a slightly different white; the joints stay matt */
  vec2 tq = vMapUv * vec2(uGlz.w > 1.5 ? 4.0 : 8.0, 8.0); if (uGlz.w > 1.5) tq.x += 0.5 * mod(floor(tq.y), 2.0); vec2 tc = floor(tq), tf = fract(tq); float th = hH(vec3(tc, 2.3)), tk = hH(vec3(tc, 8.1)), tw = max(fwidth(tq.x), fwidth(tq.y));
  float tfd = 1.0 - smoothstep(0.25, 0.8, tw); vec3 ta = abs(vHN.y) > 0.7 ? vec3(1.0, 0.0, 0.0) : vec3(-vHN.z, 0.0, vHN.x), tb = abs(vHN.y) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  glzTilt = ((th - 0.5) * ta + (tk - 0.5) * tb) * ${(2 * GLAZE.tilt).toFixed(4)} * tfd; vec2 te = min(tf, 1.0 - tf) * vec2(uGlz.w > 1.5 ? 2.0 : 1.0, 1.0); glzOn = mix(1.0, smoothstep(0.02, 0.07, min(te.x, te.y)), tfd);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.95 + 0.07 * tk), vec3(0.9, 0.875, 0.82), step(0.965, th)), tfd); }
#endif
diffuseColor.rgb = ${GLAZE.floor.toFixed(3)} + ${(1 - GLAZE.floor).toFixed(3)} * diffuseColor.rgb;   /* (no paint or enamel is blacker than about 2 %: the dark bands and columns were holes in the picture) */
if (uGrime > 3.1) {   /* the ground between the sleepers: a slab with long oil streaks, "smeared brown blotches, not ballast or concrete" (reviews r138 - r140, all). Broken stone, 3 - 6 cm: each its own tone, one side of it
                         lit, dark gaps between; past the distance where a stone is a pixel, its mean. Brake dust between the rails and damp in soft patches over the top */
  /* two layers: loose stones on top, two in three of them there, and a smaller, darker bed showing between; one layer alone, every gap the same dark line, was crazy paving */
  vec2 wb = 0.35 * vec2(hN(vec3(vHL.xz * 9.0, 2.0)), hN(vec3(vHL.xz * 9.0, 8.0))); vec3 stone = vec3(0.0); float cov = 0.0, nr = 1.0 - smoothstep(0.3, 1.0, max(fwidth(vHL.x), fwidth(vHL.z)) / 0.05);
  for (int L = 0; L < 2; L++) { float fl = float(L); vec2 bp = (vHL.xz + fl * vec2(3.71, 1.93)) / (0.056 - 0.018 * fl) + wb, bi = floor(bp), bf = fract(bp); float d1 = 9.0, d2 = 9.0; vec2 bid = bi, bo = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), c = bi + g, o = g + 0.12 + 0.76 * vec2(hH(vec3(c, 1.3 + fl)), hH(vec3(c, 5.9 + fl))) - bf; float d = dot(o, o) * (0.75 + 0.5 * hH(vec3(c, 9.7))); if (d < d1) { d2 = d1; d1 = d; bid = c; bo = o; } else if (d < d2) d2 = d; }
    float an = 6.2832 * hH(vec3(bid, 3.1)), fc = dot(bo, vec2(cos(an), sin(an))), ed = sqrt(d2) - sqrt(d1) - mix(0.05 + 0.2 * hH(vec3(bid, 2.2)), 0.03, fl), on = smoothstep(0.0, 0.07, ed) * max(fl, step(0.36, hH(vec3(bid, 6.1))));
    float lit = 1.0 + 0.45 * fc + 0.2 * (smoothstep(-0.04, 0.04, fc + 0.12) - 0.6), st = 0.66 + 0.68 * hH(vec3(bid, 7.7)); vec3 c = mix(vec3(1.05, 1.0, 0.92), vec3(0.94, 0.98, 1.04), hH(vec3(bid, 4.4))) * st * lit * mix(1.0, 0.6, fl) * mix(0.72, 1.0, smoothstep(0.0, 0.2, ed));
    stone += (1.0 - cov) * on * c; cov += (1.0 - cov) * on; }
  stone += (1.0 - cov) * 0.26;
  float bl = hN(vHW * 0.7) * 0.5 + hN(vHW * 2.3) * 0.5; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 0.45); diffuseColor.rgb *= 1.25 * mix(vec3(0.7), stone, nr) * mix(0.82, 1.14, bl);
} else if (uGrime > 2.5) {   /* the track pit: one flat dark tone end to end, "a flat track bed with no ballast or sleeper detail" (blind reviews r249). Grit and fines
                         at a few centimetres, faded with distance before they can shimmer; black oil and brake dust laid in streaks along the track (the hall's
                         own z), patchy down its length; and damp at the pit's foot */
  float fd = 1.0 - smoothstep(8.0, 26.0, length(vViewPosition)), gr = hN(vHW * 9.0) * 0.55 + hN(vHW * 23.0) * 0.45;
  float oil = smoothstep(0.5, 0.78, hN(vec3(vHL.x * 3.5, 0.0, vHL.z * 0.22))) * (0.55 + 0.45 * hN(vec3(vHL.x * 0.7, 1.3, vHL.z * 0.6)));
  float bl = hN(vHW * 0.5) * 0.6 + hN(vHW * 1.9) * 0.4;
  diffuseColor.rgb *= mix(1.0, mix(0.6, 1.3, gr), fd) * (1.0 - 0.62 * oil) * mix(0.72, 1.22, bl) * mix(vec3(1.0), vec3(1.06, 1.0, 0.9), bl);
} else if (uGrime > 1.5) {   /* the bore mouth's brick ring was "a smooth rust-coloured torus with no texture" (blind reviews r108 - r111): stretcher-bond brick in world space,
                         laid on whichever plane the face is nearest, with dark joints, a tone per brick and soot from the trains */
  vec3 fn = abs(normalize(cross(dFdx(vHW), dFdy(vHW)))); vec2 q = fn.x > fn.z ? vHW.zy : vHW.xy; if (fn.y > max(fn.x, fn.z)) q = vHW.xz;
  q /= vec2(0.225, 0.075); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 cb = floor(q), fb = fract(q);
  float jt = step(0.06, fb.x) * step(fb.x, 0.97) * step(0.1, fb.y) * step(fb.y, 0.92), bt = hH(vec3(cb, 3.7));
  diffuseColor.rgb *= mix(0.45, 0.85 + 0.3 * bt, jt) * (1.0 - 0.35 * smoothstep(0.4, 0.8, hN(vHW * 0.8)));
} else if (uGrime > 0.0) { float n = hN(vHW * 0.35) * 0.55 + hN(vHW * 1.6) * 0.3 + hN(vHW * 7.0) * 0.15, sp = smoothstep(0.66, 0.8, hN(vHW * 0.9 + 5.1));
  float cw = (uGrime > 0.5 && uGrime < 0.6) ? 0.4 : 1.0;   /* (on the glazed wall tile the broad clouds read as grey smears, "a dark baked blotch" beside the bore mouth - blind review r209, shot 08: glaze stains in streaks, which stay) */
  diffuseColor.rgb *= 1.0 - uGrime * cw * (0.42 * (n - 0.45) * 2.0 + 0.28 * sp); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 1.0, 0.95), uGrime * n);
  if (uGrime > 0.9 && uGrime < 1.1) {   /* the platform floor read "evenly shaded, clean, pasted on" (blind reviews r149, both): old chewing gum trodden flat */
    vec2 gq = vHW.xz / 0.21, gc = floor(gq), gf = fract(gq) - 0.5; float gh = hH(vec3(gc, 1.7)), gr = 0.06 + 0.07 * hH(vec3(gc, 4.1));
    vec2 go = vec2(hH(vec3(gc, 2.3)), hH(vec3(gc, 6.9))) * 0.6 - 0.3; vec2 gd = gf - go;
    /* (round discs of one grey on a 0.21 m grid read as "a repeating dark-spot decal", blind reviews r236, both): each its own ragged outline, squashed
       by the shoe, its own age - fresh ones dark, old ones trodden pale - and fewer of them, with a faint grime ring */
    float ga = atan(gd.y, gd.x), rag = gr * (0.72 + 0.28 * hN(vec3(cos(ga) * 2.2 + gc.x * 3.1, sin(ga) * 2.2 + gc.y * 3.1, 9.3))), sq = 0.6 + 0.8 * hH(vec3(gc, 8.8));
    float gl = length(gd * vec2(sq, 1.0 / sq)), gum = step(0.9, gh) * (1.0 - smoothstep(rag * 0.55, rag, gl)), ring = step(0.9, gh) * smoothstep(rag * 0.8, rag * 1.15, gl) * (1.0 - smoothstep(rag * 1.15, rag * 1.9, gl));
    float age = hH(vec3(gc, 5.5)); vec3 gtone = age < 0.55 ? vec3(0.38, 0.37, 0.36) + 0.2 * age : vec3(1.1, 1.08, 1.04);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * gtone, gum * (0.55 + 0.35 * hH(vec3(gc, 7.2)))); diffuseColor.rgb *= 1.0 - 0.08 * ring; }
  if (uGrime > 0.5 && uGrime < 0.6) {   /* the wall tiles were "flat, perfectly even albedo, no grime gradient" (blind reviews r153, both): seepage run down the glaze,
                                           long and thin - a column per 0.3 m along the wall, broken up along its height - in faint warm-grey streaks */
    float hz = vHW.x + vHW.z, st = smoothstep(0.62, 0.9, hN(vec3(hz * 3.2, 0.5, 1.3))) * smoothstep(0.25, 0.75, hN(vec3(hz * 0.9, vHW.y * 1.3, 7.7)));   /* (a column per 0.3 m of wall, broken along its height) */
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.78, 0.73), st); } }`);
  sh.fragmentShader = 'uniform float uKnee;\nuniform float uLmMin;\nuniform float uChroma;\nuniform float uBakeDirect;\nuniform float uBakeAmb;\nuniform float uBakeSpec;\nuniform float uBakeSpot;\nuniform vec3 uSpill;\n' + sh.fragmentShader
    .replace('#include <lights_fragment_begin>', THREE_CHUNK.begin().replace('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', 'reflectedLight.directDiffuse *= uBakeDirect;\nreflectedLight.directSpecular *= uBakeSpec * ( uKnee > 0.0 ? 0.2 : 1.0 );\n#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )').replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', 'reflectedLight.directDiffuse *= uBakeSpot;\n#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )') + '\nirradiance = irradiance * uBakeAmb + uSpill;\n');
}
let ZERO3 = null;
const THREE_CHUNK = { lib: null, begin() { return this.lib.ShaderChunk.lights_fragment_begin; } };

/**
 * Puts a hall's baked lightmap on the meshes that were baked (those with a second UV set, uv1). Materials are cloned per hall so a
 * material shared with an unbaked mesh (no uv1) is left alone. Resolves to the number of meshes lit.
 */
/* the track pit's materials take the bake almost to black under the platform edge, and the trackbed read as a void
 * (graphics review r7): lift them, as the eye would adapt to the lit sleepers seen past the bright platform */
const PIT_LIFT = /^(sleeper|concrete_dark|ballast|rail)/;
const CEIL_KNEE = { re: /^(soffit|ceiling|vault)/, k: 0.25 };
/* the white tiled walls: a gentler knee, higher up - the bright half of the bake rolls off instead of clipping (blind review r128, both: "the near wall
   clips almost to flat white" at Govan and St Enoch) */
const WALL_ALBEDO = 0.84;   /* white glazed tile reflects ~80 %, not all of it: at full white the near walls still clipped flat after the knee (blind reviews r132, both: "near tiles blown out to almost pure white") */
const WALL_KNEE = { re: /^(wall_|dado_|tile_white|livery_white)/, k: 0.5 };   /* (and the screen doors' white sill: "the white edge slab clips to flat white" - blind review r131, both) */   /* (the dado too: left out, it clipped to a hard-edged white band under the wall's knee - blind reviews r135, both) */
/** the median baked light over a mesh's lightmap corners and between them (linear) */
let _bandCv = null;
function bandLight(tex, uv) {
  const img = tex.image; if (!img || typeof document === 'undefined') return 0; if (!_bandCv || _bandCv.of !== img) { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 512, 512); _bandCv = { of: img, d: g.getImageData(0, 0, 512, 512).data }; }
  const L = []; for (let i = 0; i + 2 < uv.count; i++) for (const [a, b] of [[0.5, 0.5], [0.25, 0.5], [0.5, 0.25], [0.8, 0.1]]) { const u = uv.getX(i) * a + uv.getX(i + 1) * b + uv.getX(i + 2) * (1 - a - b), v = uv.getY(i) * a + uv.getY(i + 1) * b + uv.getY(i + 2) * (1 - a - b);
    const k = (Math.min(511, Math.max(0, Math.floor(v * 512))) * 512 + Math.min(511, Math.max(0, Math.floor(u * 512)))) * 4, l = (0.2126 * _bandCv.d[k] + 0.7152 * _bandCv.d[k + 1] + 0.0722 * _bandCv.d[k + 2]) / 255; L.push(Math.pow(l, 2.2)); }
  L.sort((x, y) => x - y); return L.length ? L[L.length >> 1] : 0;
}
export async function applyHallLightmap(THREE, tpl, info, url, opt = {}) {
  const lm = info && info.lightmap; if (!lm || !tpl) return 0;
  THREE_CHUNK.lib = THREE; if (!ZERO3) ZERO3 = new THREE.Vector3();
  const level = opt.level || hallLevel, skip = opt.skip || null;
  const tex = await new THREE.TextureLoader().loadAsync(url(lm.file));
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.channel = 1; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  /* the halls were built with a sleeper every 2.4 m, a third of the real number: two more in each bay, with the chairs under the rails, 80 cm apart. They lie in the same baked light (lit along the track, it hardly changes) */
  if (!tpl.userData.sleepers) { tpl.userData.sleepers = true; const add = []; tpl.traverse((o) => { const nm = (o.isMesh && o.material && o.material.name) || ''; if (!/^(sleeper|steel_dark)/.test(nm)) return; let p = o; while (p && p.name !== 'hall_shell') p = p.parent; if (!p) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.max.y < -0.05) add.push(o); });
    for (const o of add) for (const dz of [-0.8, 0.8]) { const c = o.clone(); c.name = o.name + (dz < 0 ? '_a' : '_b'); c.position.z += dz; o.parent.add(c); } }
  const names = new Set(lm.objects || []), cache = new Map(), rows = opt.spill ? null : stripRows(tpl); let n = 0;
  tpl.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.uv1) return;
    let p = o; while (p && !names.has(p.name)) p = p.parent; if (!p) return;
    const one = (m) => {
      if (!m || !m.isMeshStandardMaterial || (skip && skip.test(m.name || ''))) return m;
      if (cache.has(m)) return cache.get(m);
      const c = m.clone(); c.lightMap = tex; c.lightMapIntensity = level(lm) * Math.PI * (PIT_LIFT.test(m.name || '') ? 1.9 : 1);
      if (opt.spill) c.userData.spill = opt.spill; if (WALL_KNEE.re.test(m.name || '')) { c.userData.knee = WALL_KNEE.k; c.color.multiplyScalar(WALL_ALBEDO); } if (CEIL_KNEE.re.test(m.name || '')) { c.userData.knee = CEIL_KNEE.k; c.userData.chroma = 0.15; c.roughness = Math.max(c.roughness ?? 1, 0.55); }   /* (the enamel at 0.35 focused a lamp's gloss into a broad near-white patch on the vault, read as clipping - graphics review r101) */
      { const nm = m.name || ''; if (/^(platform_face|stencil_danger)/.test(nm)) c.userData.chroma = 0.12;   /* (the track side is lit off the orange friezes across it: soot under that light came out brown) */ c.userData.grime = /^mouthbrick/.test(nm) ? 2.0 : /^(concrete_dark|ballast)/.test(nm) ? 3.2 : /^sleeper/.test(nm) ? 3.0 : /^(floor|platform)/.test(nm) ? 1.0 : /^(wall|tile|dado)/.test(nm) ? 0.55 : 0; }   /* (the dado is most of the tiled wall below the posters: left out, it was the "flat, perfectly even" tiling - blind reviews r153) */
      if (FLOOR_GLOSS_RE.test(m.name || '')) { const env = hallFloorEnv(THREE); if (env) { c.envMap = env; c.envMapIntensity = HALL_FLOOR_GLOSS.env; c.roughness = Math.min(c.roughness ?? 1, HALL_FLOOR_GLOSS.rough); c.userData.floorGloss = true; } }
      { const gz = rows && GLAZE_RE.find(([re]) => re.test(m.name || '')); if (gz) { c.userData.glaze = { rough: gz[1], xs: rows.xs, y: rows.y, tile: /^(wall_|dado_|tile_white)/.test(m.name || '') && c.map ? (/brick/.test((c.map.name || '') + ((c.map.image && c.map.image.name) || '')) ? 2 : /tile/.test(c.map.name || 'tile') ? 1 : 0) : 0 }; c.roughness = Math.min(c.roughness ?? 1, gz[1] + 0.06); } }
      c.onBeforeCompile = bakedShader; c.customProgramCacheKey = () => 'hallbake15';
      c.userData.baked = true; cache.set(m, c); return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); n++;
    /* the name bands were moved down the wall (fixHallSigns) after the bake: a stretch that had stood behind a mural kept its black, and the orange frieze ran out into darkness beside it at Partick */
    if (!Array.isArray(o.material) && /^bandmat_/.test(o.material.name || '')) o.material.userData.lmMin = 0.85 * bandLight(tex, o.geometry.attributes.uv1);
    if ([].concat(o.material).some((m) => m && m.userData.floorGloss)) o.onBeforeRender = floorHeading;
  });
  tpl.userData.lightmap = tex;
  try { tpl.userData.probe = hallProbe(THREE, tpl, tex, lm, opt.probe); } catch (e) { console.warn('[sim] hall probe', e && e.message); }
  if (tpl.userData.probe) tpl.userData.probe.level = level(lm);
  return n;
}

/**
 * The light a person standing in the hall gets, read off the bake: the mean baked level on the platform floor (what an
 * up-facing surface receives), the ceiling (down-facing) and the walls at body height, area-weighted, linear, in decoded
 * lightmap units (times level * PI gives three.js irradiance, as for the lightmap). Hall frame, platform zone only.
 * @returns {{up:number[], down:number[], side:number[]}}
 */
export function hallProbe(THREE, tpl, tex, lm, zone = {}) {
  const zMax = zone.zMax || 22.5, up = zone.up || [0.4, 1.0], down = zone.down || 2.4, side = zone.side || [1.0, 2.6];
  const img = tex.image, W = img.width, H = img.height;
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, W, H).data;
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const acc = { up: [0, 0, 0, 0], down: [0, 0, 0, 0], side: [0, 0, 0, 0] };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  tpl.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert(), M = new THREE.Matrix4();
  tpl.traverse((o) => {
    if (!o.isMesh || !o.material || !o.geometry.attributes.uv1) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material]; if (!mats.some((m) => m.userData && m.userData.baked)) return;
    M.multiplyMatrices(inv, o.matrixWorld);
    const pos = o.geometry.attributes.position, uv = o.geometry.attributes.uv1, idx = o.geometry.index, T = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < T; t++) {
      const i0 = idx ? idx.getX(3 * t) : 3 * t, i1 = idx ? idx.getX(3 * t + 1) : 3 * t + 1, i2 = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(M); b.fromBufferAttribute(pos, i1).applyMatrix4(M); c.fromBufferAttribute(pos, i2).applyMatrix4(M);
      if (Math.abs((a.z + b.z + c.z) / 3) > zMax) continue;
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const area = n.length() / 2; if (area < 1e-4) continue; n.normalize();
      const cy = (a.y + b.y + c.y) / 3, ay = Math.abs(n.y);
      const k = ay > 0.8 && cy > up[0] && cy < up[1] ? 'up' : ay > 0.8 && cy > down ? 'down' : ay < 0.3 && cy > side[0] && cy < side[1] ? 'side' : null; if (!k) continue;
      const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3, v = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
      const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(H - 1, Math.max(0, Math.floor(v * H))), q = (y * W + x) * 4, s = acc[k];
      s[0] += lin(px[q]) * area; s[1] += lin(px[q + 1]) * area; s[2] += lin(px[q + 2]) * area; s[3] += area;
    }
  });
  const out = {}; for (const k of Object.keys(acc)) { const s = acc[k]; out[k] = s[3] > 0 ? [0, 1, 2].map((i) => s[i] / s[3]) : null; }
  if (!out.up || !out.down) return null; if (!out.side) out.side = out.up.map((x, i) => (x + out.down[i]) / 2);
  out.level = hallLevel(lm);
  return out;
}

/** Contact shading where walls, plinths and furniture meet the floor (graphics review r3: "no ambient-occlusion falloff where walls meet
 *  the floor", from both reviewers). The bake has no occlusion term, so every junction read as a cut-out pasted on the floor.
 *  For each upright triangle edge lying on the floor, a soft dark band on the floor in front of it and a shorter one up its face,
 *  built from the hall's own geometry (hall-local: call before the hall is placed). Returns the mesh, or null. */
export function contactShade(THREE, hg, info = null) {
  hg.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(hg.matrixWorld).invert(), fy = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), M = new THREE.Matrix4();
  const casts = /^(wall_|dado_|tile_white|edge_|mouthbrick|wood_bench|steel_dark|plastic_|concrete_dark|platform_stone)/, floorRe = /^(floor_|tactile_)/;
  const meshes = []; hg.traverse((m) => { if (m.isMesh && m.material && !Array.isArray(m.material)) meshes.push(m); });
  // the walking surface: the height carrying the most upward-facing floor area (the floor meshes also run down to the trackbed)
  const hist = new Map();
  for (const m of meshes) if (floorRe.test(m.material.name || '')) { const g = m.geometry, P = g.attributes.position, ix = g.index, cnt = ix ? ix.count : P.count; M.multiplyMatrices(inv, m.matrixWorld);
    for (let k = 0; k < cnt; k += 3) { [A, B, C].forEach((V, j) => V.fromBufferAttribute(P, ix ? ix.getX(k + j) : k + j).applyMatrix4(M)); n.subVectors(B, A).cross(t.subVectors(C, A)); const ar = n.length() / 2; if (ar < 1e-6 || n.y / (2 * ar) < 0.9) continue;
      const y = Math.round((A.y + B.y + C.y) / 3 * 50) / 50; hist.set(y, (hist.get(y) || 0) + ar); } }
  for (const [y, a] of hist) fy.push([a, y]); if (!fy.length) return null; fy.sort((a, b) => b[0] - a[0]); const FY = fy[0][1];
  // the floor's own triangles (plan view), so a band is laid only where there is floor in front of the face (not over the trackbed, not behind the wall)
  const ft = [];
  for (const m of meshes) if (floorRe.test(m.material.name || '')) { const g = m.geometry, P = g.attributes.position, ix = g.index, cnt = ix ? ix.count : P.count; M.multiplyMatrices(inv, m.matrixWorld);
    for (let k = 0; k < cnt; k += 3) { const tv = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, ix ? ix.getX(k + j) : k + j).applyMatrix4(M)); if (tv.some((p) => Math.abs(p.y - FY) > 0.1)) continue; ft.push(tv.flatMap((p) => [p.x, p.z])); } }
  const inFloor = (x, z) => ft.some(([ax, az, bx, bz, cx, cz]) => { const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); });
  const pos = [], col = [], idx = [];
  const quad = (p0, p1, p2, p3, a0, a1) => { const b = pos.length / 3; for (const p of [p0, p1, p2, p3]) pos.push(p.x, p.y, p.z); col.push(0, 0, 0, a0, 0, 0, 0, a0, 0, 0, 0, a1, 0, 0, 0, a1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (const m of meshes) {
    if (!casts.test(m.material.name || '')) continue;
    const g = m.geometry, P = g.attributes.position, NA = g.attributes.normal, ix = g.index, cnt = ix ? ix.count : P.count; M.multiplyMatrices(inv, m.matrixWorld);
    const v = [A, B, C];
    for (let k = 0; k < cnt; k += 3) {
      const ii = [0, 1, 2].map((j) => ix ? ix.getX(k + j) : k + j); ii.forEach((i, j) => v[j].fromBufferAttribute(P, i).applyMatrix4(M));
      n.subVectors(B, A).cross(t.subVectors(C, A)); if (n.lengthSq() < 1e-10) continue; n.normalize(); if (Math.abs(n.y) > 0.3) continue;
      n.y = 0; n.normalize();
      // where the triangle meets the floor plane: its edge lying on it, or (walls run on down past the floor) its cut by it
      const hi = Math.max(A.y, B.y, C.y) - FY; if (hi < 0.08 || Math.min(A.y, B.y, C.y) > FY + 0.06) continue;
      let lo = v.filter((p) => Math.abs(p.y - FY) < 0.06);
      if (lo.length !== 2) { const Y = FY + 0.01; lo = []; for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; if ((a.y - Y) * (b.y - Y) < 0) { const f = (Y - a.y) / (b.y - a.y); lo.push(new THREE.Vector3(a.x + (b.x - a.x) * f, FY, a.z + (b.z - a.z) * f)); } } }
      if (lo.length !== 2) continue;
      const [p, q] = lo, L = Math.hypot(q.x - p.x, q.z - p.z); if (L < 0.05) continue;
      /* tested every half metre, and laid in the runs that have floor before them: tested at its middle alone, a wall one panel long carried the shade on past the platform's end, a dark band along bare tiles above the track (reviews r140, both, shot 08) */
      const w = Math.min(0.75, 0.35 + hi * 0.15), up = Math.min(0.55, hi * 0.6), e = 0.006, ns = Math.max(1, Math.ceil(L / 0.5)), nx = n.x, nz = n.z;   /* (wider and darker: at 0.42 / 0.3 over 0.55 m, blind review r29 saw no darkening where wall meets floor) */
      const side = (k) => { const t = (k + 0.5) / ns, mx = p.x + (q.x - p.x) * t, mz = p.z + (q.z - p.z) * t, f = inFloor(mx + nx * 0.2, mz + nz * 0.2), b = inFloor(mx - nx * 0.2, mz - nz * 0.2); return f === b ? 0 : b ? -1 : 1; };   // (double-sided walls: their normals often face away from the room)
      for (let k0 = 0; k0 < ns;) { const sg = side(k0); let k1 = k0 + 1; while (k1 < ns && side(k1) === sg) k1++; const t0 = k0 / ns, t1 = k1 / ns; k0 = k1; if (!sg) continue;
        const px = p.x + (q.x - p.x) * t0, pz = p.z + (q.z - p.z) * t0, qx = p.x + (q.x - p.x) * t1, qz = p.z + (q.z - p.z) * t1, ux = nx * sg, uz = nz * sg;
        const p0 = new THREE.Vector3(px + ux * e, FY + 0.004, pz + uz * e), q0 = new THREE.Vector3(qx + ux * e, FY + 0.004, qz + uz * e);
        quad(p0, q0, new THREE.Vector3(q0.x + ux * w, q0.y, q0.z + uz * w), new THREE.Vector3(p0.x + ux * w, p0.y, p0.z + uz * w), 0.6, 0);
        quad(new THREE.Vector3(p0.x, FY, p0.z), new THREE.Vector3(q0.x, FY, q0.z), new THREE.Vector3(q0.x, FY + up, q0.z), new THREE.Vector3(p0.x, FY + up, p0.z), 0.45, 0); }
    }
  }
  try { lightPools(THREE, hg, meshes, M, inv, FY, inFloor, info); } catch (e) { console.warn('[sim] light pools', e && e.message); }
  try { clockFaces(THREE, hg, meshes, M, inv); } catch (e) { console.warn('[sim] clock faces', e && e.message); }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ name: 'contact_shade', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.name = 'contact_shade'; mesh.renderOrder = 1; mesh.userData.noBake = true; hg.add(mesh); return mesh;
}

/** The between-tracks fence at side stations was baked with a near-black 2 px weld mesh: through a saloon window it read as
 *  a black grid laid over the platform (graphics review r7). Repaint its map at load as a finer galvanised mesh. */
export function lightenFence(THREE, tpl) {
  if (!tpl || tpl.userData.fenceLit || typeof document === 'undefined') return 0; tpl.userData.fenceLit = true; let n = 0, tex = null;
  const clear = new Set();
  tpl.traverse((m) => {
    if (m.isMesh && m.material && /^glass_clear/.test(m.material.name || '') && !clear.has(m.material)) {   /* (platform screen glass: two faces at 0.25 of pale blue, behind a saloon window, turned a passenger into a grey ghost - graphics review r9) */
      clear.add(m.material); m.material.color.setRGB(0.80, 0.86, 0.88); m.material.opacity = 0.1; m.material.depthWrite = false; m.material.needsUpdate = true; }
    if (m.isMesh && m.material && /^glass_clear/.test(m.material.name || '')) islandScreen(THREE, m);
    if (m.isMesh && m.material && m.material.name === 'col_black' && !clear.has(m.material)) {   /* (St Enoch's island columns: black tile at linear 0.006, its grid lost below the tone curve's toe - "an untextured black pillar", blind review r209, shot 04. A charcoal tile, glossy, the joints in relief) */
      clear.add(m.material); m.material.color.setRGB(0.045, 0.048, 0.053); m.material.roughness = 0.22; if (m.material.normalScale) m.material.normalScale.setScalar(1.2); m.material.needsUpdate = true; }
    if (!m.isMesh || !m.material || !/^fence_mesh/.test(m.material.name || '')) return;
    if (!tex) { const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
      g.fillStyle = 'rgba(104,108,112,0.58)'; for (let k = 0; k < N; k += 16) { g.fillRect(k, 0, 1, N); g.fillRect(0, k, N, 1); }   /* (2 px solid bars, front and back face, read as builders' fencing laid over the far frieze, smeared to moire - blind reviews r174, both; paler bars, 132 grey, then laid a white grid over a dark train seen from a saloon - r175) */
      g.fillStyle = 'rgba(140,144,148,0.75)'; for (let k = 0; k < N; k += 16) for (let j = 0; j < N; j += 16) g.fillRect(k, j, 1, 1);
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 16; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
      const o = m.material.map; if (o) { tex.repeat.copy(o.repeat); tex.offset.copy(o.offset); tex.flipY = o.flipY; } }
    m.material.map = tex; m.material.transparent = true; m.material.alphaTest = 0; m.material.depthWrite = false;   /* (blended, not alpha-tested: the cut 1 px bars crawled into moire at a distance - graphics review r8) */ m.material.side = THREE.DoubleSide; m.material.metalness = 0.5; m.material.roughness = 0.5; m.material.needsUpdate = true; n++;
    fenceFrame(THREE, m);
  });
  return n;
}

/* the track-wall stencil, 'DANGER (bolt) LIVE RAIL (bolt)' twice, as tools/assets_tex.py tex_danger lays it out; the bolt is drawn, as no font here has one */
function enamelPanels() {
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), pw = W / 4, sh = H / 3;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const t = 0.95 + rnd() * 0.08, x0 = i * pw, y0 = j * sh, gr = g.createLinearGradient(x0, 0, x0 + pw, 0);
    /* the pressed rib: brighter at its crown, falling off to the joints */
    for (const [f, k] of [[0, 0.9], [0.5, 1], [1, 0.9]]) { const v = Math.round(Math.min(255, 236 * t * k)); gr.addColorStop(f, `rgb(${v},${v},${v})`); }
    g.fillStyle = gr; g.fillRect(x0, y0, pw, sh);
    /* weathering: soft streaks along the sheet, darker towards its lower end */
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(70,64,58,${0.015 + rnd() * 0.03})`; g.fillRect(x0 + rnd() * pw, y0, 2 + rnd() * 10, sh); }
    const dg = g.createLinearGradient(0, y0, 0, y0 + sh); dg.addColorStop(0, 'rgba(60,55,50,0)'); dg.addColorStop(1, 'rgba(60,55,50,0.06)'); g.fillStyle = dg; g.fillRect(x0, y0, pw, sh);
  }
  for (let k = 0; k < 2500; k++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2); }
  g.fillStyle = 'rgb(118,118,116)'; for (let i = 0; i <= 4; i++) g.fillRect(i * pw - 2, 0, 4, H);   /* the joints between sheets, both ways */
  g.fillStyle = 'rgb(168,168,166)'; for (let j = 0; j <= 3; j++) g.fillRect(0, j * sh - 1.5, W, 3);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (const [fx, fy] of [[0.12, 0.08], [0.88, 0.08], [0.12, 0.92], [0.88, 0.92]]) {   /* fixings */
    const x = (i + fx) * pw, y = (j + fy) * sh; g.fillStyle = 'rgb(150,150,148)'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); g.fillStyle = 'rgb(225,225,222)'; g.beginPath(); g.arc(x - 0.8, y - 0.8, 1.4, 0, 7); g.fill(); }
  return c;
}

/** The fronts of the platforms were built twice in one plane, once in stone and once in tile: each shut the other's light out when the hall was baked, and every platform in the city stood on a
 *  pure black wall, the biggest dark shape in the hall views (blind reviews r137). One tiled face now, lit by the baked light of the DANGER boards that hang 3 mm in front of it all the way along,
 *  dirtied with brake dust from the bed up. The boards are the guide to where the fronts are: a plane with no board (against a wall) is left alone. */
function pitFaces(tpl) {
  const by = (nm) => { const L = []; tpl.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && o.material && o.material.name === nm) L.push(o); }); return L; };
  const board = by('stencil_danger')[0], tile = by('tile_white')[0], stone = by('platform_stone'); if (!board || !tile || !board.geometry.attributes.uv1 || !board.geometry.index) return 0;
  const B = board.geometry.attributes, I = board.geometry.index, quads = [];
  for (let t = 0; t + 5 < I.count; t += 6) { const four = [...new Set([0, 1, 2, 3, 4, 5].map((k) => I.getX(t + k)))]; if (four.length !== 4) continue; const ys = four.map((i) => B.position.getY(i)), zs = four.map((i) => B.position.getZ(i)), y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs); if (y1 - y0 < 0.05 || z1 - z0 < 0.2) continue;
    const at = (y, z) => { const i = four.find((q) => Math.abs(B.position.getY(q) - y) < 1e-3 && Math.abs(B.position.getZ(q) - z) < 1e-3); return i == null ? null : [B.uv1.getX(i), B.uv1.getY(i)]; }; const q = { x: B.position.getX(four[0]), nx: B.normal ? Math.sign(B.normal.getX(four[0])) : 1, y0, y1, z0, z1, a: at(y0, z0), b: at(y0, z1), c: at(y1, z1), d: at(y1, z0) }; if (q.a && q.b && q.c && q.d) quads.push(q); }
  if (!quads.length) return 0; const planes = [...new Set(quads.map((q) => q.x.toFixed(3)))].map(Number);
  /* take the old faces out, noting how the tile's picture was laid on (linear in z and y) and how far up and down it ran */
  const lay = new Map(); for (const o of [tile, ...stone]) { const g = o.geometry, P = g.attributes.position, U = g.attributes.uv, J = g.index; if (!J) continue; const keep = [];
    for (let t = 0; t < J.count; t += 3) { const v = [J.getX(t), J.getX(t + 1), J.getX(t + 2)], x = P.getX(v[0]), pl = planes.find((p) => Math.abs(p - x) < 0.006); if (pl == null || v.some((i) => Math.abs(P.getX(i) - x) > 1e-3 || P.getY(i) > 0.75)) { keep.push(...v); continue; }
      if (o !== tile) { continue; } const [a, b, c] = v.map((i) => [P.getZ(i), P.getY(i), U ? U.getX(i) : 0, U ? U.getY(i) : 0]), D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); let L = lay.get(pl); if (!L) lay.set(pl, L = { x, y0: 9, y1: -9 }); for (const p of [a, b, c]) { L.y0 = Math.min(L.y0, p[1]); L.y1 = Math.max(L.y1, p[1]); }
      if (!L.uv && Math.abs(D) > 1e-6) { const co = [2, 3].map((k) => { const e = b[k] - a[k], h = c[k] - a[k], dz = (e * (c[1] - a[1]) - h * (b[1] - a[1])) / D, dy = (h * (b[0] - a[0]) - e * (c[0] - a[0])) / D; return [a[k] - dz * a[0] - dy * a[1], dz, dy]; }); L.uv = (z, y) => co.map((q) => q[0] + q[1] * z + q[2] * y); } }
    if (keep.length !== J.count) g.setIndex(keep); }
  const V = { position: [], normal: [], uv: [], uv1: [], color: [] }, idx = []; let n = 0;
  for (const q of quads) { const L = lay.get(planes.find((p) => Math.abs(p - q.x) < 5e-4)); if (!L || !L.uv) continue; const ys = [L.y0, q.y0, q.y1, L.y1], lo = [q.a, q.b], hi = [q.d, q.c], tone = [[0.17, 0.16, 0.15], [0.34, 0.325, 0.31], [0.46, 0.45, 0.43], [0.58, 0.57, 0.55]];
    ys.forEach((y, r) => [q.z0, q.z1].forEach((z, e) => { V.position.push(L.x, y, z); V.normal.push(q.nx, 0, 0); V.uv.push(...L.uv(z, y)); V.uv1.push(...(r < 2 ? lo : hi)[e]); V.color.push(...tone[r]); })); for (let r = 0; r < 3; r++) { const i = n + 2 * r; idx.push(i, i + 1, i + 3, i, i + 3, i + 2); } n += 8; }
  if (!n) return 0; const G = board.geometry.constructor, A = tile.geometry.attributes.position.constructor, g = new G(); for (const [k, a] of Object.entries(V)) g.setAttribute(k, new A(new Float32Array(a), k.startsWith('uv') ? 2 : 3)); g.setIndex(idx);
  const m = tile.material.clone(); m.name = 'platform_face'; m.vertexColors = true; m.roughness = 0.7; const f = new tile.constructor(g, m); f.name = 'platform_front'; f.castShadow = false; f.receiveShadow = true; (board.parent || tpl).add(f); return n / 8;
}
function dangerStencil() {   /* bitumen-black boards by a railway: greyed with brake dust along the top and up from the bed, a joint and its bolts every half length, scuffs, runs of rust under the bolts.
     One flat near-black, it read as a void with letters on it (blind reviews r137) */
  const w = 2048, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); let sd = 41; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  g.fillStyle = 'rgb(66,66,69)'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 60; k++) { const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 120, l = rnd() < 0.5, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, l ? 'rgba(112,106,98,0.3)' : 'rgba(26,26,29,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; for (const o of [-w, 0, w]) { g.save(); g.translate(o, 0); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); } }
  g.fillStyle = 'rgb(222,184,36)'; g.font = 'bold 68px Arial, Helvetica, sans-serif'; g.textBaseline = 'middle';
  const bolt = (x) => { g.beginPath(); [[12, -32], [-12, 4], [2, 4], [-10, 32], [16, -6], [2, -6], [12, -32]].forEach(([dx, dy], i) => (i ? g.lineTo : g.moveTo).call(g, x + dx, h / 2 + dy)); g.fill(); };
  const parts = ['DANGER', null, 'LIVE RAIL', null], gap = 44, bw = 28;
  const tw = parts.reduce((t, p) => t + (p ? g.measureText(p).width : bw) + gap, -gap);
  for (let k = 0; k < 2; k++) { let x = w * (0.25 + 0.5 * k) - tw / 2; for (const p of parts) { if (p) { g.fillText(p, x, h / 2 + 2); x += g.measureText(p).width + gap; } else { bolt(x + bw / 2); x += bw + gap; } } }
  for (const [y0, y1, a] of [[0, 34, 0.5], [h, h - 58, 0.55]]) { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, `rgba(118,104,88,${a})`); gr.addColorStop(1, 'rgba(118,104,88,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  for (let k = 0; k < 140; k++) { const x = rnd() * w, L = 14 + rnd() * 60, y = rnd() * 30; const gr = g.createLinearGradient(0, y, 0, y + L); const l = rnd() < 0.6; gr.addColorStop(0, l ? 'rgba(126,116,102,0.22)' : 'rgba(18,18,20,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, 1.5 + rnd() * 5, L); }
  for (let k = 0; k < 70; k++) { g.strokeStyle = `rgba(150,146,140,${0.12 + rnd() * 0.2})`; g.lineWidth = 0.8 + rnd(); const x = rnd() * w, y = 20 + rnd() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 7); g.stroke(); }
  for (let k = 0; k < 9000; k++) { const v = rnd() < 0.5 ? 20 : 150; g.fillStyle = `rgba(${v},${v},${v},0.1)`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (const x of [0, w / 2]) { for (const o of x ? [x] : [0, w]) { g.fillStyle = 'rgb(16,16,18)'; g.fillRect(o - 2.5, 0, 5, h); g.fillStyle = 'rgba(150,146,140,0.5)'; g.fillRect(o + 2.5, 0, 1.5, h); }
    for (const dx of [-22, 22]) for (const y of [18, h - 18]) { const X = (x + dx + w) % w; const gr = g.createLinearGradient(0, y, 0, y + 46); gr.addColorStop(0, 'rgba(120,62,28,0.6)'); gr.addColorStop(1, 'rgba(120,62,28,0)'); g.fillStyle = gr; g.fillRect(X - 3, y, 6, 46); g.fillStyle = 'rgb(96,88,80)'; g.beginPath(); g.arc(X, y, 6, 0, 7); g.fill(); g.fillStyle = 'rgb(150,142,132)'; g.beginPath(); g.arc(X - 1.4, y - 1.6, 2.6, 0, 7); g.fill(); } }
  return c;
}

/* Pools of light on the platform under each ceiling fixture (graphics review r14: "the fixtures don't light the floor: no pools,
   no falloff"): the lightmap is soft and even, so each strip lamp and downlight lays an additive soft-edged pool on the floor -
   an ellipse along a strip, a disc under a downlight - sized by its height and kept to the floor. */
/* the platform clocks were blank white discs in a steel rim (the asset never drew a face): "a flat white disc" (blind review r146). A dial
   laid on each - hour marks, numerals at the quarters, hands at the hall's build time - just proud of the disc, lit like it */
let _clockTex = null;
function clockFaces(THREE, hg, meshes, M, inv) {
  const pts = [], v = new THREE.Vector3(), all = new THREE.Box3();
  for (const m of meshes) { const ms = Array.isArray(m.material) ? m.material : [m.material]; M.multiplyMatrices(inv, m.matrixWorld);
    if (m.geometry.boundingBox == null) m.geometry.computeBoundingBox(); all.union(m.geometry.boundingBox.clone().applyMatrix4(M));
    if (!ms.some((q) => q && q.name === 'sign_white')) continue; const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(M).clone()); }
  if (!pts.length || typeof document === 'undefined') return;
  const groups = []; for (const q of pts) { const g = groups.find((G) => G.c.distanceTo(q) < 0.5); if (g) { g.p.push(q); g.c.multiplyScalar(g.p.length - 1).add(q).multiplyScalar(1 / g.p.length); } else groups.push({ c: q.clone(), p: [q] }); }
  if (!_clockTex) { const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), R = N / 2, d = new Date();
    g.fillStyle = '#f3f1ea'; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
    g.strokeStyle = '#1b1c1e'; for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2, big = k % 5 === 0; g.lineWidth = big ? 7 : 2; g.beginPath(); g.moveTo(R + Math.sin(a) * R * (big ? 0.76 : 0.86), R - Math.cos(a) * R * (big ? 0.76 : 0.86)); g.lineTo(R + Math.sin(a) * R * 0.93, R - Math.cos(a) * R * 0.93); g.stroke(); }
    g.fillStyle = '#1b1c1e'; g.font = 'bold 34px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; [[12, 0], [3, 1], [6, 2], [9, 3]].forEach(([t, k]) => g.fillText(String(t), R + Math.sin(k * Math.PI / 2) * R * 0.6, R - Math.cos(k * Math.PI / 2) * R * 0.6 + 2));
    const hand = (a, len, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(R - Math.sin(a) * R * 0.12, R + Math.cos(a) * R * 0.12); g.lineTo(R + Math.sin(a) * R * len, R - Math.cos(a) * R * len); g.stroke(); };
    const mi = d.getMinutes(), h = (d.getHours() % 12) + mi / 60;
    hand(h / 12 * Math.PI * 2, 0.5, 10, '#1b1c1e'); hand(mi / 60 * Math.PI * 2, 0.78, 7, '#1b1c1e'); hand(((d.getSeconds() + 17) % 60) / 60 * Math.PI * 2, 0.82, 2.5, '#c8341f');
    g.fillStyle = '#1b1c1e'; g.beginPath(); g.arc(R, R, 9, 0, 7); g.fill();
    { const sh = g.createRadialGradient(R, R * 0.9, R * 0.7, R, R, R); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.75, 'rgba(20,18,14,0.12)'); sh.addColorStop(1, 'rgba(20,18,14,0.5)');
      g.fillStyle = sh; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill(); }   /* the rim's shadow on the dial: it stands proud, so the dial sits down in it */
    _clockTex = new THREE.CanvasTexture(c); _clockTex.colorSpace = THREE.SRGBColorSpace; _clockTex.anisotropy = 4; }
  const mid = all.getCenter(new THREE.Vector3()), mat = new THREE.MeshStandardMaterial({ name: 'clock_face', map: _clockTex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const G of groups) { if (G.p.length < 12) continue;
    const bb = new THREE.Box3().setFromPoints(G.p), sz = bb.getSize(new THREE.Vector3()), ax = sz.x <= sz.y && sz.x <= sz.z ? 'x' : sz.y <= sz.z ? 'y' : 'z';
    const r = Math.max(...['x', 'y', 'z'].filter((k) => k !== ax).map((k) => sz[k])) / 2; if (r < 0.1 || r > 0.4) continue;
    const n = new THREE.Vector3(); n[ax] = Math.sign(mid[ax] - G.c[ax]) || 1;
    const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 40), mat), at = bb.getCenter(new THREE.Vector3()); at[ax] = n[ax] > 0 ? bb.max[ax] : bb.min[ax];
    face.position.copy(at).addScaledVector(n, 0.002); face.lookAt(at.clone().add(n)); face.name = 'clock_face'; face.userData.noBake = true; hg.add(face);
    /* depth (blind reviews r236: "the clock and posters have no frame depth"): a rounded steel bezel standing 3 cm proud round the dial, and a glass over it
       carrying a crescent of the hall's light */
    const bez = new THREE.Mesh(new THREE.TorusGeometry(r * 0.985, 0.022, 10, 48), clockBezel(THREE)); bez.position.copy(at).addScaledVector(n, 0.012); bez.lookAt(at.clone().add(n));
    bez.name = 'clock_bezel'; bez.userData.noBake = true; bez.castShadow = true; hg.add(bez);
    const gl = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 40), clockGlass(THREE)); gl.position.copy(at).addScaledVector(n, 0.02); gl.lookAt(at.clone().add(n));
    gl.name = 'clock_glass'; gl.userData.noBake = true; gl.renderOrder = 2; hg.add(gl); }
}
let _bezMat = null, _glassMat = null;
function clockBezel(THREE) { return _bezMat || (_bezMat = new THREE.MeshStandardMaterial({ name: 'clock_bezel', color: 0x2a2c30, metalness: 0.6, roughness: 0.35 })); }
function clockGlass(THREE) {
  if (_glassMat) return _glassMat;
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = 'rgba(200,210,220,0.06)'; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(64, 64, 62, 0, 7); g.clip(); const hl = g.createLinearGradient(20, 10, 70, 60); hl.addColorStop(0, 'rgba(255,255,255,0.5)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.beginPath(); g.arc(64, 64, 58, Math.PI * 1.05, Math.PI * 1.7); g.arc(76, 76, 58, Math.PI * 1.7, Math.PI * 1.05, true); g.fill(); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (_glassMat = new THREE.MeshBasicMaterial({ name: 'clock_glass', map: t, transparent: true, depthWrite: false, toneMapped: false }));
}

let _poolTex = null;
function lightPools(THREE, hg, meshes, M, inv, FY, inFloor, info) {
  if (!_poolTex && typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) { const t = i / 10, a = Math.pow(1 - t, 3.2) * (1 - 0.15 * t);   /* (steeper, 3.2 from 2.2, with the centre brighter below: a bright core that falls away reads as a pool, an even lift does not - blind reviews r142, r143: "no pooling under the fixtures") */ gr.addColorStop(t, `rgba(255,255,255,${a.toFixed(3)})`); }
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); _poolTex = new THREE.CanvasTexture(c); _poolTex.colorSpace = THREE.SRGBColorSpace; }
  if (!_poolTex) return;
  const pos = [], uv = [], col = [], idx = [], v = new THREE.Vector3(), halo = [], discs = [], fixW = [];
  for (const m of meshes) {
    const mn = m.material.name || ''; if (!/^(strip_light|lamp_warm)$/.test(mn)) continue; const warm = mn === 'lamp_warm';
    M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position;
    if (!warm) for (const grp of quadGroups(m.geometry)) { if (grp.length !== 4) continue;   // a soft glow on the ceiling round each strip's face: the strips were flat white bars with no bloom (graphics review r18)
      const c4 = grp.map((i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M)), cen = c4.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(0.25);
      const pr = []; for (let a = 0; a < 4; a++) for (let b2 = a + 1; b2 < 4; b2++) pr.push(c4[b2].clone().sub(c4[a])); pr.sort((p1, p2) => p1.length() - p2.length());   // (corners in any order: the two shortest pairs are the ends, the next two the sides, the longest the diagonals)
      const e1 = pr[2], e2 = pr[0]; if (e1.length() < 0.05 || e2.length() < 0.02 || Math.abs(e1.clone().normalize().dot(e2.clone().normalize())) > 0.2) continue;
      const nrm = e1.clone().cross(e2).normalize(); if (Math.abs(nrm.y) < 0.3) continue; if (nrm.y > 0) nrm.negate();
      const [U, W] = e1.length() >= e2.length() ? [e1, e2] : [e2, e1], hu = U.length() / 2 + 0.06, hw = W.length() / 2 + 0.17, u = U.clone().normalize(), w = W.clone().normalize();
      const at = cen.clone().addScaledVector(nrm, 0.01), dup = halo.findIndex((h) => Math.hypot(h[0].x - at.x, h[0].z - at.z) < 0.06 && Math.abs(h[0].y - at.y) < 0.2);   // (a box's top and bottom faces: one halo, at the lower)
      if (dup >= 0) { if (at.y < halo[dup][0].y) halo[dup][0] = at; continue; }
      halo.push([at, u, w, hu, hw, U.length() / (2 * hu), W.length() / (2 * hw)]); }
    const boxes = quadGroups(m.geometry).map((grp) => { const bx = [Infinity, -Infinity, Infinity, -Infinity, 0, grp.length];
      for (const i of grp) { v.fromBufferAttribute(P, i).applyMatrix4(M); bx[0] = Math.min(bx[0], v.x); bx[1] = Math.max(bx[1], v.x); bx[2] = Math.min(bx[2], v.z); bx[3] = Math.max(bx[3], v.z); bx[4] += v.y; } return bx; });
    for (let merged = true; merged;) { merged = false;   // a fixture's faces may not share corners: one pool per fixture, not one per face
      for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length; j++) { const A = boxes[i], B = boxes[j];
        if (A[0] <= B[1] + 0.1 && B[0] <= A[1] + 0.1 && A[2] <= B[3] + 0.1 && B[2] <= A[3] + 0.1) { boxes[i] = [Math.min(A[0], B[0]), Math.max(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[3], B[3]), A[4] + B[4], A[5] + B[5]]; boxes.splice(j, 1); merged = true; break; } } }
    for (const [x0, x1, z0, z1, ys, nv] of boxes) {
      const y = ys / nv, h = y - FY; if (h < 1.5 || h > 9) continue;
      if (warm && x1 - x0 < 0.8 && z1 - z0 < 0.8) { let ymin = Infinity; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); if (v.x >= x0 - 0.01 && v.x <= x1 + 0.01 && v.z >= z0 - 0.01 && v.z <= z1 + 0.01) ymin = Math.min(ymin, v.y); } if (y - ymin < 0.08) discs.push([(x0 + x1) / 2, ymin - 0.012, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2]); }
      /* a run of close-set fixtures: their pools stack additively into one white stripe (graphics review r16: "the Hillhead opposite edge blows out"), so share the light between the pools that overlap */
      /* (measured between the fixtures' outlines, not their centres: long strips set end to end are 4 m apart centre to centre, yet their pools met and doubled - graphics review r56: "the 01 trackside wall is blown out") */
      const rf = warm ? 0.55 : 0.42, rr = h * rf; let over = 0;   /* (strips 0.42 from 0.6: wide, their pools merged along the platform into one even wash that blew the floor at the edge out - blind reviews r139, r140) */ for (const O of boxes) { if (O[0] === x0 && O[2] === z0 && O[1] === x1 && O[3] === z1) continue;
        const gx = Math.max(0, O[0] - x1, x0 - O[1]), gz = Math.max(0, O[2] - z1, z0 - O[3]), d = Math.hypot(gx, gz); if (d < rr * 1.2) over += 1 - d / (rr * 1.2); }
      const share = 1 / (1 + over);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (!warm) fixW.push([cx, y, cz, x1 - x0, z1 - z0, share]); if (!inFloor(cx, cz)) continue;
      const r = h * rf, hx = (x1 - x0) / 2 + r, hz = (z1 - z0) / 2 + r, k = (warm ? [1.0, 0.82, 0.6] : [0.85, 0.9, 1.0]).map((c) => c * (warm ? 0.34 : 0.24) * Math.min(1, 4 / h) * share);
      const b = pos.length / 3, Y = FY + 0.006;   /* (strip pools 0.2 from 0.12: blind reviews r86 - r92 all saw "no pools of light under the fixtures") */
      /* clip each side back to the floor's edge: the pool lies flat at platform height, so past the platform edge it hung in mid-air over the trackbed, a glowing sheet
         (graphics review r56: "the 01 trackside wall is blown out"). The falloff keeps its centre: the UVs are cut with the quad */
      const side = (sx, sz, ext) => { let e = ext; const ok = (t) => [-0.4, 0, 0.4].some((f) => inFloor(cx + sx * t + (sz ? hx * f : 0), cz + sz * t + (sx ? hz * f : 0))); while (e > 0.2 && !ok(e)) e -= 0.15; return e; };
      const ex0 = side(-1, 0, hx), ex1 = side(1, 0, hx), ez0 = side(0, -1, hz), ez1 = side(0, 1, hz), ua = 0.5 - ex0 / (2 * hx), ub = 0.5 + ex1 / (2 * hx), va = 0.5 - ez0 / (2 * hz), vb = 0.5 + ez1 / (2 * hz);
      pos.push(cx - ex0, Y, cz - ez0, cx + ex1, Y, cz - ez0, cx + ex1, Y, cz + ez1, cx - ex0, Y, cz + ez1); uv.push(ua, va, ub, va, ub, vb, ua, vb); for (let j = 0; j < 4; j++) col.push(...k);
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }
  for (let i = halo.length - 1; i >= 0; i--) { const [c, u, w, hu, hw, fu, fw] = halo[i];   // a face over others (a long top face spanning two strips and the gap between): only the lowest faces glow
    if (halo.some((g, j) => j !== i && g[0].y < c.y - 0.004 && Math.abs((g[0].x - c.x) * u.x + (g[0].z - c.z) * u.z) < hu * fu && Math.abs((g[0].x - c.x) * w.x + (g[0].z - c.z) * w.z) < hw * fw)) halo.splice(i, 1); }
  /* the downlights' own glow on the ceiling round them, a soft warm ring fading out over 0.32 m: the strips had theirs, the discs were flat cream plates stuck on the soffit ("painted on" - blind review r146) */
  if (discs.length) {
    const dp = [], dc = [], di = [], N = 24, K = 0.055;   /* (at 0.11 the ceiling round a disc clipped to white while the disc itself stood at cream: "dimmer than their own halos" - review r140) */
    for (const [x, y, z, r] of discs) { const b = dp.length / 3;
      for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); dp.push(x + ca * r * 0.92, y, z + sa * r * 0.92, x + ca * (r + 0.32), y, z + sa * (r + 0.32)); dc.push(K, K * 0.86, K * 0.66, 1, 0, 0, 0, 0); }
      for (let k = 0; k < N; k++) { const i0 = b + k * 2, o0 = i0 + 1, i1 = b + ((k + 1) % N) * 2, o1 = i1 + 1; di.push(i0, o0, o1, i0, o1, i1); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(dc, 4)); dg.setIndex(di);
    const dm = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ name: 'light_halo', vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    dm.name = 'light_halo_disc'; dm.renderOrder = 0; dm.userData.noBake = true; hg.add(dm); }
  if (halo.length) {   /* each strip's light on the ceiling round it: a tight glow and a wide faint wash, falling off by distance from the fitting with round corners, laid on the vault itself. (One narrow ring with square ends, at the height of the
       strip's face, was "a narrow halo card with hard-cut ends" that lit nothing: reviews r138, both. K 0.16 clipped the tiles beside the strips to flat white - r125, r126) */
    const hp = [], hc = [], hi = [], D = [0, 0.03, 0.07, 0.12, 0.2, 0.32, 0.5, 0.75, 1.05, 1.4, 1.8, 2.3, 2.8], C = 6, N = C * 4, K = (d) => 0.06 * Math.exp(-d / 0.1) + 0.05 * Math.pow(1 - d / 2.8, 1.7);   /* (the wash 2.8 m wide, from 1.4: the strips hang 3 m apart, and between them the ceiling went near black in bands, "zebra" - reviews r139, three of four) */
    for (const [c, u, w, hu, hw, fu, fw] of halo) { const b = hp.length / 3, iu = hu * fu - 0.02, iw = hw * fw - 0.01;
      for (const d of D) for (let q = 0; q < 4; q++) for (let k = 0; k < C; k++) { const a = (q + k / (C - 1)) * Math.PI / 2, su = q === 0 || q === 3 ? 1 : -1, sw = q < 2 ? 1 : -1, p = c.clone().addScaledVector(u, su * iu + Math.cos(a) * d).addScaledVector(w, sw * iw + Math.sin(a) * d);
        const at = (x) => ceilingAtHallX(info, x), y = info && info.ceilingY != null ? Math.min(at(p.x), (at(p.x - 0.3) + at(p.x + 0.3)) / 2) - 0.014 : c.y,   /* (where the vault curves down to the wall it is built of flat panels, which hang a little inside the curve: on the curve itself the wash went in and out of them in scallops) */ fall = info && info.ceilingY != null ? Math.max(0, Math.min(1, (at(p.x) - info.ceilingY + 0.75) / 0.6)) : 1, v = d >= 2.8 ? 0 : K(d) * fall;   /* (and none of it low on the curve, where the panels are steepest and it still cut in and out in wedges - reviews r140, all four) */ hp.push(p.x, y > c.y + 0.4 || !(y > 0) ? c.y : y, p.z); hc.push(v, v, v * 1.06, 1); }
      for (let r = 0; r + 1 < D.length; r++) for (let k = 0; k < N; k++) { const i0 = b + r * N + k, i1 = b + r * N + (k + 1) % N; hi.push(i0, i0 + N, i1 + N, i0, i1 + N, i1); } }
    const hg_ = new THREE.BufferGeometry(); hg_.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg_.setAttribute('color', new THREE.Float32BufferAttribute(hc, 4)); hg_.setIndex(hi);
    const hm = new THREE.Mesh(hg_, new THREE.MeshBasicMaterial({ name: 'light_halo', vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    hm.name = 'light_halo'; hm.renderOrder = 0; hm.userData.noBake = true; hg.add(hm); }
  try { wallScallops(THREE, hg, meshes, inv, FY, fixW); } catch (e) { console.warn('[sim] wall scallops', e && e.message); }
  if (!idx.length) return;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ name: 'light_pool', map: _poolTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: false }));
  mesh.name = 'light_pool'; mesh.renderOrder = -8;   /* (before the contact shadows: drawn after them, the added light washed out the shade under people - graphics review r18) */ mesh.userData.noBake = true; hg.add(mesh);
}

/* the strips' light on the nearest wall: a scallop, bright under the fitting and fanning out and down to nothing. Floor pools alone left the walls evenly lit, so the
   fittings did not read as the source of the light (blind reviews r166, r167: "almost no light pooling on the walls under the fittings") */
export const SCALLOP = { reach: 6, drop: 0.12, height: 2.1, spread: 0.3, k: 0.25 };   /* (k 0.42 still washed the Govan wall near white round its poster - blind reviews r171, both) */
let _scallopTex = null;
function wallScallops(THREE, hg, meshes, inv, FY, fixW) {
  if (!fixW.length || typeof document === 'undefined') return;
  if (!_scallopTex) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const u = (i + 0.5) / 64 - 1, t = (j + 0.5) / 128;   /* t: 0 at the top edge, 1 at the foot */
      const w = 0.35 + 0.65 * Math.sqrt(t), r = Math.abs(u) / w, f = Math.min(1, t / 0.34), a = Math.max(0, 1 - r * r) * Math.pow(1 - t, 1.5) * f * f * (3 - 2 * f);   /* (it comes in over the top third: over the top 6 per cent it began at a line, a pale rectangle stuck on the columns - reviews r139, both) */
      const o = (j * 128 + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.round(255 * a); }
    g.putImageData(im, 0, 0); _scallopTex = new THREE.CanvasTexture(c); _scallopTex.colorSpace = THREE.SRGBColorSpace; }
  const toW = inv.clone().invert(), toL = inv, rc = new THREE.Raycaster(), S = SCALLOP;
  const solid = meshes.filter((m) => m.isMesh && m.material && !m.material.transparent && !/^(strip_light|lamp_warm|glass|light_|sign_|screen_|advert_|poster_)/.test(m.material.name || ''));   /* (the wall behind a poster, not the poster: its glow lay over the sheet and washed the picture out - blind reviews r267) */
  const pos = [], uv = [], col = [], idx = [], seen = [];
  for (const [cx, y, cz, sx, sz, share] of fixW) {
    const along = sx >= sz ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), len = Math.max(sx, sz), across = new THREE.Vector3(along.z, 0, along.x);
    for (const sgn of [-1, 1]) {
      const oL = new THREE.Vector3(cx, Math.max(FY + 1.8, y - 1.2), cz), dL = across.clone().multiplyScalar(sgn);
      const o = oL.clone().applyMatrix4(toW), d = oL.clone().add(dL).applyMatrix4(toW).sub(o).normalize(); rc.set(o, d); rc.far = S.reach * d.length();
      const hit = rc.intersectObjects(solid, false)[0]; if (!hit || !hit.face) continue;
      const hp = hit.point.clone().applyMatrix4(toL), nW = hit.face.normal.clone().transformDirection(hit.object.matrixWorld), nL = nW.applyMatrix4(new THREE.Matrix4().extractRotation(toL)).normalize();
      if (Math.abs(nL.y) > 0.45) continue; if (nL.dot(dL) > 0) nL.negate(); nL.y = 0; nL.normalize();
      const dist = Math.hypot(hp.x - cx, hp.z - cz); if (dist < 0.25) continue;
      if (seen.some((q) => Math.hypot(q[0] - hp.x, q[2] - hp.z) < 0.5 && Math.abs(q[1] - hp.y) < 0.5)) continue; seen.push([hp.x, hp.y, hp.z]);
      const top = Math.min(y - S.drop, hp.y + 0.9), H = Math.min(S.height, top - FY - 0.05); if (H < 0.6) continue;
      const half = len * 0.42 + S.spread + dist * 0.08, t = new THREE.Vector3(-nL.z, 0, nL.x), base = new THREE.Vector3(hp.x, 0, hp.z).addScaledVector(nL, 0.008);
      const nm = [].concat(hit.object.material)[hit.face.materialIndex || 0], kk0 = S.k * Math.sqrt(share) * Math.min(1, 2.8 / Math.max(0.6, dist)) * (/black|dark|charcoal/i.test((nm && nm.name) || '') ? 0.35 : 1);
      /* cut to the wall it falls on: on a 60 cm pillar a glow 2 m wide hung in the air either side of it, pale discs against the ceiling behind (blind reviews r265, all three) */
      const edge = (su) => { let e = half; for (; e > 0.05; e -= 0.08) { const o2 = oL.clone().addScaledVector(t, su * e).applyMatrix4(toW); rc.set(o2, d); rc.far = S.reach * dL.length(); const h2 = rc.intersectObjects([hit.object], false)[0]; if (h2 && Math.abs(h2.point.clone().applyMatrix4(toL).sub(hp).dot(nL)) < 0.05) break; } return Math.max(0, e); };
      const eL = edge(-1), eR = edge(1); if (eL + eR < 0.25) continue; const kk = kk0 * (eL + eR < 1.2 ? 0.6 : 1), b = pos.length / 3;   /* (a column's glow fills its face from edge to edge: at a wall's strength the face was a lit panel) */
      for (const [su, yy, vv] of [[-1, top, 1], [1, top, 1], [1, top - H, 0], [-1, top - H, 0]]) { const ex = su < 0 ? eL : eR, q = base.clone().addScaledVector(t, su * ex); pos.push(q.x, yy, q.z); uv.push(0.5 + su * ex / (2 * half), vv); col.push(kk * 0.9, kk * 0.94, kk); }
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }
  if (!idx.length) return;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ name: 'light_scallop', map: _scallopTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, toneMapped: false }));
  mesh.name = 'light_scallop'; mesh.renderOrder = 0; mesh.userData.noBake = true; mesh.userData.count = idx.length / 6; hg.add(mesh);
}

/* average the normals of coincident corners whose faces meet at a shallow angle (cos > minDot), so a faceted curve shades smoothly */
export function smoothNormals(geo, minDot = 0.8) {
  const P = geo.attributes.position, N = geo.attributes.normal, n = P.count, key = new Map(), src = new Float32Array(N.array);
  for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 200) + ',' + Math.round(P.getY(i) * 200) + ',' + Math.round(P.getZ(i) * 200); (key.get(k) || key.set(k, []).get(k)).push(i); }
  for (const ids of key.values()) { if (ids.length < 2) continue;
    for (const i of ids) { let x = 0, y = 0, z = 0; const ix = src[3 * i], iy = src[3 * i + 1], iz = src[3 * i + 2];
      for (const j of ids) { const jx = src[3 * j], jy = src[3 * j + 1], jz = src[3 * j + 2]; if (ix * jx + iy * jy + iz * jz > minDot) { x += jx; y += jy; z += jz; } }
      const l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); } }
  N.needsUpdate = true;
}

/* posts and rails for a fence panel (each 4 vertices of the mesh, one quad): the weld mesh alone, unframed, read as
 * a debug grid hung in space (graphics review r18) */
let _fenceM = null;
/** the glass screen along the island's far edge (Hillhead, Buchanan Street) was a sheet of clear glass with no edges between bare posts: "posts read as loose poles", "glass nearly invisible" (reviews r138, both).
 *  It is given what such a screen has: a steel cap along the top, a shoe along the floor, two rows of frosted squares at eye and waist height, the panes' joints, and a faint sheen */
let _screenM = null;
function islandScreen(THREE, m) {
  if (m.userData.framed) return; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, L = b.max.z - b.min.z, H = b.max.y - b.min.y; if (b.max.x - b.min.x > 0.05 || L < 20 || H < 1) return; m.userData.framed = true;
  if (!_screenM) { const W = 512, Hc = 416, c = document.createElement('canvas'); c.width = W; c.height = Hc; const g = c.getContext('2d'), px = W / 2, y = (h) => Hc - h * Hc / 1.61;   /* one pane, 2 m by 1.61 m */
    const gr = g.createLinearGradient(0, 0, 0, Hc); gr.addColorStop(0, 'rgba(214,224,228,0.2)'); gr.addColorStop(0.45, 'rgba(214,224,228,0.1)'); gr.addColorStop(1, 'rgba(214,224,228,0.05)'); g.fillStyle = gr; g.fillRect(0, 0, W, Hc);
    for (const [x, w, a] of [[70, 60, 0.1], [150, 18, 0.08], [330, 110, 0.07]]) { g.fillStyle = `rgba(235,240,242,${a})`; g.beginPath(); g.moveTo(x + 130, 0); g.lineTo(x + 130 + w, 0); g.lineTo(x + w - 40, Hc); g.lineTo(x - 40, Hc); g.fill(); }
    g.fillStyle = 'rgba(226,232,234,0.72)'; for (const h of [0.86, 1.36]) for (let i = 0; i < 13; i++) g.fillRect((0.1 + i * 0.15 - 0.025) * px, y(h + 0.025), 0.05 * px, 0.05 * Hc / 1.61);
    g.fillStyle = 'rgba(60,92,86,0.75)'; g.fillRect(0, 0, 4, Hc); g.fillRect(W - 4, 0, 4, Hc);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16;
    _screenM = { film: new THREE.MeshBasicMaterial({ name: 'screen_film', map: t, color: 0xc4c9cb, transparent: true, depthWrite: false, side: THREE.DoubleSide }), rail: new THREE.MeshStandardMaterial({ name: 'screen_rail', color: 0xb4b9bd, metalness: 0.25, roughness: 0.42 }) }; }
  const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, add = (g, mt, y, nm) => { const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); o.name = nm; o.userData.noBake = true; m.add(o); return o; };
  add(new THREE.BoxGeometry(0.075, 0.05, L), _screenM.rail, b.max.y + 0.015, 'screen_cap'); add(new THREE.BoxGeometry(0.09, 0.13, L), _screenM.rail, b.min.y + 0.065, 'screen_shoe');
  const f = new THREE.PlaneGeometry(L, H), U = f.attributes.uv, P = f.attributes.position; for (let i = 0; i < P.count; i++) U.setX(i, (z - P.getX(i)) / 2); add(f, _screenM.film, (b.min.y + b.max.y) / 2, 'screen_film').rotation.y = Math.PI / 2; m.children[m.children.length - 1].renderOrder = 2;
}
function fenceFrame(THREE, m) {
  if (m.userData.framed) return; m.userData.framed = true;
  const P = m.geometry.attributes.position; if (!P || P.count % 4) return;
  _fenceM = _fenceM || new THREE.MeshStandardMaterial({ name: 'fence_frame', color: 0x7d8288, metalness: 0.6, roughness: 0.45 });
  const v = (i) => new THREE.Vector3().fromBufferAttribute(P, i);
  for (let q = 0; q < P.count; q += 4) {
    const vs = [0, 1, 2, 3].map((k) => v(q + k)), y0 = Math.min(...vs.map((p) => p.y)), y1 = Math.max(...vs.map((p) => p.y)), lo = vs.filter((p) => p.y < (y0 + y1) / 2);
    if (lo.length !== 2) continue; const [A, B] = lo, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), H = y1 - y0; if (L < 1 || H < 0.3) continue;
    const yaw = Math.atan2(dx, dz), n = Math.max(1, Math.round(L / 2.5));
    for (let k = 0; k <= n; k++) { const t = k / n, post = new THREE.Mesh(new THREE.BoxGeometry(0.06, H + 0.04, 0.06), _fenceM); post.position.set(A.x + dx * t, y0 + H / 2, A.z + dz * t); post.rotation.y = yaw; post.name = 'fence_post'; m.add(post); }
    for (const [hy, th] of [[y1 + 0.01, 0.05], [y0 + 0.03, 0.04], [y0 + H * 0.5, 0.03]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(th * 0.8, th, L), _fenceM); r.position.set((A.x + B.x) / 2, hy, (A.z + B.z) / 2); r.rotation.y = yaw; r.name = 'fence_rail'; m.add(r); }
  }
}

/** The strip lights were one glowing box each, white edge to edge: "flat white bars", "pure-white bars with blown-out halos" (blind reviews r249,
 *  both). A fitting is an opal diffuser set in an aluminium body: here each box's lit face keeps a satin aluminium rim along its sides and
 *  a wider end cap, unlit, and the diffuser falls off a little toward its edges. The boxes are found by the vertices they share; each vertex
 *  is given its offset from its box's centre, in metres, across and along the box, and the box's half sizes. Runs once per geometry. */
export function stripFittings(THREE, root) {
  const done = new Set(), mats = new Map(); let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || Array.isArray(o.material) || !o.material || o.material.name !== 'strip_light') return;
    const g = o.geometry; if (!done.has(g) && !g.attributes.stripP) { done.add(g);
      const P = g.attributes.position, N = g.attributes.normal, c = P.count, par = new Int32Array(c), key = new Map();
      for (let i = 0; i < c; i++) par[i] = i;
      const f = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
      const un = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
      for (let i = 0; i < c; i++) { const k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000); if (key.has(k)) un(i, key.get(k)); else key.set(k, i); }
      const I = g.index; if (I) for (let t = 0; t < I.count; t += 3) { un(I.getX(t), I.getX(t + 1)); un(I.getX(t), I.getX(t + 2)); }
      const box = new Map();
      for (let i = 0; i < c; i++) { const r = f(i); let b = box.get(r); if (!b) box.set(r, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
        const v = [P.getX(i), P.getY(i), P.getZ(i)]; for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], v[a]); b[a + 3] = Math.max(b[a + 3], v[a]); } }
      const sp = new Float32Array(c * 2), sh = new Float32Array(c * 3);
      for (let i = 0; i < c; i++) { const b = box.get(f(i)), h = [0, 1, 2].map((a) => (b[a + 3] - b[a]) / 2), ax = [0, 1, 2].sort((p, q) => h[p] - h[q]);   /* thin, across, along */
        const v = [P.getX(i), P.getY(i), P.getZ(i)], m = [0, 1, 2].map((a) => (b[a] + b[a + 3]) / 2);
        sp[i * 2] = v[ax[1]] - m[ax[1]]; sp[i * 2 + 1] = v[ax[2]] - m[ax[2]];
        const nn = N ? Math.abs([N.getX(i), N.getY(i), N.getZ(i)][ax[0]]) : 1;
        sh[i * 3] = h[ax[1]]; sh[i * 3 + 1] = h[ax[2]]; sh[i * 3 + 2] = nn > 0.7 ? 1 : 0; }
      g.setAttribute('stripP', new THREE.BufferAttribute(sp, 2)); g.setAttribute('stripH', new THREE.BufferAttribute(sh, 3)); }
    const m0 = o.material; if (!m0.isMeshStandardMaterial) return;
    let m = mats.get(m0); if (!m) { m = m0.userData.stripFit ? m0 : m0.clone(); m.userData.stripFit = true;
      const prev = m0.onBeforeCompile, pk = m0.customProgramCacheKey ? m0.customProgramCacheKey() : '';
      m.onBeforeCompile = function (s, r) { if (prev) prev.call(this, s, r);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 stripP; attribute vec3 stripH; varying vec2 vSP; varying vec3 vSH;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = stripP; vSH = stripH;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSP; varying vec3 vSH;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float rw = min(0.026, 0.3 * vSH.x), ew = min(0.032, 0.08 * vSH.y), ax = abs(vSP.x), al = abs(vSP.y);
            float rim = max(smoothstep(vSH.x - rw - 0.002, vSH.x - rw + 0.001, ax), smoothstep(vSH.y - ew - 0.003, vSH.y - ew + 0.001, al));
            float body = max(rim, 1.0 - step(0.5, vSH.z));
            float prof = 1.0 - 0.32 * smoothstep(0.15, 1.0, ax / max(vSH.x - rw, 0.004)) - 0.1 * smoothstep(0.6, 1.0, al / max(vSH.y - ew, 0.01));
            totalEmissiveRadiance *= (1.0 - body) * prof;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.57, 0.6), body); }`);
      };
      m.customProgramCacheKey = () => pk + '|stripFit2'; m.needsUpdate = true; mats.set(m0, m); }
    o.material = m; n++;
  });
  return n;
}
