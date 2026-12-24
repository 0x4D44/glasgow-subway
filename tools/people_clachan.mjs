// The twelve adults of the clachan repository (art/people, made by its tools/people) as people of this one: models/people_clachan.glb (near), models/people_clachan_lod.glb (far)
// and models/people_clachan_meta.json. js/sim/index.js adds them to the cast of people.glb / people_lod.glb, whose clips, gait and phone and pole holds they then use.
//
//   node tools/people_clachan.mjs --src <clachan>/art/people --deps <dir> [--only lena,tom] [--out models]
//   node tools/people_clachan.mjs --src <folder of tools/people_glasgow/bake.py> --deps <dir> --name people_glasgow     the second twelve, made for this repository (recipes and tools are clachan's); and people_glasgow_2, three more
//     --deps   a folder with node_modules holding @gltf-transform/core, @gltf-transform/extensions, meshoptimizer and sharp (npm i there; nothing of it is in this repository)
//
// Three things are changed, and nothing else:
//  1. THE REST POSE. Both casts stand on MPFB's game_engine skeleton, bone for bone, but this repository's rests with straight arms (tools/assets_people_mpfb.py
//     orient_and_apose) and clachan's as MakeHuman does, arms 45 degrees out and forward. A clip turns a bone FROM its rest, so played as they come every arm is about 40 - 60 degrees
//     out. Here each arm bone is aimed as orient_and_apose aims it, every bone takes this cast's rest orientation (unify_rest_orientation), and the change is written into the
//     inverse bind matrices alone: the vertices stay in the pose they were modelled in, half way between a hanging and a raised arm, so a shoulder bends less either way.
//  2. THE BONES this cast does not have (twists, hair, soft tissue: clachan drives them at run time) hand their weights to the bone that carries them.
//  3. THE DETAIL. clachan's near people are 110 - 140 thousand triangles with 52 face shapes; here they are thinned to TRIS, with the four face shapes people.js plays (SHAPES).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { use, thin, thinHair, compact, hairTint } from './people_thin.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const HERE = resolve(new URL('.', import.meta.url).pathname), SRC = arg('--src'), DEPS = arg('--deps'), OUT = resolve(arg('--out', join(HERE, '..', 'models'))), ONLY = arg('--only', '').split(',').filter(Boolean), NAME = arg('--name', 'people_clachan');
if (!SRC || !DEPS) { console.error('usage: node tools/people_clachan.mjs --src <clachan>/art/people --deps <dir with node_modules> [--only a,b] [--out dir]'); process.exit(2); }
const req = createRequire(join(resolve(DEPS), 'x.js')), dep = (n) => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO, Document } = await dep('@gltf-transform/core'), { ALL_EXTENSIONS } = await dep('@gltf-transform/extensions'), { MeshoptDecoder, MeshoptSimplifier } = await dep('meshoptimizer');
const sharp = (await dep('sharp')).default;
await MeshoptDecoder.ready; await MeshoptSimplifier.ready; use(MeshoptSimplifier);

/** triangles of a near person, by part (the source has 3.7k + 18k + 18k + 4.5k of skin, 13k of mouth, 25 - 57k of hair) */
export const TRIS = { head: 9000, back: 1800, body: 3600, hands: 5600, mouth: 1400, lash: 1100, brow: 2700, eye: 520, shoe: 2400, cloth: 5200, under: 700, hair: 13000, curls: 24000, braids: 9000 };
/** the face shapes kept, in the order people.js plays them (smile, mouth open, frown, lids shut), each a mix of clachan's ARKit shapes */
export const SHAPES = {
  smile: { mouthSmileLeft: 0.62, mouthSmileRight: 0.62, cheekSquintLeft: 0.35, cheekSquintRight: 0.35, mouthDimpleLeft: 0.2, mouthDimpleRight: 0.2 },
  open: { jawOpen: 0.42, mouthLowerDownLeft: 0.12, mouthLowerDownRight: 0.12 },
  frown: { browDownLeft: 0.8, browDownRight: 0.8, browInnerUp: 0.12 },
  blink: { eyeBlinkLeft: 1, eyeBlinkRight: 1 },
};
/** what they wear, in the words people.js sorts a crowd by (trousers | shorts | leggings | skirt | dress ...) */
const OUTFIT = (o) => (/dress/.test(o) ? 'dress' : /skirt/.test(o) ? 'skirt' : /shorts/.test(o) ? 'shorts' : /leggings/.test(o) ? 'leggings' : 'trousers');
/** which bone a vertex goes with when its own is not in this cast's skeleton: the nearest one up the chain, but long hair hangs on the neck and back, not all from the head */
const HANG = { hair_l_02: 'neck_01', hair_r_02: 'neck_01', hair_back_02: 'neck_01', hair_l_03: 'spine_03', hair_l_04: 'spine_03', hair_r_03: 'spine_03', hair_r_04: 'spine_03', hair_back_03: 'spine_03', hair_back_04: 'spine_03' };

// ---- small matrix kit (column-major 4x4, as glTF) ----
const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const trs = (t, q, s = [1, 1, 1]) => { const [x, y, z, w] = q; return Float64Array.of((1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1); };
const rigidInv = (m) => { const o = new Float64Array(16); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c]; for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * m[12] + o[4 + r] * m[13] + o[8 + r] * m[14]); o[15] = 1; return o; };
const at = (m, p, w = 1) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const pos = (m) => [m[12], m[13], m[14]];
const rot = (m) => { const o = Float64Array.from(m); for (let c = 0; c < 3; c++) { const l = Math.hypot(o[c * 4], o[c * 4 + 1], o[c * 4 + 2]); for (let r = 0; r < 3; r++) o[c * 4 + r] /= l; } o[12] = o[13] = o[14] = 0; return o; };
const quatOf = (m) => { const [a, b, c, , d, e, f, , g, h, i] = m, t = a + e + i; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(f - h) / s, (g - c) / s, (b - d) / s, s / 4]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (d + b) / s, (g + c) / s, (f - h) / s]; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(d + b) / s, s / 4, (h + f) / s, (g - c) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(g + c) / s, (h + f) / s, s / 4, (b - d) / s]; } return unit(q); };
/** the shortest turn that takes direction u to v, about point p */
const swing = (u, v, p) => { u = unit(u); v = unit(v); const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], w = 1 + u[0] * v[0] + u[1] * v[1] + u[2] * v[2], R = trs([0, 0, 0], unit([...c, w])), q = at(R, p); R[12] = p[0] - q[0]; R[13] = p[1] - q[1]; R[14] = p[2] - q[2]; return R; };
const degOf = (a, b) => { let t = 0; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) t += a[c * 4 + r] * b[c * 4 + r]; return Math.acos(Math.max(-1, Math.min(1, (t - 1) / 2))) * 180 / Math.PI; };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
/** a person's skeleton: the joints' names, parents and world matrices at rest */
function skeleton(skin) {
  const J = skin.listJoints(), set = new Set(J), W = new Map(), world = (n) => { if (W.has(n)) return W.get(n); const p = n.getParentNode(), m = trs(n.getTranslation(), n.getRotation(), n.getScale()), w = p ? mul(world(p), m) : m; W.set(n, w); return w; };
  return J.map((n) => { const p = n.getParentNode(); return { name: n.getName().replace(/_mesh$/, ''), parent: p && set.has(p) ? p.getName() : null, W: world(n) }; });
}
const peopleOf = (doc) => { const out = []; for (const n of doc.getRoot().listNodes()) { const m = /^person_(.+?)(_mesh)?$/.exec(n.getName()); if (m && n.getMesh() && n.getSkin()) out.push({ id: m[1], node: n }); } return out; };

// ---- this cast's rest: one orientation per bone, the same for everybody ----
const REF = skeleton(peopleOf(await io.read(join(HERE, '..', 'models', 'people_lod.glb')))[0].node.getSkin()), REFW = new Map(REF.map((b) => [b.name, rot(b.W)]));
/** orient_and_apose's aims, in glTF axes (its x, z, -y): where each arm bone's own length points at rest; `o` is +1 on the side of +x */
const AIM = (n, o) => (/^upperarm_/.test(n) ? [o * 0.07, -1, 0] : /^lowerarm_/.test(n) ? [o * 0.05, -1, -0.03] : /^hand_/.test(n) ? [o * 0.04, -1, -0.06] : /^(index|middle|ring|pinky)_0/.test(n) ? [o * 0.02, -1, -0.1] : /^thumb_0/.test(n) ? [-o * 0.2, -0.8, -0.55] : null);

/** the new skeleton of one person: this cast's 53 bones, their rest world matrices, and per bone the inverse bind matrix (from the pose the vertices are in) */
function rerest(skel) {
  const by = new Map(skel.map((b) => [b.name, b])), P = new Map(), out = []; let off = 0, offN = '';
  for (const r of REF) {
    const b = by.get(r.name); if (!b) throw new Error('no bone ' + r.name);
    let p = r.parent ? P.get(r.parent) : trs([0, 0, 0], [0, 0, 0, 1]);   // a bone is carried by its parent's change of pose ...
    const now = mul(p, b.W), side = /_l$/.test(r.name) ? 'l' : 'r', aim = AIM(r.name, Math.sign(by.get('upperarm_' + side).W[12]));
    if (aim) p = mul(swing([now[4], now[5], now[6]], aim, pos(now)), p);   // ... and an arm bone is then aimed along its own length (+y)
    P.set(r.name, p);
    const posed = mul(p, b.W), W = Float64Array.from(REFW.get(r.name)); W[12] = posed[12]; W[13] = posed[13]; W[14] = posed[14];
    if (/arm|hand|index|middle|ring|pinky|thumb|clav|thigh|calf|foot|spine|neck|head|pelvis/.test(r.name)) { const d = degOf(rot(posed), W); if (d > off) { off = d; offN = r.name; } }
    out.push({ name: r.name, parent: r.parent, W, ibm: mul(rigidInv(W), p) });
  }
  return { bones: out, off, offN };
}

/** one part's plain arrays in the person's own frame, metres: P, N, UV, J (names' indices into REF), W, I, D (shape name -> deltas) */
function readPart(prim, skin, skel) {
  const g = (s) => prim.getAttribute(s), n = g('POSITION').getCount(), ib = skin.getInverseBindMatrices(), M = mul(skel[0].W, ib.getElement(0, [])), refIx = new Map(REF.map((b, i) => [b.name, i]));
  const home = skel.map((b) => { let k = HANG[b.name] || b.name, c = b; while (!refIx.has(k)) { c = skel.find((x) => x.name === c.parent); k = HANG[c.name] || c.name; } return refIx.get(k); });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4), e = [], jj = [], ww = [], R = rot(M);
  for (let i = 0; i < n; i++) {
    P.set(at(M, g('POSITION').getElement(i, e)), i * 3); N.set(unit(at(R, g('NORMAL').getElement(i, e), 0)), i * 3); if (g('TEXCOORD_0')) UV.set(g('TEXCOORD_0').getElement(i, []), i * 2);
    g('JOINTS_0').getElement(i, jj); g('WEIGHTS_0').getElement(i, ww); const acc = new Map(); for (let k = 0; k < 4; k++) if (ww[k] > 0) acc.set(home[jj[k]], (acc.get(home[jj[k]]) || 0) + ww[k]);
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0); let left = 255; top.forEach(([j, w], k) => { const q = Math.round(w / s * 255); J[i * 4 + k] = j; W[i * 4 + k] = q; left -= q; }); W[i * 4] += left;
  }
  const D = {}, names = prim.targetNames || [], T = prim.listTargets();
  if (T.length) for (const [k, mix] of Object.entries(SHAPES)) {
    const d = new Float32Array(n * 3); let big = 0; for (const [s, w] of Object.entries(mix)) { const t = T[names.indexOf(s)]; if (!t) throw new Error('no shape ' + s); const a = t.getAttribute('POSITION'); for (let i = 0; i < n; i++) { const v = at(M, a.getElement(i, e), 0); for (let c = 0; c < 3; c++) { d[i * 3 + c] += v[c] * w; big = Math.max(big, Math.abs(d[i * 3 + c])); } } }
    if (big > 2e-4) D[k] = d;
  }
  return { P, N, UV, J, W, I: Uint32Array.from(prim.getIndices().getArray()), D };
}

/** a dress is two garments, bodice and skirt: near the waist the bodice takes the weights of the skirt's nearest vertex, or a hip that moves off the spine opens a gap between them */
function sewWaist(top, skirt, reach = 0.035) {
  const hi = skirt.P.reduce((a, y, i) => (i % 3 === 1 ? Math.max(a, y) : a), -9), rim = []; for (let i = 0; i < skirt.P.length / 3; i++) if (skirt.P[i * 3 + 1] > hi - 0.05) rim.push(i);
  for (let i = 0; i < top.P.length / 3; i++) {
    const y = top.P[i * 3 + 1]; if (y > hi + 0.07) continue; let b = -1, bd = 1e9; for (const j of rim) { const d = Math.hypot(top.P[i * 3] - skirt.P[j * 3], y - skirt.P[j * 3 + 1], top.P[i * 3 + 2] - skirt.P[j * 3 + 2]); if (d < bd) { bd = d; b = j; } }
    const k = Math.max(0, Math.min(1, 1.6 - bd / reach)); if (!k) continue; const acc = new Map();
    for (let c = 0; c < 4; c++) { acc.set(top.J[i * 4 + c], (acc.get(top.J[i * 4 + c]) || 0) + top.W[i * 4 + c] * (1 - k)); acc.set(skirt.J[b * 4 + c], (acc.get(skirt.J[b * 4 + c]) || 0) + skirt.W[b * 4 + c] * k); }
    const best = [...acc].sort((a, c) => c[1] - a[1]).slice(0, 4), s = best.reduce((a, c) => a + c[1], 0); let left = 255; for (let c = 0; c < 4; c++) { const [j, w] = best[c] || [0, 0], q = Math.round(w / s * 255); top.J[i * 4 + c] = j; top.W[i * 4 + c] = q; left -= q; } top.W[i * 4] += left;
  }
  return top;
}
/** Whose collarbone came through the top, below its collar, when they lifted an arm: the skin round the neck that lies under the top goes, but for this much inside its edge, m,
 *  where one sees in. (clachan takes out hidden skin itself, but leaves a wide margin.) */
const BARE = { lewis: 0.018 }, TOP = (n) => /^cloth_/.test(n) && !/shorts|trouser|jean|chino|leggings|skirt/.test(n);
function underTop(p, tops, margin) {
  const near = 0.04, key = (x, y, z) => Math.floor(x / near) + ',' + Math.floor(y / near) + ',' + Math.floor(z / near), nv = p.P.length / 3, grid = () => new Map(), put = (g, q) => { const k = key(...q); (g.get(k) || g.set(k, []).get(k)).push(q); };
  const some = (g, q, f) => { const c = q.map((x) => Math.floor(x / near)); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) for (const r of g.get(`${c[0] + a},${c[1] + b},${c[2] + e}`) || []) if (f(r)) return true; return false; };
  const cloth = grid(), seen = grid(); let hi = -9; for (const c of tops) for (let i = 0; i < c.P.length; i += 3) { put(cloth, [c.P[i], c.P[i + 1], c.P[i + 2]]); hi = Math.max(hi, c.P[i + 1]); }
  const at = (i) => [p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]], under = new Uint8Array(nv), gone = new Uint8Array(nv);
  for (let i = 0; i < nv; i++) { const q = at(i), w = [p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]]; under[i] = some(cloth, q, (r) => { const v = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], o = v[0] * w[0] + v[1] * w[1] + v[2] * w[2]; return o > 0 && o < near && Math.hypot(v[0] - w[0] * o, v[1] - w[1] * o, v[2] - w[2] * o) < 0.010; }) ? 1 : 0; if (!under[i]) put(seen, q); }
  for (let i = 0; i < nv; i++) { const q = at(i); gone[i] = under[i] && Math.hypot(q[0], q[1] - hi) < 0.22 && !some(seen, q, (r) => Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]) < margin) ? 1 : 0; }
  const I = []; for (let t = 0; t < p.I.length; t += 3) if (!(gone[p.I[t]] && gone[p.I[t + 1]] && gone[p.I[t + 2]])) I.push(p.I[t], p.I[t + 1], p.I[t + 2]);
  console.log(`  ${(p.I.length - I.length) / 3} triangles of skin under the top taken out`); return compact({ ...p, I: Uint32Array.from(I) });
}
const join2 = (parts) => {   // several parts as one (their pictures already in one atlas)
  const keys = [...new Set(parts.flatMap((p) => Object.keys(p.D)))], cat = (f, k) => { const a = parts.map(f), o = new a[0].constructor(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  let base = 0; const I = []; for (const p of parts) { for (const i of p.I) I.push(i + base); base += p.P.length / 3; }
  return { P: cat((p) => p.P), N: cat((p) => p.N), UV: cat((p) => p.UV), J: cat((p) => p.J), W: cat((p) => p.W), I: Uint32Array.from(I), D: Object.fromEntries(keys.map((k) => [k, cat((p) => p.D[k] || new Float32Array(p.P.length))])) };
};

// ---- pictures ----
const picCache = new Map();
/** a picture at w x h; ao: the source's occlusion map, multiplied in to `k` of its strength (the near people carry no occlusion or roughness maps of their own) */
async function picture(tex, w, h, ao, k = 0.45) {   // (0.75 drew the folded-in hems and cuffs, whose occlusion is near black, as dark teeth along the edge)
  let s = sharp(tex.getImage()).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha(); if (!ao) return s.raw().toBuffer();
  const c = await s.raw().toBuffer(), a = await sharp(ao.getImage()).resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer(), o = Buffer.alloc(c.length);
  for (let i = 0; i < c.length; i++) o[i] = Math.round(c[i] * (1 - k + k * a[i - (i % 3)] / 255)); return o;
}
const jpg = (raw, w, h, q, k = 1) => sharp(raw, { raw: { width: w, height: h, channels: 3 } }).resize(Math.round(w * k), Math.round(h * k), { kernel: 'lanczos3' }).jpeg({ quality: q, chromaSubsampling: q > 88 ? '4:4:4' : '4:2:0', mozjpeg: true }).toBuffer();
/** the skin's four pictures in one: the head gets the left two thirds, the body, hands and back of the head share the rest */
/** the pictures' sizes, pixels. A decoded picture is held twice, by the page and by the graphics card, however small its file: at clachan's own sizes the twelve took 0.7 GB,
 *  and tools/test_sim.mjs, which the crowd passed without them, ran out of memory. The atlas is laid out at 1536 x 1024 and stored at `skin` (colour) and `relief` of that. */
const PX = { skin: 0.75, relief: 0.5, cloth: 768, weave: 512, shoe: 512, shoeRelief: 384, mouth: 256, hair: 768, lash: 256, eye: 256, far: 512 };
const ATLAS = { w: 1536, h: 1024, head: [0, 0, 1024, 1024], body: [1024, 0, 512, 512], hands: [1024, 512, 512, 256], back: [1024, 768, 512, 256] };
async function atlas(mats, get, ao) {
  const layers = []; for (const k of ['head', 'body', 'hands', 'back']) { const m = mats[k]; if (!m) continue; const [x, y, w, h] = ATLAS[k]; layers.push({ input: await picture(get(m), w, h, ao && ao(m)), raw: { width: w, height: h, channels: 3 }, left: x, top: y }); }
  return sharp({ create: { width: ATLAS.w, height: ATLAS.h, channels: 3, background: '#8080ff' } }).composite(layers).removeAlpha().raw().toBuffer();
}
const intoAtlas = (p, k) => { const [x, y, w, h] = ATLAS[k], m = 1.5; for (let i = 0; i < p.UV.length; i += 2) { const u = Math.min(1, Math.max(0, p.UV[i])), v = Math.min(1, Math.max(0, p.UV[i + 1])); p.UV[i] = (x + m + u * (w - 2 * m)) / ATLAS.w; p.UV[i + 1] = (y + m + v * (h - 2 * m)) / ATLAS.h; } return p; };

// ---- writing ----
/** made a little smaller, whole: nobody in these low trains is over 1.86 m, 1.89 m with the hair (tools/test_sim.mjs), and Marcus is 1.91 m, 1.94 m with his curls */
const SIZE = { marcus: 0.97 }, sized = (id, a) => { const k = SIZE[id]; return k ? a.map((x) => x * k) : a; };
class Out {
  constructor() { this.doc = new Document(); this.buf = this.doc.createBuffer(); this.scene = this.doc.createScene('people'); this.tex = new Map(); this.stats = {}; }
  acc(a, type, norm = false) { return this.doc.createAccessor().setArray(a).setType(type).setNormalized(norm).setBuffer(this.buf); }
  texture(key, img, mime) { if (!this.tex.has(key)) this.tex.set(key, this.doc.createTexture(key).setImage(img).setMimeType(mime)); return this.tex.get(key); }
  person(id, re) {
    const nodes = new Map(), root = this.doc.createNode('person_' + id); this.scene.addChild(root); const wOf = new Map(re.bones.map((b) => [b.name, b.W])), ibm = new Float32Array(16 * re.bones.length), skin = this.doc.createSkin(id);
    re.bones.forEach((b, i) => { const l = b.parent ? mul(rigidInv(wOf.get(b.parent)), b.W) : b.W, n = this.doc.createNode(b.name).setTranslation(sized(id, pos(l))).setRotation(quatOf(l)); nodes.set(b.name, n); (b.parent ? nodes.get(b.parent) : root).addChild(n); skin.addJoint(n); const m = Float32Array.from(b.ibm); m.set(sized(id, m.slice(12, 15)), 12); ibm.set(m, i * 16); });
    skin.setInverseBindMatrices(this.acc(ibm, 'MAT4')).setSkeleton(nodes.get(re.bones[0].name)); this.stats[id] = {}; return { id, root, skin };
  }
  /** a part as a mesh of its own: only those with face shapes carry them */
  part(who, name, p, mat) {
    p = { ...p, P: sized(who.id, p.P), D: Object.fromEntries(Object.entries(p.D).map(([k, d]) => [k, sized(who.id, d)])) };
    const n8 = new Int8Array(p.N.length).map((_, i) => Math.round(Math.max(-1, Math.min(1, p.N[i])) * 127)), flat = p.UV.every((x) => x >= 0 && x <= 1), uv = flat ? new Uint16Array(p.UV.length).map((_, i) => Math.round(p.UV[i] * 65535)) : p.UV, nv = p.P.length / 3;
    const pr = this.doc.createPrimitive().setMaterial(mat).setIndices(this.acc(nv < 65536 ? Uint16Array.from(p.I) : p.I, 'SCALAR')).setAttribute('POSITION', this.acc(p.P, 'VEC3')).setAttribute('NORMAL', this.acc(n8, 'VEC3', true)).setAttribute('TEXCOORD_0', this.acc(uv, 'VEC2', flat)).setAttribute('JOINTS_0', this.acc(p.J, 'VEC4')).setAttribute('WEIGHTS_0', this.acc(p.W, 'VEC4', true));
    const mesh = this.doc.createMesh(`person_${who.id}_${name}`).addPrimitive(pr), keys = Object.keys(p.D);
    if (keys.length) { const all = Object.keys(SHAPES); for (const k of all) pr.addTarget(this.doc.createPrimitiveTarget(k).setAttribute('POSITION', this.acc(p.D[k] || new Float32Array(p.P.length), 'VEC3').setSparse(true))); mesh.setExtras({ targetNames: all }).setWeights(all.map(() => 0)); }
    who.root.addChild(this.doc.createNode(`person_${who.id}_${name}`).setMesh(mesh).setSkin(who.skin)); this.stats[who.id][name] = p.I.length / 3;
  }
  async write(file) { const O = new NodeIO().registerExtensions(ALL_EXTENSIONS); await O.write(file, this.doc); return statSync(file).size; }
}

const meta = JSON.parse(readFileSync(join(SRC, 'people_meta.json'), 'utf8')), wanted = (id) => !ONLY.length || ONLY.includes(id);
const far = async (t) => { const s = sharp(t.getImage()), m = await s.metadata(); return m.width <= PX.far ? t.getImage() : s.resize(PX.far, PX.far, { fit: 'inside' }).toBuffer(); };
const hairPic = async (tex, side) => ({ img: await sharp(tex.getImage()).resize(side, side, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer(), mime: 'image/png' });

// ---- near ----
{
  const doc = await io.read(join(SRC, 'people.glb')), out = new Out(), d = out.doc, near = peopleOf(doc).filter((p) => wanted(p.id));
  const texKey = new Map(doc.getRoot().listTextures().map((t, i) => [t, 't' + i])), plain = new Map();
  for (const { id, node } of near) {
    const skin = node.getSkin(), skel = skeleton(skin), re = rerest(skel), who = out.person(id, re), mesh = node.getMesh(), names = (mesh.getExtras().targetNames) || [];
    const parts = mesh.listPrimitives().map((pr) => { pr.targetNames = names; return { m: pr.getMaterial(), n: pr.getMaterial().getName(), pr }; }), sex = /_female_/.test(parts.find((p) => /^skin_head/.test(p.n)).n) ? 'female' : 'male';
    const get = (x) => readPart(x.pr, skin, skel), kind = (n) => (/^skin_head_back/.test(n) ? 'back' : /^skin_head/.test(n) ? 'head' : /^skin_body_hands/.test(n) ? 'hands' : /^skin_body/.test(n) ? 'body' : null);
    // the skin: four pieces, one picture, one mesh
    const mats = {}, sk = []; for (const x of parts) { const k = kind(x.n); if (k) { mats[k] = x.m; let p = get(x); if (BARE[id] && k === 'body') p = underTop(p, parts.filter((y) => TOP(y.n)).map(get), BARE[id]); sk.push(intoAtlas(thin(p, TRIS[k], { lock: true, err: 0.003 }), k)); } }
    const colour = await jpg(await atlas(mats, (m) => m.getBaseColorTexture(), (m) => m.getOcclusionTexture()), ATLAS.w, ATLAS.h, 86, PX.skin), relief = await jpg(await atlas(mats, (m) => m.getNormalTexture()), ATLAS.w, ATLAS.h, 84, PX.relief);
    out.part(who, 'skin', join2(sk), d.createMaterial(`skin_${sex}_${id}`).setMetallicFactor(0).setRoughnessFactor(0.55).setBaseColorTexture(out.texture(id + '_skin', colour, 'image/jpeg')).setNormalTexture(out.texture(id + '_skin_n', relief, 'image/jpeg')));
    const eyes = parts.filter((x) => /^eye_/.test(x.n)), hairy = /^hair_|^brow|^lash/;
    { const t = eyes[0].m.getBaseColorTexture(), k = texKey.get(t); out.part(who, 'eyes', join2(eyes.map((x) => { const p = thin(get(x), TRIS.eye, { err: 0.0006 }); p.D = {}; return p; })), d.createMaterial('eye_' + id).setMetallicFactor(0).setRoughnessFactor(0.1).setBaseColorTexture(out.texture(k, await sharp(t.getImage()).resize(PX.eye, PX.eye).jpeg({ quality: 88 }).toBuffer(), 'image/jpeg'))); }
    for (const x of parts) {
      if (kind(x.n) || /^(eye_|tear)/.test(x.n)) continue; const bare = x.n.replace(new RegExp('_' + id + '$'), ''), T = x.m.getBaseColorTexture(), k = texKey.get(T); let p = get(x); if (bare === 'cloth_dress') { const sk2 = parts.find((y) => /^cloth_skirt_dress/.test(y.n)); if (sk2) p = sewWaist(p, get(sk2)); }
      if (hairy.test(x.n)) {
        const braid = /braids/.test(x.n), what = /^brow/.test(x.n) ? 'brow' : /^lash/.test(x.n) ? 'lash' : braid ? 'braids' : 'hair', side = what === 'brow' ? 128 : what === 'lash' ? PX.lash : PX.hair;
        p = what === 'hair' ? thinHair(p, Math.round((/curl/.test(x.n) ? TRIS.curls : TRIS.hair) * (/crown/.test(x.n) ? 0.08 : /roots/.test(x.n) ? 0.35 : /beard/.test(x.n) ? 0.6 : 1))) : thin(p, TRIS[what], { err: what === 'braids' ? 0.004 : 0.0012 });
        const nm = what === 'brow' ? 'alpha_brows_' + id : what === 'lash' ? 'alpha_lashes_' + id : braid ? 'braids_' + id : 'alpha_hair_' + bare.replace(/^hair_/, '') + '_' + id, pic = await hairPic(T, side);
        out.part(who, bare, p, d.createMaterial(nm).setMetallicFactor(0).setRoughnessFactor(0.8).setBaseColorFactor(hairTint(x.m.getBaseColorFactor())).setBaseColorTexture(out.texture(k, pic.img, pic.mime)).setAlphaMode(braid ? 'OPAQUE' : 'MASK').setAlphaCutoff(0.4).setDoubleSided(true));
        continue;
      }
      const shoe = /^shoe/.test(bare), mouth = bare === 'mouth', under = /under_/.test(bare), C = shoe ? PX.shoe : mouth ? PX.mouth : PX.cloth, R = shoe ? PX.shoeRelief : mouth ? 0 : PX.weave, nm = mouth ? 'mouth' : `cloth_${bare.replace(/^cloth_/, '').replace(/t-?shirt/, 'tee_top').replace(/^shorts/, 'summer_shorts')}_${id}`;
      p = thin(p, mouth ? TRIS.mouth : shoe ? TRIS.shoe : under ? TRIS.under : TRIS.cloth, { err: 0.003 }); const key = k + (mouth ? '' : '_c'), N = x.m.getNormalTexture();
      const mat = d.createMaterial(nm).setMetallicFactor(0).setRoughnessFactor(mouth ? 0.45 : shoe ? 0.7 : 0.88).setBaseColorFactor(x.m.getBaseColorFactor()).setDoubleSided(x.m.getDoubleSided())
        .setBaseColorTexture(out.tex.has(key) ? out.tex.get(key) : out.texture(key, await jpg(await picture(T, C, C, x.m.getOcclusionTexture()), C, C, 86), 'image/jpeg'));
      if (N && R) { const kn = texKey.get(N); mat.setNormalTexture(out.tex.has(kn) ? out.tex.get(kn) : out.texture(kn, await jpg(await picture(N, R, R), R, R, 84), 'image/jpeg')); }
      out.part(who, bare, p, mat);
    }
    const s = out.stats[id]; console.log('near', id.padEnd(7), String(Object.values(s).reduce((a, b) => a + b, 0)).padStart(6), 'tris', JSON.stringify(s), `largest rest difference left ${re.off.toFixed(1)} deg (${re.offN})`);
  }
  console.log('near file', ((await out.write(join(OUT, NAME + '.glb'))) / 1e6).toFixed(1), 'MB');
  globalThis.nearStats = out.stats;
}
// ---- far: clachan's own light set, on the new rest ----
{
  const doc = await io.read(join(SRC, 'people_lod.glb')), out = new Out(), d = out.doc, texKey = new Map(doc.getRoot().listTextures().map((t, i) => [t, 'f' + i]));
  for (const { id, node } of peopleOf(doc).filter((p) => wanted(p.id))) {
    const skin = node.getSkin(), skel = skeleton(skin), who = out.person(id, rerest(skel));
    const tops = BARE[id] && node.getMesh().listPrimitives().filter((q) => TOP(q.getMaterial().getName())).map((q) => readPart(q, skin, skel));
    for (const pr of node.getMesh().listPrimitives()) {
      const m = pr.getMaterial(), bare = m.getName().replace(new RegExp('_' + id + '$'), ''), hair = /^hair_/.test(bare), braid = /braids/.test(bare), T = m.getBaseColorTexture(), N = m.getNormalTexture();
      const nm = braid ? 'braids_' + id : hair ? `alpha_hair_${bare.slice(5)}_${id}` : /^shoe/.test(bare) ? `cloth_${bare}_${id}` : /^cloth/.test(bare) ? `${bare.replace(/t-?shirt/, 'tee_top').replace(/^cloth_shorts/, 'cloth_summer_shorts')}_${id}` : m.getName();
      const mat = d.createMaterial(nm).setMetallicFactor(0).setRoughnessFactor(hair ? 0.8 : /^skin/.test(bare) ? 0.55 : 0.88).setBaseColorFactor(hair ? hairTint(m.getBaseColorFactor()) : m.getBaseColorFactor()).setDoubleSided(m.getDoubleSided()).setAlphaMode(m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setBaseColorTexture(out.texture(texKey.get(T), await far(T), T.getMimeType()));
      if (N) mat.setNormalTexture(out.texture(texKey.get(N), await far(N), N.getMimeType()));
      let p = readPart(pr, skin, skel); if (tops && /^skin/.test(bare)) p = underTop(p, tops, BARE[id]); out.part(who, bare, p, mat);
    }
  }
  console.log('far file', ((await out.write(join(OUT, NAME + '_lod.glb'))) / 1e6).toFixed(1), 'MB', Object.entries(out.stats).map(([k, v]) => k + ' ' + Object.values(v).reduce((a, b) => a + b, 0)).join(', '));
}
// ---- records ----
const src = meta.people || meta, list = (Array.isArray(src) ? src : Object.entries(src).map(([id, r]) => ({ id, ...r }))).filter((r) => wanted(r.id));
writeFileSync(join(OUT, NAME + '_meta.json'), JSON.stringify({ note: `${{ 3: 'Three', 12: 'Twelve' }[list.length] || list.length} adults who are nobody, ${NAME === 'people_clachan' ? "from the clachan repository's art/people" : "made by tools/people_glasgow"}; written by tools/people_clachan.mjs, never by hand.`, people: list.map((r) => ({ r, m: (v) => +(v * (SIZE[r.id] || 1)).toFixed(3) })).map(({ r, m }) => ({ id: r.id, kind: r.kind, outfit: OUTFIT(String(r.outfit)), wears: r.outfit, made: 'clachan', heightM: m(r.heightM), shoulderWidthM: m(r.shoulderWidthM), eyeHeightM: m(r.eyeHeightM), hipHeightM: m(r.hipHeightM), walkSpeedMps: m(r.walkSpeedMps), walkFastSpeedMps: m(r.walkFastSpeedMps), tris: Object.values(globalThis.nearStats[r.id]).reduce((a, b) => a + b, 0) })) }, null, 1) + '\n');
