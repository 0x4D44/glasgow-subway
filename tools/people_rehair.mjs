// New hair for children of the older cast, on the heads they have: takes the hair they came with out of models/people.glb and models/people_lod.glb and puts in what
// tools/people_glasgow/children.py grew for them. Everybody else is copied byte for byte.
//
//   node tools/people_rehair.mjs --dump DIR [--dir models]                                       their skin and clothes, for children.py
//   node tools/people_rehair.mjs --src DIR --deps <dir> [--dir models] [--out models]            the hair in DIR into both files (--deps as in people_clachan.mjs)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { drop, readGlb, glb } from './people_drop.mjs';
import { use, thinHair, hairTint } from './people_thin.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const HERE = resolve(new URL('.', import.meta.url).pathname), DIR = resolve(arg('--dir', join(HERE, '..', 'models'))), OUT = resolve(arg('--out', DIR)), DUMP = arg('--dump'), SRC = arg('--src'), DEPS = arg('--deps');
export const CHILDREN = ['girl_small', 'girl_school_kilt'];
/** triangles of hair, and the side of its picture: near and far */
const SIZE = { 'people.glb': [12000, 768], 'people_lod.glb': [1800, 384] };
/** a hair bone -> the bone of this cast that carries it (as people_clachan.mjs does it): long hair hangs on the neck and back, all else (tails, bunches, a lock by the face) from the head */
const HANG = (b) => (/^hair_(l|r|back)_0[34]$/.test(b) ? 'spine_03' : /^hair_(l|r|back)_02$/.test(b) ? 'neck_01' : 'head');
if (!DUMP && !(SRC && DEPS)) { console.error('usage: node tools/people_rehair.mjs --dump DIR | --src DIR --deps DIR'); process.exit(2); }

const KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(j, bin, i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], K = KIND[a.componentType], w = WIDE[a.type], n = K.BYTES_PER_ELEMENT, step = v.byteStride || n * w, o = new K(a.count * w), d = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0));
  const g = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]; for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) o[k * w + c] = d[g](k * step + c * n, true); return o;
}
const meshOf = (j, id) => { const r = j.nodes.find((n) => n.name === 'person_' + id), n = r.children.map((i) => j.nodes[i]).find((x) => x.mesh != null); for (const x of [r, n]) if (x.matrix || x.translation || x.rotation || x.scale) throw new Error(id + ' stands on a moved node: teach this tool first'); return { node: n, mesh: j.meshes[n.mesh] }; };
const nameOf = (j, p) => j.materials[p.material].name;

if (DUMP) {
  mkdirSync(DUMP, { recursive: true }); const { j, bin } = readGlb(join(DIR, 'people.glb'));
  for (const id of CHILDREN) writeFileSync(join(DUMP, id + '.json'), JSON.stringify({ parts: meshOf(j, id).mesh.primitives.map((p) => ({ name: nameOf(j, p), v: [...read(j, bin, p.attributes.POSITION)], f: [...read(j, bin, p.indices)] })) }));
  process.exit(0);
}
const req = createRequire(join(resolve(DEPS), 'x.js')), dep = (n) => import(pathToFileURL(req.resolve(n)).href), { MeshoptSimplifier } = await dep('meshoptimizer'), sharp = (await dep('sharp')).default;
await MeshoptSimplifier.ready; use(MeshoptSimplifier);

for (const [file, [tris, side]] of Object.entries(SIZE)) {
  const { j, bin, size } = readGlb(join(DIR, file)), more = [bin]; let at = bin.length; const pictures = new Map();
  const view = (a, target) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = -at & 3; if (pad) { more.push(Buffer.alloc(pad)); at += pad; } j.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...(target ? { target } : {}) }); more.push(b); at += b.length; return j.bufferViews.length - 1; };
  const acc = (a, type, o = {}) => { j.accessors.push({ bufferView: view(a, type === 'SCALAR' ? 34963 : 34962), componentType: +Object.keys(KIND).find((k) => a instanceof KIND[k]), count: a.length / WIDE[type], type, ...o }); return j.accessors.length - 1; };
  for (const id of CHILDREN) {
    const { node, mesh } = meshOf(j, id), info = JSON.parse(readFileSync(join(SRC, id + '.hair.json'), 'utf8')), raw = readFileSync(join(SRC, id + '.hair.bin')), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), bone = new Map(j.skins[node.skin].joints.map((n, i) => [j.nodes[n].name.replace(/_\d+$/, (x) => (/^(head|neck_01|spine_03)_\d+$/.test(j.nodes[n].name) ? '' : x)), i]));
    const was = mesh.primitives.filter((p) => /^alpha_hair/.test(nameOf(j, p))), total = info.parts.reduce((s, p) => s + p.tris, 0); if (!was.length) throw new Error(id + ' has no hair to take out');
    mesh.primitives = mesh.primitives.filter((p) => !was.includes(p)); let n = 0;
    for (const p of info.parts) {
      const f = (k, w) => new Float32Array(buf, p.at[k], p.verts * w), W0 = f('w', p.joints.length), J = new Uint8Array(p.verts * 4), W = new Uint8Array(p.verts * 4), to = p.joints.map((b) => { const i = bone.get(HANG(b)); if (i == null) throw new Error('no bone for ' + b); return i; });
      for (let i = 0; i < p.verts; i++) { const m = new Map(); to.forEach((b, k) => { const w = W0[i * to.length + k]; if (w > 0) m.set(b, (m.get(b) || 0) + w); }); const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0); let left = 255; top.forEach(([b, w], k) => { const q = Math.round(w / s * 255); J[i * 4 + k] = b; W[i * 4 + k] = q; left -= q; }); W[i * 4] += left; }
      const q = thinHair({ P: f('v', 3), N: f('n', 3), UV: f('uv', 2), J, W, I: new Uint32Array(buf, p.at.f, p.tris * 3), D: {} }, Math.max(120, Math.round(tris * p.tris / total)));
      if (!pictures.has(p.picture)) { j.images.push({ name: 'child_hair', mimeType: 'image/png', bufferView: view(await sharp(p.picture).resize(side, side, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer()) }); j.textures.push({ source: j.images.length - 1, sampler: 0 }); pictures.set(p.picture, j.textures.length - 1); }
      j.materials.push({ name: `alpha_hair_${p.name.replace(/^hair_/, '')}_${id}`, alphaMode: 'MASK', alphaCutoff: 0.4, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: hairTint(p.factor), baseColorTexture: { index: pictures.get(p.picture) }, metallicFactor: 0, roughnessFactor: 0.8 } });
      const lo = [0, 1, 2].map((c) => q.P.reduce((m, x, i) => (i % 3 === c ? Math.min(m, x) : m), Infinity)), hi = [0, 1, 2].map((c) => q.P.reduce((m, x, i) => (i % 3 === c ? Math.max(m, x) : m), -Infinity));
      mesh.primitives.push({ attributes: { POSITION: acc(q.P, 'VEC3', { min: lo, max: hi }), NORMAL: acc(Float32Array.from(q.N), 'VEC3'), TEXCOORD_0: acc(q.UV, 'VEC2'), JOINTS_0: acc(q.J, 'VEC4'), WEIGHTS_0: acc(q.W, 'VEC4', { normalized: true }) }, indices: acc(q.P.length / 3 < 65536 ? Uint16Array.from(q.I) : q.I, 'SCALAR'), material: j.materials.length - 1 }); n += q.I.length / 3;
    }
    console.log(`${file}: ${id} ${was.map((p) => j.accessors[p.indices].count / 3).join(' + ')} triangles of hair -> ${n} (${info.style})`);
  }
  const out = glb(j, drop(j, Buffer.concat(more), [])); writeFileSync(join(OUT, file), out); console.log(`${file}: ${(size / 1e6).toFixed(1)} -> ${(out.length / 1e6).toFixed(1)} MB`);
}
