// Faces, closer to real (user: "faces don't look very natural - can we have some more realistic faces?"). The full-detail heads are MakeHuman bodies cut down to a few
// hundred triangles a head, with one skin texture for the whole body (about 200 px across the face) and no normal or roughness maps. What can be done at load time:
//   smoothHead  - the head's triangles split in four, each new point set on the curved surface the vertex normals describe (Phong tessellation: Boubekeur & Alexa,
//                 "Phong Tessellation", SIGGRAPH Asia 2008), so the jaw, the nose and the cheeks have round outlines and not facets. Triangles beside the head are split
//                 in two or three to meet the new points, so no crack opens. Every attribute is carried: the bone weights of a new point are its two ends' merged.
//   faceDetail  - per vertex, three numbers the skin shader reads (people.js _skinShader, attribute aFace):
//                   x: cavity - how far the surface dips below its neighbours (eye sockets, nostrils, the corners of the mouth, the folds of the ear), which a real face
//                      shades with its own occlusion of the light
//                   y: flush - the blood under thin skin: ears, nose, lips, a little on the cheeks
//                   z: shine - the oilier, smoother skin of the forehead, the nose and the lips (the T-zone), which takes a tighter highlight
// Measurements are in eye-to-eye distances (d) from the point between the eyes, as smile.js and bodyfit.js fitScalp measure the face.

export const FACE = {
  alpha: 0.75,     // Phong tessellation's shape factor (0 = flat midpoints, 1 = the full curve); 3/4 is the paper's choice
  minHead: 0.5,    // a triangle is the head's if each corner is at least this much on the head bone
  maxLift: 0.3,
  liftFrom: [-0.3, -0.6],   // only below the eyes (eye-distance units): the forehead, brows and lids carry hair, brow and lash cards just over them, which a lifted skin came through    // a new point moves off the flat edge by at most this much of the edge's length (a sharp crease - the lips' line - would bulge)
  cavity: [0.04, 0.32],  // the dip (in mean edge lengths) where the cavity term starts, and where it is full
  cavityMax: 0.55,
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blob = (x, c, r) => { const q = (x - c) / r; return Math.exp(-q * q); };

function headBone(mesh) { return mesh.skeleton ? mesh.skeleton.bones.findIndex((b) => /^head(_\d+)?$/.test(b.name)) : -1; }
function headWeights(g, hi) {
  const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = g.attributes.position.count, w = new Float32Array(n);
  if (!SI || !SW || hi < 0) return w;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hi) s += SW.getComponent(i, k); w[i] = s; }
  return w;
}
/** how much of each vertex is on the bones named */
function boneWeights(mesh, re) {
  const g = mesh.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = g.attributes.position.count, w = new Float32Array(n), on = mesh.skeleton.bones.map((b) => re.test(b.name));
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (on[SI.getComponent(i, k)]) w[i] += SW.getComponent(i, k); return w;
}
/** vertices at one place share one id (the mesh is split at its UV seams and hard edges); returns { id, count } */
function weld(P, eps = 2e-5) {
  // (a number for a key, not a string: within +-2 m - a body in its own space - each axis takes 2e5 + 1 steps, and three of them fit in a double exactly)
  const n = P.count, id = new Int32Array(n), map = new Map(), R = 1e5, D = 2 * R + 1; let k = 0;
  for (let i = 0; i < n; i++) { const key = (Math.round(P.getX(i) / eps) + R) * D * D + (Math.round(P.getY(i) / eps) + R) * D + (Math.round(P.getZ(i) / eps) + R); let v = map.get(key); if (v === undefined) map.set(key, v = k++); id[i] = v; }
  return { id, count: k };
}
/** one normal per place: the mean of the normals of the vertices there */
function weldedNormals(g, W, strict) {   // (strict: none where the normals there point against each other - a cloth and its lining, a sharp fold - so that nothing is lifted)
  const N = g.attributes.normal, P = g.attributes.position, out = new Float32Array(W.count * 3);
  if (N) for (let i = 0; i < P.count; i++) { const w = W.id[i] * 3; out[w] += N.getX(i); out[w + 1] += N.getY(i); out[w + 2] += N.getZ(i); }
  const cnt = strict ? new Int32Array(W.count) : null; if (cnt) for (let i = 0; i < P.count; i++) cnt[W.id[i]]++;
  for (let w = 0; w < W.count; w++) { let l = Math.hypot(out[w * 3], out[w * 3 + 1], out[w * 3 + 2]) || 1; if (cnt && l < 0.6 * cnt[w]) l = Infinity; out[w * 3] /= l; out[w * 3 + 1] /= l; out[w * 3 + 2] /= l; }
  return out;
}

/** The clothes of a full model, smoothed the same way: a hoodie of 1,250 triangles or jeans of 860 on a body of 25,000 bent at the knee and elbow in flat facets. Split once, and again
 *  while a garment is still under `to` triangles; a new point's weights are its ends' merged, so a joint bends in a curve. Last of all the fits, which know the meshes as made. */
export function smoothClothes(T, root, to = 2400) {
  let add = 0; const done = new Set();
  root.traverse((m) => {
    const g = m.isSkinnedMesh && m.geometry, mt = [].concat(m.material)[0]; if (!g || !g.index || done.has(g) || (g.groups && g.groups.length > 1) || !mt) return; done.add(g);
    if (/skin|scalp|hair|alpha|eye|lash|brow|mouth|shoe|sneaker|boot|flats|oxford|monk|heel|sock|hose|under_|lining|glass|button|sporran|pipe/i.test(mt.name + ' ' + m.name) || g.index.count / 3 > to * 1.25) return;
    /* what is worn under a top or into a shoe is not lifted there: the jeans came through the hem over them, the leggings through the socks */
    const hold = /jean|pant|trouser|legging|short(?!s?leeve|0)|slack|tights|chino/i.test(mt.name) && !/shirt/i.test(mt.name) ? /^(pelvis|spine|foot|ball)/i : null;
    for (let k = 0; k < 2 && g.index.count / 3 < to; k++) { delete g.userData.headSmooth; add += smoothHead(T, m, { all: true, hold }); }
  });
  return add;
}
/** Smooth the head of a skinned mesh (in place: the geometry is shared by every clone). Returns the number of triangles added (0 if there was nothing to do). */
export function smoothHead(T, mesh, o = {}) {   // o.eyes: the eye mesh, to keep the lift below the eyes (FACE.liftFrom)
  const S = Object.assign({}, FACE, o), g = mesh.geometry;
  if (!g || !g.index || g.userData.headSmooth !== undefined || (g.morphAttributes.position && g.morphAttributes.position.length)) return 0;
  g.userData.headSmooth = 0;
  const hi = headBone(mesh); if (hi < 0 && !S.all) return 0;
  const P = g.attributes.position, I = g.index, n0 = P.count, hw = S.all ? (S.hold ? boneWeights(mesh, S.hold) : new Float32Array(n0)) : headWeights(g, hi), W = weld(P), WN = weldedNormals(g, W, S.all);
  // how much of the lift a new point takes: below the eyes, not on the ears (thin folds, which a lift turned inside out), and fading out where the head blends into the neck
  // (a lifted head meeting an unlifted neck made a ridge along the jaw)
  const F = o.eyes ? eyeFrame(o.eyes.geometry, g, hw) : null;
  const liftAt = (m, ha) => { if (S.all) return S.hold ? 1 - smooth(0.05, 0.4, ha) : 1; let k = smooth(S.minHead, 0.95, ha); if (!F) return k; const x = m[0] - F.mid[0], z = m[2] - F.mid[2], sx = Math.abs(x * F.f[1] - z * F.f[0]) / F.d, w = (x * F.f[0] + z * F.f[1]) / F.d;
    return k * smooth(-S.liftFrom[0], -S.liftFrom[1], -(m[1] - F.mid[1]) / F.d) * (1 - smooth(0.85, 1.0, sx) * smooth(-0.4, -0.7, w)); };
  // the edges to split: every edge of a head triangle, by place (so the triangle across a UV seam splits the same edge)
  const ek = (a, b) => { const x = W.id[a], y = W.id[b]; return x < y ? x * W.count + y : y * W.count + x; };
  const cut = new Set();
  for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (S.all || hw[a] >= S.minHead && hw[b] >= S.minHead && hw[c] >= S.minHead) { cut.add(ek(a, b)); cut.add(ek(b, c)); cut.add(ek(c, a)); } }
  if (!cut.size) return 0;
  // a new vertex per split edge per pair of vertex indices (the two sides of a seam keep their own UVs; their positions come out the same)
  const mids = new Map(), newPairs = [];
  const mid = (a, b) => { const k = a < b ? a * n0 + b : b * n0 + a; let v = mids.get(k); if (v === undefined) { v = n0 + newPairs.length / 2; mids.set(k, v); newPairs.push(a, b); } return v; };
  const out = [];
  for (let t = 0; t < I.count; t += 3) {
    let v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
    let s = [cut.has(ek(v[0], v[1])), cut.has(ek(v[1], v[2])), cut.has(ek(v[2], v[0]))];
    const ns = s[0] + s[1] + s[2];
    if (!ns) { out.push(v[0], v[1], v[2]); continue; }
    if (ns === 3) { const ab = mid(v[0], v[1]), bc = mid(v[1], v[2]), ca = mid(v[2], v[0]); out.push(v[0], ab, ca, ab, v[1], bc, ca, bc, v[2], ab, bc, ca); continue; }
    // turn the triangle so that its first edge is split, and (with two) the second too: the winding is kept
    for (let r = 0; r < 3 && !(s[0] && (ns === 1 || s[1])); r++) { v = [v[1], v[2], v[0]]; s = [s[1], s[2], s[0]]; }
    const [a, b, c] = v, ab = mid(a, b);
    if (ns === 1) out.push(a, ab, c, ab, b, c);
    else { const bc = mid(b, c); out.push(ab, b, bc, a, ab, bc, a, bc, c); }
  }
  const add = newPairs.length / 2, n = n0 + add;
  // the new vertices' attributes (the merged bone weights are written last, into the new skinWeight)
  const wts = [];
  for (const name of Object.keys(g.attributes)) {
    const A = g.attributes[name], sz = A.itemSize, arr = new A.array.constructor(n * sz);
    if (A.isInterleavedBufferAttribute) { const D = A.data.array, st = A.data.stride; for (let i = 0; i < n0; i++) for (let k = 0; k < sz; k++) arr[i * sz + k] = D[i * st + A.offset + k]; }   // (a glTF's Int8 normals are padded to 4 bytes, so interleaved)
    else arr.set(A.array.subarray(0, n0 * sz));
    const B = new T.BufferAttribute(arr, sz, A.normalized);
    for (let j = 0; j < add; j++) {
      const a = newPairs[j * 2], b = newPairs[j * 2 + 1], i = n0 + j;
      if (name === 'position') {
        const wa = W.id[a] * 3, wb = W.id[b] * 3, p0 = [P.getX(a), P.getY(a), P.getZ(a)], p1 = [P.getX(b), P.getY(b), P.getZ(b)], m = [0, 1, 2].map((k) => (p0[k] + p1[k]) / 2);
        const na = [WN[wa], WN[wa + 1], WN[wa + 2]], nb = [WN[wb], WN[wb + 1], WN[wb + 2]];
        const da = (m[0] - p0[0]) * na[0] + (m[1] - p0[1]) * na[1] + (m[2] - p0[2]) * na[2], db = (m[0] - p1[0]) * nb[0] + (m[1] - p1[1]) * nb[1] + (m[2] - p1[2]) * nb[2];
        const q = [0, 1, 2].map((k) => ((m[k] - na[k] * da) + (m[k] - nb[k] * db)) / 2);
        let off = [0, 1, 2].map((k) => S.alpha * (q[k] - m[k])); const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), ol = Math.hypot(off[0], off[1], off[2]);
        if (ol > S.maxLift * L) off = off.map((x) => x * S.maxLift * L / ol);
        const lf = liftAt(m, S.all ? Math.max(hw[a], hw[b]) : Math.min(hw[a], hw[b])); off = off.map((x) => x * lf);
        // outward only: in a hollow (the fold beside the nose) the curve dips in, and the mouth's inside, which lies just under it, came through red (an old man's smile lines)
        const nx = na[0] + nb[0], ny = na[1] + nb[1], nz = na[2] + nb[2], nl = Math.hypot(nx, ny, nz) || 1, dn = (off[0] * nx + off[1] * ny + off[2] * nz) / nl;
        if (dn < 0) off = [off[0] - dn * nx / nl, off[1] - dn * ny / nl, off[2] - dn * nz / nl];
        B.setXYZ(i, m[0] + off[0], m[1] + off[1], m[2] + off[2]);
      } else if (name === 'normal') {
        if (S.all) { let x = A.getX(a) + A.getX(b), y = A.getY(a) + A.getY(b), z = A.getZ(a) + A.getZ(b); const l = Math.hypot(x, y, z) || 1; B.setXYZ(i, x / l, y / l, z / l); continue; }
        const wa = W.id[a] * 3, wb = W.id[b] * 3; let x = WN[wa] + WN[wb], y = WN[wa + 1] + WN[wb + 1], z = WN[wa + 2] + WN[wb + 2]; const l = Math.hypot(x, y, z) || 1; B.setXYZ(i, x / l, y / l, z / l);
      } else if (name === 'skinIndex' || name === 'skinWeight') {
        if (name === 'skinWeight') continue;   // (both written with skinIndex)
        const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, m = new Map();
        for (const e of [a, b]) for (let k = 0; k < 4; k++) { const w = SW.getComponent(e, k) / 2; if (w > 0) m.set(SI.getComponent(e, k), (m.get(SI.getComponent(e, k)) || 0) + w); }
        const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4), tot = top.reduce((s_, x) => s_ + x[1], 0) || 1;
        for (let k = 0; k < 4; k++) { B.setComponent(i, k, top[k] ? top[k][0] : 0); }
        wts.push([i, top.map((x) => x[1] / tot)]);
      } else for (let k = 0; k < sz; k++) B.setComponent(i, k, (A.getComponent(a, k) + A.getComponent(b, k)) / 2);
    }
    g.setAttribute(name, B);
  }
  if (g.attributes.skinWeight) {
    const SW = g.attributes.skinWeight, arr = SW.array, q = SW.normalized && !(arr instanceof Float32Array) ? (arr instanceof Uint8Array ? 255 : 65535) : 0;
    for (const [i, w] of wts) {
      if (!q) { for (let k = 0; k < 4; k++) arr[i * 4 + k] = w[k] || 0; continue; }
      // stored as integers, they must still sum to exactly one: three.js does not renormalise, and a set short by a step skinned the point toward the world's origin -
      // millimetres at head height, which opened cracks and ridges (the largest weight takes the remainder)
      const v = [0, 1, 2, 3].map((k) => Math.round((w[k] || 0) * q)); v[0] += q - (v[0] + v[1] + v[2] + v[3]); for (let k = 0; k < 4; k++) arr[i * 4 + k] = v[k];
    }
  }
  const IA = n > 65535 ? new Uint32Array(out) : new Uint16Array(out); g.setIndex(new T.BufferAttribute(IA, 1));
  if (g.userData.origIndex) g.userData.origIndex = g.index.clone();   // (the index before the fits trim it, kept by tools/people_view.html: this runs before any trim)
  g.computeBoundingSphere(); g.computeBoundingBox && g.computeBoundingBox();
  g.userData.headSmooth = out.length / 3 - I.count / 3;
  return g.userData.headSmooth;
}

/** the eyes of a person (an eye mesh's vertices), as fitScalp reads them: { mid: [x, y, z], d, f: [fx, fz] } in the skin's geometry space, or null */
export function eyeFrame(eyeGeo, skinGeo, hw) {
  const E = eyeGeo.attributes.position; let mx = 0; for (let i = 0; i < E.count; i++) mx += E.getX(i); mx /= E.count || 1;
  const c = [[0, 0, 0, 0], [0, 0, 0, 0]]; for (let i = 0; i < E.count; i++) { const k = E.getX(i) < mx ? 0 : 1; c[k][0] += E.getX(i); c[k][1] += E.getY(i); c[k][2] += E.getZ(i); c[k][3]++; }
  if (c[0][3] < 3 || c[1][3] < 3) return null; for (const k of c) { k[0] /= k[3]; k[1] /= k[3]; k[2] /= k[3]; }
  const d = Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1], c[0][2] - c[1][2]); if (!(d > 0.02 && d < 0.12)) return null;
  const mid = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2, (c[0][2] + c[1][2]) / 2];
  // forward: from the middle of the head (the head-weighted skin) to the eyes
  const P = skinGeo.attributes.position; let hx = 0, hz = 0, hn = 0; for (let i = 0; i < P.count; i++) if (hw[i] > 0.8) { hx += P.getX(i); hz += P.getZ(i); hn++; }
  if (!hn) return null; let fx = mid[0] - hx / hn, fz = mid[2] - hz / hn; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
  return { mid, d, f: [fx, fz] };
}

/** the face's place-terms (flush, shine) at a point of the face in eye-distance units: s across (either side), u up from the eyes, w forward of them; mouthY below the eyes */
export function faceTerms(s, u, w, mouthY = 1.17) {
  const as = Math.abs(s);
  const ears = smooth(1.02, 1.3, as) * blob(u, -0.35, 0.75) * blob(w, -1.0, 0.7);
  const nose = blob(s, 0, 0.3) * blob(u, -0.72, 0.42) * smooth(-0.25, 0.25, w);
  const lips = blob(s, 0, 0.48) * blob(u, -mouthY, 0.2) * smooth(-0.45, -0.05, w);
  const cheeks = blob(as, 0.78, 0.3) * blob(u, -0.72, 0.32) * smooth(-0.7, -0.2, w);
  const brow = blob(s, 0, 0.75) * blob(u, 0.95, 0.42) * smooth(-0.6, -0.1, w);
  const chin = blob(s, 0, 0.42) * blob(u, -mouthY - 0.62, 0.25) * smooth(-0.6, -0.2, w);
  const flush = Math.min(1, 0.55 * ears + 0.38 * nose + 0.6 * lips + 0.24 * cheeks);
  const shine = Math.min(1, 0.45 * brow + 0.8 * nose + 0.7 * lips + 0.3 * chin);
  return [flush, shine];
}

/** where a person's face is in their body's own space (eyeFrame), from the skin and the eye mesh; or null */
export function faceFrame(skin, eye) { const g = skin && skin.geometry, hi = skin ? headBone(skin) : -1; return g && eye && hi >= 0 ? eyeFrame(eye.geometry, g, headWeights(g, hi)) : null; }

/** aFace (cavity, flush, shine) for the skin's vertices: head only (the rest is 0, as is any mesh without it). Writes the attribute; returns how many vertices carry any. */
export function faceDetail(T, mesh, eyeMesh, o = {}) {
  const S = Object.assign({}, FACE, o), g = mesh.geometry; if (!g || g.attributes.aFace) return 0;
  const hi = headBone(mesh); if (hi < 0) return 0;
  const P = g.attributes.position, n = P.count, hw = headWeights(g, hi), F = eyeMesh && eyeFrame(eyeMesh.geometry, g, hw); if (!F) return 0;
  const W = weld(P), WN = weldedNormals(g, W), I = g.index;
  // cavity: the mean of a place's neighbours, against the place, along its normal - in units of the mean edge length there
  const sum = new Float32Array(W.count * 3), cnt = new Float32Array(W.count), el = new Float32Array(W.count), wp = new Float32Array(W.count * 3), seen = new Set();
  for (let i = 0; i < n; i++) { const w = W.id[i] * 3; wp[w] = P.getX(i); wp[w + 1] = P.getY(i); wp[w + 2] = P.getZ(i); }
  const arr = I.array || I;
  for (let t = 0; t + 2 < arr.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = W.id[arr[t + e]], b = W.id[arr[t + (e + 1) % 3]]; if (a === b) continue; const k = a < b ? a * W.count + b : b * W.count + a; if (seen.has(k)) continue; seen.add(k);
    const L = Math.hypot(wp[a * 3] - wp[b * 3], wp[a * 3 + 1] - wp[b * 3 + 1], wp[a * 3 + 2] - wp[b * 3 + 2]);
    for (const [x, y] of [[a, b], [b, a]]) { sum[x * 3] += wp[y * 3]; sum[x * 3 + 1] += wp[y * 3 + 1]; sum[x * 3 + 2] += wp[y * 3 + 2]; cnt[x]++; el[x] += L; }
  }
  const cav = new Float32Array(W.count);
  for (let w = 0; w < W.count; w++) { if (cnt[w] < 3) continue; const L = el[w] / cnt[w] || 1; const dx = sum[w * 3] / cnt[w] - wp[w * 3], dy = sum[w * 3 + 1] / cnt[w] - wp[w * 3 + 1], dz = sum[w * 3 + 2] / cnt[w] - wp[w * 3 + 2];
    cav[w] = (dx * WN[w * 3] + dy * WN[w * 3 + 1] + dz * WN[w * 3 + 2]) / L; }
  const A = new Float32Array(n * 3); let k = 0; const [mx, my, mz] = F.mid, d = F.d, [fx, fz] = F.f;
  for (let i = 0; i < n; i++) {
    const h = Math.min(1, Math.max(0, (hw[i] - 0.3) / 0.4)); if (h <= 0) continue;
    const x = P.getX(i) - mx, y = P.getY(i) - my, z = P.getZ(i) - mz, s = (x * fz - z * fx) / d, u = y / d, w = (x * fx + z * fz) / d;
    const ea = smooth(1.02, 1.3, Math.abs(s)) * blob(u, -0.35, 0.75) * blob(w, -1.0, 0.7), c = S.cavityMax * (1 - 0.6 * ea) * smooth(S.cavity[0], S.cavity[1], cav[W.id[i]]), [fl, sh] = faceTerms(s, u, w);   /* (the bowl of the ear is shaded in its own colours below, too: the two together were a black hole - review r145) */
    A[i * 3] = c * h; A[i * 3 + 1] = fl * h; A[i * 3 + 2] = sh * h; if (A[i * 3] + A[i * 3 + 1] + A[i * 3 + 2] > 0.02) k++;
  }
  g.setAttribute('aFace', new T.BufferAttribute(A, 3));
  return k;
}

/* the ears, in the skin's own picture (every body shares one layout): where each stands out from the head, and a patch of plain cheek to match colours by; the other ear is the mirror of it about EAR.axis */
const EAR = { axis: 0.5157, ring: [[870, 358], [881, 362], [889, 370], [896, 378], [895, 388], [884, 395], [876, 397], [860, 398], [848, 399], [842, 393], [839, 383], [840, 375], [846, 367], [856, 361]].map(([u, v]) => [u / 1024, v / 1024]), cheek: [905 / 1024, 432 / 1024, 12 / 1024], soft: 6 / 1024 };
const _earPix = new WeakMap();   // image -> its pixels round the ears and cheek, read once (a skin is shared by many people)
function earPixels(img) {
  let q = _earPix.get(img); if (q) return q; const x0 = 0.78, y0 = 0.3, w = 0.14, h = 0.43, W = Math.round(img.width * w), Hh = Math.round(img.height * h), cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, x0 * img.width, y0 * img.height, w * img.width, h * img.height, 0, 0, W, Hh); const d = g.getImageData(0, 0, W, Hh).data;
  q = (u, v) => { const x = Math.min(W - 1.001, Math.max(0, (u - x0) / w * W - 0.5)), y = Math.min(Hh - 1.001, Math.max(0, (v - y0) / h * Hh - 0.5)), i = x | 0, j = y | 0, fx = x - i, fy = y - j, o = [0, 0, 0]; for (let k = 0; k < 3; k++) { const a = (X, Y) => d[(Y * W + X) * 4 + k]; o[k] = (a(i, j) * (1 - fx) + a(i + 1, j) * fx) * (1 - fy) + (a(i, j + 1) * (1 - fx) + a(i + 1, j + 1) * fx) * fy; } return o; };
  _earPix.set(img, q); return q;
}
/** The hair's roots are painted on the skin wherever hair comes within 2 cm of it (tools/assets_people_mpfb.py scalp_paint), and on short hair that took in the ears: near-black inside, all but the lobe, on everybody
 *  whose ears can be seen (shot 10, r139). The simplified model wears the same skin without the roots, so each point of the ear takes its colour back from there: aEar = (r, g, b, how much), read by people.js
 *  _skinShader. An ear under long hair keeps its paint - skin would show between the locks; roots: such hair, that parts over the temple. Returns [left, right]: the share of each ear that hair covers, or null if there was nothing to do */
export function earColours(T, mesh, plain, hairs, roots = false) {
  const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv, im = mesh.material.map && mesh.material.map.image, pl = plain && plain.image; if (!U || !im || !pl || g.attributes.aEar || typeof document === 'undefined') return null;
  const own = earPixels(im), src = earPixels(pl), n = P.count, A = new Uint8Array(n * 4), R = EAR.ring, got = [null, null];
  const inside = (u, v) => { let c = false, d = 1; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [ax, ay] = R[i], [bx, by] = R[j]; if ((ay > v) !== (by > v) && u < (bx - ax) * (v - ay) / (by - ay) + ax) c = !c; const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))); d = Math.min(d, Math.hypot(u - ax - dx * t, v - ay - dy * t)); } return c ? d : 0; };
  const mean = (f, m) => { const s = [0, 0, 0], [cu, cv, r] = EAR.cheek; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) { const q = f(cu + i * r / 2, m ? 2 * EAR.axis - cv - j * r / 2 : cv + j * r / 2); for (let k = 0; k < 3; k++) s[k] += q[k] / 25; } return s; };
  for (let m = 0; m < 2; m++) {
    const ids = [], wt = []; for (let i = 0; i < n; i++) { const u = U.getX(i), v0 = U.getY(i), v = m ? 2 * EAR.axis - v0 : v0; if (u < 0.81 || u > 0.885 || v < 0.34 || v > 0.4) continue; const d = inside(u, v); if (d > 0) { ids.push(i); wt.push(Math.min(1, d / EAR.soft)); } }
    if (ids.length < 20) continue; const X = ids.map((i) => Math.abs(P.getX(i))), Y = ids.map((i) => P.getY(i)), Z = ids.map((i) => P.getZ(i)), y0 = Math.min(...Y) - 0.02, y1 = Math.max(...Y) + 0.02, z0 = Math.min(...Z) - 0.02, z1 = Math.max(...Z) + 0.02, sg = Math.sign(P.getX(ids[0])), near = [];
    for (const h of hairs) { const Q = h.geometry.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i) * sg, y = Q.getY(i), z = Q.getZ(i); if (x > 0.05 && y > y0 && y < y1 && z > z0 && z < z1) near.push([x, y, z]); } }
    let over = 0; for (let k = 0; k < ids.length; k++) if (near.some((q) => q[0] > X[k] - 0.001 && Math.hypot(q[1] - Y[k], q[2] - Z[k]) < 0.012)) over++; got[m] = over / ids.length;
    if (roots) {   /* long hair that parts over the temple: the roots were painted only within 2 cm of it, so a patch of bare skin showed on the side of the head. Skin that hair lies over, there and a little further on, takes the roots' colour */
      const zc = Z.reduce((a, b) => a + b, 0) / Z.length, yc = Y.reduce((a, b) => a + b, 0) / Y.length, dye = own(870 / 1024, m ? 2 * EAR.axis - 345 / 1024 : 345 / 1024), loc = []; let cz = 0, cn = 0;
      for (let i = 0; i < n; i++) { const v = m ? 2 * EAR.axis - U.getY(i) : U.getY(i); if (Math.hypot(U.getX(i) - EAR.cheek[0], v - EAR.cheek[1]) < 0.02) { cz += P.getZ(i); cn++; } } const fw = Math.sign((cn ? cz / cn : zc + 1) - zc);
      for (const h of hairs) { const Q = h.geometry.attributes.position, I = h.geometry.index, nt = (I ? I.count : Q.count) / 3; for (let t = 0; t < nt; t++) { const q = []; for (let e = 0; e < 3; e++) { const k = I ? I.getX(t * 3 + e) : t * 3 + e; q.push(Q.getX(k) * sg, Q.getY(k), Q.getZ(k)); } if (Math.max(q[0], q[3], q[6]) > 0.04 && Math.abs(q[1] - yc) < 0.16 && Math.abs(q[2] - zc) < 0.16) loc.push(q); } }
      const under = (x, y, z) => { for (const [ax, ay, az, bx, by, bz, cx, cy, cz2] of loc) { const D = (by - cy) * (az - cz2) + (cz2 - bz) * (ay - cy); if (Math.abs(D) < 1e-10) continue; const a = ((by - cy) * (z - cz2) + (cz2 - bz) * (y - cy)) / D, b = ((cy - ay) * (z - cz2) + (az - cz2) * (y - cy)) / D, c = 1 - a - b; if (a > -0.02 && b > -0.02 && c > -0.02 && a * ax + b * bx + c * cx > x - 0.004) return true; } return false; };
      for (let i = 0; i < n; i++) { const x = P.getX(i) * sg, y = P.getY(i), z = P.getZ(i), f = (z - zc) * fw; if (x < 0.03 || f > 0.075 || f < -0.09 || y < yc - 0.045 || y > yc + 0.12) continue; if (!under(x, y, z)) continue; const k = (under(x, y, z + 0.009 * fw) ? 1 : 0) + (under(x, y - 0.009, z) ? 1 : 0); if (!k) continue;
        for (let e = 0; e < 3; e++) A[i * 4 + e] = dye[e]; A[i * 4 + 3] = (k === 2 ? 1 : 0.6) * (1 - smooth(0.055, 0.075, f)) * 255; }
      continue; }
    if (got[m] > 0.6) continue;
    const a = mean(own, m), b = mean(src, m), gain = [0, 1, 2].map((k) => Math.min(1.4, Math.max(0.7, a[k] / Math.max(1, b[k]))));
    for (let k = 0; k < ids.length; k++) { let top = X[k]; for (let j = 0; j < ids.length; j++) if (X[j] > top && Math.hypot(Y[j] - Y[k], Z[j] - Z[k]) < 0.009) top = X[j]; const dip = 1 - 0.42 * smooth(0.002, 0.014, top - X[k]), c = src(U.getX(ids[k]), U.getY(ids[k])), up = Math.min(3, Math.max(1, 0.68 * (b[0] + b[1] + b[2]) / Math.max(1, c[0] + c[1] + c[2]))); /* (one of the pictures has the bowl of its ear painted near black already: a hole in the head - review r145) */ for (let q = 0; q < 3; q++) A[ids[k] * 4 + q] = Math.min(255, c[q] * up * gain[q] * dip + 0.5); A[ids[k] * 4 + 3] = wt[k] * 255; }   /* (dip: the hollows of the ear, which the head's baked shading had and the plain skin has not) */
  }
  g.setAttribute('aEar', new T.BufferAttribute(A, 4, true)); return got;
}

/** Made people's hair is a shell of strands that stops short over the ear and at the sideburn, and between its edge and the ear a hard-edged wedge of bare skin showed ("a bare patch cut into the hair", blind reviews
 *  r151, both). The skin near a strand takes the hair's colour, going out over a centimetre and a half as a clipped edge does; the ear itself is left alone. root: the character's node, bind pose; col: the hair's
 *  colour, linear. Returns the number of vertices tinted. */
/** a cut's side hair ends in an arch some 2 cm clear of the ear, and the skin in it was a bare patch from every side ("a bare patch above the ear", reviews r151 - r154): the locks over the ear are drawn down to it.
 *  g: the hair; ears: [[side, top of the ear, its z], ...] */
function hairToEar(g, ears) {
  const Q = g.attributes.position; for (const [sg, top, ez] of ears) for (let i = 0; i < Q.count; i++) { const y = Q.getY(i), dz = Math.abs(Q.getZ(i) - ez - 0.006); if (Q.getX(i) * sg < 0.045 || dz > 0.042 || y < top - 0.03 || y > top + 0.1) continue;
    Q.setY(i, y - 0.023 * (1 - smooth(0.016, 0.042, dz)) * (1 - smooth(-0.002, 0.044, y - top))); }   /* (the roots stay where they are: drawn down with the rest, they left a bald gap over the locks, a pale sliver in the hall's light - reviews r155, both) */   /* (the strips reach lower than they are seen to: their ends are clear, so the drop is a fixed one) */
  Q.needsUpdate = true;
}
/** a ponytail gathered toward its own middle on the way down, to a tapered end: the locks fell side by side as a flat curtain, its sheer ends "stiff, separate strands" (reviews r155, both). The last third is
 *  also drawn up, so that the thin ends overlap. g: the tail's geometry, bind pose. Once per geometry */
export function gatherTail(g) {
  if (g.userData.gathered) return 0; g.userData.gathered = true; const Q = g.attributes.position, n = Q.count, N = 24; let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const y = Q.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const S = Array.from({ length: N }, () => [0, 0, 0]), H = hi - lo; if (H < 0.1) return 0;
  for (let i = 0; i < n; i++) { const b = S[Math.min(N - 1, Math.floor((hi - Q.getY(i)) / H * N))]; b[0] += Q.getX(i); b[1] += Q.getZ(i); b[2]++; }
  const C = S.map((b, k) => { let x = 0, z = 0, c = 0; for (let j = Math.max(0, k - 2); j <= Math.min(N - 1, k + 2); j++) { x += S[j][0]; z += S[j][1]; c += S[j][2]; } return c ? [x / c, z / c] : null; }); for (let k = 1; k < N; k++) if (!C[k]) C[k] = C[k - 1];
  for (let i = 0; i < n; i++) { const t = (hi - Q.getY(i)) / H, f = Math.min(N - 1.001, Math.max(0, t * N - 0.5)), k = Math.floor(f), a = C[k], b = C[k + 1], cx = a[0] + (b[0] - a[0]) * (f - k), cz = a[1] + (b[1] - a[1]) * (f - k), w = 1 - 0.62 * smooth(0.3, 1, t);
    Q.setX(i, cx + (Q.getX(i) - cx) * w * (1 - 0.4 * smooth(0.06, 0.4, t))); Q.setZ(i, cz + (Q.getZ(i) - cz) * w - 0.03 * smooth(0.35, 1, t)); if (t > 0.6) Q.setY(i, hi - H * (0.6 + (t - 0.6) * 0.7)); }
  Q.needsUpdate = true; g.boundingBox = g.boundingSphere = null; return n;
}
/** a head measured: its middle, and how far the skin lies from it in any direction (m: the skin; the resting body, metres) */
const NA = 48, NE = 24, skull = (m) => { const P = m.geometry.attributes.position, V = []; let hi = -1e9; for (let i = 0; i < P.count; i++) hi = Math.max(hi, P.getY(i)); let z0 = 1e9, z1 = -1e9, x0 = 1e9, x1 = -1e9;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y > hi - 0.24) V.push([x, y, z]); if (y > hi - 0.09) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
    const c = [(x0 + x1) / 2, hi - 0.095, (z0 + z1) / 2], D = V.map(([x, y, z]) => { const a = x - c[0], b = y - c[1], e = z - c[2], r = Math.hypot(a, b, e) || 1; return [a / r, b / r, e / r, r]; }), R = [];
    for (let j = 0; j <= NE; j++) for (let i = 0; i < NA; i++) { const el = (j / NE - 0.5) * Math.PI, az = i / NA * 2 * Math.PI, d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]; let s = 0, w = 1e-9, far = 0; const near = []; for (const v of D) { const q = d[0] * v[0] + d[1] * v[1] + d[2] * v[2]; if (q > 0.96) { near.push(q, v[3]); if (q > 0.993) far = Math.max(far, v[3]); } } for (let k = 0; k < near.length; k += 2) if (near[k + 1] > far - 0.01) { const e = Math.exp((near[k] - 1) * 400); s += e * near[k + 1]; w += e; }   /* (the outer skin only: the sockets, the mouth and the ears' hollows drew the older heads' skull in, and the hair sank under the brow) */ R.push(w > 1e-6 ? s / w : 0.1); }
    return { c, at: (a, b, e) => { const u = ((Math.atan2(e, a) / (2 * Math.PI) + 1) % 1) * NA, v = Math.min(NE - 1e-6, (Math.asin(Math.max(-1, Math.min(1, b))) / Math.PI + 0.5) * NE), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, g = (I, J) => R[J * NA + I % NA]; return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv; } }; };
/** A made man's crop is one thin layer of cards: near by, the hall showed through the crown and a bald strip behind the ear (both reviews r157). Under it goes the same hair mirrored
 *  about the middle of the head and pressed closer to the skin: the hairline is the same one, the strands are not. Runs once for each cut; returns how many points it added. */
export function thickenCrop(root) {
  if (!root || root.userData.thickHair) return 0; let hair = null, skin = null; root.traverse((m) => { const n = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (!hair && /^alpha_hair_(crop|bob_moira)/.test(n)) hair = m; if (!skin && /^skin_/.test(n)) skin = m; });
  if (!hair || !skin || !hair.geometry.index) return 0; root.userData.thickHair = 1; const S = skull(skin), o = hair.geometry, g = o.clone(), P = o.attributes.position, n = P.count, I = o.index, m = I.count, BA = I.constructor;
  for (const k of Object.keys(o.attributes)) { const q = o.attributes[k], z = q.itemSize, whole = k === 'skinIndex', A = new (whole ? Uint16Array : Float32Array)(n * 2 * z); for (let i = 0; i < n; i++) for (let c = 0; c < z; c++) A[i * z + c] = A[(n + i) * z + c] = q.getComponent(i, c); if (k === 'normal' || k === 'tangent') for (let i = 0; i < n; i++) A[(n + i) * z] *= -1; g.setAttribute(k, new BA(A, z)); }
  const X = g.attributes.position.array; for (let i = 0; i < n; i++) { let a = S.c[0] - P.getX(i), b = P.getY(i) - S.c[1], e = P.getZ(i) - S.c[2]; const r = Math.hypot(a, b, e) || 1; a /= r; b /= r; e /= r; const R = S.at(a, b, e), h = r - R, q = R + (h > 0 ? h * 0.7 : h); X[(n + i) * 3] = S.c[0] + a * q; X[(n + i) * 3 + 1] = S.c[1] + b * q; X[(n + i) * 3 + 2] = S.c[2] + e * q; }
  /* parted long hair: only the crown is doubled, so that the parting shows roots combed across it and not a bare strip 2 cm wide (reviews r155, r157); its locks are thick enough */
  const bob = /_bob_/.test(hair.material.name), low = (i) => P.getY(i) - S.c[1] < 0.05, J = []; for (let i = 0; i < m; i += 3) { const [a, b, c] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!bob || !(low(a) || low(b) || low(c))) J.push(n + a, n + c, n + b); } for (let i = 0; i < m; i++) J.push(I.getX(i));
  g.setIndex(new BA(new Uint32Array(J), 1)); g.morphAttributes = {}; g.clearGroups(); g.userData = {}; g.boundingBox = g.boundingSphere = null; hair.geometry = g; return n;
}
/** a cut of hair copied from one made person to another, before any other fit: each point keeps its place round the skull and its height off the skin, over the wearer's skull in place of the owner's. to, from:
 *  the people's nodes, bind pose; id: the wearer's; tint: multiplies the hair's colour. Returns the number of points placed, 0 when there is nothing to do */
export function lendCrop(to, from, id, tint) {
  if (!to || !from || to.userData.lentHair) return 0; const pick = (r, re) => { let q = null; r.traverse((m) => { if (!q && m.isSkinnedMesh && re.test((m.material && m.material.name) || '')) q = m; }); return q; };
  let own = pick(to, /^alpha_hair_(fuzz|(?!beard|crop).*\.png)/); const src = pick(from, /^alpha_hair_crop/), sT = pick(to, /^skin_/), sF = pick(from, /^skin_/); if (!src || !sT || !sF) return 0; let W = own;
  if (!own) { const b = pick(to, /^alpha_hair_beard/); if (!b) return 0; own = b.clone(); own.name = b.name.replace('beard', 'crop'); b.parent.add(own); W = sT; }   /* (his far model's hair was only the skin's paint) */
  const shells = []; to.traverse((m) => { if (m !== own && m.isMesh && /^alpha_hair/.test((m.material && m.material.name) || '') && /hairfur|hair_.*\.png/.test(m.material.name)) shells.push(m); }); for (const m of shells) m.parent.remove(m);   /* (the older people's shells of fuzz stand on the old helmet) */
    const A = skull(sF), B = skull(sT), g = src.geometry.clone(), Q = src.geometry.attributes.position, n = Q.count, BA = g.index.constructor, X = new Float32Array(n * 3), J = W.geometry.attributes.skinIndex, K = W.geometry.attributes.skinWeight, Y = W.geometry.attributes.position; let top = 0; for (let i = 0; i < J.count; i++) if (Y.getY(i) > Y.getY(top)) top = i;
  for (let i = 0; i < n; i++) { let a = Q.getX(i) - A.c[0], b = Q.getY(i) - A.c[1], e = Q.getZ(i) - A.c[2], r = Math.hypot(a, b, e) || 1; let h = r - A.at(a / r, b / r, e / r); h = h > 0 ? h * (0.8 - 0.35 * smooth(-0.03, -0.08, b)) : h; if (b < 0.02) h = Math.min(h, 0.014);
    if (e > 0.02 && b < -0.03) b = -0.03 + (b + 0.03) * 0.68; r = Math.hypot(a, b, e) || 1; a /= r; b /= r; e /= r; const R = B.at(a, b, e) + h; X[i * 3] = B.c[0] + a * R; X[i * 3 + 1] = B.c[1] + b * R; X[i * 3 + 2] = B.c[2] + e * R; }   /* (cut a little shorter, and the nape clipped higher: it hung clear of the neck in a fringe) */
  const SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4); for (let i = 0; i < n; i++) { ['getX', 'getY', 'getZ', 'getW'].forEach((f, k) => { SI[i * 4 + k] = J[f](top); SW[i * 4 + k] = K[f](top); }); }   /* (all of it on the head, as the crown is) */
  /* but the nape moves with the neck: on the head alone it swung out behind a man looking down at his phone, a duck's tail (review r158). Below the ears each point takes the weights of the skin under it, by the bones' names */
  { const PS = sT.geometry.attributes.position, JS = sT.geometry.attributes.skinIndex, KS = sT.geometry.attributes.skinWeight, plain = (q) => q.name.replace(/_\d+$/, ''), bone = new Map(W.skeleton.bones.map((q, i) => [plain(q), i])), of = sT.skeleton.bones.map((q) => bone.get(plain(q))), near = [], hd = new Float32Array(n).fill(1);
    for (let i = 0; i < PS.count; i++) { const y = PS.getY(i) - B.c[1]; if (y < 0.1 && y > -0.2 && Math.hypot(PS.getX(i) - B.c[0], PS.getZ(i) - B.c[2]) < 0.16) near.push(i); }
    for (let i = 0; i < n; i++) { const y = X[i * 3 + 1] - B.c[1]; if (y > 0.07) continue; let best = -1, bd = 1e9; for (const k of near) { const d = (PS.getX(k) - X[i * 3]) ** 2 + (PS.getY(k) - X[i * 3 + 1]) ** 2 + (PS.getZ(k) - X[i * 3 + 2]) ** 2; if (d < bd) { bd = d; best = k; } } if (best < 0) continue;
      /* and stays by the skin itself: the skull's round shape stood off a thick neck behind, and lay inside a broad head over the ear */
      { const NS = sT.geometry.attributes.normal, d = [0, 1, 2].map((k) => X[i * 3 + k] - PS.getComponent(best, k)), N = [NS.getX(best), NS.getY(best), NS.getZ(best)], out = d[0] * N[0] + d[1] * N[1] + d[2] * N[2], hi = y < 0 && X[i * 3 + 2] > B.c[2] ? 0.009 : 0.03, want = Math.max(0.0025, Math.min(hi, out)); if (out > -0.03) for (let k = 0; k < 3; k++) X[i * 3 + k] += N[k] * (want - out); }
      if (y > 0 || X[i * 3 + 2] < B.c[2]) continue;
      const js = ['getX', 'getY', 'getZ', 'getW'].map((f) => of[JS[f](best)]), ks = ['getX', 'getY', 'getZ', 'getW'].map((f) => KS[f](best)); if (js.some((q, k) => q === undefined && ks[k] > 0)) continue; for (let k = 0; k < 4; k++) { SI[i * 4 + k] = js[k] || 0; SW[i * 4 + k] = ks[k]; } hd[i] = js.reduce((t, q, k) => t + (q === bone.get('head') ? ks[k] : 0), 0); }
    /* and none grows on the neck itself: a crop ends at the hairline, a little unevenly */
    const I = g.index, keep = []; for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], lim = 0.42 + 0.16 * Math.sin(X[v[0] * 3] * 700) * Math.cos(X[v[0] * 3] * 233); if (Math.min(hd[v[0]], hd[v[1]], hd[v[2]]) >= lim) keep.push(...v); } if (keep.length > I.count * 0.6) g.setIndex(new BA(new Uint32Array(keep), 1)); }
  g.setAttribute('position', new BA(X, 3)); g.setAttribute('skinIndex', new BA(SI, 4)); g.setAttribute('skinWeight', new BA(SW, 4)); g.userData = {}; g.boundingBox = g.boundingSphere = null;
  own.geometry = g; own.material = src.material.clone(); own.material.name = 'alpha_hair_crop_' + id.replace(/_|hoodie/g, '');   /* (a garment's tint is found by its name: a hoodie's took the hair with it) */ own.material.userData = { ...src.material.userData }; own.material.color.setRGB(...src.material.color.toArray().map((c, k) => c * tint[k])); to.userData.lentHair = from.name; return n;
}
const _allPix = new WeakMap(), allPixels = (img) => { let q = _allPix.get(img); if (q) return q; const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data;
  q = (u, v) => { const x = Math.min(N - 2, Math.max(0, u * N - 0.5)), y = Math.min(N - 2, Math.max(0, v * N - 0.5)), i = x | 0, j = y | 0, fx = x - i, fy = y - j, at = (X, Y, k) => d[(Y * N + X) * 4 + k]; return [0, 1, 2].map((k) => (at(i, j, k) * (1 - fx) + at(i + 1, j, k) * fx) * (1 - fy) + (at(i, j + 1, k) * (1 - fx) + at(i + 1, j + 1, k) * fx) * fy); }; _allPix.set(img, q); return q; };
/** lent: a head with another's hair. The roots of its own are painted on the skin's picture, and the old hairline was a dark band over the brow: painted out with the tone of the cheek */
export function cropRoots(T, root, col, lent = false) {
  let skin = null; const hairs = []; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^skin_/.test(nm)) skin = skin || m; else if (/^alpha_hair_(crop|side_part|swept|curl_top|fuzz|bob_moira)/.test(nm)) hairs.push(m); });
  const bob = hairs.some((h) => /_bob_/.test(h.material.name));   /* (long hair parted: only the crown, where the parting was a bald strip 2 cm wide - reviews r155, both; lower down the locks hang past the cheeks) */
  if (!skin || !hairs.length || !col) return 0; const g = skin.geometry; if (g.attributes.aEar) return 0;
  const P = g.attributes.position, n = P.count, cell = 0.02, grid = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell); let lo = 1e9, hi = -1e9;
  for (const h of hairs) { const Q = h.geometry.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), k = key(x, y, z); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(x, y, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  const head = []; for (let i = 0; i < n; i++) if (P.getY(i) > lo - 0.03) head.push(i);
  /* the ear: what stands out sideways from the skin round it, about the widest point of the head */
  const ear = new Set(), over = []; let eY = hi - 0.14, eZ = 1e9; for (const sg of [-1, 1]) { let e = -1; for (const i of head) if (P.getY(i) > hi - 0.24 && P.getY(i) < hi - 0.06 && (e < 0 || P.getX(i) * sg > P.getX(e) * sg)) e = i; if (e < 0) continue;
    const ey = P.getY(e), ez = P.getZ(e), ring = []; eY = ey; for (const i of head) { const r = Math.hypot(P.getY(i) - ey, P.getZ(i) - ez); if (P.getX(i) * sg > 0.04 && r > 0.04 && r < 0.055) ring.push([P.getX(i) * sg, P.getY(i) - ey, P.getZ(i) - ez]); }
    if (ring.length < 6) continue; let [mx, my, mz] = [0, 1, 2].map((k) => ring.reduce((q, v) => q + v[k], 0) / ring.length), yy = 1e-9, zz = 1e-9, yz = 0, xy = 0, xz = 0; for (const [x, y, z] of ring) { yy += (y - my) ** 2; zz += (z - mz) ** 2; yz += (y - my) * (z - mz); xy += (x - mx) * (y - my); xz += (x - mx) * (z - mz); }
    const D = yy * zz - yz * yz || 1, by = (xy * zz - xz * yz) / D, bz = (xz * yy - xy * yz) / D;   /* (the side of the head as a leaning plane, not one depth: the skull widens upward, and the skin over the ear counted as ear and stayed bare - both reviews r153) */
    for (const i of head) { const y = P.getY(i) - ey, z = P.getZ(i) - ez; if (Math.hypot(y, z) < 0.045 && P.getX(i) * sg > mx + by * (y - my) + bz * (z - mz) + 0.007 + 0.012 * smooth(0.012, 0.026, y)) ear.add(i); }
    let top = ey; for (const i of ear) if (P.getX(i) * sg > 0) top = Math.max(top, P.getY(i)); over.push([sg, top, ez]); eZ = ez; }
  if (!bob) for (const q of new Set(hairs.map((h) => h.geometry))) hairToEar(q, over);
  const lum = col.r * 0.2126 + col.g * 0.7152 + col.b * 0.0722, fair = smooth(0.03, 0.16, lum), full = 0.85 - 0.18 * fair, dim = 1 - 0.25 * fair;   /* (roots lie in shade: pale hair's own colour on the skin was a smear of paint) */
  const A = new Uint8Array(n * 4), c = ['r', 'g', 'b'].map((k) => Math.round(255 * Math.pow(Math.min(1, Math.max(0.002, (col[k] * 0.8 + lum * 0.2) * dim)), 1 / 2.2))); let got = 0;
  const U = g.attributes.uv, im = skin.material.map && skin.material.map.image, own = lent && im && U && typeof document !== 'undefined' ? allPixels(im) : null, tone = [0, 0, 0];
  if (own) for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) { const q = own(EAR.cheek[0] + a * 0.005, EAR.cheek[1] + b * 0.005); for (let k = 0; k < 3; k++) tone[k] += q[k] / 25; }
  const sum = tone[0] + tone[1] + tone[2] || 1, side = (i) => smooth(0.05, 0.062, Math.abs(P.getX(i))), under = (i) => { const a = own(U.getX(i), U.getY(i)), y = P.getY(i) - eY; return [tone, Math.max(smooth(0.03, 0.04, y), side(i) * smooth(-0.05, -0.035, y)) * (1 - smooth(0.9, 1.08, (a[0] + a[1] + a[2]) / sum)) * (ear.has(i) ? 0.75 : 1)]; };
  for (const i of head) { const B = own ? under(i) : null; if (B && B[1] > 0) { for (let k = 0; k < 3; k++) A[i * 4 + k] = B[0][k]; A[i * 4 + 3] = 255 * B[1]; } if (ear.has(i)) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let d = 1; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) for (let e = -2; e < 3; e++) { const q = grid.get(key(x + a * cell, y + b * cell, z + e * cell)); if (q) for (let j = 0; j < q.length; j += 3) d = Math.min(d, Math.hypot(q[j] - x, q[j + 1] - y, q[j + 2] - z)); }
    const up = smooth(eY - 0.01, eY + 0.02, y), w = 1 - smooth(0.004, 0.009 + (0.012 * Math.max(up, hairs.length > 1 ? 1 : 0) + 0.014 * smooth(eY + 0.005, eY + 0.022, y)) * (1 - 0.6 * fair), d);   /* (narrow below the ear, on the neck and the cheek) */ const brow = eZ < 1e8 ? smooth(0.028, 0.058, eZ - z) * smooth(0.02, 0.036, hi - y) : 0;   /* (over the brow the cards reach a good way past the hair that is seen on them, and the shade under them was a second, smeared hairline) */ const wc = bob ? w * 0.85 * smooth(hi - 0.056, hi - 0.036, y) : w * (1 - 0.85 * brow); const wh = full * wc, wb = B ? B[1] * (1 - wh) : 0, a = wh + wb; for (let k = 0; k < 3; k++) A[i * 4 + k] = a > 0 ? (c[k] * wh + (B ? B[0][k] : 0) * wb) / a : c[k]; A[i * 4 + 3] = 255 * a; if (wc > 0) got++; }
  g.setAttribute('aEar', new T.BufferAttribute(A, 4, true)); return got;
}

/* --- each person's own skin -------------------------------------------------------------------------------------------------------------------------------------------
 * The hundred people share some twenty skin pictures, and each picture is one even tone from the forehead to the jaw (three levels of 255 apart): one light skin and one
 * dark, seen again and again, "waxy" and "doll-like" near by. The dark ones were painted far more saturated than any skin (red to blue 7 : 1, up to 23 : 1, where measured
 * skin is 3 : 1) and in a hall's light came out near black with a red cast. So each picture is read as what it is good for - where a face is darker or redder than its own
 * cheek - and laid over a tone taken from the range of measured skins; and the shader adds what the pictures lack: the zones of a face, the blotches of real skin, the shade
 * the brow, the nose and the lip cast on what is under them, the shadow of a shaved beard. */
/** the reflectance (linear) of skin from the palest to the darkest, after the published measurements of skin colour: [place on the scale, r, g, b] */
const SKIN_SCALE = [[0, 0.7, 0.475, 0.385], [0.2, 0.62, 0.395, 0.3], [0.4, 0.5, 0.3, 0.212], [0.6, 0.37, 0.21, 0.138], [0.75, 0.272, 0.134, 0.07], [0.88, 0.198, 0.09, 0.042], [1, 0.14, 0.064, 0.031]];
/** place on the scale and lean (+ rosy, - golden) for people who need more than their skin's kind and their name give them */
const SKIN_OWN = { man_elder: [0.24, 0.3], man_longcoat: [0.16, 0.5], elder_man_suit: [0.3, 0.25], adult_lusekofta: [0.83, 0], adult_tophat: [0.92, 0.2], elder_man_cap: [0.88, -0.2], elder_woman_dress: [0.86, 0.1], woman_dress: [0.8, 0], adult_harem: [0.9, 0.1], man_puffer: [0.97, 0],
  woman_student: [0.1, 0.3], adult_baggy_knit: [0.4, -0.5], teen_tee: [0.03, 0.4], sum_crop_bike: [0.36, -0.2], woman_midi: [0.08, 0.5], adult_leggings_knit: [0.26, -0.3], adult_vneck: [0.32, -0.1], adult_smile_blouse: [0.1, 0.4], man_hoodie: [0.12, 0.3], man_student: [0.3, -0.3] };
const nameRnd = (id, k) => { let h = 2166136261 ^ (k * 7919); for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
/** a person's skin: { tone: [r, g, b] of the cheek, k: how much of the picture's own contrast is kept, beard: the strength of a shaved beard's shadow (-1: a beard is painted on the picture), grey: how grey it is, lip: the lips' tint, freckle, dark }. kind: the skin material's name; cheek: the picture's own cheek (linear) */
export function skinOf(id, kind, cheek) {
  const l = cheek[0] * 0.2126 + cheek[1] * 0.7152 + cheek[2] * 0.0722, dark = l < 0.15, r = (k) => nameRnd(id, k), old = /old_|elder/.test(kind + id), young = /^(boy|girl)/.test(id), teen = /^teen/.test(id), man = /(^|_)male/.test(kind), red = /ginger|sash/.test(id);
  let t = dark ? 0.76 + 0.22 * r(1) : red ? 0.05 * r(1) : /eurasian/.test(kind) ? 0.14 + 0.32 * r(1) : /asian_/.test(kind) ? 0.2 + 0.3 * r(1) : 0.04 + (young || teen ? 0.17 : 0.3) * r(1), hue = (r(2) - 0.5) * 1.3 + (/asian_/.test(kind) && !dark ? -0.45 : red ? 0.3 : 0) + (old && !dark ? 0.25 : 0);
  if (SKIN_OWN[id]) [t, hue] = SKIN_OWN[id]; hue = Math.max(-1, Math.min(1, hue));
  let i = 0; while (i < SKIN_SCALE.length - 2 && t > SKIN_SCALE[i + 1][0]) i++; const a = SKIN_SCALE[i], b = SKIN_SCALE[i + 1], q = (t - a[0]) / (b[0] - a[0]), c = [1, 2, 3].map((e) => a[e] + (b[e] - a[e]) * q), h = dark ? 0.6 * hue : hue;
  const tone = [c[0] * (1 + 0.02 * h), c[1] * (1 - 0.04 * h), c[2] * (1 + (h > 0 ? -0.01 : 0.07) * h)];
  const beard = man && !young && !/beard/.test(kind + id) ? (teen ? 0.18 * r(3) : 0.15 + 0.7 * r(3) * r(3)) : /beard/.test(kind) ? -1 : 0, girl = !man && !young && !teen, L = r(4);
  const lip = dark ? [0.96, 0.9, 0.94] : man ? [0.88, 1.08, 1.1] : girl && L > 0.72 ? [0.84, 0.64, 0.68] : girl && L > 0.45 ? [0.94, 0.8, 0.83] : young || teen ? [0.95, 1.12, 1.1] : [0.96, 1.02, 1.04];
  return { tone, k: dark ? 0.8 : 1.06, beard, grey: old ? 0.8 : 0, lip, freckle: red ? 0.9 : !dark && r(5) > 0.85 ? 0.5 : 0, dark: dark ? 1 : 0 };
}
const _cheek = new WeakMap();
/** the plain skin of a skin picture, under the eyes (linear; every body shares one layout), or null */
export function cheekOf(img) {
  if (!img || typeof document === 'undefined') return null; if (_cheek.has(img)) return _cheek.get(img); let out = null;
  try { const cv = document.createElement('canvas'), n = 8; cv.width = n * 2; cv.height = n; const g = cv.getContext('2d', { willReadFrequently: true }), w = 18 / 1024 * img.width; [-0.062, 0.062].forEach((dv, k) => g.drawImage(img, 0.868 * img.width - w / 2, (0.5157 + dv) * img.height - w / 2, w, w, k * n, 0, n, n));
    const d = g.getImageData(0, 0, n * 2, n).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k]; out = s.map((x) => Math.max(0.004, Math.pow(x / (d.length / 4) / 255, 2.2))); } catch (e) { out = null; }
  _cheek.set(img, out); return out;
}
/** the same change of tone the shader makes, on one linear colour (the eyelids: blink.js) */
export function retone(rgb, skin) { return rgb.map((x, i) => skin.tone[i] * Math.pow(Math.max(1e-3, x / skin.cheek[i]), skin.k)); }

/** GLSL for people.js _skinShader. Everything is placed on the face by the point's place in the resting body (vSkP), measured from between the eyes in eye-to-eye distances as faceTerms: s across (either side), u up, w forward.
 *  uFcM: the middle of the eyes and 1 / their distance; uFcF: the way the face looks (x, z), the share of the painted-on shade it takes (the near model's picture and its hollows carry some of it already), the contrast;
 *  uFcC, uFcT: the picture's cheek and the person's; uFcB: beard, grey, freckles, dark; uFcL: the lips */
export const skinPars = `varying vec3 vSkP;
uniform vec4 uFcM, uFcF, uFcB; uniform vec3 uFcC, uFcT, uFcL;
float fcB( float x, float c, float r ) { x = ( x - c ) / r; return exp( - x * x ); }
float fcH( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float fcN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( fcH( i ), fcH( i + vec3( 1, 0, 0 ) ), f.x ), mix( fcH( i + vec3( 0, 1, 0 ) ), fcH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( fcH( i + vec3( 0, 0, 1 ) ), fcH( i + vec3( 1, 0, 1 ) ), f.x ), mix( fcH( i + vec3( 0, 1, 1 ) ), fcH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
export const skinMap = `
float fcOcc = 1.0, fcMot = 0.0;
if ( uFcM.w > 0.0 ) {
  vec3 q = diffuseColor.rgb / uFcC, r = ( vSkP - uFcM.xyz ) * uFcM.w; float s = r.x * uFcF.y - r.z * uFcF.x, u = r.y, w = r.x * uFcF.x + r.z * uFcF.y, as = abs( s ), px = length( fwidth( vSkP ) );
  q = mix( vec3( dot( q, vec3( 0.3, 0.55, 0.15 ) ) ), q, 1.0 - 0.15 * uFcB.w );   /* (dark skin's picture has next to no blue: the least of it in a lip or a shadow came out violet) */
  float cool = smoothstep( 0.72, 0.95, diffuseColor.b / max( diffuseColor.r, 0.004 ) ); vec3 asIs = diffuseColor.rgb;   /* grey roots painted on the scalp: not skin, left as they are */
  vec3 mP = vSkP * 38.0 + 60.0; float m1 = fcN( mP ) - 0.5, m2 = ( fcN( mP * 4.1 ) - 0.5 ) * ( 1.0 - smoothstep( 0.2, 0.6, px * 156.0 ) ); fcMot = m2;
  /* the blood under the skin comes and goes: it takes green and blue away, hardly any red */
  vec3 mo = vec3( 0.05, 0.13, 0.13 ) * m1 + vec3( 0.07, 0.13, 0.12 ) * m2;
  if ( as < 1.7 && u > -3.2 && u < 2.4 && w > -1.6 ) {
    float front = smoothstep( -0.75, -0.25, w ), lipZ = fcB( u, -1.2, 0.26 ) * smoothstep( 0.62, 0.42, as ) * front;
    float lip = lipZ * smoothstep( 0.1, 0.32, q.r / max( q.g, 0.02 ) - 1.0 );
    /* the shaved beard: from the sideburns down the jaw to the corners of the mouth, the upper lip, the chin, a little way down the neck */
    float bd = smoothstep( 0.0, 0.3, - 0.34 - ( 1.1 - as ) * 1.02 - u ) * smoothstep( -2.55, -1.95, u ) * smoothstep( -1.35, -0.9, w ); bd = max( bd, fcB( u, -0.98, 0.12 ) * smoothstep( 0.52, 0.34, as ) * front ); bd *= 1.0 - 0.95 * smoothstep( 0.15, 0.5, lip ); bd *= 1.0 - 0.9 * fcB( s, 0.0, 0.42 ) * fcB( u, -1.18, 0.12 );
    /* the far model's few triangles run over the edges of the picture's patches: scraps of the lids' lining and the mouth on the cheek. No plain skin is that dark */
    if ( uFcF.z > 0.9 && uFcB.x > -0.5 ) { float fl = mix( mix( 0.66, 0.4, clamp( lipZ * 1.3 + fcB( u, 0.05, 0.2 ), 0.0, 1.0 ) ), 0.0, smoothstep( 0.1, 0.3, u ) ) * front, ql = dot( q, vec3( 0.3, 0.55, 0.15 ) ); q = mix( q, mix( vec3( 1.04, 0.98, 0.98 ), vec3( 1.2, 0.62, 0.6 ), lipZ ) * max( ql, fl ), front * smoothstep( fl * 1.25, fl * 0.9, ql ) ); }
    /* a painted beard: one even dark mask with a hard edge. Lighter, and an old one salt and pepper */
    if ( uFcB.x < -0.5 && uFcB.y > 0.0 ) { float ql = dot( q, vec3( 0.3, 0.55, 0.15 ) ), in1 = smoothstep( 0.95, 0.5, ql ) * front * smoothstep( -0.45, -0.7, u ), gn = fcN( vSkP * vec3( 900.0, 420.0, 900.0 ) ); q = mix( q, mix( vec3( 1.0 ), vec3( mix( 0.4, 1.05, smoothstep( 0.3, 0.75, gn ) ) ) * vec3( 0.95, 1.0, 1.08 ), 0.75 ) * mix( 1.0, 0.8, bd ), in1 * 0.8 * ( 1.0 - smoothstep( 0.2, 0.5, lip ) ) ); }
    if ( uFcB.x > 0.0 ) {
      float n3 = mix( 0.5, fcN( vSkP * vec3( 1500.0, 1100.0, 1500.0 ) ), 1.0 - smoothstep( 0.35, 1.0, px * 1300.0 ) ), st = bd * uFcB.x * ( 0.35 + 1.3 * smoothstep( 0.35, 0.75, n3 ) ) * ( 0.8 + 0.8 * m1 );
      q *= mix( vec3( 1.0 ), mix( vec3( 0.5, 0.56, 0.62 ), vec3( 0.8, 0.86, 0.94 ), uFcB.y ), clamp( st, 0.0, 1.0 ) * ( 1.0 - 0.5 * uFcB.w ) ); }
    /* the zones of a face: the brow a little golden, the middle red, the jaw cooler; round the eyes thin skin, bluer */
    float mid = fcB( as, 0.78, 0.42 ) * fcB( u, -0.6, 0.36 ) * front, nose = fcB( s, 0.0, 0.3 ) * fcB( u, -0.68, 0.32 ) * front, ear = smoothstep( 1.08, 1.3, as ) * fcB( u, -0.35, 0.7 );
    mo += vec3( 0.0, -0.1, -0.09 ) * ( mid * ( 0.8 + 1.6 * m1 ) + nose + 1.1 * ear ) + vec3( 0.01, 0.025, -0.025 ) * fcB( u, 1.0, 0.5 ) * front + vec3( -0.05, -0.02, 0.0 ) * smoothstep( -1.3, -1.9, u ) + vec3( -0.12, -0.12, -0.07 ) * fcB( as, 0.52, 0.36 ) * fcB( u, -0.26, 0.13 ) * front;
    if ( uFcB.z > 0.0 ) { float fr = smoothstep( 0.68, 0.82, fcN( vSkP * 420.0 ) ) * ( 1.0 - smoothstep( 0.4, 1.0, px * 420.0 ) ) * smoothstep( -0.05, 0.25, m1 + 0.12 ); mo -= vec3( 0.16, 0.26, 0.3 ) * uFcB.z * fr * fcB( u, -0.5, 0.55 ) * smoothstep( 1.2, 0.7, as ) * front; }
    q *= mix( vec3( 1.0 ), uFcL, smoothstep( 0.1, 0.6, lip ) );
    /* the light is overhead: the brow shades the socket, the nose the upper lip, the lower lip the chin's crease, the jaw the neck */
    fcOcc = 1.0 - uFcF.z * clamp( 0.4 * fcB( as, 0.48, 0.34 ) * fcB( u, 0.17, 0.2 ) * front + 0.26 * fcB( as, 0.2, 0.12 ) * fcB( u, 0.02, 0.28 ) * front + 0.42 * fcB( s, 0.0, 0.27 ) * fcB( u, -0.94, 0.1 ) * front + 0.12 * fcB( as, 0.36, 0.12 ) * fcB( u, -0.75, 0.2 ) * front + 0.3 * fcB( s, 0.0, 0.34 ) * fcB( u, -1.46, 0.1 ) * front + 0.46 * smoothstep( -1.8, -2.15, u ) * smoothstep( -3.2, -2.3, u ) + 0.2 * smoothstep( 0.8, 1.05, as ) * fcB( u, -0.7, 0.9 ), 0.0, 0.75 );
  }
  else {
    /* arms, middle and legs: one tone from shoulder to wrist was "plastic" (reviews r155, r157). It drifts over a hand's breadth, the sun's side of the arm a little deeper than the hollow of it, and
       under the lamp's shine is a finer grain. Lightness more than hue, so the blood's share is held down */
    vec3 bP = vSkP * vec3( 9.0, 6.5, 9.0 ) + 31.0; float b1 = fcN( bP ) - 0.5, b2 = fcN( vSkP * 23.0 + 7.0 ) - 0.5, b3 = ( fcN( vSkP * vec3( 700.0, 480.0, 700.0 ) ) - 0.5 ) * ( 1.0 - smoothstep( 0.3, 1.0, px * 700.0 ) );
    mo += ( vec3( 0.62, 0.72, 0.84 ) * b1 + vec3( 0.34, 0.5, 0.56 ) * b2 + vec3( 0.42 ) * b3 ) * ( 1.0 + 0.8 * uFcB.w ); fcMot += 0.7 * b2 + 0.8 * b3;
  }
  diffuseColor.rgb = clamp( uFcT * pow( max( q, vec3( 0.001 ) ), vec3( uFcF.w ) ) * ( 1.0 + mo * ( 1.0 - 0.45 * uFcB.w ) ), 0.0, 0.9 );
  diffuseColor.rgb = mix( diffuseColor.rgb, asIs, cool );
}`;
/** the shade goes warm, not grey: light that has been in the skin fills it */
export const skinShade = `
{ vec3 oc = vec3( pow( fcOcc, 0.72 ), fcOcc, pow( fcOcc, 1.08 ) ); reflectedLight.indirectDiffuse *= oc; reflectedLight.directDiffuse *= mix( vec3( 1.0 ), oc, 0.6 ); reflectedLight.indirectSpecular *= fcOcc; }`;

/** the renderer's tone curve (three.js NeutralToneMapping) takes the weakest channel away from all three where the light is low (x - 6.25 x^2 under 0.08, 0.04 above). On a dark face in a dim hall that is most of
 *  the green and the blue there are: the face went near black with a red cast, its modelling lost. What the curve is about to take is given back here by half (all of it, and a dark face was grey) */
export const skinToe = `
if ( uFcM.w > 0.0 ) { vec3 c = max( gl_FragColor.rgb, vec3( 0.0 ) ); float m = min( c.r, min( c.g, c.b ) ); gl_FragColor.rgb = c + ( ( m < 0.04 ? 0.4 * sqrt( m ) : m + 0.04 ) - m ) * 0.5 * ( 1.0 - 0.7 * smoothstep( 0.05, 0.2, m ) ); }`;

/** a tiling bump texture of skin: pores (small soft pits) over a faint fine grain. size px square, drawn once. null where there is no canvas (Node). */
export function poreCanvas(size = 256, seed = 7) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); if (!g) return null;
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const img = g.createImageData(size, size), h = new Float32Array(size * size).fill(0.5);
  for (let i = 0; i < h.length; i++) h[i] += (rnd() - 0.5) * 0.08;   // grain
  const pores = Math.round(size * size / 70);
  for (let p = 0; p < pores; p++) { const cx = rnd() * size, cy = rnd() * size, r = 0.8 + rnd() * 1.3, dep = 0.25 + rnd() * 0.25;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = (Math.floor(cx) + dx + size) % size, y = (Math.floor(cy) + dy + size) % size, q = ((x - cx + size * 1.5) % size - size / 2) ** 2 + ((y - cy + size * 1.5) % size - size / 2) ** 2; h[y * size + x] -= dep * Math.exp(-q / (r * r)); } }
  for (let i = 0; i < h.length; i++) { const v = Math.max(0, Math.min(255, Math.round(h[i] * 255))); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); return cv;
}
