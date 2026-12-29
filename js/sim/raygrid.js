/* A Raycaster that asks a mesh's triangles by the ground they stand on. Setting out a street - which spot is clear, how high the ground is, what a tree's crown would run into - takes tens of thousands of short rays, and three.js tries
   each on every triangle of a mesh: whole city blocks for a 3 m ray (a minute and a half of the way up to the street in the software renderer, 2026-12-29). Here each mesh is sorted once into 4 m squares and a ray asks only the squares it
   crosses. The answers are the same, in the same order. */
const CELL = 4, books = new WeakMap();
const key = (i, k) => (i + 32768) * 65536 + (k + 32768);
function book(THREE, m) {
  const g = m.geometry, P = g.attributes.position, I = g.index, e = m.matrixWorld.elements; let b = books.get(m);
  if (b && b.P === P && b.I === I && b.vp === P.version && b.vi === (I ? I.version : 0) && b.e.every((q, i) => q === e[i])) return b;
  b = { P, I, vp: P.version, vi: I ? I.version : 0, e: e.slice(), cells: new Map(), big: [], inv: m.matrixWorld.clone().invert(), groups: Array.isArray(m.material) ? g.groups : null }; books.set(m, b);
  const n = Math.floor((I ? I.count : P.count) / 3), v = new THREE.Vector3(), X = new Float32Array(P.count), Z = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); X[i] = v.x; Z[i] = v.z; }
  for (let t = 0; t < n; t++) { const p = I ? I.getX(3 * t) : 3 * t, q = I ? I.getX(3 * t + 1) : 3 * t + 1, r = I ? I.getX(3 * t + 2) : 3 * t + 2, pad = 0.01;
    const i0 = Math.floor((Math.min(X[p], X[q], X[r]) - pad) / CELL), i1 = Math.floor((Math.max(X[p], X[q], X[r]) + pad) / CELL), k0 = Math.floor((Math.min(Z[p], Z[q], Z[r]) - pad) / CELL), k1 = Math.floor((Math.max(Z[p], Z[q], Z[r]) + pad) / CELL);
    if (!((i1 - i0 + 1) * (k1 - k0 + 1) <= 64)) { b.big.push(t); continue; }
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const c = key(i, k), L = b.cells.get(c); if (L) L.push(t); else b.cells.set(c, [t]); } }
  return b;
}
export function gridCaster(THREE) {
  const rc = new THREE.Raycaster(), plain = rc.intersectObjects.bind(rc), ray = new THREE.Ray(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), hit = new THREE.Vector3(), w = new THREE.Vector3(), sp = new THREE.Sphere();
  const ask = (m, out) => {
    const g = m.geometry, b = book(THREE, m), o = rc.ray.origin, d = rc.ray.direction, x1 = o.x + (d.x && d.x * rc.far), z1 = o.z + (d.z && d.z * rc.far);
    const i0 = Math.floor(Math.min(o.x, x1) / CELL), i1 = Math.floor(Math.max(o.x, x1) / CELL), k0 = Math.floor(Math.min(o.z, z1) / CELL), k1 = Math.floor(Math.max(o.z, z1) / CELL);
    if (!((i1 - i0 + 1) * (k1 - k0 + 1) <= 64)) return false;   /* (a long ray, or an endless one: as three.js does it) */
    if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(m.matrixWorld); if (!sp.containsPoint(o) && !rc.ray.intersectSphere(sp, w)) return true;
    ray.copy(rc.ray).applyMatrix4(b.inv); let seen = null;
    const tri = (t) => { let mt = m.material; if (b.groups) { const q = b.groups.find((s) => 3 * t >= s.start && 3 * t < s.start + s.count); mt = q && m.material[q.materialIndex]; if (!mt) return; }
      m.getVertexPosition(b.I ? b.I.getX(3 * t) : 3 * t, A); m.getVertexPosition(b.I ? b.I.getX(3 * t + 1) : 3 * t + 1, B); m.getVertexPosition(b.I ? b.I.getX(3 * t + 2) : 3 * t + 2, C);
      const h = mt.side === THREE.BackSide ? ray.intersectTriangle(C, B, A, true, hit) : ray.intersectTriangle(A, B, C, mt.side === THREE.FrontSide, hit); if (!h) return;
      w.copy(hit).applyMatrix4(m.matrixWorld); const s = o.distanceTo(w); if (s < rc.near || s > rc.far) return; out.push({ distance: s, point: w.clone(), object: m, faceIndex: t }); };
    const many = i1 > i0 || k1 > k0; if (many) seen = new Set();
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const L = b.cells.get(key(i, k)); if (L) for (const t of L) { if (many) { if (seen.has(t)) continue; seen.add(t); } tri(t); } } for (const t of b.big) tri(t);
    return true;
  };
  /** as Raycaster.intersectObjects, for meshes that stand still; a hit here has distance, point, object and faceIndex */
  rc.intersectObjects = (list, deep = true, out = []) => { if (deep) return plain(list, deep, out); const rest = [];
    for (const m of list) { if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh || !m.material || !m.geometry.attributes.position || m.geometry.morphAttributes.position) { rest.push(m); continue; } if (!m.layers.test(rc.layers)) continue; if (!ask(m, out)) rest.push(m); }
    if (rest.length) plain(rest, false, out); return out.sort((p, q) => p.distance - q.distance); };
  return rc;
}
