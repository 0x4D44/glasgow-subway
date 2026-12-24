// The made people (models/people_clachan*.glb and models/people_glasgow*.glb, written by tools/people_clachan.mjs) fit the cast they join: the same skeleton at rest, so people.glb's clips,
// phone and pole holds play on them unchanged; the four face shapes madeface.js drives; and a size the crowd can afford.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../vendor/three/build/three.module.js';
import { readGlb, accessor } from './skincheck.mjs';
import { AnimCrowd, addCast, releasePictures, resetCharsInUse, MADE_SETS } from './people.js';
import { ARM_OUT } from './armfit.js';

const file = (n) => fileURLToPath(new URL('../../models/' + n, import.meta.url)), cast = readGlb(file('people_lod.glb'));
const WHO = {
  people_clachan: ['adaeze', 'dario', 'ingrid', 'kenji', 'lena', 'marcus', 'mei', 'priya', 'rafael', 'sofia', 'tom', 'walter'],
  people_glasgow: ['amara', 'callum', 'catriona', 'eilidh', 'gregor', 'hamish', 'imran', 'jian', 'moira', 'nadia', 'shona', 'winston'],
  people_glasgow_2: ['isla', 'lewis', 'minh'],
};
const SETS = MADE_SETS.map((f) => ({ f, IDS: WHO[f], meta: JSON.parse(readFileSync(file(f + '_meta.json'), 'utf8')).people, near: readGlb(file(f + '.glb')), far: readGlb(file(f + '_lod.glb')) }));
const root = (g, id) => g.json.nodes.findIndex((n) => n.name === 'person_' + id);
const under = (g, i, out = []) => { out.push(i); for (const c of g.json.nodes[i].children || []) under(g, c, out); return out; };
const canon = (n) => String(n || '').replace(/\.\d+$/, '').toLowerCase();

/** every joint's rest orientation in the person's own space: name -> quaternion */
function rest(g, top) {
  const out = new Map(), joints = new Set(g.json.skins.flatMap((s) => s.joints)), walk = (i, q) => {
    const n = g.json.nodes[i], w = q.clone().multiply(new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1]))); if (joints.has(i)) out.set(canon(n.name), w); for (const c of n.children || []) walk(c, w); };
  for (const c of g.json.nodes[top].children || []) walk(c, new THREE.Quaternion()); return out;
}

test('made people: no name is used twice in the whole cast', () => {
  const old = JSON.parse(readFileSync(file('people_meta.json'), 'utf8')).people.map((q) => q.id), all = [...old, ...SETS.flatMap((s) => s.IDS)]; assert.equal(new Set(all).size, all.length);
});

for (const { f, IDS, meta, near, far } of SETS) {
test(f + ': they are all in both files and in the meta, with all the crowd reads of them', () => {
  assert.deepEqual(meta.map((q) => q.id).sort(), IDS);
  for (const q of meta) {
    assert.ok(root(near, q.id) >= 0, q.id + ' near'); assert.ok(root(far, q.id) >= 0, q.id + ' far'); assert.equal(q.made, 'clachan');
    for (const k of ['heightM', 'eyeHeightM', 'hipHeightM', 'shoulderWidthM', 'walkSpeedMps', 'walkFastSpeedMps']) assert.ok(q[k] > 0, `${q.id} ${k}`);
    assert.ok(/^(woman|man|elder)$/.test(q.kind) && q.outfit && q.wears, q.id + ' dress'); assert.ok(ARM_OUT[q.id], q.id + ': no arm angles - node tools/armfit.mjs --view --write --chars ' + q.id);
  }
});

test(f + ': their bones rest as the cast\'s do, so its clips play on them', () => {
  const ref = rest(cast, cast.json.nodes.findIndex((n) => /^person_/.test(n.name || '') && !/_mesh$/.test(n.name) && n.children)); assert.ok(ref.size > 40, 'reference bones ' + ref.size);
  for (const g of [near, far]) for (const id of IDS) {
    const r = rest(g, root(g, id)); let worst = 0, at = '';
    for (const [b, q] of ref) { if (!r.has(b)) continue; const a = q.angleTo(r.get(b)) * 180 / Math.PI; if (a > worst) { worst = a; at = b; } }
    for (const b of ['pelvis', 'spine_03', 'head', 'upperarm_l', 'lowerarm_r', 'hand_l', 'thigh_l', 'calf_r', 'foot_l', 'index_01_r']) assert.ok(r.has(b), `${id}: no ${b}`);
    assert.ok(worst < 0.5, `${id}: ${at} rests ${worst.toFixed(1)} degrees off`);
  }
});

test(f + ': smile, open, frown and blink are on every near head, in that order', () => {
  for (const id of IDS) {
    let heads = 0; for (const i of under(near, root(near, id))) { const m = near.json.nodes[i].mesh; if (m == null) continue; for (const p of near.json.meshes[m].primitives) if (p.targets) { heads++; assert.equal(p.targets.length, 4, id); } }
    assert.ok(heads >= 1, id + ' has no face shapes');
  }
});

test(f + ': within the triangles a crowd can afford, skin weights whole', () => {
  for (const [g, most] of [[near, 75000], [far, 10500]]) for (const id of IDS) {
    let tris = 0; for (const i of under(g, root(g, id))) { const m = g.json.nodes[i].mesh; if (m == null) continue; for (const p of g.json.meshes[m].primitives) {
      tris += g.json.accessors[p.indices].count / 3; const W = accessor(g, p.attributes.WEIGHTS_0), k = g.json.accessors[p.attributes.WEIGHTS_0].componentType === 5121 ? 255 : 1;
      for (let v = 0; v < W.length; v += 4 * 97) { const s = (W[v] + W[v + 1] + W[v + 2] + W[v + 3]) / (Math.max(W[v], W[v + 1], W[v + 2], W[v + 3]) > 1 ? k : 1); assert.ok(Math.abs(s - 1) < 0.02, `${id}: weights add to ${s}`); } } }
    assert.ok(tris <= most, `${id}: ${tris} triangles`);
  }
});

}

test('casting: most people near the player or walking by are made people while one is free, few of those far off, and a cast without them is drawn as before', () => {
  const chars = (made) => Array.from({ length: 40 }, (_, i) => ({ id: 'c' + i, made: made && i < 6 })), P = AnimCrowd.prototype, all = chars(true), rng = (v) => () => v;
  const c = { madeFirst: null, hasMade: true, unique: true, walker: { x: 0, z: 0 }, _madeShare: P._madeShare }, draw = (at, v, o = {}) => P._madePool.call({ ...c, _pickAt: at, castRng: rng(v), ...o }, all).length;
  resetCharsInUse(); assert.equal(draw({ x: 1, z: 6, mode: 'stand' }, 0.5), 6); assert.equal(draw({ x: 1, z: 40, mode: 'stand' }, 0.5), 40); assert.equal(draw({ x: 1, z: 40, mode: 'go' }, 0.5), 6);
  assert.equal(draw({ x: 1, z: 6, mode: 'stand' }, 0.95), 40); assert.equal(draw({ x: 1, z: 6 }, 0.3, { madeFirst: 0.1 }), 40); assert.equal(draw({ x: 1, z: 40 }, 0.3, { madeFirst: 0.5 }), 6);
  const plain = chars(false); let drew = 0; assert.equal(P._madePool.call({ ...c, hasMade: false, castRng: () => { drew++; return 0; } }, plain), plain); assert.equal(drew, 0);
  assert.equal(P._madePool.call({ ...c, castRng: rng(0) }, plain), plain);
});

test('addCast: the extra people join the cast\'s own holder, and a missing file changes nothing', () => {
  const g = () => { const s = new THREE.Group(), h = new THREE.Group(); h.name = 'people'; s.add(h); return { scene: s, h }; }, a = g(), b = g(), n = new THREE.Group(); n.name = 'person_lena'; b.scene.add(n);
  addCast(a, null); assert.equal(a.h.children.length, 0); addCast(a, b); assert.equal(a.h.children[0], n); addCast(null, b);
});

test('releasePictures: clothes and relief are let go after the upload, skin and hair colour never', () => {
  let shut = []; const tex = (n) => { const t = new THREE.Texture(); t.image = { close: () => shut.push(n) }; return t; }, scene = new THREE.Group();
  const add = (name, map, normalMap) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map, normalMap })); m.material.name = name; scene.add(m); };
  const cloth = tex('cloth'), weave = tex('weave'), skin = tex('skin'), pores = tex('pores'), hair = tex('hair');
  add('cloth_coat_moira', cloth, weave); add('cloth_coat_moira', cloth, weave); add('skin_female_moira', skin, pores); add('alpha_hair_bob_moira', hair, null);
  assert.equal(releasePictures({ scene }), 3); assert.equal(releasePictures(null), 0); assert.deepEqual(shut, []);
  for (const t of [cloth, weave, skin, pores, hair]) if (t.onUpdate) { t.onUpdate(t); assert.equal(t.onUpdate, null); }
  assert.deepEqual(shut.sort(), ['cloth', 'pores', 'weave']);
});

test('the people files are packed, and stay small', () => {
  let all = 0, first = 0; for (const f of ['people', ...MADE_SETS]) for (const end of ['.glb', '_lod.glb']) {
    const d = readFileSync(file(f + end)), used = JSON.parse(d.toString('utf8', 20, 20 + d.readUInt32LE(12))).extensionsUsed || [];
    assert.ok(used.includes('EXT_meshopt_compression'), `${f + end} is not packed: run tools/people_pack.mjs on it`); all += d.length; if (end === '_lod.glb') first += d.length; }
  assert.ok(all < 95e6, `${(all / 1e6).toFixed(1)} MB in all`); assert.ok(first < 20e6, `${(first / 1e6).toFixed(1)} MB before the first picture`);
});
