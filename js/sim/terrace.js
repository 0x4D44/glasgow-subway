/* What stands on a Glasgow square on a dry day: a cafe's tables under parasols behind canvas windbreaks, and a fruit and flower stall under a striped awning. The wide paving round the entrances was bare
   ("empty", "very few people", most rounds to r159). Each is one mesh with its colours on its vertices: a draw call apiece, and one for its shadow. No downloads. */
const rnd = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function builder(THREE) {
  const P = [], N = [], C = [], col = new THREE.Color(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  /** a piece: geometry, colour (or a function of its own x, y, z giving one), and where it goes */
  const add = (g, colour, m = null) => { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal; if (m) nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i += 3) { const at = typeof colour === 'function' ? colour((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3) : colour; col.set(at);
      for (let k = i; k < i + 3; k++) { v.fromBufferAttribute(p, k); if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, k); if (m) v.applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(col.r, col.g, col.b); } } };
  const mesh = (name, rough = 0.72) => { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'mat_' + name, vertexColors: true, roughness: rough, side: THREE.DoubleSide })); o.name = 'street_' + name; return o; };
  const at = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
  const rod = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); add(new THREE.CylinderGeometry(r, r, l, 8), c, new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).setPosition(A.add(B).multiplyScalar(0.5))); };
  return { add, mesh, at, rod };
}
/** a sheet of cloth from a grid of points f(u, v), its colour by the strip it is in */
function cloth(THREE, f, nu, nv, stripe) {
  const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b + 1, a, b + 1, b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const q = g.toNonIndexed(); q.userData.stripe = stripe; return q;
}
const DARK = 0x23262a, WOOD = 0x7a5534, PALE = 0xd9d2c2;
/** a cafe's terrace, 6 x 4.4 m: three tables under two parasols, the windbreaks along its outer side (z < 0) and ends */
export function cafeTerrace(THREE, seed, trim = 0x1f5a45) {
  const R = rnd(seed), { add, mesh, at, rod } = builder(THREE), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const seats = [];   /* where one sits: x, z and yaw (a body of yaw 0 looks down -z) */
  for (const px of [-1.55, 1.55]) { const H = 2.35, rad = 1.5, n = 8, turn = R() * 0.7;   /* (each canopy: eight gores, sagging a little between the ribs, a valance round the edge) */
    rod([px, 0, 0], [px, H + 0.42, 0], 0.024, WOOD); add(new THREE.CylinderGeometry(0.26, 0.3, 0.09, 20), 0x4a4d50, at(px, 0.045, 0)); add(new THREE.SphereGeometry(0.04, 10, 8), WOOD, at(px, H + 0.45, 0));
    for (let k = 0; k < n; k++) { const a0 = turn + k / n * 6.2832, a1 = turn + (k + 1) / n * 6.2832, c = k % 2 ? 0xe9e2d0 : trim;
      const edge = (u, r) => { const x = (1 - u) * Math.cos(a0) + u * Math.cos(a1), z = (1 - u) * Math.sin(a0) + u * Math.sin(a1); return [px + x * r, z * r]; };
      add(cloth(THREE, (u, v) => { const [x, z] = edge(u, 0.03 + (rad - 0.03) * v), sag = 0.05 * Math.sin(Math.PI * u) * v; return [x, H + 0.42 - 0.45 * v - sag - 0.04 * Math.sin(Math.PI * v), z]; }, 6, 5), c);
      add(cloth(THREE, (u, v) => { const [x, z] = edge(u, rad), sag = 0.05 * Math.sin(Math.PI * u); return [x, H - 0.03 - sag - v * (0.13 + 0.025 * Math.abs(Math.sin(u * 9.42))), z]; }, 9, 1), c);
      rod([px, H - 0.2, 0], [px + Math.cos(a0) * rad * 0.62, H + 0.12, Math.sin(a0) * rad * 0.62], 0.008, WOOD); } }
  const chair = (x, z, yaw) => { const M = at(x, 0, z, yaw), put = (g, c, X, Y, Z, rx = 0, rz = 0) => add(g, c, M.clone().multiply(at(X, Y, Z, 0, rx, rz))), S = 0.19;
    for (const sx of [-1, 1]) { put(new THREE.CylinderGeometry(0.011, 0.011, 0.46, 6), DARK, sx * S, 0.23, -S, 0.1); put(new THREE.CylinderGeometry(0.011, 0.011, 0.88, 6), DARK, sx * S, 0.43, S + 0.02, 0.1); }
    for (let i = 0; i < 5; i++) put(B(0.4, 0.016, 0.066), trim, 0, 0.455, -0.17 + i * 0.082); for (let i = 0; i < 3; i++) put(B(0.4, 0.055, 0.014), trim, 0, 0.62 + i * 0.09, S + 0.035 + i * 0.009, 0.1); };
  for (const [tx, tz] of [[-1.75, 0.35], [0.1, -0.55], [1.85, 0.4]]) { add(new THREE.CylinderGeometry(0.36, 0.36, 0.022, 28), 0x9a968e, at(tx, 0.735, tz)); add(new THREE.CylinderGeometry(0.363, 0.363, 0.012, 28), 0x5a5c5e, at(tx, 0.722, tz)); rod([tx, 0, tz], [tx, 0.72, tz], 0.026, DARK); add(new THREE.CylinderGeometry(0.2, 0.22, 0.025, 20), DARK, at(tx, 0.0125, tz));
    const a = R() * 6.28, n = 2 + (R() < 0.6 ? 1 : 0); for (let k = 0; k < n; k++) { const b = a + k / n * 6.2832 + (R() - 0.5) * 0.4, r = 0.62 + R() * 0.12; const w = b + (R() - 0.5) * 0.3; chair(tx + Math.sin(b) * r, tz + Math.cos(b) * r, w); seats.push([tx + Math.sin(b) * (r + 0.03), tz + Math.cos(b) * (r + 0.03), w]); }
    for (let k = 0; k < 2; k++) { const b = R() * 6.28, x = tx + 0.2 * Math.cos(b), z = tz + 0.2 * Math.sin(b); add(new THREE.CylinderGeometry(0.07, 0.05, 0.012, 16), 0xf2efe8, at(x, 0.752, z)); add(new THREE.CylinderGeometry(0.04, 0.026, 0.06, 14), 0xf2efe8, at(x, 0.785, z)); add(new THREE.CylinderGeometry(0.035, 0.035, 0.002, 14), 0x3b2416, at(x, 0.816, z)); }
    add(B(0.1, 0.15, 0.004), 0x2a2f2c, at(tx + 0.05, 0.822, tz - 0.08, a, -0.2)); add(new THREE.CylinderGeometry(0.03, 0.026, 0.09, 12), 0xb4642e, at(tx - 0.12, 0.79, tz + 0.04)); for (let k = 0; k < 7; k++) add(new THREE.IcosahedronGeometry(0.022, 0), k % 3 ? 0x3f6b34 : 0xe0c040, at(tx - 0.12 + (R() - 0.5) * 0.06, 0.85 + R() * 0.05, tz + 0.04 + (R() - 0.5) * 0.06)); }
  /* the windbreaks: canvas laced between steel posts on round feet */
  const posts = [[-3, 1.6], [-3, -1.9], [-1, -1.9], [1, -1.9], [3, -1.9], [3, 1.6]]; for (const [x, z] of posts) { rod([x, 0, z], [x, 1.02, z], 0.021, 0xaeb2b4); add(new THREE.CylinderGeometry(0.17, 0.19, 0.035, 20), 0x6e7274, at(x, 0.018, z)); add(new THREE.SphereGeometry(0.03, 10, 8), 0xaeb2b4, at(x, 1.03, z)); }
  posts.slice(1).forEach(([x1, z1], i) => { const [x0, z0] = posts[i], dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; rod([x0, 0.97, z0], [x1, 0.97, z1], 0.012, 0xaeb2b4); rod([x0, 0.17, z0], [x1, 0.17, z1], 0.012, 0xaeb2b4);
    add(cloth(THREE, (u, v) => { const t = 0.03 + 0.94 * u, b = 0.035 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) + 0.006 * Math.sin(u * 40); return [x0 + dx * t + nx * b, 0.95 - 0.76 * v, z0 + dz * t + nz * b]; }, 18, 8), (x, y) => { const v = Math.floor((0.95 - y) / 0.095 + 0.02); return v < 1 || v > 6 ? 0xe9e2d0 : trim; }); });   /* (by the row a triangle is in: by its own height the stripe had a saw's edge) */
  const o = mesh('terrace'); o.userData.seats = seats; return o;
}
/** a trader's stall, 3 x 1.7 m, served from the back (z > 0): boxes of fruit and greens on a raked bench, buckets of flowers before it, a striped awning over all */
export function fruitStall(THREE, seed, stripe = 0xa8322a) {
  const R = rnd(seed), { add, mesh, at, rod } = builder(THREE), B = (x, y, z) => new THREE.BoxGeometry(x, y, z), L = 1.5;
  for (const x of [-L, L]) { rod([x, 0, 0.75], [x, 2.55, 0.75], 0.022, 0x9ea2a4); rod([x, 0, -0.8], [x, 2.12, -0.8], 0.022, 0x9ea2a4); rod([x, 2.55, 0.75], [x, 2.08, -1.15], 0.016, 0x9ea2a4); } for (const [y, z] of [[2.55, 0.75], [2.12, -0.8], [2.08, -1.15]]) rod([-L, y, z], [L, y, z], 0.016, 0x9ea2a4);
  const band = (x) => (Math.floor((x + L + 0.06) / 0.26) % 2 ?   /* (four columns of the sheet to a stripe) */ 0xece6d8 : stripe), sheet = (f, nv) => cloth(THREE, f, 48, nv);
  add(sheet((u, v) => { const x = (u * 2 - 1) * (L + 0.06), s = 0.02 * Math.sin(Math.PI * v) * (1 + 0.5 * Math.cos(u * 12.6)); return [x, 2.58 - 0.47 * v - s, 0.78 - 1.96 * v]; }, 6), band); add(sheet((u, v) => [(u * 2 - 1) * (L + 0.06), 2.11 - v * (0.17 + 0.03 * Math.abs(Math.sin(u * 37.7))), -1.185 - 0.012 * v], 1), band);
  /* the bench, a green cloth down its front, and the boxes on it */
  add(B(2 * L - 0.1, 0.03, 1.05), WOOD, at(0, 0.78, -0.15, 0, -0.16)); add(sheet((u, v) => [(u * 2 - 1) * (L - 0.06), 0.72 - 0.66 * v, -0.69 - 0.02 * Math.sin(u * 55) * v], 4), 0x24503a);
  const FRUIT = [[0xc23a26, 0.036], [0xe07a1c, 0.038], [0x7fa23a, 0.036], [0xe6c63c, 0.034], [0x5c2f56, 0.022], [0x9c1f2c, 0.018], [0x4e7d35, 0.055], [0xd9a45a, 0.034], [0xb9c65a, 0.034], [0xd86a4a, 0.036]];
  for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { const x = -1.22 + k * 0.488, z = -0.42 + r * 0.5, y = 0.79 + 0.16 * (z + 0.15) + 0.02, M = at(x, y, z, 0, -0.16), [c, s] = FRUIT[Math.floor(R() * FRUIT.length)], put = (g, q, X, Y, Z, ry = 0) => add(g, q, M.clone().multiply(at(X, Y, Z, ry)));
    for (const [X, Z, w, d] of [[-0.215, 0, 0.012, 0.44], [0.215, 0, 0.012, 0.44], [0, -0.215, 0.43, 0.012], [0, 0.215, 0.43, 0.012]]) for (const Y of [0.035, 0.1]) put(B(w, 0.052, d), 0xc39a62, X, Y, Z); put(B(0.42, 0.06, 0.42), new THREE.Color(c).multiplyScalar(0.35).getHex(), 0, 0.045, 0);
    const n = Math.min(40, Math.round(0.15 / (s * s * 3.2))); for (let i = 0; i < n; i++) { const q = new THREE.Color(c).multiplyScalar(0.75 + 0.45 * R()).getHex(); put(s > 0.05 ? new THREE.IcosahedronGeometry(s, 1) : new THREE.SphereGeometry(s, 7, 5), q, (R() - 0.5) * (0.4 - 2 * s), 0.085 + s * 0.6 * R(), (R() - 0.5) * (0.4 - 2 * s), R() * 6); }
    if (R() < 0.8) { put(B(0.13, 0.085, 0.004), 0xf4f1e6, 0.08, 0.2, 0.19); put(B(0.09, 0.03, 0.006), 0x1c1c1c, 0.08, 0.205, 0.188); } }
  /* flowers: buckets along the front, each a bunch of one colour in its leaves */
  const BLOOM = [0xd8394a, 0xf0c22e, 0xe98bb0, 0xf3efe6, 0x8a4fa8, 0xef7f2a, 0xc9285e];
  for (let k = 0; k < 9; k++) { const x = -1.36 + k * 0.34 + (R() - 0.5) * 0.04, z = -1.02 - (k % 2) * 0.24, c = BLOOM[Math.floor(R() * BLOOM.length)]; add(new THREE.CylinderGeometry(0.125, 0.095, 0.28, 16, 1, true), 0x33383b, at(x, 0.14, z)); add(new THREE.CylinderGeometry(0.115, 0.115, 0.01, 14), 0x1d2a18, at(x, 0.25, z));
    for (let i = 0; i < 16; i++) { const a = R() * 6.28, r = 0.16 * Math.sqrt(R()), y = 0.44 + 0.1 * R() - r * 0.5, X = x + r * Math.cos(a), Z = z + r * Math.sin(a); rod([x + r * 0.4 * Math.cos(a), 0.25, z + r * 0.4 * Math.sin(a)], [X, y, Z], 0.004, 0x3c6a2e); add(new THREE.IcosahedronGeometry(0.026 + 0.014 * R(), 0), new THREE.Color(c).multiplyScalar(0.8 + 0.35 * R()).getHex(), at(X, y, Z, R() * 6, R())); if (i % 2) add(new THREE.PlaneGeometry(0.05, 0.13), 0x456f33, at(X, y - 0.09, Z, R() * 6, 0.5)); } }
  /* spare boxes behind, and the trader's scales */
  for (let i = 0; i < 4; i++) add(B(0.45, 0.17, 0.42), i % 2 ? 0xb88d57 : 0xa37a49, at(-1.15 + (i > 2 ? 0.5 : 0), 0.085 + (i % 3) * 0.175, 0.95, (R() - 0.5) * 0.15)); add(B(0.26, 0.12, 0.24), 0xd8d8d4, at(1.2, 0.93, 0.34)); add(new THREE.CylinderGeometry(0.13, 0.1, 0.03, 18), 0xb9bdbf, at(1.2, 1.01, 0.34));
  const o = mesh('stall', 0.8); o.userData.trader = [0.25, 0.72, 0]; return o;
}
/** where they can go: a level circle off the road and clear of everything, between r0 and r1 from the middle and spread round it. quick(x, z) is asked of every place, sure(x, z), the dear one, only of the best in turn. near0: the nearest to there instead.
 *  Returns [x, z] or null */
export function placeOn(centre, quick, sure, taken, r0 = 11, r1 = 27, near0 = null) {
  const L = []; for (let k = 0; k < 72; k++) for (let r = r0; r <= r1; r += 1) { const a = k / 72 * 6.2832, x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r, near = Math.min(...taken.map((q) => Math.hypot(q[0] - x, q[1] - z)), 30); if (near >= 7.5 && quick(x, z)) L.push([x, z, near0 ? -Math.hypot(x - near0[0], z - near0[1]) : Math.min(near, 20) - Math.abs(r - 16) * 0.6]); }
  L.sort((p, q) => q[2] - p[2]); for (const q of L.slice(0, 150)) if (sure(q[0], q[1])) return q.slice(0, 2); return null;
}
