// people_pack.mjs - the people files as the game loads them: shapes packed with EXT_meshopt_compression, pictures as WebP.
//
//   node tools/people_pack.mjs IN.glb OUT.glb             pack
//   node tools/people_pack.mjs --unpack IN.glb OUT.glb    plain shapes again (the pictures stay WebP), for the tools that edit these files: people_skinfit.py, people_lodhair.py,
//                                                         people_drop.mjs, people_rehair.mjs. Pack the result again when they are done
//
// It needs two npm packages the game does not ship. Install them in any folder and run it from there:  npm i meshoptimizer sharp
//
// The names, nodes, materials, clips and the types of the numbers stay as they were. What changes:
//   - positions and the seated and face shapes are put on a grid of 2^-14 m (0.06 mm) and 2^-15 m; float texture coordinates on 2^-14. Everything else is kept bit for bit;
//   - the corners and triangles of opaque parts are renumbered into the order that packs best. Hair, brows, lashes, eyes and everything cut out or blended keep theirs: it is drawn in it;
//   - each attribute gets a buffer view of its own (the made people's were interleaved);
//   - pictures become WebP (cut-outs quality 80 with their alpha kept exactly, colour under it included; the rest 82), unless that saves under 5 %.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readGlb } from '../js/sim/skincheck.mjs';

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
export const GRID = { POSITION: 14, _SEAT: 14, SHAPE_POSITION: 15, TEXCOORD_0: 14 };   // the steps kept, as powers of two (metres; for texture coordinates, of the picture)
export const FAR = 64;   // numbers that reach further are kept as they are: 24 bits do not hold the grid out there (one beard has texture coordinates in the millions)
const ORDERED = /alpha|hair|lash|brow|eye/i, need = createRequire(process.cwd() + '/');

function glb(j, parts, size) {
  size += (4 - size % 4) % 4; j.buffers[0].byteLength = size; let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const out = Buffer.alloc(28 + js.length + size); out.write('glTF', 0, 'latin1'); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(js.length, 12); out.write('JSON', 16, 'latin1'); js.copy(out, 20);
  out.writeUInt32LE(size, 20 + js.length); out.write('BIN\0', 24 + js.length, 'latin1'); for (const [o, d] of parts) out.set(d, 28 + js.length + o); return out;
}

/** every accessor a primitive reads */
const readBy = (p) => [...Object.values(p.attributes), p.indices, ...(p.targets || []).flatMap((t) => Object.values(t))];

export async function pack(file) {
  const { MeshoptEncoder: E } = await import(pathToFileURL(need.resolve('meshoptimizer')).href), sharp = need('sharp'); await E.ready;
  const { json: j, bin } = readGlb(file), views = j.bufferViews, out = [], parts = []; let size = 0, plain = 0;
  if ((j.extensionsUsed || []).includes('EXT_meshopt_compression')) throw new Error(file + ' is packed already');
  const start = (v, o) => (views[v].byteOffset || 0) + (o || 0), put = (d) => { size += (4 - size % 4) % 4; parts.push([size, d]); size += d.length; return size - d.length; };
  const role = new Map(), users = new Map(), prims = j.meshes.flatMap((m) => m.primitives);
  for (const p of prims) { for (const a of new Set(readBy(p))) users.set(a, (users.get(a) || 0) + 1); role.set(p.indices, 'INDEX'); for (const [k, a] of Object.entries(p.attributes)) role.set(a, k); for (const t of p.targets || []) for (const [k, a] of Object.entries(t)) role.set(a, 'SHAPE_' + k); }

  // the new order, where one opaque primitive owns its corners: accessor -> new number of each corner, index accessor -> its new bytes
  const moved = new Map(), order = new Map();
  for (const p of prims) {
    const mat = j.materials[p.material] || {}, I = j.accessors[p.indices]; if ((mat.alphaMode || 'OPAQUE') !== 'OPAQUE' || ORDERED.test(mat.name || '') || readBy(p).some((a) => users.get(a) > 1)) continue;
    const n = j.accessors[p.attributes.POSITION].count, o = start(I.bufferView, I.byteOffset), ix = new Uint32Array(I.count), wide = SIZE[I.componentType]; for (let k = 0; k < I.count; k++) ix[k] = bin.readUIntLE(o + k * wide, wide);
    const [remap, used] = E.reorderMesh(ix, true, true), to = new Uint32Array(n); let next = used; for (let v = 0; v < n; v++) to[v] = v < remap.length && remap[v] !== 0xffffffff ? remap[v] : next++;   // (corners no triangle uses go to the end)
    if (next !== n) throw new Error(`${mat.name}: ${n} corners became ${next}`);
    for (const a of readBy(p)) if (a !== p.indices) moved.set(a, to); order.set(p.indices, new Uint8Array((wide === 2 ? Uint16Array : Uint32Array).from(ix).buffer));
  }

  const add = (d, count, stride, mode, step) => {
    let filter, src = d; const f = step ? new Float32Array(d.slice().buffer) : [], reach = f.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    if (step && reach <= FAR) { for (let k = 0; k < f.length; k++) f[k] = Math.round(f[k] * 2 ** step) / 2 ** step;
      const e = Math.max(0, Math.floor(Math.log2(Math.max(reach, 1e-9))) + 1); src = E.encodeFilterExp(f, count, stride, Math.min(24, e + 1 + step), 'SharedComponent'); filter = 'EXPONENTIAL'; }   // (these bits keep the grid exactly)
    const enc = mode === 'ATTRIBUTES' ? E.encodeVertexBufferLevel(new Uint8Array(src.buffer, src.byteOffset, src.byteLength), count, stride, 3, 1) : E.encodeGltfBuffer(src, count, stride, mode);
    plain += (4 - plain % 4) % 4; out.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: put(enc), byteLength: enc.length, byteStride: stride, mode, count, ...(filter ? { filter } : {}) } } }); plain += count * stride; return out.length - 1;
  };
  /** an accessor's numbers by themselves, each element padded to four bytes, in the new order if there is one */
  const alone = (view, offset, count, a, to) => { const sz = SIZE[a.componentType] * NC[a.type], st = views[view].byteStride || sz, pad = Math.ceil(sz / 4) * 4, o = start(view, offset), d = new Uint8Array(count * pad); for (let i = 0; i < count; i++) d.set(bin.subarray(o + i * st, o + i * st + sz), (to ? to[i] : i) * pad); return [d, pad]; };
  j.accessors.forEach((a, i) => {
    const r = role.get(i), to = moved.get(i), step = a.componentType === 5126 ? GRID[r] : 0;
    if (a.bufferView != null) {
      if (r === 'INDEX') { const wide = SIZE[a.componentType], o = start(a.bufferView, a.byteOffset); a.bufferView = add(order.get(i) || new Uint8Array(bin.subarray(o, o + a.count * wide)), a.count, wide, 'TRIANGLES'); out.at(-1).target = 34963; }
      else { const [d, st] = alone(a.bufferView, a.byteOffset, a.count, a, to); a.bufferView = add(d, a.count, st, 'ATTRIBUTES', step); if (r) { out.at(-1).byteStride = st; out.at(-1).target = 34962; } }
      delete a.byteOffset;
    }
    if (a.sparse) {   // (a face shape moves few corners: their numbers, which must go up, and their moves)
      const { count, indices: I, values: V } = a.sparse, wide = SIZE[I.componentType], o = start(I.bufferView, I.byteOffset); if (wide < 2) throw new Error('8-bit sparse indices are not handled');
      const at = Array.from({ length: count }, (_, k) => { const v = bin.readUIntLE(o + k * wide, wide); return [to ? to[v] : v, k]; }).sort((x, y) => x[0] - y[0]), place = new Uint32Array(count); at.forEach(([, k], q) => { place[k] = q; });
      const [d, st] = alone(V.bufferView, V.byteOffset, count, a, place); I.bufferView = add(new Uint8Array((wide === 2 ? Uint16Array : Uint32Array).from(at, (x) => x[0]).buffer), count, wide, 'INDICES'); V.bufferView = add(d, count, st, 'ATTRIBUTES', step); delete I.byteOffset; delete V.byteOffset;
    }
  });

  const used = new Set([...(j.extensionsUsed || []), 'EXT_meshopt_compression']), webp = new Set();
  const pictures = await Promise.all((j.images || []).map(async (im) => { const o = start(im.bufferView), d = bin.subarray(o, o + views[im.bufferView].byteLength); if (im.mimeType === 'image/webp') return [d, true];
    const w = await sharp(d).webp({ quality: im.mimeType === 'image/png' ? 80 : 82, alphaQuality: 100, exact: true, smartSubsample: true, effort: 5 }).toBuffer(); return w.length < d.length * 0.95 ? [w, true] : [d, false]; }));
  pictures.forEach(([d, is], i) => { out.push({ buffer: 0, byteOffset: put(d), byteLength: d.length }); j.images[i].bufferView = out.length - 1; if (is) { j.images[i].mimeType = 'image/webp'; webp.add(i); } });
  for (const t of j.textures || []) if (webp.has(t.source)) { t.extensions = { ...t.extensions, EXT_texture_webp: { source: t.source } }; delete t.source; used.add('EXT_texture_webp'); }
  j.extensionsUsed = [...used]; j.extensionsRequired = [...new Set([...(j.extensionsRequired || []), ...[...used].filter((e) => /^EXT_/.test(e))])]; j.bufferViews = out; j.buffers = [{ byteLength: 0 }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  return glb(j, parts, size);
}

/** readGlb has unpacked it: write that down */
export function unpack(file) { const { json: j, bin } = readGlb(file); return glb(j, [[0, bin]], bin.length); }

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const un = process.argv.includes('--unpack'), [IN, OUT] = process.argv.slice(2).filter((a) => !a.startsWith('--')); if (!OUT) { console.error('usage: node people_pack.mjs [--unpack] IN.glb OUT.glb'); process.exit(2); }
  const n = readFileSync(IN).length, d = un ? unpack(IN) : await pack(IN); writeFileSync(OUT, d); console.log(`${IN.split('/').pop()}: ${(n / 1e6).toFixed(2)} -> ${(d.length / 1e6).toFixed(2)} MB`);
}
