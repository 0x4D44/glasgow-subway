// Puts the full model's jumper into models/people_lod.glb for the people whose far one the simplification destroyed (39 - 42 triangles: a cape with holes for sleeves). js/sim/people.js _lodFromFull does the
// same once people.glb is in, but that is the last file the game fetches, and until then they walked about in the cape. Both files stay packed: the packed bytes are copied as they are, some 15 kB a jumper.
//
//   node tools/people_lodtops.mjs [--dry]          (run again it finds nothing to do)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { glb } from './people_drop.mjs';

const DIR = join(resolve(new URL('.', import.meta.url).pathname), '..', 'models'), EXT = 'EXT_meshopt_compression';
const WHO = ['boy_kilt', 'girl_school_kilt', 'man_kilt_casual'], RE = /^cloth_.*sweater/i;
const read = (f) => { const b = readFileSync(join(DIR, f)), n = b.readUInt32LE(12); return { j: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n)), size: b.length }; };
const bare = (s) => s.replace(/_\d+$/, '');
/** the jumper of one person: { p: the primitive, bones: the names of the skin's joints } */
function top(j, id) {
  const root = j.nodes.findIndex((n) => n.name === 'person_' + id); if (root < 0) throw new Error('nobody called ' + id); const got = [];
  const walk = (i) => { const n = j.nodes[i]; if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) if (RE.test(j.materials[p.material].name)) got.push({ p, bones: j.skins[n.skin].joints.map((k) => bare(j.nodes[k].name)) }); (n.children || []).forEach(walk); };
  walk(root); if (got.length !== 1) throw new Error(`${id}: ${got.length} jumpers`); return got[0];
}

const full = read('people.glb'), lod = read('people_lod.glb'), J = lod.j, parts = [lod.bin.subarray(0, J.buffers[0].byteLength)]; let at = J.buffers[0].byteLength, raw = J.buffers[1].byteLength, done = 0;
const add = (b) => { const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } const o = at; parts.push(b); at += b.length; return o; };
for (const id of WHO) {
  const F = top(full.j, id), L = top(J, id), tris = (j, p) => j.accessors[p.indices].count / 3;
  if (tris(J, L.p) > 120) { console.log(`${id}: ${tris(J, L.p)} triangles already`); continue; }
  if (F.bones.join() !== L.bones.join()) throw new Error(id + ': the two skins list their bones differently');
  if (Object.keys(F.p.attributes).sort().join() !== Object.keys(L.p.attributes).sort().join()) throw new Error(id + ': other attributes');
  for (const [from, to] of [...Object.keys(L.p.attributes).map((k) => [F.p.attributes[k], L.p.attributes[k]]), [F.p.indices, L.p.indices]]) {
    const a = full.j.accessors[from], v = structuredClone(full.j.bufferViews[a.bufferView]), x = v.extensions[EXT], slot = J.accessors[to].bufferView;
    if (a.byteOffset || J.accessors.filter((q) => q.bufferView === slot).length !== 1) throw new Error(id + ': a buffer view with more than one thing in it');
    x.byteOffset = add(full.bin.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength)); raw += -raw & 3; v.byteOffset = raw; raw += v.byteLength;
    J.bufferViews[slot] = v; J.accessors[to] = { ...a, bufferView: slot };
  }
  console.log(`${id}: ${tris(J, L.p)} triangles`); done++;
}
J.buffers[0].byteLength = at; J.buffers[1].byteLength = raw; parts.push(Buffer.alloc(-at & 3)); const out = glb(J, Buffer.concat(parts));
console.log(`people_lod.glb: ${lod.size} -> ${out.length} bytes`); if (done && !process.argv.includes('--dry')) writeFileSync(join(DIR, 'people_lod.glb'), out);
