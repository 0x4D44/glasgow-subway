// Better heads for models/people_lod.glb. The simplification left a far person some 375 triangles from the chin to the crown, and it took no account of where the picture lies: eyes ran, mouths smeared. Here each
// far head is made again from the full model's (people.glb), thinned to HEAD triangles with the picture's place counted in, and set on the far body, which stays as it is; at the foot of the neck the two overlap. The skin round the eyes and the lips are kept whole:
// they are thinner than what the thinning may move.
// The far skins shared 27 pictures without the full ones' roots of the hair, lash lines, nostrils and lips: each person gets a picture of their own, 512 across, the full model's where the head is and the old one
// elsewhere (the full pictures are blacked out under the clothes, and the far bodies show a little there).
// The game shows the far models to everybody until people.glb, its last file, is in, so they are seen close to.
//
//   node tools/people_lodheads.mjs [--dry]       (from a folder with the npm packages meshoptimizer and sharp in it; both files stay packed; run again it finds nothing to do)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { glb } from './people_drop.mjs';

const need = createRequire(process.cwd() + '/'), sharp = need('sharp'), HEAD = 2400, PX = 512, UV = 1, EXT = 'EXT_meshopt_compression', DIR = join(resolve(new URL('.', import.meta.url).pathname), '..', 'models');
const { MeshoptDecoder: D, MeshoptEncoder: E, MeshoptSimplifier: S } = await import(pathToFileURL(need.resolve('meshoptimizer')).href); await Promise.all([D.ready, E.ready, S.ready]);
const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, bare = (s) => s.replace(/_\d+$/, '');
const read = (f) => { const b = readFileSync(join(DIR, f)), n = b.readUInt32LE(12); return { j: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n)), size: b.length }; };
/** an accessor's numbers, tightly packed */
function nums({ j, bin }, a) {
  const A = j.accessors[a], x = j.bufferViews[A.bufferView].extensions[EXT], raw = new Uint8Array(x.count * x.byteStride), T = TYPE[A.componentType], nc = NC[A.type]; if (A.byteOffset) throw new Error('an accessor inside a view');
  D.decodeGltfBuffer(raw, x.count, x.byteStride, bin.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength), x.mode, x.filter); const all = new T(raw.buffer), st = x.byteStride / T.BYTES_PER_ELEMENT, out = new T(A.count * nc); for (let i = 0; i < A.count; i++) for (let c = 0; c < nc; c++) out[i * nc + c] = all[i * st + c]; return out;
}
/** a material's picture: its bytes */
const picture = ({ j, bin }, m) => { const t = j.textures[j.materials[m].pbrMetallicRoughness.baseColorTexture.index], v = j.bufferViews[j.images[t.source ?? t.extensions.EXT_texture_webp.source].bufferView]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };
/** 1 where the picture lies on the triangles I, fading to 0 over some 5 pixels outside them */
async function cover(I, uv) {
  const m = Buffer.alloc(PX * PX), k = PX / (uv instanceof Uint16Array ? 65535 : 1); for (let t = 0; t < I.length; t += 3) { const q = [0, 1, 2].map((e) => [uv[I[t + e] * 2] * k - 0.5, uv[I[t + e] * 2 + 1] * k - 0.5]), [a, b, c] = q, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(PX - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(PX - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) { const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den; if (u > -0.05 && v > -0.05 && u + v < 1.05) m[y * PX + x] = 255; } }
  let d = m; for (let e = 0; e < 5; e++) { const o = Buffer.from(d); for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { let w = d[y * PX + x]; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + p, Y = y + q; if (X >= 0 && Y >= 0 && X < PX && Y < PX) w = Math.max(w, d[Y * PX + X] - (e < 2 ? 0 : 75)); } o[y * PX + x] = w; } d = o; } return d;
}
/** a person's skin: { p, a: { name: numbers }, I, head: the corners that hang from the head } */
function skin(g, name) {
  const root = g.j.nodes.findIndex((n) => n.name === name), got = []; if (root < 0) return null;
  const walk = (i) => { const n = g.j.nodes[i]; if (n.mesh != null && n.skin != null) for (const p of g.j.meshes[n.mesh].primitives) if (/^skin_/.test(g.j.materials[p.material].name)) got.push([p, g.j.skins[n.skin].joints.map((k) => bare(g.j.nodes[k].name))]); (n.children || []).forEach(walk); }; walk(root);
  if (got.length !== 1) return null; const [p, bones] = got[0], a = Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, nums(g, v)])), h = bones.map((b) => /^(head|neck)$/.test(b)), n = a.POSITION.length / 3, head = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let w = 0; for (let c = 0; c < 4; c++) if (h[a.JOINTS_0[i * 4 + c]]) w += a.WEIGHTS_0[i * 4 + c]; head[i] = w > 127; } return { p, a, I: Uint32Array.from(nums(g, p.indices)), head, bones: bones.join() };
}
/** the corners of a person's eyeballs */
function eyes(g, name) {
  const root = g.j.nodes.findIndex((n) => n.name === name), pts = []; const walk = (i) => { const n = g.j.nodes[i]; if (n.mesh != null) for (const p of g.j.meshes[n.mesh].primitives) if (/^eye_/.test(g.j.materials[p.material].name)) { const E = nums(g, p.attributes.POSITION); for (let k = 0; k < E.length; k += 3) pts.push([E[k], E[k + 1], E[k + 2]]); } (n.children || []).forEach(walk); }; walk(root); return pts;
}
/** 1 for the corners of the lids and the skin just round them: those that lie close on an eyeball */
function lids(pts, P) {
  const lock = new Uint8Array(P.length / 3); if (!pts.length) return lock;
  const mid = pts.reduce((m, p) => m + p[0], 0) / pts.length; for (const side of [pts.filter((p) => p[0] < mid), pts.filter((p) => p[0] >= mid)]) { if (side.length < 4) continue; const c = [0, 1, 2].map((k) => (Math.min(...side.map((p) => p[k])) + Math.max(...side.map((p) => p[k]))) / 2), R = (Math.max(...side.map((p) => p[1])) - Math.min(...side.map((p) => p[1]))) / 2;
    for (let i = 0; i < lock.length; i++) { const x = P[i * 3] - c[0], y = P[i * 3 + 1] - c[1], z = P[i * 3 + 2] - c[2], d = Math.hypot(x, y, z); if (d > R * 0.97 && d < R * 1.1) lock[i] = 1; } }
  return lock;
}
const faces = (s, keep) => { const o = []; for (let t = 0; t < s.I.length; t += 3) if (keep(s.head[s.I[t]] + s.head[s.I[t + 1]] + s.head[s.I[t + 2]])) o.push(s.I[t], s.I[t + 1], s.I[t + 2]); return Uint32Array.from(o); };

const full = read('people.glb'), lod = read('people_lod.glb'), J = lod.j, parts = [lod.bin.subarray(0, J.buffers[0].byteLength)]; let at = J.buffers[0].byteLength, raw = J.buffers[1].byteLength, done = 0, was = 0, now = 0;
const put = (b) => { const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } const o = at; parts.push(Buffer.from(b)); at += b.length; return o; };
for (const node of J.nodes.filter((n) => /^person_/.test(n.name || '') && !/_mesh$/.test(n.name))) {
  const L = skin(lod, node.name), F = skin(full, node.name); if (!L || !F) continue; const eF = eyes(full, node.name), eL = eyes(lod, node.name); if (!eF.length || !eL.length) { console.log(node.name + ': no eyes to go by, left alone'); continue; } const lock = lids(eF, F.a.POSITION);
  { const U = F.a.TEXCOORD_0, k = U instanceof Uint16Array ? 65535 : 1; for (let i = 0; i < lock.length; i++) { const u = U[i * 2] / k, v = U[i * 2 + 1] / k; if (u > 0.883 && u < 0.931 && v > 0.478 && v < 0.557) lock[i] = 1; } }   // (the lips: everybody's skin lies on the picture alike)
  const mid = (e, c) => (Math.min(...e.map((p) => p[c])) + Math.max(...e.map((p) => p[c]))) / 2, by = [0, 1, 2].map((c) => mid(eL, c) - mid(eF, c));   // (the far people stand up to a centimetre lower than the full ones: the new head goes where the old eyes, brows and hair are)
  const mine = faces(L, (n) => n === 3), old = mine.length / 3; if (old > HEAD * 0.8) continue; if (F.bones !== L.bones) { console.log(node.name + ': the bones are listed differently, left alone'); continue; }
  const keys = Object.keys(L.a); if (keys.some((k) => !F.a[k] || J.accessors[L.p.attributes[k]].componentType !== full.j.accessors[F.p.attributes[k]].componentType)) { console.log(`${node.name}: other attributes (${keys} / ${Object.keys(F.a)}), left alone`); continue; }
  const src = faces(F, (n) => n > 0), n = F.head.length, A = new Float32Array(n * 5); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) A[i * 5 + c] = F.a.NORMAL[i * 3 + c] / 127; for (let c = 0; c < 2; c++) A[i * 5 + 3 + c] = F.a.TEXCOORD_0[i * 2 + c] / (F.a.TEXCOORD_0 instanceof Uint16Array ? 65535 : 1); }
  const [thin, err] = S.simplifyWithAttributes(src, F.a.POSITION, 3, A, 5, [0.04, 0.04, 0.04, UV, UV], lock, HEAD * 3, 0.01, ['ErrorAbsolute']);
  /* the patch's open edge at the foot of the neck goes 2.5 mm in, under the far body's skin or its clothes */
  { const at = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(F.a.POSITION[i * 3 + c] * 1e4)).join(), e = new Map(); let lo = Infinity, hi = -Infinity; for (const i of thin) { const y = F.a.POSITION[i * 3 + 1]; lo = Math.min(lo, y); hi = Math.max(hi, y); if (!at.has(i)) at.set(i, key(i)); }
    for (let t = 0; t < thin.length; t += 3) for (let k = 0; k < 3; k++) { const a = at.get(thin[t + k]), b = at.get(thin[t + (k + 1) % 3]), q = a < b ? a + '|' + b : b + '|' + a; e.set(q, (e.get(q) || 0) + 1); }
    const rim = new Set(); for (const [q, n] of e) if (n === 1) q.split('|').forEach((x) => rim.add(x)); for (const [i, x] of at) if (rim.has(x) && F.a.POSITION[i * 3 + 1] < lo + 0.4 * (hi - lo)) for (let c = 0; c < 3; c++) F.a.POSITION[i * 3 + c] -= 0.0025 * F.a.NORMAL[i * 3 + c] / 127; }
  for (const i of new Set(thin)) for (let c = 0; c < 3; c++) F.a.POSITION[i * 3 + c] += by[c];
  /* the far body without its head, then the new head: corners renumbered in the order they are used */
  const body = faces(L, (n) => n < 3), from = [], id = new Map(), I = []; for (const [s, ix] of [[L, body], [F, thin]]) for (const i of ix) { const k = (s === F ? 1e7 : 0) + i; let q = id.get(k); if (q === undefined) { id.set(k, q = from.length); from.push([s, i]); } I.push(q); }
  const a = {}; for (const k of keys) { const nc = NC[J.accessors[L.p.attributes[k]].type], o = a[k] = new L.a[k].constructor(from.length * nc); from.forEach(([s, i], q) => { for (let c = 0; c < nc; c++) o[q * nc + c] = s.a[k][i * nc + c]; }); }
  const set = (acc, d, count, stride, mode, exp) => {
    const slot = J.accessors[acc].bufferView; if (J.accessors.filter((q) => q.bufferView === slot).length !== 1) throw new Error('a view with two things in it'); let x = d, filter; if (exp) { let m = 1e-9; for (const v of d) m = Math.max(m, Math.abs(v)); const e = Math.max(0, Math.floor(Math.log2(m)) + 1); x = E.encodeFilterExp(d, count, stride, Math.min(24, e + 15), 'SharedComponent'); filter = 'EXPONENTIAL'; }
    const u8 = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), enc = mode === 'ATTRIBUTES' ? E.encodeVertexBufferLevel(u8, count, stride, 3, 1) : E.encodeGltfBuffer(u8, count, stride, mode); raw += -raw & 3;
    J.bufferViews[slot] = { buffer: 1, byteOffset: raw, byteLength: count * stride, extensions: { [EXT]: { buffer: 0, byteOffset: put(enc), byteLength: enc.length, byteStride: stride, mode, count, ...(filter ? { filter } : {}) } }, ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }) }; raw += count * stride; J.accessors[acc].count = count;
  };
  for (const k of keys) { const acc = L.p.attributes[k], A = J.accessors[acc], nc = NC[A.type], bytes = a[k].BYTES_PER_ELEMENT * nc, st = Math.ceil(bytes / 4) * 4, per = st / a[k].BYTES_PER_ELEMENT; let d = a[k]; if (st !== bytes) { d = new a[k].constructor(from.length * per); for (let i = 0; i < from.length; i++) for (let c = 0; c < nc; c++) d[i * per + c] = a[k][i * nc + c]; }
    if (A.min) { A.min = A.min.map((_, c) => a[k].reduce((m, v, i) => (i % nc === c ? Math.min(m, v) : m), Infinity)); A.max = A.max.map((_, c) => a[k].reduce((m, v, i) => (i % nc === c ? Math.max(m, v) : m), -Infinity)); }
    set(acc, d, from.length, st, 'ATTRIBUTES', a[k] instanceof Float32Array); }
  if (J.accessors[L.p.indices].componentType !== 5123) throw new Error('indices not 16-bit'); set(L.p.indices, Uint16Array.from(I), I.length, 2, 'TRIANGLES');
  { const mat = structuredClone(J.materials[L.p.material]), base = await sharp(picture(lod, L.p.material)).resize(PX, PX).removeAlpha().raw().toBuffer(), face = await sharp(picture(full, F.p.material)).resize(PX, PX).removeAlpha().raw().toBuffer(), c = await cover(src, F.a.TEXCOORD_0);
    for (let i = 0; i < PX * PX; i++) for (let k = 0; k < 3; k++) base[i * 3 + k] += (face[i * 3 + k] - base[i * 3 + k]) * c[i] / 255; const d = await sharp(base, { raw: { width: PX, height: PX, channels: 3 } }).webp({ quality: 80, smartSubsample: true, effort: 5 }).toBuffer();
    J.bufferViews.push({ buffer: 0, byteOffset: put(d), byteLength: d.length }); J.images.push({ mimeType: 'image/webp', name: node.name.replace('person_', 'skinfar_'), bufferView: J.bufferViews.length - 1 }); const t = structuredClone(J.textures[mat.pbrMetallicRoughness.baseColorTexture.index]); delete t.source; delete t.name; t.extensions = { ...t.extensions, EXT_texture_webp: { source: J.images.length - 1 } }; J.textures.push(t);
    mat.pbrMetallicRoughness.baseColorTexture.index = J.textures.length - 1; J.materials.push(mat); L.p.material = J.materials.length - 1; }
  was += old; now += thin.length / 3; done++; if (process.argv.includes('-v')) console.log(`${node.name}: ${old} -> ${thin.length / 3} (of ${src.length / 3}, ${(err * 1000).toFixed(2)} mm, moved ${by.map((v) => (v * 1000).toFixed(1))} mm, ${lock.reduce((n, v) => n + v, 0)} corners kept at the eyes and lips)`);
}
J.buffers[0].byteLength = at; J.buffers[1].byteLength = raw; parts.push(Buffer.alloc(-at & 3)); const out = glb(J, Buffer.concat(parts));
console.log(`${done} heads, ${was} -> ${now} triangles; people_lod.glb ${(lod.size / 1e6).toFixed(2)} -> ${(out.length / 1e6).toFixed(2)} MB`); if (done && !process.argv.includes('--dry')) writeFileSync(join(DIR, 'people_lod.glb'), out);
