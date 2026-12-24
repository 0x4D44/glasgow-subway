// Takes people out of the cast: their nodes, skins, meshes, materials, pictures and buffers out of models/people.glb and models/people_lod.glb, and their rows out of models/people_meta.json.
// What stays is copied byte for byte, so nobody else changes. No packages needed.
//
//   node tools/people_drop.mjs adult_a,adult_b [--dir models] [--out models] [--dry]
//
// A person the clips are keyed on cannot go (every clip has one rig's nodes as its targets): the tool says so and stops.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const HERE = resolve(new URL('.', import.meta.url).pathname), DIR = resolve(arg('--dir', join(HERE, '..', 'models'))), OUT = resolve(arg('--out', DIR)), DRY = process.argv.includes('--dry');
const ids = (process.argv[2] || '').split(',').filter(Boolean);
const MAIN = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;   // (people_rehair.mjs uses drop() too)
if (MAIN && (!ids.length || ids[0].startsWith('--'))) { console.error('usage: node tools/people_drop.mjs id,id [--dir models] [--out models] [--dry]'); process.exit(2); }

/** the document without the people `gone`, and its binary chunk with only what is still used */
export function drop(j, bin, gone) {
  const root = new Map(j.scenes[0].nodes.map((i) => [j.nodes[i].name, i]));
  for (const g of gone) if (!root.has('person_' + g)) throw new Error(`nobody called ${g}`);
  const out = new Set(gone.map((g) => root.get('person_' + g)));
  j.scenes[0].nodes = j.scenes[0].nodes.filter((i) => !out.has(i));
  const live = { nodes: new Set(), meshes: new Set(), skins: new Set(), materials: new Set(), textures: new Set(), images: new Set(), samplers: new Set(), accessors: new Set(), bufferViews: new Set() };
  const walk = (i) => { if (live.nodes.has(i)) return; live.nodes.add(i); (j.nodes[i].children || []).forEach(walk); };
  j.scenes.forEach((s) => s.nodes.forEach(walk));
  for (const i of live.nodes) { const n = j.nodes[i]; if (n.mesh != null) live.meshes.add(n.mesh); if (n.skin != null) live.skins.add(n.skin); }
  for (const i of live.skins) { const s = j.skins[i]; if (s.inverseBindMatrices != null) live.accessors.add(s.inverseBindMatrices); for (const n of [...s.joints, s.skeleton ?? s.joints[0]]) if (!live.nodes.has(n)) throw new Error('a skin that stays uses a bone that goes'); }
  for (const i of live.meshes) for (const p of j.meshes[i].primitives) {
    for (const a of [...Object.values(p.attributes), ...(p.targets || []).flatMap((t) => Object.values(t)), ...(p.indices != null ? [p.indices] : [])]) live.accessors.add(a);
    if (p.material != null) live.materials.add(p.material);
  }
  for (const a of j.animations || []) {
    for (const c of a.channels) if (!live.nodes.has(c.target.node)) throw new Error(`the clip ${a.name} is keyed on somebody who goes`);
    for (const s of a.samplers) { live.accessors.add(s.input); live.accessors.add(s.output); }
  }
  // every {index: texture} of a material, wherever an extension keeps it
  const textures = (o, f) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') { if (/Texture$/.test(k) && v.index != null) f(v); textures(v, f); } };
  for (const i of live.materials) textures(j.materials[i], (t) => live.textures.add(t.index));
  for (const i of live.textures) { const t = j.textures[i]; live.images.add(t.source); if (t.sampler != null) live.samplers.add(t.sampler); if (t.extensions) throw new Error('a texture with an extension: teach this tool first'); }
  for (const i of live.accessors) { const a = j.accessors[i]; if (a.sparse) throw new Error('a sparse accessor: teach this tool first'); if (a.bufferView != null) live.bufferViews.add(a.bufferView); }
  for (const i of live.images) if (j.images[i].bufferView != null) live.bufferViews.add(j.images[i].bufferView);

  const to = {};
  for (const [k, set] of Object.entries(live)) { const list = [...set].sort((a, b) => a - b); to[k] = new Map(list.map((v, i) => [v, i])); if (j[k]) j[k] = list.map((i) => j[k][i]); }
  for (const s of j.scenes) s.nodes = s.nodes.map((i) => to.nodes.get(i));
  for (const n of j.nodes) { if (n.children) n.children = n.children.map((i) => to.nodes.get(i)); if (n.mesh != null) n.mesh = to.meshes.get(n.mesh); if (n.skin != null) n.skin = to.skins.get(n.skin); }
  for (const s of j.skins) { s.joints = s.joints.map((i) => to.nodes.get(i)); if (s.skeleton != null) s.skeleton = to.nodes.get(s.skeleton); if (s.inverseBindMatrices != null) s.inverseBindMatrices = to.accessors.get(s.inverseBindMatrices); }
  const re = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, to.accessors.get(v)]));
  for (const m of j.meshes) for (const p of m.primitives) { p.attributes = re(p.attributes); if (p.targets) p.targets = p.targets.map(re); if (p.indices != null) p.indices = to.accessors.get(p.indices); if (p.material != null) p.material = to.materials.get(p.material); }
  for (const a of j.animations || []) { for (const c of a.channels) c.target.node = to.nodes.get(c.target.node); for (const s of a.samplers) { s.input = to.accessors.get(s.input); s.output = to.accessors.get(s.output); } }
  for (const m of j.materials) textures(m, (t) => { t.index = to.textures.get(t.index); });
  for (const t of j.textures) { t.source = to.images.get(t.source); if (t.sampler != null) t.sampler = to.samplers.get(t.sampler); }
  for (const a of j.accessors) if (a.bufferView != null) a.bufferView = to.bufferViews.get(a.bufferView);
  for (const i of j.images) if (i.bufferView != null) i.bufferView = to.bufferViews.get(i.bufferView);
  const parts = []; let at = 0;
  for (const v of j.bufferViews) { const b = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); v.byteOffset = at; parts.push(b); at += b.length; const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } }
  j.buffers = [{ byteLength: at }];
  return Buffer.concat(parts);
}

export function readGlb(file) { const b = readFileSync(file), n = b.readUInt32LE(12); if (b.toString('utf8', 20, 20 + n).includes('EXT_meshopt_compression')) throw new Error(file + ' is packed: tools/people_pack.mjs --unpack it first, and pack it again after'); return { j: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n)), size: b.length }; }
export function glb(j, bin) {
  let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc(-s.length & 3, 32)]);
  const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + s.length + bin.length, 8); h.writeUInt32LE(s.length, 12); h.write('JSON', 16);
  const c = Buffer.alloc(8); c.writeUInt32LE(bin.length); c.write('BIN\0', 4); return Buffer.concat([h, s, c, bin]);
}

if (MAIN) {
  for (const f of ['people.glb', 'people_lod.glb']) {
    const { j, bin, size } = readGlb(join(DIR, f)), before = j.scenes[0].nodes.length, out = glb(j, drop(j, bin, ids));
    console.log(`${f}: ${before} people, ${(size / 1e6).toFixed(1)} MB -> ${j.scenes[0].nodes.length}, ${(out.length / 1e6).toFixed(1)} MB`);
    if (!DRY) writeFileSync(join(OUT, f), out);
  }
  const text = readFileSync(join(DIR, 'people_meta.json'), 'utf8'), meta = JSON.parse(text), list = meta.people || meta;
  const kept = list.filter((p) => !ids.includes(p.id)); console.log(`people_meta.json: ${list.length} -> ${kept.length}`);
  if (list.length - kept.length !== ids.length) throw new Error('people_meta.json does not list them all');
  if (!DRY) writeFileSync(join(OUT, 'people_meta.json'), JSON.stringify(meta.people ? { ...meta, people: kept } : kept, null, /\n(\s+)"/.exec(text)?.[1].length ?? 0) + (text.endsWith('\n') ? '\n' : ''));
}
