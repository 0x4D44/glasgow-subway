// 3D train: loads models/train.glb (A3) and splits it into two articulated car groups that are
// posed along the track by bogie chords. Falls back to a procedural box train if the GLB is missing.
// Model conventions (models/train.glb): units metres, origin at train centre on the rail head,
// front = -Z, +X = right when facing front, nodes: cab_eye, cab_screen, cab_speedo, door_L_n/door_R_n,
// headlight_*, interior_light_n, car_0 (front car) / car_1 (rear car).
import { roundArch, quadGroups } from './hall.js';
import { deskPanel, deskControls, deskPhone, cabTrim } from './cabdesk.js';
/** the saloon's lining: an arc of 1.085 m about a line 1.487 m up (tools/assets_train.py RI, CZ), built in strips 7 - 11 degrees wide whose corners showed along every panel joint of the dome */
const SKIN_ARCS = [1.0855, 1.1135, 1.12, 1.155];   // the body side's curves: the lining, the door leaves' outer face, the window frames' inner edge, the shell
/** a body part cut along those curves, whatever its node stands at (a door leaf's parts are drawn about the leaf's own centre) */
function skinRound(o) {
  o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, cx = -e[12], y0 = 1.487 - e[13]; for (const r of SKIN_ARCS) roundArch(o.geometry, () => ({ cx, y0, a: r, b: r, tol: 0.0025 }));
  if (!/^door_/.test(o.name)) return; const P = o.geometry.attributes.position, rub = o.material.name === 'rubber_black', shift = (R, d) => {
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) - cx, y = P.getY(i) - y0; if (y > 0) { const r = Math.hypot(x, y); if (Math.abs(r - R) < 0.0026) P.setXY(i, cx + x * (r + d) / r, y0 + y * (r + d) / r); } else if (Math.abs(Math.abs(x) - R) < 0.0026) P.setX(i, cx + x + Math.sign(x) * d); } };
  shift(SKIN_ARCS[0], rub ? 0.003 : 0.004); if (rub) shift(SKIN_ARCS[1], 0.001);   /* (the leaf's inner face a few millimetres back from the lining it slides behind, its seal a hair proud of it on both faces: level, they flickered through each other) */
  P.needsUpdate = true;
}
/** The black trims round the doors and windows are single sheets 3 mm off the white body, with nothing at their edges: the body showed between a trim and the opening's lining as a white hairline, broken into dashes
 *  ("dashed white hairlines sparkle along the door and window trims" - reviews r140, r141). Every open edge of a trim is turned in to the body and 9 mm past it. Returns the edges closed. */
export function trimEdges(o) {
  const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index; if (!P || !N || !I || g.userData.trimEdges) return 0; g.userData.trimEdges = true; const Y0 = 1.487, R1 = 1.1562, key = (i) => Math.round(P.getX(i) * 5e3) + ',' + Math.round(P.getY(i) * 5e3) + ',' + Math.round(P.getZ(i) * 5e3);
  const rad = (i) => { const x = P.getX(i), y = P.getY(i) - Y0; return y > 0 ? Math.hypot(x, y) : Math.abs(x); }, E = new Map();
  for (let t = 0; t + 2 < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (!v.every((i) => { const q = rad(i); return q > R1 && q < 1.17; })) continue; for (let q = 0; q < 3; q++) { const a = v[q], b = v[(q + 1) % 3], ka = key(a), kb = key(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka, e = E.get(k); if (e) e.n++; else E.set(k, { n: 1, a, b, c: v[(q + 2) % 3] }); } }
  const names = Object.keys(g.attributes); if (names.some((k) => g.attributes[k].isInterleavedBufferAttribute)) return 0; const add = {}, idx = Array.from(I.array); for (const k of names) add[k] = []; let n = P.count, made = 0;
  const inn = (i) => { const x = P.getX(i), y = P.getY(i) - Y0, q = rad(i), f = (q - 0.012) / q; return y > 0 ? [x * f, Y0 + y * f, P.getZ(i)] : [x - Math.sign(x) * 0.012, Y0 + y, P.getZ(i)]; };
  for (const e of E.values()) { if (e.n !== 1) continue; const A = [P.getX(e.a), P.getY(e.a), P.getZ(e.a)], B = [P.getX(e.b), P.getY(e.b), P.getZ(e.b)], C = [P.getX(e.c), P.getY(e.c), P.getZ(e.c)], Ai = inn(e.a), Bi = inn(e.b);
    const d = [0, 1, 2].map((k) => B[k] - A[k]), w = [0, 1, 2].map((k) => Ai[k] - A[k]); let nv = [d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]]; const l = Math.hypot(...nv); if (l < 1e-9) continue; nv = nv.map((q) => q / l); const flip = nv[0] * (C[0] - A[0]) + nv[1] * (C[1] - A[1]) + nv[2] * (C[2] - A[2]) > 0; if (flip) nv = nv.map((q) => -q);
    for (const [p, src] of [[A, e.a], [B, e.b], [Bi, e.b], [Ai, e.a]]) for (const k of names) { const T = g.attributes[k]; if (k === 'position') add[k].push(...p); else if (k === 'normal') add[k].push(N.getX(src), N.getY(src), N.getZ(src));   /* (lit as the face it belongs to: facing sideways, a sliver under a pixel wide caught the lamps edge-on, a dotted white line down every window rib - review r164) */ else for (let q = 0; q < T.itemSize; q++) add[k].push(T.getComponent(src, q)); }
    idx.push(...(flip ? [n, n + 2, n + 1, n, n + 3, n + 2] : [n, n + 1, n + 2, n, n + 2, n + 3])); n += 4; made++; }
  if (!made) return 0; for (const k of names) { const T = g.attributes[k], arr = new Float32Array(n * T.itemSize); for (let i = 0; i < T.count; i++) for (let q = 0; q < T.itemSize; q++) arr[i * T.itemSize + q] = T.getComponent(i, q); arr.set(add[k], T.count * T.itemSize); g.setAttribute(k, new T.constructor(arr, T.itemSize)); }
  g.setIndex(idx); return made;
}
const SHELL_ARC = () => ({ cx: 0, y0: 1.487, a: 1.085, b: 1.085 });
/** The perspex draught screens were built 3 cm in front of the seat-end panels, narrower than them and hanging 7 cm down their faces, so each one read as a loose sheet of glass laid over a dark box
 *  (blind reviews r265, r266): stand each on its panel's top edge, over its middle and as wide as it is. */
function seatScreens(o) {
  const P = o.geometry.attributes.position, ends = []; if (!P || P.count % 24 || !o.parent) return;
  const boxes = (Q, f) => { for (let i = 0; i + 23 < Q.count; i += 24) { const b = [9, -9, 9, -9, 99, -99]; for (let k = i; k < i + 24; k++) { const x = Q.getX(k), y = Q.getY(k), z = Q.getZ(k); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); b[4] = Math.min(b[4], z); b[5] = Math.max(b[5], z); } f(b, i); } };
  o.parent.traverse((q) => { if (q.isMesh && q.material && q.material.name === 'plastic_dark' && q.geometry.attributes.position.count % 24 === 0) boxes(q.geometry.attributes.position, (b) => { if (b[3] - b[2] > 0.9 && b[5] - b[4] < 0.06) ends.push(b); }); });
  /* a pane 10 mm thick, its top corner rounded on the aisle side, its outer edge following the bodyside in. (A plain rectangle of tint with no edge, fixing or frame, it "looked ghostly": reviews to r271. seatEnds gives it a steel frame) */
  const lim = (y) => { const h = y - 1.487; return h <= 0 ? 9 : Math.sqrt(Math.max(0, 1.05 * 1.05 - h * h)); }, pos = [], nor = [], list = [];
  boxes(P, (b) => { const zc = (b[4] + b[5]) / 2, xc = (b[0] + b[1]) / 2, s = Math.sign(xc), e = ends.find((q) => Math.abs((q[4] + q[5]) / 2 - zc) < 0.06 && Math.sign(q[0] + q[1]) === s); if (!e) return; const z = (e[4] + e[5]) / 2, xi = Math.min(Math.abs(e[0]), Math.abs(e[1])) + 0.012, y0 = e[3] - 0.004, y1 = b[3] + 0.03, R = 0.07, H = 0.005, rim = [];
    for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI / 2; rim.push([xi + R + Math.cos(a) * R, y1 - R - Math.sin(a) * R]); } const edge = [[xi, y0], ...rim]; for (let k = 0; k <= 6; k++) { const y = y1 - (y1 - y0) * k / 6; edge.push([Math.min(lim(y), Math.max(Math.abs(e[0]), Math.abs(e[1]))), y]); }
    const c = [xi + 0.15, (y0 + y1) / 2]; for (let k = 0; k < edge.length; k++) { const p = edge[k], q = edge[(k + 1) % edge.length]; for (const f of [-1, 1]) for (const v of f > 0 === s > 0 ? [c, q, p] : [c, p, q]) { pos.push(s * v[0], v[1], z + f * H); nor.push(0, 0, f); } }
    list.push({ s, z, rim: [[xi, y0], ...rim, [lim(y1) - 0.002, y1]], y0, xi, xo: Math.abs(s > 0 ? e[1] : e[0]) }); });
  if (list.length * 24 !== P.count) return; const g = o.geometry; for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); const A = P.constructor; g.setAttribute('position', new A(new Float32Array(pos), 3)); g.setAttribute('normal', new A(new Float32Array(nor), 3)); g.setAttribute('uv', new A(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(null); g.userData.screens = list; g.computeBoundingBox(); g.computeBoundingSphere();
}
/** The seat ends and the fronts under the seats were bare boxes of one near-black: "featureless near-black boxes with no trim, edge highlight or fixings" (reviews r138, both). Each end gets a speckled
 *  laminate panel let into either face with a fixing at each corner, a round aluminium nosing down its aisle edge and over the top, and a steel kick plate; each seat front its joints and a kick strip.
 *  o: a car's plastic_dark mesh, made of boxes of 24 points. Returns the mesh, or null */
/** the window lamps: a diffuser strip between two trim rails, cut off square with nothing on its ends. A cap across each, from rail to rail. o: a car's led_diffuser */
function lampCaps(THREE, o) {
  const st = o.parent.children.find((q) => q.isMesh && q.material && q.material.name === 'steel_bright'), P = o.geometry.attributes.position, I = o.geometry.index; if (!st || !I) return;
  const key = (i) => [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(), par = new Map(), find = (k) => { while (par.get(k) !== k) k = par.get(k); return k; }; for (let i = 0; i < P.count; i++) par.set(key(i), key(i));
  for (let t = 0; t < I.count; t += 3) { const a = find(key(I.getX(t))); for (const e of [1, 2]) par.set(find(key(I.getX(t + e))), a); }
  const B = new Map(), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { const k = find(key(i)); if (!B.has(k)) B.set(k, new THREE.Box3()); B.get(k).expandByPoint(v.fromBufferAttribute(P, i)); }
  const pos = [], nor = [], ix = []; for (const b of B.values()) { const c = b.getCenter(new THREE.Vector3()), s = Math.sign(c.x) || 1; if (b.max.z - b.min.z < 0.3) continue;
    for (const z of [b.min.z - 0.012, b.max.z + 0.012]) { const g = new THREE.BoxGeometry(0.052, 0.016, 0.026).rotateZ(-s * 0.876).translate(c.x - s * 0.002, c.y - 0.002, z), n = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const q of g.index.array) ix.push(q + n); g.dispose(); } }
  if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'lamp_cap', color: 0xa9aaab, roughness: 0.5, metalness: 0 })); m.name = o.name + '_caps'; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.receiveShadow = st.receiveShadow; o.parent.add(m);
}
/** Each saloon window was a square hole in the lining with no frame to it, its ends drawn in five or six straight steps: "visibly faceted polygons, with no frame or seal" (reviews r140, both). A black rubber seal round each,
 *  its corners rounded, following the bodyside's curve: a path in (metres up the arc, metres along the car), swept with a low rounded section that laps the lining and turns into the opening. o: a car's led_diffuser,
 *  whose strips stand 7 cm inside each window's ends (tools/assets_train.py) */
function windowSeals(THREE, o) {
  const P = o.geometry.attributes.position, I = o.geometry.index; if (!I) return; const RI = 1.085, YC = 1.487, D = Math.PI / 180, S0 = 7.5 * D * RI, S1 = 39.7 * D * RI, RC = 0.075;   /* (it runs up into the lamp housing, whose lip hangs to 38.7 degrees) */
  const key = (i) => [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(), par = new Map(), find = (k) => { while (par.get(k) !== k) k = par.get(k); return k; }; for (let i = 0; i < P.count; i++) par.set(key(i), key(i));
  for (let t = 0; t < I.count; t += 3) { const a = find(key(I.getX(t))); for (const e of [1, 2]) par.set(find(key(I.getX(t + e))), a); }
  const B = new Map(); for (let i = 0; i < P.count; i++) { const k = find(key(i)), b = B.get(k) || [9, -9, 0]; b[0] = Math.min(b[0], P.getZ(i)); b[1] = Math.max(b[1], P.getZ(i)); b[2] = Math.sign(P.getX(i)); B.set(k, b); }
  const SEC = [[0.0125, 0.0005], [0.0105, -0.0045], [0.005, -0.0065], [-0.001, -0.0055], [-0.0065, -0.001], [-0.007, 0.03]], pos = [], nor = [], ix = [], n3 = new THREE.Vector3(), ta = new THREE.Vector3(), tb = new THREE.Vector3();   /* (the section: out from the opening's edge, and proud of the lining) */
  for (const [za, zb, sg] of B.values()) { if (zb - za < 0.3) continue; const Z0 = za - 0.07, Z1 = zb + 0.07, path = [];
    const line = (s0, z0, s1, z1, ns, nz, n) => { for (let i = 0; i < n; i++) path.push([s0 + (s1 - s0) * i / n, z0 + (z1 - z0) * i / n, ns, nz]); }, arc = (sc, zc, a0) => { for (let i = 0; i < 8; i++) { const a = a0 + i / 8 * Math.PI / 2; path.push([sc + Math.cos(a) * RC, zc + Math.sin(a) * RC, Math.cos(a), Math.sin(a)]); } };
    line(S1, Z1, S0 + RC, Z1, 0, 1, 14); arc(S0 + RC, Z1 - RC, Math.PI / 2); line(S0, Z1 - RC, S0, Z0 + RC, -1, 0, 2); arc(S0 + RC, Z0 + RC, Math.PI); line(S0 + RC, Z0, S1, Z0, 0, -1, 14); path.push([S1, Z0, 0, -1]);
    /* (at a corner the section's outer edge runs on out to the square corner of the hole it covers) */
    const base = pos.length / 3, M = path.length, K = SEC.length, pt = (i, k) => { const [s, z, ns, nz] = path[Math.max(0, Math.min(M - 1, i))], [w, d] = SEC[k], cor = Math.min(Math.abs(ns), Math.abs(nz)) * 1.4142, e = w > 0.004 ? w + 0.022 * cor : w, a = (s + ns * e) / RI, r = RI + d; return [sg * Math.cos(a) * r, YC + Math.sin(a) * r, z + nz * e]; };
    for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) { const p = pt(i, k), q = pt(i + 1, k), q0 = pt(i - 1, k), u = pt(i, Math.min(K - 1, k + 1)), u0 = pt(i, Math.max(0, k - 1)); ta.set(q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]); tb.set(u[0] - u0[0], u[1] - u0[1], u[2] - u0[2]); n3.crossVectors(ta, tb).normalize(); if (n3.x * p[0] + n3.y * (p[1] - YC) > 0.02 * RI && k < K - 1) n3.negate(); pos.push(...p); nor.push(n3.x, n3.y, n3.z); }
    for (let i = 0; i + 1 < M; i++) for (let k = 0; k + 1 < K; k++) { const a = base + i * K + k, b = a + K; ix.push(a, b, a + 1, b, b + 1, a + 1); } }
  if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'window_seal', color: 0x46484c, roughness: 0.6, metalness: 0, side: THREE.DoubleSide })); m.name = o.name + '_seals'; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.receiveShadow = true; o.parent.add(m);
}
function seatEnds(THREE, o) {
  const P = o.geometry.attributes.position; if (P.count % 24) return null; const pos = [], nor = [], col = [], lam = [], luv = [], feet = [], fronts = [];
  const LAM = [0.155, 0.165, 0.175], ALU = [0.42, 0.43, 0.44], STEEL = [0.25, 0.254, 0.26], DARK = [0.012, 0.012, 0.014];
  const quad = (a, b, c, d, n, rgb, l = 0) => { const N = Array.isArray(n[0]) ? n : [n, n, n, n]; for (const [p, m] of [[a, N[0]], [b, N[1]], [c, N[2]], [a, N[0]], [c, N[2]], [d, N[3]]]) { pos.push(...p); nor.push(...m); col.push(...rgb); lam.push(l); luv.push(0, 0); } };
  for (let i = 0; i < P.count; i += 24) { let a = 99, b = -99, x = 0, y = -9; for (let k = i; k < i + 24; k++) { a = Math.min(a, P.getZ(k)); b = Math.max(b, P.getZ(k)); x += P.getX(k); y = Math.max(y, P.getY(k)); } if (b - a > 0.5 && y < 1.2) fronts.push([a, b, Math.sign(x)]); }
  for (let i = 0; i < P.count; i += 24) { const b = [9, -9, 9, -9, 99, -99]; for (let k = i; k < i + 24; k++) { const v = [P.getX(k), P.getY(k), P.getZ(k)]; for (let c = 0; c < 3; c++) { b[c * 2] = Math.min(b[c * 2], v[c]); b[c * 2 + 1] = Math.max(b[c * 2 + 1], v[c]); } }
    const sx = Math.sign(b[0] + b[1]), [x0, x1, y0, y1, z0, z1] = b;
    if (y1 - y0 > 0.9 && z1 - z0 < 0.06 && Math.abs(x1 - x0) > 0.3) {   /* a seat end */
      feet.push([x0, x1, z0, z1, 1]); const xa = sx > 0 ? x0 : x1, dir = sx, r = (z1 - z0) / 2 + 0.003, zc = (z0 + z1) / 2, w = x1 - x0;
      for (const f of [-1, 1]) { const zf = f < 0 ? z0 : z1, q = (u, y, d) => [xa + dir * u, y, zf + f * d], panel = (u0, u1, v0, v1, d, bev, rgb, l) => { const n = [0, 0, f], ord = (A) => (f * dir > 0 ? A : A.slice().reverse());
            quad(...ord([q(u0 + bev, v0 + bev, d), q(u1 - bev, v0 + bev, d), q(u1 - bev, v1 - bev, d), q(u0 + bev, v1 - bev, d)]), n, rgb, l);
            for (const [A, m] of [[[q(u0, v0, 0), q(u0 + bev, v0 + bev, d), q(u0 + bev, v1 - bev, d), q(u0, v1, 0)], [-dir * 0.7, 0, f * 0.7]], [[q(u1 - bev, v0 + bev, d), q(u1, v0, 0), q(u1, v1, 0), q(u1 - bev, v1 - bev, d)], [dir * 0.7, 0, f * 0.7]], [[q(u0 + bev, v1 - bev, d), q(u1 - bev, v1 - bev, d), q(u1, v1, 0), q(u0, v1, 0)], [0, 0.7, f * 0.7]], [[q(u0, v0, 0), q(u1, v0, 0), q(u1 - bev, v0 + bev, d), q(u0 + bev, v0 + bev, d)], [0, -0.7, f * 0.7]]]) quad(...ord(A), m, rgb, l); };
        panel(0.045, w - 0.015, y0 + 0.185, y1 - 0.045, 0.004, 0.006, LAM, 1); panel(0.03, w - 0.005, y0 + 0.012, y0 + 0.15, 0.003, 0.003, STEEL, -1);
        if (!fronts.some((v) => v[2] === sx && Math.abs((f < 0 ? v[1] : v[0]) - zf) < 0.06)) { const n = lam.length, rt = f > 0 ? 1 : -1, um = w / 2 + 0.015, a = um - 0.0875, e = um + 0.0875, ya = y1 - 0.27, yb = ya + 0.14, A = [[a, ya], [e, ya], [e, yb], [a, yb]].map(([u, y]) => q(u, y, 0.0052)); quad(...(f * dir > 0 ? A : A.slice().reverse()), [0, 0, f], [1, 1, 1], 2); for (let k = n; k < lam.length; k++) { luv[2 * k] = 0.5 + rt * (pos[3 * k] - (xa + dir * um)) / 0.175; luv[2 * k + 1] = (pos[3 * k + 1] - ya) / 0.14; } }   /* (the notice, on the face to the doorway) */
        for (const u of [0.075, w - 0.045]) for (const y of [y0 + 0.215, y1 - 0.075, y0 + 0.04, y0 + 0.122]) for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * Math.PI, e = (k + 1) / 10 * 2 * Math.PI, R = 0.0075, c = (t, d, m) => q(u + Math.cos(t) * R * m, y + Math.sin(t) * R * m, d), h = [0, 0, f], g = (t) => [dir * Math.cos(t) * 0.8, Math.sin(t) * 0.8, f * 0.6]; quad(c(a, 0.0045, 1), c(e, 0.0045, 1), c(e, 0.007, 0.35), c(a, 0.007, 0.35), [g(a), g(e), h, h], ALU); quad(c(a, 0.007, 0.35), c(e, 0.007, 0.35), c(e, 0.007, 0), c(a, 0.007, 0), h, DARK); } }
      /* the nosing: half a tube round the aisle edge, over the top as a cap */
      for (let k = 0; k < 10; k++) { const a = (k / 10 - 0.5) * Math.PI, e = ((k + 1) / 10 - 0.5) * Math.PI, c = (t, y) => [xa - dir * Math.cos(t) * r * 0.75, y, zc + Math.sin(t) * r], m = (t) => [-dir * Math.cos(t), 0, Math.sin(t)]; quad(c(a, y0 + 0.004), c(e, y0 + 0.004), c(e, y1 + 0.006), c(a, y1 + 0.006), [m(a), m(e), m(e), m(a)], ALU); }
      for (const f of [-1, 1]) { const zf = zc + f * r; quad([xa, y0 + 0.004, zf], [xa + dir * 0.022, y0 + 0.004, zf], [xa + dir * 0.022, y1 + 0.006, zf], [xa, y1 + 0.006, zf], [0, 0, f], ALU); quad([xa, y1 - 0.022, zf], [xa + dir * w, y1 - 0.022, zf], [xa + dir * w, y1 + 0.006, zf], [xa, y1 + 0.006, zf], [0, 0, f], ALU); }
      quad([xa - dir * r * 0.75, y1 + 0.006, zc - r], [xa + dir * w, y1 + 0.006, zc - r], [xa + dir * w, y1 + 0.006, zc + r], [xa - dir * r * 0.75, y1 + 0.006, zc + r], [0, 1, 0], ALU);
    } else if (x1 - x0 < 0.03 && y1 - y0 < 0.5 && z1 - z0 > 0.5) {   /* the front under a seat */
      feet.push([x0, x1, z0, z1, 0]); const xf = (sx > 0 ? x0 : x1) - sx * 0.002, n = Math.max(1, Math.round((z1 - z0) / 0.62)), nx = [-sx, 0, 0]; quad([xf, y0 + 0.006, z0], [xf, y0 + 0.006, z1], [xf, y0 + 0.07, z1], [xf, y0 + 0.07, z0], nx, STEEL, -1); quad([xf, y0 + 0.07, z0], [xf, y0 + 0.07, z1], [xf + sx * 0.002, y0 + 0.073, z1], [xf + sx * 0.002, y0 + 0.073, z0], [-sx * 0.5, 0.86, 0], STEEL);
      for (let k = 0; k < n; k++) { const a = z0 + (z1 - z0) * k / n + 0.008, e = z0 + (z1 - z0) * (k + 1) / n - 0.008; quad([xf, y0 + 0.085, a], [xf, y0 + 0.085, e], [xf, y1 - 0.02, e], [xf, y1 - 0.02, a], nx, LAM.map((v) => v * 0.55), 1); } } }
  /* the draught screens' frames: a steel tube up the aisle edge, round the corner and along the top to the wall, and a clamp either end of the foot */
  for (const q of o.parent.children) for (const w of (q.isMesh && q.geometry.userData.screens) || []) { const at = (p) => [w.s * p[0], p[1], w.z], A = w.rim, S = 10, r = 0.0085, T = A.map((_, i) => { const a = A[Math.max(0, i - 1)], b = A[Math.min(A.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [w.s * -(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0]; }), nv = (i, k) => { const a = k / S * 2 * Math.PI; return [T[i][0] * Math.cos(a), T[i][1] * Math.cos(a), Math.sin(a)]; };
    for (let i = 0; i + 1 < A.length; i++) for (let k = 0; k < S; k++) { const n = [nv(i, k), nv(i, k + 1), nv(i + 1, k + 1), nv(i + 1, k)], c = [i, i, i + 1, i + 1].map((e) => at(A[e])); quad(...c.map((v, e) => [v[0] + n[e][0] * r, v[1] + n[e][1] * r, v[2] + n[e][2] * r]), n, [0.62, 0.63, 0.64]); }
    for (const u of [w.xi + 0.075, w.xo - 0.09]) for (const f of [-1, 1]) { const X = [w.s * (u - 0.024), w.s * (u + 0.024)], y0 = w.y0, y1 = w.y0 + 0.046, za = w.z + f * 0.005, zb = w.z + f * 0.014; quad([X[0], y0, zb], [X[1], y0, zb], [X[1], y1, zb], [X[0], y1, zb], [0, 0, f], ALU); quad([X[0], y1, za], [X[1], y1, za], [X[1], y1, zb], [X[0], y1, zb], [0, 1, 0], ALU); for (const x of X) quad([x, y0, za], [x, y1, za], [x, y1, zb], [x, y0, zb], [Math.sign(x - w.s * u), 0, 0], ALU);
      for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * Math.PI, e = (k + 1) / 10 * 2 * Math.PI, c = (t, R, d) => [w.s * u + Math.cos(t) * R, y0 + 0.026 + Math.sin(t) * R, zb + f * d]; quad(c(a, 0.008, 0.002), c(e, 0.008, 0.002), c(e, 0.0035, 0.002), c(a, 0.0035, 0.002), [0, 0, f], STEEL); quad(c(a, 0.0035, 0.001), c(e, 0.0035, 0.001), c(e, 0, 0.001), c(a, 0, 0.001), [0, 0, f], DARK); } } }
  if (!pos.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aLam', lam, 1], ['aLuv', luv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const mt = new THREE.MeshStandardMaterial({ name: 'seat_end_trim', vertexColors: true, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
  const note = seatNotice(THREE); mt.onBeforeCompile = (sh) => { sh.uniforms.uNote = { value: note }; sh.vertexShader = 'attribute float aLam; attribute vec2 aLuv; varying vec2 vLuv; varying float vLam; varying vec3 vEndP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLam = aLam; vLuv = aLuv; vEndP = position;');
    sh.fragmentShader = 'varying float vLam; varying vec2 vLuv; varying vec3 vEndP; uniform sampler2D uNote;\n' + STEEL_FN + 'float endH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 c = vEndP / 0.0042; c.x += 0.5 * mod(floor(c.y), 2.0); float aa = clamp(1.6 - max(fwidth(c.x), max(fwidth(c.y), fwidth(c.z))) * 1.4, 0.0, 1.0); vec3 id = vec3(floor(c.xy), floor(c.z + 0.5)); float h = endH(id), h2 = endH(id + 7.3);
  vec2 q = fract(c.xy) - 0.5 - 0.22 * vec2(h2 - 0.5, endH(id + 3.1) - 0.5); float dt = 1.0 - smoothstep(0.1 + 0.2 * h2, 0.2 + 0.24 * h2, length(q * vec2(1.0, 0.8 + 0.6 * h2)));
  float fleck = dt * (step(0.72, h) * 0.3 - step(h, 0.22) * 0.26) * aa * step(0.5, vLam);   /* the laminate's flecks, gone before they alias */
  float low = 1.0 - smoothstep(0.0, 0.5, vEndP.y - 0.7);   /* scuffed and dulled toward the floor */
  float lm = clamp(vLam, 0.0, 1.0); diffuseColor.rgb *= (1.0 + fleck * lm) * (1.0 - 0.22 * low * (0.4 + 0.6 * lm));
  if (vLam < -0.5) { float al = vEndP.x + vEndP.z; diffuseColor.rgb *= brushed(al, vEndP.y) * (0.84 + 0.3 * smoothstep(0.7, 0.84, vEndP.y)) * (0.92 + 0.16 * sin(al * 9.0)) * (1.0 - 0.6 * scuff(vec2(al, vEndP.y))); }   /* the kick strips: brushed steel, heel marks (their old scuffs, a sine across it, were "an odd wood-grain pattern on what should be metal" - reviews to r297) */
  else if (vLam > 1.5) diffuseColor.rgb = texture2D(uNote, vLuv).rgb * 0.62; else diffuseColor.rgb *= 1.0 - 0.3 * scuff(vec2(vEndP.x + vEndP.z, vEndP.y) + 0.031) * lm * smoothstep(1.3, 0.8, vEndP.y); }`); };
  mt.customProgramCacheKey = () => 'seatend3';
  const m = new THREE.Mesh(g, mt); m.name = 'seat_end_trim'; m.userData.shade = footShade(THREE, o, feet); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); return m;
}
/** The lamps along the heads of the windows were three loose ribbons, a lit one between two steel edges, 6 cm below the cove and joined to nothing: "open unfinished ends, hangs unsupported across the window"
 *  (blind reviews r267, both). Each gets its moulding, in the lining's own finish: a fascia down from the cove's edge, a flat face with the lit strip let into it, a lip turned back to the glass, and closed
 *  ends. o: a car's lining; the lamps are its neighbour, led_diffuser. The new faces take the picture coordinates of the lining at the cove. */
function lampHousings(THREE, o) {
  let led = null; for (const q of o.parent ? o.parent.children : []) if (q.isMesh && q.material && q.material.name === 'led_diffuser') led = q; if (!led) return 0;
  const L = led.geometry.attributes.position, runs = []; for (const vs of quadGroups(led.geometry)) { let z0 = 1e9, z1 = -1e9, x = 0; for (const i of vs) { z0 = Math.min(z0, L.getZ(i)); z1 = Math.max(z1, L.getZ(i)); x += L.getX(i); } if (z1 - z0 > 0.2 && !runs.some((q) => q[2] === Math.sign(x) && Math.abs(q[0] - z0) < 0.02)) runs.push([z0, z1, Math.sign(x)]); }
  const S = [[0.762, 2.259], [0.7665, 2.2475], [0.7735, 2.2350], [0.7825, 2.2225], [0.7925, 2.2115], [0.8035, 2.2020], [0.8125, 2.1945], [0.8275, 2.1765], [0.8325, 2.1690], [0.8375, 2.1640], [0.8440, 2.1625], [0.8510, 2.1650], [0.8580, 2.1735], [0.863, 2.186], [0.795, 2.266]], LIT = 6, pos = [], nor = [];
  /* (rounded: each corner of the section carries the mean of the two faces that meet there, except at the edges of the lit strip and the back) */
  const fn = S.map((a, k) => { const b = S[(k + 1) % S.length], x = b[1] - a[1], y = -(b[0] - a[0]), l = Math.hypot(x, y) || 1; return [x / l, y / l]; }), vn = (k, side) => { const n0 = fn[Math.max(0, k - 1)], n1 = fn[k], hard = k === 0 || k === LIT || k === LIT + 1 || k >= S.length - 2; if (hard) return side ? n0 : n1; const x = n0[0] + n1[0], y = n0[1] + n1[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };   /* the section, x outward and y up: cove, fascia, (lit strip from point LIT to the next), lip, back */
  const quad = (k, z0, z1, sg) => { const a = S[k], b = S[k + 1], na = vn(k, 0), nb = vn(k + 1, 1), p = [[a, z0, na], [b, z0, nb], [b, z1, nb], [a, z0, na], [b, z1, nb], [a, z1, na]]; if (sg < 0) p.reverse(); for (const [q, z, n] of p) { pos.push(q[0] * sg, q[1], z); nor.push(n[0] * sg, n[1], 0); } };
  runs.sort((p, q) => p[2] - q[2] || p[0] - q[0]);
  for (let i = 0; i < runs.length; i++) { const [z0, z1, sg] = runs[i], p = runs[i - 1], q = runs[i + 1], jp = p && p[2] === sg && z0 - p[1] < 0.9, jq = q && q[2] === sg && q[0] - z1 < 0.9, a = jp ? (p[1] + z0) / 2 : z0 - 0.131, b = jq ? (z1 + q[0]) / 2 : z1 + 0.131;   /* (one moulding from door to door, over the pillars: stopped at each, it was a row of slabs with raw ends) */
    for (let k = 0; k < S.length - 1; k++) { if (k === LIT) { quad(k, a, z0, sg); quad(k, z1, b, sg); } else quad(k, a, b, sg); }
    for (const [z, nz] of [jp ? null : [a, -1], jq ? null : [b, 1]].filter(Boolean)) for (let k = 1; k < S.length - 1; k++) { const p = [S[0], S[k], S[k + 1]]; if (nz * sg > 0) p.reverse(); for (const q of p) { pos.push(q[0] * sg, q[1], z); nor.push(0, 0, nz); } } }
  const g = o.geometry, n0 = g.attributes.position.count, n = pos.length / 3; let at = 0, best = 1e9; for (let i = 0; i < n0; i++) { const d = Math.hypot(Math.abs(g.attributes.position.getX(i)) - 0.779, g.attributes.position.getY(i) - 2.266); if (d < best) { best = d; at = i; } }
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n0 }, (_, i) => i);
  for (const [nm, A] of Object.entries(g.attributes)) { const it = A.itemSize, arr = new Float32Array((n0 + n) * it); for (let i = 0; i < n0; i++) for (let c = 0; c < it; c++) arr[i * it + c] = A.getComponent(i, c);
    const src = nm === 'position' ? pos : nm === 'normal' ? nor : null; for (let i = 0; i < n; i++) for (let c = 0; c < it; c++) arr[(n0 + i) * it + c] = src ? src[i * 3 + c] : A.getComponent(at, c); g.setAttribute(nm, new THREE.BufferAttribute(arr, it)); }
  for (let i = 0; i < n; i++) idx.push(n0 + i); g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere(); return runs.length;
}
/** the strip over each window, "large pale cove panels, nearly featureless", "a loose-looking ledge ending abruptly" (blind reviews r143, r144, all four), is two things. The upper one, panel_ceiling, was made as the
 *  air outlet along the window head and never got its slots: a bare sheet 6 cm wide, cut off raw at each end. It gets a frame, louvres and a fixing at each end (aEnd: metres from either end of its strip). The lower is
 *  the lamps' moulding (lampHousings), in interior_panel: a joint over every pillar, a screw either side of it, and the shade it lies in under the ceiling's edge. */
function ventEnds(THREE, g) {
  const P = g.attributes.position, a = new Float32Array(P.count * 2); for (const vs of quadGroups(g)) { let z0 = 1e9, z1 = -1e9; for (const i of vs) { z0 = Math.min(z0, P.getZ(i)); z1 = Math.max(z1, P.getZ(i)); } for (const i of vs) { a[2 * i] = P.getZ(i) - z0; a[2 * i + 1] = z1 - P.getZ(i); } }
  g.setAttribute('aEnd', new THREE.BufferAttribute(a, 2));
}
/** the cab desk's legend plates and panel rims, standing off it. In the desk top's own frame: its top face is at y 6 mm, x across, z from the glass (-0.16) to the driver (0.16) over 0.28 - 0.60 m. The plates wear the desk's own picture */
function coveDetail(m) {
  const vent = m.name === 'panel_ceiling', prevC = m.onBeforeCompile, prevK = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r);
    sh.vertexShader = `varying vec3 vCoveP;${vent ? ' attribute vec2 aEnd; varying vec2 vEnd;' : ''}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvCoveP = position;${vent ? ' vEnd = aEnd;' : ''}`);
    sh.fragmentShader = `varying vec3 vCoveP;${vent ? ' varying vec2 vEnd;' : ''}\n` + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + (vent ? `
{ float v = (abs(vCoveP.x) - 0.709) / 0.042 * 0.0566, w = 0.0566 - v, e = min(vEnd.x, vEnd.y), pw = max(fwidth(v), 1e-5), zw = max(fwidth(vCoveP.z), 1e-5);   /* metres across from its upper edge, and from the nearer end */
  float di = min(min(v, w) - 0.009, e - 0.045), aw = max(pw, zw), in_ = smoothstep(-aw, aw, di);
  float g = vCoveP.z / 0.0135, gw = zw / 0.0135, q = fract(g), fd = clamp(1.4 - gw * 2.0, 0.0, 1.0), slot = mix(0.55, smoothstep(0.38 - gw, 0.38 + gw, q) * smoothstep(1.0, 1.0 - 2.0 * gw, q), fd), blade = smoothstep(0.22, 0.34, q) * (1.0 - smoothstep(0.36, 0.42, q)) * fd;
  float bar = 1.0 - smoothstep(0.004, 0.004 + aw, abs(fract(vEnd.x / 0.24 + 0.5) - 0.5) * 0.24), sc = length(vec2(e - 0.022, v - 0.0283));
  float edge = 1.0 - smoothstep(0.0015, 0.0015 + aw, min(min(v, w), e));
  diffuseColor.rgb *= 1.12 * (1.0 - in_ * (1.0 - bar) * (0.8 * slot * mix(0.75, 1.0, smoothstep(0.95, 0.45, q)) - 0.12 * blade)) * (1.0 - 0.35 * in_ * smoothstep(0.004, 0.0, di)) * (1.0 - 0.45 * edge) * (1.0 - 0.45 * (1.0 - smoothstep(0.0042, 0.0042 + aw, sc)) + 0.3 * (1.0 - smoothstep(0.003, 0.003 + aw, sc))); }` : `
if (abs(vCoveP.x) > 0.755 && abs(vCoveP.x) < 0.812 && vCoveP.y > 2.192 && vCoveP.y < 2.268) {
  float dn = (2.262 - vCoveP.y) / 0.067, pz = (vCoveP.z + 0.10) / 1.285, fz = fract(pz), dz = min(fz, 1.0 - fz) * 1.285, zw = max(fwidth(vCoveP.z), 1e-5), yw = max(fwidth(vCoveP.y), 1e-5), aw = max(zw, yw);
  float jt = clamp((0.0018 - dz) / zw + 0.5, 0.0, 1.0) * min(1.0, 0.0036 / zw), lip = smoothstep(0.0025, 0.004, dz) * (1.0 - smoothstep(0.004, 0.010, dz));
  float sd = length(vec2(dz - 0.032, (dn - 0.52) * 0.078)), hd = 1.0 - smoothstep(0.0048, 0.0048 + aw, sd), rim = (1.0 - smoothstep(0.0064, 0.0064 + aw, sd)) * (1.0 - hd), sk = 1.0 - smoothstep(0.0017, 0.0017 + aw, sd);
  float tn = 0.965 + 0.06 * fract(sin(floor(pz) * 12.9898 + 2.3) * 43758.5453), gl = clamp((0.0012 - abs(dn - 0.86) * 0.078) / yw + 0.5, 0.0, 1.0) * min(1.0, 0.0024 / yw);   /* (a fine groove along its foot, over the lamp) */
  float grub = 0.97 + 0.05 * sin(vCoveP.z * 9.0 + sin(vCoveP.z * 23.0)) * sin(dn * 4.0);
  diffuseColor.rgb *= tn * grub * mix(0.6, 1.03, smoothstep(0.0, 0.45, dn)) * (1.0 - 0.6 * jt) * (1.0 + 0.07 * lip) * (1.0 - 0.38 * gl) * (1.0 - 0.3 * rim) * (1.0 - 0.55 * sk); }`)); };
  m.customProgramCacheKey = () => prevK + (vent ? 'vent1' : 'cove1'); m.needsUpdate = true;
}
/** the emergency exit signs on the cars' end walls were blank green plates ("untextured green rectangle", "reads as a placeholder" - blind reviews r267): the running figure, the doorway and an arrow,
 *  drawn on whichever faces look down the car. The small green buttons by the doors share the material and are left alone */
let _exitM = null;
function exitSign(THREE, o) {
  if (typeof document === 'undefined') return; const g = o.geometry; g.computeBoundingBox(); const P = g.attributes.position, N = g.attributes.normal, b = g.boundingBox; if (b.min.y < 1.8 || !N || P.count % 24) return;
  if (!_exitM) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#0c7a44'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#eef6ef'; x.lineWidth = 4; x.strokeRect(6, 6, 244, 116);
    x.fillStyle = '#eef6ef'; x.fillRect(28, 24, 52, 80); x.fillStyle = '#0c7a44'; x.fillRect(35, 31, 45, 73);
    x.strokeStyle = '#eef6ef'; x.lineCap = 'round'; x.lineJoin = 'round'; const L = (w, ...p) => { x.lineWidth = w; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
    x.fillStyle = '#eef6ef'; x.beginPath(); x.arc(72, 38, 8, 0, 7); x.fill(); L(13, 78, 54, 88, 74); L(7, 76, 54, 58, 60, 52, 72); L(7, 82, 54, 98, 64, 108, 56); L(8, 88, 76, 72, 88, 60, 102); L(8, 90, 76, 102, 90, 118, 94);
    L(12, 226, 64, 148, 64); L(12, 172, 40, 146, 64, 172, 88);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; _exitM = new THREE.MeshStandardMaterial({ name: 'exit_sign', map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 }); }
  const uv = new Float32Array(P.count * 2).fill(0.012); for (let i = 0; i < P.count; i += 24) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let k = i; k < i + 24; k++) { x0 = Math.min(x0, P.getX(k)); x1 = Math.max(x1, P.getX(k)); y0 = Math.min(y0, P.getY(k)); y1 = Math.max(y1, P.getY(k)); }
    for (let k = i; k < i + 24; k++) { const nz = N.getZ(k); if (Math.abs(nz) < 0.7) continue; const u = (P.getX(k) - x0) / (x1 - x0); uv[k * 2] = nz > 0 ? u : 1 - u; uv[k * 2 + 1] = (P.getY(k) - y0) / (y1 - y0); } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.material = _exitM;
}
/* ---- the saloon's tubes, cushions and lamp beads, drawn afresh at load on the GLB's own boxes and cylinders ----
   The bake stays: each new face takes its light from the old face nearest it that looked the same way (bakedFaces), so nothing is lit by guesswork. */
/** the flat four-cornered faces of a geometry, with their places in the lightmap */
function bakedFaces(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, L = geo.attributes.uv1, U = geo.attributes.uv, out = [], at = (A, i) => Array.from({ length: A.itemSize }, (_, c) => A.getComponent(i, c));
  for (const vs of quadGroups(geo)) { if (vs.length !== 4) continue; const p = vs.map((i) => at(P, i)), d = (k) => p[k].map((v, c) => v - p[0][c]), l2 = (v) => v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; let far = 1; for (const k of [2, 3]) if (l2(d(k)) > l2(d(far))) far = k; const [a, b] = [1, 2, 3].filter((k) => k !== far), A = d(a), B = d(b);
    out.push({ i: vs[0], o: p[0], A, B, la: l2(A) || 1, lb: l2(B) || 1, n: at(N, vs[0]), c: p[0].map((v, c) => v + (A[c] + B[c]) / 2), uv: [0, a, b, far].map((k) => at(U, vs[k])), lm: L ? [0, a, b, far].map((k) => at(L, vs[k])) : null, p }); }
  return out;
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** p's place across a face, 0 - 1 each way */
const inFace = (f, p, m = 0) => { const d = sub3(p, f.o), k = (v) => Math.min(1 - m, Math.max(m, v)); return m < 0 ? [dot3(d, f.A) / f.la, dot3(d, f.B) / f.lb] : [k(dot3(d, f.A) / f.la), k(dot3(d, f.B) / f.lb)]; };
const mixFace = (q, [s, t]) => q[0].map((v, c) => v * (1 - s) * (1 - t) + q[1][c] * s * (1 - t) + q[2][c] * (1 - s) * t + q[3][c] * s * t);
/** the face nearest p that looks the way of n */
function nearFace(faces, p, n) { let best = null, bd = 1e9; for (const f of faces) { const [s, t] = inFace(f, p, 0), dx = f.o[0] + f.A[0] * s + f.B[0] * t - p[0], dy = f.o[1] + f.A[1] * s + f.B[1] * t - p[1], dz = f.o[2] + f.A[2] * s + f.B[2] * t - p[2], d = dx * dx + dy * dy + dz * dz + 0.004 * (1 - dot3(n, f.n)); if (d < bd) { bd = d; best = f; } } return best; }
/** the pieces a geometry is made of (joined where their corners meet), as boxes */
function pieces(geo) {
  const P = geo.attributes.position, I = geo.index, key = (i) => Math.round(P.getX(i) * 1e3) + ',' + Math.round(P.getY(i) * 1e3) + ',' + Math.round(P.getZ(i) * 1e3), par = new Map(), find = (k) => { while (par.get(k) !== k) k = par.get(k); return k; }; for (let i = 0; i < P.count; i++) par.set(key(i), key(i));
  for (let t = 0; t + 2 < I.count; t += 3) { const a = find(key(I.getX(t))); for (const e of [1, 2]) par.set(find(key(I.getX(t + e))), a); }
  const B = new Map(); for (let i = 0; i < P.count; i++) { const k = find(key(i)), b = B.get(k) || { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, v: new Set() }; b.v.add(i); const x = P.getX(i), y = P.getY(i), z = P.getZ(i); b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); B.set(k, b); }
  return [...B.values()].map((b) => Object.assign(b, { dx: b.x1 - b.x0, dy: b.y1 - b.y0, dz: b.z1 - b.z0, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 }));
}
/** gathers four-cornered faces and makes a geometry of them. q(points, normals, { uv, col, ex, face }): the winding is put right against the normals; face, the baked face it takes its light from */
function facePile() {
  const A = { position: [], normal: [], uv: [], uv1: [], color: [], aSeat: [] }, idx = []; let n = 0;
  return { A, idx, q(ps, ns, o = {}) {
    for (let k = 0; k < 4; k++) { A.position.push(...ps[k]); A.normal.push(...ns[k]); A.uv.push(...(o.uv ? o.uv[k] : [0, 0])); A.uv1.push(...(o.face && o.face.lm ? mixFace(o.face.lm, inFace(o.face, o.at ? o.at[k] : ps[k], 0.06)) : [0, 0])); const c = o.col ? (Array.isArray(o.col[0]) ? o.col[k] : o.col) : [1, 1, 1]; A.color.push(c[0], c[1], c[2]); if (o.ex) A.aSeat.push(...o.ex[k]); }
    const w = cross3(sub3(ps[1], ps[0]), sub3(ps[2], ps[0])), w2 = cross3(sub3(ps[2], ps[0]), sub3(ps[3], ps[0])), nn = [0, 1, 2].map((c) => ns[0][c] + ns[1][c] + ns[2][c] + ns[3][c]); if (dot3([w[0] + w2[0], w[1] + w2[1], w[2] + w2[2]], nn) >= 0) idx.push(n, n + 1, n + 2, n, n + 2, n + 3); else idx.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4; },
  /* a sheet of rows of points { p, n, uv, at, col, ex } sharing their corners, all lit from one baked face */
  grid(R, face) { const b = n, K = R[0].length; for (const row of R) for (const v of row) { A.position.push(...v.p); A.normal.push(...v.n); A.uv.push(...v.uv); A.uv1.push(...(face.lm ? mixFace(face.lm, inFace(face, v.at, 0.06)) : [0, 0])); A.color.push(...v.col); A.aSeat.push(...v.ex); n++; }
    for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j + 1 < K; j++) { const p = R[i][j], q = R[i][j + 1], u = R[i + 1][j + 1], w = R[i + 1][j], c = cross3(sub3(u.p, p.p), sub3(w.p, q.p)), a = b + i * K + j, d = a + K; if (dot3(c, [0, 1, 2].map((k) => p.n[k] + u.n[k])) >= 0) idx.push(a, a + 1, d + 1, a, d + 1, d); else idx.push(a, d + 1, a + 1, a, d, d + 1); } },
  into(THREE, g) { for (const k of Object.keys(g.attributes)) if (!A[k]) g.deleteAttribute(k); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 3], ['aSeat', 4]]) if (A[k].length) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], s)); g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere(); } };
}
/** The grab poles and rails were eight-sided, bent at a raw mitre, ran into the floor with no fitting and hung from nothing ("poles kink at a mitre", reviews to r271). Round tubes, the lean drawn as a long bend that keeps
 *  within 8 mm of the old line (hands are set on it: index.js _carPoles), a tee where each meets its rail, a steel flange on the floor, the rails turned up into the ceiling at their ends and hung from it between */
function grabRails(THREE, o) {
  const maps = []; for (const q of o.parent ? o.parent.children : []) if (q.isMesh && q.material && q.material.name === 'route_map_panel') { q.geometry.computeBoundingBox(); for (const b of pieces(q.geometry)) maps.push(b); }
  const g = o.geometry, src = bakedFaces(g), B = pieces(g), F = facePile(), OR = [0.8879, 0.147, 0.0123], ST = [0.46, 0.47, 0.48], DK = [0.03, 0.03, 0.032], SEG = 16, Y0 = 0.695, CEIL = (x) => 1.487 + Math.sqrt(1.085 * 1.085 - x * x);
  const shade = (n, s) => 0.6 + 0.5 * Math.pow(0.5 + 0.5 * (n[1] * 0.75 - n[0] * s * 0.6 + n[2] * 0.25), 1.3);   /* (the bake is one tone to a face: the tube's roundness, under lamps overhead and inboard) */
  let near = src; const ring = (k, u, v) => { const a = k / SEG * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; }, on = (p, n, r) => [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
  /* a tube along path (in one plane, whose normal is u) */
  const tube = (path, u, r, col) => { const T = path.map((p, i) => unit3(sub3(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]))); for (let i = 0; i + 1 < path.length; i++) { const v0 = cross3(T[i], u), v1 = cross3(T[i + 1], u); for (let k = 0; k < SEG; k++) { const n = [ring(k, u, v0), ring(k + 1, u, v0), ring(k + 1, u, v1), ring(k, u, v1)], ps = [on(path[i], n[0], r), on(path[i], n[1], r), on(path[i + 1], n[2], r), on(path[i + 1], n[3], r)], nm = unit3([0, 1, 2].map((c) => n[0][c] + n[1][c] + n[2][c] + n[3][c])), cp = [0, 1, 2].map((c) => (ps[0][c] + ps[1][c] + ps[2][c] + ps[3][c]) / 4); const sx = Math.sign(cp[0]) || 1; F.q(ps, n, { col: n.map((q) => { const k = shade(q, sx); return col.map((v) => v * k); }), face: nearFace(near, cp, nm) }); } } };
  /* a turned part: prof [[distance along axis, radius], ...] from base */
  const turned = (base, axis, prof, col, seg = SEG) => { const t = unit3(axis), u = unit3(Math.abs(t[2]) < 0.9 ? cross3(t, [0, 0, 1]) : [1, 0, 0]), v = cross3(t, u), rg = (k) => { const a = k / seg * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; };
    for (let i = 0; i + 1 < prof.length; i++) { const [a, ra] = prof[i], [b, rb] = prof[i + 1], l = Math.hypot(b - a, rb - ra) || 1, na = (b - a) / l, nt = -(rb - ra) / l; for (let k = 0; k < seg; k++) { const r0 = rg(k), r1 = rg(k + 1), n = [r0, r1, r1, r0].map((r) => [0, 1, 2].map((c) => r[c] * na + t[c] * nt)), at = (r, d, R) => [0, 1, 2].map((c) => base[c] + t[c] * d + r[c] * R), ps = [at(r0, a, ra), at(r1, a, ra), at(r1, b, rb), at(r0, b, rb)]; const sx = Math.sign(base[0]) || 1; F.q(ps, n, { col: n.map((q) => { const k = shade(q, sx); return col.map((v) => v * k); }), face: nearFace(near, at(r0, a, 0.019), n[0]) }); } } };
  const mix = (a, b, t) => a.map((v, c) => v + (b[c] - v) * t), bend = (a, k, b, T, n = 8) => { const d0 = unit3(sub3(k, a)), d1 = unit3(sub3(b, k)), p = on(k, d0, -T), q = on(k, d1, T), out = []; for (let i = 0; i <= n; i++) { const t = i / n; out.push(mix(mix(p, k, t), mix(k, q, t), t)); } return out; };
  const flange = (x, z) => { turned([x, Y0, z], [0, 1, 0], [[0, 0.043], [0.005, 0.043], [0.0075, 0.0405], [0.0075, 0.028], [0.011, 0.0252], [0.036, 0.0238], [0.0385, 0.022], [0.0385, 0.018]], ST, 20); for (let k = 0; k < 3; k++) { const a = k / 3 * 2 * Math.PI + 0.5; turned([x + Math.cos(a) * 0.0345, Y0 + 0.0072, z + Math.sin(a) * 0.0345], [0, 1, 0], [[0, 0.0052], [0.0022, 0.0044], [0.0022, 0.0019]], ST.map((v) => v * 0.75), 8); turned([x + Math.cos(a) * 0.0345, Y0 + 0.0092, z + Math.sin(a) * 0.0345], [0, 1, 0], [[0, 0.002], [0.0001, 0]], DK, 6); } };
  const rose = (x, z) => { const y = CEIL(x), n = unit3([x, y - 1.487, 0]); turned([x - n[0] * 0.007, y - n[1] * 0.007, z], n, [[0, 0.013], [0, 0.021], [0.0045, 0.025], [0.009, 0.025]], ST); };
  const doors = B.filter((b) => b.dy > 1 && b.dx > 0.1), gang = B.filter((b) => b.dy > 1 && b.dx < 0.06), rails = B.filter((b) => b.dz > 1); if (doors.length + gang.length + rails.length !== B.length || !rails.length) return false;
  for (const b of doors) { const s = Math.sign(b.x), z = b.z, a = [s * 0.58, Y0 + 0.03, z], k = [s * 0.58, 1.95, z], t = [s * 0.45, 2.372, z]; near = src.filter((f) => Math.abs(f.c[2] - z) < 0.05 && Math.sign(f.c[0]) === s); tube([a, ...bend(a, k, t, 0.1), t], [0, 0, 1], 0.019, OR); flange(s * 0.58, z);
    const d = unit3(sub3(k, t)); turned(on(t, d, 0.058), d.map((v) => -v), [[0, 0.0192], [0.0015, 0.0225], [0.006, 0.0235], [0.052, 0.0235]], OR); turned([s * 0.45, 2.38, z - 0.036], [0, 0, 1], [[0, 0.0162], [0.002, 0.021], [0.007, 0.0235], [0.065, 0.0235], [0.07, 0.021], [0.072, 0.0162]], OR);
    turned([s * (0.45 - 0.0228), 2.38, z], [-s, 0, 0], [[0, 0.0045], [0.0015, 0.0045], [0.0015, 0.002]], DK, 8); }
  for (const b of gang) { const s = Math.sign(b.x), x = b.x; near = src.filter((f) => Math.abs(f.c[2] - b.z) < 0.05 && Math.sign(f.c[0]) === s); tube([[x, Y0 + 0.03, b.z], [x, 1.5, b.z], [x, CEIL(x) - 0.002, b.z]], [0, 0, 1], 0.019, OR); flange(x, b.z); const y = CEIL(Math.abs(x)) - 0.016; turned([x, y - 0.012, b.z], [0, 1, 0], [[0, 0.0195], [0.002, 0.024], [0.03, 0.025]], ST); }
  for (const b of rails) { const s = Math.sign(b.x), x = b.x, y = b.y, R = 0.055, top = CEIL(x), za = b.z0 + 0.016, zb = b.z1 - 0.016; near = src.filter((f) => Math.abs(f.A[2]) + Math.abs(f.B[2]) > 1 && Math.sign(f.c[0]) === s);
    const A0 = [x, top, za], A1 = [x, y, za], B1 = [x, y, zb], B0 = [x, top, zb]; tube([A0, ...bend(A0, A1, B1, R, 9), ...bend(A1, B1, B0, R, 9), B0], [1, 0, 0], 0.016, OR); rose(x, za); rose(x, zb);
    const tees = doors.filter((q) => Math.sign(q.x) === s).map((q) => q.z), n0 = Math.ceil((za + 0.45) / 1.2), n1 = Math.floor((zb - 0.45) / 1.2);
    for (let k = n0; k <= n1; k++) { const z = [0.1, -0.1, 0.16, -0.16].map((d) => k * 1.2 + d).find((q) => tees.every((t) => Math.abs(t - q) > 0.13) && !maps.some((m) => Math.sign(m.x) === s && q > m.z0 - 0.03 && q < m.z1 + 0.03)); if (z == null) continue; turned([x, y + 0.012, z], [0, 1, 0], [[0, 0.012], [0.012, 0.0085], [top - y - 0.012, 0.0085]], ST); turned([x, y, z - 0.02], [0, 0, 1], [[0, 0.0162], [0.0015, 0.0205], [0.0385, 0.0205], [0.04, 0.0162]], ST); rose(x, z); } }   /* (hung at the ends of the ceiling's panels, clear of its grilles and of the line map) */
  F.into(THREE, g); return true;
}
/** The seats were a flat box each for cushion and back, with the pattern printed on: "flat boxes with a pattern" (reviews to r271). Upholstered pads in their places: a rolled front, rounded ends that meet the next seat in a
 *  valley, a slight sag, and in the shader a piped edge and stitched seams (seatCloth). The top stays at the old height, or a hair under it. The light the bake left on each box's own top or face, shaded by which way the pad turns */
function seatPads(THREE, o) {
  const g = o.geometry, src = bakedFaces(g), B = pieces(g), F = facePile(); if (!src.length || src.length !== B.length * 6) return false;
  const L = (n, s) => { const k = Math.max(0, 0.5 + 0.5 * (n[1] * 0.93 - s * n[0] * 0.36)); return 0.3 + 0.7 * Math.pow(k, 1.4); };
  for (const b of B) { const s = Math.sign(b.x), mine = src.filter((f) => b.v.has(f.i)), flat = b.dy < 0.1; if (mine.length !== 6) return false;
    const f = flat ? mine.find((q) => q.n[1] > 0.8) : mine.find((q) => q.n[0] * s < -0.8); if (!f) return false;
    /* the pad's own frame: U from the back of the cushion to its front, or from the foot of the back to its head; N out of the cloth; W along the car */
    const W = [0, 0, 1], N = f.n, U = flat ? [-s, 0, 0] : unit3(cross3(W, N).map((v) => v * Math.sign(cross3(W, N)[1] || 1))), len = Math.max(...f.p.map((p) => dot3(sub3(p, f.c), U))) * 2, half = b.dz / 2 + 0.0072, thick = flat ? b.dy : (() => { const r = mine.find((q) => dot3(q.n, N) < -0.8); return r ? Math.abs(dot3(sub3(r.c, f.c), N)) : 0.05; })();
    const R = Math.min(flat ? 0.03 : 0.024, thick * 0.5), r0 = Math.min(0.012, thick * 0.35), sec = [];   /* the section: [along U from the pad's middle, along N, turn 0 - 1 (0 facing N), arc length past the roll's start] */
    const tail = 0, L2 = len / 2; if (!flat) for (let i = 0; i <= 4; i++) { const a = (1 - i / 4) * Math.PI / 2; sec.push([-L2 + r0 - Math.sin(a) * r0, -r0 + Math.cos(a) * r0]); } else sec.push([-L2, 0]);
    const nf = flat ? 6 : 7; for (let i = 1; i <= nf; i++) { const t = i / nf, u = -L2 + (flat ? 0 : r0) + (len - R - (flat ? 0 : r0)) * t; sec.push([u, flat ? -0.007 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 2) : len > 0.45 ? 0.007 * Math.sin(Math.PI * Math.min(1, t * 1.7)) * (t < 0.59 ? 1 : 0) - 0.002 * Math.sin(Math.PI * Math.max(0, (t - 0.59) / 0.41)) : 0.003 * Math.sin(Math.PI * t)]); }
    for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; sec.push([L2 - R + Math.sin(a) * R, -R + Math.cos(a) * R]); } const dn = thick - (flat ? 0.012 : 0); sec.push([L2, -(R + dn) / 2], [L2, -dn]); if (flat) for (let i = 1; i <= 3; i++) { const a = i / 3 * Math.PI / 2; sec.push([L2 - 0.012 + Math.cos(a) * 0.012, -dn - Math.sin(a) * 0.012]); }
    const arc = [0]; for (let i = 1; i < sec.length; i++) arc.push(arc[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1])); const iR = sec.findIndex((q) => Math.abs(q[0] - (L2 - R + Math.sin(Math.PI / 4) * R)) < 1e-6), a0 = arc[iR];   /* (the piping lies half way round the roll) */
    const sn = sec.map((_, i) => { const p = sec[Math.max(0, i - 1)], q = sec[Math.min(sec.length - 1, i + 1)], du = q[0] - p[0], dv = q[1] - p[1], l = Math.hypot(du, dv) || 1; return [-dv / l, du / l]; });
    const RZ = Math.min(0.014, half * 0.2), zs = []; for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; zs.push([-half + RZ * (1 - Math.cos(a)), RZ * (1 - Math.sin(a))]); } for (let i = 1; i < 5; i++) zs.push([(-half + RZ) + (2 * half - 2 * RZ) * i / 5, 0]); for (let i = 3; i >= 0; i--) { const a = i / 3 * Math.PI / 2; zs.push([half - RZ * (1 - Math.cos(a)), RZ * (1 - Math.sin(a))]); }
    const cz = b.z, C = f.c, pt = (i, j) => { const [w, drop] = zs[j], [u, n] = sec[i], [nu, nn] = sn[i], uu = u - nu * drop, nv = n - nn * drop + (flat ? 0 : 0); return [C[0] + U[0] * uu + N[0] * nv, C[1] + U[1] * uu + N[1] * nv, cz + w]; };
    const M = sec.length, K = zs.length, pts = Array.from({ length: M }, (_, i) => zs.map((_, j) => pt(i, j))), nrm = pts.map((row, i) => row.map((_, j) => { const du = sub3(pts[Math.min(M - 1, i + 1)][j], pts[Math.max(0, i - 1)][j]), dw = sub3(pts[i][Math.min(K - 1, j + 1)], pts[i][Math.max(0, j - 1)]); let n = cross3(du, dw); const h = [0, 1, 2].map((c) => U[c] * sn[i][0] + N[c] * sn[i][1]); if (dot3(n, h) < 0) n = n.map((v) => -v); return Math.hypot(...n) < 1e-9 ? h : unit3(n); }));
    const base = L(N, s), flatAt = (i, j) => { const u = -L2 + Math.min(arc[i], 1e9) - (flat ? 0 : r0 * (Math.PI / 2 - 1)); return [C[0] + U[0] * u, C[1] + U[1] * u, cz + zs[j][0]]; };   /* (the point as it lay on the flat cloth: the pattern runs on over the roll) */
    const tone = (i, j) => { const k = Math.min(1.3, L(nrm[i][j], s) / base), ao = (1 - 0.42 * Math.min(1, zs[j][1] / RZ)) * (flat ? 1 - 0.45 * Math.max(0, 1 - arc[i] / 0.11) : 1 - 0.4 * Math.max(0, 1 - (arc[i] - 0.03) / 0.06)) * (flat && i >= M - 5 ? 0.62 : 1), v = k * ao; return [v, v, v]; };
    const vert = (i, j) => ({ p: pts[i][j], n: nrm[i][j], uv: mixFace(f.uv, inFace(f, flatAt(i, j), -1)), at: [Math.min(b.x1, Math.max(b.x0, flatAt(i, j)[0])), flatAt(i, j)[1], flatAt(i, j)[2]], col: tone(i, j), ex: [arc[i] - a0, zs[j][0], half, flat ? 0 : 1] });
    const V = pts.map((row, i) => row.map((_, j) => vert(i, j))); F.grid(V, f);
for (const j of [0, K - 1]) { const n = [0, 0, j ? 1 : -1], e = V.map((row) => Object.assign({}, row[j], { n, col: row[j].col.map((x) => x * 0.8) })); F.grid([e, e.map((v, k) => { const h = [0, 1, 2].map((c) => U[c] * sn[k][0] + N[c] * sn[k][1]); return Object.assign({}, v, { p: v.p.map((x, c) => x - h[c] * Math.min(0.03, thick * 0.4)), col: v.col.map((x) => x * 0.4) }); })], f); } }
  F.into(THREE, g); return true;
}
/** the seats' piping and stitching, drawn on the pads' own measure (aSeat: metres past the piped edge, metres along the car from the pad's middle, half its width, 0 cushion / 1 back) */
const SEAT_GLSL = `{ float s = vSeat.x, ed = vSeat.z - abs(vSeat.y), bk = step(0.5, vSeat.w), w = max(max(fwidth(vSeat.x), fwidth(vSeat.y)), 1e-5);
  float dp = abs(s); if (bk > 0.5 && s < 0.0) dp = min(dp, abs(ed - 0.013)); float pf = min(1.0, 0.003 / w) * clamp(1.7 - w * 130.0, 0.0, 1.0), cord = (1.0 - smoothstep(0.003 - 0.5 * w, 0.003 + 0.5 * w, dp)) * pf, rnd = sqrt(max(0.0, 1.0 - min(dp / 0.003, 1.0) * min(dp / 0.003, 1.0)));
  float sh = (1.0 - smoothstep(0.0034, 0.0095, dp)) * (1.0 - cord), tw = 0.88 + 0.12 * sin((dp == abs(s) ? vSeat.y : vSeat.x) * 1570.0) * clamp(1.0 - w * 700.0, 0.0, 1.0);   /* the cord's twist */
  float cr = bk > 0.5 ? s + 0.165 : s + 0.27, st = min(abs(cr), 9.0), sf = min(1.0, 0.0016 / w), gr = (1.0 - smoothstep(0.0011, 0.0016 + w, st)) * sf, puck = (1.0 - smoothstep(0.0, 0.016, st)) * step(0.014, ed);   /* a seam across each pad, the cloth drawn in to it */
  float th = (1.0 - smoothstep(0.0009, 0.0011 + w, abs(abs(cr) - 0.0052))) * step(0.3, fract(vSeat.y / 0.0075)) * step(0.02, ed) * clamp(1.0 - w * 420.0, 0.0, 1.0);
  float worn = exp(-pow((vSeat.x + (bk > 0.5 ? 0.24 : 0.2)) / 0.12, 2.0) - pow(vSeat.y / 0.16, 2.0));
  diffuseColor.rgb *= (1.0 - 0.45 * sh) * (1.0 - 0.6 * gr) * (1.0 - 0.16 * puck * (cr > 0.0 ? 1.0 : -0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.9 + 0.012, worn * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.22, 0.27) * vColor, th * 0.55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.08, 0.017) * (0.4 + 0.75 * rnd) * tw * vColor, cord); }`;
/** the two strips either side of each window lamp lay within a millimetre of the moulding they are let into, and the two flickered through each other in dashes: "saw-toothed lower lip" (reviews to r271, both saloon shots). Each is a
 *  rounded bead standing 5 mm off it. o: a car's steel_bright mesh; the rest of it (the gangway plates) is left as it was */
function lampBeads(THREE, o) {
  const g = o.geometry, src = bakedFaces(g), F = facePile(), YC = 1.487; let n = 0; if (src.length * 4 !== g.attributes.position.count) return false;
  for (const f of src) { const r = Math.hypot(f.c[0], f.c[1] - YC); if (f.c[1] < 2 || Math.abs(r - 1.076) > 0.003 || Math.abs(f.n[2]) > 0.5) { F.q([f.p[0], f.o.map((v, c) => v + f.A[c]), f.o.map((v, c) => v + f.A[c] + f.B[c]), f.o.map((v, c) => v + f.B[c])], [f.n, f.n, f.n, f.n], { uv: [f.uv[0], f.uv[1], f.uv[3], f.uv[2]], face: f }); continue; }
    const an = f.p.map((p) => Math.atan2(p[1] - YC, Math.abs(p[0]))), a0 = Math.min(...an) - 0.0012, a1 = Math.max(...an) + 0.0012, z0 = Math.min(...f.p.map((p) => p[2])), z1 = Math.max(...f.p.map((p) => p[2])), sg = Math.sign(f.c[0]), H = 8, at = (k) => { const t = k / H, c = 2 * t - 1, h = 0.0065 * Math.pow(Math.max(0, 1 - c * c * c * c), 0.5) - 0.0015, a = a0 + (a1 - a0) * t, R = 1.0765 - h; return [Math.cos(a) * R * sg, YC + Math.sin(a) * R]; }, S = Array.from({ length: H + 1 }, (_, k) => at(k));
    const nr = S.map((_, k) => { const p = S[Math.max(0, k - 1)], q = S[Math.min(H, k + 1)]; let m = unit3([q[1] - p[1], -(q[0] - p[0]), 0]); if (m[0] * S[k][0] + m[1] * (S[k][1] - YC) > 0) m = m.map((v) => -v); return m; });
    for (let k = 0; k < H; k++) F.q([[...S[k], z0], [...S[k + 1], z0], [...S[k + 1], z1], [...S[k], z1]], [nr[k], nr[k + 1], nr[k + 1], nr[k]], { uv: [f.uv[0], f.uv[0], f.uv[0], f.uv[0]], face: f }); n++; }
  if (!n) return false; F.into(THREE, g); g.deleteAttribute('color'); return true;
}
/** The rubber plates in the doorways came in from either side and stopped 28 cm short of the middle, 8 mm thick, so each floor seam stopped in mid aisle (reviews to r271). One plate, wall to wall, 3 mm thick */
function doorPlates(o) {
  const g = o.geometry, P = g.attributes.position, U = g.attributes.uv; if (!P || !U) return false; const src = bakedFaces(g), gs = quadGroups(g).filter((v) => v.length === 4); if (gs.length !== src.length) return false;
  gs.forEach((vs, k) => { const f = src[k]; for (const i of vs) { const x = P.getX(i), y = P.getY(i), nx = Math.abs(Math.abs(x) - 0.285) < 0.02 ? 0 : x, ny = y > 0.699 ? 0.698 : y; if (nx === x && ny === y) continue; const p = [nx, Math.abs(f.n[1]) > 0.5 ? f.o[1] : ny, P.getZ(i)], uv = mixFace(f.uv, inFace(f, p, -1)); P.setXYZ(i, nx, ny, P.getZ(i)); if (Math.abs(f.n[0]) < 0.5) U.setXY(i, uv[0], uv[1]); } });
  P.needsUpdate = U.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return true;
}
/** From the platform the top 12 cm of each saloon window was a plain grey strip: the back of the lamp moulding inside it (reviews to r271). Real panes have a black border printed on the glass there: a band just outside each pane, from
 *  the head down past the moulding's lip. o: a car's glass_black, on its outside; the panes are its glazing's */
function paneBorders(THREE, o, glass) {
  const wins = []; for (const m of glass) { const P = m.geometry.attributes.position; for (const vs of quadGroups(m.geometry)) { let z0 = 1e9, z1 = -1e9, x = 0, ok = 0, top = 0; for (const i of vs) { const px = P.getX(i), py = P.getY(i), pz = P.getZ(i); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz); x += px; top = Math.max(top, py); if (Math.abs(Math.hypot(px, py - 1.487) - 1.12) < 0.004) ok++; } if (ok === vs.length && z1 - z0 > 0.4 && !wins.some((w) => w[2] === Math.sign(x) && Math.abs(w[0] - z0) < 0.02)) wins.push([z0, z1, Math.sign(x)]); } }
  if (!wins.length) return 0; const g = o.geometry, n0 = g.attributes.position.count, pos = [], nor = [], idx = Array.from(g.index.array), D = Math.PI / 180, A = [36.6, 38, 39.5, 41, 42.5, 44, 45.3], R = 1.1235; let n = n0;
  for (const [z0, z1, s] of wins) for (let k = 0; k + 1 < A.length; k++) { for (const [a, z] of [[A[k], z0 - 0.004], [A[k + 1], z0 - 0.004], [A[k + 1], z1 + 0.004], [A[k], z1 + 0.004]]) { pos.push(s * Math.cos(a * D) * R, 1.487 + Math.sin(a * D) * R, z); nor.push(s * Math.cos(a * D), Math.sin(a * D), 0); } if (s > 0) idx.push(n, n + 1, n + 2, n, n + 2, n + 3); else idx.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4; }
  for (const [nm, T] of Object.entries(g.attributes)) { const it = T.itemSize, arr = new Float32Array(n * it); for (let i = 0; i < n0; i++) for (let c = 0; c < it; c++) arr[i * it + c] = T.getComponent(i, c); const src = nm === 'position' ? pos : nm === 'normal' ? nor : null; if (src) arr.set(src, n0 * it); g.setAttribute(nm, new THREE.BufferAttribute(arr, it)); }
  g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere(); return wins.length;
}
/** the badge on the bodyside: its picture was 256 px with the name under it in thin orange, faint on the cream ("the Subway lettering is weak and low-contrast", blind reviews r150, r151). Drawn again at four times the size, the name larger and in the badge's own charcoal */
export function sideBadge(root) {
  if (typeof document === 'undefined') return 0; let n = 0; const seen = new Set();
  root.traverse((o) => { for (const m of [].concat((o.isMesh && o.material) || [])) { const t = m && m.name === 'sign_roundel' && m.map; if (!t || seen.has(t) || t.userData.badge) continue; seen.add(t); t.userData.badge = true;
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), x = 512, y = 400, disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    disc(400, 'rgb(240,98,24)'); disc(316, 'rgb(246,246,242)'); disc(264, 'rgb(44,49,58)'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 440px "Subway Sans", "Helvetica Neue", Arial, "Liberation Sans", sans-serif'; g.fillText('S', x, y + 26);
    g.fillStyle = 'rgb(44,49,58)'; g.textBaseline = 'alphabetic'; g.font = 'bold 200px "Subway Sans", "Helvetica Neue", Arial, "Liberation Sans", sans-serif'; g.fillText('Subway', x, 984);
    t.image = c; t.anisotropy = 16; t.generateMipmaps = true; t.needsUpdate = true; n++; } });
  return n;
}
/** Fittings and dirt on the white bodyside, which stayed "broad flat white panels" (reviews to r271): four equipment flaps a side with their locks, and a brown film along the foot */
const FLANK_GLSL = {
  fit: `{ float az = abs(vTrP.z), hz = 1e3; hz = min(hz, abs(az - 3.35)); hz = min(hz, abs(az - 9.0)); hz = min(hz, abs(az - 12.0)); hz = min(hz, abs(az - 15.0)); vec2 hq = vec2(hz, vTrP.y - 1.0), hb = abs(hq) - vec2(0.135, 0.085); float hd = length(max(hb, 0.0)) + min(max(hb.x, hb.y), 0.0) - 0.018, hw = max(max(fwidth(vTrP.y), fwidth(vTrP.z)), 1e-4), hf = min(1.0, 0.0045 / hw);
  float ln = (1.0 - smoothstep(0.003, 0.003 + hw, abs(hd))) * hf, li = (1.0 - smoothstep(0.0025, 0.007 + hw, abs(hd + 0.006))) * step(hd, 0.0) * hf; float lk = length(vec2(hq.x - 0.085, hq.y - 0.058)), lo = 1.0 - smoothstep(0.013, 0.013 + hw, lk), sl = (1.0 - smoothstep(0.0, hw, max(abs(hq.x - 0.085) - 0.0085, abs(hq.y - 0.058) - 0.0018))) * hf;
  diffuseColor.rgb *= (1.0 - 0.8 * ln) * (1.0 + 0.07 * li) * (1.0 - 0.1 * smoothstep(0.05, 0.0, hd) * step(0.0, hd) * step(hq.y, -0.05)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3 + 5.0 * (hq.y - 0.058)), lo * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), sl); }
{ float low = 1.0 - smoothstep(0.82, 1.12, vTrP.y), film = 0.55 + 0.25 * sin(vTrP.z * 1.9 + 2.0 * sin(vTrP.z * 0.6)) + 0.2 * sin(vTrP.z * 5.3 + 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.13), 0.34 * low * low * film); }` };
/** The platform beside a stopped train, as its gloss paint sees it: uPlO the hall's middle (world x, z), 1 with screen doors, the height of the tiled dado; uPlR the platforms' edges and uPlX the walls, across the hall; the colours of floor, dado and wall */
export const PLAT = { uPlO: { value: null }, uPlR: { value: null }, uPlX: { value: null }, uPlF: { value: null }, uPlD: { value: null }, uPlW: { value: null } };
export function setPlat(group) {
  const d = group.userData.plat, e = group.matrixWorld.elements, P = PLAT; if (!d || !P.uPlO.value) return; const E = d.edges;
  P.uPlO.value.set(e[12], e[14], d.psd, d.top); P.uPlR.value.set(E[0] ?? 90, E[1] ?? 90, E[2] ?? 90, E[3] ?? 90); P.uPlX.value.set(d.walls[0], d.walls[1]); P.uPlF.value.fromArray(d.floor); P.uPlD.value.fromArray(d.dado); P.uPlW.value.fromArray(d.wall);
}
/** The painted side. paint: joints cut into it with a dark and a lit edge, flush fixings, a pressed rail at the waist, rain runs under the windows, dirt kicked up along the foot. mirror: what stands beside it, by where each mirrored ray
 *  lands (a gap, a painted edge, the studded strip, the stone and its joints, the wall; the screen doors' sill and posts): as soft tones it read as "smooth vertical grey gradients, no real reflection" (reviews to r297) */
export const SIDE_GLSL = {
  paint: `{ float y = vPanelP.y, z = vPanelP.z, wz = max(fwidth(z), 5e-4), wy = max(fwidth(y), 5e-4), u = z / 1.85, sg = fract(u) < 0.5 ? 1.0 : -1.0, d = (0.5 - abs(fract(u) - 0.5)) * 1.85, up = 1.0 - smoothstep(1.52, 1.56, y);
  float hs = fract(sin(floor(u) * 91.7 + 3.1) * 43758.5);
  float gap = clamp((0.0035 - d) / wz + 0.5, 0.0, 1.0) * min(1.0, 0.007 / wz), lip = clamp((0.0085 - d) / wz + 0.5, 0.0, 1.0) * min(1.0, 0.01 / wz) * (1.0 - gap);
  float g2 = 0.0, l2 = 0.0; if (PANEL_K > 0.9) { float dy = y - 1.348; g2 = clamp((0.003 - abs(dy)) / wy + 0.5, 0.0, 1.0) * min(1.0, 0.006 / wy); l2 = clamp((0.0075 - abs(dy + 0.003)) / wy + 0.5, 0.0, 1.0) * min(1.0, 0.009 / wy) * step(dy, 0.0) * (1.0 - g2); }
  pnB.x += sg * -0.5 * smoothstep(0.013, 0.004, d) * min(1.0, 0.01 / wz) * clamp(1.6 - wz * 160.0, 0.0, 1.0) * clamp(d / wz, 0.0, 1.0);   /* (and none where the edge is under a pixel wide: the two leans met in a staircase over the roof - reviews r163) */   /* the sheet's edge rolled into the joint */
  float ry = y - 1.45, on = 0.0; if (PANEL_K > 0.9) { on = clamp(ry / wy + 0.5, 0.0, 1.0) * clamp((0.05 - ry) / wy + 0.5, 0.0, 1.0); pnB.y += on * (ry - 0.025) / 0.025 * 0.75 * min(1.0, 0.03 / wy); }
  vec2 a = vec2(d - 0.032, (fract(y / 0.17) - 0.5) * 0.17), b = vec2((fract(z / 0.185) - 0.5) * 0.185, y - 1.562); float w = max(wz, wy), sd = min(length(a) + step(1.53, y), length(b)) , sf = PANEL_K > 0.9 ? clamp(1.5 - w * 130.0, 0.0, 1.0) : 0.0;
  float hd = clamp((0.0062 - sd) / w + 0.5, 0.0, 1.0) * sf, rm = clamp((0.0088 - sd) / w + 0.5, 0.0, 1.0) * sf * (1.0 - hd), sk = clamp((0.0021 - sd) / w + 0.5, 0.0, 1.0) * sf;
  float cz = floor(z / 0.085), h1 = fract(sin(cz * 12.9898) * 43758.5), h2 = fract(sin(cz * 78.233) * 24634.6), rx = (fract(z / 0.085) - 0.25 - 0.5 * h2) * 0.085, rl = 1.585 - y;
  float run = step(0.52, h1) * exp(- rx * rx / (0.00001 + 0.00005 * h2)) * smoothstep(0.0, 0.02, rl) * (1.0 - smoothstep(0.1, 0.16 + 0.5 * h1 * h2, rl)) * (0.16 + 0.24 * h2);   /* rain and washing water off the window band */
  vec2 q = vec2(z * 3.1, y * 5.0), i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); vec4 n = fract(sin(vec4(dot(i, vec2(12.9898, 78.233)), dot(i + vec2(1.0, 0.0), vec2(12.9898, 78.233)), dot(i + vec2(0.0, 1.0), vec2(12.9898, 78.233)), dot(i + 1.0, vec2(12.9898, 78.233)))) * 43758.5); float nn = mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
  float fine = fract(sin(floor(z * 55.0) * 41.3) * 9176.3), dirt = (1.0 - smoothstep(0.74, 0.98 + 0.2 * nn + 0.06 * fine, y)) * (0.55 + 0.3 * nn + 0.15 * fine), film = 0.07 * nn + 0.05 * (1.0 - smoothstep(0.0, 0.07, d)) * nn;
  diffuseColor.rgb *= 0.74 * vec3(1.0, 0.99, 0.972) * (0.97 + 0.05 * hs) * (1.0 - 0.2 * lip * sg) * (1.0 + 0.3 * l2) * (1.0 - film) * (1.0 - run); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.34, 0.27), dirt * 0.8);
  diffuseColor.rgb *= (1.0 - 0.93 * max(gap, g2)) * (1.0 - 0.5 * rm * smoothstep(0.004, -0.006, sd == length(b) ? b.y : a.y)) * (1.0 - 0.16 * hd) * (1.0 - 0.75 * sk);
  pnG = (1.0 - max(gap, g2)) * (1.0 - 0.75 * dirt) * (1.0 - 1.4 * run) * (1.0 - 0.7 * max(rm, sk)) * (1.0 - 1.2 * film) * (1.0 - 0.35 * lip);
  /* the body behind the black window band is black too: white, it showed through the hairlines between the trims as a dotted line down each side of a coach joint (review r164) */
  if (PANEL_K > 0.9 && abs(z) < 17.3 && y > 1.612 && y < 2.316 && length(vec2(vPanelP.x, y - 1.487)) > 1.15) { diffuseColor.rgb = vec3(0.012); pnG *= 0.15; } }`,
  mirror: `#if defined( RE_IndirectDiffuse )
{ float pz = floor(vPanelP.z / 1.85), pu = fract(vPanelP.z / 1.85) - 0.5, py = vPanelP.y; vec2 la = vec2(uAxis.y, -uAxis.x); vec3 V_ = inverseTransformDirection(normalize(vViewPosition), viewMatrix), Nw = inverseTransformDirection(normal, viewMatrix), ax_ = vec3(uAxis.x, 0.0, uAxis.y);
  float jn = clamp((0.5 - abs(pu)) * 1.85 / max(1.5 * fwidth(vPanelP.z), 1e-4), 0.0, 1.0);
  Nw = normalize(Nw + ax_ * (0.016 * pu * jn + 0.02 * jn * (fract(sin(pz * 12.9 + 1.7) * 4375.5) - 0.5) + pnB.x) + vec3(0.0, 0.03 * jn * (fract(sin(pz * 78.2 + 0.3) * 4375.5) - 0.5) + 0.003 * sin(py * 11.0 + vPanelP.z * 1.3) + pnB.y, 0.0));   /* (each sheet hung a hair out of true, so the picture breaks at every joint) */
  vec3 R_ = reflect(- V_, Nw), c = vec3(0.05); vec2 o = vPanelW.xz - uPlO.xy; float c_ = saturate(dot(V_, Nw)), X = dot(o, la), Z = dot(o, uAxis), rx = dot(R_.xz, la), rz = dot(R_.xz, uAxis), dr = rx < 0.0 ? -1.0 : 1.0, s = max(abs(rx), 0.03), e = X + dr * 0.25;
  float o1 = step(uPlR.x, e) * step(e, uPlR.y), o2 = step(uPlR.z, e) * step(e, uPlR.w), far = o1 > 0.5 ? (dr > 0.0 ? uPlR.y - X : X - uPlR.x) : o2 > 0.5 ? (dr > 0.0 ? uPlR.w - X : X - uPlR.z) : 0.0, wl = max(dr > 0.0 ? uPlX.y - X : X - uPlX.x, 0.4), tw = wl / s;
  float tf = max(py - 0.69, 0.0) / max(- R_.y, 1e-3), q = s * tf, zf = Z + rz * tf, b = max(min(fwidth(q), 0.4), 0.006 + 0.02 * min(tf, 4.0)), bz = max(min(fwidth(zf), 0.4), 0.006 + 0.02 * min(tf, 4.0));
  float yw = py + R_.y * tw, zw = Z + rz * tw, bw = 0.03 + min(fwidth(yw), 0.4);
  { float pc = abs(fract(zw / 4.6) - 0.5) * 4.6, po = smoothstep(0.95 + bw, 0.95 - bw, pc) * smoothstep(1.15 - bw, 1.15 + bw, yw) * smoothstep(2.15 + bw, 2.15 - bw, yw);   /* the wall: tile, posters on it, the darker or lighter course above, the vault */
    c = mix(uPlD * 0.85, uPlW * 0.8, smoothstep(uPlO.w - bw, uPlO.w + bw, yw)); c = mix(c, vec3(0.16, 0.2, 0.26), po); c = mix(c, vec3(0.03), smoothstep(0.72 + bw, 0.72 - bw, yw) * step(far, wl - 0.5)); }
  float wx = min(fwidth(s * (3.5 - py) / max(R_.y, 0.02)), 3.0);   /* (how much of the ceiling one pixel sees: on the rolled edge of the waist rail the lamps were narrower than a pixel, and crawled along it as white dashes - both reviews r162) */
  if (R_.y > 0.0) { float tc = (3.5 - py) / R_.y; if (tc < tw) { float xc = s * tc, lx = abs(fract(xc / 1.9) - 0.5) * 1.9, bb = max(0.16, wx); c = vec3(0.5) + 1.7 * min(1.0, 0.16 / bb) * smoothstep(0.1 + bb, 0.1 - bb * 0.5, lx);   /* (unbroken: cut into lamps, the light on the waist rail was a row of beads) */ } }
  else if (far > 0.0 && q < far) { vec2 j = abs(fract(vec2(q + 0.11, zf) / 0.6) - 0.5) * 0.6; float jn = max(smoothstep(0.006 + b, 0.0, 0.3 - j.x) * min(1.0, 0.02 / b), smoothstep(0.006 + bz, 0.0, 0.3 - j.y) * min(1.0, 0.02 / bz)), lp = abs(fract(zf / 3.0) - 0.5) * 3.0;
    c = uPlF * (1.0 - 0.45 * jn) * (0.72 + 0.7 * exp(- lp * lp / 0.3)); c = mix(vec3(0.045, 0.052, 0.062), c, smoothstep(0.69 - b, 0.69 + b, q)); c = mix(uPlO.z > 0.5 ? vec3(0.05) : vec3(0.62, 0.54, 0.22), c, smoothstep(0.19 - b, 0.19 + b, q)); c = mix(vec3(0.012), c, smoothstep(0.09 - b * 0.5, 0.09 + b * 0.5, q)); }
  else if (q < wl) c = vec3(0.035);
  if (uPlO.z > 0.5 && far > 0.0) { float tp = 0.09 / s, yp = py + R_.y * tp, zp = abs(Z + rz * tp), po = min(min(abs(abs(zp - 4.3525) - 0.65), abs(abs(zp - 9.75) - 0.65)), abs(abs(zp - 16.3525) - 0.65)), by = max(min(fwidth(yp), 0.1), 0.003), bp = max(min(fwidth(zp), 0.1), 0.003);
    float rail = smoothstep(0.9 + by, 0.9 - by, yp) + smoothstep(2.36 - by, 2.36 + by, yp) * smoothstep(2.43 + by, 2.43 - by, yp), post = smoothstep(0.052 + bp, 0.052 - bp, po) * smoothstep(2.39, 2.38, yp); c = mix(c, vec3(0.5, 0.49, 0.46), clamp(rail + post, 0.0, 1.0)); }
  float F_ = (0.52 + 0.4 * pow(1.0 - c_, 3.0)) * PANEL_K * clamp(pnG, 0.0, 1.0);
  outgoingLight = mix(outgoingLight, irradiance * RECIPROCAL_PI * 1.4 * c, F_ * smoothstep(0.35, 0.7, py)); }
#endif` };
/** where a car's ceiling lamps are, for its ceiling's shader: the middle of one and the pitch of the row (aLampP, the same on every point) */
function ceilLamps(THREE, o) {
  const zs = []; for (const q of o.parent ? o.parent.children : []) if (q.isMesh && q.material && q.material.name === 'strip_light') { const P = q.geometry.attributes.position; for (let i = 0; i + 23 < P.count; i += 24) { let a = 1e9, b = -1e9; for (let k = i; k < i + 24; k++) { a = Math.min(a, P.getZ(k)); b = Math.max(b, P.getZ(k)); } const z = (a + b) / 2; if (!zs.some((v) => Math.abs(v - z) < 0.1)) zs.push(z); } }
  zs.sort((a, b) => a - b); const n = o.geometry.attributes.position.count, A = new Float32Array(n * 2); for (let i = 0; i < n; i++) { A[2 * i] = zs.length ? zs[0] : 0; A[2 * i + 1] = zs.length > 1 ? zs[1] - zs[0] : 2.5; } o.geometry.setAttribute('aLampP', new THREE.BufferAttribute(A, 2));
}
/** the moulding's slight gloss: the lamps along the window heads (x 0.83, y 2.19) as soft streaks down the dome, by where the mirrored ray passes them */
const CEIL_GLOSS = `{ vec2 n = - normalize(vec2(vCeilP.x, vCeilP.y - 1.487)); vec3 V = normalize(vCeilP - vCeilE), R = reflect(V, vec3(n, 0.0)); float l = max(length(R.xy), 0.05), g = 0.0, nv = abs(dot(V.xy, n)); vec2 r = R.xy / l;
  for (int k = 0; k < 2; k++) { vec2 L = vec2(k == 0 ? 0.83 : -0.83, 2.19) - vCeilP.xy; float t = dot(L, r), d = abs(L.x * r.y - L.y * r.x) / (0.035 + 0.09 * max(t, 0.0)); g += step(0.0, t) * exp(- d * d); }
  outgoingLight += outgoingLight * g * ceilG * (0.16 + 0.75 * pow(1.0 - nv, 3.0)); }`;
/** The inside of a door leaf was a "plain white slab with a flat black kick panel" (reviews to r297). In the leaf's own coordinates: a rubber glazing strip round its window, a finger pull by its leading edge, the notice, hand marks and
 *  dirt; and the kick plate in brushed steel, screwed on and scuffed. lead: which way the leading edge lies; side: which side of the car */
function doorInside(THREE, o, cache) {
  const m = /^door_([LR])_\d+_([ab])/.exec(o.name || ''), nm = !Array.isArray(o.material) && o.material && o.material.name; if (!m || (nm !== 'interior_panel' && nm !== 'steel_dark')) return;
  const kick = nm === 'steel_dark', lead = m[2] === 'a' ? 1 : -1, side = m[1] === 'L' ? -1 : 1, key = kick ? 'k' : lead + ':' + side; if (!cache[key]) {
    const src = o.material, c = src.clone(), prevC = src.onBeforeCompile, prevK = src.customProgramCacheKey ? src.customProgramCacheKey() : ''; if (kick) { c.color.setRGB(0.22, 0.224, 0.23); c.metalness = 0; c.roughness = 0.5; }
    if (!kick && !cache.t) cache.t = doorNotice(THREE);
    c.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r); if (!kick) { sh.uniforms.uDin = { value: new THREE.Vector2(lead, side) }; sh.uniforms.uNote = { value: cache.t }; }
      sh.vertexShader = 'varying vec3 vDinP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDinP = position;');
      sh.fragmentShader = 'varying vec3 vDinP;\n' + STEEL_FN + (kick ? '' : 'uniform vec2 uDin; uniform sampler2D uNote;\n') + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + (kick ? `{ float y = vDinP.y - 0.705, z = vDinP.z, w = max(fwidth(y), fwidth(z)) + 1e-5, e = min(min(y, 0.265 - y), 0.292 - abs(z)); vec2 s = vec2(0.27 - abs(z), 0.1165 - abs(y - 0.1325)); float sd = length(s);
  diffuseColor.rgb *= brushed(z, y) * (0.72 + 0.4 * smoothstep(0.0, 0.2, y)) * (1.0 + 0.2 * exp(- z * z / 0.02)); diffuseColor.rgb *= 1.0 - 0.7 * scuff(vec2(z, y)) * smoothstep(0.24, 0.06, y);
  diffuseColor.rgb *= 1.0 + (y > 0.13 ? 0.45 : -0.45) * clamp((0.004 - e) / w + 0.5, 0.0, 1.0); diffuseColor.rgb *= (1.0 - 0.45 * clamp((0.0065 - sd) / w + 0.5, 0.0, 1.0)) * (1.0 + 0.7 * clamp((0.0045 - sd) / w + 0.5, 0.0, 1.0)) * (1.0 - 0.8 * clamp((0.0016 - sd) / w + 0.5, 0.0, 1.0)); }`
        : `{ float y = vDinP.y, z = vDinP.z, w = max(fwidth(y), fwidth(z)) + 1e-5, d = max(max(abs(z) - 0.233, 1.688 - y), (y - 2.435) * 2.0), e = 0.322 - z * uDin.x;
  float gk = clamp((0.02 - d) / w + 0.5, 0.0, 1.0), rim = clamp((0.0025 - abs(d - 0.012)) / w + 0.5, 0.0, 1.0) * min(1.0, 0.005 / w); diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.02, 0.042, d - (y < 1.688 ? 0.006 : 0.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028) + 0.09 * rim, gk);
  { float ed = clamp((0.013 - e) / w + 0.5, 0.0, 1.0), el = clamp((0.004 - abs(e - 0.018)) / w + 0.5, 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), ed) * (1.0 - 0.25 * el); }
  vec2 h = vec2(e - 0.085, y - 1.34), hq = abs(h) - vec2(0.014, 0.075); float hd = length(max(hq, 0.0)) + min(max(hq.x, hq.y), 0.0) - 0.016, fr = clamp((0.009 - hd) / w + 0.5, 0.0, 1.0), cup = clamp(- hd / w + 0.5, 0.0, 1.0);   /* the pull: a steel surround, a dished cup dark under its upper edge */
  diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.018, hd - 0.008 + h.y * 0.05)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38 + 0.9 * h.y * step(0.0, hd)), fr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3) * smoothstep(0.1, -0.09, h.y + 0.5 * abs(h.x)) + 0.03, cup);
  vec2 q = vec2((z + 0.03 * uDin.x) * uDin.y / 0.15 + 0.5, (y - 1.46) / 0.19 + 0.5); if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) { vec4 t = texture2D(uNote, q); diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb * 0.8, t.a); }
  float foot = 1.0 - smoothstep(0.72, 1.35, y), n = 0.5 + 0.25 * sin(z * 21.0 + 2.0 * sin(y * 13.0)) + 0.25 * sin(z * 47.0 + y * 31.0 + 1.0); diffuseColor.rgb *= (1.0 - vec3(0.2, 0.23, 0.28) * foot * (0.5 + 0.7 * n)) * (1.0 - 0.13 * n * exp(- (h.x * h.x / 0.006 + h.y * h.y / 0.03))) * (1.0 - 0.3 * scuff(vec2(z, y - 0.75)) * step(y, 1.12)); }`)); };
    c.customProgramCacheKey = () => prevK + 'doorin1' + kick; cache[key] = c; }
  o.material = cache[key];
}
/** brushed: steel's grain, long along s and fine up t (metres), gone to its mean before it aliases; scuff: a few short heel marks to the square foot */
const STEEL_FN = `float stH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float brushed(float s, float t) { float r = 0.0; for (int k = 0; k < 2; k++) { float p = k == 0 ? 0.0011 : 0.0045, v = t / p, i = floor(v), u = s * (k == 0 ? 9.0 : 4.0) + 7.0 * stH(vec2(i, 3.0)), j = floor(u), f = fract(u); f = f * f * (3.0 - 2.0 * f); r += (mix(stH(vec2(i, j)), stH(vec2(i, j + 1.0)), f) - 0.5) * clamp(1.6 - fwidth(v) * 1.2, 0.0, 1.0); } return 1.0 + 0.3 * r; }
float scuff(vec2 p) { vec2 g = p / vec2(0.11, 0.075), i = floor(g), f = (fract(g) - 0.5) * vec2(0.11, 0.075); float h = stH(i + 4.7), a = (stH(i + 1.3) - 0.5) * 1.6; f = mat2(cos(a), sin(a), - sin(a), cos(a)) * f; return step(0.74, h) * smoothstep(0.0035, 0.001, abs(f.y + 6.0 * f.x * f.x)) * smoothstep(0.03, 0.012, abs(f.x)) * (0.4 + 0.6 * stH(i)); }
`;
const noteTex = (THREE, w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
const FACE = '"Subway Sans", Arial, sans-serif';
/** the notice on the doors: do not lean on them */
function doorNotice(THREE) {
  if (typeof document === 'undefined') return null;
  return noteTex(THREE, 256, 320, (g) => { g.fillStyle = '#f7f7f3'; g.beginPath(); g.roundRect(4, 4, 248, 312, 18); g.fill(); g.lineCap = 'round'; g.strokeStyle = g.fillStyle = '#15171b'; g.fillRect(172, 62, 12, 116); g.beginPath(); g.arc(126, 78, 15, 0, 7); g.fill(); g.lineWidth = 22; g.beginPath(); g.moveTo(130, 108); g.lineTo(112, 146); g.stroke(); g.lineWidth = 13; g.beginPath(); g.moveTo(110, 148); g.lineTo(104, 184); g.moveTo(134, 108); g.lineTo(166, 100); g.stroke();
    g.strokeStyle = '#c8161d'; g.lineWidth = 17; g.beginPath(); g.arc(128, 122, 92, 0, 7); g.moveTo(64, 58); g.lineTo(192, 186); g.stroke(); g.fillStyle = '#15171b'; g.font = `700 31px ${FACE}`; g.fillText('Do not lean', 128, 250); g.fillText('on the doors', 128, 286); });
}
/** the notice on the seat ends by the doors */
function seatNotice(THREE) {
  if (typeof document === 'undefined') return null;
  return noteTex(THREE, 320, 256, (g) => { g.fillStyle = '#17407c'; g.fillRect(0, 0, 320, 256); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.roundRect(10, 10, 300, 236, 14); g.stroke(); g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
    for (const [x, stick, bump] of [[82, 0, 1], [162, 1, 0], [240, 0, 0]]) { g.beginPath(); g.arc(x, 48, 12, 0, 7); g.fill(); g.lineWidth = 19; g.beginPath(); g.moveTo(x, 74); g.lineTo(x, 106); g.lineTo(x + 24, 108); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(x + 27, 108); g.lineTo(x + 28, 138); g.stroke(); if (bump) { g.beginPath(); g.arc(x + 11, 90, 12, 0, 7); g.fill(); } if (stick) { g.lineWidth = 6; g.beginPath(); g.moveTo(x + 44, 80); g.lineTo(x + 44, 138); g.stroke(); } }
    g.font = `700 32px ${FACE}`; g.fillText('Priority seat', 160, 178); g.font = `500 20px ${FACE}`; g.fillText('Please give it up to someone', 160, 208); g.fillText('who needs it more', 160, 230); });
}
/** the shade seats' fronts and seat ends lie in where they meet the floor: the bake's is faint ("contact shadows under seats and partitions weak", reviews to r297). Soft strips round their feet, one mesh to a car. B: [x0, x1, z0, z1, end?] */
function footShade(THREE, o, B) {
  const pos = [], col = [], ix = [], Y = 0.6992; let n = 0; const quad = (P, a) => { P.forEach((p, i) => { pos.push(p[0], Y, p[1]); col.push(0, 0, 0, a[i]); }); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
  /* a rim round a box: full at its foot, falling off in two steps, mitred at the corners */
  for (const [x0, x1, z0, z1, end] of B) { const s = Math.sign(x0 + x1), xi = s > 0 ? x0 : x1, xo = s > 0 ? x1 : x0; const R = end ? [[0, 0.62], [0.05, 0.3], [0.17, 0]] : [[0, 0.7], [0.06, 0.36], [0.24, 0]];
    for (let k = 0; k + 1 < R.length; k++) { const [a, A] = R[k], [b, C] = R[k + 1]; quad([[xi - s * a, z0 - a * end], [xi - s * a, z1 + a * end], [xi - s * b, z1 + b * end], [xi - s * b, z0 - b * end]], [A, A, C, C]);
      if (end) for (const [z, f] of [[z0, -1], [z1, 1]]) quad([[xi - s * a, z + f * a], [xo, z + f * a], [xo, z + f * b], [xi - s * b, z + f * b]], [A, A, C, C]); } }
  if (!n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'foot_shade', color: 0x000000, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false })); m.name = 'foot_shade'; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 1; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); return m;
}
/** The seat moquette's pattern pulled toward its navy ground: keep is the share of the printed contrast left (linear colour). */
export const MOQUETTE_CALM = { ground: [0.035, 0.045, 0.08], keep: 0.7 };
/** the bore past the cab's side window: one texture tile spans five 0.61 m rings; the flange bands' motion blur in canvas px */
export const CAB_BORE = { tile: 3.05, blur: 9 };
/** Tail lamps: the baked `taillight` material is a hot emissive red, which ACES tone mapping bleaches to pink. Swap it for an unlit, un-tone-mapped LED red (a lamp is its own light). */
export function ledTailLamps(THREE, root) {
  const led = new THREE.MeshBasicMaterial({ color: 0xff0a00, toneMapped: false, side: THREE.DoubleSide }); led.name = 'taillight_led';
  root.traverse((o) => { if (!o.isMesh) return; if (Array.isArray(o.material)) o.material = o.material.map((m) => (m && /^taillight$/.test(m.name || '') ? led : m)); else if (o.material && /^taillight$/.test(o.material.name || '')) o.material = led; });
}
export async function loadTrainTemplate(THREE, GLTFLoader, url) {
  try {
    const gltf = await new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));
    return { scene: gltf.scene, ok: true };
  } catch (e) {
    console.warn('[sim] train.glb unavailable, using placeholder', e && e.message);
    return { scene: proceduralTrain(THREE), ok: false };
  }
}

function proceduralTrain(THREE) {
  const root = new THREE.Group(); root.name = 'train';
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8741a, roughness: 0.6, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.8 });
  for (let c = 0; c < 2; c++) {
    const car = new THREE.Group(); car.name = 'car_' + c;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.0, 13.8), mat); body.position.set(0, 1.5, (c ? 1 : -1) * 6.9); body.name = 'car_' + c + '_exterior';
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.7, 11), dark); win.position.set(0, 1.9, (c ? 1 : -1) * 6.9);
    car.add(body, win); root.add(car);
  }
  const eye = new THREE.Object3D(); eye.name = 'cab_eye'; eye.position.set(0, 1.98, -12.15); root.add(eye);
  return root;
}


/* the route diagram redrawn at 4x (4096 x 512) in the layout of tools/assets_tex.py tex_route_map: the baked 1024 x 128 strip, stretched over a 1.3 m panel
   at arm's length, blurred the station names (blind reviews r139, r140: "the line-map strips are stretched and blurry - Kelvinhall, Ibrox") */
let ROUTE_CANVAS;
function routeMapCanvas() {
  if (ROUTE_CANVAS !== undefined || typeof document === 'undefined') return ROUTE_CANVAS || null;
  const K = 4, W = 1024 * K, H = 128 * K, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (!g) return (ROUTE_CANVAS = null);
  const orange = 'rgb(232,102,26)', navy = 'rgb(24,44,110)', F = (px) => `bold ${px * K}px Inter, "DejaVu Sans", Arial, sans-serif`;
  g.fillStyle = 'rgb(245,243,236)'; g.fillRect(0, 0, W, H); g.fillStyle = orange; g.fillRect(0, 0, W, 4 * K); g.fillRect(0, H - 3 * K, W, 3 * K);
  const names = ['Govan', 'Ibrox', 'Cessnock', 'Kinning Park', 'Shields Rd', 'West St', 'Bridge St', 'St Enoch', 'Buchanan St', 'Cowcaddens', "St George's X", 'Kelvinbridge', 'Hillhead', 'Kelvinhall', 'Partick'];
  const n = names.length, x0 = 50 * K, x1 = W - 50 * K;
  /* the line high on the strip and every name below the band it covers: the grab-rail crosses the strip's upper half from a seat or the aisle, and hid every other name and the header (blind review r144: "station labels cut off or hidden by the orange grab-rail") */
  g.fillStyle = orange; g.fillRect(x0, 20 * K, x1 - x0, 8 * K);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  names.forEach((nm, i) => { const x = x0 + (x1 - x0) * i / (n - 1), up = i % 2 === 0;
    g.fillStyle = navy; g.fillRect(x - 0.5 * K, 30 * K, 1 * K, (up ? 34 : 58) * K);
    g.beginPath(); g.arc(x, 24 * K, 7 * K, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3 * K; g.strokeStyle = navy; g.stroke();
    g.fillStyle = navy; g.font = F(14); g.fillText(nm, x, (up ? 74 : 98) * K); });
  /* (no header line: the rail covers y 30 - 65 of the strip, and below the names there is no room left for it) */
  return (ROUTE_CANVAS = c);
}

/** averages each vertex normal with the normals of the coincident vertices within maxDeg of it (the GLB's split vertices kept every facet
 *  flat), leaving creases sharper than that alone */
function smoothNormals(geo, maxDeg) {
  const P = geo.attributes.position, N = geo.attributes.normal; if (!P || !N) return;
  const key = (i) => `${Math.round(P.getX(i) * 2000)},${Math.round(P.getY(i) * 2000)},${Math.round(P.getZ(i) * 2000)}`, groups = new Map();
  for (let i = 0; i < P.count; i++) { const k = key(i); let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(i); }
  const c = Math.cos(maxDeg * Math.PI / 180), out = new Float32Array(N.count * 3);
  for (const g of groups.values()) for (const i of g) { let x = 0, y = 0, z = 0; const ax = N.getX(i), ay = N.getY(i), az = N.getZ(i);
    for (const j of g) { const bx = N.getX(j), by = N.getY(j), bz = N.getZ(j); if (ax * bx + ay * by + az * bz >= c) { x += bx; y += by; z += bz; } }
    const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
  N.array.set(out); N.needsUpdate = true;
}

export class TrainView {
  /** Generic over the number of cars / doors in the GLB (car_0..car_N, door_L_i / door_R_i). */
  constructor(THREE, template, ctx) {
    this.THREE = THREE;
    const root = template.clone(true);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    this.zMin = box.min.z; this.zMax = box.max.z; this.length = box.max.z - box.min.z; this.frontOffset = -box.min.z;
    const wz = new THREE.Vector3(), worldDoorZ = {};
    root.traverse((o) => { if (/^door_[LR]_\d+$/.test(o.name)) { o.getWorldPosition(wz); worldDoorZ[o.name] = wz.z; }
      const m2 = /^(door_[LR]_\d+)_([ab])$/.exec(o.name); if (m2) { o.getWorldPosition(wz); const q = (worldDoorZ[m2[1] + '#'] = worldDoorZ[m2[1] + '#'] || []); q.push(wz.z); if (q.length === 2) worldDoorZ[m2[1]] = (q[0] + q[1]) / 2; } });   // rev 7: two bi-parting leaves per opening, centre = mean of the leaves
    const top = (root.children.length === 1 && root.children[0].name === 'train') ? root.children[0] : root;
    const carNodes = top.children.filter((c) => /^car_\d+$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    this.carInfo = carNodes.map((n) => { const b = new THREE.Box3().setFromObject(n); return { node: n, zc: (b.min.z + b.max.z) / 2, len: b.max.z - b.min.z, zmin: b.min.z }; });
    if (!this.carInfo.length) this.carInfo = [{ node: null, zc: -this.length / 4, len: this.length / 2 }, { node: null, zc: this.length / 4, len: this.length / 2 }];
    this.cars = this.carInfo.map((c, i) => { const g = new THREE.Group(); g.name = 'carGroup' + i; g.matrixAutoUpdate = false; return g; });
    this.byName = {};
    const nearest = (z) => { let bi = 0, bd = 1e9; this.carInfo.forEach((c, i) => { const d = Math.abs(c.zc - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
    for (const k of [...top.children]) {
      const m = /^car_(\d+)/.exec(k.name);
      const ci = m && this.carInfo[+m[1]] ? +m[1] : nearest(k.position.z || 0);
      k.position.z -= this.carInfo[ci].zc; k._car = ci;
      this.cars[ci].add(k);
    }
    this.root = new THREE.Group(); this.root.name = 'trainView';
    this.cars.forEach((g) => this.root.add(g));
    this.root.traverse((o) => { if (o.name) this.byName[o.name] = o; });
    this.doorsL = []; this.doorsR = []; this.doorZ = [];
    this.doubleDoors = !!this.byName['door_R_0_a'] || !!this.byName['door_L_0_a'];
    for (let i = 0; i < 40; i++) {
      if (this.doubleDoors) {   // A3 rev 7: leaf a (nose side) opens -Z by 0.6 m, leaf b (rear side) opens +Z by 0.6 m
        const la = this.byName['door_L_' + i + '_a'], lb = this.byName['door_L_' + i + '_b'], ra = this.byName['door_R_' + i + '_a'], rb = this.byName['door_R_' + i + '_b'];
        if (!la && !ra) break;
        if (la) this.doorsL.push({ leaves: [{ n: la, z0: la.position.z, dir: -1 }, { n: lb, z0: lb.position.z, dir: 1 }] });
        if (ra) this.doorsR.push({ leaves: [{ n: ra, z0: ra.position.z, dir: -1 }, { n: rb, z0: rb.position.z, dir: 1 }] });
        continue;
      }
      const l = this.byName['door_L_' + i], r = this.byName['door_R_' + i];
      if (!l && !r) break;
      const dir = 1; // revision 2: every leaf slides 1.2 m toward the rear
      if (l) this.doorsL.push({ leaves: [{ n: l, z0: l.position.z, dir, travel: 1.2 }] });
      if (r) this.doorsR.push({ leaves: [{ n: r, z0: r.position.z, dir, travel: 1.2 }] });
    }
    // door opening centres in root coordinates (one leaf per opening, centre of the opening = leaf closed pos)
    const refKey = this.doorsR.length ? 'door_R_' : 'door_L_';
    for (let i = 0; i < 40 && worldDoorZ[refKey + i] != null; i++) this.doorZ.push(worldDoorZ[refKey + i]);
    this.cabEye = this.byName.cab_eye || null;
    this.cabScreen = this.byName.cab_screen || null;
    this.cabSpeedo = this.byName.cab_speedo || null;
    this.eyeLocal = this.cabEye ? this.cabEye.position.clone() : new THREE.Vector3(0, 1.98, this.zMin + 1.8);
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      if (/_exterior/.test(o.name || '') && o.material && o.material.name === 'panel_ceiling') { o.visible = false; return; }   /* (a 1 cm strip laid along the crown of the roof, stopping short at each joint: edge-on from the platform, a "stepped, ragged dark fringe" - reviews r156, both) */
      if (!o.geometry.userData.smoothed && (Array.isArray(o.material) ? o.material : [o.material]).some((m) => m && m.name === 'interior_ceiling')) { o.geometry.userData.smoothed = true; smoothNormals(o.geometry, 30); roundArch(o.geometry, SHELL_ARC); }   /* (the dome's facets shaded as flat bands converging down the car - blind reviews r140, r141: "visible faceted shading bands") */
      if (!o.geometry.userData.rounded && !Array.isArray(o.material) && o.material && o.material.name === 'interior_panel') { o.geometry.userData.rounded = true; if (/^door_/.test(o.name)) skinRound(o); else roundArch(o.geometry, SHELL_ARC);   /* (the window surrounds follow it) */ try { lampHousings(THREE, o); } catch (e) { console.warn('[sim] lamp housings', e && e.message); } }
      if (!o.geometry.userData.seated && !Array.isArray(o.material) && o.material && o.material.name === 'glass_clear') { o.geometry.userData.seated = true; seatScreens(o); }
      if (!o.geometry.userData.archSmoothed && (Array.isArray(o.material) ? o.material : [o.material]).some((m) => m && /^(glass_black|livery_white|skirt_black|subway_orange|rubber_black|glass_tint|glass_window)$/.test(m.name || ''))) { o.geometry.userData.archSmoothed = true; if (!Array.isArray(o.material)) skinRound(o); /* (cut along the true curve like the linings they meet: a door's rubber seal, in 8 degree chords, bulged past the pillar's finer edge in the middle of each one - a broken line of black dashes down every doorway, blind reviews r137) */ smoothNormals(o.geometry, 38); if (!Array.isArray(o.material) && /^(rubber_black|glass_black)$/.test(o.material.name) && /_exterior/.test(o.name)) { try { trimEdges(o); if (o.material.name === 'glass_black') { const gl = this.byName[o.name.replace(/_exterior.*$/, '_glass')], L = []; if (gl) gl.traverse((q) => { if (q.isMesh && q.material && q.material.name === 'glass_tint') L.push(q); }); paneBorders(THREE, o, L); } } catch (e) { console.warn('[sim] trim edges', e && e.message); } } }   /* (the window arches and body curves came flat-faced: with the lamps reflected in them each facet lit as a hard grey block; the doors' edges, seals and panes were left out until r267: "a pale glare block lies across the solid orange door edge", both reviewers) */
      if (!o.geometry.userData.exitSign && !Array.isArray(o.material) && o.material && o.material.name === 'sos_green') { o.geometry.userData.exitSign = true; exitSign(THREE, o); }
      /* the saloon's furniture, once for both trains (they share the geometry). A piece that is not what was measured keeps its old shape */
      { const nm = Array.isArray(o.material) ? '' : (o.material && o.material.name) || '', G = o.geometry, sal = /_saloon/.test(o.name || ''), once = (f) => { if (G.userData.refit) return; G.userData.refit = true; try { return f(); } catch (e) { console.warn('[sim] ' + nm, e && e.message); } }, white = () => { if (!G.attributes.color) G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(G.attributes.position.count * 3).fill(1), 3)); };
        if (nm === 'orange_pole') { once(() => { if (!grabRails(THREE, o)) { smoothNormals(G, 95); const c = new Float32Array(G.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = 0.8879; c[i + 1] = 0.147; c[i + 2] = 0.0123; } G.setAttribute('color', new THREE.BufferAttribute(c, 3)); } }); if (!o.material.vertexColors) { o.material.vertexColors = true; o.material.color.set(0xffffff); o.material.metalness = 0.15; o.material.needsUpdate = true; } }   /* (the colour is on the points: the fittings are steel) */
        if (nm === 'seat_moquette') { once(() => seatPads(THREE, o)); white(); o.material.vertexColors = true; if (!G.attributes.aSeat) G.setAttribute('aSeat', new THREE.BufferAttribute(new Float32Array(G.attributes.position.count * 4).fill(9), 4)); }
        if (nm === 'steel_bright' && sal) once(() => lampBeads(THREE, o)); if (nm === 'floor_light' && sal) once(() => doorPlates(o)); }
      // the route-diagram strips above the windows were baked mirrored left-to-right (text reads backwards): flip the map in U
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
        if (m && m.name === 'route_map_panel' && m.map && !m.map.userData.flipped) { m.map.repeat.x = -1; m.map.offset.x = 1; m.map.userData.flipped = true; const rc = routeMapCanvas(); if (rc) { m.map.image = rc; m.map.anisotropy = 16; } m.map.needsUpdate = true; }
        if (m && (m.name === 'panel_ceiling' || (m.name === 'interior_panel' && /_saloon/.test(o.name || ''))) && !m.userData.coved) { m.userData.coved = true; coveDetail(m); }
        if (m && m.name === 'panel_ceiling' && !o.geometry.attributes.aEnd) ventEnds(THREE, o.geometry);
        if (m && m.name === 'interior_ceiling' && !o.geometry.attributes.aLampP) ceilLamps(THREE, o);
        if (m && m.name === 'interior_ceiling' && !m.userData.toned) { m.userData.toned = true; m.map = null; m.color.set(0xc4c2bc); m.roughness = 0.62;
          /* moulded panels: a shut line every 1.2 m, each panel a shade apart, a slotted vent grille either side of the light and the coves shaded where the dome meets the cant rail
             (blind graphics review r30: "the ceiling is a bare smooth grey shell") */
          const prevC = m.onBeforeCompile, prevK = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
          m.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r);
            sh.vertexShader = 'attribute vec2 aLampP; varying vec2 vLampP; varying vec3 vCeilP, vCeilE;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCeilP = position; vLampP = aLampP; vCeilE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;');
            sh.fragmentShader = 'varying vec2 vLampP; varying vec3 vCeilP, vCeilE; float ceilG = 1.0;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', CEIL_GLOSS + '\n#include <opaque_fragment>').replace('#include <map_fragment>', `#include <map_fragment>
{ float pz = vCeilP.z / 1.2, fz = fract(pz), jw = max(fwidth(pz) * 1.2, 0.004);
  float joint = smoothstep(0.0, jw, fz) * smoothstep(1.0, 1.0 - jw, fz);
  float ax = abs(vCeilP.x), id = floor(pz);
  float tone = 0.94 + 0.1 * fract(sin(id * 12.9898 + 4.1) * 43758.5453);
  float lip = smoothstep(jw, jw * 4.0, fz) * (1.0 - smoothstep(jw * 4.0, jw * 9.0, fz));   /* the lit edge of the next panel's moulded return */
  vec2 mq = vec2(vCeilP.x * 3.1, vCeilP.z * 1.7); float mot = 0.95 + 0.05 * sin(mq.x * 2.3 + sin(mq.y * 1.9)) * sin(mq.y * 2.7 + 1.3) + 0.025 * sin(mq.x * 7.1 - mq.y * 5.3);
  float fm = fract(pz + 0.5), mid = 1.0 - (smoothstep(0.0, jw, fm) * smoothstep(1.0, 1.0 - jw, fm));   /* each panel in two pressings, a lighter seam between */   /* a low mottle over the moulding */
  float trim = smoothstep(0.545, 0.55, ax) * (1.0 - smoothstep(0.575, 0.58, ax));   /* a trim strip down the car where the dome meets the cove */
  float gs = vCeilP.z / 0.024, sw = fwidth(gs), gq = fract(gs), gfd = clamp(1.0 - sw * 1.5, 0.0, 1.0), slot = mix(0.5, smoothstep(0.42 - sw, 0.42 + sw, gq) * smoothstep(1.0, 1.0 - 2.0 * sw, gq), gfd);
  float sdp = mix(0.55, 0.35 + 0.65 * smoothstep(0.95, 0.45, gq), gfd), vlip = (smoothstep(0.30, 0.38, gq) * (1.0 - smoothstep(0.40, 0.44, gq))) * gfd;   /* (each slot black under its near blade and paler where the light reaches in, the blade's edge catching it: even grey bars read as printed - "ceiling vents flat", reviews r140) */
  float gda = abs(ax - 0.44) - 0.043, gdz = (abs(fz - 0.5) - 0.28) * 1.2, gd = max(gda, gdz), gaw = max(fwidth(ax), fwidth(vCeilP.z)) * 0.8 + 1e-5, gx = 1.0 - smoothstep(-gaw, gaw, gd);
  float gfr = smoothstep(-gaw, gaw, gd) * (1.0 - smoothstep(0.012 - gaw, 0.012 + gaw, gd)), gsh = smoothstep(0.012, 0.0125, gd) * (1.0 - smoothstep(0.013, 0.024, gd)), gin = gx * smoothstep(-0.01, 0.0, gd);   /* the frame round it, standing off the ceiling, its shadow, and the dark inside its edge */
  float gscr = 1.0 - smoothstep(0.0026, 0.0026 + gaw, length(vec2(ax - 0.44, (abs(fz - 0.5) * 1.2 - 0.342))));
  vec2 sv = vec2(ax - 0.27, (fz - 0.5) * 1.2); float spk = length(sv);   /* a PA speaker in each panel: a perforated plate in a raised turned rim, not printed rings (blind reviews r243: "concentric-ring decal speaker grilles") */
  vec2 hp = vec2(vCeilP.x, vCeilP.z) / 0.009; hp.x += 0.5 * mod(floor(hp.y), 2.0); float hd = length(fract(hp) - 0.5) * 0.009, haw = max(fwidth(hd), 1e-5);
  float hole = mix(0.3, 1.0 - smoothstep(0.0026 - haw, 0.0026 + haw, hd), clamp(1.6 - fwidth(hp.y) * 2.2, 0.0, 1.0));   /* 2.6 mm holes on a 9 mm stagger, fading to their mean where they would alias */
  float inG = smoothstep(0.0705, 0.0675, spk), rimO = smoothstep(0.085, 0.081, spk) * smoothstep(0.069, 0.073, spk), rdir = sv.y / max(spk, 1e-4);
  float lw = max(fwidth(ax) * 1.2, 0.0015), lseam = 1.0 - smoothstep(0.0, lw, abs(ax - 0.17));   /* a lengthwise shut line either side of the crown: the near bay over the seats read as one blank grey dome (blind reviews r156, r157) */
  float ef = min(fz, 1.0 - fz), sxp = (fract(vCeilP.x / 0.16) - 0.5) * 0.16, srr = length(vec2(sxp, (ef - 0.03) * 1.2)), saw = max(fwidth(vCeilP.x), fwidth(vCeilP.z)), son = step(ax, 0.5) * clamp(1.4 - saw * 260.0, 0.0, 1.0), srim = 1.0 - smoothstep(0.0062, 0.0062 + saw, srr), shd = 1.0 - smoothstep(0.0048, 0.0048 + saw, srr), ssl = 1.0 - smoothstep(0.0016, 0.0016 + saw, srr);
  float scr = son * (0.3 * srim * (1.0 - shd) - 0.03 * shd * (1.0 + sxp * 120.0) + 0.55 * ssl);   /* a row of screws along each panel's ends: a dished rim, a pale head, a dark socket, gone before they are a pixel wide (plain dark discs, they were "dark specks beside the ribs") */
  float pool = 1.0 + 0.22 * exp(-ax * ax / 0.06) - 0.12 * smoothstep(0.25, 0.6, ax);   /* the light falls off from the LED strips toward the coves */
  diffuseColor.rgb *= pool * tone * mot * mix(0.34, 1.0, joint) * (1.0 + 0.2 * lip) * (1.0 - 0.35 * trim) * (1.0 - 0.2 * mid) * mix(1.0, 0.7, smoothstep(0.5, 0.77, ax)) * (1.0 - gx * (0.1 + 0.76 * slot * sdp - 0.14 * vlip)) * (1.0 + 0.1 * gfr) * (1.0 - 0.3 * gsh) * (1.0 - 0.4 * gin) * (1.0 - 0.5 * gscr) * (1.0 - inG * (0.12 + 0.62 * hole)) * (1.0 + rimO * (0.1 + 0.22 * rdir)) * (1.0 - 0.3 * smoothstep(0.088, 0.085, spk) * smoothstep(0.08, 0.085, spk)) * (1.0 - 0.6 * lseam) * (1.0 - scr);
  /* the light the ceiling's own lamps throw along it, a hatch between them in every other panel (a dark gap, its near edge lit, a turnkey at each end), and less brown: it was "a broad, nearly featureless grey-brown gradient" (reviews to r297) */
  float lz = max(abs(fract((vCeilP.z - vLampP.x) / vLampP.y + 0.5) - 0.5) * vLampP.y - 0.65, 0.0), lr = length(vec2(max(abs(ax - 0.15) - 0.025, 0.0), lz)); diffuseColor.rgb *= vec3(0.985, 1.0, 1.03) * (1.0 + 0.85 * exp(- lr / 0.09) + 0.35 * exp(- lr / 0.4));
  { vec2 hb = abs(vec2(vCeilP.x, (fz - 0.5) * 1.2)) - vec2(0.066, 0.2); float hd2 = length(max(hb, 0.0)) + min(max(hb.x, hb.y), 0.0) - 0.014, hw = max(fwidth(vCeilP.x), fwidth(vCeilP.z)) + 1e-5, hh = step(0.5, fract(id * 0.5 + 0.25)), hg = clamp((0.002 - abs(hd2)) / hw + 0.5, 0.0, 1.0) * min(1.0, 0.004 / hw) * hh, hl = clamp((0.0045 - abs(hd2 + 0.006)) / hw + 0.5, 0.0, 1.0) * hh;
    float kd = length(vec2(vCeilP.x, (abs(fz - 0.5) * 1.2 - 0.17))), kr = clamp((0.0105 - kd) / hw + 0.5, 0.0, 1.0) * hh, ks = clamp((0.0022 - abs(vCeilP.x)) / hw + 0.5, 0.0, 1.0) * step(kd, 0.0075) * hh; diffuseColor.rgb *= (1.0 - 0.75 * hg) * (1.0 + 0.09 * hl) * (1.0 - 0.3 * kr + 0.25 * clamp((0.0085 - kd) / hw + 0.5, 0.0, 1.0) * hh) * (1.0 - 0.7 * ks); ceilG = (1.0 - hg) * (1.0 - gx) * joint * (1.0 - inG) * (1.0 - lseam); } }`); };
          m.customProgramCacheKey = () => prevK + 'ceilpanels10'; m.needsUpdate = true; }   /* (r148: "a bare, untextured grey vault" - the joints deepened to 0.55 with a lit lip, panel tones spread, a mottle and a trim strip) */   /* (joints at 0.5 read as "a stray dark arc line across the ceiling" - graphics review r86, r89) */   /* (0xc4c2bc from 0xe9e7e1, rougher: the dome clipped to flat white under the LED strips - graphics review r9) */   /* (the perforated-dot map read as the station's acoustic panels, noisy - graphics review r2: smooth moulded panels) */
        if (m && m.name === 'skirt_black' && !m.userData.solebar) { m.userData.solebar = true; m.color.setRGB(0.052, 0.054, 0.058); m.roughness = 0.62; m.metalness = 0;
          /* the skirt under the body: an extruded sole bar along its top with its bolts, equipment covers under it with their joints, a rolled swage and here and there a louvre, brake dust gathering low down. It was one flat black
             ("a featureless black band, with no sole bar, step or running gear" - reviews r140, r141, both) */
          const prevC = m.onBeforeCompile, prevK = m.customProgramCacheKey ? m.customProgramCacheKey() : ''; m.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r);
            sh.vertexShader = 'varying vec3 vSk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk = position;');
            sh.fragmentShader = 'varying vec3 vSk;\nfloat skH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat skN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(skH(i), skH(i + vec2(1, 0)), f.x), mix(skH(i + vec2(0, 1)), skH(i + vec2(1, 1)), f.x), f.y); }\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{ float y = vSk.y, z = vSk.z, wy = max(fwidth(y), 1e-4), wz = max(fwidth(z), 1e-4), pz = z / 0.875, id = floor(pz), dz = (0.5 - abs(fract(pz) - 0.5)) * 0.875, nn = skN(vec2(z * 1.7, y * 5.0)) * 0.6 + skN(vec2(z * 9.0, y * 14.0)) * 0.4;
  float bar = smoothstep(0.768 - wy, 0.768 + wy, y), lip = bar * (1.0 - smoothstep(0.0, 0.006 + wy, abs(y - 0.814))), und = (1.0 - bar) * smoothstep(0.745, 0.768, y);
  float bz = z / 0.219, bd = length(vec2((fract(bz) - 0.5) * 0.219, y - 0.791)), bw = max(wy, wz), bolt = (1.0 - smoothstep(0.0075 - bw * 0.5, 0.0075 + bw, bd)) * clamp(1.5 - bw * 90.0, 0.0, 1.0), bsh = smoothstep(0.012 + bw, 0.0075, bd) * clamp(1.5 - bw * 90.0, 0.0, 1.0);
  float jt = 1.0 - smoothstep(0.0035, 0.0035 + wz, dz), jl = smoothstep(0.0035, 0.0035 + wz, dz) * (1.0 - smoothstep(0.007, 0.007 + wz, dz)), sw = y - 0.665, swl = smoothstep(0.016, 0.006, abs(sw - 0.007)) - smoothstep(0.016, 0.006, abs(sw + 0.007));
  float lv = step(0.62, skH(vec2(id, 3.0))) * step(0.12, dz) * smoothstep(0.545, 0.55, y) * (1.0 - smoothstep(0.635, 0.64, y)), ls = fract((y - 0.55) / 0.0145), lf = clamp(1.0 - wy * 60.0, 0.0, 1.0), slat = mix(0.6, mix(0.25, 1.35, smoothstep(0.25, 0.9, ls)), lf);
  vec3 c = diffuseColor.rgb * (0.8 + 0.3 * skH(vec2(id, 9.0))) * (0.86 + 0.28 * nn); c *= 1.0 + 0.55 * swl; c *= mix(1.0, slat, lv); c *= (1.0 - 0.85 * jt * (1.0 - bar)) * (1.0 + 0.5 * jl * (1.0 - bar)); c *= 1.0 - 0.6 * und;
  c = mix(c, vec3(0.17, 0.172, 0.178) * (0.85 + 0.3 * nn), bar); c *= 1.0 + 0.5 * lip; c *= 1.0 - 0.45 * bsh * bar; c = mix(c, vec3(0.25, 0.25, 0.255), bolt * bar);
  float dust = smoothstep(0.75, 0.5, y) * (0.25 + 0.5 * nn); diffuseColor.rgb = mix(c, vec3(0.115, 0.092, 0.07), dust * 0.6); }`); };
          m.customProgramCacheKey = () => prevK + 'solebar1'; m.needsUpdate = true; }
        if (m && m.name === 'livery_white' && !m.userData.shaded) { const g = o.geometry; g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;   // the body read as an unshaded white box clipping to flat white (graphics review r12): darken toward the solebar (the underframe's occlusion) and over the roof curve, and take the base down a touch
          const c = m.clone(); c.userData.shaded = true; c.color.multiplyScalar(0.9); const prevC = m.onBeforeCompile, prevK = m.customProgramCacheKey ? m.customProgramCacheKey() : ''; c.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r); sh.uniforms.uBodyY = { value: new THREE.Vector2(y0, Math.max(y1, y0 + 0.01)) };
            sh.vertexShader = 'varying float vBodyY, vBodyZ;\nvarying vec3 vTrP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyY = position.y; vBodyZ = position.z; vTrP = position;');
            sh.fragmentShader = 'uniform vec2 uBodyY;\nvarying float vBodyY, vBodyZ;\nvarying vec3 vTrP;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + FLANK_GLSL.fit).replace('#include <map_fragment>', '#include <map_fragment>\n{ float t = clamp( ( vBodyY - uBodyY.x ) / ( uBodyY.y - uBodyY.x ), 0.0, 1.0 ); diffuseColor.rgb *= mix( 0.58, 1.06, smoothstep( 0.0, 0.6, t ) ) * mix( 1.0, 0.72, smoothstep( 0.62, 1.0, t ) ); float sz = vBodyZ / 1.45, wz = max(fwidth(sz), 1e-4); float dz = abs(fract(sz + 0.5) - 0.5) * 1.45, fz = fwidth(vBodyZ), jz = max(0.0028, 0.6 * fz), lz = 1.0; dz = 1.0; /* (upright joints: index.js draws them every 1.85 m, where the reflection breaks. A second set here, every 1.45 m, fell beside them in odd pairs) */ float bH = uBodyY.y - uBodyY.x, dy = abs(t - 0.86) * bH, fy = fwidth(vBodyY), jy = max(0.0028, 0.6 * fy), ly = 1.0 - (1.0 - smoothstep(jy, jy + fy, dy)) * min(1.0, 0.0028 / (0.6 * fy + 1e-6)) * clamp(1.0 - fy * 12.0, 0.0, 1.0); float eg = min(dy, dz), un = min((0.86 - t) * bH, 1.0), lip = un > 0.0 ? 1.0 - smoothstep(0.003, 0.0095, un) : 0.0; diffuseColor.rgb *= mix(0.16, 1.0, min(lz, ly)) * (0.9 + 0.1 * smoothstep(0.0, 0.02, eg)) * (1.0 + 0.1 * lip * step(0.003, un)); float gh = fract(sin(floor(vBodyZ * 31.0) * 12.9898) * 43758.5453), gh2 = fract(sin(floor(vBodyZ * 31.0 + 1.0) * 12.9898) * 43758.5453), gs = mix(gh, gh2, smoothstep(0.0, 1.0, fract(vBodyZ * 31.0))); float gl = 0.5 + 0.5 * sin(vBodyZ * 2.3 + sin(vBodyZ * 0.71) * 2.0); float grime = (1.0 - smoothstep(0.0, 0.5, t)) * (0.45 + 0.55 * gs) * (0.6 + 0.4 * gl); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.75, 0.68), grime) * (0.975 + 0.025 * gl); }'); };
          c.roughness = Math.min(c.roughness, 0.38); c.customProgramCacheKey = () => prevK + 'bodyshade9';   /* (the side turns under towards its foot, and shows it: at 0.86 it was one pale tone from waist to skirt, 'a lightweight shell' - reviews r166, r167) (each joint a 6 mm dark gap with the panel edges rolled into it and a lit lip under the level ones: 2 cm of flat grey read as painted stripes, reviews r139 - r140, all) */   /* panel seams and a waist/cantrail line, a touch of gloss: "untextured flat white, no seams or sheen" - graphics review r86 */   /* (and streaky brake-dust grime low on the sides, with a faint mottle along the car: the flanks read as flat clean white - blind review r143) */ if (Array.isArray(o.material)) o.material = o.material.map((x) => (x === m ? c : x)); else o.material = c; }
        if (m && m.name === 'seat_moquette' && !m.userData.scaled) { m.userData.scaled = true; for (const k of ['map', 'normalMap', 'roughnessMap']) { const t = m[k]; if (t && !t.userData.scaled) { t.userData.scaled = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.multiplyScalar(3.6); t.needsUpdate = true; } }
          { const prevC = m.onBeforeCompile, prevK = m.customProgramCacheKey ? m.customProgramCacheKey() : ''; m.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r); sh.vertexShader = 'attribute vec4 aSeat;\nvarying vec4 vSeat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeat = aSeat;'); sh.fragmentShader = 'varying vec4 vSeat;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + SEAT_GLSL).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(' + MOQUETTE_CALM.ground.join(', ') + '), diffuseColor.rgb, ' + MOQUETTE_CALM.keep.toFixed(2) + ');'); };
            m.customProgramCacheKey = () => prevK + 'moqcalm2'; m.needsUpdate = true; } }   /* (the rings drawn at full contrast: "too high-contrast" - blind review r172) */   /* (the ring pattern came out about 15 cm across, several times the real moquette's - graphics review r10; at 2.5x still "oversized" - blind reviews r170, r171, both) */
        if (m && m.name === 'glass_tint' && !m.userData.farDim) { m.userData.farDim = true; const prevC = m.onBeforeCompile, prevK = m.customProgramCacheKey ? m.customProgramCacheKey() : '';   /* seen down the car from inside, the panes at a graze mirrored the pale lining at full strength, and with a dark seal round each the far end broke into white bars (reviews to r271): that mirror fades past the rider's own bay. Not from outside the train */
          m.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r); sh.vertexShader = 'varying float vInCar;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 e = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vInCar = step(abs(e.x), 1.1) * step(0.7, e.y) * step(e.y, 2.6); }'); sh.fragmentShader = 'varying float vInCar;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= 1.0 - 0.72 * vInCar * smoothstep(3.0, 8.0, length(vViewPosition));\n#endif'); };
          m.customProgramCacheKey = () => prevK + 'fardim1'; m.needsUpdate = true; }
        if (m && m.name === 'glass_clear' && /_saloon/.test(o.name || '') && !m.userData.toned) { m.userData.toned = true; m.opacity = 0.1; m.depthWrite = false; }   /* (at a quarter of pale blue the screens were a fog over whoever sat behind them) */
        if (m && m.name === 'floor_dark' && !m.userData.toned) { m.userData.toned = true; m.roughness = 0.95; if (m.normalScale) m.normalScale.setScalar(0.3); }   /* (the ribbed rubber: down the car its ribs were smaller than a pixel and each caught the lamps, a field of white dots across the gangway - blind reviews r255, r265) */
        if (m && m.name === 'floor_light' && !m.userData.toned) { m.userData.toned = true; m.color.setRGB(0.15, 0.156, 0.168); m.metalness = 0; m.normalMap = null; m.roughness = 0.95; }
        if (m && m.name === 'steel_bright' && !m.userData.toned) { m.userData.toned = true; m.metalness = 0.2; m.roughness = 0.42; m.color.setRGB(0.5, 0.51, 0.52); }   /* (the window lamps' trim: nine tenths metal with nothing to mirror, it drew black, "a flat strip between black bars" - reviews r139, both) */   /* (at 0.5 and 0.35 every stud of the tread caught the lamps as one white pixel: a field of sparkling dots in the doorways) */   /* (the door-well threshold plates read as untextured placeholder patches at full lightness - graphics review r2: a darker brushed plate; and a third lighter than the rubber round them, as "a hard-edged lighter rectangle" in the floor - reviews r139, both: now the same rubber, raised) */
      }
    });
    { const L = []; this.root.traverse((o) => { if (o.isMesh && /_saloon/.test(o.name || '') && o.material && o.material.name === 'led_diffuser') L.push(o); }); for (const o of L) { try { lampCaps(THREE, o); } catch (e) { console.warn('[sim] lamp caps', e && e.message); } } for (const o of L) { try { windowSeals(THREE, o); } catch (e) { console.warn('[sim] window seals', e && e.message); } } }
    { const L = []; this.root.traverse((o) => { if (o.isMesh && /_saloon/.test(o.name || '') && o.material && o.material.name === 'plastic_dark') L.push(o); }); for (const o of L) { try { const m = seatEnds(THREE, o); if (m) { o.parent.add(m); if (m.userData.shade) o.parent.add(m.userData.shade); m.userData.shade = null; } } catch (e) { console.warn('[sim] seat ends', e && e.message); } } }
    /* the door leaves were flat orange with no seal, button or wear (blind reviews r190: "orange door panels are flat colour with no seals, handles or panel gaps"):
       on each leaf's outer panel, in its own coordinates (centred, z across the leaf; leaf a opens toward -z, so its leading edge is +z), a dark rubber nosing
       down the leading edge, the green-ringed door-open button at hand height beside it, a darker kick zone over the threshold and faint grime streaks */
    { const mats = {}; this.root.traverse((o) => { const mm = o.isMesh && /^door_[LR]_\d+_([ab])_\d+$/.exec(o.name || ''); if (!mm || !o.material || o.material.name !== 'subway_orange') return;
        const lead = mm[1] === 'a' ? 1 : -1; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, key = lead + ':' + bb.max.z.toFixed(3);
        if (!mats[key]) { const c = o.material.clone(), prevC = o.material.onBeforeCompile, prevK = o.material.customProgramCacheKey ? o.material.customProgramCacheKey() : '';
          c.roughness = Math.min(c.roughness, 0.42);
          c.onBeforeCompile = function (sh, r) { if (prevC) prevC.call(this, sh, r); sh.uniforms.uDoor = { value: new THREE.Vector4(lead, bb.max.z, bb.min.y, 0) };
            sh.vertexShader = 'varying vec3 vDoorP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDoorP = position;');
            sh.fragmentShader = 'uniform vec4 uDoor;\nvarying vec3 vDoorP;\nvec3 doorGlow = vec3(0.0);\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += doorGlow;').replace('#include <map_fragment>', `#include <map_fragment>
{ float e = uDoor.y - vDoorP.z * uDoor.x, y = vDoorP.y - uDoor.z, w = max(fwidth(e), 1e-4);
  float seal = 1.0 - smoothstep(0.022, 0.022 + w, e);
  float kick = 1.0 - smoothstep(0.12, 0.3, y);
  /* grime: a soft film thickening toward the threshold, uneven across the leaf (a sine 3.6 cm across ran the height of the leaf and read as "wood grain" - reviews r141) */
  float film = (0.6 + 0.25 * sin(vDoorP.z * 9.0 + 1.3) + 0.15 * sin(vDoorP.z * 23.0 + 4.0)) * (1.0 - smoothstep(0.05, 0.75, y));
  diffuseColor.rgb *= (1.0 - 0.26 * kick) * (1.0 - 0.09 * film);
  /* the push button: a black plate screwed to the leaf, a turned steel collar lit from above, a green lit ring and a low cap with the open sign on it
     (two flat discs, one in the other, were "flat stickers" - reviews r141) */
  vec2 bp = vec2((e - 0.085) * uDoor.x, y - 0.58); float bd = length(bp), bw = max(fwidth(bd), 1e-4); vec2 bn = bp / max(bd, 1e-4);
  vec2 pq = abs(bp) - vec2(0.036, 0.05); float pd = length(max(pq, 0.0)) + min(max(pq.x, pq.y), 0.0) - 0.008;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, 1.0 - smoothstep(0.0, 0.007 + bw, length(max(abs(bp - vec2(0.0, -0.004)) - vec2(0.036, 0.05), 0.0)) - 0.008));   /* its shadow on the leaf */
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022) + 0.05 * smoothstep(-0.0025, 0.0, pd) * step(0.0, bp.y), 1.0 - smoothstep(0.0, bw, pd));
  { float sc = length(vec2(bp.x, abs(bp.y) - 0.047)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36), 1.0 - smoothstep(0.0032, 0.0032 + bw, sc)); }
  float collar = 1.0 - smoothstep(0.034, 0.034 + bw, bd), ringG = 1.0 - smoothstep(0.0265, 0.0265 + bw, bd), cap = 1.0 - smoothstep(0.0205, 0.0205 + bw, bd);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42) + 0.34 * bn.y * (bd > 0.031 ? 1.0 : -0.7), collar);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.42, 0.12), ringG);
  float dome = 0.5 + 0.22 * bp.y / 0.0205 - 0.16 * smoothstep(0.014, 0.0205, bd);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dome) * vec3(0.98, 1.0, 1.0), cap);
  { vec2 q = abs(bp); float ch = max(abs(q.x + q.y * 0.9 - 0.0125) - 0.0018, q.y - 0.0085), bar = max(q.x - 0.0012, q.y - 0.0085); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), (1.0 - smoothstep(0.0, bw, min(ch, bar))) * cap); }   /* < | > */
  doorGlow = vec3(0.02, 0.34, 0.08) * ringG * (1.0 - cap);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035), seal); }`); };
          c.customProgramCacheKey = () => prevK + 'doorleaf2'; mats[key] = c; }
        o.material = mats[key]; }); }
    { const cache = {}; this.root.traverse((o) => { if (o.isMesh) try { doorInside(THREE, o, cache); } catch (e) { console.warn('[sim] door inside', e && e.message); } }); }
    this._m = new THREE.Matrix4();
    this.bogie = this.carInfo.map((c) => Math.max(2, c.len * 0.34));
    const bA = this.byName['car_0_bogie_a'], bB = this.byName['car_0_bogie_b'];
    if (bA && bB) { const half = Math.abs(bA.position.z - bB.position.z) / 2; this.bogie = this.carInfo.map(() => half); }
  }

  /** Measures the interior ceiling height (m above rail head) vs lateral x by casting rays up through the middle cars.
   *  Returns { xs[], head[] } where head = height of the lowest surface above PY+1.2, or null if none. */
  computeHeadroom(floorY = 0.695) {
    const THREE = this.THREE, rc = new THREE.Raycaster(); rc.firstHitOnly = true;
    // put the cars into the root frame temporarily
    this.cars.forEach((g, i) => { g.matrix.makeTranslation(0, 0, this.carInfo[i].zc); g.matrixWorldNeedsUpdate = true; });
    this.root.updateMatrixWorld(true);
    const meshes = []; this.root.traverse((m) => { if (m.isMesh && /(saloon|exterior|cab)(_\d+)?$/.test(m.name || '') || /(saloon|exterior|cab)$/.test((m.parent && m.parent.name) || '')) meshes.push(m); });
    const mid = this.carInfo.slice(1, -1).length ? this.carInfo.slice(1, -1) : this.carInfo;
    const zs = []; for (const c of mid) for (const f of [-0.3, -0.15, 0.15, 0.3]) zs.push(c.zc + f * c.len);
    const xs = [], head = [];
    for (let x = -1.15; x <= 1.1501; x += 0.05) {
      let best = Infinity;
      for (const z of zs) { rc.set(new THREE.Vector3(x, floorY + 1.2, z), new THREE.Vector3(0, 1, 0)); rc.near = 0; rc.far = 3; const h = rc.intersectObjects(meshes, false); if (h.length) best = Math.min(best, h[0].point.y); }
      xs.push(+x.toFixed(3)); head.push(isFinite(best) ? best : null);
    }
    this.headroom = head.some((h) => h != null) ? { xs, head, floorY } : null;
    return this.headroom;
  }
  /** Procedural driver's cab (drive mode only): low sloping desk, TMS on the desk, full-width windscreen with slim pillars,
   *  dark lining. Replaces A3's cab shell, glass and furniture while driving (the nose shell seen from inside is a white vault). */
  buildCab(texTms, texSpeedo) {
    if (this.cabKit) return;
    const THREE = this.THREE, g = new THREE.Group(); g.name = 'cabKit'; g.visible = false;
    const zc = this.carInfo[0].zc, F = this.cars[0];
    if (this.cabEye) this.cabEye.position.z += 0.09;      // driver sits closer to the glass (0.88 m)
    this.eyeLocal = this.cabEye ? this.cabEye.position.clone() : this.eyeLocal;
    const ey = this.eyeLocal;
    /* faint local light, worked out on the cab's own materials only: a real lamp costs every surface in the scene. The bore's glow coming back in through the glass, the camera monitor and dials on the
       right of the desk, and the saloon through the door behind. Without them the right-hand frame and lining were black, with no form ("near black" - the last blind reviews). setGauges carries them along */
    const GP = this._cabGlow = { at: [[0.25, 1.72, -20.7], [0.5, 1.62, -19.25], [0.1, 1.95, -18.1]].map((v) => new THREE.Vector3(v[0], v[1], v[2] - zc)), w: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } }, GC = { value: [[0.16, 0.145, 0.12], [0.028, 0.034, 0.042], [0.14, 0.13, 0.112]].map((v) => new THREE.Vector3(...v)) };
    const std = (c, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide, ...o });
      m.onBeforeCompile = (sh) => { sh.uniforms.uCabP = GP.w; sh.uniforms.uCabC = GC;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCabW;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncw = instanceMatrix * cw;\n#endif\nvCabW = (modelMatrix * cw).xyz; }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCabW; uniform vec3 uCabP[3]; uniform vec3 uCabC[3];').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 cn = inverseTransformDirection(normal, viewMatrix), cg = vec3(0.0); for (int i = 0; i < 3; i++) { vec3 d = uCabP[i] - vCabW; float r2 = dot(d, d); cg += uCabC[i] * max(dot(cn, d) / sqrt(r2 + 1e-4), 0.0) / (r2 + 0.12); } totalEmissiveRadiance += diffuseColor.rgb * cg; }`); };
      m.customProgramCacheKey = () => 'cabGlow1'; return m; };
    // procedural panel textures (seams) so the lining does not read as a flat slab
    const tex = (base, seam, nx, ny) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 128); x.strokeStyle = seam; x.lineWidth = 3; x.strokeRect(1, 1, 126, 126); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); return t; };
    // painted GRP: a faint mottle, no seams (each profile segment has its own 0..1 UV, so a seamed texture tiled into a tile-like grid)
    const grp = (base, n) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 128);
      let h = 9; const rnd = () => ((h = Math.imul(h ^ (h >>> 13), 1274126177) + 1) >>> 0) / 4294967296; for (let i = 0; i < n; i++) { const v = rnd() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},0.035)`; x.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 6, 2 + rnd() * 6); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    void tex;
    void grp;
    // moulded GRP lining, mapped in metres (strip UVs run along the arc and along z, so nothing streaks): a fine stipple, soft smudges, panel joints every 0.9 m
    const liningTex = (relief) => { const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, N, N); x.scale(2, 2);
      let h = 31; const rnd = () => ((h = Math.imul(h ^ (h >>> 13), 1274126177) + 1) >>> 0) / 4294967296;
      const M = 256;   /* (256 units to the 0.9 m panel) */
      if (!relief) for (let i = 0; i < 70; i++) { const r = 10 + rnd() * 40, cx = rnd() * M, cy = rnd() * M, gr = x.createRadialGradient(cx, cy, 0, cx, cy, r), v = rnd() < 0.6 ? '0,0,0' : '255,255,255'; gr.addColorStop(0, `rgba(${v},0.05)`); gr.addColorStop(1, `rgba(${v},0)`); x.fillStyle = gr; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
      if (!relief) for (let i = 0; i < 9000; i++) { const v = rnd() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${0.02 + rnd() * 0.03})`; x.fillRect(rnd() * M, rnd() * M, 0.7, 0.7); }   /* (colour only, and faint: as relief too it stood out as pits, "pitted cab walls" - blind reviews r265, r266) */
      x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, 0, M, 2); x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(0, 2, M, 1);   // joint + its lit lip
      /* (a second joint across the arc, darker joints, and screw heads along both: a faint stipple alone read as an untextured grey dome - graphics review r7) */
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, 0, 3, M); x.fillStyle = 'rgba(255,255,255,0.16)'; x.fillRect(3, 0, 1, M);
      for (let k = 0; k < 8; k++) for (const [sx, sy] of [[16 + k * 32, 8], [9, 16 + k * 32]]) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.beginPath(); x.arc(sx, sy, 2.4, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(sx - 0.6, sy - 0.6, 1.1, 0, 7); x.fill(); }
      if (!relief) { const gr = x.createLinearGradient(0, 0, 0, M); gr.addColorStop(0, 'rgba(0,0,0,0.10)'); gr.addColorStop(0.15, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); x.fillStyle = gr; x.fillRect(0, 0, M, M); }   // each panel darkens toward its edges (grime in the joints)
      const t = new THREE.CanvasTexture(c); if (!relief) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / 0.9, 1 / 0.9); return t; }, lining = liningTex(false), liningRelief = liningTex(true);
    /* the lining's relief as well: the joints and screw heads were tone alone and the shell still read as "untextured grey cab walls" (blind reviews r184) */
    const CAB_BUMP = 4;
    const ceilM = std(0x7c7f84, { emissive: 0x0c0d0f, roughness: 0.6, map: lining, bumpMap: liningRelief, bumpScale: CAB_BUMP });   /* (darker, 0x7c7f84 from 0x9c9fa3: the lit dome clipped toward white over the driver - graphics review r7) */   /* (cool grey laminate: beige read as an untextured shell - graphics review r6) */   /* warm light grey GRP (the blue-navy palette read as flat unlit boxes - graphics review r4) */
    const wallM = std(0x6b6a67, { emissive: 0x0e0d0c, roughness: 0.66, map: lining, bumpMap: liningRelief, bumpScale: CAB_BUMP });
    const surroundM = std(0x44474c, { roughness: 0.46, bumpMap: liningRelief, bumpScale: 0.6 });   /* (no colour map, so index.js gives it the cab to reflect: its rolled edges read as a moulding; as a flat 0x2b2c2e sheet it was a black cut-out) */
    const blackM = std(0x1c1e21, { roughness: 0.6 }), deskM = std(0x5a5c61, { emissive: 0x0d0d0f, roughness: 0.48, metalness: 0.15 }), deskTop = std(0xffffff, { map: null, emissive: 0x16181b, roughness: 1 }); { const p = deskPanel(THREE); deskTop.map = p.map; deskTop.roughnessMap = p.rough; }   /* (its gloss is drawn with it: dull powder coat, smoother panels, and the wear) */
    const R = 1.085, YC = 1.487, FL = 0.695, zf = -19.62, zr = -17.85;
    const add = (o) => { g.add(o); return o; };
    const prof = []; prof.push([-R, FL], [-R, YC]); for (let i = 1; i < 72; i++) { const a = Math.PI - Math.PI * i / 72; prof.push([R * Math.cos(a), YC + R * Math.sin(a)]); }   /* (72, from 24: the arch and the side windows showed their corners) */ prof.push([R, YC], [R, FL]);
    const arc = [0]; for (let i = 1; i < prof.length; i++) arc.push(arc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    // tube strip between z0..z1; skip(i) drops profile segment i (side window opening)
    const strip = (z0, z1, mat, pick, skip) => { const pos = [], uv = [], idx = []; let n = 0;
      for (let i = 0; i < prof.length - 1; i++) { if (skip && skip(i)) continue; const A = prof[i], B = prof[i + 1], my = (A[1] + B[1]) / 2; if (pick && !pick(my)) continue;
        pos.push(A[0], A[1], z0 - zc, B[0], B[1], z0 - zc, B[0], B[1], z1 - zc, A[0], A[1], z1 - zc); uv.push(arc[i], z0, arc[i + 1], z0, arc[i + 1], z1, arc[i], z1);   /* metres: arc length x cab z */ idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
      // radial normals (inward), so the shell shades as one smooth curve: per-quad normals showed every one of the 24 facets as a band
      const nor = []; for (let k = 0; k < pos.length; k += 3) { const x = pos[k], y = pos[k + 1]; if (y > YC + 1e-4) { const l = Math.hypot(x, y - YC) || 1; nor.push(-x / l, -(y - YC) / l, 0); } else nor.push(-Math.sign(x), 0, 0); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); return add(new THREE.Mesh(ge, mat)); };
    const w0 = ey.z - 0.62, w1 = ey.z + 0.30;                                   // left side window z range
    const inWin = (i) => { const l = prof[i][0] <= 0 && prof[i + 1][0] <= 0, r = prof[i][0] >= 0 && prof[i + 1][0] >= 0; const y0 = Math.min(prof[i][1], prof[i + 1][1]), y1 = Math.max(prof[i][1], prof[i + 1][1]); return (l || r) && y0 >= 1.2 && y1 <= 2.031 && Math.abs(prof[i][0]) > 0.9; };
    const lowSeg = (my) => my < 1.30, hiSeg = (my) => my >= 1.30;
    strip(zf, zr, wallM, lowSeg); strip(zf, w0, ceilM, hiSeg); strip(w0, w1, ceilM, hiSeg, inWin); strip(w1, zr, ceilM, hiSeg);
    // window frame bars: a slim satin-metal glazing bar (12 mm in flat black, 0.7 m from the eye, they read as "a thick, blocky black tube" - blind reviews r141, r142)
    const frameM = std(0x3a3e44, { metalness: 0.55, roughness: 0.4 });
    const bar = (a, b, r, m) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 12), m); c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return add(c); };
    /* each side window in one moulded frame with rounded corners, following the shell's curve: a moulding in the lining's own grey over the opening's square corners, and a satin bead round the glass
       (it was straight bars meeting at points: "the side window's angular frame" - blind reviews r265, r266) */
    const gasketM = std(0x4b4d52, { roughness: 0.8 });
    /* (its outer edge ran out to the opening's square corners, a bent sheet with four points: "an angular sheet" - reviews r140, both. The hole's corners are covered instead by a border 38 mm wider than it,
       its own corners rounded, the edge rolled back to the wall) */
    for (const side of [-1, 1]) { const S = R * Math.PI / 6, Lz = w1 - w0, at = (a, z, lift) => { const t = a / R, q = R - lift; return new THREE.Vector3(side * q * Math.cos(t), YC + q * Math.sin(t), w0 + z - zc); };
      /* a loop round the window, ins inside the opening's edge (or outside, less than nought), its corners of radius rc */
      const loop = (ins, rc, lift) => { const out = []; for (const [ca, cz, a0] of [[0, 0, Math.PI], [0, Lz, Math.PI / 2], [S, Lz, 0], [S, 0, -Math.PI / 2]]) { const ka = ca ? S - ins - rc : ins + rc, kz = cz ? Lz - ins - rc : ins + rc; for (let k = 0; k <= 10; k++) { const t = a0 - (1 - k / 10) * Math.PI / 2, va = Math.cos(t), vz = Math.sin(t) * -1; out.push(at(ka + rc * (ca ? Math.abs(va) : -Math.abs(va)), kz + rc * (cz ? Math.abs(vz) : -Math.abs(vz)), lift)); }
        const [na, nz] = ca === 0 && cz === 0 ? [0, 1] : ca === 0 ? [1, 0] : cz ? [0, -1] : [-1, 0]; for (let k = 1; k < 8; k++) { const u = k / 8, da = S - 2 * ins - 2 * rc, dz = Lz - 2 * ins - 2 * rc, a = na ? (na > 0 ? ins + rc + da * u : S - ins - rc - da * u) : (ca ? S - ins : ins), z = nz ? (nz > 0 ? ins + rc + dz * u : Lz - ins - rc - dz * u) : (cz ? Lz - ins : ins); out.push(at(a, z, lift)); } } return out; };
      const inner = loop(0.02, 0.075, 0.012), loops = [inner, loop(-0.026, 0.108, 0.0125), loop(-0.034, 0.115, 0.0095), loop(-0.038, 0.119, 0.001)], n = inner.length, pos = [], idx = []; for (const l of loops) for (const v of l) pos.push(v.x, v.y, v.z);
      for (let q = 0; q + 1 < loops.length; q++) for (let k = 0; k < n; k++) { const a = q * n + k, b = q * n + (k + 1) % n, c = a + n, d = b + n; idx.push(a, c, d, a, d, b); }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals(); add(new THREE.Mesh(fg, gasketM));
      { const sc = loop(0.0, 0.092, 0.0125), pick = [15, 33, 51, 69].filter((k) => k < n), hd = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0042, 0.0046, 0.0012, 14), frameM, pick.length + 4), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);   /* (screws through it: one midway along each side, one at each corner) */
        [...pick, 5, 23, 41, 59].forEach((k, i) => { const v = sc[k % n]; nv.set(-v.x, YC - v.y, 0).normalize(); Q.setFromUnitVectors(up, nv); hd.setMatrixAt(i, M.compose(v, Q, one)); }); add(hd); }
      add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(inner, true, 'centripetal'), 200, 0.006, 8, true), frameM)); }
    /* the left side window was an empty opening onto the unlit bore, a flat black slab (graphics review r148: "side window black"): a pane of glass that
       adds a soft reflection of the cab - the pale shell above, the console's lit screen and lamps below - over whatever lies outside. The eye is fixed
       in the seat, so a painted reflection holds as well as a capture would */
    if (typeof document !== 'undefined') { const ids = []; for (let i = 0; i < prof.length - 1; i++) if (inWin(i) && prof[i][0] < 0) ids.push(i);
      if (ids.length) { const a0 = arc[ids[0]], a1 = arc[ids[ids.length - 1] + 1], c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
        g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.filter = 'blur(10px)';   /* canvas x runs up the window (arc), y along the car */
        const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(70,72,76,0.6)'); gr.addColorStop(1, 'rgba(150,152,156,0.9)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
        g.fillStyle = 'rgba(70,110,170,0.9)'; g.fillRect(20, 150, 60, 80); g.fillStyle = 'rgba(200,205,210,0.8)'; g.fillRect(40, 168, 22, 40);
        for (const [x, y, col] of [[28, 60, '#3aa860'], [28, 84, '#3aa860'], [46, 72, '#e09020'], [30, 110, '#c03030']]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(40,40,44,0.9)'; g.fillRect(0, 118, 256, 10);   /* the window frame's dark reflection */
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.repeat.set(1 / (a1 - a0), 1 / (w1 - w0)); tex.offset.set(-a0 / (a1 - a0), -w0 / (w1 - w0));
        const paneM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.55, toneMapped: false });
        strip(w0, w1, paneM, null, (i) => !(inWin(i) && prof[i][0] < 0)).renderOrder = 2; } }
    /* and through that pane, the bore going by: the lining 30 cm from the glass is lit only by the cab's own light, and at speed its rings, bolts and cable runs
       smear into streaks along the car. The unlit bore left the window a black slab in the tunnel shot (blind review r163: "the left side window is an
       empty black pane"). Faded in with speed by setCabMotion, so a stopped train shows the platform clean */
    if (typeof document !== 'undefined') { const ids = []; for (let i = 0; i < prof.length - 1; i++) if (inWin(i) && prof[i][0] < 0) ids.push(i);
      if (ids.length) { const a0 = arc[ids[0]], a1 = arc[ids[ids.length - 1] + 1], c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d');
        let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        x.fillStyle = 'rgb(30,26,22)'; x.fillRect(0, 0, 128, 512);   /* canvas x up the window (arc), y along the car */
        { const gr = x.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(120,104,86,0.55)'); gr.addColorStop(0.45, 'rgba(84,74,62,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 512); }   /* the cab light falls off up the glass */
        for (let k = 0; k < 26; k++) { const bx = rnd() * 128, bw = 1 + rnd() * 5, v = rnd() < 0.6 ? 0 : 150, a = 0.12 + rnd() * 0.3; x.fillStyle = `rgba(${v},${Math.round(v * 0.9)},${Math.round(v * 0.78)},${a.toFixed(2)})`; x.fillRect(bx, 0, bw, 512); }   /* flanges, bolt rows and cables, smeared into lines */
        for (const [bx, bw] of [[34, 6], [41, 2], [88, 5]]) { x.fillStyle = 'rgba(8,8,8,0.8)'; x.fillRect(bx, 0, bw, 512); x.fillStyle = 'rgba(170,160,140,0.25)'; x.fillRect(bx, 0, 1, 512); }   /* the cable runs: dark, with a glint on top */
        /* the rings' flanges go by as soft bands across the glass, five to a tile (one tile = 5 x 0.61 m): random 2 px flicker read as "a flat motion-blur
           texture", "a painted card" (blind reviews r176, r177, both) */
        { const fl = document.createElement('canvas'); fl.width = 128; fl.height = 512; const f = fl.getContext('2d');
          for (let k = 0; k < 5; k++) { const y0 = k * 512 / 5; f.fillStyle = 'rgba(0,0,0,0.75)'; f.fillRect(0, y0 + 6, 128, 56); f.fillStyle = 'rgba(210,190,160,0.85)'; f.fillRect(0, y0 + 64, 128, 16); f.fillStyle = 'rgba(0,0,0,0.85)'; f.fillRect(0, y0 + 80, 128, 12); }
          x.filter = 'blur(' + CAB_BORE.blur + 'px)'; for (const dy of [-512, 0, 512]) x.drawImage(fl, 0, dy); x.filter = 'none'; }
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / (a1 - a0), 1 / CAB_BORE.tile); tex.offset.set(-a0 / (a1 - a0), 0);
        const boreM = new THREE.MeshBasicMaterial({ color: 0xb0b0b0, map: tex,   /* (toned down: at full strength the streaks were a beige haze over the flanges, bolts and cable cleats behind) */ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0, toneMapped: false });
        const m = strip(w0, w1, boreM, null, (i) => !(inWin(i) && prof[i][0] < 0)); m.renderOrder = 1; m.scale.set(1.004, 1, 1); m.visible = false; this._bore = m; } }
    /* the left side wall under the window was one blank grey sheet (blind reviews r91 - r93: "a huge blank grey panel", "looks unfinished"): a side
       switch panel with its labels, a handset in a cradle, a grab rail along the window sill, and a fire extinguisher on its bracket by the floor */
    { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#2e3034'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#6a6e74'; x.lineWidth = 4; x.strokeRect(6, 6, 500, 244);
      x.fillStyle = '#9097a0'; for (const [px, py] of [[20, 20], [492, 20], [20, 236], [492, 236]]) { x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill(); }
      x.font = '600 22px Arial, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#c8ccd2';
      ['DOOR ISOL', 'SALOON LT', 'P.A.', 'HEATER'].forEach((t, i) => { const cx = 70 + i * 124; x.fillText(t, cx, 206); x.fillStyle = '#15171a'; x.fillRect(cx - 22, 70, 44, 90); x.fillStyle = '#c8ccd2'; });
      x.font = '700 20px Arial, sans-serif'; x.fillStyle = '#e8c850'; x.fillText('CAB SIDE PANEL', 256, 44);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const sx = -R + 0.006, z0 = zf + 0.2, z1 = zf + 0.85, zm = (z0 + z1) / 2 - zc, panelM = std(0xffffff, { map: tex, roughness: 0.55, side: THREE.FrontSide });
      const pl = add(new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, 0.32), panelM)); pl.rotation.y = Math.PI / 2; pl.position.set(sx + 0.012, 1.02, zm);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, z1 - z0 + 0.03), surroundM)).position.set(sx + 0.003, 1.02, zm);
      const sw = std(0xb8bcc2, { roughness: 0.3, metalness: 0.7 });
      for (let i = 0; i < 4; i++) { const zz = z0 + (70 + i * 124) / 512 * (z1 - z0) - zc; const t = add(new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.045, 8), sw)); t.rotation.z = Math.PI / 2 - (i % 2 ? 0.45 : -0.45); t.position.set(sx + 0.035, 1.045, zz); }
      const rail = std(0x9aa0a8, { roughness: 0.25, metalness: 0.85 });
      bar(new THREE.Vector3(sx + 0.06, 1.24, z0 - zc), new THREE.Vector3(sx + 0.06, 1.24, w1 - 0.05 - zc), 0.014, rail);
      for (const zz of [z0, w1 - 0.05]) bar(new THREE.Vector3(sx, 1.24, zz - zc), new THREE.Vector3(sx + 0.06, 1.24, zz - zc), 0.01, rail);
      const hs = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.07), blackM)); hs.position.set(sx + 0.03, 0.95, z1 + 0.12 - zc);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.22), blackM)).position.set(sx + 0.055, 1.07, z1 + 0.12 - zc);
      const red = std(0xb01818, { roughness: 0.35, metalness: 0.2 }), ex = add(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.42, 16), red)); ex.position.set(sx + 0.09, FL + 0.27, z1 + 0.45 - zc);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.06, 12), blackM)).position.set(sx + 0.09, FL + 0.51, z1 + 0.45 - zc);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.16), blackM)).position.set(sx + 0.012, FL + 0.38, z1 + 0.45 - zc); }
    /* and the strip of wall between the side window and the windscreen, the blank grey in both cab shots: a notice plate and a grab handle */
    { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d');
      x.fillStyle = '#d8d6cf'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#e2b51c'; x.fillRect(0, 0, 256, 44);
      x.fillStyle = '#111'; x.font = '700 26px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('CAB 1', 128, 32);
      x.font = '600 20px Arial, sans-serif'; ['NO UNAUTHORISED', 'PERSONS', 'BEYOND THIS POINT'].forEach((t, i) => x.fillText(t, 128, 78 + i * 26));
      x.fillStyle = '#7a7f86'; for (const [px, py] of [[10, 10], [246, 10], [10, 150], [246, 150]]) { x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill(); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const zm = (zf + w0) / 2 - zc, wz = Math.max(0.1, Math.min(0.22, w0 - zf - 0.04)), y = 1.86, px = -Math.sqrt(R * R - (y - YC) * (y - YC)) + 0.012;
      const pl = add(new THREE.Mesh(new THREE.PlaneGeometry(wz, wz * 0.625), std(0xffffff, { map: tex, roughness: 0.5, side: THREE.FrontSide }))); { const n = new THREE.Vector3(-px, YC - y, 0).normalize(), u = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(); pl.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(u, n), u, n)); } pl.position.set(px, y, zm);   /* square to the curved wall, which leans in above the waist */
      const rail = std(0x9aa0a8, { roughness: 0.25, metalness: 0.85 }), hz = zf + 0.035 - zc, hx = -R + 0.07;
      bar(new THREE.Vector3(hx, 1.15, hz), new THREE.Vector3(hx, 1.75, hz), 0.013, rail);
      for (const yy of [1.15, 1.75]) bar(new THREE.Vector3(-R + 0.005, yy, hz), new THREE.Vector3(hx, yy, hz), 0.009, rail); }
    cabTrim(THREE, g, std, { R, YC, zf, zr, zc });
    // front wall with three windscreen bays (driver / centre evacuation door / right); frames are the black wall between them
    { const sh = new THREE.Shape(); sh.moveTo(prof[0][0], prof[0][1]); for (const p of prof) sh.lineTo(p[0], p[1]);
      const arch = (x) => Math.abs(x) >= R ? FL : YC + Math.sqrt(R * R - x * x);
      const bays = [];
      // each bay's head follows the arch (straight heads between two corners crossed the bays as a black X - graphics review r5), corners rounded
      for (const [xa, xb] of [[-1.0, -0.247], [-0.232, 0.232], [0.247, 1.0]]) {   /* (1.5 cm mullions, were 3.5 cm and read as a thick post across the forward view - graphics review r8) */ const top = (x) => arch(x) - 0.07, rc = 0.05, h = new THREE.Path();
        h.moveTo(xa + rc, 1.40); h.lineTo(xb - rc, 1.40); h.quadraticCurveTo(xb, 1.40, xb, 1.40 + rc); h.lineTo(xb, top(xb) - rc);
        h.quadraticCurveTo(xb, top(xb), xb - Math.sign(xb - xa) * rc * 0.7, top(xb - rc * 0.7));
        for (let k = 1; k < 16; k++) { const x = (xb - rc * 0.7) + ((xa + rc * 0.7) - (xb - rc * 0.7)) * k / 16; h.lineTo(x, top(x)); }
        h.lineTo(xa + rc * 0.7, top(xa + rc * 0.7)); h.quadraticCurveTo(xa, top(xa), xa, top(xa) - rc); h.lineTo(xa, 1.40 + rc); h.quadraticCurveTo(xa, 1.40, xa + rc, 1.40); sh.holes.push(h); bays.push(h); }
      // a moulded surround: extruded with a bevel, so each windscreen bay has a rounded reveal that catches the cab light
      const fg = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.005, bevelSegments: 3, curveSegments: 6 });
      const fm = new THREE.Mesh(fg, surroundM); fm.position.z = zf - zc - 0.01; add(fm);
      /* the glazing rubber round each bay, the screws that hold the surround, and at the far side of the right-hand bay the grab handle of a real cab: a bent stainless bar on two flanged feet */
      const rubM = std(0x1b1c1e, { roughness: 0.38 }), zF = zf + 0.0385 - zc;
      for (const h of bays) { const pt = h.getPoints(8).filter((q, i, a) => !i || q.distanceTo(a[i - 1]) > 1e-3); if (pt[0].distanceTo(pt[pt.length - 1]) < 1e-3) pt.pop(); add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt.map((q) => new THREE.Vector3(q.x, q.y, zF - 0.002)), true, 'centripetal'), 220, 0.0065, 8, true), rubM)); }
      const stl = std(0x9aa0a8, { roughness: 0.3, metalness: 0.7 }), on = (a, q, z) => new THREE.Vector3(Math.cos(a) * q, YC + Math.sin(a) * q, z);
      { const as = []; for (let k = 0; k <= 16; k++) as.push(Math.PI * (0.02 + 0.96 * k / 16)); const hd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0062, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).rotateX(Math.PI / 2), stl, as.length), M = new THREE.Matrix4(); as.forEach((a, i) => { const v = on(a, 1.055, zF); hd.setMatrixAt(i, M.makeTranslation(v.x, v.y, v.z)); }); add(hd); }
      { const a0 = 0.1, a1 = 0.47, Q = 1.045, zo = zF + 0.052, pts = [on(a0, Q, zF), on(a0, Q, zo - 0.018)]; for (let k = 0; k <= 8; k++) pts.push(on(a0 + 0.018 + (a1 - a0 - 0.036) * k / 8, Q, zo)); pts.push(on(a1, Q, zo - 0.018), on(a1, Q, zF)); add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 72, 0.0105, 12), stl));
        for (const a of [a0, a1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.006, 24).rotateX(Math.PI / 2), stl); f.position.copy(on(a, Q, zF + 0.003)); add(f); } }
      // central door: thin grey handle strip + hinge line
      { const hm = std(0x3c4046, { metalness: 0.6, roughness: 0.4 }), hd = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.2, 0.012), hm); hd.position.set(0.21, 1.62, zf + 0.035 - zc); add(hd);   /* (in pale grey it caught the cab light: a stray white rod floating in front of the desk - graphics review r56) */
        for (const dy of [-0.085, 0.085]) { const so = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.03), hm); so.position.set(0.21, 1.62 + dy, zf + 0.018 - zc); add(so); } } }   /* stand-offs into the door */
    // rear partition (solid, with a small door window) and floor
    { const sh = new THREE.Shape(); sh.moveTo(prof[0][0], prof[0][1]); for (const p of prof) sh.lineTo(p[0], p[1]);
      const h = new THREE.Path(); h.moveTo(-0.55, 1.5); h.lineTo(-0.15, 1.5); h.lineTo(-0.15, 2.05); h.lineTo(-0.55, 2.05); h.lineTo(-0.55, 1.5); sh.holes.push(h);
      const pm = new THREE.Mesh(new THREE.ShapeGeometry(sh), wallM); pm.position.z = zr - zc; add(pm); }
    { const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, zr - zf), std(0x23262a)); fl.rotation.x = -Math.PI / 2; fl.position.set(0, FL + 0.01, (zf + zr) / 2 - zc); add(fl); }
    // desk: extruded side profile (z, y): cowl at the glass, sloping down toward the driver
    { const sh = new THREE.Shape(); const P = [[0.02, FL], [0.02, 1.50], [0.28, 1.50], [0.58, 1.37], [0.60, 1.34], [0.60, FL]]; sh.moveTo(zf + P[0][0], P[0][1]); for (const p of P) sh.lineTo(zf + p[0], p[1]);
      const ge = new THREE.ExtrudeGeometry(sh, { depth: 2 * R - 0.02, bevelEnabled: false }); ge.rotateY(-Math.PI / 2); ge.translate(R - 0.01, 0, -zc);
      { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), id = g.createImageData(256, 256);   // a moulded-plastic grain: the desk was one flat dark plane (graphics review r11: 'a huge featureless slab')
        let sd = 9; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 256 * 256; i++) { const v = 150 + rnd() * 70; id.data.set([v, v, v, 255], i * 4); } g.putImageData(id, 0, 0);
        { const s = document.createElement('canvas'); s.width = s.height = 32; s.getContext('2d').drawImage(c, 0, 0, 32, 32); g.globalAlpha = 0.85; g.imageSmoothingEnabled = true; g.drawImage(s, 0, 0, 256, 256); g.globalAlpha = 1; }   /* (per-texel white noise at 9 repeats aliased into a fizzing speckle across the desk - blind reviews r156, r157: soften it to a broad moulded mottle) */
        const bump = new THREE.CanvasTexture(c); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(3, 3); deskM.bumpMap = bump; deskM.bumpScale = 0.25; deskM.roughnessMap = bump; deskM.roughness = 1; deskM.metalness = 0.05;   /* (times the map, which is mid grey: at 0.62 it shone, a white sheet of glare under the switches - reviews r163, both) */ deskM.needsUpdate = true; }
      { const seam = std(0x050506, { roughness: 0.7 }), trim = std(0x8a8d92, { roughness: 0.35, metalness: 0.7 }), Wd = 2 * R - 0.08, zF = zf + 0.603 - zc;   // the knee panel: two shut lines, a brushed kick strip and a louvre for the cab heater
        for (const y of [1.18, 0.92]) { const m = new THREE.Mesh(new THREE.BoxGeometry(Wd, 0.006, 0.006), seam); m.position.set(0, y, zF); add(m); }
        for (const x of [-0.42, 0.42]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.26, 0.006), seam); m.position.set(x, 1.05, zF); add(m); }
        { const m = new THREE.Mesh(new THREE.BoxGeometry(Wd, 0.05, 0.01), trim); m.position.set(0, FL + 0.06, zF); add(m); }
        for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.008, 0.012), seam); m.position.set(0.62, 0.80 + i * 0.015, zF); add(m); } }
      add(new THREE.Mesh(ge, deskM)); const top = new THREE.Mesh(new THREE.BoxGeometry(2 * R - 0.04, 0.012, 0.32), [deskM, deskM, deskTop, deskM, deskM, deskM]); { const rk = Math.atan2(0.13, 0.30); top.position.set(0, 1.50 - 0.16 * 0.13 / 0.30 + 0.001 - 0.006 / Math.cos(rk), zf + 0.44 - zc); top.rotation.x = rk; deskControls(THREE, top, std); deskPhone(THREE, top, std, 0.30, 0.336); } add(top); }   /* (on the desk's rake, its face 1 mm proud: tilted the other way it rose 6 cm above the desk's nose, buried the door buttons and every legend behind them, and the buttons' undersides hung below its edge as dark half-ovals - blind reviews r140, r141) */   /* (texture on the top face only: the 12 mm front edge carried a squashed second copy of the legends - blind review r117) */
    const deskY = (u) => 1.50 - Math.max(0, u - 0.28) * (0.13 / 0.30);    // desk top height at u metres behind the glass
    // TMS screens: bezel + display, turned toward the driver's eye
    const eyeV = new THREE.Vector3(ey.x, ey.y, ey.z);
    const screen = (x, u, w, h, tx, ratio) => { const gr = new THREE.Group(); gr.position.set(x, deskY(u) + h * 0.45, zf + u - zc); const bz = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.03), blackM); bz.position.z = -0.016; gr.add(bz);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); pl.position.z = 0.002; gr.add(pl);
      const uv = pl.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); add(gr); gr.lookAt(eyeV.x, eyeV.y - 0.12, eyeV.z - zc); return gr; };
    { const tms = screen(-0.865, 0.22, 0.34, 0.34 * 320 / 512, texTms); tms.position.y += 0.034;   /* on a foot, clear of the desk: its lower corner was sunk in the rake (reviews r138, both) */
      const nk = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.03), blackM), ft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.11), blackM); nk.position.set(-0.87, 1.54, zf + 0.185 - zc); ft.position.set(-0.87, 1.505, zf + 0.2 - zc); nk.rotation.y = ft.rotation.y = tms.rotation.y; add(nk); add(ft); }
    // controls on the driver's right: master controller (traction) and brake handle, door buttons, emergency mushroom
    const cyl = (r, h, x, y, z, m, rx = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m); c.position.set(x, y, z - zc); c.rotation.x = rx; return add(c); };
    const steel = std(0xb9bdc2, { metalness: 0.6, roughness: 0.35 }), redM = std(0xb02020, { emissive: 0x300808 }), grip = std(0x36383c, { roughness: 0.42 });   /* (black plastic is 3 to 5 % grey: at 1 % the lever, its quadrant and the handset were cut-out shapes with no form - "crushed to black", blind reviews r137) */
    const rubber = std(0x2a2c2f, { roughness: 0.75 });
    const handle = (x, u, kind) => { const y0 = deskY(u);
      // a quadrant housing standing proud of the desk, the lever in a slot along it (graphics review r6: "cones on stalks")
      { /* a bevelled quadrant, its curved top carrying the slot and the notch marks (graphics review r17: "controllers are cubes on sticks") */
        const R = 0.16, t0 = Math.asin(0.11 / R), arc = (r, h0) => { const sh = new THREE.Shape(); sh.moveTo(-r * Math.sin(t0), 0); for (let i = 0; i <= 64; i++) { const t = -t0 + 2 * t0 * i / 64; sh.lineTo(r * Math.sin(t), r * Math.cos(t) - R * Math.cos(t0) + h0); } sh.lineTo(r * Math.sin(t0), 0); return sh; };
        const quad = (sh, w, bev, m, dx = 0) => { const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
          const ms = new THREE.Mesh(g, m); ms.position.set(x + dx, y0 + 0.004, zf + u - zc); ms.rotation.x = -0.4; return add(ms); };
        quad(arc(R, 0), 0.066, 0.008, std(0x43464c, { metalness: 0.3, roughness: 0.4 }));
        quad(arc(R + 0.0119, 0), 0.0065, 0, std(0x050506, { roughness: 0.8 }));   // the gate slot
        /* the gate: a brushed plate let into the curve, engraved with the steps, the slot down its middle between two rubber lips (seven white blocks stood on it - r166) */
        quad(arc(R + 0.0088, 0), 0.046, 0.0006, std(0x8b8f95, { metalness: 0.75, roughness: 0.36 })); quad(arc(R + 0.0106, 0), 0.0225, 0.0008, std(0x1b1c1e, { roughness: 0.7 }));
        for (let k = 0; k < 9; k++) { const t = -t0 * 0.86 + (2 * t0 * 0.86) * k / 8, big = k % 2 === 0, m = std(k === 0 && kind !== 'T' ? 0xc02a1c : 0x101113), r = R + 0.0096, c = Math.cos(-0.4), s_ = Math.sin(-0.4), ly = r * Math.cos(t), lz = r * Math.sin(t); for (const s of [-1, 1]) { const nt = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.008 : 0.005, 0.0005, 0.0012), m);
          nt.position.set(x + s * 0.0172, y0 + 0.004 - R * Math.cos(t0) + ly * c - lz * s_ + R * Math.cos(t0) * (1 - c), zf + u - zc + ly * s_ + lz * c - R * Math.cos(t0) * s_); nt.rotation.x = -0.4 + t; add(nt); } } }
      /* a ribbed rubber bellows boot, and grips turned with a barrel and finger ridges (blind reviews r112, r113: "levers are boxes and cylinders, basic primitives") */
      const lathe = (prof, seg = 20) => new THREE.LatheGeometry(prof.map(([r_, y_]) => new THREE.Vector2(r_, y_)), seg);
      const ga = new THREE.Mesh(lathe(Array.from({ length: 13 }, (_, i) => [0.021 - 0.0115 * (i / 12) + (i % 2 ? 0.0035 * (1 - i / 14) : 0), -0.0125 + 0.034 * (i / 12)]).reverse()), rubber); ga.position.set(x, y0 + 0.06, zf + u - zc); add(ga);   // boot
      const grip2 = (a, b, r, m) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), n = 28;
        /* one moulding: a slim waisted barrel running into a rounded end, with two fine grooves by the collar (balls stuck on a ribbed tube, it read as "a chain of overlapping spheres" - review r141) */
        const prof = [], N = 64, e = r * 1.02; for (let i = 0; i <= N; i++) { const y = -L / 2 - e + (L + 2 * e) * i / N, a = Math.abs(y), t = Math.max(0, (a - L / 2 + r * 0.25) / (e + r * 0.25)), body = r * (0.9 + 0.12 * Math.pow(Math.min(1, a / (L / 2)), 2)), gv = 1 - 0.07 * (Math.exp(-Math.pow((a - L * 0.33) / 0.0016, 2)) + Math.exp(-Math.pow((a - L * 0.26) / 0.0016, 2))); prof.push([Math.max(0.0001, body * gv * Math.sqrt(Math.max(0, 1 - t * t))), y]); } void n;
        const c = new THREE.Mesh(lathe(prof, 32), m); c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return add(c); };
      const SL = 0.10;   /* (0.12: the T's red knob stood over the BC gauge from the seat - blind reviews r140, r141) */
      { const st = cyl(0.009, SL, x, y0 + 0.06 + SL / 2, zf + u + 0.02, steel); st.rotation.x = 0.35; }
      const ty = y0 + 0.06 + SL / 2 + SL / 2 * Math.cos(0.35) + 0.008, tz = zf + u + 0.02 + SL / 2 * Math.sin(0.35) - zc;   // the raked stem's tip: the grip sits on it
      if (kind === 'T') { const yw = 0.6, cx = Math.cos(yw), sz = Math.sin(yw);   /* the bar turned, its knob end toward the driver's hand */
        grip2(new THREE.Vector3(x - 0.062 * cx, ty, tz - 0.062 * sz), new THREE.Vector3(x + 0.048 * cx, ty, tz + 0.048 * sz), 0.0165, grip);   // T-handle, dead-man grip
        const k = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 10), redM); k.position.set(x + 0.072 * cx, ty, tz + 0.072 * sz); add(k);   /* (0.021: "oversized red power knob" from the seat - blind review r205) */
        const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.0152, 0.0152, 0.004, 24), steel); cl.position.set(x + 0.0665 * cx, ty, tz + 0.0665 * sz); cl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(cx, 0, sz).normalize()); add(cl); }
      else { grip2(new THREE.Vector3(x, ty, tz - 0.047), new THREE.Vector3(x, ty, tz + 0.047), 0.0165, grip); } };
    handle(-0.20, 0.40, 'T');       // master controller
    handle(-0.56, 0.40, 'lever');   // brake handle
    /* the driver's things on the bare right of the desk (blind reviews r125, r126: "a large empty flat slab"): a radio handset in its cradle with a coiled cord,
       and the duty card in a clip, both lying on the desk's rake */
    { const rake = Math.atan2(0.13, 0.30), plas = std(0x34363a, { roughness: 0.45 }), on = (o, x, u, lift) => { o.position.set(x, deskY(u) + lift, zf + u - zc); o.rotation.x = rake; return add(o); };
      /* a soft contact shadow under each, on the desk (blind review r129, r130: "the duty card floats on the desk without a shadow") */
      const shc = document.createElement('canvas'); shc.width = 64; shc.height = 64; { const q = shc.getContext('2d'); q.filter = 'blur(6px)'; q.fillStyle = 'rgba(0,0,0,0.75)'; q.fillRect(12, 12, 40, 40); }
      const shT = new THREE.CanvasTexture(shc), shM = new THREE.MeshBasicMaterial({ map: shT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      const shadow = (w, d, dy) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), shM); m.position.y = dy; m.renderOrder = 1; return m; };
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 340; const g = cv.getContext('2d'); g.fillStyle = '#efeadb'; g.fillRect(0, 0, 256, 340);
      g.fillStyle = '#1f2a44'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#fff'; g.font = '700 18px Arial'; g.fillText('DUTY 14   OUTER', 12, 24); g.fillStyle = '#222'; g.font = '13px monospace';
      const st = ['Govan', 'Ibrox', 'Cessnock', 'Kinning Pk', 'Shields Rd', 'W Street', 'Bridge St', 'St Enoch', 'Buchanan St', 'Cowcaddens', "St George's X", 'Kelvinbridge', 'Hillhead', 'Kelvinhall', 'Partick'];
      st.forEach((n, i) => { const y = 54 + i * 18.5; g.fillText(n, 12, y); g.fillText('07:' + String(12 + i * 2 + (i > 6 ? 1 : 0)).padStart(2, '0'), 190, y); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(10, y + 4, 236, 1); g.fillStyle = '#222'; });
      const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
      const card = new THREE.Group(); { const pm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.003, 0.2), [plas, plas, std(0xc9c4b6, { map: ct, roughness: 0.85 }), plas, plas, plas]); card.add(pm);
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.008, 0.022), steel); clip.position.set(0, 0.005, -0.09); card.add(clip); card.add(shadow(0.22, 0.28, -0.0022)); }
      /* on a wedge of its own on the flat cowl: laid there at the desk's rake, its near half was inside the desk, the last line cut through (reviews r138, both) */
      { const w = 0.084, d = 0.1, t = d * Math.sin(rake) * 2 / Math.cos(rake), ws = new THREE.Shape(); ws.moveTo(-d, 0); ws.lineTo(d, 0); ws.lineTo(-d, -t * Math.cos(rake)); const wg = new THREE.ExtrudeGeometry(ws, { depth: w * 2, bevelEnabled: false }); wg.rotateY(-Math.PI / 2); wg.translate(w, -0.003, 0); card.add(new THREE.Mesh(wg, plas)); }
      on(card, -0.38, 0.2, 0.036).rotation.y = 0.1; card.scale.setScalar(0.85); }   /* (a size smaller: at full size it lay over the brake quadrant's 'EMER' - blind review r142) */   /* (up the desk, its near edge at the quadrants' legends (u 0.318): at u 0.31 it still lay across 'EMER' and 'OFF', only 10 cm apart - blind review r199) */
    // two analogue gauges in the cowl (brake cylinder / main reservoir), faces turned to the driver; right of the master controller's red knob, which stood over the BC dial from the seat (blind reviews r140, r141)
    { const dial = (label, red) => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), at = (a, q) => [256 + Math.cos(a) * q, 256 + Math.sin(a) * q], ang = (k) => Math.PI * (0.75 + 1.5 * k); x.fillStyle = '#0d0f11'; x.fillRect(0, 0, 512, 512); x.fillStyle = '#f1efe6'; x.beginPath(); x.arc(256, 256, 232, 0, 7); x.fill();
        /* (0 to 10 bar, numbered every 2 and ruled every half: a face with five bare ticks read as a placeholder - "gauges have no numerals", reviews r140) */
        x.strokeStyle = '#c0281e'; x.lineWidth = 14; x.beginPath(); x.arc(256, 256, 212, ang(red), ang(1)); x.stroke(); x.strokeStyle = '#1a1a1a'; x.lineCap = 'butt';
        for (let k = 0; k <= 20; k++) { const big = k % 4 === 0, mid = k % 2 === 0; x.lineWidth = big ? 9 : mid ? 6 : 3; x.beginPath(); x.moveTo(...at(ang(k / 20), big ? 184 : mid ? 192 : 200)); x.lineTo(...at(ang(k / 20), 220)); x.stroke(); }
        x.fillStyle = '#1c1c1c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 46px Arial'; for (let k = 0; k <= 10; k += 2) x.fillText(String(k), ...at(ang(k / 10), 148));
        x.font = '700 52px Arial'; x.fillText(label, 256, 392); x.font = '600 32px Arial'; x.fillText('bar', 256, 342); x.font = '500 15px Arial'; x.fillStyle = '#666'; x.fillText('CL 1.6', 256, 432);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
      let glassTex = null; const gaugeGlass = () => { if (glassTex) return glassTex; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
        x.fillStyle = 'rgba(200,215,225,0.07)'; x.beginPath(); x.arc(64, 64, 64, 0, 7); x.fill();   /* the faint grey of the glass itself */
        const g = x.createRadialGradient(46, 38, 6, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.0)'); g.addColorStop(0.78, 'rgba(255,253,245,0.42)'); g.addColorStop(0.9, 'rgba(255,253,245,0.0)');
        x.save(); x.beginPath(); x.arc(64, 64, 62, Math.PI * 0.95, Math.PI * 1.75); x.arc(64, 64, 40, Math.PI * 1.75, Math.PI * 0.95, true); x.closePath(); x.clip(); x.fillStyle = g; x.fillRect(0, 0, 128, 128); x.restore();   /* the lit crescent, upper left */
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.ellipse(38, 34, 7, 3.5, -0.7, 0, 7); x.fill();   /* a hot glint */
        x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 2; x.beginPath(); x.arc(64, 64, 58, Math.PI * 0.1, Math.PI * 0.6); x.stroke();   /* a weaker rim catch, lower right */
        glassTex = new THREE.CanvasTexture(c); glassTex.colorSpace = THREE.SRGBColorSpace; return glassTex; };
      /* both in one binnacle on the cowl: a moulded case with rounded ends, a hood over the dials against glare, and a foot (they were two bare discs standing on the desk: "gauges have no housing" - blind reviews r265, r266) */
      const bin = new THREE.Group(); bin.position.set(0.0975, 1.556, zf + 0.15 - zc); add(bin); bin.lookAt(eyeV.x, eyeV.y, eyeV.z - zc);
      { const cap = (w, h, c) => { const q = new THREE.Shape(); q.absarc(-w / 2 + h / 2, 0, h / 2, Math.PI / 2, Math.PI * 1.5); q.absarc(w / 2 - h / 2, 0, h / 2, -Math.PI / 2, Math.PI / 2); q.closePath(); return q; }, caseM = std(0x303338, { roughness: 0.5, metalness: 0.1 });
        const ex = (sh, d, z, b) => { const q = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 20 }), caseM); q.position.z = z; bin.add(q); return q; };
        ex(cap(0.268, 0.128), 0.05, -0.056, 0.005);
        { const o = cap(0.284, 0.146), hN = 24, H = new THREE.Shape(), arcP = (h, w, up) => { const p = []; for (let k = 0; k <= hN; k++) { const t = -0.35 + (Math.PI + 0.7) * k / hN; p.push([(Math.cos(t) >= 0 ? 1 : -1) * (w / 2 - h / 2) * Math.min(1, Math.abs(Math.cos(t)) * 6) + Math.cos(t) * h / 2, Math.sin(t) * h / 2]); } return up ? p : p.reverse(); };   /* the hood: a band over the top and down past the ends */
          void o; const A = arcP(0.146, 0.286, true), B = arcP(0.134, 0.274, false); H.moveTo(...A[0]); for (const p of A.slice(1)) H.lineTo(...p); for (const p of B) H.lineTo(...p); H.closePath(); ex(H, 0.075, -0.05, 0); }
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.04), caseM); foot.position.set(0, -0.085, -0.035); bin.add(foot); }
      [['BC', 0.85, -0.067], ['MR', 0.9, 0.067]].forEach(([lab, red, x]) => { const gr = new THREE.Group(); gr.position.set(x, 0, -0.004);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.03, 24), std(0x2a2e33, { metalness: 0.5, roughness: 0.4 })); rim.rotation.x = Math.PI / 2; gr.add(rim);
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.046, 48), new THREE.MeshStandardMaterial({ map: dial(lab, red), roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.08, emissiveMap: null })); face.position.z = 0.016; gr.add(face);
        /* the needle its own piece, turned by setGauges: painted on, the brake cylinder read 4 bar running and stopped, whatever the display said (reviews r141, both) */
        { const nm = new THREE.Shape(); nm.moveTo(0.0356, 0); nm.lineTo(0, 0.0017); nm.lineTo(-0.0105, 0.0013); nm.lineTo(-0.0105, -0.0013); nm.lineTo(0, -0.0017); nm.closePath(); const nd = new THREE.Group(), flat = (g_, c, z) => { const q = new THREE.Mesh(g_, std(c, { roughness: 0.6 })); q.position.z = z; nd.add(q); };
          flat(new THREE.ShapeGeometry(nm), 0x141414, 0); flat(new THREE.CircleGeometry(0.0039, 24), 0x141414, 0.0002); flat(new THREE.CircleGeometry(0.0015, 16), 0x6a6d72, 0.0004); nd.position.z = 0.0172; gr.add(nd); (this._needles = this._needles || {})[lab] = nd; }
        /* a polished bezel ring and a glass over the face, carrying a crescent of the cab's light (blind review r224: "gauges without glass") */
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0485, 0.0045, 8, 32), std(0xc9ccd0, { metalness: 0.85, roughness: 0.22 })); ring.position.z = 0.0165; gr.add(ring);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0465, 32), new THREE.MeshBasicMaterial({ map: gaugeGlass(), transparent: true, depthWrite: false, toneMapped: false })); glass.position.z = 0.0192; glass.renderOrder = 2; gr.add(glass);
        bin.add(gr); }); this.setGauges(0, 7); }
    // on the cowl, right of the gauges: the platform CCTV monitor (four camera tiles) and a strip of lit rocker switches
    { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const x = cv.getContext('2d'); x.fillStyle = '#050607'; x.fillRect(0, 0, 512, 320);
      let h = 77; const rnd = () => ((h = Math.imul(h ^ (h >>> 13), 1274126177) + 1) >>> 0) / 4294967296;
      /* each tile a camera looking down the platform (blind reviews r114, r115: "the CCTV monitor shows placeholder grey wedges"): the vault and its
         light strips, the tiled wall with its orange frieze, the train's side with its doors, the yellow edge line, riders - in a cool CCTV grade */
      for (let k = 0; k < 4; k++) { const ox = 8 + (k % 2) * 250, oy = 8 + Math.floor(k / 2) * 152, w = 244, hh = 146, vx = ox + w * (0.42 + 0.16 * rnd()), vy = oy + hh * 0.42, flip = k % 2 ? -1 : 1;
        x.save(); x.beginPath(); x.rect(ox, oy, w, hh); x.clip();
        x.fillStyle = '#8e969c'; x.fillRect(ox, oy, w, hh);
        const poly = (pts, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) x.lineTo(q[0], q[1]); x.closePath(); x.fill(); };
        const L = flip > 0 ? ox : ox + w, R = flip > 0 ? ox + w : ox;
        poly([[L, oy], [R, oy], [vx, vy]], '#b9bfc2');                                    /* vault */
        for (let j = 0; j < 7; j++) { const t = 1 - j / 7, t2 = 1 - (j + 0.45) / 7; x.strokeStyle = '#f4f6f2'; x.lineWidth = 3 * t; x.beginPath(); x.moveTo(vx + (ox + w * 0.5 - vx) * t, vy + (oy - vy) * t); x.lineTo(vx + (ox + w * 0.5 - vx) * t2, vy + (oy - vy) * t2); x.stroke(); }
        poly([[R, oy], [R, oy + hh * 0.86], [vx, vy]], '#d2d4d0');                        /* tiled wall */
        x.strokeStyle = 'rgba(90,96,100,0.35)'; x.lineWidth = 1; for (let j = 1; j < 12; j++) { const t = j / 12; x.beginPath(); x.moveTo(vx, vy); x.lineTo(R, oy + hh * 0.86 * t); x.stroke(); }
        poly([[R, oy + hh * 0.28], [R, oy + hh * 0.36], [vx, vy + 1], [vx, vy - 1]], '#c2783a');   /* orange frieze */
        poly([[L, oy + hh * 0.08], [L, oy + hh * 0.78], [vx, vy + 3], [vx, vy - 4]], '#e4e4df');   /* train side */
        poly([[L, oy + hh * 0.2], [L, oy + hh * 0.42], [vx, vy - 1], [vx, vy - 3]], '#3a3f45');    /* its window band */
        for (let d = 0; d < 4; d++) { const t0 = 1 - d * 0.24, t1 = t0 - 0.1; const ex = (t) => vx + (L - vx) * t, ey = (t, f) => vy + (oy + hh * f - vy) * t;
          poly([[ex(t0), ey(t0, 0.14)], [ex(t1), ey(t1, 0.14)], [ex(t1), ey(t1, 0.78)], [ex(t0), ey(t0, 0.78)]], '#c77a36'); }   /* door leaves */
        poly([[L, oy + hh * 0.78], [R, oy + hh * 0.86], [R, oy + hh], [L, oy + hh], [vx, vy + 3]], '#9a9c98');   /* platform floor */
        poly([[L, oy + hh * 0.82], [L + flip * w * 0.12, oy + hh], [L + flip * w * 0.16, oy + hh], [vx, vy + 3]], '#e0d060');   /* yellow line */
        for (let q = 0; q < 4; q++) { const t = 0.25 + rnd() * 0.7, px = vx + (ox + w * (flip > 0 ? 0.68 : 0.32) - vx) * t + (rnd() - 0.5) * 30 * t, py = vy + (oy + hh - vy) * t * 0.95, sc = t * 1.6;
          x.fillStyle = ['#2a2d33', '#4a3a36', '#33404e', '#5a5a52'][q]; x.fillRect(px - 4 * sc, py - 26 * sc, 8 * sc, 26 * sc); x.fillStyle = '#7a6f68'; x.beginPath(); x.arc(px, py - 29 * sc, 3.2 * sc, 0, 7); x.fill(); }
        const img = x.getImageData(ox, oy, w, hh), d = img.data; for (let i = 0; i < d.length; i += 4) { const lum = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2], n = (rnd() - 0.5) * 18, row = ((i / 4 / w) | 0) % 3 === 0 ? 0.88 : 1;
          d[i] = (lum * 0.55 + d[i] * 0.45) * row + n; d[i + 1] = (lum * 0.6 + d[i + 1] * 0.4) * row + n; d[i + 2] = (lum * 0.55 + d[i + 2] * 0.45 + 10) * row + n; } x.putImageData(img, ox, oy);
        x.restore();
        x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(ox, oy, 62, 16); x.fillStyle = '#e6e6e6'; x.font = '600 12px monospace'; x.fillText('CAM ' + (k + 1), ox + 5, oy + 12);
        x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(ox + w - 70, oy + hh - 16, 70, 16); x.fillStyle = '#e6e6e6'; x.font = '11px monospace'; x.fillText('08:4' + k + ':1' + (k * 3), ox + w - 66, oy + hh - 4); }
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      /* what the cameras see: stills of the game's own platforms (models/cctv.jpg, four of the review shots cropped and graded as CCTV; models/cctv_saloon.jpg, one still from the ceiling of each car, running between stations). The drawing above stands until they load; every
         review of the cab to r255 called it a placeholder */
      /* two sets of cameras, as on the trains: the platform while stopped, the saloons between stations; the clock is the one on the platforms. (One set with one time, whatever the train was doing, was "one frozen picture" - reviews r139 - r140, all) */
      const mon = this.cctv = { tx, set: '', shown: '', due: 0, pics: {}, want: 'cctv' };
      const load = (n) => { if (mon.pics[n] || typeof Image === 'undefined') return; const im = mon.pics[n] = new Image(); im.onload = () => { im.ready = true; mon.due = 0; }; im.src = new URL('../../models/' + n + '.jpg', import.meta.url).href; };
      const S = 2, c2 = document.createElement('canvas'), two = (n) => String(n).padStart(2, '0'), at = (k) => [8 + (k % 2) * 250, 8 + Math.floor(k / 2) * 152];
      mon.tick = (atStop, now = Date.now()) => { mon.want = atStop ? 'cctv' : 'cctv_saloon'; load(mon.want); if (now < mon.due && mon.set === mon.want) return; const im = mon.pics[mon.want]; if (!im || !im.ready) return; mon.due = now - (now % 1000) + 1000;
        const g = c2.getContext('2d'), w = 244, hh = 146, d = new Date(now), base = mon.set === '' || mon.set !== mon.want;
        if (base) { if (mon.set === '') { c2.width = cv.width * S; c2.height = cv.height * S; tx.dispose(); tx.image = c2; tx.anisotropy = 8; } g.setTransform(S, 0, 0, S, 0, 0); g.fillStyle = '#050607'; g.fillRect(0, 0, 512, 320); mon.set = mon.want; }
        for (let k = 0; k < 4; k++) { const [ox, oy] = at(k), iw = im.width / 2, ih = im.height / 2, bx = w - 62, by = hh - 14;
          if (base) { g.filter = 'brightness(1.5)'; g.drawImage(im, (k % 2) * iw, (k >> 1) * ih, iw, ih, ox, oy, w, hh); g.filter = 'none'; g.fillStyle = 'rgba(0,0,0,0.16)'; for (let y = 0; y < hh; y += 2) g.fillRect(ox, oy + y, w, 0.8);
            const nm = (atStop ? 'PLAT ' : 'CAR ') + (k + 1); g.font = '600 11px monospace'; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(ox, oy, 10 + nm.length * 7, 14); g.fillStyle = '#eef0ee'; g.fillText(nm, ox + 5, oy + 11); }
          g.font = '600 11px monospace'; g.fillStyle = '#17191a'; g.fillRect(ox + bx, oy + by, 62, 14); g.fillStyle = '#eef0ee'; g.fillText(two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()), ox + bx + 5, oy + hh - 4); }
        tx.needsUpdate = true; };
      mon.tick(false);
      const gr = new THREE.Group(); gr.position.set(0.52, 1.575, zf + 0.12 - zc);
      const bz = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.18, 0.035), blackM); bz.position.z = -0.018; gr.add(bz);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.15), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false, color: 0xcfcfcf })); sc.position.z = 0.001; gr.add(sc);
      add(gr); gr.lookAt(eyeV.x, eyeV.y, eyeV.z - zc);
      /* each rocker a dark paddle rocked one way in its bezel with a small lit lens at the pressed end, not a lit green block (blind review r215) */
      { const bez = std(0x101113, { roughness: 0.6 }), pad = std(0x2a2c30, { roughness: 0.45 }), lensOn = std(0x5fdc84, { emissive: 0x2fae58, emissiveIntensity: 1.1 }), lensOff = std(0x3a3d40, { roughness: 0.3 });
        for (let i = 0; i < 6; i++) { const on = i % 3 !== 2, z0 = zf + 0.2 - zc, x = 0.25 + i * 0.035;
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.038), bez); b.position.set(x, 1.504, z0); add(b);
          const rk = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.008, 0.03), pad); rk.position.set(x, 1.509, z0); rk.rotation.x = on ? 0.16 : -0.16; add(rk);
          const ln = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0025, 0.007), on ? lensOn : lensOff); ln.position.set(x, 1.5125 + (on ? 0.0015 : -0.0005), z0 + (on ? -0.009 : 0.009)); ln.rotation.x = rk.rotation.x; add(ln); } }
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.006, 0.06), std(0x1b1c1f, { roughness: 0.4 })); pl.position.set(0.338, 1.502, zf + 0.2 - zc); add(pl); }
    /* (a roller sun blind here hung clear of the windscreen frame: both reviewers read it as a floating black plank - graphics review r3; removed) */
    // driver's seat (seen when looking round) and side-wall furniture
    { const sm = std(0x1d2024), sx = ey.x, sz = ey.z + 0.28; const cu = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.46), sm); cu.position.set(sx, FL + 0.45, sz - zc); add(cu);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.60, 0.09), sm); bk.position.set(sx, FL + 0.82, sz + 0.24 - zc); bk.rotation.x = -0.12; add(bk);
      const hr = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.08), sm); hr.position.set(sx, FL + 1.22, sz + 0.27 - zc); add(hr);
      cyl(0.04, 0.45, sx, FL + 0.22, sz, std(0x777b80)); }
    { const pa = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.17), std(0x16181b)); pa.position.set(-R + 0.02, 1.55, ey.z + 0.55 - zc); add(pa);
      const ex = cyl(0.05, 0.3, R - 0.07, 1.05, zr - 0.15, redM); ex.position.y = 1.0;
      bar(new THREE.Vector3(R - 0.06, 1.2, zf + 0.9 - zc), new THREE.Vector3(R - 0.06, 1.2, zr - 0.4 - zc), 0.013, steel); }
    // ceiling LED strip
    { const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 1.0), new THREE.MeshBasicMaterial({ color: 0xf4f6ff })); led.position.set(0, YC + R - 0.015, (zf + zr) / 2 - zc); add(led); }
    // a dimmed cab light over the desk: in a tunnel the cab took only the bore's faint ambient, so the desk, handles and labels were a black slab.
    // Short range, so it lights the cab and not the lining outside the glass.
    { const cl = new THREE.PointLight(0xfff0dc, 2.2, 2.6, 2); cl.position.set(-0.15, YC + R - 0.45, zf + 0.85 - zc); cl.name = 'cab_fill'; add(cl); }
    // instrument glow: the TMS and button legends wash the desk top (a dark desk in a dark bore read as one flat slab)
    { const gl = new THREE.PointLight(0xbcd2ee, 0.18, 0.9, 2); gl.position.set(-0.78, 1.62, zf + 0.42 - zc); gl.name = 'cab_tms_glow'; add(gl);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(2 * R - 0.3, 0.006, 0.01), new THREE.MeshBasicMaterial({ color: 0xffd9a8 })); lip.position.set(0, 1.495, zf + 0.285 - zc); add(lip);
      const ll = new THREE.PointLight(0xffd9a8, 0.26, 0.8, 1); ll.position.set(-0.32, 1.53, zf + 0.22 - zc); add(ll); }   /* (over the strip, and falling off gently: it sat 5 cm under the power lever's grip, whose underside it burnt to a white line - reviews r139, both) */
    // headlights: the bore ahead lit 20 - 40 m out, so the lining rings and the running rails read from the cab (graphics review r5: "a murky ring tunnel with no track readable")
    { const hl = new THREE.SpotLight(0xfff2dc, 90, 55, 0.42, 0.65, 1.3); hl.position.set(0, 1.05, zf - 0.35 - zc); hl.target.position.set(0, 0.55, zf - 30 - zc); hl.name = 'cab_headlight'; add(hl); add(hl.target); }
    this.cabKit = g; F.add(g);
    this.setDest('INNER CIRCLE');
  }
  /** Paints the amber LED destination display above the cab glazing (cab_dest / cab_dest_rear, UV 0..1, flipY=false). */
  setDest(text) {
    const THREE = this.THREE; if (this._destText === text) return; this._destText = text;
    const nodes = [this.byName.cab_dest, this.byName.cab_dest_rear].filter(Boolean); if (!nodes.length) return;
    if (!this._destCanvas) { const c = document.createElement('canvas'); c.width = 512; c.height = 68; this._destCanvas = c; this._destTex = new THREE.CanvasTexture(c); this._destTex.colorSpace = THREE.SRGBColorSpace; this._destTex.flipY = false;
      for (const n of nodes) n.traverse((o) => { if (o.isMesh) { if (n === this.byName.cab_dest_rear) { o.geometry = o.geometry.clone(); const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); uv.needsUpdate = true; }   /* the rear blind is the front quad seen from the other side: it read mirrored */
        o.material = o.material.clone(); o.material.map = this._destTex; o.material.emissiveMap = this._destTex; o.material.emissive.set(0xffffff); o.material.needsUpdate = true; } }); }
    const g = this._destCanvas.getContext('2d'); g.fillStyle = '#120900'; g.fillRect(0, 0, 512, 68); g.fillStyle = '#ffb02e'; g.font = '700 40px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 36); this._destTex.needsUpdate = true;
  }
  /**
   * Unit and car numbers on the bodywork (research/train-numbering.md): "305A".."305D" on both flanks of cars 0..3 and
   * the unit number "305" on each cab front; null hides them (a train that is not in service). The plates are decals
   * on the A3 model's plain white flank panels (below the window band, clear of door pairs and roundels) and on the dark
   * panel beside the cab-front roundel, found by scanning models/train.glb; each site is re-checked with rays against the
   * live mesh and silently dropped if the surface there is not what was scanned (a different model: no plates, no harm).
   * Where the real units carry their numbers is not verified: this is a plausible, legible choice.
   */
  setUnit(unit) {
    unit = unit == null ? null : unit; if (this._unit === unit && this._plates) return; this._unit = unit;
    if (!this._plates) { if (unit == null) return; this._buildPlates(); }
    for (const p of this._plates) {
      if (unit != null) { const t = p.nose ? String(unit) : `${unit}${String.fromCharCode(65 + p.car)}`; if (p.set.text !== t) paintPlate(p.set, t); }
      p.mesh.visible = unit != null && !(this._driveCab && p.car === 0);
    }
  }
  _buildPlates() {
    const THREE = this.THREE, plates = this._plates = [];
    const four = this.carInfo.length === 4 && this.carInfo.every((c) => c.node) && Math.abs(this.zMax - 20.108) < 0.3 && Math.abs(this.zMin + 20.108) < 0.3;
    if (!four || typeof document === 'undefined') return;
    const saved = this.cars.map((g) => g.matrix.clone());
    this.cars.forEach((g, i) => { g.matrix.makeTranslation(0, 0, this.carInfo[i].zc); g.matrixWorldNeedsUpdate = true; });   // root frame = train frame while we measure
    this.root.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(), V = THREE.Vector3, geo = new THREE.PlaneGeometry(1, 1);
    const meshesOf = (ci, re) => { const a = []; this.cars[ci].traverse((o) => { if (o.isMesh && re.test(o.name)) a.push(o); }); return a; };
    const hit = (list, o, d, far, want) => { rc.set(o, d); rc.near = 0; rc.far = far; const h = rc.intersectObjects(list, false)[0]; if (!h) return null; const m = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material; return m && m.name === want ? h : null; };
    const newSet = (w, h, ink) => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.6, metalness: 0 }); return { c, tex, mat, ink, text: null, w, h }; };
    const sideSets = [0, 1, 2, 3].map(() => newSet(PLATE.sideW, PLATE.sideH, PLATE.sideInk)), noseSets = [newSet(PLATE.noseW, PLATE.noseH, PLATE.noseInk), newSet(PLATE.noseW, PLATE.noseH, PLATE.noseInk)];
    const add = (set, car, nose, pos, rotY) => { const m = new THREE.Mesh(geo, set.mat); m.scale.set(set.w, set.h, 1); m.position.copy(pos); m.rotation.y = rotY; m.renderOrder = 2; m.frustumCulled = false; m.name = nose ? 'unit_nose' : 'unit_plate'; m.visible = false;
      this.cars[car].add(m); plates.push({ mesh: m, set, car, nose }); };
    // flanks: the clear white panel of each car (y 0.98..1.22 all livery_white across the plate's width) - both sides
    PLATE.sideZ.forEach((z, ci) => {
      const ext = meshesOf(ci, /_exterior(_\d+)?$/);
      for (const s of [1, -1]) {
        let x = null, ok = true;
        for (const y of [PLATE.y - 0.12, PLATE.y, PLATE.y + 0.12]) for (const dz of [-PLATE.sideW / 2, 0, PLATE.sideW / 2]) {
          const h = hit(ext, new V(s * 3, y, z + dz), new V(-s, 0, 0), 4, 'livery_white'); if (!h) ok = false; else if (dz === 0 && y === PLATE.y) x = h.point.x;
        }
        if (ok && x != null) add(sideSets[ci], ci, false, new V(x + s * 0.004, PLATE.y, z - this.carInfo[ci].zc), s * Math.PI / 2);   // +X flank faces +X: rotY +90 deg; the text then reads left-to-right seen from outside on both flanks
      }
    });
    // cab fronts: the dark panel beside the roundel, beyond the door-pillar strip (front: car 0, -Z end; rear: car 3, +Z end - the rear is the front mirrored in z, not turned round, so the same x)
    [{ ci: 0, dir: 1, x: PLATE.noseX, z0: this.zMin - 6, rot: Math.PI, set: noseSets[0] }, { ci: 3, dir: -1, x: PLATE.noseX, z0: this.zMax + 6, rot: 0, set: noseSets[1] }].forEach((e) => {
      const list = meshesOf(e.ci, /_(exterior|cab|glass)(_\d+)?$/);
      let ok = true, z = null;
      for (const dx of [-PLATE.noseW / 2, 0, PLATE.noseW / 2]) for (const y of [PLATE.noseY - 0.04, PLATE.noseY + 0.04]) {
        const h = hit(list, new V(e.x + dx, y, e.z0), new V(0, 0, e.dir), 12, 'glass_black'); if (!h) ok = false; else if (dx === 0 && y === PLATE.noseY + 0.04) z = h.point.z;
      }
      if (ok && z != null) add(e.set, e.ci, true, new V(e.x, PLATE.noseY, z - e.dir * 0.004 - this.carInfo[e.ci].zc), e.rot);
    });
    this.cars.forEach((g, i) => { g.matrix.copy(saved[i]); g.matrixWorldNeedsUpdate = true; });
    this._plateGeo = geo;
  }
  /** Drive mode swaps A3's cab shell for the procedural cab (see buildCab). */
  setDriveCab(on) {
    on = !!on && !!this.cabKit; if (this._driveCab === on) return; this._driveCab = on;
    if (this._plates) for (const p of this._plates) if (p.car === 0) p.mesh.visible = !on && this._unit != null;   // car 0's shell is hidden from the cab: its decals must go with it
    if (this.cabKit) this.cabKit.visible = on;
    for (const nm of ['car_0_exterior', 'car_0_glass', 'car_0_cab', 'car_0_saloon', 'cab_dest']) { const n = this.byName[nm]; if (n) n.visible = !on; }
    for (const n of [this.cabScreen, this.cabSpeedo]) if (n) n.visible = !on;
    this._cullT0 = 0;
  }
  /** the cab's two gauges, in bar: brake cylinder and main reservoir */
  setGauges(bc, mr) { const W = this._cabGlow; if (W) for (let i = 0; i < 3; i++) W.w.value[i].copy(W.at[i]).applyMatrix4(this.cars[0].matrixWorld);
    const N = this._needles; if (!N) return; const at = (k) => -Math.PI * (0.75 + 0.15 * Math.min(10, Math.max(0, k))); if (N.BC) N.BC.rotation.z = at(bc); if (N.MR) N.MR.rotation.z = at(mr); }
  /** the bore streaking past the cab's side window: v the train's speed (m/s), dark true between stations */
  setCabMotion(v, dt, dark) { const m = this._bore; if (!m) return; const k = dark ? Math.min(1, Math.max(0, (v - 1) / 9)) : 0; m.visible = k > 0.01; m.material.opacity = 0.9 * k; if (m.visible) m.material.map.offset.y = (m.material.map.offset.y + v * dt / CAB_BORE.tile) % 1; }
  setWalkable(j) { this.walk = j; }
  /** measured ceiling height above the floor at |x| (from computeHeadroom's ray casts), null if unavailable */
  headroomMeasured(x) { const h = this.headroom; if (!h) return 9; const t = (x - h.xs[0]) / 0.05, i = Math.floor(t); if (i < 0 || i >= h.xs.length - 1) return 0; const a = h.head[i], b = h.head[i + 1]; if (a == null || b == null) return 0; return (a + (b - a) * (t - i)) - h.floorY; }
  /** y (car-local) of the first saloon surface hit by a ray going down at (x, z) from 1.1 m above the floor. One ray can meet the frame between two cushions: for the seat itself, cushionTopY */
  seatTopY(ci, x, zAt) {
    const THREE = this.THREE, car = this.cars[ci], info = this.carInfo[ci], wc = this.walk && this.walk.cars && this.walk.cars[ci]; if (!car) return 0.695 + 0.43;
    const rng = wc && wc.benchZRanges && wc.benchZRanges[0]; const z = zAt != null ? zAt : rng ? (rng[0] + rng[1]) / 2 - info.zc : 0;
    const meshes = []; const n = this.byName['car_' + ci + '_saloon']; if (n) n.traverse((m) => { if (m.isMesh && m.material.name !== 'seat_moquette') meshes.push(m); });   /* (the board under the cushions: it was always read through the gap between two of them, and riders are set to it. The pads now meet) */
    car.updateMatrixWorld(true); const rc = new THREE.Raycaster(), o = new THREE.Vector3(x, 1.1 + 0.695, z).applyMatrix4(car.matrixWorld), d = new THREE.Vector3(0, -1, 0).transformDirection(car.matrixWorld);
    rc.set(o, d); rc.near = 0; rc.far = 1.2; const hit = rc.intersectObjects(meshes, false)[0]; if (!hit) return 0.695 + 0.43;
    const loc = car.worldToLocal(hit.point.clone()); return loc.y > 0.695 + 0.3 && loc.y < 0.695 + 0.6 ? loc.y : 0.695 + 0.43;
  }
  /** y (car-local) of the cushions: the highest of five rays along the bench. seatTopY's single ray in the middle meets the frame between two cushions, 6.5 cm lower, and people were seated by that until 2026-12-24 */
  cushionTopY(ci, x) {
    const info = this.carInfo[ci], wc = this.walk && this.walk.cars && this.walk.cars[ci], rng = wc && wc.benchZRanges && wc.benchZRanges[0]; if (!rng) return this.seatTopY(ci, x);
    let y = -Infinity; for (const k of [0.3, 0.4, 0.5, 0.6, 0.7]) y = Math.max(y, this.seatTopY(ci, x, rng[0] + (rng[1] - rng[0]) * k - info.zc)); return y;
  }
  /** max head height above the floor at lateral x (interpolated); 0 outside the carbody */
  headroomAt(x) {
    const wk = this.walk && this.walk.headroomVsX;
    if (wk) { const ax = Math.abs(x); if (ax >= wk[wk.length - 1][0]) return 0; for (let i = 0; i < wk.length - 1; i++) if (ax <= wk[i + 1][0]) { const f = (ax - wk[i][0]) / (wk[i + 1][0] - wk[i][0]); return wk[i][1] + (wk[i + 1][1] - wk[i][1]) * f; } return 0; }
    const h = this.headroom; if (!h) return 9;
    const ax = Math.abs(x); const f = (ax - h.xs[0] * 0) ; 
    const t = (x - h.xs[0]) / 0.05, i = Math.floor(t); if (i < 0 || i >= h.xs.length - 1) return 0;
    const a = h.head[i], b = h.head[i + 1]; if (a == null || b == null) return 0;
    return (a + (b - a) * (t - i)) - h.floorY;
  }
  setDoors(L, R) {
    const ease = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));   // smooth start/stop over the service's ~2.6 s door travel
    const move = (list, f) => { const e = ease(f); for (const d of list) for (const lf of d.leaves) lf.n.position.z = lf.z0 + lf.dir * (lf.travel || 0.6) * e; };
    move(this.doorsL, L); move(this.doorsR, R);
  }

  /** Pose all cars given chainage of the FRONT tip of the train and a Track. */
  place(track, sFront) {
    this.carInfo.forEach((c, i) => {
      const sc = sFront - (c.zc - this.zMin);
      this._poseCar(track, this.cars[i], sc, this.bogie[i]);
    });
    this.root.updateMatrixWorld(true);
  }
  _poseCar(track, g, sc, hb) {
    const a = track.pose(sc + hb, this._pa || (this._pa = {})), b = track.pose(sc - hb, this._pb || (this._pb = {}));
    const fx = a.x - b.x, fy = a.y - b.y, fz = a.z - b.z, fl = Math.hypot(fx, fy, fz) || 1;
    const f = [fx / fl, fy / fl, fz / fl];
    let rx = -f[2], rz = f[0]; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const ux = -rz * f[1], uy = rz * f[0] - rx * f[2], uz = rx * f[1];
    g.matrix.set(rx, ux, -f[0], (a.x + b.x) / 2, 0, uy, -f[1], (a.y + b.y) / 2, rz, uz, -f[2], (a.z + b.z) / 2, 0, 0, 0, 1);
    g.matrixWorldNeedsUpdate = true;
  }
  /** Distance based detail: hides saloon/cab interiors and bogies of cars the camera cannot meaningfully see. */
  cull(camPos, mode, low) {
    const R = { drive: low ? 14 : 30, ride: low ? 24 : 1e9, explore: low ? 22 : 1e9 }[mode] ?? 1e9;
    const Rb = mode === 'explore' ? (low ? 18 : 45) : 0;       // bogies only matter seen from the platform
    this.cars.forEach((g, i) => {
      const e = g.matrix.elements, d = Math.hypot(e[12] - camPos.x, e[13] - camPos.y, e[14] - camPos.z);
      if (!(i === 0 && this._driveCab)) for (const nm of ['car_' + i + '_saloon', 'car_' + i + '_cab']) { const n = this.byName[nm]; if (n) n.visible = d < R || (nm.endsWith('cab') && i === 0 && mode === 'drive'); }
      for (const nm of ['car_' + i + '_bogie_a', 'car_' + i + '_bogie_b']) { const n = this.byName[nm]; if (n) n.visible = d < Rb; }
    });
  }
  /** car index + car-local z for a root-frame z */
  carAt(z) { let bi = 0, bd = 1e9; this.carInfo.forEach((c, i) => { const d = Math.abs(c.zc - z); if (d < bd) { bd = d; bi = i; } }); return bi; }
  eyeWorld(outPos, outQuat) {
    const g = this.cars[0];
    if (this.cabEye) this.cabEye.getWorldPosition(outPos); else outPos.copy(this.eyeLocal).applyMatrix4(g.matrix);
    if (outQuat) outQuat.setFromRotationMatrix(this._m.extractRotation(g.matrix));
  }
  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    if (this._plates) { const seen = new Set(); for (const p of this._plates) if (!seen.has(p.set)) { seen.add(p.set); p.set.tex.dispose(); p.set.mat.dispose(); } }
  }
}

/** where the numbers go on models/train.glb (see TrainView.setUnit): flank z of the plate on cars 0..3 (root frame), height, and the cab-front site */
/* flank plates 0.62 x 0.25 set 19 cm figures, twice what a car carries (blind review r231: "oversized 316C"); 0.4 x 0.15 gives about 11 cm */
const PLATE = { sideZ: [-13.08, -2.28, 2.28, 13.08], y: 1.10, sideW: 0.4, sideH: 0.15, sideInk: '#1b1e22', noseX: -0.54, noseY: 0.98, noseW: 0.2, noseH: 0.085, noseInk: '#f3f5f7' };
const PLATE_FONT = '"Subway Sans", "Helvetica Neue", Helvetica, Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
/** draw `text` centred on a plate's transparent canvas, as large as fits */
function paintPlate(set, text) {
  const { c, ink } = set, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  let px = Math.round(c.height * 0.76); g.font = `700 ${px}px ${PLATE_FONT}`;
  const w = g.measureText(text).width; if (w > c.width * 0.92) { px = Math.floor(px * c.width * 0.92 / w); g.font = `700 ${px}px ${PLATE_FONT}`; }
  g.fillText(text, c.width / 2, c.height * 0.54); set.text = text; set.tex.needsUpdate = true;
}
