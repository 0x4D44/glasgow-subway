// Instanced low-poly people (platform crowd, boarding/alighting streams).
import { mulberry32, clamp } from './util.js';
import { evenStrands, looseHairs, fitHair, fitScalp, roundHair, roundOnce, softFringe, fitHoseLegs, fitLegs, legFit, trimUnderSkirt, underShorts, trimUnderTop, trimUnderTrousers, trimWebbing, fillPinholes, countWebbing, fitShoes, armRig, armAxes, armClip, armProbe, pleatKilt, kiltSwing, sporranMade, hairColour } from './bodyfit.js';
import { ARM_OUT, ARM_DROP } from './armfit.js';
import { LEG_RADII } from './legradii.js';
import * as G from './gait.js';
import { readBody, GaitRig } from './gait_three.js';
import { STEER, angDiff, arrived, steerStep, turnToward } from './steer.js';
import { HoldRig, PipeRig, GripRig } from './hold_three.js';
import { VARIANTS as PHONE_VARIANTS } from './phone.js';
import { pickBag, fitBody, wearBag, stepBag, dropBag } from './bags.js';
import { makeHaggis, followStep, poseHaggis, poseLead } from './haggis.js';
import { BLINK, blinkStep, eyeRig, gazeStep, makeEyes, makeLids } from './blink.js';
import { buildSmile, smileMesh, mouthParts, texels } from './smile.js';
import { madeFace } from './madeface.js';
import { growCrop, CUTS } from './crophair.js';
import { lendCrop, thickenCrop, smoothHead, smoothClothes, faceDetail, poreCanvas, earColours, faceFrame, cheekOf, skinOf, retone, skinPars, skinMap, skinShade, skinToe, cropRoots, gatherTail } from './face.js';
import { EXPR, moodStep, chatStep } from './expr.js';
import { PROX, LOOK, chooseSpot, newAttention, attend } from './waiting.js';
import { LookRig } from './look_three.js';
import { foldRig, slimMade, puffGilet, foldUniforms, fabricOf, FOLD_VERT, FOLD_VERT_PARS, FOLD_FRAG_PARS } from './clothfold.js';
export const SKIN_SSS = { wrap: 0.45, col: [0.55, 0.22, 0.14], sheen: 0.15 };   // (sheen 0.15, was 0.22: an oily gloss on every face - face review 6) the skin's subsurface approximation (_skinShader)
/** the side light on people: xyz the way it comes from (world), w its strength. index.js sets it (_hallProbe): the halls' bake reaches people as an up/down hemisphere, the same on a
 *  chest, a back and both flanks, so nobody standing on a platform had a lit side and a shaded one ("flat, painted-on clothing", every blind review of the people to r255) */
export const FORM = { value: null };
/** how far a lamp's light wraps round the riders and the people in the halls (0 in the street, whose sun does not): the lamps are strips and rows of discs along the whole ceiling, lit here as points, and a
 *  back turned to its car's one point went from full light to near black along a hard, jagged edge (the piper's jacket - blind reviews r265, r266) */
export const WRAP = { value: 1 };
/** the halls' hemisphere on skin. The bake gives people more light from below than from above (govan: 1.55 to 1.17, the floor's level and the ceiling's), so jaws, nostrils and sockets were lit like foreheads and a
 *  face was one flat tone: here the light falls from above, and leans to its side (FORM) along a soft edge that red light carries further round than blue, the light that has been in the skin */
const SKIN_FORM = `{ vec3 nB = inverseTransformDirection( normal, viewMatrix ), nS = inverseTransformDirection( nonPerturbedNormal, viewMatrix ), kL = normalize( uForm.xyz * vec3( 1.0, 1.7, 1.0 ) + vec3( 0.0, 1e-4, 0.0 ) );
  vec3 kt = mix( vec3( dot( nB, kL ) ), vec3( dot( nS, kL ) ), vec3( 0.85, 0.4, 0.2 ) ), key = smoothstep( vec3( -0.75, -0.5, -0.45 ), vec3( 0.95 ), kt );
  irradiance *= mix( vec3( 1.0 ), mix( vec3( 0.44, 0.39, 0.4 ), vec3( 1.62, 1.6, 1.6 ), key ), min( 1.0, uForm.w * 2.0 ) );
  irradiance *= mix( vec3( 1.0 ), mix( vec3( 0.52, 0.46, 0.46 ), vec3( 1.34 ), smoothstep( vec3( -0.95, -0.85, -0.85 ), vec3( 0.75 ), vec3( mix( nB.y, nS.y, 0.5 ) ) ) ), uWrap ); }`;
/** the same for cloth: lit almost evenly from all round, a coat was "a smooth, inflated shell" (round r166, both reviewers): it is lit from the ceiling, folds and all, and shaded under the arm, the bust and the hem */
const CLOTH_FORM = `{ vec3 nC = inverseTransformDirection( normal, viewMatrix ); irradiance *= 1.0 + 1.35 * uForm.w * dot( nC, uForm.xyz );
  irradiance *= mix( 1.0, mix( 0.5, 1.36, smoothstep( -0.85, 0.75, nC.y ) ), uWrap ); }`;
const ROLL_OFF = `{ /* a rider's shoulder is an arm's length from a lamp that lights the whole bay: a black jacket went white there in a hard-edged patch (blind reviews r265). Past three quarters of full light it rolls off */
  float da = max( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), 0.01 ), de = max( reflectedLight.directDiffuse.r, max( reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b ) ) / da, dx = de - 0.75;
  if ( dx > 0.0 ) reflectedLight.directDiffuse *= ( 0.75 + dx / ( 1.0 + 2.5 * dx ) ) / de; }`;
export { AXIS, LAMPS };
/** cloth: floor, the least any cloth reflects (black wool is 3 - 4 %: the textures' blacks were 0, and a black dress drew as a hole, 4 of 255 all over); fuzz, the light the
 *  nap catches at the silhouette; fold, the relief of the creases, in metres; rough, the least roughness of woven cloth */
const HAIR_PRESS = { teen_hippy: { y: 1.565, k: 0.62, lo: 1.15, z: 0 } };
export const CLOTH = { floor: 0.03, fuzz: 0.5, fold: 0.0055, rough: 0.8 };   // (fold 7 mm under the saloon's strip lights drew trousers as wet leather)
export const SKIN_FACE = { cavity: 0.5, flush: [1.06, 0.84, 0.8], shine: 0.38, bump: 0.45, poreRepeat: 40 };   // how the skin shader uses face.js's terms: darkening in the cavities, the flush's tint, the shine's cut in roughness; the pores
/** the hair shells' cut-offs: layer k keeps the strands whose height (the shell texture's alpha) passes [0] + [1] * k */
/** the hair's blended second pass (_materialPasses): on, the faintest alpha it keeps, and its strength */
export const HAIR_LINED = /daisyhair1|80shairtex1/;   /* hairstyles given a solid inner layer (liningOf) */
const HAIR_FRINGE = { on: true, cut: 0, opacity: 1.0, beard: 0.45, beardCut: 0.72 };
/* hair cards that stand out from the cut as long shards: each listed hair picture's vertices beyond the k-th fraction of their distances from the hair's centre are drawn
   back toward it, a tidier crop of the same cards (blind reviews r157, r158: man_student's hair "a cluster of jagged polygon shards") */
const TWEED_REP = 160;   // herringbone ribs to the coat picture's width
/** the share of its usual full-detail people that every crowd draws: the frame-rate governor turns it down on a slow machine (governor.js) */
export const share = { hi: 1 };
export const GREY_EVEN = { curl_top_winston: [0.6, 0.36], fuzz_winston: [0.4, 0.8], bob_moira: [0.74, 0.8] };   // head: how far its strands are evened out (0 - 1), and the tone they come to
const HAIR_TAME = { 'hair_05.png': { keep: 0.5, pull: 0.3 } };   /* (keep 0.6, pull 0.4 still left shards - blind review r166) */
const HAIR_FINE = /hairtex1\.png$/;   /* the long, roped pictures (six people); 0.4 s each on a slow machine, so not all of them */
export const HAIR_SHELL_CUT = [0.42, 0.14];
export const HAIR_KK = { lobe1: 0.07, exp1: 140, shift1: 0.1, lobe2: 0.11, exp2: 36, shift2: -0.12, edge0: 0.06, edge1: 0.3, trans: 0.45, amb: 1.6, shellEdge0: 0.25, shellEdge1: 0.6, soft: 3.4, strand: 0.75, floor: 0.012, halo1: 0.22, halo2: 1.4, even: 0.75, locks: 0.8, relief: 0.0026, reliefP: 0.0011, axisZ: 0.045, sDark: 0.95, sFair: 0.62, sGrey: 0.42 };   // soft: the least mip level the cut's alpha is read from; strand: how far the painted strands' contrast is raised; halo: the two highlights under the light from above
   // (shellEdge: the shells fade as they turn edge-on too - at the silhouette they were dark crumbs, face review 5; trans, amb: light through the hair from behind and a lifted ambient, so the under-layers are not black slivers - face review 5) the hair's two strand highlights (_hairShader, Kajiya-Kay): a pale narrow one toward the root, a broad one in the hair's own colour toward the tip
export const BROW = { floor: 0.06, hue: [1, 0.68, 0.48], least: [0, 0.3, 0.14] };   // the brows' colour: the least its brightest channel may be (linear), the brown a near-black one leans to, the least green and blue against red
const HELD = { live: true };   // stepBag: read the hand as it is now, not as it was last drawn
export const SKIN_COAT = { coat: 0.16, rough: 0.36 };   // skin's second, sharper specular lobe (the oil on it), scaled by face.js's shine: forehead, nose, cheekbones, lips
export const EYE_WET = 0.42, EYE_WHITE = 0.74;   // (0.9: the room in the eye does not dim with the hall, so on a dark face the eyes glowed - blind A/B rounds 2 and 3, both judges. EYE_WHITE: a white of the eye reflects under half the light, in the shade of its lids)   // how strongly the eyes mirror their small room (_eyeRoom)
export const PET_OWNER = 'adult_string_vest';   // the man in the string vest walks a haggis (haggis.js)
import { AXIS, LAMPS, lampGLSL } from './lamps.js';
import { dressTee, undressTee, takePrint, releasePrint, printAtlas, teeColour, TEE } from './tees.js';
// ?gait=clip: the captured clip walk the game had before the procedural gait (to compare, and the baseline of research/people-motion-rubric.md)
const GRIP_T = 0.5;   // s: a rider's hand goes to the pole, and lets go of it, over this long (_gripStep)
/** upper arms drawn in: the flesh under the arm hung out half as far again as the arm is thick and met the dress at a notch, "a sausage-like bulge above the elbow" (reviews r164, both). What stands further from the bone than
 *  the arm is thick just over the elbow is drawn in to nearly that, as far as the point goes with the upper arm. Returns the points moved */
function slimArms(T, root) {
  let done = 0; root.traverse((m) => { if (!m.isSkinnedMesh || !/^skin_/.test((m.material && m.material.name) || '')) return; const g = m.geometry; if (g.userData.slimArms) return; g.userData.slimArms = true;
    const P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, nm = m.skeleton.bones.map((b) => b.name.replace(/_\d+$/, '')), v = new T.Vector3(), a = new T.Vector3();
    const jp = (i) => new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()).applyMatrix4(m.bindMatrixInverse);
    for (const sd of ['l', 'r']) { const iu = nm.indexOf('upperarm_' + sd), il = nm.indexOf('lowerarm_' + sd); if (iu < 0 || il < 0) continue; const A = jp(iu), E = jp(il), d = E.clone().sub(A), len = d.length(); d.normalize();
      const L = []; let el = 0; for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === iu) w += SW.getComponent(i, k); if (w < 0.05) continue; v.fromBufferAttribute(P, i).sub(A); const t = v.dot(d) / len; a.copy(v).addScaledVector(d, - t * len); const r = a.length(); L.push([i, w, t, r]); if (w > 0.4 && t > 0.85 && t < 0.97) el = Math.max(el, r); }
      if (!el) continue; for (const [i, w, t, r] of L) { const R = el * (1.0 + 0.16 * Math.min(1, Math.max(0, 1 - t))); if (r <= R) continue; const k = Math.min(1, w * 1.3) * Math.min(1, Math.max(0, (t + 0.05) / 0.25)), q = 1 - k * 0.92 * (r - R) / r; v.fromBufferAttribute(P, i).sub(A); a.copy(v).addScaledVector(d, - v.dot(d)); v.addScaledVector(a, q - 1).add(A); P.setXYZ(i, v.x, v.y, v.z); done++; } }
    P.needsUpdate = true; });
  return done;
}
/** The staff's hi-vis vest is painted on to the work suit (T-shirt and dungarees, one mesh) by whole triangles: it could only follow the dungarees' bib and straps, saw-toothed at the shoulder, and ended at the waist
 *  ("a cropped bib with jagged, torn shoulder straps" - blind reviews r165, both). It is drawn here point by point, where each point of the suit stands at rest: broad shoulders, a V neck, armholes along the sleeve,
 *  a hem over the hips, two bands round and two braces over, a zip and a bound edge. Returns the materials dressed */
function drawVest(T, root) {
  let top = -1e9, low = 1e9, done = 0; const suit = [];
  root.traverse((m) => { const n = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (!/^cloth_hivis|worksuit/.test(n)) return; suit.push(m);
    if (/^cloth_hivis_(?!band)/.test(n)) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > top) top = y; if (y < low) low = y; } } });
  if (top < low) return 0; const f = (x) => x.toFixed(4), lo = low - 0.125, H = top - low;
  for (const m of suit) { const g = m.geometry, mt = m.material, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    if (!g.attributes.vestP) { const P = g.attributes.position, A = new Float32Array(P.count * 4), arm = m.skeleton.bones.map((b) => /upperarm|lowerarm|hand/.test(b.name));
      for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (arm[SI.getComponent(i, k)]) w += SW.getComponent(i, k); A.set([P.getX(i), P.getY(i), P.getZ(i), w], i * 4); } g.setAttribute('vestP', new T.BufferAttribute(A, 4)); }
    if (mt._vestHook) continue; mt._vestHook = true; const own = /^cloth_hivis/.test(mt.name), prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
    mt.onBeforeCompile = function (sh, rr) { if (prev) prev.call(this, sh, rr); if (sh.vertexShader.indexOf('attribute vec4 vestP;') >= 0) return;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 vestP; varying vec4 vVest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvVest = vestP;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vVest; float vestIn = 0.0, vestSil = 0.0;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 p = vVest.xyz; float ax = abs( p.x ), front = step( p.z, - 0.02 ), aa = max( fwidth( p.y ), 0.0006 );
  /* metres inside each edge: hem, armhole (along the sleeve's own seam, by how far the arm carries the cloth), neck */
  float hem = p.y - ${f(lo)}, armh = ( 0.42 - vVest.w ) * 0.16, vy = mix( ${f(top - 0.035)}, ${f(low + H * 0.5)}, front ), neck = ( ax - 0.004 - 0.078 * clamp( ( p.y - vy ) / ( ${f(top - 0.02)} - vy ), 0.0, 1.0 ) ) * 0.93;
  if ( p.y < vy ) neck = 1.0;
  float d = min( min( hem, armh ), neck );
  vestIn = smoothstep( - 0.5 * aa, 0.5 * aa, d );
  float b1 = abs( p.y - ${f(low + H * 0.36)} ), b2 = abs( p.y - ${f(low + H * 0.36 - 0.165)} ), br = max( abs( ax - 0.105 ), ( ${f(low + H * 0.36)} - p.y ) );
  float bd = min( min( b1, b2 ), br ) - 0.024;
  vestSil = ( 1.0 - smoothstep( - 0.5 * aa, 0.5 * aa, bd ) ) * vestIn;
  vec3 org = vec3( 0.93, 0.155, 0.006 ); float wv = 0.96 + 0.04 * sin( p.x * 2400.0 ) * sin( p.y * 2400.0 ) * ( 1.0 - smoothstep( 0.0004, 0.0012, aa ) );
  org *= wv;
  org *= 1.0 - 0.45 * ( 1.0 - smoothstep( 0.009, 0.011, d ) );
  org *= 1.0 - 0.3 * ( 1.0 - smoothstep( 0.0008, 0.0022, abs( bd ) ) );
  vec3 c = mix( org, vec3( 0.50, 0.52, 0.53 ) * ( 0.95 + 0.05 * step( 0.5, fract( ( p.x + p.y ) * 160.0 ) ) ), vestSil );
  float zip = front * ( 1.0 - smoothstep( 0.0035, 0.0045, ax ) ) * step( p.y, vy ); c = mix( c, vec3( 0.035 ), zip );
  diffuseColor.rgb = mix( diffuseColor.rgb, c, vestIn ); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, mix( 0.62, 0.34, vestSil ), vestIn );')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix( metalnessFactor, 0.0, vestIn );'); };
    mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|vest1' + (own ? 'o' : '') + f(lo) + f(top); }; if (own) { mt.color.setRGB(0.014, 0.02, 0.055); mt.metalness = 0; } mt.needsUpdate = true; done++; }
  return done;
}
const ARM_FADE = 0.8, ARM_BONE = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;   // s: an arm that was up on a pole is lowered over this long, as a person lets go and drops the hand (POSE_FADE dropped it 0.6 m in 0.2 s - review 65)
const COAST_R = 0.34;   // m: a braking coast (v^2/2b, a few cm) may close on someone to this, centre to centre: held to 0.42 it was cancelled whenever the two were already that close, and boarders converging on a door stopped dead from 1.1 m/s (review 77 follow-up: 5 of 12 one-frame stops); _separate eases them back out to 0.42
const POSE_FADE = 0.4;   // s: a person handed over between crowds goes from their old pose to their new one in this long
export const SEAT_GIVE = 0.015;   // how far a person sinks into a train's cushion, m: seats are handed out at the cushion's top less this (index.js)
const SIT_SINK = 0.01;   // and how much further when their feet still hang (it was 6 cm, from a seat height already 6.5 cm low: short people sat 12 cm deep)
const LEG_DOWN = 12 * Math.PI / 180;   // the most a short person's thighs slope down to bring the feet to the floor (_legsDown): bodyfit.js's seated cloth lets go of a thigh sloping more than about 17 degrees, and the clips have up to 4 of their own
const LEGS_LEVEL = new Set(['girl_school_kilt']);   // whose thighs stay level all the same, and the feet hang: her kilt has a narrow fold at the waist that a sloping thigh draws out over the lap (tools/people_lap.mjs: 14 % at 12 degrees, over the limit from about 6)
const TOE_DROP = 14 * Math.PI / 180;   // feet that hang all the same are not held level
const SIT_FEET = 0.07;   // how far below the floor a seated person's soles may reach before they are lifted off the seat (people audit: 0.08)
const CLIP_WALK = typeof location !== 'undefined' && /[?&]gait=clip(&|$)/.test(location.search || '');
// ?phones=0: nobody uses a mobile phone (to compare; the walking metrics of research/people-motion-rubric.md are measured without them)
// ?bags=0: nobody carries a bag (bags.js)
const NO_BAGS = typeof location !== 'undefined' && /[?&]bags=0(&|$)/.test(location.search || '');
const NO_PHONES = typeof location !== 'undefined' && /[?&]phones=0(&|$)/.test(location.search || '');
const STEP_TURN = 1.6;   // rad/s: the turn on the spot of a rider stepping round (to sit, after standing up, at a new spot)
const trap = (t, T, a) => { if (t >= T) return 1; const v = 1 / (T - a); return t < a ? 0.5 * v * t * t / a : t < T - a ? v * (t - a / 2) : 1 - 0.5 * v * (T - t) ** 2 / a; };   // fraction of a move done at t of T, a s spent getting up to speed and as long slowing
const RISE_STEP_V = 0.55;   /* m/s: the fastest a standing rider is carried to a new spot by steps (handed over in the door vestibule, moved 0.54 m in 0.6 s, the gait fell behind and both feet floated 25 cm - review 79) */
const FLOOR_BONE = 0.025;   // m: the lowest a foot or ball-of-foot bone may be above the floor while sitting down or getting up (standing, they are at 2.5 - 4.5 cm)
const HOLD_IN = 0.9, HOLD_OUT = 0.75;   // (0.55 and 0.5 raised a phone to the ear at a peak 3 - 3.6 m/s, review 69: a reach to the ear takes nearer a second) s: the arms come up to the phone over HOLD_IN, and go back down over HOLD_OUT
const PHONE_USE = 0.25, PHONE_CALL = 0.28;   // the share of a standing grown-up's idle bouts spent on a phone, and of those the share that are a call (the rest are typing / reading)
const GAIT_IN = 0.2, GAIT_OUT = 0.35, GAIT_TAIL = 0.6;   // s: the gait is blended in over GAIT_IN, its upper body held GAIT_TAIL after the person stops (the last foot lands, the arms settle), then blended out over GAIT_OUT; the legs stay on the gait for good (feet that stay where they were planted)

const PALETTE = [0x2f3b52, 0x6b2d2d, 0x2d5a3b, 0x7a6a4f, 0x1f1f24, 0x8a4f7a, 0x3d6a8a, 0xb5523b, 0x56585c, 0xc0a040, 0x2a2a5a];
const SKIN = [0xf0c8a0, 0xd9a577, 0xa8714a, 0x7a4a2e, 0xf5d3b8];

/** smooths the heights of the open boundary loops in the lower 45% of a garment's bind-pose geometry (its hems), along each loop */
export function smoothHems(geo) {
  const P = geo.attributes.position, idx = geo.index; if (!P || !idx) return;
  geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, yc = y0 + 0.45 * (geo.boundingBox.max.y - y0);
  const kid = new Map(), keyOf = new Int32Array(P.count), keys = [];
  for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let v = kid.get(k); if (v === undefined) { v = keys.length; kid.set(k, v); keys.push([]); } keys[v].push(i); keyOf[i] = v; }
  const E = new Map(), I = idx.array;
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = keyOf[I[t + e]], b = keyOf[I[t + (e + 1) % 3]]; if (a === b) continue; const k = a < b ? a * 1e6 + b : b * 1e6 + a; E.set(k, (E.get(k) || 0) + 1); }
  const nb = new Map(); for (const [k, n] of E) { if (n !== 1) continue; const a = Math.floor(k / 1e6), b = k % 1e6; if (P.getY(keys[a][0]) > yc || P.getY(keys[b][0]) > yc) continue; for (const [u, v] of [[a, b], [b, a]]) { if (!nb.has(u)) nb.set(u, []); nb.get(u).push(v); } }
  const y0m = new Map(); for (const v of nb.keys()) y0m.set(v, P.getY(keys[v][0])); let y = new Map(y0m);
  for (let pass = 0; pass < 12; pass++) { const ny = new Map(); for (const [v, ns] of nb) { if (ns.length !== 2) { ny.set(v, y.get(v)); continue; } ny.set(v, 0.5 * y.get(v) + 0.25 * (y.get(ns[0]) + y.get(ns[1]))); } y = ny; }   /* (a full average: clamping to never-raise kept the downward teeth, and neighbours already cover the body there) */
  for (const [v, yy] of y) for (const i of keys[v]) P.setY(i, yy);
  P.needsUpdate = true; geo.computeBoundingSphere();
}

/** a pair of shorts was made as two whole garments a centimetre apart, one inside the other; bent at the hip on a seat they crossed, and the hem showed as a row of dark teeth (blind reviews r243 - r266).
 *  Only the outer is kept (tuckedIn draws the shirt in behind its waistband). Returns the triangles dropped */
export function outerShell(geo) {
  const P = geo.attributes.position, I = geo.index; if (!P || !I || geo.userData.outerShell != null) return geo.userData.outerShell || 0;
  const id = new Map(), K = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let v = id.get(k); if (v === undefined) id.set(k, v = id.size); K[i] = v; }
  const nt = I.count / 3, pt = (t, e) => { const i = I.getX(t * 3 + e); return [P.getX(i), P.getY(i), P.getZ(i)]; };
  const pieces = (byEdge) => {   /* joined where they share a point; or, where two layers touch at a point, only along edges */
    const par = Int32Array.from({ length: nt }, (_, i) => i), root = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, E = new Map(), C = new Map();
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = K[I.getX(t * 3 + e)], b = K[I.getX(t * 3 + (e + 1) % 3)]; if (a === b) continue; const k = !byEdge ? a : a < b ? a * 1e6 + b : b * 1e6 + a, q = E.get(k); if (q === undefined) E.set(k, t); else par[root(t)] = root(q); }
    for (let t = 0; t < nt; t++) { const q = root(t); let o = C.get(q); if (!o) C.set(q, o = { q, n: 0, v: 0, y0: 9, y1: -9 }); const [a, b, c] = [pt(t, 0), pt(t, 1), pt(t, 2)]; o.n++; for (const p of [a, b, c]) { o.y0 = Math.min(o.y0, p[1]); o.y1 = Math.max(o.y1, p[1]); }
      o.v -= ((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 6 * (a[1] + b[1] + c[1] - 3 * mid); }   /* (its volume, about the height of its middle: open at the waist and hems, which are level) */
    const big = [...C.values()].filter((o) => o.n > nt * 0.2 && o.v > 0).sort((a, b) => b.v - a.v); return big.length === 2 && Math.abs(big[0].y0 - big[1].y0) < 0.08 ? { root, big } : null; };
  geo.computeBoundingBox(); const mid = (geo.boundingBox.min.y + geo.boundingBox.max.y) / 2, two = pieces(false) || pieces(true); geo.userData.outerShell = 0; if (!two) return 0; const { root, big } = two;
  const keep = []; for (let t = 0; t < nt; t++) { const ix = [I.getX(t * 3), I.getX(t * 3 + 1), I.getX(t * 3 + 2)]; if (root(t) !== big[1].q) keep.push(...ix); }
  geo.setIndex(keep); return geo.userData.outerShell = nt - keep.length / 3;
}

/** the open edges of a garment as loops of vertex indices in order, each with its lowest and highest point */
function openLoops(geo) {
  const P = geo.attributes.position, I = geo.index, key = (i) => Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4), E = new Map(), next = new Map(), out = [], seen = new Set();
  for (let t = 0; t < I.count; t += 3) for (let e = 0; e < 3; e++) { const a = I.getX(t + e), b = I.getX(t + (e + 1) % 3), A = key(a), B = key(b); if (A === B) continue; const k = A < B ? A + '|' + B : B + '|' + A, q = E.get(k); if (q) q.n++; else E.set(k, { n: 1, a, A, B }); }
  const open = [...E.values()].filter((q) => q.n === 1); for (const q of open) next.set(q.A, q);
  for (const q of open) { if (seen.has(q)) continue; const v = []; let o = q; while (o && !seen.has(o)) { seen.add(o); v.push(o.a); o = next.get(o.B); } const ys = v.map((i) => P.getY(i)); out.push({ v, y0: Math.min(...ys), y1: Math.max(...ys) }); }
  return out;
}
/** a ragged edge drawn level: an open edge that goes once round the body is laid on a smooth curve (a mean, and one and two waves round), top for a waistband (raised to the upper of its
 *  points: let down, the hips would come through), else the lowest edge, a jumper's hem (through the middle of them). all: past every one of them (the skin under
 *  the leggings was cut away tooth for tooth, and a tooth let down left a hole). Edges that wander more than reach are not such an edge. Vertices moved */
export function levelEdge(geo, top, wide = 0.15, reach = 0.1, all = false) {
  const mark = top ? 'levelTop' : 'levelled'; if (geo.userData[mark] || !geo.index) return 0; geo.userData[mark] = true; geo.computeBoundingBox(); const b = geo.boundingBox, P = geo.attributes.position, H = b.max.y - b.min.y; let n = 0;
  for (const l of openLoops(geo)) { const m = l.v.length; if (m < 10 || l.y1 - l.y0 > reach || l.y1 - l.y0 < 0.006 || (top ? l.y0 < b.min.y + 0.7 * H : l.y1 > b.min.y + 0.3 * H)) continue; let cx = 0, cz = 0, x0 = 9, x1 = -9; for (const i of l.v) { cx += P.getX(i) / m; cz += P.getZ(i) / m; x0 = Math.min(x0, P.getX(i)); x1 = Math.max(x1, P.getX(i)); } if (x1 - x0 < wide) continue;
    const F = l.v.map((i) => { const a = Math.atan2(P.getX(i) - cx, P.getZ(i) - cz); return [1, Math.cos(a), Math.sin(a), Math.cos(2 * a), Math.sin(2 * a)]; }), A = Array.from({ length: 5 }, () => new Array(6).fill(0));
    F.forEach((q, k) => { for (let r = 0; r < 5; r++) { for (let c = 0; c < 5; c++) A[r][c] += q[r] * q[c]; A[r][5] += q[r] * P.getY(l.v[k]); } }); for (let r = 0; r < 5; r++) A[r][r] += 0.02 * m;
    for (let r = 0; r < 5; r++) { for (let q = r + 1; q < 5; q++) { const w = A[q][r] / A[r][r]; for (let c = r; c < 6; c++) A[q][c] -= w * A[r][c]; } } const K = new Array(5); for (let r = 4; r >= 0; r--) { let v = A[r][5]; for (let c = r + 1; c < 5; c++) v -= A[r][c] * K[c]; K[r] = v / A[r][r]; }
    const Y = F.map((q) => q.reduce((v, x, r) => v + x * K[r], 0)), D = l.v.map((i, k) => P.getY(i) - Y[k]).sort((x, y) => x - y), up = all ? (top ? D[m - 1] : D[0]) : top ? Math.max(0, D[Math.floor(m * 0.8)]) : 0, to = new Map(), key = (i) => Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4);
    l.v.forEach((i, k) => to.set(key(i), Y[k] + up)); const hit = []; for (let i = 0; i < P.count; i++) { const y = to.get(key(i)); if (y !== undefined) hit.push([i, y]); } for (const [i, y] of hit) { P.setY(i, y); n++; } }
  if (n) { P.needsUpdate = true; geo.computeBoundingSphere(); } return n;
}
/** each leg of a pair of shorts closed off inside, 10 cm up from its hem: on a seated rider one looks up the leg, past the thigh, and the tail of the shirt was seen in there */
export function hemCaps(THREE, geo, up = 0.1) {
  if (geo.userData.hemCaps) return 0; geo.userData.hemCaps = true; geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, yc = y0 + 0.45 * (geo.boundingBox.max.y - y0), P = geo.attributes.position, n0 = P.count, add = [], tri = [];
  for (const l of openLoops(geo)) { if (l.v.length < 8 || l.y1 > yc) continue; let cx = 0, cz = 0, cy = 0; for (const i of l.v) { cx += P.getX(i) / l.v.length; cy += P.getY(i) / l.v.length; cz += P.getZ(i) / l.v.length; }
    const b = n0 + add.length, m = l.v.length; add.push([l.v[0], cx, cy + up, cz]); for (const i of l.v) add.push([i, cx + (P.getX(i) - cx) * 0.86, P.getY(i) + up, cz + (P.getZ(i) - cz) * 0.86]);
    let area = 0; for (let k = 0; k < m; k++) { const i = l.v[k], j = l.v[(k + 1) % m]; area += (P.getZ(i) - cz) * (P.getX(j) - cx) - (P.getX(i) - cx) * (P.getZ(j) - cz); }   /* (over 0: anticlockwise from above, so the cap faces up and is seen from its shaded back) */
    for (let k = 0; k < m; k++) { const p = b + 1 + k, q = b + 1 + (k + 1) % m; tri.push(b, area > 0 ? p : q, area > 0 ? q : p); } }
  if (!add.length) return 0;
  for (const nm of Object.keys(geo.attributes)) { const A = geo.attributes[nm], it = A.itemSize, src = A.isInterleavedBufferAttribute ? A.data.array : A.array, stride = A.isInterleavedBufferAttribute ? A.data.stride : it, off = A.isInterleavedBufferAttribute ? A.offset : 0, arr = new src.constructor((n0 + add.length) * it);
    for (let i = 0; i < n0; i++) for (let c = 0; c < it; c++) arr[i * it + c] = src[i * stride + off + c]; add.forEach(([i], j) => { for (let c = 0; c < it; c++) arr[(n0 + j) * it + c] = src[i * stride + off + c]; });
    const B = new THREE.BufferAttribute(arr, it, A.normalized); if (nm === 'position') add.forEach((v, j) => B.setXYZ(n0 + j, v[1], v[2], v[3])); geo.setAttribute(nm, B); }
  geo.setIndex([...geo.index.array, ...tri]); return tri.length / 3;
}
/** the legs of a pair of shorts were tubes standing 3 - 4 cm off the thigh all round: on a seat they jutted over the knees like drainpipes. The front of each leg is laid on the thigh and the slack left
 *  to the back, where it hangs, seated or standing: the leg is carried back by the gap at its front, all of it at the hem and none of it at the crotch. geo, skin: geometries in one bind pose, the skin with
 *  its thighs whole (legsUp). Returns the mean distance at the hem */
export function restHems(geo, skin, left = 0.002) {
  if (geo.userData.rested || !skin.userData.legsUp || !geo.index) return 0; geo.userData.rested = true; const Q = geo.attributes.position, P = skin.attributes.position, used = new Set(geo.index.array); let y0 = 1e9; for (const i of used) y0 = Math.min(y0, Q.getY(i));
  let mean = 0; const n = Q.count, dz = new Float32Array(n);
  for (const sg of [-1, 1]) { const front = (G, I, y) => { let z = 1e9; for (let t = 0; t < I.count; t += 3) for (let e = 0; e < 3; e++) { const a = I.getX(t + e), b = I.getX(t + (e + 1) % 3), ya = G.getY(a), yb = G.getY(b); if ((ya - y) * (yb - y) >= 0) continue; const u = (y - ya) / (yb - ya), x = G.getX(a) + (G.getX(b) - G.getX(a)) * u; if (x * sg > 0.005 && x * sg < 0.21) z = Math.min(z, G.getZ(a) + (G.getZ(b) - G.getZ(a)) * u); } return z; };
    const H = [0.012, 0.03, 0.05, 0.07, 0.09, 0.11], gap = H.map((h) => front(P, skin.index, y0 + h) - front(Q, geo.index, y0 + h)); let s0 = 1e9; H.forEach((h, k) => { if (Math.abs(gap[k]) < 0.2) s0 = Math.min(s0, (gap[k] - left) / (1 - h / 0.2)); }); if (s0 > 1e8 || s0 <= 0) continue; s0 = Math.min(s0, 0.05); mean += s0 / 2;
    for (let i = 0; i < n; i++) if (Q.getX(i) * sg > 0) { const u = Math.max(0, 1 - (Q.getY(i) - y0) / 0.2), edge = Math.min(1, Math.abs(Q.getX(i)) / 0.012); dz[i] = s0 * Math.min(1, u) * (u > 0.4 ? 1 : edge); } }
  for (let i = 0; i < n; i++) if (dz[i]) Q.setZ(i, Q.getZ(i) + dz[i]); Q.needsUpdate = true; geo.computeBoundingSphere(); return mean;
}
/** the seat of a pair of shorts was the body's own shape, cleft and all, like a coat of paint ("man in shorts with a bulging seat": both reviews r139). Cloth spans a hollow: the back is laid from cheek to cheek, and
 *  from the waistband to the fullest point and on down to the hem, and what still stands out is let in by `ease` (there is no skin left behind it: trimUnderTrousers). What lies inside, a shirt's tail, goes in with it. geo, inner: shorts and the rest in one bind pose, facing -z.
 *  Returns the most any point moved */
export function hangSeat(geo, inner = [], ease = 0.3) {
  if (geo.userData.seatHung || !geo.index) return 0; geo.userData.seatHung = true; const P = geo.attributes.position, I = geo.index, used = new Set(I.array), c = 0.006, NX = 88, X0 = -NX * c / 2; let y0 = 9, y1 = -9, zm = 0; for (const i of used) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); zm += P.getZ(i) / used.size; }
  const NY = Math.ceil((y1 - y0) / c), B = new Float32Array(NX * NY).fill(-9), D = new Float32Array(NX * NY);
  for (let t = 0; t < I.count; t += 3) { const [i, j, k] = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], ax = P.getX(i), ay = P.getY(i), bx = P.getX(j), by = P.getY(j), cx = P.getX(k), cy = P.getY(k), d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
    for (let v = Math.max(0, Math.floor((Math.min(ay, by, cy) - y0) / c - 0.5)); v <= Math.min(NY - 1, Math.ceil((Math.max(ay, by, cy) - y0) / c - 0.5)); v++) for (let u = Math.max(0, Math.floor((Math.min(ax, bx, cx) - X0) / c - 0.5)); u <= Math.min(NX - 1, Math.ceil((Math.max(ax, bx, cx) - X0) / c - 0.5)); u++) {
      const x = X0 + (u + 0.5) * c, y = y0 + (v + 0.5) * c, p = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, q = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, r = 1 - p - q; if (p < -1e-3 || q < -1e-3 || r < -1e-3) continue; const z = p * P.getZ(i) + q * P.getZ(j) + r * P.getZ(k); if (z > B[v * NX + u]) B[v * NX + u] = z; } }
  let cr = NY - 1; while (cr > 0 && B[cr * NX + NX / 2] < -8) cr--; while (cr > 0 && B[(cr - 1) * NX + NX / 2] > -8) cr--;   /* the crotch: as far down as the middle goes */
  const T = Float32Array.from(B), over = (ix) => { const h = []; for (const q of ix) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((T[b[0]] - T[a[0]]) * (q[1] - a[1]) <= (T[q[0]] - T[a[0]]) * (b[1] - a[1])) h.pop(); else break; } h.push(q); } const out = []; let k = 0; for (const q of ix) { while (k < h.length - 2 && h[k + 1][1] < q[1]) k++; const a = h[k], b = h[Math.min(k + 1, h.length - 1)]; out.push(b[1] > a[1] ? T[a[0]] + (T[b[0]] - T[a[0]]) * (q[1] - a[1]) / (b[1] - a[1]) : T[a[0]]); } return out; };   /* the line a taut cloth takes over a row of points */
  for (let v = cr; v < NY; v++) { const ix = [], w = 0.92 * Math.min(1, (v - cr) * c / 0.05); for (let u = 0; u < NX; u++) if (B[v * NX + u] > -8 && Math.abs(X0 + (u + 0.5) * c) < 0.13) ix.push([v * NX + u, u]); if (ix.length < 4) continue; const e = over(ix); ix.forEach((q, k) => { T[q[0]] += w * (e[k] - T[q[0]]); }); }
  D.set(B); const tops = new Float32Array(NX); for (let u = 0; u < NX; u++) { const ix = []; for (let v = NY - 1; v >= 0 && (B[v * NX + u] > -8 || !ix.length); v--) if (B[v * NX + u] > -8) ix.unshift([v * NX + u, v]); if (ix.length < 6) continue; const e = over(ix), a = ix[0], b = ix[ix.length - 1]; tops[u] = b[1];
    ix.forEach((q, k) => { let z = T[q[0]] + 0.9 * (e[k] - T[q[0]]); const ch = T[a[0]] + (T[b[0]] - T[a[0]]) * (q[1] - a[1]) / (b[1] - a[1]), up = Math.min(1, Math.max(0, (q[1] - cr) * c / 0.04)); if (z > ch) z = Math.max(z - (z - ch) * ease * up, up < 1 ? B[q[0]] - 0.02 * up : -9); D[q[0]] = z; }); }
  { const V = Float32Array.from(D), full = (v, u, n) => { for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const a = v + y, b = u + x; if (a < 0 || a >= NY || b < 0 || b >= NX || B[a * NX + b] < -8) return false; } return true; };   /* the new surface smoothed where it is whole; its edges only follow */
    for (let r = 0; r < 4; r++) { const S = Float32Array.from(D); for (let v = 1; v < NY - 1; v++) for (let u = 1; u < NX - 1; u++) if (B[v * NX + u] > -8 && full(v, u, 1)) { let a = 0; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) a += S[(v + y) * NX + u + x]; D[v * NX + u] = a / 9; } }
    for (let v = 0; v < NY; v++) for (let u = 0; u < NX; u++) { const k = v * NX + u; if (B[k] < -8) { D[k] = 0; continue; } const d = (full(v, u, 3) && Math.abs(X0 + (u + 0.5) * c) < 0.12 ? D[k] : V[k]) - B[k], h = Math.max(0, tops[u] - v) * c, f = Math.min(1, h / 0.075); D[k] = d < 0 ? d * f * f * (3 - 2 * f) : d * Math.min(1, h / 0.02); } }   /* (the waistband stays where the shirt is tucked into it) */
  for (let r = 0; r < 2; r++) { const S = Float32Array.from(D); for (let v = 1; v < NY - 1; v++) for (let u = 1; u < NX - 1; u++) { if (B[v * NX + u] < -8) continue; let a = 0, n = 0; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const k = (v + y) * NX + u + x; if (B[k] > -8) { a += S[k]; n++; } } D[v * NX + u] = a / n; } }
  const at = (F, x, y) => { const u = (x - X0) / c - 0.5, v = (y - y0) / c - 0.5; let a = 0, n = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = Math.floor(u) + i, q = Math.floor(v) + j; if (p < 0 || q < 0 || p >= NX || q >= NY || B[q * NX + p] < -8) continue; const w = Math.abs(1 - i - (u - Math.floor(u))) * Math.abs(1 - j - (v - Math.floor(v))) + 1e-6; a += F[q * NX + p] * w; n += w; } return n ? a / n : null; };
  for (const g of inner) { if (g === geo) continue; const Q = g.attributes.position; let n = 0; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i); if (y > y1 + 0.004 || y < y0 + (cr + 2) * c || z <= zm) continue; const d = at(D, x, Math.min(y, y1 - c)), b = at(B, x, Math.min(y, y1 - c)); if (d == null || b - zm < 0.01 || z > b + 0.002) continue; const w = Math.min(1, (z - zm) / (b - zm)), to = zm + (z - zm) * Math.min(1, (b + d * w * w * (3 - 2 * w) - 0.007 - zm) / (z - zm)); if (to < z) { Q.setZ(i, Math.max(zm, to)); n++; } } if (n) Q.needsUpdate = true; }
  let most = 0; const moved = new Set(); for (const i of used) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = at(D, x, y), b = at(B, x, y); if (d == null || z <= zm || b - zm < 0.01) continue; let w = Math.min(1, (z - zm) / (b - zm)); w = w * w * (3 - 2 * w); if (Math.abs(d * w) < 2e-4) continue; P.setZ(i, z + d * w); moved.add(i); most = Math.max(most, Math.abs(d * w)); }
  if (!moved.size) return 0; P.needsUpdate = true; geo.computeBoundingSphere(); const N = geo.attributes.normal; if (!N) return most;
  const key = (i) => Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4), M = new Map(); for (let t = 0; t < I.count; t += 3) { const v = [0, 1, 2].map((e) => { const i = I.getX(t + e); return [P.getX(i), P.getY(i), P.getZ(i), i]; }), e1 = [0, 1, 2].map((k) => v[1][k] - v[0][k]), e2 = [0, 1, 2].map((k) => v[2][k] - v[0][k]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; for (const q of v) { const k = key(q[3]), m = M.get(k); if (m) { m[0] += n[0]; m[1] += n[1]; m[2] += n[2]; } else M.set(k, n.slice()); } }
  for (const i of moved) { const n = M.get(key(i)), l = Math.hypot(...n) || 1; if (n[0] * N.getX(i) + n[1] * N.getY(i) + n[2] * N.getZ(i) < 0) continue; N.setXYZ(i, n[0] / l, n[1] / l, n[2] / l); } N.needsUpdate = true; return most;
}
/** a shirt tucked in behind the waistband of a pair of shorts: the two crossed each other round the waist in a ragged line on everyone in a tee and shorts (blind reviews r265: "ragged white T-shirt hem").
 *  The waistband's edge is evened out, and what there is of the shirt from 3 cm over it down is drawn in inside it and let down a little; the body's skin behind that band, which could then come through the shirt, is dropped. shorts, tops, skins: meshes in one bind pose */
export function tuckedIn(shorts, tops, skins = []) {
  const g = shorts.geometry; if (g.userData.tucked) return 0; g.userData.tucked = true; g.computeBoundingBox(); const Q = g.attributes.position, yh = g.boundingBox.max.y, ring = openLoops(g).filter((l) => l.y1 > yh - 0.08 && l.v.length > 12).sort((a, b) => b.v.length - a.v.length)[0]; if (!ring) return 0;
  const n = ring.v.length; let ys = ring.v.map((i) => Q.getY(i)); const at0 = ring.v.map((i) => [Q.getX(i), Q.getY(i), Q.getZ(i)]);
  for (let k = 0; k < 10; k++) ys = ys.map((y, i) => 0.5 * y + 0.25 * (ys[(i + 1) % n] + ys[(i + n - 1) % n]));
  for (let i = 0; i < Q.count; i++) for (let k = 0; k < n; k++) { const a = at0[k]; if (Math.abs(Q.getX(i) - a[0]) < 1e-4 && Math.abs(Q.getY(i) - a[1]) < 1e-4 && Math.abs(Q.getZ(i) - a[2]) < 1e-4) { Q.setY(i, ys[k]); break; } } Q.needsUpdate = true;
  let cx = 0, cz = 0; for (const a of at0) { cx += a[0] / n; cz += a[2] / n; }
  const S = 64, R = new Array(S).fill(0), Y = new Array(S).fill(0), W = new Array(S).fill(0); for (let k = 0; k < n; k++) for (let u = 0; u < 1; u += 0.1) { const a = at0[k], b = at0[(k + 1) % n], x = a[0] + (b[0] - a[0]) * u - cx, z = a[2] + (b[2] - a[2]) * u - cz, s = Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * S) % S; R[s] += Math.hypot(x, z); Y[s] += ys[k] + (ys[(k + 1) % n] - ys[k]) * u; W[s]++; }
  let last = W.findIndex((w) => w > 0); if (last < 0) return 0; for (let k = 0; k < S; k++) { const s = (last + 1) % S; if (W[s]) { R[s] /= W[s]; Y[s] /= W[s]; W[s] = 1; } else { R[s] = R[last]; Y[s] = Y[last]; } last = s; }
  let moved = 0;
  for (const m of tops) { const P = m.geometry.attributes.position, SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, arm = m.skeleton.bones.map((b) => /arm|hand|clavicle/.test(b.name)); if (m.geometry.userData.tucked) continue; m.geometry.userData.tucked = true;
    for (let i = 0; i < P.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) w += SW.getComponent(i, c); if (w > 0.3) continue;
      const x = P.getX(i) - cx, z = P.getZ(i) - cz, s = Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * S) % S, h = P.getY(i) - Y[s]; if (h > 0.04) continue; const u = Math.min(1, Math.max(0, (0.04 - h) / 0.04)), r0 = Math.hypot(x, z) || 1e-6, r1 = Math.min(r0, R[s] + 0.007 + 0.02 * (1 - u));   /* (the waistband itself is drawn 2.4 cm out: the shorts' shader) */
      P.setXYZ(i, cx + x * r1 / r0, P.getY(i) - 0.03 * u, cz + z * r1 / r0); moved++; }
    P.needsUpdate = true; }
  for (const m of tops.length ? skins : []) { const g2 = m.geometry, P = g2.attributes.position, I = g2.index, SI = g2.attributes.skinIndex, SW = g2.attributes.skinWeight, arm = m.skeleton.bones.map((b) => /arm|hand|clavicle|thumb|index|middle|ring|pinky/.test(b.name)), keep = []; if (!I || g2.userData.tucked) continue; g2.userData.tucked = true;
    const hid = (i) => { const s = Math.floor((Math.atan2(P.getX(i) - cx, P.getZ(i) - cz) / (2 * Math.PI) + 1) * S) % S, h = P.getY(i) - Y[s]; if (h < -0.16 || h > 0.07) return false; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)] && SW.getComponent(i, c) > 0.02) return false; return true; };
    for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(hid(a) && hid(b) && hid(c))) keep.push(a, b, c); } if (keep.length < I.count) g2.setIndex(keep); }
  return moved;
}

/** close-fitting shorts lie a few millimetres over the thigh, and at full stride the skin came through them in torn patches (blind reviews r267, shot 01): the skin that is always behind them, from 2 cm
 *  over the leg hems to 2 cm under the waistband, is dropped. shorts, skins: meshes in one bind pose. Returns the triangles dropped */
/** carries the pieces' edge colours out over a picture's flat orange ground (244, 100, 4): averaged down a pyramid from the pixels that are cloth, then back up into those that are not */
export function padGround(t) {
  const im = t.image, W = im.width, H = im.height; if (!W || !H) return 0; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const id = g.getImageData(0, 0, W, H), D = id.data, bg = new Uint8Array(W * H); let n = 0; for (let i = 0; i < W * H; i++) if (D[i * 4] > 222 && Math.abs(D[i * 4 + 1] - 102) < 22 && D[i * 4 + 2] < 34) { bg[i] = 1; n++; } if (n < W * H * 0.08) return 0;
  const lv = [{ w: W, h: H, d: new Float32Array(W * H * 4) }], d0 = lv[0].d;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = (y * W + x) * 4, z = D[e] - (D[e + 1] + D[e + 2]) / 2 > 20 ? 6 : 2; let b = 0; for (let v = -z; v <= z && !b; v++) for (let u = -z; u <= z && !b; u++) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < W && Y < H) b = bg[Y * W + X]; } const i = (y * W + x) * 4; if (!b) { d0[i] = D[i]; d0[i + 1] = D[i + 1]; d0[i + 2] = D[i + 2]; d0[i + 3] = 1; } }   /* (two pixels in from the ground's edge, six where the pixel is reddish: the JPEG runs them together) */
  while (lv[lv.length - 1].w > 1 && lv[lv.length - 1].h > 1) { const a = lv[lv.length - 1], w = a.w >> 1, h = a.h >> 1, d = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; let k = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = ((y * 2 + v) * a.w + x * 2 + u) * 4; if (a.d[q + 3]) { k++; for (let c = 0; c < 3; c++) d[o + c] += a.d[q + c]; } } if (k) { for (let c = 0; c < 3; c++) d[o + c] /= k; d[o + 3] = 1; } } lv.push({ w, h, d }); }
  for (let l = lv.length - 2; l >= 0; l--) { const a = lv[l], b = lv[l + 1]; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const o = (y * a.w + x) * 4; if (a.d[o + 3]) continue; const q = (Math.min(b.h - 1, y >> 1) * b.w + Math.min(b.w - 1, x >> 1)) * 4; for (let c = 0; c < 3; c++) a.d[o + c] = b.d[q + c]; a.d[o + 3] = 1; } }
  for (let i = 0; i < W * H * 4; i += 4) { D[i] = d0[i]; D[i + 1] = d0[i + 1]; D[i + 2] = d0[i + 2]; } g.putImageData(id, 0, 0); t.dispose(); t.image = cv; t.needsUpdate = true; return n;
}
/** tartans for the pleated minis: the sett's stripes, colour and threads, from one pivot to the other (woven out and back) */
const MINI_TARTAN = {
  woman_mini: { rep: 21, sett: [['#0c1018', 6], ['#17502f', 34], ['#0c1018', 5], ['#c9b458', 3], ['#0c1018', 5], ['#17502f', 20], ['#0d1112', 14], ['#152348', 30], ['#0c1018', 4], ['#152348', 7]] },
  teen_skirt: { rep: 21, sett: [['#8f1a20', 44], ['#1b2a52', 8], ['#0f1013', 10], ['#c9b458', 2], ['#0f1013', 4], ['#e6e2d8', 2], ['#0f1013', 4], ['#1f4a30', 18], ['#8f1a20', 8], ['#0f1013', 3], ['#8f1a20', 5], ['#e6e2d8', 2], ['#8f1a20', 18]] } };
/** and for the kilts, the trews and the sash, which were four pictures at 4 mm to the pixel, one of them a bright blue check: a dark green one of the Black Watch kind, a red one, a school's navy and green, and greys */
const KILT_SETT = { green: { rep: 1, sett: [['#0b0e13', 4], ['#1a2747', 14], ['#0b0e13', 3], ['#1a2747', 3], ['#0b0e13', 12], ['#1b4430', 20], ['#0b0e13', 4], ['#1b4430', 4]] },
  red: { rep: 1, sett: [['#861a20', 24], ['#26345a', 5], ['#121317', 7], ['#b99a45', 2], ['#121317', 3], ['#cfcabd', 1], ['#121317', 3], ['#27513a', 11], ['#861a20', 5], ['#cfcabd', 1], ['#861a20', 2]] },
  school: { rep: 1, sett: [['#1b2440', 20], ['#0e1118', 4], ['#24463a', 14], ['#0e1118', 3], ['#a9a596', 1], ['#0e1118', 3], ['#24463a', 10], ['#1b2440', 7], ['#77262b', 2]] },
  grey: { rep: 1, sett: [['#2b2d31', 22], ['#6b6e73', 5], ['#17181b', 9], ['#8d8f92', 2], ['#17181b', 5], ['#4b4e54', 15], ['#17181b', 4], ['#5d2a30', 2]] } };
const KILT_TARTAN = { man_highland: 'green', boy_kilt: 'green', adult_piper: 'red', girl_school_kilt: 'school', man_kilt_casual: 'grey' }, FLAT_TARTAN = { man_trews: 'school', woman_sash: 'red' };
/** a coarse closed shape rounded: every triangle cut in four twice over, each new point stood out to the curve its ends' normals ask for (PN triangles' midpoint), and laid with a picture 16 cm across by its own place */
function roundOut(THREE, m) {
  if (m.geometry.userData.rounded) return; let g = m.geometry; if (!g.index) return; const nm = ['position', 'skinIndex', 'skinWeight'].filter((k) => g.attributes[k]);
  /* one point to a place, or the seams open */
  const P = g.attributes.position, key = new Map(), V = [], of = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 5000)).join(); if (!key.has(k)) { key.set(k, V.length); V.push(nm.map((a) => { const A = g.attributes[a], o = []; for (let c = 0; c < A.itemSize; c++) o.push(A.getComponent(i, c)); return o; })); } of.push(key.get(k)); }
  let I = Array.from(g.index.array, (i) => of[i]); const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norms = () => { const N = V.map(() => [0, 0, 0]); for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [V[I[t]][0], V[I[t + 1]][0], V[I[t + 2]][0]], u = sub(b, a), v = sub(c, a), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) N[I[t + k]][j] += n[j]; } return N.map((n) => { const l = Math.hypot(...n) || 1; return n.map((v) => v / l); }); };
  for (let pass = 0; pass < 2; pass++) { const N = norms(), mid = new Map(), J = []; const half = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mid.has(k)) return mid.get(k); const A = V[a], B = V[b], d = sub(B[0], A[0]), wa = dot(d, N[a]), wb = -dot(d, N[b]), v = A.map((x) => x.slice()); v[0] = A[0].map((x, j) => (x + B[0][j]) / 2 - (wa * N[a][j] + wb * N[b][j]) / 8); mid.set(k, V.length); V.push(v); return V.length - 1; };
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; if (a === b || b === c || a === c) continue; const x = half(a, b), y = half(b, c), z = half(c, a); J.push(a, x, z, x, b, y, z, y, c, x, y, z); } I = J; }
  const N = norms(), o = new THREE.BufferGeometry(), T = { position: Float32Array, skinIndex: Uint16Array, skinWeight: Float32Array }; nm.forEach((a, k) => o.setAttribute(a, new THREE.BufferAttribute(T[a].from(V.flatMap((v) => v[k])), g.attributes[a].itemSize)));
  o.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N.flat()), 3)); o.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(V.flatMap((v) => [(v[0][0] * 0.35 + v[0][2]) / 0.16, v[0][1] / 0.16])), 2)); o.setIndex(I); o.userData = { ...g.userData, rounded: true }; o.computeBoundingSphere(); o.computeBoundingBox(); m.geometry = o;
}
/** one repeat of a tartan in a 2/2 twill, two pixels to the thread, on a repeating mipped picture */
function tartanTile(THREE, T) {
  const half = []; for (const [h, n] of T.sett) for (let k = 0; k < n; k++) half.push(parseInt(h.slice(1), 16)); const line = half.concat(half.slice().reverse()), n = line.length, N = 512;
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), im = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = Math.floor(x / N * n), b = Math.floor(y / N * n), over = ((a + b) & 3) < 2, c = line[over ? a : b], o = (y * N + x) * 4;
    const edge = over ? (x / N * n) % 1 : (y / N * n) % 1, l = (over ? 1.05 : 0.93) * (0.8 + 0.8 * edge * (1 - edge));   /* (each thread a little round, the warp proud of the weft) */
    im.data[o] = Math.min(255, ((c >> 16) & 255) * l); im.data[o + 1] = Math.min(255, ((c >> 8) & 255) * l); im.data[o + 2] = Math.min(255, (c & 255) * l); im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(T.rep, T.rep); t.anisotropy = 8; return t;
}
export function dropUnder(shorts, skins, over = 0.018, draw = 0.011) {
  const g = shorts.geometry, P = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox, H = b.max.y - b.min.y, hem = [-9, -9], ax = [[0, 0], [0, 0]]; let top = b.max.y;
  /* the hems and the waistband measured by angle, round each leg and round the body (the denim pair is open down its side seams and pockets, and its edges ran together into one) */
  for (const sd of [0, 1]) { const V = []; for (let i = 0; i < P.count; i++) if ((P.getX(i) < 0 ? 0 : 1) === sd && P.getY(i) < b.min.y + 0.35 * H) V.push(i); if (V.length < 12) return 0; let cx = 0, cz = 0; for (const i of V) { cx += P.getX(i) / V.length; cz += P.getZ(i) / V.length; } ax[sd] = [cx, cz];
    const lo = new Float32Array(10).fill(9); for (const i of V) { const k = Math.floor((Math.atan2(P.getX(i) - cx, P.getZ(i) - cz) / (2 * Math.PI) + 1) * 10) % 10; lo[k] = Math.min(lo[k], P.getY(i)); } for (const y of lo) if (y < 9) hem[sd] = Math.max(hem[sd], y); }
  { const hi = new Float32Array(16).fill(-9); let cz = 0; for (let i = 0; i < P.count; i++) cz += P.getZ(i) / P.count; for (let i = 0; i < P.count; i++) { const k = Math.floor((Math.atan2(P.getX(i), P.getZ(i) - cz) / (2 * Math.PI) + 1) * 16) % 16; hi[k] = Math.max(hi[k], P.getY(i)); } for (const y of hi) if (y > b.min.y + 0.6 * H) top = Math.min(top, y); }
  g.userData.covers = [hem[0], hem[1], top];
  let n = 0; for (const m of skins) { const h = m.geometry, Q = h.attributes.position, I = h.index, SI = h.attributes.skinIndex, SW = h.attributes.skinWeight, arm = m.skeleton.bones.map((q) => /arm|hand|clavicle|thumb|index|middle|ring|pinky/.test(q.name)), keep = []; if (!I || h.userData.under) continue; h.userData.under = true;
    const hid = new Uint8Array(Q.count); for (let i = 0; i < Q.count; i++) { const y = Q.getY(i); if (y < hem[Q.getX(i) < 0 ? 0 : 1] + over || y > top - 0.02) continue; let a = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) a += SW.getComponent(i, c); hid[i] = a > 0.02 ? 0 : 1; }
    { let mv = 0; for (let i = 0; i < Q.count; i++) { const sd = Q.getX(i) < 0 ? 0 : 1, y = Q.getY(i), u = Math.min(1, Math.max(0, (y - hem[sd] - 0.004) / 0.022)); if (u <= 0 || y > hem[sd] + 0.09) continue; let a = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) a += SW.getComponent(i, c); if (a > 0.02) continue;
        const dx = Q.getX(i) - ax[sd][0], dz = Q.getZ(i) - ax[sd][1], d = Math.hypot(dx, dz); if (d < 0.03) continue; const k = 1 - draw * u / d; Q.setX(i, ax[sd][0] + dx * k); Q.setZ(i, ax[sd][1] + dz * k); mv++; } if (mv) Q.needsUpdate = true; }   /* (and what is left, just inside the hem, is drawn in towards the bone) */
    for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (hid[v[0]] && hid[v[1]] && hid[v[2]]) n++; else keep.push(...v); } if (keep.length < I.count) h.setIndex(keep); }
  return n;
}
/** hair under a hat: on the simplified models, which everyone on the move wears, the hair is a few big faces standing off the skull, and it burst through the crown of every cap and the top hat in
 *  patches. The hat is measured from the middle of its rim, direction by direction; hair above the rim is drawn in to 7 mm inside it, and what lies wholly under the crown is left out.
 *  All in the bind pose, before anything copies the hair */
export function underHat(root) {
  const hats = [], hair = []; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_(cap_|tophat)/.test(nm)) hats.push(m); else if (/^(scalp_)?alpha_hair/.test(nm)) hair.push(m); }); if (!hats.length || !hair.length) return 0;
  const A = 36, E = 24, E0 = -0.5, dE = (Math.PI / 2 - E0) / E, R = new Float32Array(A * E); let cx = 0, cz = 0, n = 0, top = -1e9, lo = 1e9;
  for (const h of hats) { const P = h.geometry.attributes.position; for (let i = 0; i < P.count; i++) { top = Math.max(top, P.getY(i)); lo = Math.min(lo, P.getY(i)); } }
  const mid = lo + 0.55 * (top - lo); for (const h of hats) { const P = h.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > mid) { cx += P.getX(i); cz += P.getZ(i); n++; } } cx /= n || 1; cz /= n || 1;
  const az = (x, z) => ((Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * A) % A) + A) % A, walk = (fn) => { for (const h of hats) { const P = h.geometry.attributes.position, I = h.geometry.index; for (let t = 0; t < I.count; t += 3) { const v = [0, 1, 2].map((k) => I.getX(t + k)); for (let a = 0; a <= 8; a++) for (let b = 0; a + b <= 8; b++) { const w = [a / 8, b / 8, 1 - (a + b) / 8]; let x = -cx, y = 0, z = -cz; for (let k = 0; k < 3; k++) { x += P.getX(v[k]) * w[k]; y += P.getY(v[k]) * w[k]; z += P.getZ(v[k]) * w[k]; } fn(x, y, z); } } } };
  /* the crown's own half-width each way round, off its middle heights: whatever stands wider than that is brim */
  const wide = new Float32Array(A), rim = new Float32Array(A).fill(1e9); walk((x, y, z) => { if (y > lo + 0.3 * (top - lo) && y < lo + 0.7 * (top - lo)) { const s = az(x, z); wide[s] = Math.max(wide[s], Math.hypot(x, z)); } });
  walk((x, y, z) => { const s = az(x, z), d = Math.hypot(x, z); if (d > wide[s] * 0.85 && d < wide[s] * 1.1 + 0.002) rim[s] = Math.min(rim[s], y); }); let cy = 0, m = 0; for (const r of rim) if (r < 1e8) { cy += r; m++; } if (!m) return 0; cy /= m; for (let s = 0; s < A; s++) if (rim[s] > 1e8) rim[s] = cy;
  walk((x, y, z) => { const s = az(x, z), d = Math.hypot(x, z); if (d > wide[s] * 1.12 + 0.003) return; const q = Math.hypot(d, y - cy), e = Math.floor((Math.atan2(y - cy, d) - E0) / dE); if (e < 0) return; const j = Math.min(E - 1, e) * A + s; R[j] = Math.max(R[j], q); });
  let moved = 0;
  for (const h of hair) { const g = h.geometry, P = g.attributes.position, I = g.index; if (g.userData.hatted) continue; g.userData.hatted = true; const in2 = new Uint8Array(P.count);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) - cx, y = P.getY(i) - cy, z = P.getZ(i) - cz, d = Math.hypot(x, z), s = az(x, z), up = P.getY(i) - rim[s]; if (up < -0.004) continue; if (up > 0.022) in2[i] = 1; const e = Math.min(E - 1, Math.max(0, Math.floor((Math.atan2(y, d) - E0) / dE))); let r = 1e9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = e + b; if (k < 0 || k >= E) continue; const v = R[k * A + (s + a + A) % A]; if (v > 0) r = Math.min(r, v); } if (r > 1e8) r = wide[s] || 0.1; const q = Math.hypot(d, y), to = Math.max(0.02, r - 0.007 - 0.006 * Math.min(1, Math.max(0, up / 0.02))); if (q > to) { const k = to / q; P.setXYZ(i, cx + x * k, cy + y * k, cz + z * k); moved++; } }
    if (moved) P.needsUpdate = true; if (I) { const keep = []; for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(in2[a] && in2[b] && in2[c])) keep.push(a, b, c); } if (keep.length < I.count) g.setIndex(keep); } }
  return moved;
}
const eyeY = (root) => { let y = 9; root.traverse((m) => { if (m.isSkinnedMesh && m.material && /^eye_/.test(m.material.name || '')) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; y = (b.min.y + b.max.y) / 2; } }); return y; };
/** the long locks' picture has see-through gutters between its painted strands, and where two pieces of it join they ran across the middle of a lock: pale scratches of skin beside the face, or of the
 *  background past it, on eight people. A copy of the lock's inner faces (none at its open edges, which keep their loose strands) is drawn solid just behind it, darker; above the height `jaw` and forward of `back`, where the locks lie on the head in separate strips, every face is. Returns the copy's geometry, or null */
export function liningOf(T, g, jaw = 9, back = 0) {
  const P = g.attributes.position, I = g.index; if (!I) return null; const at = new Map(), id = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 4000)},${Math.round(P.getY(i) * 4000)},${Math.round(P.getZ(i) * 4000)}`; let v = at.get(k); if (v == null) at.set(k, v = at.size); id[i] = v; }
  const ed = new Map(), N = at.size, key = (a, b) => (a < b ? a * N + b : b * N + a); for (let t = 0; t < I.count; t += 3) for (let e = 0; e < 3; e++) { const a = id[I.getX(t + e)], b = id[I.getX(t + (e + 1) % 3)]; if (a !== b) { const k = key(a, b); ed.set(k, (ed.get(k) || 0) + 1); } }
  const open = new Uint8Array(N); for (const [k, n] of ed) if (n === 1) { open[Math.floor(k / N)] = 1; open[k % N] = 1; }
  const keep = []; for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (open[id[v[0]]] + open[id[v[1]]] + open[id[v[2]]] <= 1 || (v.every((i) => P.getY(i) > jaw && (P.getZ(i) < back || P.getY(i) > jaw + 0.14)))) keep.push(...v); }
  if (!keep.length) return null; const q = new T.BufferGeometry(); for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.attributes[k]); q.setIndex(keep); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; return q;
}
/** a fringe that hung over the eyes like the peak of a cap ("fringe over the eyes": reviews r267, r138): the front of the hair is drawn up until it ends just over the brows. Bind pose */
export function liftFringe(root) {
  const hair = []; let eye = null, brow = null; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^alpha_hair(fur_\d+)?_(short0[23]|elvs_grump|maxhair)/.test(nm)) hair.push(m); else if (/^eye_/.test(nm)) eye = m; else if (/^alpha_brows/.test(nm)) brow = m; }); if (!eye || !brow || !hair.length) return 0;
  eye.geometry.computeBoundingBox(); brow.geometry.computeBoundingBox(); const ez = eye.geometry.boundingBox.min.z, yb = brow.geometry.boundingBox.max.y + 0.012, yt = yb + 0.055, zb = brow.geometry.boundingBox.min.z; let moved = 0;
  const wt = (x, z) => { const u = Math.min(1, Math.max(0, (0.078 - Math.abs(x)) / 0.025)), v = Math.min(1, Math.max(0, (ez + 0.06 - z) / 0.03)); return u * u * (3 - 2 * u) * v * v * (3 - 2 * v); };
  for (const h of hair) { const g = h.geometry, P = g.attributes.position; if (g.userData.fringeUp) continue; g.userData.fringeUp = true; let lo = 1e9; for (let i = 0; i < P.count; i++) if (wt(P.getX(i), P.getZ(i)) > 0.6) lo = Math.min(lo, P.getY(i)); const k = lo < yb ? (yt - yb) / (yt - lo) : 1;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), w = wt(P.getX(i), P.getZ(i)); if (y >= yt || w <= 0) continue; const up = ((yt - (yt - y) * k) - y) * w; P.setY(i, y + up); P.setZ(i, P.getZ(i) + up * 0.16); moved++; }
    /* and drawn in: these cuts stood 1 to 3 cm out before the brow, a shelf that hid the whole face as soon as the head was bowed over a telephone. What is out there is gathered to 4 mm at the brow and 11 at the top, each layer still over the next */
    for (let i = 0; i < P.count; i++) { const out = zb - P.getZ(i); if (out <= 0) continue; const t = Math.min(1, Math.max(0, (P.getY(i) - yb) / 0.07)), lim = 0.004 + 0.007 * t; P.setZ(i, zb - lim * (1 - Math.exp(-out / lim))); moved++; } P.needsUpdate = true; }
  return moved;
}
/** the cropped heads' front edge ran straight across the brow as if ruled, "a painted cap" (blind reviews r145, r146): it goes up at the temples and in and out by a few millimetres along its length. Bind pose */
export function unevenFringe(root) {
  const hair = []; let eye = null; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^alpha_hair(fur_\d+)?_short04/.test(nm)) hair.push(m); else if (/^eye_/.test(nm)) eye = m; }); if (!eye || !hair.length) return 0;
  eye.geometry.computeBoundingBox(); const ez = eye.geometry.boundingBox.min.z; let lo = 1e9, n = 0; const front = (x, z) => Math.abs(x) < 0.062 && z < ez + 0.035;
  for (const h of hair) { const P = h.geometry.attributes.position; if (h.geometry.userData.uneven) return 0; for (let i = 0; i < P.count; i++) if (front(P.getX(i), P.getZ(i))) lo = Math.min(lo, P.getY(i)); } if (lo > 9) return 0;
  for (const h of hair) { const g = h.geometry, P = g.attributes.position; g.userData.uneven = true;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), u = (y - lo) / 0.045; if (u >= 1 || z > ez + 0.05) continue; const w = (1 - Math.max(0, u)) * Math.min(1, (ez + 0.05 - z) / 0.02) * Math.min(1, Math.max(0, (0.088 - Math.abs(x)) / 0.016));
      const t = Math.abs(x) / 0.055, up = 0.022 * Math.min(1.5, t * t) + 0.005 * Math.sin(x * 190 + 0.7) + 0.0035 * Math.sin(x * 430 + 2.1); P.setY(i, y + up * w); P.setZ(i, z + Math.max(0, up) * w * 0.3); n++; }
    P.needsUpdate = true; if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true; }
  return n;
}
/** shorts that came as one flat colour ("a smooth inflated shell with no folds, hem or cloth texture": graphics round r142, shot 04) get a picture and a relief: twill, a waistband, a fly, slanted
 *  pockets, side seams, a stitched hem, and soft folds at the crotch and down to the hem. The map runs from the middle of the front (u 0) round either side to the middle of the back (u 1), and up from the hem */
export function dressShorts(T, root) {
  let n = 0; root.traverse((m) => { const mt = m.isSkinnedMesh && m.material; if (!mt || !/^cloth_shorts_/.test(mt.name || '') || (mt.map && !mt.userData.shortsPic)) return; /* (the near and far models share the material, not the map's layout) */ const g = m.geometry, P = g.attributes.position;
    if (!g.userData.shortsUv) { g.userData.shortsUv = true; g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, H = b.max.y - b.min.y, uv = new Float32Array(P.count * 2);
      for (let i = 0; i < P.count; i++) { uv[i * 2] = Math.abs(Math.atan2(P.getX(i) - cx, -(P.getZ(i) - cz))) / Math.PI; uv[i * 2 + 1] = (P.getY(i) - b.min.y) / H; } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); }
    const K = dressShorts.pic || (dressShorts.pic = typeof document === 'undefined' ? [null, null] : shortsPicture(T)); if (!K[0] || mt.map) return; mt.userData.shortsPic = true; mt.map = K[0]; mt.normalMap = K[1]; mt.normalScale.set(1, 1); mt.roughness = 0.9; mt.needsUpdate = true; n++; });
  return n;
}
function shortsPicture(T) {
  const W = 1024, H = 768, h = new Float32Array(W * H), c = new Float32Array(W * H).fill(1), G = (d, w) => Math.exp(-(d / w) * (d / w)); let r = 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const F = []; for (let k = 0; k < 26; k++) F.push([rnd(), 0.05 + rnd() * 0.5, 0.012 + rnd() * 0.02, 0.1 + rnd() * 0.22, (rnd() - 0.5) * 0.2, (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd())]);   // long folds: where, how high, how wide, how long, their lean, in or out
  const CR = []; for (const u0 of [0, 1]) for (let k = 0; k < 5; k++) CR.push([u0, 0.56 + 0.01 * k, -0.5 + k * 0.3, 0.008 + rnd() * 0.004]);   // and those that fan from the crotch
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, v = 1 - y / H, i = y * W + x; let q = 0, k = 1;
    for (const [fu, fv, fw, fl, le, a] of F) { const dv = (v - fv) / fl; if (dv * dv < 5) q += 9 * a * G(u - fu - le * (v - fv), fw) * Math.exp(-dv * dv); }
    for (const [u0, v0, sl, w] of CR) { const d = Math.abs(u - u0); if (d < 0.3) q += 4.5 * G(v - v0 - sl * d, w + d * 0.05) * Math.min(1, d / 0.03) * (1 - d / 0.3); }
    const seam = (d, w = 0.0026) => { q -= 3.4 * G(d, w); k *= 1 - 0.42 * G(d, w * 1.1); }, stitch = (d, along, w = 0.0014) => { if (Math.abs(d) < w * 2 && (along * 90) % 1 < 0.62) { q += 0.9 * G(d, w); k *= 1 + 0.34 * G(d, w); } };
    seam(v - 0.91, 0.003); stitch(v - 0.922, u * 3); stitch(v - 0.985, u * 3); seam(v - 0.055, 0.003); stitch(v - 0.064, u * 3); stitch(v - 0.012, u * 3); if (v < 0.055) q += 1.2 * Math.sin(u * 160 + 3 * Math.sin(u * 40)) * v / 0.055 * 0.4;   // waistband, and a hem that puckers a little
    if (v < 0.91) { seam(u - 0.5); stitch(u - 0.508, v * 2.2); stitch(u - 0.492, v * 2.2); }
    if (v > 0.6 && v < 0.91) { seam(u - 0.006, 0.0018); stitch(u - 0.035, v * 2.2); if (u > 0.99) seam(1 - u); }   // the fly, and the seam behind
    if (v > 0.68 && v < 0.91) { const d = u - (0.28 + (0.91 - v) * 0.86); seam(d, 0.003); stitch(d + 0.01, v * 3); }   // the slanted pocket
    if (u > 0.66 && u < 0.88 && v > 0.56 && v < 0.82) { const d = Math.min(u - 0.66, 0.88 - u, (v - 0.56) * 1.4, (0.82 - v) * 1.4); q += d < 0.004 ? 0 : 0.7; if (Math.abs(d - 0.012) < 0.002) stitch(d - 0.012, (u + v) * 3); }   // a patch pocket behind
    const tw = ((x + y * 2) % 6) / 6; q += 0.05 * Math.sin(tw * 2 * Math.PI); k *= 0.965 + 0.05 * tw + 0.035 * (rnd() - 0.5); h[i] = q; c[i] = k * (1 + 0.011 * Math.max(-12, Math.min(12, q))); }
  const pic = (f) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = f(x, y), o = (y * W + x) * 4; im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); const t = new T.CanvasTexture(cv); t.anisotropy = 8; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; return t; };
  const A = pic((x, y) => { const q = Math.min(255, 238 * c[y * W + x]); return [q, q, q]; }); A.colorSpace = T.SRGBColorSpace;
  const at = (x, y) => h[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  return [A, pic((x, y) => { const dx = (at(x + 1, y) - at(x - 1, y)) * 0.75, dy = (at(x, y + 1) - at(x, y - 1)) * 0.75, l = Math.hypot(dx, dy, 1); return [127.5 - dx / l * 127.5, 127.5 + dy / l * 127.5, 127.5 + 127.5 / l]; })];
}
/** the cable jumper's picture was squeezed so hard in the file that its wool is blocks of pink, green and blue, smeared up close (graphics round r142, shots 01 and 02). Redrawn from itself: its light and
 *  shade kept, its colour one colour, and stitches knitted over it - down the body, along the sleeves (the map lays the jumper out flat, front above back). sharp: the near model's, with the stitches */
export function reknit(T, map, sharp) {
  const img = map && map.image; if (!img || !img.width || typeof document === 'undefined') return map; const k = sharp ? 'knit' : 'knitFar'; if (map.userData[k]) return map.userData[k];
  const n = img.width, a = document.createElement('canvas'); a.width = a.height = n; const g = a.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n); let d; try { d = g.getImageData(0, 0, n, n).data; } catch (e) { return map; }
  let R = 0, G = 0, B = 0, c = 0; for (let y = 0; y < n; y++) for (let x = Math.floor(n * 0.37); x < n * 0.63; x++) { const v = y / n; if ((v > 0.1 && v < 0.42) || (v > 0.6 && v < 0.92)) { const i = (y * n + x) * 4; R += d[i]; G += d[i + 1]; B += d[i + 2]; c++; } }
  R /= c; G /= c; B /= c; const mean = 0.3 * R + 0.59 * G + 0.11 * B || 1, lum = new Float32Array(n * n); for (let i = 0; i < n * n; i++) lum[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / mean;
  const N = sharp ? 2048 : n, q = n / N, out = document.createElement('canvas'); out.width = out.height = N; const h = out.getContext('2d'), im = h.createImageData(N, N), D = im.data, P = 9;
  for (let y = 0; y < N; y++) { const fy = Math.min(n - 1.001, Math.max(0, (y + 0.5) * q - 0.5)), y0 = Math.floor(fy), ty = fy - y0; for (let x = 0; x < N; x++) {
    const fx = Math.min(n - 1.001, Math.max(0, (x + 0.5) * q - 0.5)), x0 = Math.floor(fx), tx = fx - x0, i = y0 * n + x0; let l = (lum[i] * (1 - tx) + lum[i + 1] * tx) * (1 - ty) + (lum[i + n] * (1 - tx) + lum[i + n + 1] * tx) * ty; l = Math.min(1.25, 1 + (l - 1) * 0.85);
    if (sharp) { const u = x / N, sl = u < 0.335 || u > 0.665, s = sl ? y : x, t = sl ? x : y, m = (s % (2 * P)) / P, e = m < 1 ? m : 2 - m, w = ((t + e * P * 0.8) % P) / P;   /* two legs of a V to a stitch, each a rounded strand with a dark line under it */
      const leg = Math.abs(e - 0.5) * 2; l *= 0.80 + 0.30 * Math.sin(Math.PI * w) * (1 - 0.55 * leg * leg) - (e < 0.09 ? 0.10 : 0); }
    const o = (y * N + x) * 4; D[o] = Math.min(255, R * l); D[o + 1] = Math.min(255, G * l); D[o + 2] = Math.min(255, B * l); D[o + 3] = 255; } }
  h.putImageData(im, 0, 0); const t = new T.CanvasTexture(out); t.colorSpace = map.colorSpace; t.flipY = map.flipY; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.channel = map.channel; t.offset.copy(map.offset); t.repeat.copy(map.repeat); t.anisotropy = 8; map.userData[k] = t; return t;
}
/** the hair pictures are soft - a strand in them is 6 to 10 pixels, 3 to 5 mm on the head - so long hair read as ropes ("solid clumped ropes": graphics round r142, shot 04). Their broad light and dark is
 *  calmed and fine hairs are drawn along it: noise smeared the way the strands run at each place (a line integral convolution). d: the picture's pixels, changed in place; its cut-out is left alone */
export function fineStrands(d, w, h, keep = 0.55, amp = 0.62) {
  const n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), N = new Float32Array(n), rnd = mulberry32(91); let mean = 0, cnt = 0;
  for (let i = 0; i < n; i++) { L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; N[i] = rnd() - 0.5; if (d[i * 4 + 3] > 40) { mean += L[i]; cnt++; } } if (!cnt) return; mean /= cnt;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i * 4 + 3] < 8) continue; const gx = L[i + 1] - L[i - 1], gy = L[i + w] - L[i - w]; A[i] = gx * gx - gy * gy; B[i] = 2 * gx * gy; }   // which way it changes, doubled angles so that opposite slopes agree
  const blur = (F, r) => { const G = new Float32Array(n); for (let y = 0; y < h; y++) { let q = 0; for (let x = -r; x < w; x++) { if (x + r < w) q += F[y * w + x + r]; if (x - r - 1 >= 0) q -= F[y * w + x - r - 1]; if (x >= 0) G[y * w + x] = q; } } for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y < h; y++) { if (y + r < h) q += G[(y + r) * w + x]; if (y - r - 1 >= 0) q -= G[(y - r - 1) * w + x]; if (y >= 0) F[y * w + x] = q; } } };
  blur(A, 7); blur(B, 7);
  for (let i = 0; i < n; i++) { const t = 0.5 * Math.atan2(B[i], A[i] + 1e-9) + Math.PI / 2; A[i] = Math.cos(t); B[i] = Math.sin(t); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (d[i * 4 + 3] < 8) continue; let q = N[i], c = 1;
    for (const sg of [1, -1]) { let px = x, py = y, vx = A[i] * sg, vy = B[i] * sg; for (let k = 0; k < 9; k++) { px += vx * 2; py += vy * 2; const j = (py | 0) * w + (px | 0); if (px < 0 || py < 0 || px >= w || py >= h) break; q += N[j]; c++; const f = A[j] * vx + B[j] * vy < 0 ? -1 : 1; vx = A[j] * f; vy = B[j] * f; } }
    const l = L[i], m = Math.max(0.02, mean + (l - mean) * keep + amp * mean * q / Math.sqrt(c) * 1.4), r = l > 0.004 ? m / l : 1; for (let k = 0; k < 3; k++) d[i * 4 + k] = l > 0.004 ? d[i * 4 + k] * r : m * 255; }
}
/** a small girl in a grown-up's long hair: it stood out like a hood and hid her face from the side (graphics round r142, shot 10). Drawn in to the head at the sides and back, and off the cheeks. Bind pose */
export function slimHair(root) {
  const hair = []; let eye = null; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^alpha_hair/.test(nm)) hair.push(m); else if (/^eye_/.test(nm)) eye = m; }); if (!eye || !hair.length) return 0;
  eye.geometry.computeBoundingBox(); const b = eye.geometry.boundingBox, ey = (b.min.y + b.max.y) / 2, ez = b.min.z; let moved = 0;
  const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, soft = (d, lim) => lim * (1 - Math.exp(-d / lim));
  for (const h of hair) { const g = h.geometry, P = g.attributes.position; if (g.userData.slim) continue; g.userData.slim = true;
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), z = P.getZ(i); const y = P.getY(i), sx = Math.sign(x) || 1, up = sm((y - ey + 0.17) / 0.08);
      const ax = Math.abs(x), x0 = 0.066; if (ax > x0) x = sx * (ax + (x0 + soft(ax - x0, 0.022) - ax) * (0.35 + 0.65 * up));
      const zb = ez + 0.15; if (z > zb) z += (zb + soft(z - zb, 0.03) - z) * up;
      const cheek = sm((y - ey + 0.15) / 0.05) * sm((ey + 0.03 - y) / 0.06) * sm((Math.abs(x) - 0.028) / 0.02), zc = ez + 0.04; if (z < zc && cheek > 0) { z += (zc - z) * 0.9 * cheek; x += (sx * Math.max(Math.abs(x), 0.07) - x) * cheek; }   /* (back beside the ear and outside the cheek, not into it) */
      P.setX(i, x); P.setZ(i, z); moved++; } P.needsUpdate = true; }
  return moved;
}
/** a loose top's skirt settled after hangsOver: let out corner by corner it kept each corner's own distance, and from the side a tee's hem was notched and folded over itself ("ragged, torn-looking hem", reviews r147, both).
 *  Every corner below y is drawn to the middle of its neighbours (one on the hem, along the hem), welded across the seams, fading in over 5 cm */
export function settleHem(geo, y, passes = 14) {
  const P = geo.attributes.position, I = geo.index; if (!I || geo.userData.settled) return 0; geo.userData.settled = true;
  const at = new Map(), of = new Int32Array(P.count), C = [], N = [], own = []; for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let v = at.get(k); if (v === undefined) { v = C.length; at.set(k, v); C.push([P.getX(i), P.getY(i), P.getZ(i)]); N.push(new Map()); own.push([]); } of[i] = v; own[v].push(i); }
  for (let t = 0; t < I.count; t += 3) for (let e = 0; e < 3; e++) { const a = of[I.getX(t + e)], b = of[I.getX(t + (e + 1) % 3)]; if (a !== b) { N[a].set(b, (N[a].get(b) || 0) + 1); N[b].set(a, (N[b].get(a) || 0) + 1); } }
  const list = []; for (let v = 0; v < C.length; v++) if (C[v][1] < y && N[v].size) { const rim = [...N[v]].filter((q) => q[1] === 1).map((q) => q[0]); list.push([v, rim.length === 2 ? rim : rim.length ? null : [...N[v].keys()], Math.min(1, (y - C[v][1]) / 0.05)]); }
  for (let n = 0; n < passes; n++) for (const step of [0.5, n % 2 ? -0.28 : 0.2]) { const to = list.map(([v, nb, u]) => { if (!nb) return C[v]; const m = [0, 0, 0]; for (const b of nb) for (let k = 0; k < 3; k++) m[k] += C[b][k] / nb.length; return C[v].map((c, k) => c + (m[k] - c) * step * u); }); list.forEach(([v], j) => { C[v] = to[j]; }); }   /* (every other step back out a little, so that it keeps its girth) */
  for (const [v] of list) for (const i of own[v]) P.setXYZ(i, ...C[v]);
  P.needsUpdate = true; const was = geo.attributes.normal; geo.deleteAttribute('normal'); geo.computeVertexNormals(); weldN(geo, own);   /* (into fresh floats: summed in the file's own bytes they all came to nothing) */
  const n = geo.attributes.normal; if (was) for (let v = 0; v < C.length; v++) { const u = Math.min(1, Math.max(0, (C[v][1] - y + 0.09) / 0.08)); if (u > 0) for (const i of own[v]) { const q = [was.getX(i) * u + n.getX(i) * (1 - u), was.getY(i) * u + n.getY(i) * (1 - u), was.getZ(i) * u + n.getZ(i) * (1 - u)], l = Math.hypot(...q) || 1; n.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); } } return list.length;
}
const weldN = (geo, own) => { const n = geo.attributes.normal; for (const L of own) { if (L.length < 2) continue; const m = [0, 0, 0]; for (const i of L) { m[0] += n.getX(i); m[1] += n.getY(i); m[2] += n.getZ(i); } const l = Math.hypot(...m) || 1; for (const i of L) n.setXYZ(i, m[0] / l, m[1] / l, m[2] / l); } n.needsUpdate = true; };
/** a loose top hanging outside its trousers: the fly and waistband stood out through the tunic's hem (reviews r264 - r266, shot 10). Wherever the trousers reach further from the body's
 *  middle than the cloth over them, the cloth is let out to clear them, all of it below the waist and none of it 16 cm over the trousers' top. Both meshes in one bind pose */
export function hangsOver(top, trousers, clear = 0.016) {
  const g = top.geometry, P = g.attributes.position, Q = trousers.geometry.attributes.position, I = trousers.geometry.index; if (g.userData.hung || !I) return 0; g.userData.hung = true;
  trousers.geometry.computeBoundingBox(); const y1 = trousers.geometry.boundingBox.max.y, y0 = y1 - 0.34, S = 48, H = 34, R = new Float32Array(S * H); let cx = 0, cz = 0, n = 0;
  for (let i = 0; i < Q.count; i++) if (Q.getY(i) > y1 - 0.12) { cx += Q.getX(i); cz += Q.getZ(i); n++; } cx /= n; cz /= n;
  const bin = (x, z) => Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * S) % S, row = (y) => Math.floor((y - y0) / 0.01);
  for (let t = 0; t < I.count; t += 3) { const v = [0, 1, 2].map((k) => I.getX(t + k)); if (Math.max(...v.map((i) => Q.getY(i))) < y0) continue;
    for (let a = 0; a <= 6; a++) for (let b = 0; a + b <= 6; b++) { const w = [a / 6, b / 6, 1 - (a + b) / 6], x = v.reduce((q, i, k) => q + Q.getX(i) * w[k], 0) - cx, y = v.reduce((q, i, k) => q + Q.getY(i) * w[k], 0), z = v.reduce((q, i, k) => q + Q.getZ(i) * w[k], 0) - cz, h = row(y); if (h < 0 || h >= H) continue; const j = h * S + bin(x, z), d = Math.hypot(x, z); if (d > R[j]) R[j] = d; } }
  const lap = /jacket/i.test((top.material && top.material.name) || '');   /* (a jacket's front is cloth over cloth: pushed out to one distance the layers cut through each other in dark slivers, so each keeps some of its place) */
  const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, arm = top.skeleton.bones.map((b) => /arm|hand|clavicle|thumb|index|middle|ring|pinky/.test(b.name)); let moved = 0;
  { const one = new Map(); for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4), j = one.get(k); if (j === undefined) one.set(k, i); else for (let c = 0; c < 4; c++) { SI.setComponent(i, c, SI.getComponent(j, c)); SW.setComponent(i, c, SW.getComponent(j, c)); } } SI.needsUpdate = SW.needsUpdate = true; }   /* (the two sides of a seam on one set of weights: a jumper's front came open at each stride) */
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > y1 + 0.16) continue; let w = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) w += SW.getComponent(i, c); if (w > 0.3) continue;
    const x = P.getX(i) - cx, z = P.getZ(i) - cz, s = bin(x, z), h = Math.min(H - 1, Math.max(0, row(y))), d = Math.hypot(x, z) || 1e-6; let need = 0; for (let e = -3; e <= 3; e++) for (let f = -2; f <= 2; f++) { const q = h + f; if (q >= 0 && q < H) need = Math.max(need, R[q * S + (s + e + S) % S] * Math.cos(e * 2 * Math.PI / S)); }
    const u = Math.min(1, Math.max(0, (y1 + 0.16 - y) / 0.16)), full = need + clear; if (full <= d) continue; const to = Math.max(d, full - (lap ? Math.min(0.75 * clear, 0.3 * (full - d)) : 0)); const k = 1 + (to / d - 1) * u; P.setX(i, cx + x * k); P.setZ(i, cz + z * k); moved++; }
  P.needsUpdate = true; return moved;
}

/* shorts end above the knee, but their hem rows carried calf weight: on a seated rider, knee bent, the hem was dragged out along the shin into
   flared, torn-looking flaps (blind reviews r152, both: "khaki shorts have a torn, flared, broken-mesh hem"). Calf weight goes to the thigh of that side */
export function thighBoundShorts(m) {
  const sk = m.skeleton, SI = m.geometry && m.geometry.attributes.skinIndex; if (!sk || !SI) return;
  const names = sk.bones.map((b) => b.name.replace(/_\d+$/, '')), map = new Map();   /* (GLTF de-duplication suffixes: thigh_l_1) */
  names.forEach((n, i) => { const k = /^calf_(l|r)$/.exec(n); if (k) { const j = names.indexOf('thigh_' + k[1]); if (j >= 0) map.set(i, j); } });
  if (!map.size) return; let n = 0;
  for (let i = 0; i < SI.count; i++) for (let c = 0; c < 4; c++) { const b = SI.getComponent(i, c), t = map.get(b); if (t !== undefined) { SI.setComponent(i, c, t); n++; } }
  if (n) SI.needsUpdate = true;
}

export class Crowd {
  constructor(THREE, max = 120, variants = null) {
    this.THREE = THREE; this.max = max; this.people = []; this.rng = mulberry32(99); this.variants = variants;
    const body = new THREE.CylinderGeometry(0.2, 0.25, 1.1, 8); body.translate(0, 0.75, 0);
    const head = new THREE.SphereGeometry(0.13, 8, 6); head.translate(0, 1.5, 0);
    const legs = new THREE.CylinderGeometry(0.13, 0.13, 0.25, 6); legs.translate(0, 0.12, 0);
    this.bodyMesh = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ color: 0xffffff }), max);
    this.headMesh = new THREE.InstancedMesh(head, new THREE.MeshLambertMaterial({ color: 0xffffff }), max);
    for (const m of [this.bodyMesh, this.headMesh]) { m.frustumCulled = false; m.count = 0; }
    this.group = new THREE.Group(); this.group.add(this.bodyMesh, this.headMesh);
    if (variants) {
      this.group.remove(this.bodyMesh, this.headMesh);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      this.vMeshes = variants.map((g) => { const im = new THREE.InstancedMesh(g, mat, max); im.frustumCulled = false; im.count = 0; this.group.add(im); return im; });
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._e = new THREE.Euler();
    this._c = new THREE.Color();
  }
  clear() { this.people.length = 0; this._flush(); }
  /** idle/wandering on a rectangle (local frame) at floor height y */
  populate(n, rect, y, avoid = []) {
    for (let i = 0; i < n && this.people.length < this.max; i++) {
      let x, z, tries = 0;
      do { x = rect.x0 + this.rng() * (rect.x1 - rect.x0); z = rect.z0 + this.rng() * (rect.z1 - rect.z0); } while (tries++ < 20 && avoid.some((a) => x > a.x0 - 0.4 && x < a.x1 + 0.4 && z > a.z0 - 0.4 && z < a.z1 + 0.4));
      this.add({ x, z, y, yaw: this.rng() * 6.28, mode: this.rng() < 0.35 ? 'walk' : 'idle', rect, speed: 0.6 + this.rng() * 0.5 });
    }
  }
  add(p) {
    const r = this.rng;
    p.variant = Math.floor(r() * 5); p.body = PALETTE[Math.floor(r() * PALETTE.length)]; p.skin = SKIN[Math.floor(r() * SKIN.length)]; p.scale = 0.92 + r() * 0.16; p.phase = r() * 6.28; p.ttl = p.ttl ?? Infinity;
    this.people.push(p); this._colour(this.people.length - 1);
    return p;
  }
  _colour(i) { if (this.vMeshes) return; const p = this.people[i]; this.bodyMesh.setColorAt(i, this._c.set(p.body)); this.headMesh.setColorAt(i, this._c.set(p.skin)); if (this.bodyMesh.instanceColor) { this.bodyMesh.instanceColor.needsUpdate = true; this.headMesh.instanceColor.needsUpdate = true; } }
  /** (the animated crowd clamps stream endpoints onto the platform slab; this plain fallback has no floor model) */
  _toFloor(x, z) { return { x, z }; }
  /** stream of people from a to b that vanish at b (boarding) or fade after reaching (alighting) */
  stream(from, to, n, y0, y1, spread = 0.4, delay0 = 0) {
    for (let i = 0; i < n && this.people.length < this.max; i++) {
      const f0 = this._toFloor(from.x + (this.rng() - 0.5) * spread, from.z + (this.rng() - 0.5) * spread), f1 = this._toFloor(to.x + (this.rng() - 0.5) * spread, to.z + (this.rng() - 0.5) * spread);
      const p = this.add({ x: f0.x, z: f0.z, y: y0, yaw: 0, mode: 'go', tx: f1.x, tz: f1.z, ty: y1, speed: 1.1 + this.rng() * 0.5, delay: delay0 + i * 0.45 + this.rng() * 0.3 });
      p.hidden = true;
    }
  }
  update(dt, t, yAt) {
    for (let i = this.people.length - 1; i >= 0; i--) {
      const p = this.people[i];
      if (p.mode === 'walk') {
        if (!p.tx || Math.hypot(p.tx - p.x, p.tz - p.z) < 0.3) { p.tx = p.rect.x0 + this.rng() * (p.rect.x1 - p.rect.x0); p.tz = p.rect.z0 + this.rng() * (p.rect.z1 - p.rect.z0); }
        this._step(p, dt, p.speed * 0.7);
      } else if (p.mode === 'go') {
        if (p.delay > 0) { p.delay -= dt; continue; }
        p.hidden = false;
        const d = this._step(p, dt, p.speed);
        if (yAt) p.y = yAt(p.x, p.z, p.y);
        if (d < 0.35) { this.people.splice(i, 1); this._rebuildColours(); }
      }
    }
    this._flush(t);
  }
  _step(p, dt, sp) {
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz) || 1;
    const k = Math.min(d, sp * dt) / d; p.x += dx * k; p.z += dz * k; p.yaw = Math.atan2(-dx, -dz);
    return d;
  }
  _rebuildColours() { for (let i = 0; i < this.people.length; i++) this._colour(i); }
  _flush(t = 0) {
    const THREE = this.THREE;
    if (this.vMeshes) {
      const cnt = this.vMeshes.map(() => 0);
      for (const p of this.people) {
        if (p.hidden) continue;
        const vi = p.variant % this.vMeshes.length, im = this.vMeshes[vi];
        const sway = p.mode === 'idle' ? Math.sin(t * 1.3 + p.phase) * 0.03 : Math.sin(t * 7 + p.phase) * 0.04;
        this._p.set(p.x, p.y + (p.mode === 'idle' ? 0 : Math.abs(sway)), p.z);
        this._e.set(0, p.yaw + (p.mode === 'idle' ? sway * 3 : 0), 0); this._q.setFromEuler(this._e);
        this._s.set(p.scale, p.scale, p.scale); this._m.compose(this._p, this._q, this._s);
        im.setMatrixAt(cnt[vi]++, this._m);
      }
      this.vMeshes.forEach((im, i) => { im.count = cnt[i]; im.instanceMatrix.needsUpdate = true; });
      return;
    }
    let n = 0;
    for (const p of this.people) {
      if (p.hidden) continue;
      const sway = p.mode === 'idle' ? Math.sin(t * 1.3 + p.phase) * 0.03 : Math.sin(t * 7 + p.phase) * 0.04;
      this._p.set(p.x, p.y + Math.abs(sway) * (p.mode === 'idle' ? 0 : 1), p.z);
      this._e.set(0, p.yaw + (p.mode === 'idle' ? sway * 3 : 0), 0); this._q.setFromEuler(this._e);
      this._s.set(p.scale, p.scale, p.scale);
      this._m.compose(this._p, this._q, this._s);
      this.bodyMesh.setMatrixAt(n, this._m); this.headMesh.setMatrixAt(n, this._m);
      this.bodyMesh.setColorAt(n, this._c.set(p.body)); this.headMesh.setColorAt(n, this._c.set(p.skin));
      n++;
    }
    this.bodyMesh.count = this.headMesh.count = n;
    this.bodyMesh.instanceMatrix.needsUpdate = this.headMesh.instanceMatrix.needsUpdate = true;
    if (this.bodyMesh.instanceColor) { this.bodyMesh.instanceColor.needsUpdate = true; this.headMesh.instanceColor.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Animated crowd: A3's people.glb (rigged characters; clips `<char>__<clip>`; root = soles-level origin). Each person is a SkeletonUtils clone with its own
// AnimationMixer. Placement is DATA-DRIVEN: every (character, clip) is measured once with the real skinned vertices (soles, head top, hips, pelvis
// contact height) so feet land exactly on the floor / platform / bench and heads stay under the ceiling. Only people near the camera are animated.
const catOf = (n) => {   // shared A3 clip names (rev 7) -> behaviour category
  n = n.toLowerCase();
  if (/^turn_/.test(n) || /^walk_(step|fast)/.test(n)) return null;
  if (/^kid_/.test(n)) return 'fidget'; if (/^sit_phone/.test(n)) return 'sitphone'; if (/^sit_(look|cross)/.test(n)) return 'sitalt'; if (/^sit/.test(n)) return 'sit';
  if (/hold_(pole|rail)/.test(n)) return 'pole'; if (/^phone/.test(n)) return 'phone'; if (/^(wave|point)/.test(n)) return 'wave'; if (/^talk/.test(n)) return 'talk'; if (/^walk/.test(n)) return 'walk'; if (/^idle/.test(n)) return 'idle';
  return null;
};
const dflt = (a, b) => (a != null ? a : b);
const SIDESTEPS = [0, 0.55, -0.55, 1.1, -1.1];   // headings tried (rad off the straight line to the goal): straight on, then veering to the person's preferred side first. Never backwards - a person who can only retreat is boxed in and stops
// Characters in use, shared by every AnimCrowd in the page: id -> number of people wearing it.
const IN_USE = new Map();
export const charsInUse = () => IN_USE;
export const resetCharsInUse = () => IN_USE.clear();
const useChar = (id, d) => { const n = (IN_USE.get(id) || 0) + d; if (n > 0) IN_USE.set(id, n); else IN_USE.delete(id); };
/** The files of made people, each with its _lod.glb and _meta.json (tools/people_clachan.mjs): twelve from the clachan repository, twelve and then three of this one's own (tools/people_glasgow). */
export const MADE_SETS = ['people_clachan', 'people_glasgow', 'people_glasgow_2'];
/** made people given another's cut, fitted to their own head (face.js lendCrop): [who, whose, tint]. gregor's own was a buzz cut painted on a smooth cap: "coarse gold flecks on a smooth helmet" (reviews r156, both) */
const HAIR_LOAN = [['gregor', 'callum', [0.3, 0.33, 0.6]],
  /* the older men's hair was a moulded helmet with a few cards on it ("cap", "helmet": most rounds) */
  ['ya_ginger_lad', 'callum', [0.8, 0.7, 0.7]], ['teen_ginger', 'callum', [1, 1, 1]], ['teen_boy', 'callum', [0.8, 1, 1.4]], ['man_trews', 'callum', [0.6, 0.8, 1.1]], ['man_hoodie', 'kenji', [2.4, 2.1, 1.8]], ['man_beard', 'kenji', [2.6, 1.9, 1.4]],
  ['man_commuter', 'kenji', [1, 1, 1]], ['adult_casual5', 'kenji', [1.3, 1.3, 1.3]], ['adult_tattoo_muscle', 'kenji', [1.8, 1.6, 1.4]], ['ya_smile_polo', 'kenji', [1, 1, 1]], ['sum_denim_shorts_m', 'kenji', [2, 1.8, 1.5]], ['teen_hood', 'kenji', [1, 1, 1]], ['man_kilt_casual', 'kenji', [4, 2, 1.2]], ['teen_runner', 'kenji', [3.4, 1.7, 1.1]],
  ['man_elder', 'kenji', [11, 15.5, 17.5]], ['elder_man_suit', 'kenji', [11, 15.5, 17.5]], ['man_longcoat', 'kenji', [5.6, 7.7, 8.6]], ['adult_tie_suit', 'kenji', [4.6, 6.4, 7.2]]];
/** a person whose hair is a short crop gets it grown tuft by tuft (crophair.js) in the colour it had; anyone else is left alone. True when done, now or before */
function regrow(root, far, few = false) {
  if (root.userData.grownHair) return true; let hair = null, skin = null; const fuzz = []; root.traverse((m) => { const n = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (!hair && /^alpha_hair_(crop|side_part|swept|curl_top)/.test(n)) hair = m; if (/^alpha_hair_fuzz/.test(n)) fuzz.push(m); if (!skin && /^skin_/.test(n)) skin = m; }); if (!hair || !skin || !hair.material.map) return false; const cut = CUTS[/_minh/.test(hair.material.name) ? 'crop' : /^alpha_hair_(crop|side_part|swept|curl_top)/.exec(hair.material.name)[1]], old = /_(walter|hamish|manelder|eldermansuit)/.test(hair.material.name) ? 0.01 : 0;
  for (const m of fuzz) m.removeFromParent();   /* (the shaved sides were dots on a cap; the hair is grown all over) */
  const Color = hair.material.color.constructor; return (root.userData.grownHair = growCrop(hair, skin, hairColour({ Color, SRGBColorSpace: 'srgb' }, hair.material), far, { ...cut, few, line: old })) > 0;
}
/** two women's chests came to a point in close-fitting tops ("a hard, pointed cone": reviews r159, both, first): whatever stands more than `from` short of the tip, skin and cloth alike, is pressed back into a dome */
const ROUND_CHEST = /^person_(priya|lena)$/;
function roundChest(root, from = 0.034, most = 0.017) {
  if (root.userData.roundChest || !ROUND_CHEST.test(root.name)) return; root.userData.roundChest = true; const ms = [], done = new Set(); let hi = 0, tip = 1e9, ty = 0; root.traverse((m) => { if (m.isSkinnedMesh && /^(skin_|cloth_)/.test((m.material && m.material.name) || '')) ms.push(m); });
  for (const m of ms) if (/^skin_/.test(m.material.name)) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) hi = Math.max(hi, P.getY(i)); }
  const inside = (P, i) => Math.abs(P.getX(i)) < 0.17 && P.getY(i) > hi * 0.66 && P.getY(i) < hi * 0.8; for (const m of ms) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (inside(P, i) && P.getZ(i) < tip) { tip = P.getZ(i); ty = P.getY(i); } }
  for (const m of ms) { const g = m.geometry, P = g.attributes.position, N = g.attributes.normal; if (done.has(g)) continue; done.add(g); const under = /^skin_/.test(m.material.name) ? 0.013 : 0;   /* (the skin a little further, or a far model's few corners let it through) */
    for (let i = 0; i < P.count; i++) { if (!inside(P, i) || Math.abs(P.getY(i) - ty) > 0.11) continue; const d = tip + from - P.getZ(i); if (d <= 0) continue;
    const k = Math.min(1, (0.11 - Math.abs(P.getY(i) - ty)) / 0.055), w = k * k * (3 - 2 * k), s0 = Math.exp(-d / most), s = 1 - w * (1 - s0), n = [N.getX(i) * s, N.getY(i) * s, N.getZ(i)], l = Math.hypot(...n) || 1; P.setZ(i, P.getZ(i) + w * (d - most * (1 - s0) + under * (1 - s0))); N.setXYZ(i, n[0] / l, n[1] / l, n[2] / l); } P.needsUpdate = N.needsUpdate = true; }
}
/** Put the people of another file into a cast's own glTF, before a crowd is built from it or it is attached: they then play its clips. `extra` null is no change. Returns how many came. */
export function addCast(gltf, extra, far = false, later = false) {
  if (!gltf || (!extra && !later)) return 0; const to = gltf.scene.getObjectByName('people') || gltf.scene; let n = 0;
  if (extra) for (const o of extra.scene.children.slice()) if (/^person_/.test(o.name) && !to.getObjectByName(o.name)) { to.add(o); n++; }
  for (const [id, from, tint] of HAIR_LOAN) lendCrop(to.getObjectByName('person_' + id), to.getObjectByName('person_' + from), id, tint);
  for (const o of to.children) roundChest(o);
  if (!later) for (const o of to.children) if (/^person_/.test(o.name) && !regrow(o, far)) thickenCrop(o);
  return n;
}
/** addCast for the full models, which come in while the game is being played: the hair is grown one head a frame, not all in one go (a second's stop on a slow machine). `few`: a phone's share of tufts */
export async function addCastSlowly(gltf, extra, few = false) {
  addCast(gltf, extra, false, true); let left = 1;
  for (const o of (gltf.scene.getObjectByName('people') || gltf.scene).children.slice()) { if (!/^person_/.test(o.name) || o.userData.grownHair) continue; if (!regrow(o, false, few)) thickenCrop(o); else if (--left < 1) { const t = performance.now(); await new Promise((r) => setTimeout(r, 30)); left = performance.now() - t > 400 ? 8 : 1; } }   /* (where a frame takes half a second already, eight at a time, or they would be minutes coming) */
}
/** the lamps as a person meets them. A carriage is lit by strips along its ceiling, stood in for by one lamp at head height in the aisle, and somebody standing at it was lit from inside their own head (a dark face, white
 *  brows) or from a hand's breadth in front of it (blank white eyes - set 297, shot 05). A lamp that near is taken as up at the ceiling, and along it toward whichever way the surface looks (the strips run the length of the car), and as no nearer than 1.5 m (1.5 to its 1.6 falloff = 1.91) */
const NEAR_N = ['#include <lights_fragment_begin>', 'nlN = normal;\n#include <lights_fragment_begin>'], nearLamp = (T) => 'vec3 nlN = vec3( 0.0 );\n' + T.ShaderChunk.lights_pars_begin.replace('max( pow( lightDistance, decayExponent ), 0.01 )', 'max( pow( lightDistance, decayExponent ), 1.91 )')
  .replace('vec3 lVector = pointLight.position - geometryPosition;', 'vec3 lVector = pointLight.position - geometryPosition; { vec3 uV = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz; lVector += ( 0.8 * uV + 1.1 * ( nlN - uV * dot( nlN, uV ) ) ) * ( 1.0 - smoothstep( 0.6, 2.0, length( lVector ) ) ); }');
/** The browser keeps its own decoded copy of every picture after it has gone to the graphics card. The made people's clothes and relief are never read back, so theirs is let go
 *  once each is there. Their skin and hair stay: _materialPasses and blink.js do read those. Returns how many pictures will go. */
export function releasePictures(gltf) {
  const seen = new Set(), wanted = new Set(); if (!gltf) return 0; const cloth = (mt) => /^cloth_/.test(mt.name || '');
  /* a far model's clothes, skin, hair and eyes are parts of one picture: let go of when the clothes were up, it was empty for whichever came to be drawn later, and a passenger looked out of blank white eyes or black ones */
  gltf.scene.traverse((m) => { if (m.isMesh && m.material && m.material.map && !cloth(m.material)) wanted.add(m.material.map.source); });
  const uses = new Map(); gltf.scene.traverse((m) => { if (m.isMesh && m.material) for (const t of [m.material.map, m.material.normalMap]) if (t) { const L = uses.get(t.source) || new Set(); L.add(t); uses.set(t.source, L); } });
  gltf.scene.traverse((m) => {
    if (!m.isMesh || !m.material) return; const mt = m.material;
    for (const t of [cloth(mt) ? mt.map : null, mt.normalMap]) {
      if (!t || seen.has(t) || !t.image || typeof t.image.close !== 'function' || wanted.has(t.source) || uses.get(t.source).size > 1) continue; seen.add(t);
      t.onUpdate = () => { t.onUpdate = null; t.image.close(); };
    }
  });
  return seen.size;
}
/** Choose a character for one more person. Preference: (a) unused anywhere, from `pool` (the category the mix rolled); (b) unused anywhere, from any category;
 *  (c) unused in this crowd (`local`: id -> count), least used globally; (d) least used in this crowd. `filter` (a spot only some fit) applies throughout; null when nobody fits.
 *  Random among equals, drawn from `rng` only. A character with `rare` (0..1, from people_meta.json: the one top hat) is taken only that fraction of the
 *  times it is drawn, in every step but the last, which must always find someone. */
export function pickChar(chars, pool, filter, rng, local, global = IN_USE) {
  const g = (c) => global.get(c.id) || 0, l = (c) => local.get(c.id) || 0;
  const draw = (list, rare = true) => { const a = list.slice(); while (a.length) { const i = Math.floor(rng() * a.length), c = a[i]; if ((!rare || !c.rare || rng() < c.rare) && (!filter || filter(c))) return c; a[i] = a[a.length - 1]; a.pop(); } return null; };   // filter lazily: it can be expensive
  const least = (list, key, rare) => { const by = new Map(); for (const c of list) { const k = key(c); (by.get(k) || by.set(k, []).get(k)).push(c); } for (const k of [...by.keys()].sort((x, y) => x - y)) { const c = draw(by.get(k), rare); if (c) return c; } return null; };
  return draw(pool.filter((c) => !g(c))) || draw(chars.filter((c) => !g(c))) || least(chars.filter((c) => !l(c)), g) || least(chars, (c) => l(c) * 1e6 + g(c), false);
}
// id -> [[material name, r, g, b multiplier (linear: 0.15 shows as ~0.42)], ...]. Review 8: the two long-coat women wore one pale striped coat that read as a bathrobe (now
// camel and dark navy); adult_casual2 and ya_ginger_lad one sweatshirt; teen_skirt and woman_mini one top (woman_mini's goes blue; her tartan was turned green at build)
/** garments whose asset left the body's skin in under them: the skin comes out through the cloth wherever the two are skinned differently. What the garment covers is not drawn
 *  (_hideSkinUnder). Review 68: ya_ginger_long's blouse showed a 4 cm patch of skin at the right shoulder blade and specks down the back */
const SKIN_UNDER = { ya_ginger_long: /lace_up_blouse/i,
  // review 78: skin triangles through the tee over the shoulder with the arm raised to the ear (phone_call) - the shoulder band, front and back, clear of the neckline and the sleeves
  adult_tattoo_muscle: { re: /^cloth_toptex1/i, back: { z: -9, y0: 1.38, y1: 1.53, r: 0.05, x0: 0.07, x1: 0.19 } } };
// One garment texture can carry two garments (MakeHuman's casualsuit: a T-shirt above, jeans below). { region: [u0, v0, u1, v1], rgb }
// re-dyes the texels inside that UV box: their brightness kept, their hue replaced, so the jeans and the shirt can differ.
function regionTint(mat, o) {
  const f = (x) => x.toFixed(4), prev = mat.onBeforeCompile, key = 'rgn' + (o.region || []).join(',') + (o.rgb || []).join(',') + (o.patch || []).join(';');
  /* patch: [u0, v0, u1, v1, du, dv] boxes drawn from the cloth du, dv away - MakeHuman's own logo printed front and back on the stock T-shirt (blind review r215, shot 06) */
  const P = (o.patch || []).map(([a, b, c, d, du, dv]) => `if (vMapUv.x > ${f(a)} && vMapUv.x < ${f(c)} && vMapUv.y > ${f(b)} && vMapUv.y < ${f(d)}) diffuseColor.rgb = diffuse * texture2D(map, vMapUv + vec2(${f(du)}, ${f(dv)})).rgb;`).join('\n');
  const R = o.region ? `if (vMapUv.x > ${f(o.region[0])} && vMapUv.x < ${f(o.region[2])} && vMapUv.y > ${f(o.region[1])} && vMapUv.y < ${f(o.region[3])}) { float lum = dot(texture2D(map, vMapUv).rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = lum * vec3(${o.rgb.map(f).join(', ')}); }` : '';
  mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
${P}
${R}
#endif`); };
  mat.customProgramCacheKey = () => key; mat.needsUpdate = true;
}
const HAIR_DARK_FLOOR = 0.03;   const HAIR_LIGHT_CEIL = 0.42;   /* (linear: sRGB #302a23 for #17120e) */
const GARMENT_TINT = { woman_dress: [[/^(alpha_|scalp_alpha_)hair/, 0.022, 0.014, 0.009]],   /* (golden blond under the saloon strips saturated to one gold shell - "a solid gold helmet", blind reviews r112, r113, r115; the ashier blond 0.52/0.46/0.56 was still "helmet-like" in r190 (shot 04). The hall lights take a light hair's colour into the tone curve's shoulder - 0.2 and 0.06 both still read gold, and only below ~0.03 does the picture's strand contrast come back: a warm brown) */
  teen_tee: [[/^alpha_hair_/i, 0.13, 0.065, 0.03]], woman_student: [[/^alpha_hair_/i, 0.147, 0.088, 0.058]],   // (dyed caramel and ash brown: with adult_baggy_knit they share one face, one skin and the same near-black bob - plainly the same woman at a glance, review 73)
  woman_mini: [[/skirt/i, 0.09, 0.12, 0.1], [/camisole/i, 0.22, 0.3, 0.55]], elder_woman_coat: [[/^cloth_coat\./i, 0.33, 0.2, 0.09, 'flat']], woman_coat: [[/elegantsuit/i, 0.07, 0.15, 0.1, 'flat']],   /* (her suit's source picture is a green marbled swirl: "a psychedelic marbled texture that reads as a broken material" - blind review r148; a plain bottle green) */
  ya_winter: [[/^cloth_coat\./i, 0.035, 0.045, 0.09, 'flat']], teen_tube: [[/skirt/i, 0.07, 0.12, 0.3, 'flat']], ya_ginger_lad: [[/casualsuit/i, 0.32, 0.32, 0.32, { region: [0, 0.41, 0.755, 1], rgb: [0.32, 0.42, 0.66] }]], adult_casual2: [[/casualsuit/i, 0.5, 0.95, 0.5, { region: [0, 0.41, 0.755, 1], rgb: [0.95, 1.3, 2.1] }]],   /* (each was dyed one colour from neck to ankle, a purple man and a green one: "an untextured recolour" - reviews r154; blue jeans under the tops) */
  man_kilt_casual: [[/sweater/i, 0.6, 0.54, 0.62]   /* (and the brogue's own white sock, its top cut ragged, showed between his charcoal hose and the shoe: the sock's island of the picture in the hose's colour - r194) */, [/Shoes_Oxford/i, 1, 1, 1, { region: [0.74, 0, 1, 0.45], rgb: [0.04, 0.04, 0.045] }]], teen_skater: [[/tennisshoes/i, 0.06, 0.06, 0.07]],
  adult_lusekofta: [[/winterboots/i, 0.12, 0.06, 0.025, 'flat']], adult_beret: [[/riding_boots/i, 0.05, 0.05, 0.05]],
  /* his close-cropped hair, light grey and lifted, under a cap over dark skin: the strip lights took the cut-out strands to a speckled white patch, read from behind as
     "a blown-out white smear for a face ... a broken texture" (blind reviews r154, both). Salt-and-pepper, a mid grey, on a dark scalp */
  elder_man_cap: [[/^(alpha_|scalp_alpha_)hair/, 0.16, 0.16, 0.155], [/casualsuit06/i, 1, 1, 1, { patch: [[0.19, 0.11, 0.30, 0.165, 0, 0.12], [0.435, 0.115, 0.63, 0.21, 0, 0.12], [0.73, 0.15, 0.755, 0.177, 0, 0.06]] }]],   /* (linear: sRGB #6e6e6d) */
  man_elder: [[/^skin_/, 1.6, 1.35, 1.15]], man_longcoat: [[/^skin_/, 0.78, 0.84, 1.05]], elder_man_suit: [[/^skin_/, 0.74, 0.86, 1.25]],
  woman_midi: [[/^alpha_brows/, 0.16, 0.1, 0.07], [/^skin_/, 1.1, 1.0, 0.9]],
  adult_leggings_knit: [[/^(alpha_|scalp_alpha_)hair/, 0.3, 0.12, 0.05], [/knitted_sweater/i, 0.42, 0.36, 0.26, 'flat'], [/^skin_/, 0.95, 0.86, 0.76]],   // (review 69: woman_midi's twin - one face, one black bob, one red jumper. Auburn now, in oatmeal, a shade darker)
  ya_tube_heels: [[/^alpha_brows/, 0.16, 0.1, 0.07]],
  // review 79/80 #7: man_hoodie read as man_student (one haircut, both near-black) - he is ash brown with blue eyes; of the trio ya_smile_halter / ya_tattoo_tank / sum_crop_bike,
  // the tattooed one has dyed copper-auburn hair and the cyclist a warm chestnut, so the three no longer share one colouring
  man_hoodie: [[/^alpha_hair/, 0.7, 0.46, 0.26], [/^alpha_brows/, 0.1, 0.065, 0.04], [/^eye_/, 1, 1, 1, { swap: 'eye_blue' }]],
  // the one young woman's face (skin_young_asian_female) on four ids: each her own colouring, so they are four people and not one twice (review 70)
  woman_student: [[/^(alpha_|scalp_alpha_)hair/, 0.34, 0.22, 0.15], [/^skin_/, 1.06, 0.97, 0.95]], adult_baggy_knit: [[/^(alpha_|scalp_alpha_)hair/, 0.16, 0.13, 0.12], [/^skin_/, 0.84, 0.71, 0.6]],
  teen_tee: [[/^alpha_hair/, 0.42, 0.15, 0.06], [/^scalp_alpha_hair/, 0.17, 0.055, 0.022], /* (a pale copper over a scalp of the same tint was bare skin wherever the locks parted) */ [/^skin_/, 1.1, 1.03, 1.0]],
  // (review 75: adult_vneck and adult_smile_blouse were one blonde, blue-eyed woman twice - adult_vneck is dark brown, warmer-skinned, darker-eyed)
  ya_ginger_braid: [[/^eye_/, 1, 1, 1, { swap: 'eye_bluegreen' }], [/^(alpha_|scalp_alpha_)hair/, 0.26, 0.07, 0.022]],   /* (a deeper copper: her pale peach strands drawn back tight read from above as a bald skin-coloured cap - blind reviews r126, r127) */   // (review 76: her face is adult_smile_blouse's under the same plaited cut - the green-grey eyes of a redhead tell them apart)
  adult_vneck: [[/^(alpha_|scalp_alpha_)hair/, 0.2, 0.12, 0.07], [/^alpha_brows/, 0.12, 0.08, 0.05], [/^skin_/, 1.0, 0.88, 0.78], [/^eye_/, 1.5, 1.36, 1.24, { swap: 'eye_brown' }]],   // (lifted: as painted, her brown read near-black and the whites grey-blue - review 77)
  girl_ginger: [[/casualsuit/i, 0.82, 0.88, 1.0, { region: [0, 0.44, 0.72, 1], rgb: [0.9, 1.25, 2.1] }]] };   // (her jeans' rust smear, calmed)   // (review 68: near-black brows read as a frown - a soft dark brown)   // (review 67: man_elder's skin grey and grimy, man_longcoat's orange - warmed and cooled)   // (review 13: the one maze-striped coat on two women - now a plain camel coat and a plain navy one; the tartan mini on two girls - teen_tube's now plain blue)   // (review 13: the boots' white texture parts stretched into white wedges at the boot tops - now the boot's own colour throughout)   // (review 11: man_beard's red jumper on man_kilt_casual too - now a dark burgundy; teen_skater's white trainers on sum_loose_shorts_w's template - now black)
const SCALP_OPT = { ya_winter: { back: 0.3, low: -0.2 }, teen_girl: { sparse: 1.01, brow: 1.25 }, man_hoodie: { dim: 0.6 }, girl_small: { brow: 1.42, col: '#7d6748' }, girl_school_kilt: { brow: 1.42, col: '#75593d' }, elder_man_suit: { col: '#8f8d89', crown: 1.0 }, elder_man_cap: { col: '#2e2a27' } };   // (review 75: teen_girl's crown showed pale specks where her centre parting left scalp uncovered - the whole scalp is hair-coloured, the hairline held up at 1.25 eye-widths so it is not a straight cut)
/** a face whose resting set reads as a scowl wears this much of the smile at rest (review 69: woman_midi - the brows are under her fringe, the frown is in the mouth) */
const REST_SMILE = { woman_midi: 0.3 };
/** the four garment groups the crowd keeps any one of under half of the people near by (_pick) */
const SEAT_EDGE = 0.15;   // how far in front of the hips seated cloth is laid on the cushion, m: 3 cm past its front edge (seat at 0.74 from the middle of the car, edge at 0.62), or the big triangles from there to the hem cut back through the corner of the cushion and it showed between the knees
const KILT_BELL = new Set(['man_kilt_casual', 'man_highland', 'adult_piper']);   // the grown men's kilts: none of the three is ever given a seat (_canSit), so theirs are hung as one bell for standing and walking (_kiltBell)
const garmentGroup = (c) => (/skirt|dress|sash/.test(c.outfit) ? 'skirt' : /kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit) ? 'kilt' : /shorts|leggings/.test(c.outfit) ? 'bare' : 'trousers');
/** 'f' or 'm', from the body's skin material (MPFB2 names them skin_..._female / skin_..._male), '' if neither */
const sexOf = (node) => { let s = ''; if (node) node.traverse((o) => { for (const x of o.material ? [].concat(o.material) : []) if (!s && /^skin_/.test(x.name || '')) s = /female/.test(x.name) ? 'f' : /male/.test(x.name) ? 'm' : ''; }); return s; };
// whose far model is poor close to (review 62: boy_kilt's and girl_school_kilt's jumpers a flat box with the arms out of the sleeves; red mouth smears and misaligned eyes on the
// decimated heads): they keep the full model 8 m further out - to about 19 m, where the far model's faults are a few pixels
const FOLD_PAINT = /^cloth_(slacks_trouser|car_coat|pea_coat|wool_coat|wool_coat_skirt|jacket|waxed_jacket|chino|jogger_sport|cargo_trouser|hoodie|leggings|cardigan|sweatee_top|blouse)_[a-z]+$/;   // plain cloths with folds painted in (_formShader)
const CUFF_REACH = 1.14;   // how far down the forearm a long sleeve comes, elbow 0, wrist bone 1 (_cuffGrip)
const LOD_POOR = new Set(['boy_kilt', 'girl_school_kilt', 'adult_piper', 'elder_man_suit', 'man_kilt_casual', 'adult_smile_blouse', 'woman_elder', 'boy_shorts', 'woman_puffer', 'ya_ginger_long', 'teen_runner', 'ya_smile_polo', 'staff_hivis', 'staff_woman', 'moira']);   // (the last four: torn hems, and the vest's stripes in rags - blind reviews r148)
// The share of a crowd's draws that take one of the made people while one is free (_madePool): most of those near the player or walking by, few of those far down the platform.
// By one share for all, the people already waiting took the twelve to the far end and whoever then walked past the player was drawn from the rest.
const MADE_NEAR = 0.85, MADE_FAR = 0.2, MADE_REACH = 14;
const FINGER_SIGN = 1;   // a positive turn about a finger bone's own X closes it toward the palm
const PHONE_SIDE = 1;    // the right hand (_fingerRig: side 0 is the left), which holds a phone to the ear (hold.js holdHands)
/** a head of tight curls shades as the ball it is: its sheets' own normals fan every way, so one took the lamps and the next to it none */
function roundNormals(THREE, g) {
  if (!g || g.userData.roundN || !g.attributes.normal) return; g.userData.roundN = true; g.computeBoundingBox();
  const P = g.attributes.position, N = g.attributes.normal, c = g.boundingBox.getCenter(new THREE.Vector3()), v = new THREE.Vector3(); c.y -= 0.03;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).sub(c).normalize(); N.setXYZ(i, v.x, v.y, v.z); } N.needsUpdate = true;
}
/** Skinning about the person, not the world's origin. three.js sums each vertex over its bones in world space and brings it back: a station stands 1.5 km from the origin, where a float holds a tenth of a
 *  millimetre, and the weights of the two vertices either side of a seam, equal but for their last digit, multiply that distance. Every seam opened by a hair: pale specks of skin all over the clothes, dark ones on the
 *  faces (reviews to r141: "white pixel specks show through the dark clothing"). The same sum with the mesh's own place (modelMatrix) taken off each bone first. Attached skins only, which all of ours are. */
export function nearSkinning(THREE) {
  const C = THREE.ShaderChunk; if (!C || C._nearSkin || !/bindMatrixInverse \* skinned/.test(C.skinning_vertex || '')) return false; C._nearSkin = true;
  C.skinning_vertex = `#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec3 skinO = modelMatrix[ 3 ].xyz;
	vec3 skinSum = ( mat3( boneMatX ) * skinVertex.xyz + ( boneMatX[ 3 ].xyz - skinO ) ) * skinWeight.x;
	skinSum += ( mat3( boneMatY ) * skinVertex.xyz + ( boneMatY[ 3 ].xyz - skinO ) ) * skinWeight.y;
	skinSum += ( mat3( boneMatZ ) * skinVertex.xyz + ( boneMatZ[ 3 ].xyz - skinO ) ) * skinWeight.z;
	skinSum += ( mat3( boneMatW ) * skinVertex.xyz + ( boneMatW[ 3 ].xyz - skinO ) ) * skinWeight.w;
	transformed = mat3( bindMatrixInverse ) * skinSum;
#endif`; return true;
}
export class AnimCrowd {
  /** gltf: people.glb (full detail), lodGltf: people_lod.glb. Either may be null; with only the LOD file everyone is drawn from it until attachFull(people.glb)
   *  (the game loads the small file first, so the station is drawn without waiting for the big one). */
  constructor(THREE, SkeletonUtils, gltf, max = 40, quality = 'high', lodGltf = null) {
    nearSkinning(THREE); this.THREE = THREE; this.SU = SkeletonUtils; this.max = max; this.quality = quality; this.people = []; this.rng = mulberry32(99); this.printRng = mulberry32(1149);   // prints draw from their own stream: the crowd's sequence is unchanged
    printAtlas(THREE);   // start loading the print atlas now, so the first T-shirts are not blank (null in Node)
    this.rAnim = quality === 'low' ? 20 : 40; this.rVis = quality === 'low' ? 70 : 140;   // (rVis: beyond the far end of the longest platform from anywhere on it - at 60 m people at the far end blinked out as you walked away)
    // (2026-11-15, people review 3: these two sat inside the comment above, so every change of clip snapped in one frame and the platform crowd had no cap on full-detail people)
    this.crossfade = 0.3; this.maxHi = quality === 'low' ? 6 : 40;   /* (40, was 28: the platform at 12-18 m was on the far model in 642 frames a run with a train in - review 82 item 5) */
    this.chars = []; this.meas = new Map();
    const prim = gltf || lodGltf, scene = prim.scene, holder = scene.getObjectByName('people') || scene;
    const meta = prim.meta || (lodGltf && lodGltf.meta) || null;   // optional models/people_meta.json: { <id>: { height } }
    const anims = prim.animations.map((a) => new THREE.AnimationClip(a.name, a.duration, a.tracks.map((k) => { const c = k.clone(); c.name = k.name; return c; })));   // shared clips address suffixed bones (hips_5): retarget to the canonical names
    const shared = {}; for (const a of anims) { const cat = catOf(a.name.includes('__') ? a.name.split('__')[1] : a.name); if (cat) (shared[cat] = shared[cat] || []).push(a); }
    for (const n of holder.children) {
      const m = /^person_(.+)$/.exec(n.name); if (!m) continue;
      const mt = meta && meta[m[1]], kid = /boy|girl|kid|child/.test(m[1]) && !/teen/.test(m[1]);
      const pools = {}; for (const k of Object.keys(shared)) { if (k === 'fidget' && !kid) continue; pools[k] = shared[k].filter((a) => !a.name.includes('__') || a.name.startsWith(m[1] + '__')); if (!pools[k].length) delete pools[k]; }
      if (!pools.idle) continue;
      const lodNode = !lodGltf ? null : gltf ? lodGltf.scene.getObjectByName('person_' + m[1]) : n;
      this.chars.push({ id: m[1], sex: sexOf(n || lodNode), node: gltf ? n : null, lodNode, outfit: (mt && mt.outfit) || 'trousers', pools, kid, small: /small/.test(m[1]), staff: /staff/.test(m[1]), elder: /elder/.test(m[1]) || (mt && mt.kind) === 'elder', kind: (mt && mt.kind) || '', made: !!(mt && mt.made), metaH: mt && mt.heightM, walkSpeed: (mt && mt.walkSpeedMps) || 1.3, rare: (mt && mt.rare) || 0 });
    }
    this.fit = {};   // body-fitting stats per character (bodyfit.js), for the tests
    for (const c of this.chars) { this.fit[c.id] = { hair: null, hairLod: null, legs: null, legsLod: null, trim: null, trimLod: null, web: null, webLod: null, shoes: null }; if (c.node) this._fitFull(c); if (c.lodNode) this._fitLod(c); if (!c.made) { this._hairTips(c.node); this._hairTips(c.lodNode); }
      const f = this.fit[c.id]; f.sunk = c.node && !c.made ? this._sinkSkin(c.node) : 0; f.sunkLod = c.lodNode && !c.made ? this._sinkSkin(c.lodNode) : 0; }   /* (skin a garment lies on, sunk a little under it: last, as the simplified model's fits are measured against the full model's skin as it came) */
    // a few garments darkened where the build's hue turn left them too loud: woman_mini's tartan turned green came out neon (review 7 asked for another tartan; a dark Black Watch green reads as one)
    this._materialPasses();   // (also run by attachFull: in the game the full model arrives after this, and went without them - review 82)
    // the 21 rigs share bone names; GLTFLoader suffixed the duplicates (hips_5 ...). The shared clips address the plain names -> canonicalise per clone.
    this.boneNames = new Set(); { const f = this.chars[0]; if (f) (f.node || f.lodNode).traverse((o) => { if (o.isBone) this.boneNames.add(o.name); }); }   // first rig keeps the plain names (spine_01 ... are REAL names: never strip blindly)
    this.canon = (n) => (this.boneNames.has(n) ? n : (this.boneNames.has(n.replace(/_\d+$/, '')) ? n.replace(/_\d+$/, '') : n));
    for (const a of anims) for (const k of a.tracks) { const m = /^(.*)\.(quaternion|position|scale)$/.exec(k.name); if (m) k.name = this.canon(m[1]) + '.' + m[2]; }
    for (const k of Object.keys(shared)) shared[k] = shared[k];
    // arms turned out of the hips, skirts and coats (bodyfit.js: armClip; the angles come from armfit.js, solved offline by tools/armfit.mjs): each character gets its own copies
    // of the arm clips with the upper-arm keys turned a few degrees outwards. The shared originals stay in pools0 for the solver and the tests. A clip that no turn
    // can clear (hands clasped behind the back, inside the pelvis: ARM_DROP) is simply not played, so long as the pool keeps another.
    this.armRigs = {}; this.armFit = {};
    for (const c of this.chars) {
      const rig = armRig(THREE, c.node || c.lodNode), tab = ARM_OUT[c.id], drop = ARM_DROP[c.id] || []; let n = 0; this.armRigs[c.id] = rig;
      c.pools0 = {}; for (const cat of Object.keys(c.pools)) c.pools0[cat] = c.pools[cat].slice();
      if (rig && tab) for (const cat of Object.keys(c.pools)) c.pools[cat] = c.pools[cat].map((clip) => {
        const cn = clip.name.split('__').pop(); let d = tab[cn];
        if (!d && cn === 'phone_call' && this._skirted(c) && tab.idle_a) d = [tab.idle_a[0] + 4, tab.idle_a[1] + 4];   // (the free hand of a call hangs at the thigh: inside a kilt or skirt hem - review 72; the phone arm is the hold's)
        if (!d) return clip;
        const nc = armClip(THREE, clip, armAxes(THREE, rig, clip), d[0], d[1]); if (nc !== clip) n++; return nc;
      });
      for (const cat of Object.keys(c.pools)) { const keep = c.pools[cat].filter((clip) => !drop.includes(clip.name.split('__').pop())); if (keep.length) c.pools[cat] = keep; }
      this.armFit[c.id] = n;
    }
    this.hasMade = this.chars.some((c) => c.made); this.madeFirst = null; this.castRng = mulberry32(0xc1ac);
    this.adults = this.chars.filter((c) => !c.kid && !c.staff); this.group = new THREE.Group(); this.group.name = 'crowd';
    this._v = new THREE.Vector3(); this.hasAnim = this.chars.length > 0; this._clock = 0; this.avoid = []; this.walker = null; this.gaitOn = !CLIP_WALK; this._gcount = {}; this.phones = !NO_PHONES; this.prng = mulberry32(0x70e5); this.bags = !NO_BAGS; this.brng = mulberry32(0xba95);   // phones have their own random stream: switching them off changes nothing else
    this.reserve = Math.min(10, Math.floor(max * 0.3));   // places kept free for passengers streaming on / off (a full platform must not starve the train doors)
  }
  /** the garment as Blender's cloth simulation settled it on a seat (tools/assets_people_mpfb.py seat_drape: the rest-space offset _seat), as a morph target that follows the
   *  person into and out of the sit: switched at once while the body blended for half a second, the dress bulged like a bustle sitting down and stood as a tube over bent
   *  thighs getting up (review 42). The morph's normals are full floats: written into the model's Int8 normals they rounded to nothing and the seated skirt drew black. */
  _seatMorph(p, dt) {
    const on = p.state === 'sit' ? 1 : 0;   // (from the moment they start to sit: held back until the settle had ended, the body wore the standing skirt on the seat for half a second - review 43)
    if (p.seatObj !== p.obj) { p.seatObj = p.obj; p.seatMeshes = []; if (p.obj) p.obj.traverse((m) => { if (!m.isSkinnedMesh || /boot|shoe/i.test((m.material && m.material.name) || '')) return; const g = m.userData.standGeo || m.geometry, sa = g.attributes._seat; if (!sa) return;   /* (not a boot: the cloth solver folded the shaft in under the knee - _bootShaft) */
      let mg = g.userData.morphGeo;   // (a geometry of its own, shared only by those who have morph influences: on the shared one, a clone without them broke the render - e2e)
      if (!mg) { mg = g.userData.morphGeo = g.clone();
        const d = new this.THREE.Float32BufferAttribute(sa.count * 3, 3); for (let i = 0; i < sa.count; i++) d.setXYZ(i, sa.getX(i), sa.getY(i), sa.getZ(i));
        const tmp = new this.THREE.BufferGeometry(); const P = g.attributes.position.clone(); for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + d.getX(i), P.getY(i) + d.getY(i), P.getZ(i) + d.getZ(i)); tmp.setAttribute('position', P); if (g.index) tmp.setIndex(g.index); tmp.computeVertexNormals();
        const n0 = g.attributes.normal, nd = new this.THREE.Float32BufferAttribute(sa.count * 3, 3), nn = tmp.attributes.normal;
        for (let i = 0; i < sa.count; i++) nd.setXYZ(i, nn.getX(i) - (n0 ? n0.getX(i) : 0), nn.getY(i) - (n0 ? n0.getY(i) : 0), nn.getZ(i) - (n0 ? n0.getZ(i) : 0));
        mg.morphAttributes.position = [d]; mg.morphAttributes.normal = [nd]; mg.morphTargetsRelative = true;
      }
      m.userData.standGeo = g; m.geometry = mg; m.updateMorphTargets(); if (m.material) m.material.needsUpdate = true; p.seatMeshes.push(m); }); p.seatW = on; }
    if (!p.seatMeshes || !p.seatMeshes.length) return;
    const T = on ? 1.0 : 0.5; p.seatW += Math.max(-dt / T, Math.min(dt / T, on - p.seatW));   // (in over the second the settle takes, out over the half second of the rise)
    for (const m of p.seatMeshes) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = p.seatW;
  }
  /** where the cushion is under a seated skirt (bodyfit.js uLegSeat): its height in the person's own frame, and how far it reaches in front of the hips */
  _seatCloth(p) {
    if (p.state !== 'sit' || p.seatY == null || !p.obj) return;
    if (p.clothObj !== p.obj) { p.clothObj = p.obj; p.clothFit = []; p.obj.traverse((m) => { const U = m.isSkinnedMesh && m.material && m.material.userData.legFit; if (!U) return; const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.min.y > 0.2) p.clothFit.push(U.uLegSeat.value); });   /* (skirts only: ya_smile_dress's ballet flats have the leg push too, and were drawn up to the seat) */ }
    for (const v of p.clothFit) v.set(p.seatY + (this.cushionUp || 0) - p.obj.position.y, SEAT_EDGE);
  }
  _seatDraped(c) { if (c.seatDrape === undefined) { c.seatDrape = false; for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { if (m.isMesh && m.geometry && m.geometry.attributes._seat) c.seatDrape = true; }); } return c.seatDrape; }
  /** woman_midi: her skirt's top band and the jumper's last few centimetres lie within millimetres of each other, and as the spine (the jumper) and the pelvis (the skirt) move
   *  apart the jumper came through the skirt as a row of red and black teeth (review 73, 74; also on the far model). The jumper is biased toward the eye in depth, so where they
   *  touch it is drawn over the skirt. (Drawing the skirt in or clipping its top bared the body; pushing the hem out flared the cuffs and did not hold once posed.) */
  _jumperOnTop(root) {
    root.traverse((m) => { if (!m.isSkinnedMesh || !/^cloth_.*(shirt|sweater|knit)/i.test((m.material && m.material.name) || '')) return;
      if (!m.material.userData.onTop) { m.material = m.material.clone(); m.material.userData.onTop = true; m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -8; } });
  }
  _skirted(c) { return /kilt|skirt|highland|dress/.test(c.outfit) && !/trews/.test(c.outfit); }
  /** no leg is drawn above a kilt's hem: at the front of a stride the thigh came through the cloth, "the kilt splits open, the leg pokes through" (blind reviews r249 - r265). The skin (and the legs
   *  made for people in long hose) from 3 cm over the hem (1.5 to r279, and the leg's rings were 5 cm apart: the knee went too, and from behind a sock stood open and empty) up to the hip is dropped, once per geometry; what the cloth then opens on is its own inside. Only for those who never sit: on a seat the children's bare knees stood apart from their kilts, with nothing between */
  _kiltLegs(n) {
    let hem = Infinity, top = -Infinity; const legs = [];
    n.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !m.geometry.attributes.position) return; const nm = m.material.name || '', P = m.geometry.attributes.position;
      if (/^cloth_.*(tartan|kilt)/i.test(nm)) for (let i = 0; i < P.count; i++) { hem = Math.min(hem, P.getY(i)); top = Math.max(top, P.getY(i)); } else if (/^(skin_|legs_skin_)/.test(nm) && m.geometry.index) legs.push(m); });
    if (!(top - hem > 0.2)) return 0; let cut = 0;
    for (const m of legs) { const g = m.geometry; if (g.userData.kiltLegs) continue; g.userData.kiltLegs = true; const P = g.attributes.position, I = g.index, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, leg = m.skeleton.bones.map((b) => /^(thigh|calf)_/.test(b.name)), keep = [];
      const under = (i) => { const y = P.getY(i); if (y < hem + 0.028 || y > top) return false; let w = 0; for (let c = 0; c < 4; c++) if (leg[SI.getComponent(i, c)]) w += SW.getComponent(i, c); return w > 0.5; };
      for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (under(a) || under(b) || under(c)) cut++; else keep.push(a, b, c); }
      if (keep.length < I.count) g.setIndex(keep); }
    return cut;
  }
  /** a kilt was modelled as a shell and a lining a few millimetres in from it; simplified apart from each other, the lining stood up to 2 cm in front of the shell, a paler ragged patch of the wrong
   *  tartan on the front of every kilt, standing or walking. The shell is drawn on both sides, so the lining is dropped: the triangles that face the wearer */
  _kiltLining(n) {
    n.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^cloth_.*tartan/i.test(m.material.name || '') || !m.geometry.index || m.geometry.userData.unlined) return; const g = m.geometry, P = g.attributes.position, I = g.index, keep = []; let cx = 0, cz = 0;
      g.userData.unlined = true; for (let i = 0; i < P.count; i++) { cx += P.getX(i) / P.count; cz += P.getZ(i) / P.count; }
      for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2), ux = P.getX(b) - P.getX(a), uy = P.getY(b) - P.getY(a), uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vy = P.getY(c) - P.getY(a), vz = P.getZ(c) - P.getZ(a);
        const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx, x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3 - cx, z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3 - cz; if (nx * x + nz * z >= 0) keep.push(a, b, c); }
      if (keep.length > I.count * 0.35) { g.setIndex(keep); m.material.side = this.THREE.DoubleSide; } });
  }
  /** a kilt hung as one bell: pelvis at the belt, giving way down its length to the thighs, the left's share running smoothly into the right's across the front and back. The file's weights
   *  jump from one leg to the other between neighbouring points of the apron, and the push that holds skirts off the legs (fitLegs) threw those points to either side of the knee: the front
   *  tore open at every stride. With no leg drawn above the hem (_kiltLegs) there is nothing to hold it off, so that push is off here */
  _sett(nm, rep = 1) { const k = nm + rep, S = this._setts = this._setts || {}; return S[k] || (S[k] = typeof document === 'undefined' ? null : tartanTile(this.THREE, Object.assign({}, KILT_SETT[nm], { rep }))); }
  /** the kilt laid out afresh in pleats (bodyfit.js pleatKilt), in its own woven tartan, darker in the folds; and its sporran made */
  _newKilt(n, id) {
    let kilt = null, spor = null; n.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_.*tartan/i.test(nm)) kilt = m; else if (/^sporran/.test(nm)) spor = m; }); if (!kilt) return;
    const K = pleatKilt(this.THREE, kilt, KILT_BELL.has(id)); if (!K || kilt.material.userData.kiltCloth) return; const t = this._sett(KILT_TARTAN[id]), mt = kilt.material = kilt.material.clone(); mt.userData.kiltCloth = true; mt.vertexColors = true; mt.side = this.THREE.DoubleSide; mt.roughness = 0.9; if (t) { mt.map = t; mt.color.setRGB(1, 1, 1); }
    if (spor) { sporranMade(this.THREE, spor, K); spor.geometry.userData.K = K; }
  }
  hangsAsBell(c) { return KILT_BELL.has(c.id); }
  _neverSits(kilt) { let o = kilt; while (o && !/^person_/.test(o.name)) o = o.parent; return !!o && KILT_BELL.has(o.name.replace(/^person_/, '').replace(/_lod$/, '')); }
  _kiltBell(n) {
    n.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^cloth_.*tartan/i.test(m.material.name || '')) return; const g = m.geometry, U = m.material.userData.legFit; if (U) U.uLegK = { value: 0 }; if (g.userData.pleated) { kiltSwing(this.THREE, m, g.userData.pleated); return; } if (g.userData.bell) return; g.userData.bell = true;
      const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, at = (re) => m.skeleton.bones.findIndex((b) => re.test(b.name)), pv = at(/^pelvis(_\d+)?$/), tl = at(/^thigh_l(_\d+)?$/), tr = at(/^thigh_r(_\d+)?$/); if (pv < 0 || tl < 0 || tr < 0) return;
      const jx = (i) => new this.THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()).applyMatrix4(m.bindMatrixInverse), L = jx(tl), R = jx(tr), dir = Math.sign(L.x - R.x) || 1, mid = (L.x + R.x) / 2;
      let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < P.count; i++) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); }
      /* the cloth stood out from the belt to a square corner at the hip: drawn in to a line from the belt to the hem */
      { const K = 14, hw = new Float32Array(K + 1), at2 = (y) => (y1 - y) / (y1 - y0) * K; for (let i = 0; i < P.count; i++) { const q = at2(P.getY(i)), k = Math.min(K, Math.round(q)); hw[k] = Math.max(hw[k], Math.abs(P.getX(i) - mid)); } for (let k = 1; k <= K; k++) if (!hw[k]) hw[k] = hw[k - 1];
        const f = hw.map((w, k) => Math.min(1, (hw[0] + (Math.max(hw[K], hw[0] * 1.25) - hw[0]) * Math.pow(k / K, 0.62)) / Math.max(1e-6, w)));
        for (let i = 0; i < P.count; i++) { const q = Math.max(0, Math.min(K - 1e-3, at2(P.getY(i)))), k = Math.floor(q); P.setX(i, mid + (P.getX(i) - mid) * (f[k] + (f[k + 1] - f[k]) * (q - k))); } P.needsUpdate = true; }
      const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, si = new Uint16Array(P.count * 4), sw = new Float32Array(P.count * 4);
      for (let i = 0; i < P.count; i++) { const k = 0.86 * ss(0.05, 1, (y1 - P.getY(i)) / (y1 - y0)), l = ss(-0.15, 0.15, (P.getX(i) - mid) * dir); si.set([pv, tl, tr, 0], i * 4); sw.set([1 - k, k * l, k * (1 - l), 0], i * 4); }
      g.setAttribute('skinIndex', new this.THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new this.THREE.BufferAttribute(sw, 4)); });
  }
  /** a jumper, or a Highland dress jacket, worn with a kilt hangs outside it. Tucked in, it left the belt and the kilt's waist standing round it as hoops ("rigid hoops standing clear of the waist", "belts stand off torsos" - blind
   *  reviews r266, r267, r137), and drawn in to it they tore. The jumper is kept to 9.5 cm below the waist (trimUnderSkirt's margin), let out over the kilt, and the belt under it is not drawn */
  _knitKilt(n) { const w = { kilt: null, belt: null, tops: [] }; n.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_.*tartan/i.test(nm)) w.kilt = m; else if (nm === 'belt') w.belt = m; else if (/^cloth_.*(sweater|Suit-tie-Jacket)/i.test(nm)) w.tops.push(m); }); return w.kilt && w.tops.length ? w : null; }
  /** a tailored jacket is modelled with its lining, and with its pockets' flaps as pieces of their own: let out over a kilt the lining came through the front in dark wedges, and the bits of the flaps left by the
   *  cut hung in the air. The faces of its body that face the wearer go, and any piece of fewer than 12 faces */
  _jacketShell(m) {
    const g = m.geometry, P = g.attributes.position, I = g.index, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (g.userData.shell || !I) return; g.userData.shell = true;
    const arm = m.skeleton.bones.map((b) => /arm|hand|clavicle|thumb|index|middle|ring|pinky|neck|head/.test(b.name)), armed = (i) => { let w = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) w += SW.getComponent(i, c); return w > 0.3; };
    const id = new Map(), par = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, at = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } at[i] = id.get(k); }
    const size = new Map(); let cx = 0, cz = 0, lo = Infinity; for (let t = 0; t < I.count; t += 3) { const a = find(at[I.getX(t)]); for (let e = 1; e < 3; e++) par[find(at[I.getX(t + e)])] = a; } for (let t = 0; t < I.count; t += 3) { const r = find(at[I.getX(t)]); size.set(r, (size.get(r) || 0) + 1); lo = Math.min(lo, P.getY(I.getX(t))); }
    let n = 0; for (let i = 0; i < P.count; i++) if (!armed(i)) { cx += P.getX(i); cz += P.getZ(i); n++; } cx /= n || 1; cz /= n || 1; const keep = [];
    for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (size.get(find(at[a])) < 12) continue; if (!armed(a) && !armed(b) && !armed(c) && Math.max(P.getY(a), P.getY(b), P.getY(c)) < lo + 0.42) {
      const ux = P.getX(b) - P.getX(a), uy = P.getY(b) - P.getY(a), uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vy = P.getY(c) - P.getY(a), vz = P.getZ(c) - P.getZ(a), nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1, x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3 - cx, z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3 - cz;
      if ((nx * x + nz * z) / (L * (Math.hypot(x, z) || 1)) < -0.15) continue; } keep.push(a, b, c); }
    g.setIndex(keep);
  }
  _jumperOver(n) { const w = this._knitKilt(n); if (!w) return 0; if (w.kilt.geometry.userData.under) return 1;   /* (done already: the game goes over its cast twice, and the second time this came back with nothing moved and handed the kilt on to _beltIn, which let its top out again - through the jumper, in a row of teeth) */
    let k = 0; for (const t of w.tops) if (/jacket/i.test(t.material.name)) this._jacketShell(t); 
    /* what of the kilt is under the jumper goes in by up to 2.5 cm: the jumper is a few long faces, and between their corners the kilt came out through it in wedges */
    const g = w.kilt.geometry, P = g.attributes.position; if (!g.userData.under) { g.userData.under = true; const S = 48, hem = new Float32Array(S).fill(9); let cx = 0, cz = 0; for (let i = 0; i < P.count; i++) { cx += P.getX(i) / P.count; cz += P.getZ(i) / P.count; } const bin = (x, z) => Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * S) % S;
      for (const m of w.tops) { const Q = m.geometry.attributes.position, I = m.geometry.index, SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, arm = m.skeleton.bones.map((b) => /arm|hand|clavicle|thumb|index|middle|ring|pinky/.test(b.name)); for (let t = 0; t < I.count; t++) { const i = I.getX(t); let v = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) v += SW.getComponent(i, c); if (v > 0.3) continue; const s = bin(Q.getX(i) - cx, Q.getZ(i) - cz); hem[s] = Math.min(hem[s], Q.getY(i)); } }
      let lo = 9; for (const h of hem) lo = Math.min(lo, h); for (let s = 0; s < S; s++) if (hem[s] > lo + 0.06) hem[s] = lo + 0.03;   /* (a sector with no corner of the hem in it) */
      if (g.userData.pleated) { const h0 = hem.slice(); for (let s = 0; s < S; s++) for (let e = -4; e <= 4; e++) hem[s] = Math.min(hem[s], h0[(s + e + S) % S]); }   /* (a jacket's hem has a corner only every 20 degrees or so: between them the next edge up was taken for the hem, and tartan came through above it) */
      for (let i = 0; i < P.count; i++) { const x = P.getX(i) - cx, z = P.getZ(i) - cz, u = Math.min(1, Math.max(0, (P.getY(i) - hem[bin(x, z)] - 0.012) / 0.04)), r = Math.hypot(x, z) || 1e-6; if (u > 0) { const q = 1 - 0.025 * u * u * (3 - 2 * u) / r; P.setX(i, cx + x * q); P.setZ(i, cz + z * q); } } P.needsUpdate = true;
      if (g.userData.pleated && this._neverSits(w.kilt)) { const I = g.index, keep = [], hid = (i) => P.getY(i) > hem[bin(P.getX(i) - cx, P.getZ(i) - cz)] + 0.045; for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(hid(a) && hid(b) && hid(c))) keep.push(a, b, c); } const C = g.attributes.color; for (let i = 0; i < P.count; i++) { const u = Math.min(1, Math.max(0, (P.getY(i) - hem[bin(P.getX(i) - cx, P.getZ(i) - cz)] - 0.008) / 0.012)), q = 1 - 0.94 * u; C.setXYZ(i, C.getX(i) * q, C.getY(i) * q, C.getZ(i) * q); } g.setIndex(keep); } }   /* (and what is well up under it is not drawn, the band inside the hem dark: chips of tartan came through a jacket's pockets) */ for (const t of w.tops) k += hangsOver(t, w.kilt, 0.009);   /* (over the kilt as it now is: fitted before it was drawn in, the jumper stood 2 cm too wide and her hands hung inside it) */ if (w.belt) { w.belt.visible = false; w.belt.userData.under = true; } return k; }
  /** the belt of a kilt was one stiff hoop, up to 5 cm wider than the jumper tucked into it: "rigid hoops standing clear of the torso, with the hollow inside visible" (blind reviews r267, both; r266).
   *  The kilt's top edge is drawn in (or let out) to 7 mm outside the jumper, angle by angle, all of it over the top 5 cm and dying away 24 cm down. Runs after the jumper is trimmed to the belt */
  _beltIn(n) {
    let kilt = null; const tops = []; n.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_.*tartan/i.test(nm)) kilt = m; else if (/^cloth_.*sweater/i.test(nm)) tops.push(m); }); if (!kilt || !tops.length || kilt.geometry.userData.beltIn) return 0; kilt.geometry.userData.beltIn = true;
    const P = kilt.geometry.attributes.position, S = 48; let y1 = -Infinity; for (let i = 0; i < P.count; i++) y1 = Math.max(y1, P.getY(i)); let cx = 0, cz = 0, k = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) > y1 - 0.03) { cx += P.getX(i); cz += P.getZ(i); k++; } cx /= k; cz /= k;
    const bin = (x, z) => Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * S) % S, top = new Float32Array(S), belt = new Float32Array(S).fill(9);
    for (const m of tops) { const Q = m.geometry.attributes.position, I = m.geometry.index, SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, arm = m.skeleton.bones.map((b) => /arm|hand|clavicle|thumb|index|middle|ring|pinky/.test(b.name)), isArm = (i) => { let w = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) w += SW.getComponent(i, c); return w > 0.3; };
      for (let t = 0; t < (I ? I.count : 0); t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (v.some(isArm)) continue; for (let a = 0; a <= 8; a++) for (let b = 0; a + b <= 8; b++) { const w = [a / 8, b / 8, 1 - (a + b) / 8]; let x = -cx, y = 0, z = -cz; for (let e = 0; e < 3; e++) { x += Q.getX(v[e]) * w[e]; y += Q.getY(v[e]) * w[e]; z += Q.getZ(v[e]) * w[e]; } if (y < y1 - 0.045 || y > y1 + 0.02) continue; const s = bin(x, z); top[s] = Math.max(top[s], Math.hypot(x, z)); } } }
    for (let i = 0; i < P.count; i++) if (P.getY(i) > y1 - 0.025) { const x = P.getX(i) - cx, z = P.getZ(i) - cz, s = bin(x, z); belt[s] = Math.min(belt[s], Math.hypot(x, z)); }
    if ([...top].filter((q) => q > 0).length < S * 0.7) return 0;
    const fill = (a, none) => { for (let s = 0; s < S; s++) if (a[s] === none) for (let e = 1; e < S; e++) { const p = a[(s + e) % S], q = a[(s + S - e) % S]; if (p !== none || q !== none) { a[s] = p !== none ? p : q; break; } } return a; }; fill(top, 0); fill(belt, 9);
    let d = Array.from(top, (q, s) => q + 0.007 - belt[s]); for (let e = 0; e < 3; e++) d = d.map((q, s) => 0.5 * q + 0.25 * (d[(s + 1) % S] + d[(s + S - 1) % S]));
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), u = Math.min(1, Math.max(0, (y - (y1 - 0.24)) / 0.19)); if (u <= 0) continue; const x = P.getX(i) - cx, z = P.getZ(i) - cz, r0 = Math.hypot(x, z) || 1e-6, a = ((Math.atan2(x, z) / (2 * Math.PI) + 1) * S - 0.5 + S) % S, s0 = Math.floor(a), fr = a - s0, w = u * u * (3 - 2 * u), k1 = 1 + Math.max(-0.06, Math.min(0.03, d[s0 % S] * (1 - fr) + d[(s0 + 1) % S] * fr)) * w / r0; P.setX(i, cx + x * k1); P.setZ(i, cz + z * k1); }
    P.needsUpdate = true;
    return Math.max(...d.map(Math.abs));
  }
  /** does this person's legwear take the seated skin weights (_skirtSit)? skirts and kilts; and shorts, whose front panel, left on the pelvis while the thigh rose, folded into the
   *  hip crease and opened V-shaped holes over the seat (user report: adult_cap_shorts on a bench) */
  _sitCloth(c) { return !c.pet && !c.made; }   /* (made people's clothes are weighted to sit down as they are) */
  /** the bodyfit.js fits of the full-detail model (people.glb). None for a `made` person (tools/people_clachan.mjs): every fit here mends something the MakeHuman
   *  clothes, hair and heads of people.glb get wrong, and measured on people without the fault they only do harm (trimmed waistbands, a scalp cap over a drawn hairline) */
  _fitFull(c) { this._once(c, c.node, 'fitFull', () => this._fitFullNow(c)); }
  /** the models are shared by every crowd (the platform's and each train's riders), and the fits change them: fitted once more by the second crowd, 23 people were spoiled in the game and in no
   *  test sheet (a tee torn at the hem, hair standing out 7 cm, scalps shifted - blind reviews r148). Fitted once; the later crowds take the first one's figures */
  _once(c, n, key, fn) {
    const f = this.fit[c.id], u = n.userData; if (u[key]) { Object.assign(f, u[key]); return; }
    const was = Object.assign({}, f); fn(); const got = {}; for (const k of Object.keys(f)) if (f[k] !== was[k]) got[k] = f[k]; Object.defineProperty(u, key, { value: got, enumerable: false });   /* (not enumerable: clone() copies userData through JSON) */
  }
  _cropRoots(root) { let h = null; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^alpha_hair_tail/.test(nm)) gatherTail(m.geometry); if (!h && /^alpha_hair_(crop|side_part|swept|fuzz|curl_top|bob_moira|long|crown)/.test(nm)) h = m.material; }); return h ? cropRoots(this.THREE, root, hairColour(this.THREE, h), !!root.userData.lentHair) : 0; }
  /** the roots under lent hair, painted on the skin where the old cards had a cap laid over it: how many points took the colour, or null if none did */
  _lentRoots(n) { const roots = this._cropRoots(n); return roots ? { roots, tris: roots } : null; }
  _fitFullNow(c) {
    if (c.made) { this._tidyCloth(c); this._cuffGrip(c.node); slimMade(this.THREE, c.id, c.node); if (c.id === 'adaeze') slimArms(this.THREE, c.node); puffGilet(this.THREE, c.node, roundOnce); if (!this._skirted(c)) this._hemLegs(c.node); this._cropRoots(c.node); if (c.id === 'moira') softFringe(this.THREE, c.node, { texels }); return; }   /* (their jackets' hems were let go of by the thighs all the same) */
    const T = this.THREE, n = c.node, f = this.fit[c.id], sk = this._skirted(c), lent = !!n.userData.lentHair;   /* (hair lent by one of the made men: none of the mending the old cards need) */
    f.face = this._faceFit(n);   // first: the scalp and the trims below share the skin's attributes, and should see the smoothed head
    if (/kilt|skirt|highland/.test(c.outfit) && !/trews/.test(c.outfit)) this._extendHem(n); if (KILT_TARTAN[c.id]) this._newKilt(n, c.id);
    f.sleeves = this._wholeSleeves(n) || this._sleeveTubes(n);
    f.hair = lent ? 0 : fitHair(T, n); f.hat = underHat(n); f.fringe = lent ? 0 : liftFringe(n) + unevenFringe(n); if (c.id === 'girl_ginger') slimHair(n); dressShorts(T, n);
    f.scalp = lent ? this._lentRoots(n) : fitScalp(T, n, SCALP_OPT[c.id]);   // hair-coloured roots under the hair, so a gap between strands is not a bare patch
    if (!lent) { f.round = roundHair(T, n); f.loose = looseHairs(T, n); }   // and the hair's own outline rounded: 850 triangles to a head
    f.hose = fitHoseLegs(T, n);   // legs for the people in long socks (theirs were deleted with the skin a garment hid); the kilt is held off these
    f.legs = sk ? fitLegs(T, n, Object.assign(f.hose ? { radii: f.hose.radii } : {}, /pencil|midi/.test(c.outfit) ? { slim: 0.05, margin: 0.012, slimRamp: 0.03, slimCap: 0.4 } : { slimRamp: 0.04 })) : null;   // (a pencil skirt fits close: the thighs came through its front mid-stride - review 3)   // skirts held off the thighs (shader patch + slimmed thigh skin)
    if (KILT_BELL.has(c.id)) this._kiltBell(n);
    if (/kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit)) { this._kiltLining(n); if (KILT_BELL.has(c.id)) this._kiltLegs(n); }
    f.trim = sk ? trimUnderSkirt(T, n, c.id === 'woman_midi' ? { skirtTo: 0.012 } : /kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit) && this._knitKilt(n) ? { margin: 0.095 } : {}) : null; if (/kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit)) f.belt = this._jumperOver(n) || this._beltIn(n);   // tops: nothing drawn under the skirt's waist edge
    if (c.id === 'woman_midi') this._jumperOnTop(n);
    f.cuffs = !sk && /trousers|trews|leggings/.test(c.outfit) ? this._extendCuffs(n) : 0;
    f.waist = !sk ? this._closeWaist(n) : 0;   // a top that stopped a hand short of the waistband, let down to it
    f.underTop = !sk && /trousers|shorts|trews|leggings/.test(c.outfit) ? trimUnderTop(T, n) : null;
    f.under = !sk && /trousers|shorts|trews|leggings/.test(c.outfit) ? trimUnderTrousers(T, n) : null;   // no skin left under trousers to come through the seat
    f.legsUp = /shorts/.test(c.outfit) && f.under ? this._legsUp(n, f.under.lo) : 0;
    f.web = trimWebbing(T, n);
    f.pinholes = fillPinholes(T, n);   // belt-loop and rivet holes in the jeans, closed
    f.skinHid = SKIN_UNDER[c.id] ? this._hideSkinUnder(n, SKIN_UNDER[c.id].re || SKIN_UNDER[c.id], SKIN_UNDER[c.id].back) : 0;
    this._pushOut(n, /croptop/i, 0.005);   /* (a crop top's hem lay in the skin, and came and went in teeth) */
    f.shoeTop = this._pushOut(n, /shoe|sneaker|boot|flats/i, 0.007);   // the sock or boot top held just off the shin, so the calf does not come through it in teeth
    f.shorts = sk && !f.hose ? underShorts(T, n) : null;   // nobody in a skirt is bare under it
    f.shoes = fitShoes(T, n);   // a stiff shoe that bends at the ball of the foot (the full-detail model only: the simplified one's few big faces gain nothing from it, and it is seen from beyond ~11 m)
    if (c.id === 'ya_smile_halter') this._pushOut(n, /ShadesTex/i, 0.008, /jeanstex1/i);   /* (the jeans came through the hem of the top) */
    f.hemLegs = !sk ? this._hemLegs(n) : 0; f.hairPress = this._hairPress(c.id, n);
    { const t0 = performance.now(); f.cloth = this.quality === 'low' ? 0 : smoothClothes(T, n); if (c.id === 'teen_crop_leggings') this._pushOut(n, /tennisshoes/i, 0.007, /lycra/i);   /* (and the leggings through the socks) */ this.clothMs = (this.clothMs || 0) + performance.now() - t0; }
  }
  /** how near its end each point of long loose hair lies: 0 from 18 cm up, 1 at the lowest (aHairTip, _hairShader). Hair that stops at the shoulder has none, and reads 0 */
  _hairTips(n) {
    if (!n) return; const T = this.THREE, L = []; let lo = 9, hi = -9;
    n.traverse((m) => { if (!m.isMesh || !m.material || !/^alpha_hair(?!fur)/.test(m.material.name || '') || /afro|braid|dread|curl|corn|patsy/i.test(m.material.name)) return; const P = m.geometry.attributes.position; L.push(m.geometry); for (let i = 0; i < P.count; i++) { const y = P.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); } });
    if (!L.length || hi - lo < 0.5) return;
    for (const g of L) { if (g.attributes.aHairTip) continue; const P = g.attributes.position, A = new Float32Array(P.count); for (let i = 0; i < P.count; i++) A[i] = Math.max(0, 1 - (P.getY(i) - lo) / 0.18); g.setAttribute('aHairTip', new T.BufferAttribute(A, 1)); }
  }
  /** Scraps left in the made people's clothes: lone quads a centimetre long (a cut waistband's, 120 of them on one coat) drew a broken pale line round the middle; and moira's scarf had two of the coat's
   *  buttons in front of its ends and the points of the collar through its roll (blind review r147). Index only; the points stay. Returns the triangles dropped */
  _tidyCloth(c) {
    let gone = 0; const coat = c.id === 'moira';
    c.node.traverse((m) => { if (!m.isMesh || !m.material || !/^cloth_/.test(m.material.name || '') || !m.geometry.index || m.geometry.userData.tidied) return; const g = m.geometry, P = g.attributes.position, I = g.index; g.userData.tidied = true;
      const up = new Int32Array(P.count).map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let t = 0; t < I.count; t += 3) { const a = top(I.getX(t)); up[top(I.getX(t + 1))] = a; up[top(I.getX(t + 2))] = a; }
      const S = new Map(); for (let i = 0; i < P.count; i++) { const r = top(i); let q = S.get(r); if (!q) S.set(r, q = { n: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }); q.n++; [P.getX(i), P.getY(i), P.getZ(i)].forEach((v, k) => { q.lo[k] = Math.min(q.lo[k], v); q.hi[k] = Math.max(q.hi[k], v); }); }
      const wool = coat && /wool_coat_moira/.test(m.material.name), keep = [];
      if (wool) for (const [r, q] of S) if (q.n > 900 && q.lo[1] > 1.25) {   /* the scarf's roll: its picture was cut along the front and round the middle, and the coat's tan bled in at the cuts - a pink cross under the chin ("hard vertical seam", reviews r152, both). The tartan goes on by where the cloth lies instead, turned back on itself at the middle of a check, where it is the same both ways */
        const U = g.attributes.uv, V = [], cx = (q.lo[0] + q.hi[0]) / 2, cz = (q.lo[2] + q.hi[2]) / 2, N = 16, B = Array.from({ length: N }, () => [0, 0, 0]);
        for (let i = 0; i < P.count; i++) if (top(i) === r) { const x = P.getX(i) - cx, z = P.getZ(i) - cz, a = Math.atan2(x, z), b = ((a / (2 * Math.PI) + 1) % 1) * N, y = P.getY(i), R = Math.hypot(x, z); V.push([i, a, b, y, R]); const e = B[Math.floor(b) % N]; e[0]++; e[1] += y; e[2] += R; }
        const at = (b, k) => { const f = b - 0.5, i = Math.floor(f), t = f - i, A = B[(i + N) % N], C = B[(i + 1) % N]; return (A[k] / Math.max(1, A[0])) * (1 - t) + (C[k] / Math.max(1, C[0])) * t; };
        const sett = 0.0692, fold = (s) => { const t = ((s % 1) + 1) % 1; return t < 0.5 ? t : 1 - t; };
        for (const [i, a, b, y, R] of V) { const ph = Math.abs(Math.atan2(y - at(b, 1), R - at(b, 2))) / Math.PI; U.setXY(i, 0.0684 + sett * (0.5 + 3 * Math.abs(a) / Math.PI), 0.8867 + sett * (0.13 + 0.74 * fold(0.25 + 1.5 * ph))); }
        U.needsUpdate = true;
        /* and most of it was wound inside out, so only the turned hems were lit as an outside: each face is turned to look away from the roll's middle, and shaded smoothly over the cuts */
        const pt = (i) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [x, y, z]; }, W = new Map(), key = (i) => pt(i).map((v) => Math.round(v * 2000)).join(), NO = g.attributes.normal;
        const F = [], E = new Map();
        for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (top(v[0]) !== r) continue; const [A, C, D] = v.map(pt), e = C.map((x, k) => x - A[k]), f = D.map((x, k) => x - A[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
          const x = (A[0] + C[0] + D[0]) / 3 - cx, y = (A[1] + C[1] + D[1]) / 3, z = (A[2] + C[2] + D[2]) / 3 - cz, R = Math.hypot(x, z), b = ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * N, dr = R - at(b, 2), out = [x / R * dr, y - at(b, 1), z / R * dr], h = v.map(key), q3 = F.length;
          F.push({ t, v, h, n, d: n[0] * out[0] + n[1] * out[1] + n[2] * out[2], s: 0 }); for (let k = 0; k < 3; k++) { const p = h[k], w = h[(k + 1) % 3]; if (p === w) continue; const ek = p < w ? p + '|' + w : w + '|' + p; (E.get(ek) || E.set(ek, []).get(ek)).push([q3, p < w ? 1 : -1]); } }
        const nb = F.map(() => []); for (const l of E.values()) if (l.length === 2) { const [[a, x], [b, y]] = l, same = x === y ? -1 : 1; nb[a].push([b, same]); nb[b].push([a, same]); }
        for (let k = 0; k < F.length; k++) { if (F[k].s) continue; F[k].s = 1; const Q = [k]; let sum = 0; for (let z = 0; z < Q.length; z++) { const f = F[Q[z]]; sum += f.s * f.d; for (const [b, same] of nb[Q[z]]) if (!F[b].s) { F[b].s = f.s * same; Q.push(b); } } if (sum < 0) for (const z of Q) F[z].s *= -1; }   /* (neighbours agree, and each sheet of them votes: judged one by one, the faces in the creases went the wrong way) */
        for (const f of F) { if (f.s < 0) { I.setX(f.t + 1, f.v[2]); I.setX(f.t + 2, f.v[1]); } for (const h of f.h) { const w = W.get(h) || [0, 0, 0]; for (let k = 0; k < 3; k++) w[k] += f.s * f.n[k]; W.set(h, w); } }
        for (const [i] of V) { const w = W.get(key(i)); if (!w) continue; const l = Math.hypot(...w) || 1; NO.setXYZ(i, w[0] / l, w[1] / l, w[2] / l); } NO.needsUpdate = true; I.needsUpdate = true; }
      if (c.id === 'lewis' && /sweatee_top/.test(m.material.name)) {   /* his shorts stand out as far as his jumper's hem and cut it off in a ragged line ("a ragged, paper-thin edge over the trousers", reviews r153): the rib is let out 12 mm */
        const y0 = Math.min(...[...S.values()].filter((q) => q.n > 200).map((q) => q.lo[1])), L = []; let cx = 0, cz = 0;
        for (let i = 0; i < P.count; i++) if (P.getY(i) < y0 + 0.05 && Math.abs(P.getX(i)) < 0.3) { L.push(i); cx += P.getX(i); cz += P.getZ(i); } cx /= L.length || 1; cz /= L.length || 1; const R = (i) => Math.hypot(P.getX(i) - cx, P.getZ(i) - cz);
for (let i = 0; i < P.count; i++) { const h = P.getY(i) - y0; if (h > 0.1 || Math.abs(P.getX(i)) > 0.3) continue; const k = 0.012 * (1 - h / 0.1) / Math.max(0.05, R(i)); P.setX(i, P.getX(i) + (P.getX(i) - cx) * k); P.setZ(i, P.getZ(i) + (P.getZ(i) - cz) * k); } P.needsUpdate = true; }
      for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], q = S.get(top(v[0])), wide = Math.max(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2]); let out = q.n <= 4 && wide < 0.025;
        if (wool && !out) { const y = (q.lo[1] + q.hi[1]) / 2; out = (q.n < 40 && wide < 0.035 && y > 1.0 && y < 1.2) || (q.n < 12 && wide > 0.04 && y > 1.28) || (q.n === 684 && v.some((i) => P.getY(i) < 1.375 && P.getZ(i) < 0)); }
        if (out) gone++; else keep.push(...v); }
      if (keep.length < I.count) g.setIndex(keep); });
    return gone;
  }
  /** The made people's sleeves end in a mouth as wide as the elbow, partly weighted to the hand: with a bag in it the hand turned and the cuff flared "into a rigid cone around a thin wrist" (blind reviews
   *  r145, both). A sleeve that reaches the wrist goes with the forearm alone, and over its last third is drawn in to a cuff that sits round the arm. Bind pose; once a mesh. Returns the sleeves done */
  _cuffGrip(n) {
    const T = this.THREE, canon = (x) => x.replace(/_\d+$/, (d) => (/_0\d$/.test(d) ? d : '')); let done = 0;
    n.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^cloth_/i.test(m.material.name || '') || !m.geometry.attributes.skinIndex || m.geometry.userData.cuffGrip) return; const g = m.geometry; g.userData.cuffGrip = true;
      const coat = /wool_coat_moira/.test(m.material.name), bands = [], nm = m.skeleton.bones.map((b) => canon(b.name)), P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, at = (b) => { const i = nm.indexOf(b); return i < 0 ? null : new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()); };
      for (const s of ['l', 'r']) { const E = at('lowerarm_' + s), H = at('hand_' + s), fi = nm.indexOf('lowerarm_' + s); if (!E || !H) continue; const ax = H.clone().sub(E), L = ax.length(), hand = nm.map((b) => new RegExp('^(hand|thumb|index|middle|ring|pinky|finger).*_' + s + '$').test(b)), A = [], v = new T.Vector3(); ax.divideScalar(L); let tm = 0;
        for (let i = 0; i < P.count; i++) { let w = 0; for (let c = 0; c < 4; c++) { const b = SI.getComponent(i, c); if (b === fi || hand[b]) w += SW.getComponent(i, c); } if (w < 0.3) continue; v.fromBufferAttribute(P, i).sub(E); const t = v.dot(ax) / L, r = v.addScaledVector(ax, -t * L).length(); if (t < 0.3 || r > 0.2) continue; A.push([i, t, r]); tm = Math.max(tm, t); }
        if (tm < 0.82 || A.length < 12) continue;
        /* and it stopped at the wrist bone, 6 - 8 cm short of the hand: every coat and jumper on them looked a size too small in the arm and too big round it (blind reviews r149, both: "inflated", "a moulded
           shell"). A sleeve covers the wrist: from just under the elbow down it is let out to CUFF_REACH */
        if (tm < CUFF_REACH) { const ex = (CUFF_REACH - tm) / (tm - 0.3); for (const a of A) { const d = (a[1] - 0.3) * ex * L; P.setXYZ(a[0], P.getX(a[0]) + ax.x * d, P.getY(a[0]) + ax.y * d, P.getZ(a[0]) + ax.z * d); a[1] += (a[1] - 0.3) * ex; } tm = CUFF_REACH; }
        const end = A.filter((a) => a[1] > tm - 0.14), c0 = new T.Vector3(); for (const [i, t] of end) c0.add(v.fromBufferAttribute(P, i).sub(E).addScaledVector(ax, -t * L)); c0.divideScalar(end.length);   /* (the mouth's own middle, off the bone's line) */
        const rm = end.reduce((q, a) => q + v.fromBufferAttribute(P, a[0]).sub(E).addScaledVector(ax, -a[1] * L).sub(c0).length(), 0) / end.length, want = 0.145 * L, k1 = Math.min(1, want / rm); 
        for (const [i, t] of A) { let f = Math.min(1, Math.max(0, (t - (tm - 0.42)) / 0.34)); f = f * f * (3 - 2 * f); if (f <= 0) continue; const k = 1 + (k1 - 1) * f; v.fromBufferAttribute(P, i).sub(E).addScaledVector(ax, -t * L).sub(c0); const d = v.clone().multiplyScalar(k - 1).addScaledVector(c0, -0.6 * f * (1 - k1)); P.setXYZ(i, P.getX(i) + d.x, P.getY(i) + d.y, P.getZ(i) + d.z); }
        /* the cuff is turned in, and the turned edge lay so close under the sleeve that a corner of it came out through the cloth: a torn nick at every cuff. The open edge goes 22% nearer the arm */
        if (g.index) { const I = g.index, near = new Map(A.filter((a) => a[1] > tm - (coat ? 0.42 : 0.25)).map((a) => [a[0], a[1]])), key = (i) => Math.round(P.getX(i) * 4000) + ',' + Math.round(P.getY(i) * 4000) + ',' + Math.round(P.getZ(i) * 4000), E2 = new Map();
          for (let q = 0; q < I.count; q += 3) for (let k = 0; k < 3; k++) { const a = I.getX(q + k), b = I.getX(q + (k + 1) % 3); if (!near.has(a) || !near.has(b)) continue; const ka = key(a), kb = key(b); if (ka === kb) continue; const e = ka < kb ? ka + '|' + kb : kb + '|' + ka; E2.set(e, (E2.get(e) || 0) + 1); }
          const open = new Set(); for (const [e, k] of E2) if (k === 1) for (const q of e.split('|')) open.add(q); const ring = new Set(), mv = []; for (const e of E2.keys()) { const [a, b] = e.split('|'); if (open.has(a) !== open.has(b)) ring.add(open.has(a) ? b : a); }
          for (const [i, t] of near) { const k = key(i); if (open.has(k)) mv.push([i, t, 0.22]); else if (ring.has(k) && t < tm - 0.03) mv.push([i, t, 0.16]); }   /* (and the next row in, but not the fold itself) */
          if (coat) { const inn = new Map(mv.map((a) => [a[0], 1])), R = 0.15 * L;   /* (hers is crumpled as well, inside and out: drawn in close round the arm, the turned edge inside it, and a cuff put over it) */
            for (const [i, t] of near) { const f = Math.min(1, Math.max(0, (t - (tm - 0.4)) / 0.12)); v.fromBufferAttribute(P, i).sub(E).addScaledVector(ax, -t * L).addScaledVector(c0, -0.4); const r = v.length() || 1e-4, k = inn.has(i) ? 0.62 * R / r : f < 1 ? Math.min(1, (0.043 + (0.86 * R - 0.043) * f) / r) : 0.86 * R / r, dt = inn.has(i) ? Math.min(0, tm - 0.05 - t) * L : t > tm - 0.045 ? (tm - 0.005 - t) * L : 0; v.multiplyScalar(k - 1).addScaledVector(ax, dt); P.setXYZ(i, P.getX(i) + v.x, P.getY(i) + v.y, P.getZ(i) + v.z); }
            bands.push({ E, ax, L, c: c0.clone().multiplyScalar(0.4), R: R * 1.07, t0: tm - 0.3, t1: tm + 0.01, bone: fi, ref: [...near].sort((a, b) => a[1] - b[1])[0][0], drop: [...near].filter((a) => a[1] > tm - 0.26).map((a) => a[0]) }); }
          else if (mv.length >= 12) for (const [i, t, k] of mv) { v.fromBufferAttribute(P, i).sub(E).addScaledVector(ax, -t * L).addScaledVector(c0, -0.4); v.multiplyScalar(-k); P.setXYZ(i, P.getX(i) + v.x, P.getY(i) + v.y, P.getZ(i) + v.z); } }
        for (const [i] of A) { let w = 0, sl = -1, keep = -1; for (let c = 0; c < 4; c++) { const b = SI.getComponent(i, c); if (b === fi) keep = c; if (hand[b]) { w += SW.getComponent(i, c); sl = c; SW.setComponent(i, c, 0); } } if (w > 0) { if (keep >= 0) SW.setComponent(i, keep, SW.getComponent(i, keep) + w); else { SI.setComponent(i, sl, fi); SW.setComponent(i, sl, w); } } }
        done++; }
      if (done) { for (const q of [P, SI, SW]) { q.needsUpdate = true; if (q.isInterleavedBufferAttribute) q.data.needsUpdate = true; } } if (bands.length) this._cuffBand(g, bands); });
    return done;
  }
  /** a turned-back cuff round the end of each sleeve in `bands`, in the coat's own cloth, going with the forearm: it covers a sleeve end too crumpled to mend. Added to the geometry g */
  _cuffBand(g, bands) {
    const T = this.THREE, S = 20, A = g.attributes, n0 = A.position.count, out = {}, under = new Set(bands.flatMap((b) => b.drop)), idx = [], v = new T.Vector3(), w = new T.Vector3(), rows = [[0, 0.86, 0, -1], [0, 1, 0.8, -0.6], [0.04, 1.03, 1, 0], [0.95, 1, 1, 0], [1, 0.96, 0.7, 0.7], [1, 0.84, 0, 1], [0.6, 0.8, -1, 0]];   /* along, radius, normal out, normal along */
    for (const k of Object.keys(A)) { const q = A[k], a = out[k] = []; for (let i = 0; i < n0; i++) for (let c = 0; c < q.itemSize; c++) a.push(q.getComponent(i, c)); }
    for (let t = 0; t < g.index.count; t += 3) { const f = [0, 1, 2].map((k) => g.index.getX(t + k)); if (!f.every((i) => under.has(i))) idx.push(...f); }   /* (the sleeve's own end is left out where the cuff lies over it: the strap and button on it came out through the cuff, a brown spike at each wrist - set 166, shot 03) */
    let base = n0; for (const b of bands) { const e1 = new T.Vector3(0, 0, 1).addScaledVector(b.ax, -b.ax.z).normalize(), e2 = new T.Vector3().crossVectors(b.ax, e1);
      for (const [f, r, no, na] of rows) for (let s = 0; s <= S; s++) { const h = s / S * Math.PI * 2; w.copy(e1).multiplyScalar(Math.cos(h)).addScaledVector(e2, Math.sin(h)); v.copy(b.E).addScaledVector(b.ax, (b.t0 + (b.t1 - b.t0) * f) * b.L).add(b.c).addScaledVector(w, b.R * r); const N = w.clone().multiplyScalar(no).addScaledVector(b.ax, na).normalize();
        for (const k of Object.keys(A)) { const q = A[k]; if (k === 'position') out[k].push(v.x, v.y, v.z); else if (k === 'normal') out[k].push(N.x, N.y, N.z); else if (k === 'skinIndex') out[k].push(b.bone, 0, 0, 0); else if (k === 'skinWeight') out[k].push(1, 0, 0, 0); else if (k === 'uv') out[k].push(q.getX(b.ref) + 0.012 * Math.sin(h), q.getY(b.ref) + 0.01 * f); else for (let c = 0; c < q.itemSize; c++) out[k].push(q.getComponent(b.ref, c)); } }
      for (let r = 0; r < rows.length - 1; r++) for (let s = 0; s < S; s++) { const p = base + r * (S + 1) + s, q = p + S + 1; idx.push(p, p + 1, q + 1, p, q + 1, q); } base += rows.length * (S + 1); }
    for (const k of Object.keys(A)) { const q = A[k]; g.setAttribute(k, k === 'skinIndex' ? new T.BufferAttribute(new Uint16Array(out[k]), 4) : new T.BufferAttribute(new Float32Array(out[k]), q.itemSize)); }
    g.setIndex(idx);
  }
  /** a jacket or a shirt that hangs below the hips kept the pelvis's weights down to its hem: at every stride the forward thigh came out through it, and the hem read as torn ("saw-toothed against the
   *  leggings" - blind reviews r143 and r144, all four). From the hip down it takes the weights of the trousers under it, so the two go together. Returns the points changed */
  _hemLegs(n) {
    const T = this.THREE, canon = (x) => x.replace(/_\d+$/, (d) => (/_0\d$/.test(d) ? d : '')), legs = [], tops = []; let hip = null;
    const legwear = (m) => { const P = m.geometry.attributes.position, ys = new Float32Array(P.count); for (let i = 0; i < P.count; i++) ys[i] = P.getY(i); ys.sort(); return ys[Math.floor((P.count - 1) * 0.98)] < hip + 0.3; };   /* (_legwear's test, which needs the bone names the crowd works out later) */
    n.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^cloth_/i.test(m.material.name || '') || /shoe|boot|flats|sneaker|sock|hose|bag|belt|strap|hat|cap/i.test(m.material.name) || !m.geometry.attributes.skinIndex) return;
      if (hip === null) { const i = m.skeleton.bones.findIndex((b) => canon(b.name) === 'thigh_l'); if (i >= 0) hip = new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()).y; }
      if (hip !== null) (legwear(m) ? legs : tops).push(m); });
    if (hip === null || !legs.length || !tops.length) return 0; const L = [], names = (m) => m.skeleton.bones.map((b) => canon(b.name)); let done = 0;
    for (const m of legs) { const P = m.geometry.attributes.position, nm = names(m); for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > hip - 0.45 && y < hip + 0.16) L.push([P.getX(i), y, P.getZ(i), m.geometry.attributes, i, nm]); } }
    if (L.length < 30) return 0;
    for (const m of tops) { const g = m.geometry; if (g.userData.hemLegs) continue; g.userData.hemLegs = true; const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, nm = names(m), at = new Map(nm.map((b, i) => [b, i])), ni = new Uint16Array(P.count * 4), nw = new Float32Array(P.count * 4); let k0 = 0;
      let lo = 1e9; for (let i = 0; i < P.count; i++) lo = Math.min(lo, P.getY(i)); if (lo < hip - 0.4) continue;   /* (a one-piece, or a long coat: its skirt hangs free of the legs) */
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), o = new Map(); let arm = 0; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c), b = SI.getComponent(i, c); if (w > 0) { o.set(b, (o.get(b) || 0) + w); if (/arm|hand|finger|thumb|index|middle|ring|pinky|clavicle/.test(nm[b])) arm += w; } }
        let k = Math.min(1, Math.max(0, (hip + 0.06 - y) / 0.09)); k = k * k * (3 - 2 * k); if (arm > 0.15) k = 0;
        if (k > 0) { const x = P.getX(i), z = P.getZ(i), N = []; let far = 9; for (const t of L) { const e = t[1] - y; if (e * e >= far) continue; const dx = t[0] - x, dz = t[2] - z, d = dx * dx + e * e + dz * dz; if (d >= far) continue; let q = N.length; while (q > 0 && N[q - 1][0] > d) q--; N.splice(q, 0, [d, t]); if (N.length > 6) N.pop(); if (N.length === 6) far = N[5][0]; }
          if (N[0][0] < 0.0064) { for (const [b, w] of o) o.set(b, w * (1 - k)); let s = 0; for (const [d] of N) s += 1 / (d + 1e-4); for (const [d, t] of N) for (let c = 0; c < 4; c++) { const w = t[3].skinWeight.getComponent(t[4], c); if (!(w > 0)) continue; const b = at.get(t[5][t[3].skinIndex.getComponent(t[4], c)]); if (b !== undefined) o.set(b, (o.get(b) || 0) + k * w / (d + 1e-4) / s); } k0++; } }
        const best = [...o].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((a, e) => a + e[1], 0) || 1; best.forEach(([b, w], c) => { ni[i * 4 + c] = b; nw[i * 4 + c] = w / sum; }); }
      if (k0) { g.setAttribute('skinIndex', new T.BufferAttribute(ni, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(nw, 4)); done += k0; } }
    return done;
  }
  /** the full model's head: smoothed (face.js smoothHead), and the per-vertex face terms the skin shader reads (faceDetail: cavity, flush, shine) */
  _faceFit(root) {
    const T = this.THREE; let skin = null, eye = null;
    root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !m.geometry) return; const nm = m.material.name || ''; if (/^skin_/.test(nm)) skin = skin || m; else if (/^eye_/.test(nm)) eye = eye || m; });
    if (!skin) return null;
    return { added: smoothHead(T, skin, { eyes: eye }), detail: faceDetail(T, skin, eye) };
  }
  /** the fits of the simplified model (people_lod.glb). Its cloth is made of far bigger flat faces, so its hidden skin gives way more; its own skin is too coarse to
   *  measure the legs on, so it takes the full model's leg radii - measured now when both are here, else the same numbers from legradii.js (tools/legradii.mjs). */
  _fitLod(c) { this._once(c, c.lodNode, 'fitLod', () => this._fitLodNow(c)); }
  _fitLodNow(c) {
    if (c.made) { this._cuffGrip(c.lodNode); slimMade(this.THREE, c.id, c.lodNode); if (c.id === 'adaeze') slimArms(this.THREE, c.lodNode); this._cropRoots(c.lodNode); return; }
    const T = this.THREE, n = c.lodNode, f = this.fit[c.id], sk = this._skirted(c), lent = !!n.userData.lentHair;
    if (!lent) this._hairPress(c.id, n);
    f.fromFull = c.node ? this._lodFromFull(c) : 0;
    if (/kilt|skirt|highland/.test(c.outfit) && !/trews/.test(c.outfit)) this._extendHem(n); if (KILT_TARTAN[c.id]) this._newKilt(n, c.id);
    const w = this._knitKilt(n); if (w && w.tops.some((m) => /sweater/i.test(m.material.name) && !m.geometry.userData.fromFull && m.geometry.index.count > 3000)) this._wholeSleeves(n) || this._sleeveTubes(n);   /* (the full model's jumper, in people_lod.glb by tools/people_lodtops.mjs: its sleeves need the same mending) */
    f.hairLod = lent ? 0 : fitHair(T, n); f.hatLod = underHat(n); f.fringeLod = lent ? 0 : liftFringe(n) + unevenFringe(n); if (c.id === 'girl_ginger') slimHair(n); dressShorts(T, n);
    f.scalpLod = lent ? this._lentRoots(n) : fitScalp(T, n, SCALP_OPT[c.id]); if (!lent) f.roundLod = roundHair(T, n, { levels: 1, bend: 0.0011 });   /* (once over, where it bends most; and the hairline's strands, aHairUp, which only the near models had) */
    f.hoseLod = fitHoseLegs(T, n);
    const radii = (f.hoseLod && f.hoseLod.radii) || (f.legs && f.legs.radii) || LEG_RADII[c.id];
    f.legsLod = sk ? fitLegs(T, n, { radii, slim: 0.055, slimCap: 0.55, slimRamp: 0.2 }) : null;
    if (KILT_BELL.has(c.id)) this._kiltBell(n);
    if (/kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit)) { this._kiltLining(n); if (KILT_BELL.has(c.id)) this._kiltLegs(n); }
    f.trimLod = sk ? trimUnderSkirt(T, n, c.id === 'woman_midi' ? { skirtTo: 0.012 } : /kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit) && this._knitKilt(n) ? { margin: 0.095 } : {}) : null; if (/kilt|highland/.test(c.outfit) && !/trews/.test(c.outfit)) f.belt = this._jumperOver(n) || this._beltIn(n);
    if (c.id === 'woman_midi') this._jumperOnTop(n);
    f.cuffsLod = !sk && /trousers|trews|leggings/.test(c.outfit) ? this._extendCuffs(n) : 0;
    f.waistLod = !sk ? this._closeWaist(n) : 0;   // a top that stopped a hand short of the waistband, let down to it
    f.underTopLod = !sk && /trousers|shorts|trews|leggings/.test(c.outfit) ? trimUnderTop(T, n) : null;
    f.underLod = !sk && /trousers|shorts|trews|leggings/.test(c.outfit) ? trimUnderTrousers(T, n) : null;
    f.legsUpLod = /shorts/.test(c.outfit) && f.underLod ? this._legsUp(n, f.underLod.lo) : 0;
    f.webLod = trimWebbing(T, n);
    f.pinholesLod = fillPinholes(T, n);
    f.skinHidLod = SKIN_UNDER[c.id] ? this._hideSkinUnder(n, SKIN_UNDER[c.id].re || SKIN_UNDER[c.id], SKIN_UNDER[c.id].back) : 0;   // the simplified body has a few triangles joining a hand to a thigh
    f.puffLod = this._puffOuter(n);
    f.shortsLod = sk && !f.hoseLod ? underShorts(T, n) : null;
  }
  /** A garment the simplification all but destroyed (the kilted children's and man_kilt_casual's jumpers: 39 - 42 triangles for the full model's 1440) hung from the
   *  shoulders as a cape, the sleeves joined to the sides (review 69). It takes the full model's garment instead - already fitted, as _fitFull runs first - its skin
   *  indices put on to the simplified skeleton by bone name. Only where the two skeletons bind alike (they are one rig), else the garment is left as it is. */
  _lodFromFull(c) {
    const F = new Map(); let n = 0;
    c.node.traverse((m) => { if (m.isSkinnedMesh && m.geometry.index && /^cloth_/.test(m.material.name || '')) F.set(m.material.name, m); });
    c.lodNode.traverse((m) => {
      if (!m.isSkinnedMesh || !m.geometry.index || !m.geometry.attributes.skinIndex) return;
      const s = F.get(m.material.name); if (!s) return;
      if (m.geometry.userData.fromFull) { n++; return; }
      const nl = m.geometry.index.count / 3, nf = s.geometry.index.count / 3; if (/shoe|sneaker|Monk_Strap|Oxford|boot|flats/i.test(m.material.name) ? nf <= nl || nf > 1600 : nl >= 120 || nf < 8 * nl) return;   /* (shoes: a third of their faces had gone and the seams of their picture with them, which left shards of black, white and brown; whole they are some 200 faces more) */
      const strip = (b) => b.name.replace(/_\d+$/, ''), lodAt = new Map(m.skeleton.bones.map((b, i) => [strip(b), i])), map = s.skeleton.bones.map((b) => lodAt.get(strip(b)));
      if (!m.bindMatrix.equals(s.bindMatrix) && m.bindMatrix.elements.some((e, i) => Math.abs(e - s.bindMatrix.elements[i]) > 1e-4)) return;
      const used = new Set(), SI0 = s.geometry.attributes.skinIndex, SW0 = s.geometry.attributes.skinWeight; for (let i = 0; i < SI0.count; i++) for (let k = 0; k < 4; k++) if (SW0.getComponent(i, k) > 0.001) used.add(SI0.getComponent(i, k));   // (only the bones it hangs from: the two rigs' roots differ by a centimetre)
      for (const i of used) if (map[i] !== undefined && s.skeleton.boneInverses[i].elements.some((e, k) => Math.abs(e - m.skeleton.boneInverses[map[i]].elements[k]) > 0.02)) return;   // (the rigs differ by 2 - 5 mm a bone: invisible on a jumper; man_kilt_casual's by 12 - 17 mm at the shoulders, still far less than his far jumper's 42 faces were off - review 72)
      const g = s.geometry.clone(), SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
      for (let i = 0; i < SI.count; i++) for (let k = 0; k < 4; k++) { const j = map[SI.getComponent(i, k)]; if (j === undefined) { if (SW.getComponent(i, k) > 0.001) return; SI.setComponent(i, k, 0); } else SI.setComponent(i, k, j); }
      // written into the shared geometry in place: the far model's clones made before the full model arrived (attachFull) hold this very geometry
      const G = m.geometry; for (const k of Object.keys(G.attributes)) if (!g.attributes[k]) G.deleteAttribute(k);
      for (const k of Object.keys(g.attributes)) G.setAttribute(k, g.attributes[k]); G.morphAttributes = {};   // (no morphs: the far model's meshes have no influences for them)
      G.setIndex(g.index); G.clearGroups(); for (const gr of g.groups) G.addGroup(gr.start, gr.count, gr.materialIndex); G.computeBoundingSphere(); G.computeBoundingBox();
      G.userData.fromFull = true; n++;
    });
    return n;
  }
  /** On the simplified model the layers under an outer garment were simplified harder than it (the staff work suit is 137 vertices under a 1714-vertex vest), so their
   *  flat faces come through it: the vest became a patchwork of orange on navy and the long coats showed jeans through holes (review 7, on the true far model). The outer
   *  garment is moved out along its own normals, once (the geometry is shared by every clone): none for the vest (since review 9 it is painted on to the suit itself), 1 cm for a coat (its own simplification now keeps its seams and enough faces: tools/assets_people_mpfb.py lod_uv) - nothing at 6 m and more. */
  _puffOuter(n) {
    let k = 0; n.traverse((m) => {
      if (!m.isMesh || !m.material || m.geometry.userData.puffed) return; const nm = m.material.name || '', d = /^cloth_hivis/.test(nm) ? 0 : /^cloth_coat\./.test(nm) ? 0.01 : 0; if (!d) return;
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal; if (!N) return;
      // one direction per point in space: vertices split along a seam (different normals at one place) move together, so no crack opens along the seam
      const key = (i) => Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000), acc = new Map(), ks = [];
      for (let i = 0; i < P.count; i++) { const kk = key(i); ks.push(kk); const a = acc.get(kk) || [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); acc.set(kk, a); }
      for (let i = 0; i < P.count; i++) { const a = acc.get(ks[i]), l = Math.hypot(a[0], a[1], a[2]) || 1; P.setXYZ(i, P.getX(i) + a[0] / l * d, P.getY(i) + a[1] / l * d, P.getZ(i) + a[2] / l * d); N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }   // (and shaded smooth with them: the coats' split normals lit them as white shards)
      for (const A of [P, N]) { A.needsUpdate = true; if (A.isInterleavedBufferAttribute) A.data.needsUpdate = true; } g.userData.puffed = true; g.computeBoundingSphere(); k++;
    });
    return k;
  }
  /** the side light (FORM) and, on cloth, the reflectance floor, the nap's rim and creases (CLOTH) */
  _formShader(mt) {
    if (mt._formHook) return; mt._formHook = true;   /* (a property, as _skinHook: not copied to a clone, which loses the hook too) */
    const T = this.THREE; if (!FORM.value) FORM.value = new T.Vector4(1, 0, 0, 0); if (!AXIS.value) AXIS.value = new T.Vector2(0, 1);
    const n = mt.name || '', cloth = /^cloth_/.test(n), hard = /shoe|boot|sneaker|flats|bag|belt|leather/i.test(n), prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey, f3 = (x) => x.toFixed(4);
    mt.onBeforeCompile = function (sh, rr) {
      if (prev) prev.call(this, sh, rr); if (sh.fragmentShader.indexOf('uForm') >= 0) return; sh.uniforms.uForm = FORM; sh.uniforms.uAxis = AXIS; sh.uniforms.uWrap = WRAP;
      let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uForm;').replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
uniform float uWrap;
void RE_Direct_Wrap( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = dot( geometryNormal, directLight.direction ), wr = max( 0.0, nl + 0.55 ) / 1.55;
  reflectedLight.directDiffuse += uWrap * max( 0.0, 0.8 * wr * wr * ( 1.4 - 0.4 * wr ) - saturate( nl ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Wrap`.replace('uWrap * max( 0.0,', /^alpha_/.test(n) ? '0.0 * uWrap * max( 0.0,' : 'uWrap * max( 0.0,'))
        .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n#if defined( RE_IndirectDiffuse )\n' + (/^(legs_)?skin_/.test(n) ? SKIN_FORM : /^alpha_/.test(n) ? 'irradiance *= 1.0 + uForm.w * dot( inverseTransformDirection( normal, viewMatrix ), uForm.xyz );' : CLOTH_FORM) + '\n#endif');
      /* a carriage is lit by strips along its length, stood in for by one lamp at head height in the middle of the car: whoever stood beside it had a face burnt white, eyes and lips with it, and an orange
         blaze in the parting (r279, shot 05). Nobody is counted as nearer to a lamp than 1.5 m (1.5 to the lamp's 1.6 falloff = 1.91) */
      /* the made people's plain cloths have their folds painted into the picture, soft grey strokes that stay put however the cloth hangs: "smeared grey shading", "painted cloth folds" (blind reviews r149, both).
         Where the picture's own blur is darker than the cloth as a whole, it is brought back up to it; weave, seams and buttons are finer than the blur and stay. Its soft pale strokes are painted lights, and go the same way ('a smeared sheen', r150) */
      if (FOLD_PAINT.test(n)) f = f.replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{ float sz = log2( float( textureSize( map, 0 ).x ) ); vec3 lw = vec3( 0.3, 0.59, 0.11 ); float bl = dot( textureLod( map, vMapUv, max( sz - 5.6, 0.0 ) ).rgb, lw ), me = dot( textureLod( map, vMapUv, max( sz - 2.0, 0.0 ) ).rgb, lw ); diffuseColor.rgb *= clamp( pow( me / max( bl, 1e-4 ), 0.9 ), 0.7, 1.5 ); }
#endif`);
      f = f.replace('#include <lights_pars_begin>', nearLamp(T)).replace(...NEAR_N);
      /* the normal and the view are read where the triangle covers the pixel, not at its middle, which at an edge lies past it: there the normal is carried on round, and the cloth took a full glancing
         reflection - a row of single bright pixels down every sleeve and round every collar (blind review r147; they are there with the contact shading off) */
      if (!/^alpha_/.test(n)) { const inside = (k) => T.ShaderChunk[k].replace(/^(\s*)varying /gm, '$1centroid varying '); sh.vertexShader = sh.vertexShader.replace('#include <normal_pars_vertex>', inside('normal_pars_vertex')).replace('varying vec3 vViewPosition;', 'centroid varying vec3 vViewPosition;');
        f = f.replace('#include <normal_pars_fragment>', inside('normal_pars_fragment')).replace('varying vec3 vViewPosition;', 'centroid varying vec3 vViewPosition;'); }
      if (/^alpha_/.test(n)) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + ROLL_OFF);   /* (left out, dark hair under a saloon lamp was lit to a flat tan, every blotch of its picture showing: "wood plank" - shot 05, r267) */
      if (!/^alpha_/.test(n)) f = f.replace('#include <common>', `#include <common>
${lampGLSL()}`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular ) && defined( RE_IndirectDiffuse )
{ vec3 lr = irradiance * RECIPROCAL_PI * ${f3(cloth && !hard ? LAMPS.cloth : LAMPS.skin)}; radiance += lr * lampSky( inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ), material.roughness );
#ifdef USE_CLEARCOAT
clearcoatRadiance += lr * lampSky( inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ), material.clearcoatRoughness );
#endif
}
#endif`)
        /* (an edge pixel's normal is carried past the triangle's edge, where the gloss runs away: single white pixels on noses and lips) */
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( ${/^skin_/.test(n) ? '0.2' : '0.5'} ) );${/^(legs_)?skin_/.test(n) ? `
#if defined( RE_IndirectDiffuse )
/* the skin's own film gives back light of the light's colour, more where it turns away and where it faces up: without it a dark arm was one flat brown, 45 20 4, under a car full of tubes (reviews r154, both) */
{ vec3 upS = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float nvS = saturate( dot( geometryNormal, geometryViewDir ) ), riS = 1.0 - nvS;${/fcMot/.test(f) ? ` { vec3 rS = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ); /* the ceiling's tubes on the oil of the skin: brow, nose and lips more than cheeks, broken up as the skin's tone is */ reflectedLight.indirectSpecular += irradiance * RECIPROCAL_PI * lampSky( rS, 0.34 ) * ( 0.02 + 0.09 * riS * riS * riS ) * ( 0.55 + 1.3 * vFace.z ) * clamp( 1.0 + 0.6 * fcMot, 0.5, 1.4 ) * ( 1.0 - vFace.x ); }` : ''} reflectedLight.indirectSpecular += irradiance * RECIPROCAL_PI * ( 0.008 + 0.075 * riS * riS * riS )${/varying vec4 vEar;/.test(f) ? ' * ( vEar.r + vEar.g + vEar.b > 0.0 ? 1.0 - min( 1.0, vEar.a * 1.6 ) : 1.0 )' : ''} * ( 0.45 + 0.75 * saturate( dot( geometryNormal, upS ) * 0.6 + 0.4 ) ); }
#endif` : ''}
${cloth && !hard ? 'reflectedLight.indirectSpecular = min( reflectedLight.indirectSpecular, 0.012 + 0.5 * reflectedLight.indirectDiffuse );' : ''}
${ROLL_OFF}`);
      if (cloth) {
        f = f.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix( vec3( ' + f3(CLOTH.floor) + ' ), vec3( 1.0 ), diffuseColor.rgb );' + (hard ? '' : `
/* the cloth's own grain, a millimetre or two of nap and thread, which the pictures are too coarse to hold within arm's reach: "one smooth moulded shell", "blurry and rubbery at close range" (reviews r150, both).
   Each size goes out as it nears a pixel */
{ float px = max( length( dFdx( vBindP ) ), length( dFdy( vBindP ) ) ); float g1 = 1.0 - smoothstep( 0.3, 0.9, px * 700.0 ), g2 = 1.0 - smoothstep( 0.3, 0.9, px * 260.0 );
  diffuseColor.rgb *= 1.0 + 0.3 * g1 * ( clN( vBindP * vec3( 700.0, 420.0, 700.0 ) ) - 0.5 ) + 0.12 * g2 * ( clN( vBindP * vec3( 260.0, 150.0, 260.0 ) + 3.7 ) - 0.5 ); }
/* dark cloth: a twill's slant as short flecks of thread (unbroken ribs were flat slices through the body, and ran round a thigh in rings like a contour map: r303), the unevenness of cloth that has been worn, and a little more light back from it. Navy and black trousers were "near-black, featureless" cut-outs (reviews r163, both) */
{ float dk = 1.0 - smoothstep( 0.045, 0.13, dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ); if ( dk > 0.0 ) { float u = ( vBindP.y * 0.8 + vBindP.x + vBindP.z ) * 420.0, pu = fwidth( u ), rb = ( clN( vec3( u, ( vBindP.y - 0.8 * vBindP.x ) * 110.0, ( vBindP.z - vBindP.x ) * 110.0 ) ) - 0.5 ) * 2.0 * ( 1.0 - smoothstep( 0.3, 0.9, pu ) );
  diffuseColor.rgb = ( diffuseColor.rgb + 0.012 * dk ) * ( 1.0 + dk * ( 0.16 * rb + 0.4 * ( clN( vBindP * vec3( 19.0, 8.0, 19.0 ) + 1.3 ) - 0.5 ) ) ); } }` + (/_moira/.test(n) && /coat/i.test(n) ? `
#ifdef USE_MAP
/* a tweed: herringbone ribs 13 mm wide over a faint window check, in the picture's own run, so it breaks at the seams as cut cloth does. Plain tan, the coat was "one inflated suede shell" (both reviewers, r149 - r154) */
{ vec2 tw = vMapUv * ${f3(TWEED_REP)}; vec3 tw0 = diffuseColor.rgb; float onC = smoothstep( 0.2, 0.4, ( tw0.g - tw0.b ) / max( tw0.g, 0.001 ) );   /* (not the tartan scarf, which is one piece with the coat) */
  { float den = length( vec4( dFdx( tw ), dFdy( tw ) ) ) / max( length( vec2( length( dFdx( vBindP ) ), length( dFdy( vBindP ) ) ) ), 1e-6 ); if ( den < 46.0 ) tw *= 4.0; }   /* (the cuffs have four times the room in the picture) */
  float wv = max( length( dFdx( tw ) ), length( dFdy( tw ) ) ), k1 = 1.0 - smoothstep( 0.25, 0.8, wv ), k2 = 1.0 - smoothstep( 2.0, 6.0, wv ); float zz = abs( fract( tw.x * 0.5 ) - 0.5 ) * 2.0, hb = smoothstep( 0.3, 0.7, abs( fract( tw.y * 1.6 + zz * 1.0 ) - 0.5 ) * 2.0 );
  float fl = clN( vec3( tw * 5.0, 2.0 ) ); vec2 ck = abs( fract( tw / 10.0 ) - 0.5 ) * 10.0; float ch = max( 1.0 - smoothstep( 0.15, 0.4, 5.0 - ck.x ), 1.0 - smoothstep( 0.15, 0.4, 5.0 - ck.y ) );
  diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.62, 0.6, 0.6 ), diffuseColor.rgb * mix( vec3( 0.57, 0.545, 0.54 ), vec3( 0.69, 0.68, 0.675 ), hb ), k1 ) * ( 1.0 + 0.3 * k1 * ( fl - 0.5 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.11, 0.035, 0.022 ), 0.4 * ch * k2 );
  /* the front: one edge lapped over the other from the scarf to the hem, stitched 1 cm in, and horn buttons down it */
  if ( vBindP.z < 0.0 && vBindP.y < 1.32 ) { float wx = max( fwidth( vBindP.x ), 0.0004 ), ex = vBindP.x - 0.03, st = 1.0 - smoothstep( 0.0008, 0.0008 + wx, abs( ex + 0.011 ) ); diffuseColor.rgb *= ( 1.0 - 0.7 * smoothstep( -wx, 0.0, ex ) * exp( - max( ex, 0.0 ) / 0.006 ) ) * ( 1.0 - 0.25 * st * min( 1.0, 0.002 / wx ) );
    vec2 bq = vec2( vBindP.x - 0.004, ( fract( vBindP.y / 0.125 ) - 0.5 ) * 0.125 ); float br = length( bq ), bw = wx * 1.2, bs = length( bq - vec2( 0.002, -0.004 ) ); diffuseColor.rgb *= 1.0 - 0.45 * ( 1.0 - smoothstep( 0.012, 0.02, bs ) ); vec3 horn = vec3( 0.05, 0.028, 0.016 ) * ( 1.0 + 1.6 * smoothstep( 0.0085, 0.011, br ) ) * ( 1.0 - 0.7 * ( 1.0 - smoothstep( 0.001, 0.0022, length( abs( bq ) - 0.0028 ) ) ) ); diffuseColor.rgb = mix( diffuseColor.rgb, horn, 1.0 - smoothstep( 0.0135 - bw, 0.0135 + bw, br ) ); }
  diffuseColor.rgb = mix( tw0, diffuseColor.rgb, onC ); }
#endif` : /_imran/.test(n) && /coat|jacket|blazer/i.test(n) && !/Suit-tie-Jacket/.test(n) ? `
#ifdef USE_MAP
/* a dark herringbone cloth, ribs of 5 mm, and quiet (at 8 mm and twice the contrast it read as coarse knitting: reviews r161, r162): plain grey, the jacket was a smudged shell with painted buttons (reviews r153, both) */
{ vec2 tw = vMapUv * ${f3(TWEED_REP * 1.9)}; float wv = max( length( dFdx( tw ) ), length( dFdy( tw ) ) ), k1 = 1.0 - smoothstep( 0.25, 0.8, wv ), zz = abs( fract( tw.x * 0.5 ) - 0.5 ) * 2.0, hb = smoothstep( 0.3, 0.7, abs( fract( tw.y * 1.6 + zz ) - 0.5 ) * 2.0 ), ck_ = 0.0; { vec2 ck = abs( fract( tw / 15.0 ) - 0.5 ) * 15.0; ck_ = max( 1.0 - smoothstep( 0.15, 0.4, 7.5 - ck.x ), 1.0 - smoothstep( 0.15, 0.4, 7.5 - ck.y ) ) * ( 1.0 - smoothstep( 1.5, 5.0, wv ) ); }   /* (and a window check in rust, which carries at the distance the ribs do not) */
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.16, 0.075, 0.045 ), 0.45 * ck_ * step( dot( diffuseColor.rgb, vec3( 0.3333 ) ), 0.25 ) ); diffuseColor.rgb *= mix( 1.0, mix( 0.72, 1.32, hb ) * ( 0.85 + 0.3 * clN( vec3( tw * 5.0, 2.0 ) ) ), k1 ); }
#endif` : /Suit-tie-Jacket/.test(n) ? `
#ifdef USE_MAP
/* the kilt jackets: a charcoal tweed in herringbone with a faint blue-grey check, a seam down the back and one round each side of it. In plain grey the piper's was "a flat grey-brown shape with almost no weave or seams" (reviews r168, both). The shirt and tie are one piece with it and stay as they are */
{ vec3 jk = diffuseColor.rgb; float jl = dot( jk, vec3( 0.3, 0.59, 0.11 ) ), jon = ( 1.0 - smoothstep( 0.12, 0.25, ( max( jk.r, max( jk.g, jk.b ) ) - min( jk.r, min( jk.g, jk.b ) ) ) / max( jk.r, 0.01 ) ) ) * ( 1.0 - smoothstep( 0.2, 0.32, jl ) );
  vec2 tw = vMapUv; { float den = length( vec4( dFdx( tw ), dFdy( tw ) ) ) / max( length( vec2( length( dFdx( vBindP ) ), length( dFdy( vBindP ) ) ) ), 1e-6 ); tw *= 165.0 * exp2( floor( log2( 1.4 / max( den, 0.05 ) ) + 0.5 ) ); }   /* (ribs near 6 mm wherever the picture gives a part more room or less) */
  float wv = max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * 165.0, k1 = 1.0 - smoothstep( 0.25, 0.9, wv ), k2 = 1.0 - smoothstep( 1.5, 5.0, wv ), zz = abs( fract( tw.x * 0.5 ) - 0.5 ) * 2.0, hb = smoothstep( 0.3, 0.7, abs( fract( tw.y * 1.6 + zz ) - 0.5 ) * 2.0 );
  vec2 ck = abs( fract( tw / 13.0 ) - 0.5 ) * 13.0; float ch = max( 1.0 - smoothstep( 0.12, 0.35, 6.5 - ck.x ), 1.0 - smoothstep( 0.12, 0.35, 6.5 - ck.y ) );
  vec3 tc = jk * vec3( 1.12, 1.15, 1.2 ) * mix( 1.0, mix( 0.76, 1.26, hb ) * ( 0.8 + 0.4 * clN( vec3( tw * 5.0, 2.0 ) ) ), k1 ); tc = mix( tc, vec3( 0.1, 0.15, 0.21 ), 0.34 * ch * k2 );
  if ( vBindP.z > 0.0 ) { float sx = max( fwidth( vBindP.x ), 0.0004 ), d0 = abs( vBindP.x ), d1 = abs( abs( vBindP.x ) - 0.095 - 0.12 * max( vBindP.y - 1.25, 0.0 ) ) + ( vBindP.y > 1.42 ? 1.0 : 0.0 ), sd = min( d0, d1 ); tc *= 1.0 - 0.42 * ( 1.0 - smoothstep( 0.0009, 0.0009 + sx, sd ) ) * min( 1.0, 0.0018 / sx ) - 0.16 * exp( - sd / 0.006 ); }
  diffuseColor.rgb = mix( jk, tc, jon ); }
#endif` : '')));
        if (!hard) {
          Object.assign(sh.uniforms, foldUniforms(T, mt));
          sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\nvarying vec3 vBindP;\n' + FOLD_VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindP = position; transformed += normalize( normal ) * ( uClF.z * clBig( position ) );').replace('#include <skinning_vertex>', '#include <skinning_vertex>' + FOLD_VERT);
          f = f.replace('#include <common>', `#include <common>
varying vec3 vBindP;
float clH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float clN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( clH( i ), clH( i + vec3( 1, 0, 0 ) ), f.x ), mix( clH( i + vec3( 0, 1, 0 ) ), clH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( clH( i + vec3( 0, 0, 1 ) ), clH( i + vec3( 1, 0, 1 ) ), f.x ), mix( clH( i + vec3( 0, 1, 1 ) ), clH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
/* a ridge with a rounded top: folded over at a point, the light turned from bright to dark across a hard curved line, and every garment looked laid over with clear lenses ("smeared cloth", reviews r147) */
float clR( float n ) { float u = 2.0 * n - 1.0; return ( 1.0440 - sqrt( u * u + 0.09 ) ) / 0.7440; }
/* creases: long soft ridges, wandering, gathered in places and smooth between */
float clFold( vec3 p ) { vec3 q = p + 0.05 * vec3( clN( p * 6.0 ), clN( p * 6.0 + 7.3 ), clN( p * 6.0 + 3.1 ) ); float a = clR( clN( q * vec3( 13.0, 4.5, 13.0 ) ) ), b = clR( clN( q.zxy * vec3( 9.0, 15.0, 7.0 ) + 11.0 ) );
  float c = clN( q * vec3( 27.0, 13.0, 27.0 ) + 5.0 ), d = clN( q.yzx * vec3( 35.0, 19.0, 23.0 ) );   /* (and a soft unevenness a few centimetres long between them: close to, the broad folds alone read as a moulded shell - reviews r145, both) */
  return ( a * a * 0.7 + b * b * 0.45 ) * smoothstep( 0.3, 0.7, clN( p * 5.0 + 2.0 ) ) + 0.3 * c * d; }
/* the same creases as light and shade about 0: nothing where the cloth lies smooth */
float clShade( vec3 p ) { return ( clFold( p ) - 0.075 - 0.3 * smoothstep( 0.3, 0.7, clN( p * 5.0 + 2.0 ) ) ); }
` + FOLD_FRAG_PARS)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float clS = clamp( clShade( vBindP ) * 1.7, -0.5, 0.8 ), clD = 1.0 - smoothstep( 0.03, 0.16, dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), clK = ( 0.36 + 0.22 * clD ) * ( 1.0 - smoothstep( 9.0, 22.0, length( vViewPosition ) ) );   /* (the light the creases keep out: on near-black cloth their slopes alone changed nothing, and a black dress was a flat hole) */
/* (the folds that hang from the body, clothfold.js; gone once one is only a pixel or two wide) */
float clPx = 1.0 - smoothstep( 0.2, 0.55, max( length( dFdx( vBindP ) ), length( dFdy( vBindP ) ) ) / uClF.y ), clB = clPx > 0.0 ? clCloth( vBindP, vClFx ) : 0.0, clG = clBig( vBindP );${/gilet|puffer|quilt/.test(n) ? ' clB = 0.7 * clB + clPx * 0.42 * smoothstep( 0.25, 0.8, clN( vBindP * vec3( 62.0, 17.0, 62.0 ) ) );   /* (the stitching draws a quilted cloth up into little gathers) */' : ''}
{ float h0 = clPx * clB * uClF.x + clG * uClF.z; vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 R1 = cross( sy, normal ), R2 = cross( normal, sx ); float det = dot( sx, R1 ) * faceDirection; vec3 gr = sign( det ) * ( dFdx( h0 ) * R1 + dFdy( h0 ) * R2 ); normal = normalize( abs( det ) * normal - gr ); }
{ float fk = ${f3(CLOTH.fold)} * ( 1.0 - smoothstep( 5.0, 12.0, length( vViewPosition ) ) ); if ( fk > 0.0 ) { float h0 = clFold( vBindP ) * fk; vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 R1 = cross( sy, normal ), R2 = cross( normal, sx ); float det = dot( sx, R1 ) * faceDirection; vec3 gr = sign( det ) * ( dFdx( h0 ) * R1 + dFdy( h0 ) * R2 ); normal = normalize( abs( det ) * normal - gr ); } }`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max( roughnessFactor, ' + f3(fabricOf(n).gloss || CLOTH.rough) + ' );')
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float cl = max( 0.35, 1.0 + clK * clS + clPx * step( 0.5, uClG.x ) * ( ( uClG.x > 3.5 ? 0.0 : ( 0.85 * min( 1.0, clB ) - 0.17 ) * min( 1.0, uClF.x / 0.0085 ) ) + ( uClF.z > 0.0 ? ( uClG.x > 3.5 ? 0.8 * clG - 0.2 : 0.3 * clG - 0.08 ) : 0.0 ) ) ) * ( 1.0 - 0.55 * vClAo * vClAo ); reflectedLight.directDiffuse *= cl; reflectedLight.indirectDiffuse *= cl; }
#if defined( RE_IndirectDiffuse )
reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * 0.012 * clD * ( 1.0 + clS );
{ float rim = min( 0.7, 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ) ); reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * ${f3(CLOTH.fuzz * fabricOf(n).fuzz)} * rim * rim * rim * ( 0.04 + diffuseColor.rgb ); }
#endif
/* the inside of a garment lies in its own shade. Lit like the outside, but from the other side, the first sliver of it along an outline was a broken pale line down every sleeve ("pale broken seam lines", reviews r151, both) */
${/gilet/.test(n) ? '' : `if ( ! gl_FrontFacing ) { reflectedLight.directDiffuse *= 0.5; reflectedLight.indirectDiffuse *= 0.6; reflectedLight.directSpecular *= 0.2; reflectedLight.indirectSpecular *= 0.3; }`}`);   /* (not the padded gilet: its armholes fold under the arm, and the folds came out as black rags - reviews r152, both) */
        }
      }
      sh.fragmentShader = f; };
    mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|form24' + (/Suit-tie-Jacket/.test(n) ? 'k' : '') + (cloth ? (/gilet|puffer|quilt/.test(n) ? 'q' : '') + fabricOf(n).gloss + ',' + fabricOf(n).fuzz : '') + (/_moira/.test(n) && /coat/i.test(n) ? 't' : /_imran/.test(n) && /coat|jacket|blazer/i.test(n) ? 'u' : '') + (/^skin_/.test(n) ? 's' : '') + (/gilet/.test(n) ? 'g' : '') + (cloth ? (hard ? 'h' : 'c') : /^alpha_/.test(n) ? 'a' : ''); }; mt.needsUpdate = true;
  }
  /** each person's skin a material of their own, near and far (no more draws: each body is a mesh of its own already), carrying their tone and where their face is (face.js skinOf, skinMap) */
  _skinPerson(c, root, far) {
    let eye = null; const skins = []; root.traverse((m) => { if (!m.isSkinnedMesh || !m.material) return; const nm = m.material.name || ''; if (/^skin_/.test(nm)) skins.push(m); else if (/^eye_/.test(nm)) eye = eye || m; });
    for (const m of skins) {
      const src = m.material; if (src.userData.skin && src.userData.skin.id === c.id) continue; const cheek = cheekOf(src.map && src.map.image); if (!cheek) continue;
      const mt = src.clone(), F = faceFrame(m, eye); mt.color.setRGB(1, 1, 1);   /* (the skin tints in GARMENT_TINT are taken over by face.js SKIN_OWN) */
      mt.userData.skin = Object.assign({ id: c.id, cheek, far, frame: F ? [...F.mid, 1 / F.d, ...F.f] : null }, skinOf(c.id, src.name || '', cheek)); m.material = mt;
      if (far && eye) faceDetail(this.THREE, m, eye, { cavityMax: 0 });   /* (its few big faces make no true hollows: only where the blood and the shine are) */
    }
  }
  /** the made people's skins are painted each for its own person and keep their colours, but one even tone from the forehead to the jaw: they had none of face.js's zones of a face, blotches and shade, and the
   *  people met most often were the "waxy", "near-uniform brown" ones (reviews r164 - r166, both). userData.zones: as userData.skin, with the tone left as it is */
  _skinMade(root) {
    let eye = null; const skins = []; root.traverse((m) => { if (!m.isSkinnedMesh || !m.material) return; const nm = m.material.name || ''; if (/^skin_/.test(nm)) skins.push(m); else if (/^eye_/.test(nm)) eye = eye || m; });
    for (const m of skins) { const mt = m.material; if (mt.userData.zones) continue; const F = faceFrame(m, eye), cheek = cheekOf(mt.map && mt.map.image) || [0.4, 0.24, 0.17], l = cheek[0] * 0.2126 + cheek[1] * 0.7152 + cheek[2] * 0.0722;
      mt.userData.zones = { cheek, tone: cheek, k: 1, beard: 0, grey: /_moira$/.test(mt.name) ? 1.2 : 0 /* (no beard: the height her fringe hangs to, in eye distances - face.js skinMap) */, shade: 0.38, freckle: 0, dark: Math.min(1, Math.max(0, (0.3 - l) / 0.2)), lip: [1, 1, 1], far: false, frame: F ? [...F.mid, 1 / F.d, ...F.f] : null }; }
  }
  /** the skin's subsurface approximation (see _materialPasses): wrap lighting, the part past the terminator tinted SKIN_SSS.col, and a faint sheen */
  _skinShader(mt) {
    if (mt._skinHook) return;   /* (a material's own property, not userData: a clone does not copy it, nor the hook; two crowds can share one loaded model's materials) */
    mt._skinHook = true;
    const T = this.THREE, S = SKIN_SSS, prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
    if (mt.isMeshPhysicalMaterial) { mt.sheen = S.sheen; mt.sheenRoughness = 0.55; mt.sheenColor = new T.Color(1, 0.82, 0.74); mt.clearcoat = SKIN_COAT.coat; mt.clearcoatRoughness = SKIN_COAT.rough; }
    const chunk = T.ShaderChunk.lights_physical_pars_fragment, a = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', b = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
    if (!chunk.includes(a) || !chunk.includes(b)) return;   // (another three.js: left as it was)
    const col = 'vec3(' + S.col.map((x) => x.toFixed(3)).join(', ') + ')', w = S.wrap.toFixed(3);
    const patched = chunk.replace(a, 'float rawNL = dot( geometryNormal, directLight.direction ); float dotNL = saturate( rawNL ); vec3 sssIrr = directLight.color * ' + col + ' * ( saturate( ( rawNL + ' + w + ' ) / ( 1.0 + ' + w + ' ) ) - dotNL ) * smoothstep( 0.01, 0.22, dot( material.diffuseColor, vec3( 0.3, 0.59, 0.11 ) ) );')   /* (melanin lets little light through: at one strength on every skin, dark legs under the saloon lamps went rust orange - shot 05, r267) */
      .replace(b, 'reflectedLight.directDiffuse += ( irradiance + sssIrr ) * BRDF_Lambert( material.diffuseColor );');
    const F = SKIN_FACE, f3 = (x) => x.toFixed(3);
    mt.defaultAttributeValues = Object.assign({}, mt.defaultAttributeValues, { aFace: [0, 0, 0], aEar: [0, 0, 0, 0] });   // (a mesh without aFace - the simplified model, the legs - reads none)
    const pores = this._pores(); if (pores && !mt.bumpMap) { mt.bumpMap = pores; mt.bumpScale = F.bump; }
    const V3 = (a) => new T.Vector3(...a), K = mt.userData.skin || mt.userData.zones, fr = K && K.frame, own = K ? { uFcM: { value: fr ? new T.Vector4(fr[0], fr[1], fr[2], fr[3]) : new T.Vector4(0, -99, 0, 1) }, uFcF: { value: new T.Vector4(fr ? fr[4] : 0, fr ? fr[5] : 1, K.shade || (K.far ? 1 : 0.6), K.k) }, uFcC: { value: V3(K.cheek) }, uFcT: { value: V3(K.tone) }, uFcB: { value: new T.Vector4(K.beard, K.grey, K.freckle, K.dark) }, uFcL: { value: V3(K.lip) } } : null;
    mt.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      if (own) { Object.assign(sh.uniforms, own); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkP = position;'); }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace;\nattribute vec4 aEar;\nvarying vec3 vFace;\nvarying vec4 vEar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = aFace; vEar = aEar;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace;\nvarying vec4 vEar;' + (own ? skinPars : ''))
        .replace('#include <lights_physical_pars_fragment>', patched)
        .replace('#include <map_fragment>', '#include <map_fragment>\nif ( vEar.a > 0.0 && vEar.r + vEar.g + vEar.b > 0.0 ) /* (a model without the attribute, every far one, reads it as 0, 0, 0, 1: the kilt wearers were solid black from 9 m - reviews r141) */ diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * pow( vEar.rgb, vec3( 2.2 ) ), vEar.a );   /* face.js earColours */' + (own ? skinMap : '') + '\ndiffuseColor.rgb *= 1.0 - ' + f3(F.cavity) + ' * vFace.x;\ndiffuseColor.rgb *= mix( vec3( 1.0 ), vec3( ' + F.flush.map(f3).join(', ') + ' ), vFace.y );')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - ' + f3(F.shine) + ' * vFace.z;' + (own ? '\nroughnessFactor = clamp( roughnessFactor * ( 1.0 + 0.45 * fcMot ), 0.2, 1.0 );' : ''))
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ /* the scalp under dark hair is painted on the skin, and shone through at the temples and over the ears as wet grey patches */ float hp = smoothstep( 0.006, 0.022, dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) );\nmaterial.specularColor *= hp; material.specularF90 *= hp;\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= ( 0.25 + 1.5 * vFace.z ) * hp;\n#endif\n#ifdef USE_SHEEN\nmaterial.sheenColor *= hp;\n#endif\n}')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#if defined( USE_NORMALMAP_TANGENTSPACE ) && defined( USE_BUMPMAP )\nnormal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );\n#endif')   /* (three.js takes a normal map or a bump map, not both: the skin's own relief, tools/assets_people_mpfb.py skin_normal, then the pores on it) */
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.0 - vFace.x;\nreflectedLight.indirectSpecular *= 1.0 - vFace.x;' + (own ? skinShade : ''))
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>' + (own ? skinToe : ''));
    };
    mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|sss11' + (own ? 'p' : ''); };
    mt.needsUpdate = true;
  }
  /** One long-haired head carries a knot of hair 5 cm over the crown and front locks that go down inside the hoodie and come out through it at the waist ("a tall helmet with ropes and detached tufts" - blind
   *  reviews r145, both). HAIR_PRESS: above `y` the hair is pressed to `k` of its height; in front of `z` nothing hangs below `lo`. Bind pose, near and far. Returns the triangles dropped */
  _hairPress(id, root) {
    const H = HAIR_PRESS[id]; if (!H || !root) return 0; let n = 0;
    root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^alpha_hair/.test(m.material.name || '') || !m.geometry.index) return; const g = m.geometry; if (g.userData.pressed) return; g.userData.pressed = true;
      const P = g.attributes.position, I = g.index, keep = []; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > H.y) P.setY(i, H.y + (y - H.y) * H.k); } P.needsUpdate = true; if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true;
      for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (Math.min(P.getY(a), P.getY(b), P.getY(c)) < H.lo + 0.03 * Math.sin(P.getX(a) * 90) && (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3 < H.z) n++; else keep.push(a, b, c); }
      g.setIndex(keep); });
    return n;
  }
  /** hair: light runs along a strand, not off a surface - lit as a surface the cards were plastic shells (face review 1, 2026-12-05: hair 2.5 of 10). Kajiya-Kay's two
   *  highlights, as games do it: the strand's direction taken as straight down the head (the cards' UVs run every way), a pale narrow band shifted toward the root and a
   *  broad one in the hair's colour toward the tip, each broken up by the strands painted in the texture */
  _hairShader(mt) {
    if (mt._hairHook) return; mt._hairHook = true;
    const T = this.THREE, K = HAIR_KK, prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey, f3 = (x) => x.toFixed(3);
    const chunk = T.ShaderChunk.lights_physical_pars_fragment, b = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
    if (!chunk.includes(b)) return;
    const kk = 'float hkk( vec3 t, vec3 h, float e ) { float th = dot( t, h ); return pow( sqrt( max( 0.0, 1.0 - th * th ) ), e ); }\n';
    const patched = chunk.replace(b, b + '\n{ vec3 hh = normalize( directLight.direction + geometryViewDir ); float wl = saturate( dot( geometryNormal, directLight.direction ) * 0.6 + 0.4 );' +
      ' vec3 t1 = normalize( hairT + geometryNormal * ' + f3(K.shift1) + ' ), t2 = normalize( hairT + geometryNormal * ' + f3(K.shift2) + ' );' +
      ' reflectedLight.directDiffuse += directLight.color * ' + f3(K.trans) + ' * saturate( 0.3 - dot( geometryNormal, directLight.direction ) ) * BRDF_Lambert( material.diffuseColor );' +
      ' reflectedLight.directSpecular += directLight.color * wl * hairBreak * ( ' + f3(K.lobe1) + ' * hkk( t1, hh, ' + f3(K.exp1) + ' ) + ' + f3(K.lobe2) + ' * hkk( t2, hh, ' + f3(K.exp2) + ' ) * material.diffuseColor * 2.0 ); }');
    const grown = /_grown$/.test(mt.name || ''), fuzz = /^alpha_hair_fuzz/.test(mt.name || ''), cut = /^alpha_hair_(crop|side_part|swept|bob_moira)/.test(mt.name || '') /* (each strand of the made men's cuts was lit from white to near-black: straw, reviews r153, r154) */, edge = !grown && /^alpha_(hair|beard)/.test(mt.name || '') ? '#include <alphatest_fragment>' : null, shell = /^alpha_(hairfur|beard)/.test(mt.name || ''), locks = !grown && /^(scalp_)?alpha_hair/.test(mt.name || '') && !/afro|braid|dread|curl|corn|patsy/i.test(mt.name || ''), coils = /^alpha_hair.*afro/.test(mt.name || ''), strands = !!(mt.map && mt.userData.hairK && !coils), falls = !strands || /Hair\.png|80shair|daisyhair|hazel|long01|hairtex1/.test(mt.name || ''), even = /_lift/.test(mt.name || '');   /* (the pictures lightened for fair and white hair kept the broad shadows painted for dark hair: black patches the size of a hand on every white head - review r138, "blown-out white with a dark patch") */   /* (the pictures of long straight hair are one even tone, and from behind it was "a flat brown plank" - shot 05, r267; not the pinned-up one, patsytex, whose hair is wrapped round the head) */   /* (cards seen edge-on are blades past the ears and at a bob's tips (face review 2): fade a card as it turns side-on; not the beard's or the hair's shells, whose edge-on rim is the fuzz) */
    /* grey and white hair: each head at its own grey (all eleven came out the one white), and the near-black gaps painted between the cropped picture's tufts lifted with the rest: at arm's length
       they were a black and white cow-hide, and across a car a checked cap (reviews r141: "grey hair shows a plaid grid", "white hair with black blotches") */
    const gHex = even && /#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})_lift/i.exec(mt.name || ''), grey = !!gHex && Math.max(...gHex.slice(1).map((h) => parseInt(h, 16))) - Math.min(...gHex.slice(1).map((h) => parseInt(h, 16))) < 24, gTone = (strands ? 0.06 : 0.11) + (strands ? 0.34 : 0.40) * Math.pow((gHex ? parseInt(gHex[1], 16) : 0xc0) / 255, 2.2), crop = grey && /short01/.test(mt.name || ''), gKeep = /short01/.test(mt.name || '') ? 0.34 : 0.75, hK = strands ? mt.userData.hairK : null, hKl = hK ? hK.was[0] * 0.3 + hK.was[1] * 0.59 + hK.was[2] * 0.11 : 1, lift = strands && even ? Math.pow(0.42 / Math.max(hKl, 0.02), 0.86) : 1,
      U = strands ? { uHairK: { value: new T.Vector4(hK.was[0] * lift, hK.was[1] * lift, hK.was[2] * lift, hK.now) }, uHairG: { value: new T.Vector2((grey ? K.sGrey : even ? K.sFair : K.sDark) * (/GoldenBlondHair/.test(mt.name) ? 0.3 : /StrawberryBlondHair|GingerHair|BlackHair|AuburnHair|_BlondHair/.test(mt.name) ? 0.5 : /_fuzz_/.test(mt.name) ? 0.2 : falls ? 0.8 : crop ? 0.38 : 1)   /* (the older men's cropped grey: its locks went from near-black to white, crumpled foil, "plaster-like" from across the street - reviews r151, both) */, grey ? gTone * (crop ? 0.8 : 1) : 0) } } : null;
    if (U) { mt._hairU = U; mt.normalMap = null; }   /* (its relief comes from the picture: the normal map, stored in 256 colours, drew the steps between them as bright contour lines) */
    mt.onBeforeCompile = function (sh, r) {
      if (U) Object.assign(sh.uniforms, U); if (prev) prev.call(this, sh, r); if (sh.vertexShader.indexOf('varying vec3 vHairP;') >= 0) return;   /* (a tinted copy carries its source's hook: put on twice, the shader would not compile and the scalp was not drawn) */
      if (edge) sh.fragmentShader = sh.fragmentShader.replace(edge, '{ float ndv = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); diffuseColor.a *= smoothstep( ' + f3(shell ? HAIR_KK.shellEdge0 : HAIR_KK.edge0) + ', ' + f3(shell ? HAIR_KK.shellEdge1 : HAIR_KK.edge1) + ', ndv ); }\n' + edge);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHairP; attribute float aHairUp; varying float vHairUp; attribute float aHairTip; varying float vHairTip;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHairP = position; vHairUp = aHairUp; vHairTip = aHairTip;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
vec3 hairT; float hairBreak; vec2 hLk = vec2( 0.5 );${strands ? ' uniform vec4 uHairK; uniform vec2 uHairG;' : ''} varying vec3 vHairP; varying float vHairUp; varying float vHairTip;
float hrH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float hrN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( hrH( i ), hrH( i + vec3( 1, 0, 0 ) ), f.x ), mix( hrH( i + vec3( 0, 1, 0 ) ), hrH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hrH( i + vec3( 0, 0, 1 ) ), hrH( i + vec3( 1, 0, 1 ) ), f.x ), mix( hrH( i + vec3( 0, 1, 1 ) ), hrH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
/* locks and strands by where they grow, fanning from the crown and falling with a slight wander: x the locks (about 1.5 cm), y the strands in them (2 - 3 mm) */
vec2 hairLocks( vec3 p ) { vec2 q = p.xz + vec2( 1e-4, ${f3(K.axisZ)} ); float r = length( q ) + 1e-4; vec2 d = q / r; float w = hrN( vec3( d * 3.0, p.y * 5.0 ) ) - 0.5; d += 0.09 * w * vec2( d.y, - d.x );
  float tw = 1.5 * exp( - r * 26.0 ), oc = clamp( - log2( r / 0.075 ), 0.0, 4.0 ), o0 = exp2( - floor( oc ) ), o1 = o0 * 0.5, of = smoothstep( 0.0, 1.0, fract( oc ) ); d = mat2( cos( tw ), sin( tw ), - sin( tw ), cos( tw ) ) * d;   /* (an equal share of a turn each, the strands drew to a point and the crown was the spokes of an umbrella: nearer in there are fewer of them, each as wide as before, turning in a whorl) */
  vec2 k0 = vec2( hrN( vec3( d * 8.0 * o0, p.y * 2.2 ) ) * 0.65 + hrN( vec3( d * 19.0 * o0, p.y * 3.0 + 4.0 ) ) * 0.35, hrN( vec3( d * 52.0 * o0, p.y * 5.0 + 9.0 ) ) ); if ( oc <= 0.0 ) return k0;
  return mix( k0, vec2( hrN( vec3( d * 8.0 * o1, p.y * 2.2 ) ) * 0.65 + hrN( vec3( d * 19.0 * o1, p.y * 3.0 + 4.0 ) ) * 0.35, hrN( vec3( d * 52.0 * o1, p.y * 5.0 + 9.0 ) ) ), of ); }
float hrCoil( vec3 p ) { return hrN( p * 120.0 ) * 0.27 + hrN( p * 270.0 + 7.0 ) * 0.47 + hrN( p * 520.0 + 3.0 ) * 0.26; }
` + kk)
        .replace('#include <lights_physical_pars_fragment>', patched)
        .replace('#include <map_fragment>', grown ? `#include <map_fragment>
{ /* tufts grown one by one (crophair.js): the picture is the light on single strands, the colour is all the material's; darker at the root, each tuft its own tone; thin strands kept as they shrink */
  vec2 hz = vec2( textureSize( map, 0 ) ), hx = dFdx( vMapUv ) * hz, hy = dFdy( vMapUv ) * hz; float hq = max( 0.0, 0.5 * log2( max( max( dot( hx, hx ), dot( hy, hy ) ), 1e-6 ) ) );
  diffuseColor.a = opacity * min( 1.0, sampledDiffuseColor.a * ( 1.0 + 0.22 * hq ) ); float hl = dot( diffuse, vec3( 0.3, 0.59, 0.11 ) );
  diffuseColor.rgb = ( ${f3(K.floor)} * 0.5 + mix( diffuse, vec3( hl ), 0.1 ) ) * ( 0.5 + 1.0 * sampledDiffuseColor.g ) * mix( 0.72, 1.3, vHairUp ) * mix( 0.5, 1.08, smoothstep( 0.0, 0.55, vMapUv.y ) ); }
` : `#include <map_fragment>
#ifdef USE_MAP
{ /* the painted alpha is all but on or off, so close to, neither the 4x coverage nor the blended pass had anything to soften and the hairline was a jagged cut-out; read from a blurred level it
     falls off over a few pixels. And the strands' contrast raised about their local mean: most of the hair pictures are one even tone ("helmet hair", every round to r255) */
  vec2 hz = vec2( textureSize( map, 0 ) ), hx = dFdx( vMapUv ) * hz, hy = dFdy( vMapUv ) * hz; float hq = 0.5 * log2( max( max( dot( hx, hx ), dot( hy, hy ) ), 1e-6 ) ), lz = ${strands ? 'log2( hz.x / 1024.0 )' : '0.0'};   /* (the level is set in texels, not in pixels: a bias alone came to nothing on a head that fills the frame; and in texels of a 1024 picture, lz: on the far models' pictures, half that size, each blur reached twice as far over the head, and the hole-closing below painted the bare skin before the ear with a flat dark triangle) */
  ${fuzz ? '/* a close crop: each layer over the scalp is cut by the same fine columns, so the outline is bristles, not a blurred halo round a painted cap (reviews r154, both) */ { float fa = textureLod( map, vMapUv, max( hq + 0.5, 1.0 + lz ) ).a, fc = hrN( vec3( vMapUv * 85.0, 1.0 ) ) * 0.6 + hrN( vec3( vMapUv * 150.0, 5.0 ) ) * 0.4, fn = 1.0 - smoothstep( 0.6, 1.6, 0.5 * max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * 85.0 ); diffuseColor.a = opacity * min( 1.0, fa * mix( 1.0, 1.7 * smoothstep( 0.36, 0.6, fc ), fn ) ); }' : strands && shell ? 'diffuseColor.a = opacity * textureLod( map, vMapUv, max( hq + 0.7, 1.8 + lz ) ).a;' : `vec4 hs = textureLod( map, vMapUv, max( hq + 1.0, ${f3(K.soft)} + lz ) ); diffuseColor.a = mix( diffuseColor.a, opacity * hs.a, 0.88 );`}${strands && shell ? '/* (the shells but little: their alpha is the height of each strand, and blurred as far as the rest, the cut left blobs, whose rims were bright contour lines all over a grey head) */' : ''}${locks && !shell ? ` { float wide = textureLod( map, vMapUv, 7.0 + lz ).a, edgeA = ( 1.0 - smoothstep( 0.6, 0.85, wide ) ) * ( 1.0 - smoothstep( 0.25, 0.55, abs( dot( normalize( vNormal ), ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) ) ); vec2 hq2 = vHairP.xz + vec2( 1e-4, ${f3(K.axisZ)} ); hq2 /= length( hq2 ) + 1e-4; float sn = hrN( vec3( hq2 * 60.0, vHairP.y * 6.0 + 2.0 ) ) * 0.45 + hrN( vec3( hq2 * 23.0, vHairP.y * 5.0 + 6.0 ) ) * 0.4 + hrN( vec3( hq2 * 118.0, vHairP.y * 8.0 ) ) * 0.15; diffuseColor.a *= 1.0 - vHairUp * edgeA * ( 1.0 - smoothstep( -0.1, 0.1, smoothstep( 0.3, 0.86, textureLod( map, vMapUv, 5.4 + lz ).a ) + 0.1 - ( sn - 0.24 ) * 1.5 ) ); diffuseColor.a = max( diffuseColor.a, opacity * smoothstep( 0.62, 0.8, wide ) ); }   /* (its end over the forehead and temples broken into strands of uneven length: aHairUp, bodyfit.js roundHair; and a hole well inside a lock, a blob at this blur, closed) */` : ''}
${strands ? `  /* the colour is the tint times what the picture was on the whole; over it the picture's strands (bodyfit.js evenStrands), their contrast raised as they shrink, so that a head across the platform still has some. The dark strands are the warmer */
  float hr = clamp( sampledDiffuseColor.g / uHairK.w, 0.12, 3.2 ), he = uHairG.x * ( 1.0 + 0.3 * clamp( hq - 1.0 - lz, 0.0, 4.0 ) ); vec3 hc = diffuse * uHairK.rgb; float hl = dot( hc, vec3( 0.3, 0.59, 0.11 ) );
  hc = ${f3(K.floor)} * mix( vec3( 1.0 ), diffuse / max( max( diffuse.r, max( diffuse.g, diffuse.b ) ), 1e-3 ), 0.8 ) + mix( hc, vec3( hl ), 0.14 );${grey ? ' hc = mix( vec3( 1.0, 0.985, 0.955 ) * uHairG.y, hc * uHairG.y / max( hl, 1e-3 ), 0.25 );' : ''}
  diffuseColor.rgb = hc * pow( vec3( hr ), he * vec3( ${grey ? '1.0' : '0.88, 1.0, 1.1'} ) );${crop ? ' { vec2 cl = hairLocks( vHairP ); diffuseColor.rgb *= 0.42 + 0.5 * cl.x + 0.62 * cl.y; }' : ''}${falls ? '' : ` hLk = clamp( vec2( 0.5 ) + 0.5 * ( vec2( textureLod( map, vMapUv, max( hq, 3.0 + lz ) ).g, textureLod( map, vMapUv, max( hq, 1.6 + lz ) ).g ) / uHairK.w - 1.0 ), 0.0, 1.0 );`}` : `/* (the afros and the beards, and the later people, whose pictures were painted for them) */ vec4 hm = textureLod( map, vMapUv, max( hq + 3.0, 5.0 ) );
  float hr = clamp( dot( texture2D( map, vMapUv ).rgb, vec3( 0.3, 0.59, 0.11 ) ) / max( dot( hm.rgb, vec3( 0.3, 0.59, 0.11 ) ), 0.004 ), 0.35, 2.2 ), hl = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
  diffuseColor.rgb = ${f3(K.floor)} * mix( vec3( 1.0 ), diffuse / max( max( diffuse.r, max( diffuse.g, diffuse.b ) ), 1e-3 ), 0.8 ) + mix( diffuseColor.rgb, vec3( hl ), 0.14 ) * pow( hr, ${f3(cut ? K.strand * 0.55 : K.strand)} * ( 1.0 - 0.85 * smoothstep( 0.12, 0.4, hl ) ) );${even && !coils ? ' { vec3 hb = textureLod( map, vMapUv, max( hq + 2.0, 3.6 ) ).rgb; diffuseColor.rgb *= pow( clamp( 0.42 / max( dot( mix( hb, hm.rgb, 0.4 ), vec3( 0.3, 0.59, 0.11 ) ), 0.02 ), 0.45, 16.0 ), 0.86 );' + (!grey ? '' : ' float eL = max( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 1e-3 ), eT = ' + f3(gTone) + ' * pow( clamp( eL / 0.42, 0.01, 3.0 ), ' + f3(gKeep) + ' ); diffuseColor.rgb = mix( vec3( 1.0, 0.985, 0.955 ) * eT, diffuseColor.rgb * eT / eL, 0.25 );') + ' }' : locks ? ' { vec3 wK = vec3( 0.3, 0.59, 0.11 ); diffuseColor.rgb *= pow( clamp( dot( textureLod( map, vMapUv, 20.0 ).rgb, wK ) / max( dot( mix( hm.rgb, textureLod( map, vMapUv, 7.0 ).rgb, 0.5 ), wK ), 0.004 ), 0.5, 1.8 ), ' + f3(K.even) + ' ); }   /* (the broad light and dark bands painted along the lengths did not meet where two sheets lie over each other: a pale patch with a hard edge - reviews r140) */' : ''}`} }
#endif
${locks ? `/* the ends of long hair: every lock its own length, thinning to a point (it was cut off dead straight, "a stiff slab with a blunt end" - blind reviews r148, both). By the way round the head, so front and back sheets agree */
if ( vHairTip > 0.0 ) { vec2 td = vec2( vHairP.x, vHairP.z * 0.35 ); float ta = hrN( vec3( td * 46.0, 1.0 ) ), tb = hrN( vec3( td * 150.0, vHairP.y * 4.0 + 3.0 ) ), tc = hrN( vec3( td * 420.0, vHairP.y * 6.0 + 5.0 ) ), len = 0.3 + 0.42 * ta + 0.3 * tb; float cut = smoothstep( len - 0.02, len + 0.12, vHairTip + 0.35 * vHairTip * ( tc - 0.5 ) ); diffuseColor.a *= 1.0 - cut; if ( cut > 0.6 ) discard; }   /* (discard: the solid layer behind has no alpha to cut) */
` : ''}${locks && falls ? `{ vec2 lk = hairLocks( vHairP ); hLk = ${strands ? 'vec2( lk.x, clamp( 0.5 * sampledDiffuseColor.g / uHairK.w, 0.0, 1.0 ) )' : 'lk'}; float cl = 1.0 - smoothstep( 2.5, 7.0, length( vViewPosition ) ); float m = ( lk.x - 0.5 ) * 1.5 + ( lk.y - 0.5 ) * 0.8 * cl; float hL = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ); diffuseColor.rgb *= pow( vec3( clamp( 1.0 + ${f3(strands ? K.locks * 0.6 : K.locks)} * ( 1.0 - 0.7 * smoothstep( 0.04, 0.25, hL ) ) * m, 0.35, 1.8 ) ), vec3( 0.75, 1.0, 1.2 ) );
#ifndef USE_MAP
{ float fs = mix( 0.5, lk.y, cl ); diffuseColor.rgb *= ${even && !grey ? '0.62 * ' : ''}( 0.3 + 0.85 * fs * ( 0.6 + 0.8 * lk.x ) ); }
#endif
}` : ''}${coils ? `/* tight curls: small coils bunched into tufts, each lit on its crest and dark in its pit. The picture is one flat tone over most of a sheet, and the sheets read as grey slabs (shot 05, blind reviews r137) */
{ float ch = hrCoil( vHairP ); diffuseColor.rgb = vec3( 0.0165, 0.0126, 0.0108 ) * ( 0.2 + 2.4 * smoothstep( 0.25, 0.8, ch ) ); }` : ''}
`.replace(/\n$/, '') + '\nhairBreak = ' + (strands ? 'smoothstep( 0.3, 1.7, sampledDiffuseColor.g / uHairK.w )' : 'smoothstep( 0.02, 0.5, dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) / max( 0.04, dot( diffuse, vec3( 0.3, 0.59, 0.11 ) ) ) )') + (fuzz ? ' * 0.3' : locks ? ' * ( 0.35 + 1.3 * hLk.x )' : coils ? ' * 0.12' : '') + ';')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= ' + f3(K.amb) + `;
#if defined( RE_IndirectDiffuse )
{ /* the ring of light round a head of hair under ceiling lamps: the same two strand lobes, for the light from above that reaches people as a hemisphere and so gave no highlight at all */
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), hh = normalize( upV + geometryViewDir ); float wl = saturate( dot( geometryNormal, upV ) * 0.7 + 0.35 );
  vec3 t1 = normalize( hairT + geometryNormal * ${f3(K.shift1)} ), t2 = normalize( hairT + geometryNormal * ${f3(K.shift2)} );
  /* (no strand throws back much more than its own colour: under a pool lamp whole cards went to white plates, and dark temples grey - blind A/B round 3, both judges) */
  reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 0.01 ) + diffuseColor.rgb * 1.1 );
  reflectedLight.indirectSpecular += irradiance * RECIPROCAL_PI * wl * hairBreak * ( ${f3(K.halo1)} * 0.1 * hkk( t1, hh, 90.0 ) + ${f3(K.halo2)} * hkk( t2, hh, 26.0 ) * diffuseColor.rgb );
  reflectedLight.indirectSpecular = min( reflectedLight.indirectSpecular, vec3( 0.008 ) + diffuseColor.rgb * 0.7 );   /* (nor of the lamps' ring: under the car's strips a grey film lay over the tufts of dark and ginger hair, glossy shards - reviews r147, both) */ }
#endif`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (locks ? `{ float hk = 1.0 - smoothstep( 3.0, 9.0, length( vViewPosition ) ); if ( hk > 0.0 ) { float h0 = ( hLk.x * ${f3(falls ? K.relief * (cut ? 450 : 1000) : K.reliefP * 1000)} + hLk.y * ${falls ? '0.22' : '0.1'} ) * 0.001 * hk; vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 R1 = cross( sy, normal ), R2 = cross( normal, sx ); float det = dot( sx, R1 ) * faceDirection; vec3 gr = sign( det ) * ( dFdx( h0 ) * R1 + dFdy( h0 ) * R2 ); normal = normalize( abs( det ) * normal - gr ); } }\n` : '') + (coils ? `normal *= faceDirection; { float hk = 1.0 - smoothstep( 2.0, 7.0, length( vViewPosition ) ), h0 = hrCoil( vHairP ) * 0.0034 * hk; vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 R1 = cross( sy, normal ), R2 = cross( normal, sx ); float det = dot( sx, R1 ); vec3 gr = sign( det ) * ( dFdx( h0 ) * R1 + dFdy( h0 ) * R2 ); normal = normalize( abs( det ) * normal - gr ); }\n` : '') + '{ vec3 dn = ( viewMatrix * vec4( 0.0, -1.0, 0.0, 0.0 ) ).xyz; hairT = dn - normal * dot( dn, normal ); hairT = length( hairT ) > 1e-3 ? normalize( hairT ) : vec3( 0.0, -1.0, 0.0 ); }');
    };
    mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|hairkk30' + (grown ? 'G' : '') + (cut ? 'k' : '') + (fuzz ? 'z' : '') + (locks ? 'l' : coils ? 'c' : '') + (strands ? 's' + (falls ? 'f' : '') : '') + (edge ? 'e' : '') + (shell ? 'h' : '') + (even ? 'v' + (crop ? 'k' : '') + (grey ? (strands ? 'g' : f3(gTone) + f3(gKeep)) : '') : ''); };
    mt.needsUpdate = true;
  }
  /** the pores' bump texture (face.js poreCanvas), made once, tiled finely over the skin's UVs */
  _pores() {
    if (this._poreTex !== undefined) return this._poreTex; this._poreTex = null;
    const cv = poreCanvas(256); if (!cv) return null;
    const T = this.THREE, t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(SKIN_FACE.poreRepeat, SKIN_FACE.poreRepeat); t.colorSpace = T.NoColorSpace; t.anisotropy = 4;
    this._poreTex = t; return t;
  }
  /** a small room for the eyes to mirror: dim walls, a pale floor, and two soft bright panels above and in front (a window, a strip light) - the catchlights */
  _eyeRoom() {
    if (this._eyeEnv !== undefined) return this._eyeEnv; this._eyeEnv = null;
    if (typeof document === 'undefined') return null;
    const T = this.THREE, W = 128, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); if (!g) return null;
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#5a5650'); grd.addColorStop(0.5, '#2c2a28'); grd.addColorStop(1, '#3a3632'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.filter = 'blur(1.5px)'; g.fillStyle = '#fffaf0'; g.fillRect(W * 0.40, H * 0.20, W * 0.09, H * 0.12); g.fillStyle = '#e8eef8'; g.fillRect(W * 0.58, H * 0.12, W * 0.05, H * 0.08);
    const t = new T.CanvasTexture(cv); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace; this._eyeEnv = t; return t;
  }
  /** the material fixes, on whichever models are loaded: rerunnable (each pass marks what it has done), so attachFull() runs it again for the full model */
  _materialPasses() {
      /* shorts: the leg hems zig-zag 7 - 8 cm up and down round the leg (sum_chino_shorts_m 0.598 - 0.677 m), and read as "torn, saw-tooth polygon hems"
         (blind reviews r141, r142). Each hem loop's peaks are brought down along the loop toward its lowest points, in the bind pose */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^cloth_shorts/.test(mt.name || '') || m.geometry.userData.hemSmoothed) return; m.geometry.userData.hemSmoothed = true; const lone = outerShell(m.geometry); smoothHems(m.geometry); thighBoundShorts(m); if (r === c.node && lone) hemCaps(this.THREE, m.geometry); r.traverse((q) => { if (q.isSkinnedMesh && q.material && /^skin_/i.test(q.material.name || '')) restHems(m.geometry, q.geometry); });
        if (r === c.node && lone) { const tops = [], skins = [], out = []; r.traverse((q) => { const nm = (q.isSkinnedMesh && q.material && q.material.name) || ''; if (/^cloth_crude/.test(nm)) out.push(q); else if (/^cloth_.*(T-shirt|tee|shirt|top|elvware)/i.test(nm)) tops.push(q); else if (/^skin_/i.test(nm)) skins.push(q); }); if (out.length) { m.geometry.userData.hangs = true; for (const q of out) { hangsOver(q, m, 0.02); settleHem(q.geometry, m.geometry.boundingBox.max.y + 0.13); } } else tuckedIn(m, tops, skins); } });   /* (the long tee of two of them hangs outside: tucked, its tail came out through the front of the shorts) */
      /* the tunic: its embroidery was 50 px wide on a 512 px map, a smear a metre from the camera (reviews r264 - r266). tools/make_tunic_tex.py paints it afresh at 2048,
         from the garment's own neckline, cuffs and hem. The picture is changed inside the texture every copy of the material shares, and thrown off the card first (its size changes) */
      if (typeof document !== 'undefined') for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material, t = mt && mt.map; if (!t || !/^cloth_bohotop1/.test(mt.name || '') || t.userData.repainted) return; t.userData.repainted = true;
        this._tunic = this._tunic || new this.THREE.ImageLoader().loadAsync(new URL('../../models/tunic_linen.jpg', import.meta.url).href); this._tunic.then((im) => { t.dispose(); t.image = im; t.anisotropy = 8; t.needsUpdate = true; }, () => {}); });
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { if (m.isSkinnedMesh && m.material && /^cloth_shorts/.test(m.material.name || '')) { const inner = []; r.traverse((q) => { if (q.isSkinnedMesh && q.material && /^(cloth|skin)_/i.test(q.material.name || '')) inner.push(q.geometry); }); const d = hangSeat(m.geometry, inner); if (d && r === c.node) c.seatHung = d; } });
      /* a tee over denim cut-offs: its hem and their waistband crossed in torn shards, worst on the simplified models */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) { let cut = null; const tops = []; r.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_shortjeans/.test(nm)) cut = m; else if (/^cloth_.*(T-shirt|tee|shirt|top|tube|vest|camisole)/i.test(nm)) tops.push(m); }); if (cut) for (const m of tops) hangsOver(m, cut, r === c.node ? 0.007 : 0.012); }
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) { let cut = null; const skins = []; r.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_shortjeans/.test(nm)) cut = m; else if (/^skin_/.test(nm)) skins.push(m); }); if (cut) dropUnder(cut, skins); }
      /* leggings cut out of the body triangle by triangle, and jumpers' hems on the simplified models: their edges went up and down in teeth of 1 - 2 cm ("jagged waistlines", reviews r136) */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_lycra/.test(nm)) { levelEdge(m.geometry, true, 0.15, 0.1, true); levelEdge(m.geometry, false, 0.06, 0.16); } else if (/^cloth_.*(sweater|T-shirt|tee|polo|camisole|croptop|crop|vest|tube)/i.test(nm)) levelEdge(m.geometry, false); });
      for (const c of this.chars) if (/^(adult_cyclist|sum_crop_bike)$/.test(c.id)) for (const r of [c.node, c.lodNode]) if (r) { let cut = null; const skins = []; r.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_lycra/.test(nm)) cut = m; else if (/^skin_/.test(nm)) skins.push(m); }); if (cut) dropUnder(cut, skins); }
      /* a bright orange ground lies between the pieces of nine garments' pictures (the jumpers, two pairs of trousers, the dress shoes, the lusekofta); in the smaller mips it ran into
         the cloth, a broken orange line down every seam (shots 01 - 06, r267). Each piece's own edge colours are carried out over it instead */
      if (typeof document !== 'undefined') for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material, t = mt && mt.map; if (!t || !t.image || t.userData.padded || !/^cloth_.*(Sweater|Trousers|Monk_Strap|Oxford|Lusekofta)/i.test(mt.name || '')) return; t.userData.padded = true; padGround(t); });
      /* the pleated minis: their tartan was a strip 37 px high on the garment's picture, a smear on whoever stood in the middle of a saloon (shot 05). The garment is laid out
         flat and at one scale (2.63 m to the picture's width), so a woven tile repeats over it square to the pleats; the dye's tint is left off, the tile being its own colour */
      if (typeof document !== 'undefined') for (const c of this.chars) if (MINI_TARTAN[c.id]) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !mt.map || !/pleated_miniskirt/.test(mt.name || '') || mt.userData.woven) return;
        const w = m.material = mt.clone(); w.userData.woven = true; w.userData.tintOf = c.id; w.map = (this._minis = this._minis || {})[c.id] = (this._minis || {})[c.id] || tartanTile(this.THREE, MINI_TARTAN[c.id]); if (w.color) w.color.setRGB(1, 1, 1); });
      /* the pipe bag wears its cover: tartan, and rounded (a plain green bag of 200 points was "a low-poly balloon with a visibly angular outline" - reviews r168, both) */
      if (typeof document !== 'undefined') for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || mt.name !== 'pipes_bag') return; roundOut(this.THREE, m);
        if (!mt.userData.cover) { mt.userData.cover = true; mt.map = this._sett('green', 1); mt.color.setRGB(1, 1, 1); mt.roughness = 0.95; mt.needsUpdate = true; } });
      if (typeof document !== 'undefined') for (const c of this.chars) if (FLAT_TARTAN[c.id]) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !mt.map || !/^cloth_.*tartan/i.test(mt.name || '') || mt.userData.woven) return; const w = m.material = mt.clone(); w.userData.woven = true; w.map = this._sett(FLAT_TARTAN[c.id], 8); if (w.color) w.color.setRGB(1, 1, 1); });
      for (const c of this.chars) if (c.id === 'man_student') for (const r of [c.node, c.lodNode]) if (r) { let top = null, legs = null; r.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_bohotop1/.test(nm)) top = m; else if (/^cloth_male-classic-jeans/.test(nm)) legs = m; }); if (top && legs) hangsOver(top, legs); }
      for (const c of this.chars) if (/^(woman_mini|teen_skirt|teen_crop_leggings|adult_cyclist)$/.test(c.id)) for (const r of [c.node, c.lodNode]) if (r) { let top = null, skirt = null; r.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_.*(camisole|top|tee|T-shirt)/i.test(nm)) top = m; else if (/pleated_miniskirt|^cloth_lycra/.test(nm)) skirt = m; }); if (top && skirt) hangsOver(top, skirt, 0.007); }   /* (the vest and the waistband crossed in a jagged line) */
      // brows and lashes: the texture's hairs are mostly half-transparent, and the export's cut-off at 0.5 kept only their cores - brows of a few black dashes (reviews 31 - 36,
      // 'dotted brows' on most faces). Blended instead, over the skin they lie on, with only the faintest wisps cut.
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^alpha_(brows|lashes)/.test(mt.name || '') || mt.userData.soft) return; mt.userData.soft = true; mt.transparent = true; mt.alphaTest = 0.04; if (/^alpha_brows/.test(mt.name) && !c.made) { const k = Math.max(mt.color.r, mt.color.g, mt.color.b, 1e-6), l = Math.max(k, BROW.floor), h = [mt.color.r / k, mt.color.g / k, mt.color.b / k].map((x, i) => l * Math.max(x + (BROW.hue[i] - x) * (k < BROW.floor ? 0.7 : 0.25), BROW.least[i])); mt.color.setRGB(h[0], h[1], h[2]); }   /* (their pictures are light and dark hairs: times a colour of 0.0002 - 0.02 every hair was the same black, a stamp; and the reds were pure orange) */ if (/^alpha_lashes/.test(mt.name)) mt.opacity = Math.min(mt.opacity, 0.36);   /* (lashes at full strength were false-lash fans: face review 1; still heavy at 0.5 - review 2) */ mt.depthWrite = false; mt.needsUpdate = true; });
      /* hair maps: the colour under a transparent texel is whatever the source painted there - white under the near-black afro, pale grey under short01, Auburn,
         Ginger - and the mip chain averages it in, so at a distance a dark head read as "a corrupted, scribbled white face texture" (blind reviews r114, both).
         Every transparent texel takes the mean colour of the strands instead, once per picture */
      { const done = new Map(), bleed = (tx) => { if (!tx || !tx.image || done.has(tx.image)) return done.get(tx && tx.image); const im = tx.image, w = im.width, h = im.height; let cv = null;
          try { cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, w, h), a = d.data;
            let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 128) { r += a[i]; gg += a[i + 1]; b += a[i + 2]; n++; }
            if (!n) { done.set(im, null); return null; } r /= n; gg /= n; b /= n;
            for (let i = 0; i < a.length; i += 4) { const t = a[i + 3] / 255, k = t < 0.5 ? 1 - t * 2 : 0; if (k > 0) { a[i] += (r - a[i]) * k; a[i + 1] += (gg - a[i + 1]) * k; a[i + 2] += (b - a[i + 2]) * k; } }
            g.putImageData(d, 0, 0); } catch (e) { cv = null; }
          done.set(im, cv); return cv; };
        for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^alpha_(hair|hairfur|beard)/.test(mt.name || '') || !mt.map || mt.map.userData.bled || (/^alpha_hair.*\.png/.test(mt.name) && !/afro/.test(mt.name))) return;
          const cv = bleed(mt.map); mt.map.userData.bled = true; if (cv) { mt.map.image = cv; mt.map.needsUpdate = true; } }); }
      /* the near models' three shells over the hair are left out, the afro's apart: cut at the strands' heights they came out as raised worms with bright dotted rims on every fair and grey head.
         What they were for, an outline that is not a clean edge, the loose hairs do (bodyfit.js looseHairs), without three draw calls a head */
      for (const c of this.chars) if (c.node) { const off = []; c.node.traverse((m) => { const nm = (m.isMesh && m.material && m.material.name) || ''; if (/^alpha_hairfur_.*\.png/.test(nm) && !/afro/.test(nm)) off.push(m); }); for (const m of off) m.removeFromParent(); }
      /* every other head of hair: its picture made even strands (bodyfit.js evenStrands). The pictures lightened for fair and grey hair are clipped, so those heads take the strands of the
         picture they were lightened from, which is in the same file: one texture for the two, and the lightened one never reaches the card. The colour each had on the whole goes with the material */
      if (typeof document !== 'undefined') { const px = (im, w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); return [cv, g, g.getImageData(0, 0, w, h)]; }, dark = [new Map(), new Map()], todo = [];
        for (const c of this.chars) [c.node, c.lodNode].forEach((r, k) => { if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !mt.map || !/^alpha_hair.*\.png/.test(mt.name || '') || /afro/.test(mt.name) || mt.userData.hairK || m.userData.isFringe || m.userData.isLining) return; const key = mt.name.replace(/^alpha_hair(fur_\d+)?_/, (q, f) => (f ? 'fur ' : '')).replace(/#.*$/, ''); if (!/_lift/.test(mt.name)) dark[k].set(key, mt.map); todo.push([mt, dark[k], key]); }); });
        for (const [mt, from, key] of todo) { if (mt.userData.hairK) continue; const own = mt.map, tx = (/_lift/.test(mt.name) && from.get(key)) || own; try {
          if (!tx.userData.even) { const [cv, g, d] = px(tx.image, tx.image.width, tx.image.height), e = evenStrands(d.data, cv.width, cv.height); if (!e) continue; if (cv.width >= 1024 && HAIR_FINE.test(key)) fineStrands(d.data, cv.width, cv.height); g.putImageData(d, 0, 0); tx.userData.even = e; tx.image = cv; tx.needsUpdate = true; }
          let was = own.userData.even && own.userData.even.was; if (!was) { const [, , d] = px(own.image, 128, 128), e = evenStrands(d.data, 128, 128); was = e && e.was; }
          mt.userData.hairK = { was: was || tx.userData.even.was, now: tx.userData.even.now }; mt.map = tx; mt.needsUpdate = true; } catch (e) { /* (a picture that cannot be read stays as it is) */ } }
        /* and the far models take the near ones' pictures as soon as those are here: the hair and its layout are the same, but theirs were cut to 48 colours, which on dark hair is five or six, and
           made even that was camouflage; their stray strips, solid black dashes at the temple, are fine strands there. One set of pictures on the card instead of two */
        const gone = new Set(), kept = new Set(); for (const c of this.chars) if (c.node && c.lodNode) { const base = (n) => n.replace(/^alpha_hair_/, '').replace(/#.*$/, ''); let near = null; c.node.traverse((m) => { const mt = m.isMesh && m.material; if (mt && /^alpha_hair_/.test(mt.name || '') && mt.userData.hairK && !near) near = mt; }); if (!near) continue;
          c.lodNode.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^alpha_hair_/.test(mt.name || '') || !mt.userData.hairK || mt.map === near.map || base(mt.name) !== base(near.name)) return; const was = mt.userData.hairK.was; gone.add(mt.map); mt.map = near.map; mt.userData.hairK = { was, now: near.userData.hairK.now }; if (mt._hairU) mt._hairU.uHairK.value.w = near.userData.hairK.now; }); }
        for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { if (m.isMesh && m.material && m.material.map) kept.add(m.material.map); }); for (const t of gone) if (!kept.has(t)) t.dispose(); }
      /* near-black hair (#17120e, linear 0.009) multiplied the picture's strands to nothing and read as one solid shell: "a helmet ... no strands" (blind reviews r219, both,
         shot 06). Its brightest channel is held to HAIR_DARK_FLOOR, the hue kept: a soft black-brown in which the strand picture shows */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^(alpha_|scalp_alpha_)(hair|hairfur)/.test(mt.name || '') || mt.userData.darkFloor) return;
        mt.userData.darkFloor = true; const k = Math.max(mt.color.r, mt.color.g, mt.color.b); const fl = HAIR_DARK_FLOOR * (/^scalp/.test(mt.name) ? 0.36 : 1); if (k > 0 && k < fl) mt.color.multiplyScalar(fl / k);   /* (the scalp cap's colour has the picture's mean in it already: held to the same floor it was a tan band over the forehead of every dark head) */
        /* and light hair (#d8b86c, linear 0.69) the other way: the strip lights carried it into the tone curve's shoulder as one saturated gold sheet ("helmet", blind reviews
           r112-r219). Held to HAIR_LIGHT_CEIL and a sixth of its saturation taken out: a honey blond whose strands keep their contrast */
        else if (k > HAIR_LIGHT_CEIL) { mt.color.multiplyScalar(HAIR_LIGHT_CEIL / k); const l = mt.color.r * 0.2126 + mt.color.g * 0.7152 + mt.color.b * 0.0722; mt.color.r += (l - mt.color.r) * 0.15; mt.color.g += (l - mt.color.g) * 0.15; mt.color.b += (l - mt.color.b) * 0.15; } });
      // hair shells (assets_people_mpfb.py hair_shells): every layer shares one picture whose alpha is the strand's height; layer k keeps only what stands above its cut
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; const k = mt && /^alpha_hairfur_(\d)/.exec(mt.name || ''); if (!k || mt.userData.shellCut) return; mt.userData.shellCut = true; mt.alphaTest = HAIR_SHELL_CUT[0] + HAIR_SHELL_CUT[1] * +k[1]; mt.needsUpdate = true; });
      // hair cards: cut off hard at the export's 0.5, their tips are jagged shards and slabs across the face (reviews 67, 68); with multisampling on, alpha to coverage feathers the cut
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^alpha_(hair|beard)/.test(mt.name || '') || mt.alphaToCoverage || mt.transparent || m.userData.isFringe || m.userData.isLining || !(mt.alphaTest > 0)) return; /* (not the blended copies made below: a second crowd over the same file came through here after the first had made them, and coverage cut the soft pass off as hard as the solid one - in the game no hairline ever faded) */ mt.alphaToCoverage = true; mt.needsUpdate = true; });
      // hair cards: matte. At the export's roughness the car's strip lights ran down the hair as hard white lines, brightest along the seams where two cards' normals
      // part (user report: a young man's short black curls on the train). Hair scatters light; it does not mirror it
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^alpha_(hair|beard)/.test(mt.name || '') || mt.userData.matte || mt.roughness == null) return; mt.userData.matte = true; mt.roughness = Math.max(0.8, mt.roughness); mt.metalness = 0; if (mt.specularIntensity != null) mt.specularIntensity = Math.min(mt.specularIntensity, 0.35); if (mt.envMapIntensity != null) mt.envMapIntensity = Math.min(mt.envMapIntensity, 0.4); mt.needsUpdate = true; });
      /* and the braids, which are solid tubes a few millimetres thick: each has an edge-on side a pixel wide the whole way down, where any surface mirrors the lamps in full, and they were threaded with bright
         white dashes ("harsh, aliased white glints" - blind review r149). Little is mirrored, and at the edge no more than face on */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^braids_/.test(mt.name || '') || mt.userData.matte) return; mt.userData.matte = true; mt.roughness = 0.9; const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
        mt.onBeforeCompile = function (sh, r2) { if (prev) prev.call(this, sh, r2); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.5; material.specularF90 = 0.04;'); };
        mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|braid1'; }; mt.needsUpdate = true; });
      /* white and grey hair whose picture runs from white to black strand by strand: on dark skin the short curls were white shavings, and a bob a bundle of wires ("noisy white flakes" - blind reviews r149,
         both). The strands are brought toward one tone (how far, and how light it is, by head) */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material, g = mt && /^alpha_hair_/.test(mt.name || '') && Object.entries(GREY_EVEN).find(([k]) => mt.name.includes(k)); if (!g || mt.userData.greyEven) return; mt.userData.greyEven = true;
        const [k, gain] = g[1], prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
        mt.onBeforeCompile = function (sh, r2) { if (prev) prev.call(this, sh, r2); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ float gl = max(0.03, dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))); diffuseColor.rgb *= pow(gl / 0.4, -${k.toFixed(2)}) * ${gain.toFixed(2)}; }`); };
        mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|grey' + k + '_' + gain; }; mt.needsUpdate = true; });
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; const key = mt && /^alpha_hair_(.*?)(#|$)/.exec(mt.name || ''); const tm = key && HAIR_TAME[key[1]]; if (!tm || m.geometry.userData.tamed) return;
        m.geometry.userData.tamed = true; const P = m.geometry.attributes.position, n = P.count; let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += P.getX(i); cy += P.getY(i); cz += P.getZ(i); } cx /= n; cy /= n; cz /= n;
        const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = Math.hypot(P.getX(i) - cx, P.getY(i) - cy, P.getZ(i) - cz); const r0 = Float32Array.from(d).sort()[Math.floor(n * tm.keep)];
        for (let i = 0; i < n; i++) if (d[i] > r0) { const k = (r0 + (d[i] - r0) * tm.pull) / d[i]; P.setXYZ(i, cx + (P.getX(i) - cx) * k, cy + (P.getY(i) - cy) * k, cz + (P.getZ(i) - cz) * k); }
        P.needsUpdate = true; m.geometry.computeBoundingSphere(); });
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (mt && (/^alpha_(hair|beard)/.test(mt.name || '') || (/^scalp_alpha_hair/.test(mt.name || '') && !/afro/.test(mt.name)))) this._hairShader(mt);   /* (the scalp cap too: one flat colour, it was a painted patch wherever the strands left the crown open - reviews r140) */ if (mt && /^alpha_hair.*afro/.test(mt.name || '')) roundNormals(this.THREE, m.geometry); if (mt && /^scalp_alpha_hair.*afro/.test(mt.name || '')) mt.color.setRGB(0.012, 0.009, 0.008); });   /* (after the tints: they clone, and a clone does not keep the hook) */
      // hair: two passes, as games draw hair cards (face review 4: 'opaque cutout sheets', 'the beard is alpha-test speckle'). Alpha to coverage under 4x multisampling has
      // a handful of levels - the cut stays a dither. The cards as they are draw the solid core; a copy sharing their geometry and bones draws again after the opaque
      // world, blended and without writing depth, everything the cut threw away - the soft ends of the strands, the hairline's fade, the beard's edge
      if (HAIR_FRINGE.on) for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) {
        const add = []; r.traverse((m) => { const mt = m.isSkinnedMesh && m.material; if (!mt || m.userData.fringe || m.userData.isFringe || m.userData.isLining || !/^alpha_(hair(?!fur)|beard)/.test(mt.name || '')) return; m.userData.fringe = true; add.push(m); });
        for (const m of add) {
          if (/^alpha_beard/.test(m.material.name || '')) { m.material.alphaTest = HAIR_FRINGE.beardCut; m.material.needsUpdate = true; }   /* (the beard's sparse border cut hard was a scatter of dark crumbs on the cheek - face review 5: cut its solid pass higher, the blended pass below is its soft edge) */
          const f = m.material.clone(); f.transparent = true; f.alphaToCoverage = false; f.depthWrite = false; f.alphaTest = HAIR_FRINGE.cut;   /* (none: it is blended, and with a cut the coverage pass above took it for a solid card when a second crowd came through) */ f.opacity = /^alpha_beard/.test(f.name || '') ? HAIR_FRINGE.beard : HAIR_FRINGE.opacity;   /* (the beard's six shell layers, each blended in full, piled up into a dark slab) */ this._hairShader(f);
          const s = new this.THREE.SkinnedMesh(m.geometry, f); s.name = m.name + '_fringe'; s.userData.isFringe = true; s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale);
          s.bind(m.skeleton, m.bindMatrix); s.bindMode = m.bindMode; s.frustumCulled = m.frustumCulled; s.castShadow = false; s.receiveShadow = m.receiveShadow; s.renderOrder = m.renderOrder + 1; m.parent.add(s);
          if (HAIR_LINED.test(m.material.name || '')) { const lg = m.geometry.userData.lining || (m.geometry.userData.lining = liningOf(this.THREE, m.geometry, eyeY(r) - 0.075, 0.03)); if (lg) { const d = m.material.clone(); d.transparent = false; d.alphaToCoverage = false; d.alphaTest = 0; d.color.multiplyScalar(0.5); d.polygonOffset = true; d.polygonOffsetFactor = 2; d.polygonOffsetUnits = 8; this._hairShader(d);
            if (/80shair/.test(d.name)) { const h0 = d.onBeforeCompile, k0 = d.customProgramCacheKey.bind(d)(); d.onBeforeCompile = (sh, rn) => { if (h0) h0.call(d, sh, rn); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (textureLod( map, vMapUv, 5.0 ).a < 0.12) discard;'); }; d.customProgramCacheKey = () => k0 + '|lined'; }   /* (where its picture is blank the strand never was: black shards by the ear) */
            const l = new this.THREE.SkinnedMesh(lg, d); l.name = m.name + '_lining'; l.userData.isLining = true; l.position.copy(m.position); l.quaternion.copy(m.quaternion); l.scale.copy(m.scale); l.bind(m.skeleton, m.bindMatrix); l.bindMode = m.bindMode; l.frustumCulled = m.frustumCulled; l.castShadow = false; l.receiveShadow = m.receiveShadow; l.renderOrder = m.renderOrder; m.parent.add(l); } }
        }
      }
      // { swap: name }: wear another character's material from the same file, untouched (an iris tinted by multiplying stays the hue it was painted, only darker - adult_vneck's
      // 'darker eyes' still read blue, review 76). Looked up before any tint runs, so the material lent is the file's own.
      const byName = [new Map(), new Map()]; for (const c of this.chars) [c.node, c.lodNode].forEach((r, k) => { if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (mt && mt.name && !mt.userData.tintOf && !byName[k].has(mt.name)) byName[k].set(mt.name, mt); }); });
      /* a clone does not keep a shader hook (three's Material.copy leaves onBeforeCompile behind): tinted hair lost its strand shader and a tinted scalp cap its hairline
         fade, so adult_vneck's and teen_tee's hair drew as one opaque shell - "a solid gold helmet" (graphics review r100). The hair hook is put on again, others carried over */
      const T0 = this.THREE.Material;
      /* elder_woman_dress's 60s dress: its source picture is a green-on-black psychedelic marbling, read as "a swirling, psychedelic texture that looks like corrupted
         UVs or noise" (blind reviews r165, both). Repainted a navy 60s shift with a small cream polka dot; the lilac belt in the picture is kept */
      if (typeof document !== 'undefined') { const done = new Map(); for (const c of this.chars) if (c.id === 'elder_woman_dress') [c.node, c.lodNode].forEach((r) => { if (r) r.traverse((m) => {
        const mt = m.isMesh && m.material; if (!mt || !/hippydresstex/.test(mt.name || '') || !mt.map || !mt.map.image) return;
        let tex = done.get(mt.map); if (!tex) { const img = mt.map.image, W = img.width || 512, H = img.height || 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
          g.drawImage(img, 0, 0, W, H); const src = g.getImageData(0, 0, W, H), d = src.data;
          g.fillStyle = '#1c2640'; g.fillRect(0, 0, W, H); const s = W / 32;   /* ~4 cm a dot on the dress */
          for (let y = 0; y < H + s; y += s) for (let x = 0, row = Math.round(y / s); x < W + s; x += s) { g.fillStyle = 'rgba(232,224,204,0.9)'; g.beginPath(); g.arc(x + (row % 2 ? s / 2 : 0), y, s * 0.16, 0, 7); g.fill(); }
          const out = g.getImageData(0, 0, W, H), o = out.data;
          for (let k = 0; k < d.length; k += 4) { const R = d[k], G = d[k + 1], B = d[k + 2]; if (R > G + 25 && B > G + 25 && R + B > 220) { o[k] = R; o[k + 1] = G; o[k + 2] = B; } }   /* the belt: lilac in the source */
          g.putImageData(out, 0, 0); const t = mt.map; tex = new this.THREE.CanvasTexture(cv); tex.flipY = t.flipY; tex.colorSpace = t.colorSpace; tex.wrapS = t.wrapS; tex.wrapT = t.wrapT; tex.anisotropy = t.anisotropy; done.set(t, tex); }
        mt.map = tex; mt.needsUpdate = true; }); }); }
      /* adult_suit_bun's suit came in one flat magenta, which read as "an untextured placeholder" (blind reviews r146, both): a plum tweed, herringboned, the lapels' and pockets' own shading kept, the shirt and tie left */
      if (typeof document !== 'undefined') for (const c of this.chars) if (c.id === 'adult_suit_bun') for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material, im = mt && mt.map && mt.map.image; if (!im || !/Fsuit2/.test(mt.name || '') || mt.map.userData.tweed) return;
        const t = mt.map, big = (im.width || 512) >= 512, W = big ? 1024 : im.width, H = big ? 1024 : im.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.drawImage(im, 0, 0, W, H); const id = g.getImageData(0, 0, W, H), d = id.data; let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) { if (!(d[k] > d[k + 1] + 40 && d[k + 2] > d[k + 1] + 40)) continue; const l = (d[k] + d[k + 2]) / 400, a = Math.floor(x / 6) % 2 ? (x + y) % 6 : (x - y + 6000) % 6, v = l * l * (big ? (a < 3 ? 1.09 : 0.9) * (0.86 + 0.28 * rnd()) : 1); d[k] = 92 * v; d[k + 1] = 62 * v; d[k + 2] = 78 * v; }
        g.putImageData(id, 0, 0); const n = new this.THREE.CanvasTexture(cv); n.flipY = t.flipY; n.colorSpace = t.colorSpace; n.wrapS = t.wrapS; n.wrapT = t.wrapT; n.channel = t.channel; n.anisotropy = 8; n.userData.tweed = true; mt.map = n; mt.needsUpdate = true; });
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !mt.map || mt.userData.knit || !/^cloth_.*knitted_sweater/i.test(mt.name || '')) return; mt.userData.knit = true; mt.map = reknit(this.THREE, mt.map, mt.map.image && mt.map.image.width >= 512); mt.needsUpdate = true; });
      for (const c of this.chars) { const T = GARMENT_TINT[c.id]; if (T) [c.node, c.lodNode].forEach((r, k) => { if (r) r.traverse((m) => { if (!m.isMesh || !m.material || m.material.userData.tintOf === c.id || (r.userData.lentHair && /^alpha_hair_crop/.test(m.material.name || ''))) return; const t = T.find((x) => x[0].test(m.material.name || '')); if (!t) return; if (t[4] && t[4].swap) { const w = byName[k].get(t[4].swap); if (w) { m.material = w; if (t[1] !== 1 || t[2] !== 1 || t[3] !== 1) { m.material = w.clone(); m.material.color.setRGB(t[1], t[2], t[3]); m.material.userData.tintOf = c.id; } } return; } { const src = m.material; m.material = src.clone(); if (/^alpha_(hair|beard)/.test(src.name || '')) this._hairShader(m.material); else if (src.customProgramCacheKey !== T0.prototype.customProgramCacheKey) { m.material.onBeforeCompile = src.onBeforeCompile; m.material.customProgramCacheKey = src.customProgramCacheKey; if (src._hairHook) m.material._hairHook = true; } } m.material.color.setRGB(t[1], t[2], t[3]); if (t[4] === 'flat') { m.material.map = null; if (/knitted/i.test(m.material.name || '') && m.material.normalScale) m.material.normalScale.multiplyScalar(0.4);   /* (with its picture gone the cables' relief was left alone, stretched over the shoulders in blotches) */ m.material.needsUpdate = true; } else if (t[4] && (t[4].region || t[4].patch)) regionTint(m.material, t[4]); m.material.userData.tintOf = c.id; }); }); }   // ('flat': the picture goes and the colour stands alone - a texture whose light parts stretch into wedges)   // (a clone: one material can be shared by several characters in the file)
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) { if (c.made) this._skinMade(r); else this._skinPerson(c, r, r === c.lodNode); }
      // (last: the tints above clone materials, and a clone does not keep a shader hook)
      /* fabric and skin maps filtered anisotropically: seen at a slant (a torso turned away, a skirt from above) the trilinear mip dropped a level too soon in one direction
         and a fine weave or print went to a smear, or crawled as the figure moved (graphics review r100: "noisy smear", "shirt shimmers"). three clamps 8 to what the GPU has */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^(cloth_|skin_|legs_skin_)/.test(mt.name || '')) return; for (const k of ['map', 'normalMap', 'roughnessMap']) if (mt[k] && mt[k].anisotropy < 8) { mt[k].anisotropy = 8; mt[k].needsUpdate = true; } });
      /* shorts stand off the leg and are drawn inside too (blind reviews r243, both: "the seated man's shorts tear into jagged saw-tooth polygon edges at the hem").
         Seated, the bent knee lifted the thigh's skin up through the front of the hem, and through the open leg tubes the culled inner faces left dark see-through
         gaps. The cloth is pushed 9 mm out along its bind-pose normal (before skinning, so it follows the body), 2.7 cm at the hem where the thigh comes through,
         easing back over the 15 cm above it; and its inside drawn in a shaded tone */
      /* (marked on the material, not per crowd: the game's crowds share the file's materials, and a second hook declared hemW twice - a shader that would not compile) */
      { const hem = (g) => { if (!g || g.attributes.hemW) return; const Q = g.attributes.position; let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < Q.count; i++) { y0 = Math.min(y0, Q.getY(i)); y1 = Math.max(y1, Q.getY(i)); }
          const w = new Float32Array(Q.count); for (let i = 0; i < Q.count; i++) w[i] = g.userData.hangs ? 0 : Math.max(0, 1 - (y1 - Q.getY(i)) / 0.09) * 0.85;   /* (and the waistband, over the shirt tucked into it: the two cut through each other in a ragged line round the waist) */ g.setAttribute('hemW', new this.THREE.BufferAttribute(w, 1));
          /* the way out taken once for each point of the cloth: the two sides of a seam, pushed each along its own normal, came apart in slits and spikes */
          const N = g.attributes.normal, S = new Map(), key = (i) => Math.round(Q.getX(i) * 1e4) + ',' + Math.round(Q.getY(i) * 1e4) + ',' + Math.round(Q.getZ(i) * 1e4), o = new Float32Array(Q.count * 3); for (let i = 0; i < Q.count; i++) { const k = key(i), v = S.get(k) || [0, 0, 0]; v[0] += N.getX(i); v[1] += N.getY(i); v[2] += N.getZ(i); S.set(k, v); }
          for (let i = 0; i < Q.count; i++) { const v = S.get(key(i)), l = Math.hypot(...v) || 1; for (let c = 0; c < 3; c++) o[i * 3 + c] = v[c] / l; } g.setAttribute('hemN', new this.THREE.BufferAttribute(o, 3)); };
        for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^cloth_shorts/.test(mt.name || '')) return;
          hem(m.geometry); if (mt.userData.linedShorts) return; mt.userData.linedShorts = true;
          const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
          mt.side = this.THREE.DoubleSide;
          mt.onBeforeCompile = function (sh, rr) { if (prev) prev.call(this, sh, rr); if (sh.vertexShader.indexOf('attribute float hemW;') >= 0) return;
            sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += hemN * ( 0.009 + 0.018 * hemW );');
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float hemW; attribute vec3 hemN;');
            sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  if ( ! gl_FrontFacing ) diffuseColor.rgb *= 0.45;'); };
          mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|shortsLined'; }; mt.needsUpdate = true; }); }
      /* caps: the hair's cards came through the crown as dark flecks, and the crown shaded in flat facets (blind reviews r243: "the boy's hair has a hard
         alpha fringe under the red cap"). The cap stands 4 mm off the head along its bind-pose normal, and its normals are averaged where its faces meet */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^cloth_cap_/.test(mt.name || '')) return;
        const g = m.geometry; if (g && !g.userData.capSmooth && g.attributes.normal) { g.userData.capSmooth = true; const P = g.attributes.position, N = g.attributes.normal, acc = new Map(), key = (i) => Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000);
          for (let i = 0; i < P.count; i++) { const k = key(i), a = acc.get(k) || [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); acc.set(k, a); }
          for (let i = 0; i < P.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]); if (l > 1e-6 && (a[0] * N.getX(i) + a[1] * N.getY(i) + a[2] * N.getZ(i)) / l > 0.5) N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }   /* (not across the brim's lip, a fold sharper than 60 degrees) */
          N.needsUpdate = true; }
        if (mt.userData.capLift) return; mt.userData.capLift = true; const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
        mt.onBeforeCompile = function (sh, rr) { if (prev) prev.call(this, sh, rr); if (sh.vertexShader.indexOf('/*capLift*/') >= 0) return;
          sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  /*capLift*/ transformed += normalize( objectNormal ) * 0.004;'); };
        mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|capLift'; }; mt.needsUpdate = true; });
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) foldRig(this.THREE, r);
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (mt && mt.isMeshStandardMaterial && /^(cloth_|skin_|legs_skin_|alpha_(hair|beard))/.test(mt.name || '')) this._formShader(mt); });   /* (after every pass that clones or hooks) */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !mt.isMeshStandardMaterial || mt._lampHook || mt._formHook) return; mt._lampHook = true; const T = this.THREE, prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey, dull = c.made && /^alpha_brows/.test(mt.name || '');   /* (eyes, brows, teeth, whatever is carried: in the same light as the face) */
        mt.onBeforeCompile = function (sh, rr) { if (prev) prev.call(this, sh, rr); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', nearLamp(T)).replace(...NEAR_N); if (dull) sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.12;'); }; mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|lamp2' + (dull ? 'd' : ''); };   /* (near-black brows took the lamps' shine as one flat card: 'a pasted grey strip', both reviews r160) */ mt.needsUpdate = true; });
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) drawVest(this.THREE, r);
      /* a lining under the string vest: the clothes' masks delete the skin a garment covers, so through the net's holes the seat and the car showed where his
         torso should be (blind reviews r209, both: "dark seat and background show through where a torso should be"). The vest's own mesh again, drawn 4 mm inside
         it in the flat tone of his skin, both sides drawn (the hem folds in), on the same skeleton */
      for (const c of this.chars) for (const r of [c.node]) if (r && !r.userData.vestLined) {   /* (the full model only: beyond the LOD's ~12 m the holes do not show, and on its decimated vest the lining broke through in dark flecks) */ r.userData.vestLined = true; let skin = null, vests = [];
        r.traverse((m) => { if (!m.isMesh || !m.material) return; const n = m.material.name || ''; if (/^skin_/.test(n) && !skin) skin = m.material; if (m.isSkinnedMesh && /^alpha_stringvest/.test(n)) vests.push(m); });
        if (!vests.length) continue;
        const col = new this.THREE.Color(0.62, 0.45, 0.36); try { const im = skin && skin.map && skin.map.image; if (im) { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const g = cv.getContext('2d'); g.drawImage(im, 0, 0, 8, 8);
          const d = g.getImageData(0, 0, 8, 8).data; let R = 0, G = 0, B = 0, n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { R += d[k]; G += d[k + 1]; B += d[k + 2]; n++; }
          if (n) col.setRGB(R / n / 255, G / n / 255, B / n / 255, this.THREE.SRGBColorSpace); } if (skin && skin.color) col.multiply(skin.color); if (skin && skin.userData.skin) col.setRGB(...retone(col.toArray(), skin.userData.skin)); } catch (e) { /* (keeps the default tone) */ }
        const lm = new this.THREE.MeshStandardMaterial({ name: 'vest_lining', color: col, roughness: 0.6, metalness: 0, side: this.THREE.DoubleSide });
        lm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed -= normalize( objectNormal ) * 0.004;'); };
        for (const v of vests) { const l = new this.THREE.SkinnedMesh(v.geometry, lm); l.name = (v.name || 'vest') + '_lining'; l.position.copy(v.position); l.quaternion.copy(v.quaternion); l.scale.copy(v.scale);
          l.bind(v.skeleton, v.bindMatrix); l.bindMode = v.bindMode; l.castShadow = v.castShadow; l.receiveShadow = v.receiveShadow; v.parent.add(l); } }
      /* the sporran: two squashed spheres (the pouch and its silver cantle) under one flat brown material and with no UVs, so it rendered as a flat brown disc
         pasted on the kilt (blind reviews r45, both). UVs projected from the front over its bounds, and a painted face: an engraved cantle on top, sealskin below
         with three tassels on their cords */
      { let sporM = null;
        for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { if (!m.isMesh || !/^sporran/.test((m.material && m.material.name) || '')) return;
          if (!sporM) { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); if (!g) return; const rr = mulberry32(17), hair = (x0, x1, y0, y1, n, L, col) => { g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); for (let k = 0; k < n; k++) { const x = x0 + rr() * (x1 - x0), y = y0 + rr() * (y1 - y0) - L * 0.5; g.strokeStyle = col(rr()); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rr() - 0.5) * L * 0.25, y + L * (0.6 + rr() * 0.6)); g.stroke(); } g.restore(); };
            /* left: the pouch's sealskin; top right: the cantle's silver; below it a tassel's cap, its hair, and black cord (sporranMade lays its pieces on these) */
            g.fillStyle = '#4a3d33'; g.fillRect(0, 0, 256, 256); g.lineWidth = 1; hair(0, 128, 0, 256, 2600, 14, (q) => { const v = 48 + q * 78 | 0; return `rgba(${v + 14},${v + 4},${v - 8},0.6)`; });
            { const e = g.createRadialGradient(64, 128, 40, 64, 128, 125); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = e; g.fillRect(0, 0, 128, 256); }
            const cg = g.createLinearGradient(0, 0, 0, 122); cg.addColorStop(0, '#b4b8be'); cg.addColorStop(0.5, '#8f939b'); cg.addColorStop(1, '#666a72'); g.fillStyle = cg; g.fillRect(128, 0, 128, 124); g.lineWidth = 2; for (const [q, d] of [['rgba(40,42,48,0.7)', 0], ['rgba(235,238,242,0.5)', 1.5]]) { g.strokeStyle = q; g.beginPath(); g.moveTo(128, 18 + d); g.lineTo(256, 18 + d); g.moveTo(128, 106 + d); g.lineTo(256, 106 + d); for (let k = 0; k <= 8; k++) { g.moveTo(120 + k * 18, 28 + d); g.quadraticCurveTo(150 + k * 18, 62 + d, 120 + k * 18, 96 + d); g.moveTo(138 + k * 18, 28 + d); g.quadraticCurveTo(108 + k * 18, 62 + d, 138 + k * 18, 96 + d); } g.stroke(); }
            g.fillStyle = '#8d9198'; g.fillRect(136, 124, 120, 14); g.fillStyle = '#a39a86'; g.fillRect(140, 138, 116, 118); g.lineWidth = 1.4; hair(140, 256, 138, 256, 500, 40, (q) => { const v = 92 + q * 90 | 0; return `rgba(${v},${v - 7},${v - 22},0.7)`; }); g.fillStyle = '#17130f'; g.fillRect(128, 196, 22, 60);
            const t = new this.THREE.CanvasTexture(cv); t.colorSpace = this.THREE.SRGBColorSpace; t.anisotropy = 8;
            sporM = new this.THREE.MeshStandardMaterial({ name: 'sporran_painted', map: t, roughness: 0.62, metalness: 0.1, side: this.THREE.DoubleSide }); }
          const ge = m.geometry; if (!ge.userData.sporUV) { ge.userData.sporUV = true; ge.computeBoundingBox();   /* (the export carries a placeholder uv set, every vertex at 0,1) */ const b = ge.boundingBox, P = ge.attributes.position, uv = new Float32Array(P.count * 2);
            for (let k = 0; k < P.count; k++) { uv[k * 2] = (P.getX(k) - b.min.x) / Math.max(1e-6, b.max.x - b.min.x); uv[k * 2 + 1] = (P.getY(k) - b.min.y) / Math.max(1e-6, b.max.y - b.min.y); }
            ge.setAttribute('uv', new this.THREE.BufferAttribute(uv, 2)); }
          const K = ge.userData.K; m.material = sporM; if (K && KILT_BELL.has(c.id)) { m.material = sporM.clone(); kiltSwing(this.THREE, m, K, ge.userData.made); } }); }
      // skin: light goes into it and comes out again a little way off, reddened (subsurface scattering) - a face lit as a hard surface reads as clay or plastic, and
      // on these low-poly heads every facet of the jaw and the nose shows (user report: "faces don't look very natural"). The standard cheap approximation (GPU Gems 1,
      // ch. 16): the direct light wrapped round past the terminator, the wrapped part tinted the colour of blood under skin; and a faint sheen (the down on skin).
      if (typeof document !== 'undefined') for (const c of this.chars) if (c.node && c.lodNode && !c.earsDone) { let skin = null, plain = null; const hairs = []; c.node.traverse((m) => { const nm = (m.isMesh && m.material && m.material.name) || ''; if (/^skin_/.test(nm)) skin = skin || m; else if (/^alpha_hair/.test(nm) && !m.userData.isFringe && !m.userData.isLining) hairs.push(m); }); c.lodNode.traverse((m) => { if (m.isMesh && /^skin_/.test((m.material && m.material.name) || '')) plain = plain || m.material.map; });
        if (skin && /_scalp_/.test(skin.material.name)) { try { c.earsDone = earColours(this.THREE, skin, plain, hairs, hairs.some((h) => /_hairtex1\.png/.test(h.material.name))) || [null, null]; } catch (e) { c.earsDone = [null, null]; console.warn('[people] ears', c.id, e); } } }
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^(skin_|legs_skin_)/.test(mt.name || '')) return; const at = m.geometry.attributes; for (const k of ['aFace', 'aEar']) if (!at[k] && at.position) m.geometry.setAttribute(k, new this.THREE.BufferAttribute(new Uint8Array(at.position.count * 4), 4, true));   /* (every skin has its own, of nothing: three sets a material's defaultAttributeValues only when a mesh is first bound, and WebGL keeps one such value for all meshes, so a skin without aEar was drawn with whatever another had left there - the three kilted men had black faces close up, 2026-12-24) */
        const done = this._sssDone || (this._sssDone = new WeakSet()); if (done.has(mt)) return; done.add(mt); this._skinShader(mt); });   /* (a WeakSet, not userData: a material cloned later - the faces' own copies - carries userData over but not the shader hook) */
      /* the ball sits back under the lids: lit as if it were the front of a sphere in the open, the whites of a dark or shaded face were two lamps ("glowing eyes" - reviews r140). Its top is in the upper lid's
         shadow and its corners in the lids', by where on the ball the point is (the bind-pose normal); the wet glint keeps half its strength there */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^eye_/.test(mt.name || '') || mt._eyeHook) return; mt._eyeHook = true; const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
        if (c.made) mt.userData.made = true; const made = !!c.made;
        mt.onBeforeCompile = function (sh, rr) { if (prev) prev.call(this, sh, rr); if (sh.vertexShader.indexOf('varying vec3 vEyeN;') >= 0) return;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEyeN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeN = normal;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEyeN;').replace('#include <opaque_fragment>', '{ vec3 en = normalize( vEyeN ); float lid = 1.0 - ' + (made ? '0.5' : '0.6') + ' * smoothstep( ' + (made ? '0.05' : '-0.05') + ', 0.42, en.y ), cor = 1.0 - ' + (made ? '0.3' : '0.55') + ' * smoothstep( 0.3, 0.75, abs( en.x ) ), ea = ' + (made ? '1.0' : '0.86') + ' * lid * cor; vec3 gl = totalSpecular; outgoingLight = ( outgoingLight - gl ) * ea + gl * mix( ea, 1.0, 0.5 ); }\n#include <opaque_fragment>');
          if (!made) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ /* blue irises were painted as bright as a swimming pool */ float il = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), ib = smoothstep( 1.05, 1.5, diffuseColor.b / max( diffuseColor.r, 0.01 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( il ), diffuseColor.rgb, 0.5 ) * 0.62, ib ); /* and light brown ones as amber lamps */ float ab = smoothstep( 1.35, 2.0, diffuseColor.r / max( diffuseColor.b, 0.01 ) ) * smoothstep( 0.05, 0.15, il ); diffuseColor.rgb *= 1.0 - 0.6 * ab; diffuseColor.rgb *= 0.8; }')
            .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular ) && defined( RE_IndirectDiffuse )\n{ /* the painted room they mirror is as bright as the light that falls on them: in a dim hall it had glowed on */ vec3 eE = irradiance + reflectedLight.directDiffuse * PI / max( diffuseColor.rgb, vec3( 0.03 ) ); float eL = clamp( dot( eE, vec3( 0.333 ) ) * 0.42, 0.06, 1.2 ); radiance *= eL; clearcoatRadiance *= eL; }\n#endif'); };
        mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + (made ? '|eyelid2' : '|eyelid4'); }; mt.needsUpdate = true; });
      /* the teeth lie in the shade of the lips and the cheeks, and nothing said so: between lips a little apart they were lit like the face, bright white specks on a dark gap (reviews r166, the seated man in shot 06) */
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || mt.name !== 'mouth' || mt.userData.shade) return; mt.userData.shade = true; mt.color.multiplyScalar(0.7);   /* (0.4, and an open mouth was a black hole with no teeth in it: review r162) */ mt.roughness = Math.max(mt.roughness, 0.55); });
      // eyes: wet, so they mirror the room - without anything to mirror they were dull painted marbles with no catchlight. A small made-up room (eyeRoom) for them alone
      for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { const mt = m.isMesh && m.material; if (!mt || !/^eye_/.test(mt.name || '') || mt.userData.wet) return; mt.userData.wet = true; mt.color.multiplyScalar(EYE_WHITE); mt.envMap = this._eyeRoom(); mt.envMapIntensity = EYE_WET; mt.roughness = 0.06; if (mt.isMeshPhysicalMaterial) { mt.clearcoat = 1; mt.clearcoatRoughness = 0.04; } mt.needsUpdate = true; });   /* (a clear coat: the cornea over the iris) */
  }
  /** people.glb has arrived (after a crowd was built from people_lod.glb alone): fit it and let the nearest people swap up to it, a couple a frame, in update().
   *  Measurements so far came from the simplified model; they are dropped so that from now on they come from the full one, as they would have. */
  attachFull(gltf) {
    if (!gltf || this.chars.every((c) => c.node)) return 0;
    const holder = gltf.scene.getObjectByName('people') || gltf.scene; let n = 0;
    for (const c of this.chars) {
      if (c.node) continue; const node = holder.getObjectByName('person_' + c.id); if (!node) continue;
      c.node = node; this._fitFull(c); if (!c.made) this._hairTips(c.node); n++;
      if (c.made) { for (const k of Object.keys(c)) if (/^_h_/.test(k)) delete c[k]; c.gbHi = undefined; continue; }
      if (c.lodNode) this.fit[c.id].fromFull = this._lodFromFull(c);   // (in the game the full model comes after the far one: review 70 found the kilted children's far jumpers still capes)
      this.fit[c.id].sunk = this._sinkSkin(node);   // (after the far model has been measured against it, as in the constructor)
      const want = LEG_RADII[c.id], got = this.fit[c.id].legs && this.fit[c.id].legs.radii;
      if (got && JSON.stringify(got) !== JSON.stringify(want)) console.warn('[people] legradii.js is stale for', c.id, '- rerun node tools/legradii.mjs --write');
      for (const k of Object.keys(c)) if (/^_h_/.test(k)) delete c[k];
      c.gbHi = undefined;
    }
    const f = this.chars.find((c) => c.node); if (f) f.node.traverse((o) => { if (o.isBone && !this.boneNames.has(this.canon(o.name))) console.warn('[people] people.glb bone not in the rig of people_lod.glb', o.name); });
    if (n) this._materialPasses();
    for (const c of this.chars) this._relap(c);
    this.meas.clear();
    return n;
  }
  /** The baked tops (sweater / jacket / camisole) end above the waist and the skin under them is deleted, so with a separate kilt/skirt there is a see-through
   *  band at the midriff. Find the top's centred lower hem loop and extrude it straight down (same skin weights) so it tucks inside the skirt. Patches the shared geometry once. */
  /** add a band of faces under a boundary loop of a garment: copies of its vertices (same weights) `drop` lower (never below `floor`), stitched to it. Its picture is the cloth above the edge, mirrored: with the
   *  edge's own points repeated the band was one row of the picture drawn out 13 cm, smooth bars under a knitted jumper. to(uv): a garment whose picture has more cloth below the edge says where the band ends */
  _extrudeLoop(g, best, edges, drop, floor, to = null, level = false) {
    const THREE = this.THREE, P = g.attributes.position, idx = g.index;
      const nv = new Map(), attrs = Object.keys(g.attributes), n0 = P.count; let add = 0, low = Infinity; if (level) for (const v of best) low = Math.min(low, P.getY(v));   /* (level: every copy at one height, `drop` below the lowest point of a ragged edge) */
      // a copy per original vertex of the edge, not per point: a hem crossing the texture's UV seam takes each side's own UV, where a shared copy drew a strip across the island's orange padding
      for (const [a, b, oa, ob] of edges) if (best.has(a) && best.has(b)) for (const o of [oa ?? a, ob ?? b]) if (!nv.has(o)) nv.set(o, n0 + add++);
      for (const name of attrs) {   // glTF attributes can be interleaved (array is the shared buffer): read through stride/offset, write a plain packed copy
        const A = g.attributes[name], it = A.itemSize, stride = A.isInterleavedBufferAttribute ? A.data.stride : it, off = A.isInterleavedBufferAttribute ? A.offset : 0, src = A.isInterleavedBufferAttribute ? A.data.array : A.array;
        const arr = new src.constructor((n0 + add) * it); for (let i = 0; i < n0; i++) for (let c = 0; c < it; c++) arr[i * it + c] = src[i * stride + off + c];
        for (const [v, w] of nv) { for (let c = 0; c < it; c++) arr[w * it + c] = src[v * stride + off + c]; if (name === 'position') arr[w * 3 + 1] = Math.max(floor, (level ? low : arr[w * 3 + 1]) - drop); }
        g.setAttribute(name, new THREE.BufferAttribute(arr, it, A.normalized));
      }
      const U = g.attributes.uv, P2 = g.attributes.position; if (U) { let sa = 0, su = 0;
        const up = new Map(), a = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();   /* how the picture runs, per metre up the cloth, at each point of the edge */
        for (let t = 0; t < idx.count; t += 3) { const q = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)]; if (!q.some((i) => nv.has(i))) continue; a.fromBufferAttribute(P2, q[0]); e1.fromBufferAttribute(P2, q[1]).sub(a); e2.fromBufferAttribute(P2, q[2]).sub(a);
          const A = e1.dot(e1), B = e1.dot(e2), C = e2.dot(e2), D = A * C - B * B; if (D < 1e-14) continue; const p = (e1.y * C - e2.y * B) / D, r = (e2.y * A - e1.y * B) / D, w = Math.sqrt(D); sa += w; su += Math.abs((U.getX(q[1]) - U.getX(q[0])) * (U.getY(q[2]) - U.getY(q[0])) - (U.getX(q[2]) - U.getX(q[0])) * (U.getY(q[1]) - U.getY(q[0])));
          const du = p * (U.getX(q[1]) - U.getX(q[0])) + r * (U.getX(q[2]) - U.getX(q[0])), dv = p * (U.getY(q[1]) - U.getY(q[0])) + r * (U.getY(q[2]) - U.getY(q[0])); for (const i of q) if (nv.has(i)) { const h = up.get(i) || up.set(i, [0, 0, 0]).get(i); h[0] += du * w; h[1] += dv * w; h[2] += w; } }
        for (const [v, w] of nv) { const h = up.get(v), d = P2.getY(v) - P2.getY(w), end = to && to(U.getX(v), U.getY(v), d); if (end) U.setXY(w, end[0], end[1]); else if (h && h[2] > 0) { const k = d / h[2] * Math.min(1, 1.2 * Math.sqrt(su / sa) / Math.max(1e-6, Math.hypot(h[0], h[1]) / h[2])); U.setXY(w, U.getX(v) + h[0] * k, U.getY(v) + h[1] * k); } }   /* (no faster than the picture runs on the cloth by the edge: a sliver of a face gave a direction right across it) */
      }
      const tri = []; for (const [a0, b0, oa, ob] of edges) if (best.has(a0) && best.has(b0)) { const a = oa ?? a0, b = ob ?? b0, a2 = nv.get(a), b2 = nv.get(b); tri.push(b, a, a2, b, a2, b2); }
      const ni = new Uint32Array(idx.count + tri.length); for (let i = 0; i < idx.count; i++) ni[i] = idx.getX(i); ni.set(tri, idx.count); g.setIndex(new THREE.BufferAttribute(ni, 1));
  }
  /** body skin under a garment (material name re) is not drawn, on the back of the torso (z over back.z: these bodies face -z in their bind pose; between heights back.y0 and back.y1: the front has a neckline to
   *  see through, and dropping skin there opened the V). A skin triangle goes when each corner is within back.r of the cloth's surface in the bind pose (the skin comes out
   *  only once the shoulder moves, so the bind pose's gap is large) and over 6 mm from any open edge of the cloth (the patch review 68 saw came through right under the back of the collar). Returns the number of triangles dropped */
  _hideSkinUnder(root, re, back = { z: -0.02, y0: 0.85, y1: 1.42, r: 0.07 }) {
    const cl = [], sk = []; root.traverse((o) => { if (!o.isSkinnedMesh || !o.material) return; const nm = o.material.name || ''; if (re.test(nm)) cl.push(o); else if (/^(skin|scalp)_/i.test(nm)) sk.push(o); });   // (the scalp too: a hair-coloured copy of the skin under long hair, down to the shoulder blades - the patch review 68 saw was this)
    if (!cl.length || !sk.length) return 0; const C = 0.02, H = new Map(), E = [], key = (x, y, z) => Math.floor(x / C) + ',' + Math.floor(y / C) + ',' + Math.floor(z / C);
    for (const o of cl) { const P = o.geometry.attributes.position, idx = o.geometry.index; if (!idx) continue; const put = (x, y, z) => { const k = key(x, y, z); (H.get(k) || H.set(k, []).get(k)).push(x, y, z); };
      for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2), A = [P.getX(a), P.getY(a), P.getZ(a)], B = [P.getX(b), P.getY(b), P.getZ(b)], D = [P.getX(c), P.getY(c), P.getZ(c)];   // (the cloth's surface, sampled every cm or so: its vertices are up to 5 cm apart)
        const L = Math.max(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), Math.hypot(A[0] - D[0], A[1] - D[1], A[2] - D[2]), Math.hypot(B[0] - D[0], B[1] - D[1], B[2] - D[2])), m = Math.min(12, Math.ceil(L / 0.01));
        for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { const u = i / m, v = j / m, w = 1 - u - v; put(A[0] * w + B[0] * u + D[0] * v, A[1] * w + B[1] * u + D[1] * v, A[2] * w + B[2] * u + D[2] * v); } } const q = (i) => Math.round(P.getX(i) * 2e3) + ',' + Math.round(P.getY(i) * 2e3) + ',' + Math.round(P.getZ(i) * 2e3), ec = new Map();
      for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) { const a = idx.getX(t + e), b = idx.getX(t + (e + 1) % 3), ka = q(a), kb = q(b); if (ka === kb) continue; const k = ka < kb ? ka + '|' + kb : kb + '|' + ka; const r = ec.get(k); if (r) r[0]++; else ec.set(k, [1, a]); }
      for (const [, [n, a]] of ec) if (n === 1) E.push(P.getX(a), P.getY(a), P.getZ(a)); }
    const EH = new Map(); for (let i = 0; i < E.length; i += 3) { const k = key(E[i], E[i + 1], E[i + 2]); (EH.get(k) || EH.set(k, []).get(k)).push(E[i], E[i + 1], E[i + 2]); }
    const near = (M, x, y, z, r) => { const R = Math.ceil(r / C), bx = Math.floor(x / C), by = Math.floor(y / C), bz = Math.floor(z / C); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) { const a = M.get((bx + i) + ',' + (by + j) + ',' + (bz + k)); if (a) for (let u = 0; u < a.length; u += 3) { const dx = a[u] - x, dy = a[u + 1] - y, dz = a[u + 2] - z; if (dx * dx + dy * dy + dz * dz < r * r) return true; } } return false; };
    let n = 0;
    for (const o of sk) { const g = o.geometry, idx = g.index, P = g.attributes.position; if (!idx) continue; if (g.userData.skinHid != null) { n += g.userData.skinHid; continue; }
      const cov = new Uint8Array(P.count); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); cov[i] = z > back.z && y > back.y0 && y < back.y1 && (back.x0 == null || Math.abs(x) > back.x0) && (back.x1 == null || Math.abs(x) < back.x1) && near(H, x, y, z, back.r) && !near(EH, x, y, z, 0.006) ? 1 : 0; }
      const keep = []; for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(cov[a] && cov[b] && cov[c])) keep.push(a, b, c); }
      g.userData.skinHid = (idx.count - keep.length) / 3; n += g.userData.skinHid; if (keep.length < idx.count) g.setIndex(new this.THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1)); }
    return n;
  }
  /** A short top over low trousers or shorts left a band of bare waist between them all the way round - adult_cap_shorts' tee over her denim shorts (user report),
   *  and from above and behind on others (tools/people_gaps.mjs). Where, round the body, the top's hem stops less than 8 cm above the legwear's waistband, the
   *  bottom 10 cm of the top is let down to 4.5 cm over the waistband, and held just outside it: out past it (a hip is wider than a waist), or drawn in onto it. A wider band is meant (a crop top's
   *  midriff) and is left. In 16 sectors round the body, blended between them. Returns the number of vertices moved. */
  _closeWaist(n) {
    const T = this.THREE, tops = [], legs = [], canon = (nm) => nm.replace(/_\d+$/, '');   // (this.canon is not made yet when the fits run)
     let hipY = null, cx = 0, cz = 0;
    n.traverse((m) => {
      if (!m.isSkinnedMesh || !m.material || !m.geometry.attributes.skinIndex || !/^cloth_/i.test(m.material.name || '') || /shoe|boot|flats|sock|hose|bag|hat|cap|fedora|beret/i.test(m.material.name)) return;
      if (hipY == null) {
        const ti = m.skeleton.bones.findIndex((b) => canon(b.name) === 'thigh_l'), tr = m.skeleton.bones.findIndex((b) => canon(b.name) === 'thigh_r'); if (ti < 0 || tr < 0) return;
        const a = new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[ti].clone().invert()), b = new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[tr].clone().invert());
        hipY = (a.y + b.y) / 2; cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2;
      }
      const P = m.geometry.attributes.position, ys = new Float32Array(P.count); for (let i = 0; i < P.count; i++) ys[i] = P.getY(i); ys.sort();
      const hi = ys[Math.floor((P.count - 1) * 0.98)], lo = ys[Math.floor((P.count - 1) * 0.02)];
      if (hi < hipY + 0.3 && lo < hipY - 0.12) legs.push(m); else if (hi > hipY + 0.3 && lo > hipY - 0.15 && !/crop|tube|bandeau/i.test(m.material.name)) tops.push(m);   /* (a crop top's midriff is meant: they had been let down into tees) */
    });
    if (hipY == null || !tops.length || !legs.length) return 0;
    const S = 16, sec = (x, z) => ((Math.round(Math.atan2(x - cx, z - cz) / (2 * Math.PI) * S) % S) + S) % S, legTop = new Array(S).fill(-1e9), legR = new Array(S).fill(0), hem = new Array(S).fill(1e9);
    for (const m of legs) { const P = m.geometry.attributes.position, N = m.geometry.attributes.normal; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < hipY - 0.05) continue; const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x - cx, z - cz) || 1; if (N && (N.getX(i) * (x - cx) + N.getZ(i) * (z - cz)) / r < 0.2) continue; const k = sec(x, z); if (y > legTop[k]) legTop[k] = y; } }   /* (the outside of the waistband: its inner face, turned in, stood higher - adult_camisole's jeans at the back, which left her top's hem 3 cm short) */
    for (const m of legs) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), k = sec(x, z); if (P.getY(i) > legTop[k] - 0.04) legR[k] = Math.max(legR[k], Math.hypot(x - cx, z - cz)); } }
    const sleeve = (m) => {
      const names = m.skeleton.bones.map((b) => canon(b.name)), SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight;
      return (i) => { let a = 0; for (let c = 0; c < 4; c++) if (/arm|hand|clavicle/.test(names[SI.getComponent(i, c)] || '')) a += SW.getComponent(i, c); return a > 0.3; };
    };
    for (const m of tops) { const P = m.geometry.attributes.position, sl = sleeve(m); for (let i = 0; i < P.count; i++) { if (sl(i)) continue; const k = sec(P.getX(i), P.getZ(i)); hem[k] = Math.min(hem[k], P.getY(i)); } }
    const drop = hem.map((h, k) => { const g = h - legTop[k]; return legTop[k] > -1e8 && h < 1e8 && g > -0.045 && g < 0.08 ? g + 0.045 : 0; });   /* (4.5 cm: a waistband's top edge is often cut out of its texture a little below the mesh's - adult_camisole's jeans) */
    if (!drop.some((d) => d > 0)) return 0;
    let moved = 0;
    for (const m of tops) {
      const P = m.geometry.attributes.position, sl = sleeve(m); let any = false;
      for (let i = 0; i < P.count; i++) {
        if (sl(i)) continue;
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x - cx, z - cz) / (2 * Math.PI) * S, k0 = ((Math.floor(a) % S) + S) % S, k1 = (k0 + 1) % S, fr = a - Math.floor(a);
        const d = drop[k0] * (1 - fr) + drop[k1] * fr, h = Math.min(hem[k0], hem[k1]); if (d <= 0 || y > h + 0.1) continue;
        const w = Math.max(0, 1 - (y - h) / 0.1), ny = y - d * w, R = Math.hypot(x - cx, z - cz), lr = legR[k0] * (1 - fr) + legR[k1] * fr + 0.006, nr = R + (lr > R ? lr - R : Math.max(lr - R, -0.04)) * w;   /* (and a loose hem drawn in onto the waistband: one that stood off the back showed the skin under it - adult_camisole) */
        P.setXYZ(i, cx + (x - cx) * nr / (R || 1), ny, cz + (z - cz) * nr / (R || 1)); moved++; any = true;
      }
      if (any) { P.needsUpdate = true; m.geometry.computeBoundingSphere(); }
    }
    return moved;
  }
  /** Shorts: the leg goes on up inside them. The people were built without the thigh a garment hides, cut away triangle by triangle, so the skin ended in saw-teeth and holes just under the hem on all
   *  thirty who wear them; standing, the cloth hid that, but on a seat the hem stands off the thigh ("the khaki shorts tear through the thighs in jagged shards": both reviews r138. Carrying the torn
   *  edge itself up the leg, as r266 did, carried the tears up too). Each leg's skin is cut level just under its lowest tear, and a whole thigh grown from the cut: rings 15 cm up along the bone, moving
   *  with the thigh, its picture going on where the leg's own left off. hem: the height of the shorts' leg openings. Returns the number of edges grown */
  _legsUp(n, hem) {
    const T = this.THREE; let done = 0, tight = false; n.traverse((m) => { if (m.isSkinnedMesh && m.material && /^cloth_(lycra|shortjeans)/.test(m.material.name || '')) tight = true; });   /* (under a close pair the thigh draws in at once, or it came through the hem) */
    n.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^skin_/i.test(m.material.name || '') || !m.geometry.index) return; const g = m.geometry; if (g.userData.legsUp != null) { done += g.userData.legsUp; return; }
      const names = m.skeleton.bones.map((b) => b.name.replace(/_\d+$/, '')), at = (nm) => { const i = names.indexOf(nm); return i < 0 ? null : { i, p: new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()) }; };
      const sides = ['l', 'r'].map((s) => ({ hip: at('thigh_' + s), knee: at('calf_' + s) })); if (sides.some((s) => !s.hip || !s.knee)) return;
      const P = g.attributes.position, I = g.index, U = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, key = (i) => Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4), n0 = P.count;
      const isLeg = names.map((nm) => /^(thigh|calf)/.test(nm)), leg = new Uint8Array(n0); for (let i = 0; i < n0; i++) { const y = P.getY(i); if (y < hem - 0.35 || y > hem + 0.13) continue; let w = 0, t = 0; for (let c = 0; c < 4; c++) { const v = SW.getComponent(i, c); t += v; if (isLeg[SI.getComponent(i, c)]) w += v; } leg[i] = w > 0.6 * t ? 1 : 0; }
      const mid = (sides[0].hip.p.x + sides[1].hip.p.x) / 2, side = (i) => ((P.getX(i) - mid) * (sides[0].hip.p.x - mid) > 0 ? 0 : 1), E = new Map();
      for (let t = 0; t < I.count; t += 3) for (let e = 0; e < 3; e++) { const a = I.getX(t + e), b = I.getX(t + (e + 1) % 3), ka = key(a), kb = key(b); if (ka === kb) continue; const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, q = E.get(k); if (q) q.n++; else E.set(k, { n: 1, a, b }); }
      const cut = [1e9, 1e9]; for (const q of E.values()) if (q.n === 1 && leg[q.a] && leg[q.b] && P.getY(q.a) > hem - 0.1) { const s = side(q.a); cut[s] = Math.min(cut[s], P.getY(q.a) - 0.002, P.getY(q.b) - 0.002); }
      g.userData.legsUp = 0; if (cut[0] > 1e8 && cut[1] > 1e8) return; g.userData.legCut = cut;
      /* the skin over the cut taken off, triangles that cross it divided. verts: each new point as a mix of two old ones, with its height over the cut */
      const verts = [], at2 = new Map(), keep = [], edges = [], pt = (i) => [P.getX(i), P.getY(i), P.getZ(i)], before = (i, j) => P.getY(i) < P.getY(j) || (P.getY(i) === P.getY(j) && i < j);   /* (the same way along an edge from both of its triangles, also where the picture is cut and the points are double) */
      const on = (a, b, y) => { const k = a < b ? a + '|' + b : b + '|' + a; let v = at2.get(k); if (v === undefined) { const [p, q] = before(a, b) ? [a, b] : [b, a], t = (y - P.getY(p)) / (P.getY(q) - P.getY(p)); at2.set(k, v = verts.length); verts.push({ a: p, b: q, t }); } return n0 + v; };
      for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (!(leg[v[0]] && leg[v[1]] && leg[v[2]])) { keep.push(...v); continue; }
        const s = side(v[0]), y = cut[s], up = v.map((i) => P.getY(i) >= y), k = up[0] + up[1] + up[2]; if (!k) { keep.push(...v); continue; } if (k === 3) continue;
        const r = k === 1 ? up.indexOf(true) : up.indexOf(false), [a, b, c] = [v[r], v[(r + 1) % 3], v[(r + 2) % 3]], p = on(a, b, y), q = on(a, c, y);   /* a: the one point alone on its side */
        if (k === 1) { keep.push(p, b, c, p, c, q); } else keep.push(a, p, q);
        const [A, B, C] = v.map(pt), e1 = B.map((x, j) => x - A[j]), e2 = C.map((x, j) => x - A[j]), nr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ar = Math.hypot(...nr) || 1e-12, N = nr.map((x) => x / ar); let grad = null;
        if (U && Math.abs(N[1]) < 0.8) { const h = 1 - N[1] * N[1], d = [-N[0] * N[1] / h, 1, -N[2] * N[1] / h], dot = (x, w) => x[0] * w[0] + x[1] * w[1] + x[2] * w[2], q11 = dot(e1, e1), q12 = dot(e1, e2), q22 = dot(e2, e2), D = q11 * q22 - q12 * q12, d1 = dot(d, e1), d2 = dot(d, e2);   /* the way straight up the skin, one unit of height */
          if (Math.abs(D) > 1e-14) { const S = (d1 * q22 - d2 * q12) / D, R = (d2 * q11 - d1 * q12) / D; grad = [S * (U.getX(v[1]) - U.getX(v[0])) + R * (U.getX(v[2]) - U.getX(v[0])), S * (U.getY(v[1]) - U.getY(v[0])) + R * (U.getY(v[2]) - U.getY(v[0]))]; } }
        edges.push({ p: k === 1 ? q : p, q: k === 1 ? p : q, s, ar, grad, uv: U ? [U.getX(v[0]), U.getY(v[0])] : [0, 0] }); }
      if (!edges.length) return; g.userData.legsUp = edges.length; done += edges.length;
      const RINGS = tight ? [[0.012, 0.965, 0.5], [0.045, 0.94, 1], [0.075, 0.92, 1], [0.11, 0.9, 1], [0.15, 0.86, 1]] : [[0.02, 1, 0.5], [0.045, 1, 1], [0.075, 0.99, 1], [0.11, 0.96, 1], [0.15, 0.9, 1]], base = verts.slice(), ring = [], sd = new Uint8Array(base.length); for (const e of edges) { sd[e.p - n0] = e.s; sd[e.q - n0] = e.s; }
      const mix = (A, v, c) => A.getComponent(v.a, c) * (1 - v.t) + A.getComponent(v.b, c) * v.t;
      base.forEach((v, j) => { const S = sides[sd[j]], h = S.hip.p, k = S.knee.p, ax = (y) => { const u = (y - k.y) / (h.y - k.y); return [k.x + (h.x - k.x) * u, k.z + (h.z - k.z) * u]; }, y0 = mix(P, v, 1), c0 = ax(y0), reach = Math.min(1, Math.max(0.2, (h.y - 0.03 - y0) / 0.15)); ring.push(n0 + verts.length);
        let G = [0, 0], w = 0; const u0 = U ? [mix(U, v, 0), mix(U, v, 1)] : [0, 0]; for (const e of edges) if (e.grad && e.s === sd[j] && Math.hypot(e.uv[0] - u0[0], e.uv[1] - u0[1]) < 0.06) { G[0] += e.grad[0] * e.ar; G[1] += e.grad[1] * e.ar; w += e.ar; } if (w) G = [G[0] / w, G[1] / w];
        for (const [up, f, th] of RINGS) { const y1 = y0 + up * reach, c1 = ax(y1); verts.push({ a: v.a, b: v.b, t: v.t, pos: [c1[0] + (mix(P, v, 0) - c0[0]) * f, y1, c1[1] + (mix(P, v, 2) - c0[1]) * f], uv: [u0[0] + G[0] * up * reach, u0[1] + G[1] * up * reach], th, bone: S.hip.i, up: true }); } });
      for (const { p, q } of edges) { let a = p, b = q; for (let k = 0; k < RINGS.length; k++) { const a1 = ring[p - n0] + k, b1 = ring[q - n0] + k; keep.push(a, b1, b, a, a1, b1); a = a1; b = b1; } }
      const q = !SW.normalized ? 0 : (SW.isInterleavedBufferAttribute ? SW.data.array : SW.array).BYTES_PER_ELEMENT === 1 ? 255 : 65535;   /* (weights in the file's own steps, the largest taking exactly the rest: two halves both rounded up came to 1.004, and 2.4 km from the world's origin, where the game's trains are, that threw the point 9 m) */
      const wts = verts.map((v) => { const M = new Map(), add = (i, f) => { for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c) * f; if (w > 0) { const b = SI.getComponent(i, c); M.set(b, (M.get(b) || 0) + w); } } }, f = 1 - (v.th || 0); add(v.a, (1 - v.t) * f); add(v.b, v.t * f); if (v.th) M.set(v.bone, (M.get(v.bone) || 0) + v.th);
        const L = [...M].sort((x, y) => y[1] - x[1]).slice(0, 4), tot = L.reduce((x, y) => x + y[1], 0); while (L.length < 4) L.push([L[0][0], 0]); let rest = 0; for (let c = 1; c < 4; c++) { L[c][1] = q ? Math.round(L[c][1] / tot * q) / q : L[c][1] / tot; rest += L[c][1]; } L[0][1] = 1 - rest; return L; });
      const grow = (A, fill) => { const it = A.itemSize, src = A.isInterleavedBufferAttribute ? A.data.array : A.array, stride = A.isInterleavedBufferAttribute ? A.data.stride : it, off = A.isInterleavedBufferAttribute ? A.offset : 0, arr = new src.constructor((n0 + verts.length) * it);
        for (let i = 0; i < n0; i++) for (let c = 0; c < it; c++) arr[i * it + c] = src[i * stride + off + c]; const B = new T.BufferAttribute(arr, it, A.normalized); verts.forEach((v, j) => { for (let c = 0; c < it; c++) B.setComponent(n0 + j, c, fill ? fill(v, c, j) : mix(A, v, c)); }); return B; };
      const next = {}; for (const nm of Object.keys(g.attributes)) { const A = g.attributes[nm]; next[nm] = grow(A, nm === 'position' ? (v, c) => (v.pos ? v.pos[c] : mix(A, v, c)) : nm === 'uv' ? (v, c) => (v.uv ? v.uv[c] : mix(A, v, c)) : nm === 'skinIndex' ? (v, c, j) => wts[j][c][0] : nm === 'skinWeight' ? (v, c, j) => wts[j][c][1] : null); }
      for (const nm of Object.keys(g.morphAttributes)) g.morphAttributes[nm] = g.morphAttributes[nm].map((A) => grow(A, g.morphTargetsRelative ? () => 0 : null));
      for (const nm of Object.keys(next)) g.setAttribute(nm, next[nm]);
      g.setIndex(new T.BufferAttribute(new Uint32Array(keep), 1)); });
    return done;
  }
  /** Full-length trousers: each ankle cuff is carried a few cm down into the shoe. The decimated cuff is a ragged loop and the ankle skin showed between it
   *  and the shoe as jagged skin-coloured teeth (people review 1: 'ragged hems'). Returns the number of cuffs extended. */
  _extendCuffs(root, drop = 0.045) {
    let n = 0, cuffLo = 1e9;
    root.traverse((o) => {
      if (!o.isSkinnedMesh || !o.material || !/^cloth_/i.test(o.material.name || '') || /shoe|boot|sock|hose|sweater|jacket|camisole|shirt|belt|sneaker|flats/i.test(o.material.name)) return;
      const g = o.geometry; if (g.userData.cuffExt != null) { n += g.userData.cuffExt; return; } g.userData.cuffExt = 0;
      const P = g.attributes.position, idx = g.index; if (!idx) return;
      let lo = 1e9, hi = -1e9; for (let i = 0; i < P.count; i++) { const y = P.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (lo > 0.2 || hi < 0.7) return;   // not trousers that reach the ankle
      const key = (i) => Math.round(P.getX(i) * 2e3) + ',' + Math.round(P.getY(i) * 2e3) + ',' + Math.round(P.getZ(i) * 2e3);
      const canon = new Map(), cid = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { const k = key(i); let c = canon.get(k); if (c == null) { c = i; canon.set(k, c); } cid[i] = c; }
      const ec = new Map(), dir = new Map();
      for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) { const oa = idx.getX(t + e), ob = idx.getX(t + (e + 1) % 3), a = cid[oa], b = cid[ob]; if (a === b) continue; const k = a < b ? a + '_' + b : b + '_' + a; ec.set(k, (ec.get(k) || 0) + 1); dir.set(k, [a, b, oa, ob]); }
      const adj = new Map(), edges = []; for (const [k, c] of ec) if (c === 1) { const [a, b, oa, ob] = dir.get(k); edges.push([a, b, oa, ob]); (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
      const seen = new Set(); for (const v of adj.keys()) { if (seen.has(v)) continue; const comp = [], st = [v]; seen.add(v); while (st.length) { const u = st.pop(); comp.push(u); for (const w of adj.get(u)) if (!seen.has(w)) { seen.add(w); st.push(w); } }
        let y = 0; for (const u of comp) y += P.getY(u); y /= comp.length;
        if (comp.length >= 6 && y < lo + 0.06) { this._extrudeLoop(g, new Set(comp), edges, drop, 0.025); g.userData.cuffExt++; }
      }
      n += g.userData.cuffExt; cuffLo = Math.min(cuffLo, lo);
    });
    // ...and a shoe's collar, wholly inside a trouser leg that comes down over the shoe, is dropped: a decimated collar pokes through the cuff as ragged teeth
    // (tall boots - a shaft above 25 cm - are the other way round: the trouser leg is tucked in, and what of it lies inside the shaft is dropped instead:
    //  review 2 saw adult_heel_boots' jeans come through the boot at the shin)
    // (garments only: a skin is named after its person, and adult_heel_boots' whole body was taken for a boot 1.7 m high, so everything she wore was dropped)
    const shoes = []; root.traverse((o) => { if (o.isSkinnedMesh && o.material && /^cloth_/i.test(o.material.name || '') && /shoe|boot|sneaker|flats/i.test(o.material.name || '')) { const P = o.geometry.attributes.position; let hi = -1e9; for (let i = 0; i < P.count; i++) hi = Math.max(hi, P.getY(i)); shoes.push([o, hi]); } });
    const boot = shoes.reduce((m, [, hi]) => Math.max(m, hi), 0);
    if (boot > 0.25) { root.traverse((o) => {
      if (!o.isSkinnedMesh || !o.material || !/^cloth_/i.test(o.material.name || '') || /shoe|boot|sneaker|flats|sock|hose/i.test(o.material.name)) return;
      const g = o.geometry, idx = g.index, P = g.attributes.position; if (!idx || g.userData.inBoot != null) return;
      const lim = boot - 0.035, keep = []; for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(P.getY(a) < lim && P.getY(b) < lim && P.getY(c) < lim)) keep.push(a, b, c); }
      g.userData.inBoot = (idx.count - keep.length) / 3; if (keep.length < idx.count) g.setIndex(new this.THREE.BufferAttribute(new Uint32Array(keep), 1));
      // a kept triangle with a corner still down in the shaft is lifted on to the line, so the leg ends in a level hem inside the top of the boot (review 7: adult_lusekofta's
      // flared hems hung over the boots in long jagged shards, the low corners swinging with the foot)
      let lifted = 0; for (const i of new Set(keep)) if (P.getY(i) < lim) { P.setY(i, lim); lifted++; }
      if (lifted) { P.needsUpdate = true; if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true; }
    }); return n; }
    if (cuffLo < 0.09) for (const [o] of shoes) {
      const g = o.geometry, idx = g.index, P = g.attributes.position; if (!idx || g.userData.underCuff != null) continue;
      const lim = cuffLo + 0.025, keep = []; for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); const ya = P.getY(a), yb = P.getY(b), yc = P.getY(c); if ((ya + yb + yc) / 3 <= lim && Math.max(ya, yb, yc) <= lim + 0.025) keep.push(a, b, c); }   // (a sliver with one low corner reaching up the leg goes too)
      g.userData.underCuff = (idx.count - keep.length) / 3; if (keep.length < idx.count) g.setIndex(new this.THREE.BufferAttribute(new Uint32Array(keep), 1));
    }
    return n;
  }
  /** The jackets of the piper and the Highland dancer lost their forearms to the same cut (_sleeveTubes), and the tube put in their place stood out over the elbow in a ledge and lay in lumps along the forearm
   *  ("the piper's sleeves are faceted and one is broken" - both reviews r139). The man in the tie suit wears the same garment, whole: his sleeves are carried over. Each point goes from his arm's bones to the wearer's,
   *  as wide as the wearer's own sleeve is, then, wherever what is left of that sleeve has the same point of the picture, onto it; the rest follows its neighbours. Returns the sleeves given, 0 if there is no such jacket */
  _wholeSleeves(root) {
    const T = this.THREE, RE = /Suit-tie-Jacket/i, find = (n) => { let j = null; if (n) n.traverse((q) => { if (q.isSkinnedMesh && q.geometry.index && RE.test((q.material && q.material.name) || '')) j = q; }); return j; };
    const m = find(root), dc = this.chars.find((c) => c.id === 'adult_tie_suit'), D = dc && find(dc.node); if (!m || !D || D === m || m.geometry === D.geometry) return 0;
    const g = m.geometry, dg = D.geometry; if (g.userData.whole != null) { if (g.userData.whole) g.userData.sleeveTube = g.userData.whole; return g.userData.whole; } g.userData.whole = 0;
    const names = (q) => q.skeleton.bones.map((b) => b.name.replace(/_\d+$/, '')), nm = names(m), dn = names(D), jp = (q, L, k) => new T.Vector3().setFromMatrixPosition(q.skeleton.boneInverses[L.indexOf(k)].clone().invert()).applyMatrix4(q.bindMatrixInverse);
    const P = g.attributes.position, U = g.attributes.uv, I = g.index, Q = dg.attributes.position, V = dg.attributes.uv, N = dg.attributes.normal, J = dg.index; if (!U || !V || !N) return 0;
    const armOf = (q, L, sd) => { const hit = L.map((k) => (k.endsWith('_' + sd) && /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(k) ? (/^upper/.test(k) ? 1 : 2) : 0)), SI = q.geometry.attributes.skinIndex, SW = q.geometry.attributes.skinWeight, n = SI.count, up = new Float32Array(n), lo = new Float32Array(n); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const h = hit[SI.getComponent(i, c)], w = SW.getComponent(i, c); if (h === 1) up[i] += w; else if (h === 2) lo[i] += w; } return { up, lo }; };
    const map = dn.map((k) => Math.max(0, nm.indexOf(k))), out = [], dropT = new Uint8Array(I.count / 3), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), z = new T.Vector3(0, 0, 1);
    for (const sd of ['l', 'r']) {
      if (['upperarm_', 'lowerarm_', 'hand_'].some((k) => nm.indexOf(k + sd) < 0 || dn.indexOf(k + sd) < 0)) continue;
      const seg = (q, L) => { const S = jp(q, L, 'upperarm_' + sd), E = jp(q, L, 'lowerarm_' + sd), H = jp(q, L, 'hand_' + sd); return [[S, E], [E, H]].map(([o, e]) => { const d = e.clone().sub(o), len = d.length(); d.normalize(); const x = z.clone().cross(d).normalize(); return { o, d, len, x, y: d.clone().cross(x) }; }); };
      const sT = seg(m, nm), sD = seg(D, dn), wT = armOf(m, nm, sd), wD = armOf(D, dn, sd), along = (F, G, i) => v.fromBufferAttribute(G, i).sub(F.o).dot(F.d) / F.len, off = (F, G, i) => { v.fromBufferAttribute(G, i).sub(F.o); return v.addScaledVector(F.d, -v.dot(F.d)).length(); };
      const girth = (F, G, w) => { const L = []; for (let i = 0; i < G.count; i++) if (w.up[i] > 0.6) { const t = along(F[0], G, i); if (t > 0.35 && t < 0.8) L.push(off(F[0], G, i)); } L.sort((p, q) => p - q); return L.length ? L[Math.floor(L.length / 2)] : 0; }, gT = girth(sT, P, wT), gD = girth(sD, Q, wD); if (!gT || !gD) continue; const k = Math.min(1.2, Math.max(0.75, gT / gD));
      const ids = [], at = new Int32Array(Q.count).fill(-1), tri = []; for (let t = 0; t < J.count; t += 3) { const f = [J.getX(t), J.getX(t + 1), J.getX(t + 2)]; if (f.every((i) => wD.up[i] + wD.lo[i] > 0.5) && f.some((i) => wD.lo[i] > 0.4 || along(sD[0], Q, i) > 0.3)) { for (const i of f) if (at[i] < 0) { at[i] = ids.length; ids.push(i); } tri.push(f.map((i) => at[i])); } }
      if (tri.length < 60) continue;
      const pos = ids.map((i) => { const u = wD.lo[i] / Math.max(1e-6, wD.lo[i] + wD.up[i]); const go = (e) => { const F = sD[e], G = sT[e]; v.fromBufferAttribute(Q, i).sub(F.o); return new T.Vector3().copy(G.o).addScaledVector(G.d, v.dot(F.d) * G.len / F.len).addScaledVector(G.x, v.dot(F.x) * k).addScaledVector(G.y, v.dot(F.y) * k); }; return go(0).multiplyScalar(1 - u).add(go(1).multiplyScalar(u)); });
      const nor = ids.map((i) => { const u = wD.lo[i] / Math.max(1e-6, wD.lo[i] + wD.up[i]), go = (e) => { const F = sD[e], G = sT[e]; v.fromBufferAttribute(N, i); return new T.Vector3().addScaledVector(G.d, v.dot(F.d)).addScaledVector(G.x, v.dot(F.x)).addScaledVector(G.y, v.dot(F.y)); }; return go(0).multiplyScalar(1 - u).add(go(1).multiplyScalar(u)).normalize(); });
      /* where the old sleeve has the same point of the picture: off its upper arm, which the cut left whole */
      const old = []; for (let t = 0; t < I.count; t += 3) { const f = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (f.every((i) => wT.up[i] > 0.35 && wT.lo[i] < 0.3)) old.push(f); if (f.every((i) => wT.up[i] + wT.lo[i] > 0.5 && (wT.lo[i] > 0.4 || along(sT[0], P, i) > 0.42))) dropT[t / 3] = 1; }
      const fix = ids.map((i, q) => { if (wD.lo[i] > 0.35) return null; const x = V.getX(i), y = V.getY(i); for (const [e, f, h] of old) { const ex = U.getX(e), ey = U.getY(e), fx = U.getX(f), fy = U.getY(f), hx = U.getX(h), hy = U.getY(h), den = (fy - hy) * (ex - hx) + (hx - fx) * (ey - hy); if (Math.abs(den) < 1e-9) continue; const p = ((fy - hy) * (x - hx) + (hx - fx) * (y - hy)) / den, r = ((hy - ey) * (x - hx) + (ex - hx) * (y - hy)) / den, s = 1 - p - r; if (p < -0.01 || r < -0.01 || s < -0.01) continue;
        v.fromBufferAttribute(P, e).multiplyScalar(p).add(a.fromBufferAttribute(P, f).multiplyScalar(r)).add(b.fromBufferAttribute(P, h).multiplyScalar(s)).sub(pos[q]); return v.length() < 0.06 ? v.clone() : null; } return null; });
      const got = fix.map((f, q) => (f ? q : -1)).filter((q) => q >= 0), move = pos.map((p, q) => { if (fix[q]) return fix[q]; const s = new T.Vector3(); let w = 0; for (const e of got) { const d2 = p.distanceToSquared(pos[e]), c = 1 / (d2 + 1e-5) ** 2; s.addScaledVector(fix[e], c); w += c; } const t = pos[q].clone().sub(sT[0].o).dot(sT[0].d) / sT[0].len, fade = Math.min(1, Math.max(0, (1.15 - t) / 0.5)); return w ? s.multiplyScalar(fade * fade * (3 - 2 * fade) / w) : s; });
      pos.forEach((p, q) => p.add(move[q]).addScaledVector(nor[q], 0.0008)); out.push({ ids, pos, nor, tri, snapped: got.length });
    }
    if (!out.length) return 0; const n0 = P.count, n1 = n0 + out.reduce((n, o) => n + o.ids.length, 0), A = {}; for (const key of Object.keys(g.attributes)) { const q = g.attributes[key], B = new T.BufferAttribute(new q.array.constructor(n1 * q.itemSize), q.itemSize, q.normalized); for (let i = 0; i < n0; i++) for (let c = 0; c < q.itemSize; c++) B.setComponent(i, c, q.getComponent(i, c)); A[key] = B; }
    const keep = []; for (let t = 0; t < I.count; t += 3) if (!dropT[t / 3]) keep.push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); let o = n0;
    for (const S of out) { S.ids.forEach((i, q) => { const w = o + q; for (const key of Object.keys(A)) { const src = dg.attributes[key], B = A[key]; if (key === 'position') B.setXYZ(w, S.pos[q].x, S.pos[q].y, S.pos[q].z); else if (key === 'normal') B.setXYZ(w, S.nor[q].x, S.nor[q].y, S.nor[q].z); else if (key === 'skinIndex') for (let c = 0; c < 4; c++) B.setComponent(w, c, map[src.getComponent(i, c)]); else if (src && src.itemSize === B.itemSize) for (let c = 0; c < B.itemSize; c++) B.setComponent(w, c, src.getComponent(i, c)); } }); for (const f of S.tri) keep.push(o + f[0], o + f[1], o + f[2]); o += S.ids.length; }
    for (const key of Object.keys(A)) g.setAttribute(key, A[key]); g.setIndex(new T.BufferAttribute(new Uint32Array(keep), 1)); g.clearGroups(); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.snapped = out.map((q) => q.snapped + '/' + q.ids.length); return g.userData.whole = g.userData.sleeveTube = out.length;
  }
  /** The kilted children's sweaters were cut off above the kilt at export (tools/assets_people_mpfb.py cut_below: every vertex below the cut within a hand's breadth
   *  of the centre line) - and a child's hanging forearms are inside that band, so the inner half of each forearm sleeve went with it, and the skin under it was
   *  already gone: from the front the sleeve stopped at the elbow in a clean hem and a strip of it ran on to the wrist round nothing (review 71). A forearm sleeve
   *  missing more than a quarter of its way round is rebuilt here as a tube along the forearm, its radius taken from what is left of it, each vertex weighted
   *  (and its other attributes) as the nearest vertex of the old sleeve; the old strip goes. Once per shared geometry. Returns the sleeves rebuilt. */
  _sleeveTubes(root) {
    const T = this.THREE; let done = 0;
    root.traverse((m) => {
      if (!m.isSkinnedMesh || !m.geometry.index || !/sweater|Suit-tie-Jacket/i.test((m.material && m.material.name) || '')) return;   /* (the pipers' jackets lost the same strip) */
      const g = m.geometry; if (g.userData.sleeveTube != null) { done += g.userData.sleeveTube; return; } g.userData.sleeveTube = 0;
      const B = m.skeleton.bones, nm = B.map((b) => b.name.replace(/_\d+$/, '')), P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
      const jp = (i) => new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()).applyMatrix4(m.bindMatrixInverse);
      const dom = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { let bw = -1; for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > bw) { bw = w; dom[i] = SI.getComponent(i, k); } } }
      const add = [], drop = new Uint8Array(P.count), v = new T.Vector3(), bend = (t) => { const x = Math.min(1, Math.max(0, (t + 0.24) / 0.5)); return x * x * (3 - 2 * x); };
      for (const sd of ['l', 'r']) {
        const iu = nm.indexOf('upperarm_' + sd), il = nm.indexOf('lowerarm_' + sd), ih = nm.indexOf('hand_' + sd); if (iu < 0 || il < 0 || ih < 0) continue;
        const fore = (b) => nm[b].endsWith('_' + sd) && /^(lowerarm|hand|thumb|index|middle|ring|pinky)/.test(nm[b]);
        const E = jp(il), W = jp(ih), d = W.clone().sub(E), len = d.length(); d.normalize();
        const a1 = new T.Vector3(0, 0, 1).cross(d).normalize(), a2 = d.clone().cross(a1);
        const F = []; for (let i = 0; i < P.count; i++) if (fore(dom[i])) F.push(i);
        if (F.length < 12) continue;
        const ang = [], bins = [[], [], [], [], [], [], [], []], prof = new Float32Array(8), polar = (i) => { v.fromBufferAttribute(P, i).sub(E); const t = v.dot(d) / len; v.addScaledVector(d, -t * len); return [t, v.length(), Math.atan2(v.dot(a2), v.dot(a1))]; };
        for (const i of F) { const [t, r, a] = polar(i); if (t > 0.35) ang.push(a); bins[Math.min(7, Math.max(0, Math.floor(t * 8)))].push(r); }
        bins.forEach((L, b) => { if (L.length) { L.sort((x, y) => x - y); prof[b] = L[Math.floor(L.length / 2)]; } });   // (the median: the remnant's flared edges overstate it)
        if (ang.length < 6) continue; ang.sort((x, y) => x - y); let gap = ang[0] + 2 * Math.PI - ang[ang.length - 1]; for (let k = 1; k < ang.length; k++) gap = Math.max(gap, ang[k] - ang[k - 1]);
        if (gap < Math.PI / 2) continue;   // (a whole sleeve: measured below the top third, where the cut ran)
        const near = []; for (let i = 0; i < P.count; i++) if (dom[i] === iu) { const [t, r] = polar(i); if (t > -0.25 && t < 0.02) near.push(r); }
        near.sort((x, y) => x - y); const rTop = near.length ? near[Math.floor(near.length * 0.5)] : prof[0];
        // the sleeve is oval, not round: its width round the arm near the elbow, in 12 sectors, as a factor on the radius (review 72: a round tube came out through its back)
        const sec = Array.from({ length: 12 }, () => []); for (let i = 0; i < P.count; i++) if (dom[i] === iu) { const [t, r, a] = polar(i); if (t > -0.3 && t < 0.02) sec[((Math.floor((a + Math.PI) / (2 * Math.PI) * 12) % 12) + 12) % 12].push(r); }
        const sf = sec.map((L) => { if (!L.length) return 0; L.sort((x, y) => x - y); return L[Math.floor(L.length / 2)] / Math.max(1e-6, rTop); });
        for (let k = 0; k < 12; k++) if (!sf[k]) { let j = 1; while (j < 6 && !sf[(k + j) % 12] && !sf[(k + 12 - j) % 12]) j++; sf[k] = sf[(k + j) % 12] || sf[(k + 12 - j) % 12] || 1; }
        const shape = (a) => { const x = ((a + Math.PI) / (2 * Math.PI) * 12 - 0.5 + 24) % 12, k = Math.floor(x), f = x - k; return Math.min(1.25, Math.max(0.75, sf[k] * (1 - f) + sf[(k + 1) % 12] * f)); };
        for (let b = 1; b < 8; b++) if (!prof[b]) prof[b] = prof[b - 1]; if (!prof[0]) prof[0] = rTop;
        const jkt = /jacket/i.test(m.material.name), rw = Math.min(prof[6], prof[7], rTop * 0.78), r0 = Math.min(rTop * (jkt ? 0.86 : 0.96), prof[0] * 1.12), pr = (t) => jkt ? r0 + (rw - r0) * Math.max(0, Math.min(1, t)) /* (a tailored sleeve: one straight taper to the cuff) */ : Math.min(r0, prof[Math.min(7, Math.max(0, Math.floor(t * 8)))] * 1.02);   // (never wider than at the elbow)
        const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), rH = r0;   // (the tube stays inside; the old sleeve is drawn in to just over it, below)
        const rad = (t) => (t <= -0.06 ? r0 : t <= 0.02 ? r0 + (rH - r0) * sm((t + 0.06) / 0.08) : rH + (pr(t) - rH) * sm((t - 0.02) / 0.4));   // (inside the upper sleeve, out to its hem's own width where it emerges, then tapering)   // (just inside the upper sleeve at the joint, tapering to the forearm: review 72 saw a step and flare)
        // the tube's texture: the intact upper sleeve's own, mirrored down the forearm (review 72: a flat patch round the remnant's mean UV, with the island's orange padding at the inner elbow)
        const U = g.attributes.uv, smp = []; if (U) for (let i = 0; i < P.count; i++) if (dom[i] === iu) { const [t, , a] = polar(i); if (t > -0.75 && t < -0.03) smp.push([t, a, U.getX(i), U.getY(i)]); }
        const src = []; for (let i = 0; i < P.count; i++) if (fore(dom[i]) || dom[i] === iu) src.push(i);
        /* the tube starts well up the upper arm and lies just outside the old sleeve, which is cut off short of the elbow, and the two bend by one rule (bend): the old sleeve's cut edge stood out round a bent
         * elbow in flaps and ledges ("the sleeves fold into hard tubes", reviews 73, r137). Over the elbow the tube runs along the upper arm's own line, at the old sleeve's own width all round */
        const up = jp(iu).sub(E).normalize(), upr = (i) => { v.fromBufferAttribute(P, i).sub(E); const t = v.dot(up) / len; v.addScaledVector(up, -t * len); return [-t, v.length(), Math.atan2(v.dot(a2), v.dot(a1))]; };
        const BANDS = [-0.35, -0.2, -0.05], wide = BANDS.map((c) => { const L = Array.from({ length: 12 }, () => []); for (let i = 0; i < P.count; i++) if (dom[i] === iu) { const [t, r, a] = upr(i); if (Math.abs(t - c) < 0.11) L[((Math.floor((a + Math.PI) / (2 * Math.PI) * 12) % 12) + 12) % 12].push(r); } const R = L.map((q) => (q.length ? Math.max(...q) : 0));
          for (let k = 0; k < 12; k++) if (!L[k].length) { let p = 1; while (p < 6 && !L[(k + p) % 12].length && !L[(k + 12 - p) % 12].length) p++; const x = R[(k + p) % 12], y = R[(k + 12 - p) % 12]; R[k] = L[(k + p) % 12].length && L[(k + 12 - p) % 12].length ? (x + y) / 2 : x || y || rTop; } return R; });
        const over = (t, a) => { const x = ((a + Math.PI) / (2 * Math.PI) * 12 - 0.5 + 24) % 12, k = Math.floor(x), f = x - k, at = (R) => R[k] * (1 - f) + R[(k + 1) % 12] * f, b = Math.min(1.999, Math.max(0, (t + 0.35) / 0.15)), q = Math.floor(b); return at(wide[q]) * (1 - b + q) + at(wide[q + 1]) * (b - q); };
        /* what of the old sleeve lies past END is slid back up the arm to it, just inside the tube, not cut: a jacket's faces are so long that cutting them opened the upper arm */
        const END = -0.14; for (let i = 0; i < P.count; i++) { if (dom[i] !== iu && !fore(dom[i])) continue; let [t, r, a] = upr(i); if (fore(dom[i]) && t < END) t = 0; if (t <= -0.36) continue;
          if (t > END) { drop[i] = 1; const k = Math.min(r, over(END, a) * 0.96); v.copy(E).addScaledVector(up, -END * len).addScaledVector(a1, Math.cos(a) * k).addScaledVector(a2, Math.sin(a) * k); P.setXYZ(i, v.x, v.y, v.z); t = END; }
          const w = bend(t); for (let c = 0; c < 4; c++) { SI.setComponent(i, c, c ? (c === 1 ? il : 0) : iu); SW.setComponent(i, c, c ? (c === 1 ? w : 0) : 1 - w); } }
        add.push({ E, d, len, a1, a2, rad, shape, src, smp, il, iu, up, over, jkt }); g.userData.sleeveTube++;
      }
      if (!add.length) return;
      const idx = g.index, keep = []; for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(drop[a] && drop[b] && drop[c])) keep.push(a, b, c); }
      const AT = [-0.36, -0.31, -0.22, -0.13, -0.05, 0.03, 0.12, 0.22, 0.36, 0.5, 0.65, 0.82, 1], RINGS = AT.length, SEG = 13, per = RINGS * (SEG + 1), n0 = P.count, n1 = n0 + per * add.length;
      const A = {}; for (const k of Object.keys(g.attributes)) { const at = g.attributes[k], arr = new at.array.constructor(n1 * at.itemSize); arr.set(at.array); A[k] = new T.BufferAttribute(arr, at.itemSize, at.normalized); }
      let o = n0; const q = new T.Vector3(), nrm = new T.Vector3();
      const dA = (a, b) => { const x = Math.abs(a - b) % (2 * Math.PI); return Math.min(x, 2 * Math.PI - x); };
      const pick = (S, tp, th, near) => { let bi = -1, bd = 1e9; for (let k = 0; k < S.smp.length; k++) { const c = S.smp[k], an = dA(c[1], th); if (near && an > 0.8) continue; const dd = (c[0] - tp) * (c[0] - tp) + 0.09 * an * an + (near ? 4 * ((c[2] - near[0]) ** 2 + (c[3] - near[1]) ** 2) : 0); if (dd < bd) { bd = dd; bi = k; } } return bi < 0 ? null : [S.smp[bi][2], S.smp[bi][3]]; };
      for (const S of add) {
        const base = o;
        // the tube's seam goes where the sleeve's UV island has its own: the widest UV jump between neighbouring angles
        let th0 = 0; if (S.smp.length > 8) { let jb = -1; for (let s = 0; s < 24; s++) { const p0 = pick(S, -0.2, 2 * Math.PI * s / 24), p1 = pick(S, -0.2, 2 * Math.PI * (s + 1) / 24), j = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]); if (j > jb) { jb = j; th0 = 2 * Math.PI * (s + 0.5) / 24; } }
        }
        /* the forearm's picture is the sleeve that was drawn for it, cables, ribbed cuff and all, below where the cut mesh stops (it was a small patch of the upper sleeve, blown up: a smooth tube). A jacket's
         * sleeve is one panel, down the picture; a jumper's is two halves, front and back, running out to the sides, and the tube has a seam at each edge of them. col(s): angle; uv(s, t) */
        const wr = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), line = (L, k) => { let n = 0, x = 0, y = 0, xx = 0, xy = 0; for (const c of L) { n++; x += c[0]; y += c[k]; xx += c[0] * c[0]; xy += c[0] * c[k]; } const D = n * xx - x * x, b = Math.abs(D) > 1e-9 ? (n * xy - x * y) / D : 0; return [(y - b * x) / Math.max(1, n), b]; };
        const rise = (L, a0, k) => { let mw = 0, mk = 0, c = 0; for (const q of L) { mw += wr(q[1] - a0) / L.length; mk += q[k] / L.length; } for (const q of L) c += (wr(q[1] - a0) - mw) * (q[k] - mk); return c >= 0; }, mix = (a, b, x) => a + (b - a) * x, near0 = S.smp.filter((c) => c[0] > -0.45);
        let col = (k) => th0 + 2 * Math.PI * k / SEG, uvAt = null, split = -1;
        if (S.jkt && near0.length > 6) { const [v0, dv] = line(near0, 3), hi = v0 < 0.5, u = hi ? [0.322, 0.522] : [0.51, 0.71], vc = hi ? 0.447 : 0.868, fw = rise(near0.filter((c) => { const w = wr(c[1] - th0); return w > 0.3 && w < 2 * Math.PI - 0.3; }), th0, 2);
          uvAt = (k, t) => [mix(u[fw ? 0 : 1], u[fw ? 1 : 0], k / SEG), t < 0 ? v0 + dv * t : mix(v0, vc, t)]; }
        else if (near0.length > 6) { const F2 = near0.filter((c) => c[3] < 0.5), B2 = near0.filter((c) => c[3] >= 0.5);
          if (F2.length > 3 && B2.length > 3) { let sx = 0, sy = 0; for (const c of F2) { sx += Math.cos(c[1]); sy += Math.sin(c[1]); } const m0 = Math.atan2(sy, sx), dv = (a) => Math.atan2(Math.sin(a - m0), Math.cos(a - m0)); let lo = 0, hi = 0; for (const c of F2) { lo = Math.min(lo, dv(c[1])); hi = Math.max(hi, dv(c[1])); }
            lo = Math.max(-2, Math.min(-1.1, lo)); hi = Math.min(2, Math.max(1.1, hi)); split = (SEG - 1) / 2; const a0 = m0 + lo, a1 = m0 + hi, n = split; col = (k) => k <= n ? a0 + (a1 - a0) * k / n : a1 + (2 * Math.PI - (a1 - a0)) * (k - n - 1) / n;
            const side = [F2, B2].map((L, q) => { const [u0, du] = line(L, 2), out = u0 > 0.5; return { u0, du, uc: q ? (out ? 0.949 : 0.051) : (out ? 0.973 : 0.027), e: q ? [0.569, 0.655] : [0.064, 0.178], c: q ? [0.575, 0.629] : [0.108, 0.157], fw: rise(L, q ? a1 - 0.6 : a0 - 0.6, 3) }; });
            uvAt = (k, t) => { const q = k <= n ? 0 : 1, S2 = side[q], x = (q ? k - n - 1 : k) / n, f = S2.fw ? x : 1 - x, y = Math.max(0, t); return [t < 0 ? S2.u0 + S2.du * t : mix(S2.u0, S2.uc, t), mix(mix(S2.e[0], S2.c[0], y), mix(S2.e[1], S2.c[1], y), f)]; }; } }

        for (let r = 0; r < RINGS; r++) {
          const t = AT[r], x0 = Math.min(1, Math.max(0, t / 0.3)), on = x0 * x0 * (3 - 2 * x0);
          for (let s = 0; s <= SEG; s++) {
            const th = col(s); nrm.copy(S.a1).multiplyScalar(Math.cos(th)).addScaledVector(S.a2, Math.sin(th));
            q.copy(S.E).addScaledVector(t < 0 ? S.up : S.d, Math.abs(t) * S.len).addScaledVector(nrm, on >= 1 ? S.rad(t) * S.shape(th) : S.over(t, th) * (r ? 1.02 : 0.9) * (1 - on) + S.rad(t) * S.shape(th) * on);   /* (the top ring dives under the old sleeve) */
            let best = S.src[0], bd = 1e9; for (const i of S.src) { const dd = v.fromBufferAttribute(P, i).distanceToSquared(q); if (dd < bd) { bd = dd; best = i; } }
            for (const k of Object.keys(A)) { const at = g.attributes[k], sz = at.itemSize; for (let c = 0; c < sz; c++) A[k].array[o * sz + c] = at.array[best * sz + c]; }
            A.position.setXYZ(o, q.x, q.y, q.z); if (A.normal) A.normal.setXYZ(o, nrm.x, nrm.y, nrm.z);
if (A.skinIndex && A.skinWeight) { const w = bend(t); A.skinIndex.setXYZW(o, S.iu, S.il, 0, 0); A.skinWeight.setXYZW(o, 1 - w, w, 0, 0); }   // (the cuff on the forearm alone: copied from the hand's vertices it followed the hand into a kilt - review 72)
            if (A.uv && uvAt) { const q2 = uvAt(s, t); A.uv.setXY(o, q2[0], q2[1]); }
            o++;
          }
        }
        for (let r = 0; r < RINGS - 1; r++) for (let s = 0; s < SEG; s++) { if (s === split) continue; const a = base + r * (SEG + 1) + s, b = a + SEG + 1; keep.push(a, a + 1, b, a + 1, b + 1, b); }   // (wound outward: the material is two-sided, and a face wound inward is lit as its back)
      }
      for (const k of Object.keys(A)) g.setAttribute(k, A[k]);
      g.setIndex(new T.BufferAttribute(new Uint32Array(keep), 1)); g.clearGroups(); g.computeBoundingSphere(); g.computeBoundingBox();
      done += g.userData.sleeveTube;
    });
    return done;
  }
  _extendHem(root, drop = 0.13) {
    const THREE = this.THREE;
    root.traverse((o) => {
      if (!o.isSkinnedMesh || !o.material || !/sweater|jacket|camisole|shirt-knit/i.test(o.material.name || '')) return;
      const g = o.geometry; if (g.userData.hemExt) return; g.userData.hemExt = true;
      const P = g.attributes.position, idx = g.index; if (!idx) return;
      const key = (i) => Math.round(P.getX(i) * 2e3) + ',' + Math.round(P.getY(i) * 2e3) + ',' + Math.round(P.getZ(i) * 2e3);
      const canon = new Map(), cid = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { const k = key(i); let c = canon.get(k); if (c == null) { c = i; canon.set(k, c); } cid[i] = c; }
      const ec = new Map(), dir = new Map();   // undirected edge use count, and its directed original
      for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) { const oa = idx.getX(t + e), ob = idx.getX(t + (e + 1) % 3), a = cid[oa], b = cid[ob]; if (a === b) continue; const k = a < b ? a + '_' + b : b + '_' + a; ec.set(k, (ec.get(k) || 0) + 1); dir.set(k, [a, b, oa, ob]); }
      const adj = new Map(), edges = []; for (const [k, n] of ec) if (n === 1) { const [a, b, oa, ob] = dir.get(k); edges.push([a, b, oa, ob]); (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
      // connected loops of boundary vertices; the torso hem = the loop that encloses x = 0 (and z centre) with the lowest mean y
      const seen = new Set(), loops = []; for (const v of adj.keys()) { if (seen.has(v)) continue; const comp = [], st = [v]; seen.add(v); while (st.length) { const u = st.pop(); comp.push(u); for (const w of adj.get(u)) if (!seen.has(w)) { seen.add(w); st.push(w); } } loops.push(comp); }
      let best = null, bestY = 1e9;
      for (const L of loops) { let x0 = 1e9, x1 = -1e9, y = 0; for (const v of L) { x0 = Math.min(x0, P.getX(v)); x1 = Math.max(x1, P.getX(v)); y += P.getY(v); } y /= L.length; if (x0 < -0.05 && x1 > 0.05 && L.length > 8 && y < bestY) { bestY = y; best = new Set(L); } }
      if (!best) return;
      /* an open jacket's hem runs on up its fronts and round the collar as one edge: let down whole, it hung a curtain from the lapels, dark zigzags down both fronts. The hem is the part within 16 cm of its lowest point */
      { let low = Infinity; for (const v of best) low = Math.min(low, P.getY(v)); for (const v of [...best]) if (P.getY(v) > low + 0.16) best.delete(v); }
      this._extrudeLoop(g, best, edges, drop, -1e9, /Knitted_Sweater/i.test(o.material.name) ? (u, v) => [u, v < 0.5 ? 0.462 : 0.97] : /Suit-tie-Jacket/i.test(o.material.name) ? (u, v, d) => (u < 0.31 && v > 0.2 ? [u, v + 0.48 * d] : null) : null, /sweater|jacket/i.test(o.material.name));   /* (the jumpers' pictures go on down to a ribbed welt, front and back, the jacket's to the end of its skirts) */
    });
  }
  /** strength of the skirt-off-the-legs push (1 = on, the default; 0 = off, for before / after comparisons) */
  setLegFit(k) { legFit.k.value = k; }
  /** triangles still joining a hand to a leg anywhere in the character templates (0 once bodyfit's trimWebbing has run), for the tests */
  webbing() { let n = 0; for (const c of this.chars) for (const r of [c.node, c.lodNode]) if (r) r.traverse((m) => { if (m.isSkinnedMesh) n += countWebbing(m); }); return n; }
  /** the arm-fit pieces for the tests and tools/armfit.mjs: rigs, the axes that turn a clip's arms out, the baker, and a probe (armProbe) over a fresh clone */
  armKit() {
    const T = this.THREE;
    return { rigs: this.armRigs, probe: (ch, lod) => armProbe(T, this._clone(ch, lod)), axes: (ch, clip) => armAxes(T, this.armRigs[ch.id], clip), bake: (clip, axes, l, r) => armClip(T, clip, axes, l, r) };
  }
  _clone(ch, lod) { const o = this.SU.clone((lod && ch.lodNode) || !ch.node ? ch.lodNode : ch.node); o.traverse((n) => { if (n.isBone) n.name = this.canon(n.name); }); return o; }
  // ------------------------------------------------------------------ measuring
  /** soles/head/hips of a character in a clip, from the real skinned vertices over the clip. Cached. */
  measure(ch, clip, lod = false) {
    const lo = !!(lod && ch.node && ch.lodNode), key = ch.id + ':' + clip.name + (lo ? ':L' : ''), hit = this.meas.get(key); if (hit) return hit;   // (lod: the far model's own soles - see _yOffset)
    const THREE = this.THREE, obj = this._clone(ch, lo), mixer = new THREE.AnimationMixer(obj); mixer.clipAction(clip).play();
    const sk = []; obj.traverse((o) => { if (o.isSkinnedMesh) sk.push(o); }); const hipsB = sk[0].skeleton.bones.find((b) => /^(pelvis|hips)$/i.test(b.name)) || sk[0].skeleton.bones[0];
    const v = new THREE.Vector3(), h = new THREE.Vector3(), N = 4, keep = []; const feetB = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map((n) => sk[0].skeleton.bones.find((b) => b.name === n)).filter(Boolean), feet = [0, 0], ankles = [0, 0], ankles2 = [[0, 0], [0, 0]]; let minY = 1e9, maxY = -1e9, hx = 0, hy = 0, hz = 0, contact = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    // where each hand closes (the crook of the curled middle finger, as for a bag handle): a rider holding a pole is placed so that this point is on the pole (review 14)
    const bone = (n) => sk[0].skeleton.bones.find((b) => b.name === n), G = { l: [bone('middle_01_l') || bone('hand_l'), bone('middle_02_l')], r: [bone('middle_01_r') || bone('hand_r'), bone('middle_02_r')] }, grip = { l: [0, 0, 0], r: [0, 0, 0] };
    for (let k = 0; k < N; k++) {
      mixer.setTime((k / N) * clip.duration); obj.updateMatrixWorld(true); hipsB.getWorldPosition(h);
      for (const sd of ['l', 'r']) { const [b0, b1] = G[sd]; if (!b0) continue; b0.getWorldPosition(v); if (b1) { const v1 = b1.getWorldPosition(new THREE.Vector3()); v.lerp(v1, 0.5); } grip[sd][0] += v.x / N; grip[sd][1] += v.y / N; grip[sd][2] += v.z / N; }
      let sMin = 1e9; const cv = [];
      for (const m of sk) { m.skeleton.update(); const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); sMin = Math.min(sMin, v.y); maxY = Math.max(maxY, v.y); minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z); cv.push(v.y, v.z); if (k === 0 || k === 2) keep.push(v.x, v.y, v.z); } }
      minY = Math.min(minY, sMin); hx += h.x; hy += h.y; hz += h.z; for (const fb of feetB) { fb.getWorldPosition(v); feet[0] += v.x / (N * feetB.length); feet[1] += v.z / (N * feetB.length); } for (const fb of feetB) { const k = { foot_l: 0, foot_r: 1 }[fb.name]; if (k == null) continue; fb.getWorldPosition(v); ankles2[k][0] += v.x / N; ankles2[k][1] += v.z / N; } for (const fb of feetB.filter((b) => /^foot_/.test(b.name))) { fb.getWorldPosition(v); ankles[0] += v.x / (N * 2); ankles[1] += v.z / (N * 2); }
      // pelvis contact: lowest vertex y near the hips' z (excluding the feet region) = where a seat surface touches
      let c = 1e9; for (let i = 0; i < cv.length; i += 2) if (Math.abs(cv[i + 1] - h.z) < 0.22 && cv[i] > sMin + 0.25 && cv[i] < c) c = cv[i]; contact += c === 1e9 ? h.y - 0.1 : c;
    }
    const r = { minY, maxY, height: maxY - minY, hips: [hx / N, hy / N, hz / N], contact: Math.max(contact / N, hy / N - 0.09), verts: new Float32Array(keep), grip, feet, ankles, ankles2, w: maxX - minX, d: maxZ - minZ, minX, maxX, minZ, maxZ };
    this.meas.set(key, r); return r;
  }
  _clip(ch, cat, rng) { const a = ch.pools[cat]; return a && a.length ? a[Math.floor((rng || this.rng)() * a.length)] : null; }
  /** every vertex of every standing clip this state can use (hand on the rail included) must clear the ceiling profile and the walls at x, with this facing */
  _fitsStandAt(ch, s) {
    if (!s.ceilAt) return true; const cats = s.mode === 'pole' ? ['pole'] : ['idle', 'phone', 'talk', 'fidget'], cs = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    if (ch.metaH != null && ch.metaH > s.ceilAt(s.x) - s.y - 0.05) return false;
    for (const c of cats) for (const clip of ch.pools[c] || []) {
      const m = this.measure(ch, clip), V = m.verts;
      for (let i = 0; i < V.length; i += 3) { const x = s.x + cs * V[i] + sn * V[i + 2], y = s.y - m.minY + V[i + 1]; if (Math.abs(x) > 1.07 || y > s.ceilAt(x) - 0.05) return false; }   // (5 cm: at 3.5 the idle sway put adult_sport_cap's cap to the ceiling at Ibrox, review 69)
    }
    return true;
  }
  /** tallest posture height (m, soles = 0) over the standing clips a state can use (arm-up poses count: a hand on the rail is higher than the head) */
  standHeight(ch, state = 'stand') {
    const key = '_h_' + state; if (ch[key] != null) return ch[key];
    const cats = state === 'pole' ? ['pole'] : ['idle', 'phone', 'talk', 'fidget']; let h = 0;
    for (const c of cats) for (const clip of ch.pools[c] || []) h = Math.max(h, this.measure(ch, clip).height);
    return (ch[key] = h || ch.metaH || 1.7);
  }
  /** a standing rider holding a pole: where to stand, which way to face and in which clip, so that the gripping hand (the higher one) closes on the upright pole at
   *  pole {x, z} (the parent's frame). s = {y, ceilAt}; ok(x, z, yaw) vetoes places (the aisle, the doorways, other riders, bags). null if this character cannot.
   *  (review 14: riders were put anywhere, facing anyway, and every hand in a pole or rail clip held air 0.26-1.08 m from the nearest pole) */
  poleSpot(ch, pole, s, ok, rng = this.rng) {
    const out = [];
    for (const clip of ch.pools.pole || []) {
      const m = this.measure(ch, clip), g = m.grip; if (!g) continue; const h = g.l[1] > g.r[1] ? g.l : g.r, hy = h[1] - m.minY; if (hy < 0.75 || hy > 1.85) continue;   // (the pole runs from the floor to 1.95 m)
      if (/hold_rail/.test(clip.name || '')) continue;   /* (nor the rail clip, which holds a vertical pole at a straight arm's length, 0.56 - 0.69 m out at hip height: seen through a window past the door pillar, the outstretched arm read as a limb poking through the glass - blind review r140) */
      for (let k = 0; k < 24; k++) {
        const px = pole.x + (pole.slant ? pole.slant(hy) : 0);   // (where the pole is at the height of the hand: a door pole leans in above 1.26 m - review 15: the raised hand of the pole clip held air 4-14 cm off it)
        const yaw = k * Math.PI / 12, c = Math.cos(yaw), sn = Math.sin(yaw), x = px - (c * h[0] + sn * h[2]), z = pole.z - (-sn * h[0] + c * h[2]);
        if (ok(x, z, yaw)) out.push({ x, z, yaw, clip, pole, hand: h === g.l ? 0 : 1 });
      }
    }
    while (out.length) { const f = out.splice(Math.floor(rng() * out.length), 1)[0]; if (this._fitsStandAt(ch, { x: f.x, y: s.y, z: f.z, yaw: f.yaw, mode: 'pole', ceilAt: s.ceilAt })) return f; }   // (the ceiling test is the slow one: only on the place drawn)
    return null;
  }
  // ------------------------------------------------------------------ people
  clear() { if (this.people.length) this._recent = new Set(this.people.filter((p) => p.char).map((p) => p.char.id)); for (const p of this.people) this._drop(p); this.people.length = 0; }
  _drop(p) { if (p.counted) { p.counted = false; useChar(p.char.id, -1); } if (p.print != null) { releasePrint(p.print); p.print = null; } if (p.pet) { for (const o of [p.pet.root, p.pet.lead, p.pet.lead2].filter(Boolean)) if (o.parent) o.parent.remove(o); p.pet = null; } if (p.obj) undressTee(p.obj); if (p.obj && p.obj.parent) p.obj.parent.remove(p.obj); if (p.mixer) p.mixer.stopAllAction(); p.obj = p.mixer = null; p.gait = null; p.hold = null; }
  _rollPool() {
    // mix: ~10% children, ~3% staff, ~12% skirts/dresses, ~8% kilts/Highland dress, ~35% shorts and leggings (denim, Lycra, chino), the rest (~32%) trousers and jeans:
    // no garment is on more than half of a crowd (research/people-rubric.md, category 6), though 58 of the 99 people in the file wear trousers
    const r = this.rng(); let pool;
    const skirt = (c) => /skirt|dress|sash|highland_dress/.test(c.outfit), kilt = (c) => /kilt|highland/.test(c.outfit) && !skirt(c);
    if (r < 0.10) pool = this.chars.filter((c) => c.kid); else if (r < 0.13) pool = this.chars.filter((c) => c.staff);
    else if (r < 0.25) pool = this.chars.filter((c) => skirt(c) && !c.kid); else if (r < 0.29) pool = this.chars.filter((c) => kilt(c) && !c.kid);   // (people review 1: at 8% of the roll, with the pipers and the school kilts, tartan was a quarter of every platform)
    else { const bare = (c) => /shorts|leggings/.test(c.outfit); pool = this.chars.filter((c) => !c.kid && !c.staff && !skirt(c) && !kilt(c) && bare(c) === (r < 0.72)); }   // (review 2 counted 58-62% trousers on platforms: shorts and leggings now ~43%, trousers ~28% of the draw - review 38 still found trousers over half a platform in 19 of 20 samples, the riders getting off, who sit, being trousers and shorts)
    return pool.length ? this._madePool(pool) : this.chars;
  }
  /** the pool narrowed to its made people (tools/people_clachan.mjs), for a share of the draws: when they were twelve among a hundred, drawn evenly there were one or two on a platform.
   *  A stream of its own, so a cast without them is drawn exactly as before. Children, staff, kilts and Highland dress have no made people and are never narrowed. */
  _madePool(pool) {
    if (!this.hasMade) return pool; const free = (c) => c.made && !(this.unique && IN_USE.get(c.id)); let m = pool.filter(free);
    if (!m.length && this.madeFirst >= 1) m = this.chars.filter(free);   /* (someone standing before the player on board: whatever the draw said they should wear) */
    return m.length && this.castRng() < this._madeShare() ? m : pool;
  }
  /** madeFirst if it is set (a train's riders: index.js _populateSaloon), else by where the newcomer will be seen from */
  _madeShare() {
    if (this.madeFirst != null) return this.madeFirst; const p = this._pickAt, w = this.walker; if (!p || p.x == null || p.mode === 'go') return MADE_NEAR;
    return w && Math.hypot(p.x - w.x, p.z - w.z) < MADE_REACH ? MADE_NEAR : MADE_FAR;   // (w: the player on foot; none while on board)
  }
  _pick(filter) {   // never the same person twice in a crowd, nor (while the roster allows) twice on screen across crowds: see pickChar
    const own = new Map(); for (const q of this.people) if (q.char) own.set(q.char.id, (own.get(q.char.id) || 0) + 1);
    // nobody who was on the last platform you saw (people review 2: five people stood on all three platforms visited), while the roster allows
    const rec = this._recent, f2 = rec && rec.size ? (c) => !rec.has(c.id) && (!filter || filter(c)) : filter;
    // the mix of what people wear holds round each newcomer, not only on average (review 8: within 15 m shorts were 73 % of one platform, trousers 62-80 % of three
    // others; the rubric allows no garment on more than half)
    // review 10: re-rolling the category still left one garment over half the people near the player in every run (it gave up after four rolls, and counted children
    // apart). Now a group already worn by 45 % of the people within 15 m is left out of the draw while anyone else fits; children count by what they wear.
    const grp = garmentGroup;
    const at = this._pickAt, par = this._pickPar, near = (q) => !at || at.x == null || ((!par || q.parent === par) && Math.hypot(q.x - at.x, q.z - at.z) < 15);   // (in a train: the same car - its riders' x, z are in the car's own frame, and every car's are near (0, 0) - review 14 still counted 55-57 % in one garment in a car)
    const tally = new Map(); let nOwn = 0; for (const q of this.people) if (q.char && q.obj && near(q)) { nOwn++; const g = grp(q.char); tally.set(g, (tally.get(g) || 0) + 1); }
    const full = new Set(); if (nOwn >= 2) for (const [g, n] of tally) if (n + 1 > 0.45 * (nOwn + 1)) full.add(g);
    // and grown-ups of one sex are kept under 58 % of those near by: the skirt, dress and leggings rolls are nearly all women's, and review 62 counted 52 women to 24 men within 60 m
    let nF = 0, nM = 0; for (const q of this.people) if (q.char && q.obj && !q.char.kid && near(q)) { if (q.char.sex === 'f') nF++; else if (q.char.sex === 'm') nM++; }
    const sexFull = nF + nM >= 2 ? (nF + 1 > 0.58 * (nF + nM + 1) ? 'f' : nM + 1 > 0.58 * (nF + nM + 1) ? 'm' : '') : '';
    const okMix = (c) => !full.has(grp(c)) && !(sexFull && !c.kid && c.sex === sexFull), and = (f) => (f ? (c) => okMix(c) && f(c) : okMix);
    let pool = this._rollPool(); for (let k = 0; k < 6 && pool.length && pool.every((c) => full.has(grp(c))); k++) pool = this._rollPool();
    const free = (x) => (x && !(this.unique && IN_USE.get(x.id)) ? x : null), tryF = (f) => free(pickChar(this.chars, pool, f, this.rng, own));   // (an in-use pick is no pick in a unique crowd: try the next)
    /* a draw meant for the made people whose category had none that fitted (their garment or sex already full round here) went to anybody at all, four in five of them from the older set: another
       made person, of whatever category, is tried first (blind reviews r145, r146: every fault named on a near face was the older set's) */
    if (this.hasMade && !pool.some((x) => x.kid || x.staff) && this.castRng() < this._madeShare()) { const mf = (ok) => this.chars.filter((x) => x.made && !IN_USE.get(x.id) && !own.has(x.id) && !(rec && rec.has(x.id)) && ok(x) && (!filter || filter(x))); let mk = mf(okMix); if (!mk.length && this.madeFirst >= 1) mk = mf((x) => x.sex !== sexFull);   /* (right beside the player their clothes may repeat: the rest of the car evens the mix out) */ if (mk.length) return mk[Math.floor(this.castRng() * mk.length)]; }
    const c = ((full.size || sexFull) && ((f2 !== filter && tryF(and(f2))) || tryF(and(filter)))) || (f2 !== filter && tryF(f2)) || pickChar(this.chars, pool, filter, this.rng, own);
    // unique (the game's crowds): nobody is drawn twice while they are anywhere in the page - an empty seat or a thinner platform rather than a twin (review 7: a full train
    // of 75 with 26 on the platform and 12 in the other train is 113 people from a roster of 99, and twins sat in one car)
    // and when nobody left fits but a garment already worn by half of them, the seat or the spot stays empty: the roster has 58 of 99 in trousers, and with everyone in use
    // once (unique) the draw fell back to trousers - review 15 counted 41 of 180 car samples over half one garment, 73 % at worst
    if (c && this.unique && nOwn >= 4 && full.has(grp(c)) && (tally.get(grp(c)) || 0) + 1 > 0.5 * (nOwn + 1)) return null;
    // and likewise one sex: when the draw falls back to a grown-up of the sex already over 58 % near by, the place stays empty (review 64: the player's car ran 10 women to 6 men
    // for the whole ride, over 58 % in 94 % of frames - the unique roster's fallback skipped the check)
    if (c && this.unique && sexFull && !c.kid && c.sex === sexFull && (nF + nM >= 3 || (c.sex === 'f' ? nM : nF) === 0)) return null;   // (and a third grown-up of the same sex as two already there: review 71 saw an outer car fill 3 women to 0 men, then 3 : 1)   // (from three: at 1 to 2 a fallback man made a car of 1 woman to 3 men for 33 s - review 70)
    return c && this.unique && IN_USE.get(c.id) ? null : c;
  }
  add(p, parent, filter) {
    if (!this.hasAnim || (this.people.length >= this.max && !p.force)) return p;
    // a person handed over with their look (getting off a train on to this platform, getting on) who is already here in this crowd comes as somebody else: review 6 saw
    // the same people twice on one platform and in one car. Their bag and print go with the look, so they are dropped too.
    if (p.char && this.people.some((q) => q.char === p.char && q.obj)) { p.char = null; p.bag = undefined; p.print = null; p.teeColour = undefined; }
    this._pickAt = p; this._pickPar = parent || null; const ch = p.char || this._pick(filter); this._pickAt = this._pickPar = null; if (!ch) return p; p.char = ch; if (p.onPick) { p.onPick(p, ch); p.onPick = null; } p.counted = true; useChar(ch.id, 1);
    p.lod = !!ch.lodNode; const obj = this._clone(ch, p.lod); obj.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });   // (only the LOD file loaded yet: everybody is drawn from it)
    this._dressTee(p, obj); this._lids(p, obj);
    p.scale = 1; p.ttl = p.ttl ?? Infinity; p.state = p.state || p.mode; if (p.yawT == null) p.yawT = p.yaw; p.sp = p.sp || 0; p.yw = 0;
    p.mixer = new this.THREE.AnimationMixer(obj); p.act = new Map(); p.cur = null; p.yOff = null; p.nextT = 1 + this.rng() * 6;
    p.parent = parent || this.group; p.obj = obj; p.parent.add(obj);
    obj.add(this._blob());   /* (a soft contact shadow at the feet: graphics review r0 found people floating on the platform with nothing under them) */
    obj.traverse((b) => { if (b.isBone) b.userData.restPos = b.position.clone(); });   // (each bone's own rest position, before any clip has moved it: what a hand-over's pose blend eases a bone the clip does not move back to - _poseBlend)
    if (p.bag === undefined) { p.bag = this._rollBag(ch); for (let k = 0; k < 3 && p.state === 'pole' && p.bag && p.bag.kind === 'trolley'; k++) p.bag = this._rollBag(ch); if (p.state === 'pole' && p.bag && p.bag.kind === 'trolley') p.bag = null; }   /* (nobody holding a pole has a wheeled case: towed from the hand on the pole, it swung up off the floor and round the rider at 0.2 m a frame, and handed over at the door it jumped to the hand - review 63) */   // (before the first pose is chosen: a bag in the hand rules out typing on a phone)
    this._enter(p, p.state, 0);
    if (p.cur) p.cur.time = this.rng() * p.cur.getClip().duration;
    p.mixer.update(0.0001); p.dirty = false;   // pose the skeleton now (far people are frozen, never in the bind pose)
    this._pipeStep(p); if (p.hold) this._holdStep(p, 0, !p.pose);   /* (handed over: the phone comes up from the old body's pose over HOLD_IN; snapped on, it overrode the pose blend and both hands jumped 0.54 - 0.62 m at the door - review 64) */
    if (p.pose) { p.poseFrom = p.pose; p.pose = null; p.poseT = 0; this._poseBlend(p, 0); }
    this.people.push(p); this._place(p, true); if (p.state === 'pole') this._gripStep(p, 0, !p.poseFrom);
    this._bagOn(p);
    this._sunlit(obj);
    if (ch.id === PET_OWNER) { p.pet = makeHaggis(this.THREE); this._petStep(p, 0); }
    return p;
  }
  /** a soft round shadow for under a person's feet, sharing one texture and material */
  _blob() {
    const T = this.THREE;
    if (!this._blobMat) {
      let map = null;
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.82)'); gr.addColorStop(0.25, 'rgba(0,0,0,0.64)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.3)'); gr.addColorStop(0.75, 'rgba(0,0,0,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');   /* (lighter, with a longer tail: the 0.92 core read as "hard black blob shadows under their feet rather than soft contact shadows" - blind review r199) */   /* (darker still: r10/r11 reviewers still saw walkers float) */   /* (a dark core under the feet: at 0.55 neither reviewer saw it - graphics review r2) */
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64); map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
      }
      this._blobMat = new T.MeshBasicMaterial({ color: 0x000000, map, transparent: true, opacity: map ? 1 : 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this._blobGeo = new T.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2);
    }
    const m = new T.Mesh(this._blobGeo, this._blobMat); m.name = 'contact_shadow'; m.position.y = 0.012; m.renderOrder = 1; m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
    return m;
  }
  /** People on the far side of a train's window are drawn whole before the glass is. Their blended parts (the soft edge of the hair, tattoos, the shadows at their feet) came after it, so the pane's
   *  reflection lay over the head and not over its outline: "hair drops out, leaving a dark outline around a see-through skull" (blind reviews r137, both). */
  _drawOrder(o, beyond) {
    o.userData.beyond = beyond;
    o.traverse((m) => { if (!m.isMesh || !m.material || !(m.material.transparent || m.renderOrder)) return; if (m.userData.order0 == null) m.userData.order0 = m.renderOrder; m.renderOrder = m.userData.order0 - (beyond ? 6 : 0); });
  }
  /** a small dark shadow under each sole, following the foot bones: the round blob under the whole body read as a faint smudge, and blind graphics review r29 still saw
   *  the people float. It fades and spreads as the foot lifts off the floor (a step), and is drawn only for people near the camera. */
  _footShade(p, on) {
    const o = p.obj, par = o && o.parent, T = this.THREE; if (!par) return;
    if (!on) { if (p._fs && p._fs.obj === o) { for (const m of p._fs.m) m.visible = false; if (p._fs.cast) p._fs.cast.visible = false; const b = p._fs.blob; if (b) { b.material = this._blobMat; b.position.set(0, 0.012, 0); b.rotation.y = 0; b.scale.set(1, 1, 1); } } return; }
    const bs = this._footBones(p); if (!bs) return;
    if (!this._fsGeo) {
      let map = null;
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d'); g.translate(16, 32); g.scale(1, 2);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 16); gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.4, 'rgba(0,0,0,0.84)'); gr.addColorStop(0.62, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');   /* (a soft falloff, not a flat dark sole: r199; dark right out to the edge of the shoe, and under the toes, or she hovers: reviews r158) */
        g.fillStyle = gr; g.fillRect(-16, -16, 32, 32); map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
      }
      this._fsMap = map; this._fsGeo = new T.PlaneGeometry(0.32, 0.54).rotateX(-Math.PI / 2);
    }
    if (!p._fs || p._fs.obj !== o) p._fs = { obj: o, m: [0, 1].map(() => { const m = new T.Mesh(this._fsGeo, new T.MeshBasicMaterial({ color: 0x000000, map: this._fsMap, transparent: true, opacity: this._fsMap ? 0.76 : 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.name = 'foot_shadow'; m.renderOrder = o.userData.beyond ? -4 : 2; m.userData.order0 = 2; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; o.add(m); return m; }), blob: o.children.find((c) => c.name === 'contact_shadow') };
    /* near the camera the wide shadow is a faint one, lying along the line between the feet: a round one under the body's middle left a walker's feet outside it, and read as "a shapeless smudge" (blind reviews r273) */
    if (!this._blobSoft) { this._blobSoft = this._blobMat.clone(); this._blobSoft.opacity *= 0.5; }
    const spot = p._fs.blob, at = []; if (spot) spot.material = FORM.value && FORM.value.w > 0.01 ? this._blobSoft : this._blobMat;   /* (on the street, where nobody throws the long soft shadow, the wide one at full strength: a woman in a block's shade was "pasted on the paving" - reviews r155) */
    const v = this._v, w = this._v2 || (this._v2 = new T.Vector3());
    ['l', 'r'].forEach((sd, k) => {
      const m = p._fs.m[k], f = bs.find((b) => b.name === 'foot_' + sd), b = bs.find((x) => x.name === 'ball_' + sd); if (!f || !b) { m.visible = false; return; }
      f.getWorldPosition(v); par.worldToLocal(v); b.getWorldPosition(w); par.worldToLocal(w);   /* (heights over the floor in the parent's frame, where p.y is) */
      const lift = Math.max(0, Math.min(v.y, w.y) - p.y - 0.03), a = Math.max(0, 1 - lift / 0.14); m.visible = a > 0.02; if (!m.visible) return;
      v.set(v.x * 0.2 + w.x * 0.8, p.y + 0.014, v.z * 0.2 + w.z * 0.8); o.worldToLocal(par.localToWorld(v)); m.position.copy(v); at.push(v.x, v.z);   /* (a child of the person: removed and swapped with them) */
      f.getWorldPosition(w); o.worldToLocal(w); const fx = w.x, fz = w.z; b.getWorldPosition(w); o.worldToLocal(w);
      const sc = 1 + lift * 3; m.rotation.set(0, Math.atan2(w.x - fx, w.z - fz), 0); m.scale.set(sc, 1, sc);
      m.material.opacity = (this._fsMap ? 0.76 : 0) * a;
    });
    this._castShade(p, o, at);
    if (spot && at.length === 4) { const dx = at[2] - at[0], dz = at[3] - at[1]; spot.position.set((at[0] + at[2]) / 2, 0.012, (at[1] + at[3]) / 2); spot.rotation.y = Math.atan2(dx, dz); spot.scale.set(0.8, 1, 0.8 + Math.hypot(dx, dz)); }
  }
  /** The soft shadow a standing or walking person throws along the platform, away from the side light (FORM): the shade at the feet alone lies even all round, and nobody looked lit from anywhere ("people cast
   *  only faint blobs", "directional contact shadows" - blind reviews r149, both). Always along the platform or the car (AXIS), never across it, where it would hang out over the track. None on the street, which has a sun */
  _castShade(p, o, at) {
    const T = this.THREE, F = FORM.value, X = AXIS.value, on = F && X && F.w > 0.01 && at.length >= 2 && p.state !== 'sit' && this._fsMap; let m = p._fs.cast;
    if (!on) { if (m) m.visible = false; return; }
    if (!this._csGeo) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), im = g.createImageData(64, 128);   /* v 0 at the feet: two legs run into a body, wider, softer and fainter the further off */
      for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const t = 1 - (y + 0.5) / 128, u = Math.abs((x + 0.5) / 32 - 1), w = 0.3 + 0.26 * t, sf = 0.07 + 0.42 * t, e = Math.min(1, Math.max(0, (w + sf * 0.5 - u) / sf)), a = e * e * (3 - 2 * e) * Math.pow(1 - t, 1.05) * (() => { const q = Math.min(1, Math.max(0, (t - 0.12 * u * u / 0.09) / 0.13)); return q * q * (3 - 2 * q); })(); im.data   /* (rounded where it begins: cut straight across, it was a square patch by the shoes) */[(y * 64 + x) * 4 + 3] = 255 * a; }
      g.putImageData(im, 0, 0); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
      this._csGeo = new T.PlaneGeometry(0.74, 1.25).rotateX(-Math.PI / 2).translate(0, 0, -0.6); this._csMat = new T.MeshBasicMaterial({ color: 0x000000, map, transparent: true, opacity: 0.74, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    }
    if (!m) { m = p._fs.cast = new T.Mesh(this._csGeo, this._csMat); m.name = 'cast_shadow'; m.renderOrder = o.userData.beyond ? -5 : 1; m.userData.order0 = 1; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; o.add(m); }
    const sg = F.x * X.x + F.z * X.y > 0 ? -1 : 1, v = this._v, w = this._v2, n = at.length / 2; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += at[2 * i] / n; z += at[2 * i + 1] / n; }
    v.set(0, 0, 0); o.localToWorld(v); w.set(v.x + X.x * sg, v.y, v.z + X.y * sg); o.worldToLocal(w); m.visible = true; m.position.set(x, 0.013, z); m.rotation.y = Math.atan2(-w.x, -w.z);
  }
  /** a person's measurements for a bag (bags.js): taken once from the full-detail model, or from the simplified one until the full one has arrived */
  _bagFit(ch, lod = false) {   /* (lod: for the far body, measured on itself: fitted to the near one, the straps sank into its flatter shoulders) */
    const src = ch.node && !(lod && ch.lodNode) ? 'full' : 'lod', F = ch.bagFits || (ch.bagFits = {}); if (src in F) return F[src];
    let fit = null; try { fit = fitBody(this.THREE, this._clone(ch, src === 'lod'), ch.metaH || 1.75); } catch (e) { fit = null; }
    return (F[src] = fit);
  }
  /** what this person carries: decided once, and kept while they are on screen (through LOD swaps, and from the platform onto the train: see take) */
  _rollBag(ch) { const fit = this._bagFit(ch), bag = pickBag(this.brng, { kid: ch.kid, staff: ch.staff, kind: ch.kind, outfit: ch.outfit, id: ch.id, pet: ch.id === PET_OWNER, longHair: !fit || fit.longHair || !fit.ok }); return this.bags ? bag : null; }
  _bagOn(p) {
    const old = p.bagRig; p.bagRig = null; if (!p.bag || !p.obj) return;
    // the bag was rolled when the person was first made, maybe on the simplified model, whose decimated hair can miss being long: a rucksack under long hair becomes a tote
    if (p.bag.kind === 'ruck' && !p.char.kid) { const f = this._bagFit(p.char); if (f && f.longHair) p.bag = { kind: 'tote', colour: '#d8cfb8', hand: true }; }
    try { p.bagRig = wearBag(this.THREE, p.obj, p.bag, this._bagFit(p.char, p.lod), p.char.metaH || 1.75); } catch (e) { p.bagRig = null; }
    if (p.bagRig) stepBag(p.bagRig, p.state === 'sit', p.state === 'pole', true, this._bagHow(p));
    // the same bag on the other model (a near/far swap): it carries on as it was - placed afresh from the new skeleton, which the gait has not posed yet this frame, a towed
    // case flickered 0.2 - 0.5 m for a frame (review 58); and where its wheels trail and were parked in the car, or the case swung 0.34 m back to the rigid towed place (review 66)
    if (p.bagRig && old && old.kind === p.bagRig.kind && old.mesh && p.bagRig.mesh) { p.bagRig.tow = old.tow; p.bagRig.park = old.park; p.bagRig.parkP = old.parkP; p.bagRig.wP = old.wP; p.bagRig.wasDown = old.wasDown; p.bagRig.lw = old.lw; p.bagRig.th = old.th; p.bagRig.carry = old.carry; for (const k of ['brP', 'brQ', 'brD', 'brDq', 'brKey', 'brNd', 'brT', 'brLive', 'brTr', 'brTrN', 'dyL', 'alL', 'brRp', 'brRq']) if (old[k] !== undefined) p.bagRig[k] = old[k];   /* (the ease's last drawn pose too: left behind, the next frame eased from the new rig's own first, undrawn pose - a parked case leapt 0.5 - 1.2 m, review 71) */ if (old.where === p.bagRig.where) { p.bagRig.mesh.position.copy(old.mesh.position); p.bagRig.mesh.rotation.copy(old.mesh.rotation); if (old.handle && p.bagRig.handle) p.bagRig.handle.position.copy(old.handle.position); } }
  }
  /** Seated, a skirt or dress hung straight down from the hips as a ring round the knees, the bare thighs inside it (review 9: ya_smile_dress, elder_woman_dress,
   *  teen_skirt). A seated wearer's garment meshes take a second set of skin weights, made once per character and model: below the hips each vertex is
   *  handed over to the thigh on its own side, from nothing at the hip to all of it at the knee, so the cloth lies along the thighs and falls from the knees. */
  _skirtSit(p, on) {
    p.skirtSit = on; p.skirtObj = p.obj; if (!p.obj) return;
    const sk = this._skirted(p.char); let body = null;
    p.obj.traverse((m) => { if (!body && m.isSkinnedMesh && m.material && /^skin_/i.test(m.material.name || '')) body = m; });
    p.obj.traverse((m) => {
      if (!m.isSkinnedMesh || !m.material || !/^cloth_/i.test(m.material.name || '') || /shoe|flats|sock|hose/i.test(m.material.name)) return;
      const boot = /boot/i.test(m.material.name), skirt = sk && !boot && !/camisole|top|blouse|shirt|sweater|jacket/i.test(m.material.name);
      const g0 = m.userData.standGeo || m.geometry; m.userData.standGeo = g0;
      if (g0.attributes._seat && !boot) return;   // (a garment draped on the seat follows its morph instead: _seatMorph)
      if (!on) { m.geometry = g0; return; }
      let gs = g0.userData.sitGeo;
      if (gs === undefined) { const leg = this._legwear(m, g0);
        if (boot) gs = this._bootShaft(m, g0, body);   // (a boot's shaft goes with the calf; the foot keeps the stiff shoe's weights)
        else if (skirt) gs = this._sitWeights(m, g0);
        else { gs = this._bodyWeights(m, g0, body, leg); if (!leg && !g0.userData.tucked && !this._legwear(m, g0, true)) gs = this._sitWeights(m, gs || g0, true) || gs; }   /* (not on a one-piece that reaches the shins: adult_tie_suit's jacket and trousers are one mesh, and its "hem" - the trouser cuffs - was dragged over the lap in a black sheet of shards, graphics reviews r137) */   // (a top's hem then lies over the lap: below)
        g0.userData.sitGeo = gs = gs || null; }
      if (gs) m.geometry = gs;
    });
  }
  /** Seated, the rest of the clothes take their skin weights from the body under them. The garments' own weights were made for standing: where the thigh rose to the
   *  seat, a pair of shorts folded into the hip crease and opened V-shaped holes over the seat, and the body's hips came through a jumper over leggings (user reports,
   *  adult_cap_shorts and a jumper on leggings). The usual remedy (a weight transfer, as Blender's Data Transfer does): each cloth vertex takes the blend of its four
   *  nearest body vertices' weights, by inverse distance, so the cloth bends as the skin under it does. Arm and hand skin is left out of the search (a hand by the
   *  thigh). A top takes them only below the waist (higher up, its sleeves and sides must keep their own arm weights), blended in over 8 cm; legwear everywhere, and stands
   *  1 cm further off the skin (its four nearest skin vertices can lie across the hip crease, which a thigh flexed to the seat brings through a thin cloth). */
  /** is this garment legwear - nothing of it more than 30 cm above the hips (bind pose)? (by its shape, not its name: a 'Lusekofta', a 'Giraffe', a suit) */
  _legwear(m, g0, long = false) {   // long: does it reach 30 cm below the hip (trousers, or a one-piece suit)?
    const sk = m.skeleton, ti = sk ? sk.bones.findIndex((b) => this.canon(b.name) === 'thigh_l') : -1; if (ti < 0) return false;
    const hipY = new this.THREE.Vector3().setFromMatrixPosition(sk.boneInverses[ti].clone().invert()).y, P = g0.attributes.position, ys = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) ys[i] = P.getY(i); ys.sort(); return long ? ys[Math.floor((P.count - 1) * 0.02)] < hipY - 0.3 : ys[Math.floor((P.count - 1) * 0.98)] < hipY + 0.3;
  }
  /** A garment's surface that lies in or on the skin it covers is drawn through by that skin in a ragged line wherever the two cross: a sock or boot top round the
   *  shin was a row of skin-coloured teeth, standing or sitting (tools/people_gaps.mjs). Each of the garment's outward-facing vertices within 4 cm of the body's skin
   *  is moved out along the nearest skin vertex's normal until it is at least gap off it. Bind pose; once per model. Returns the number of vertices moved. */
  /** Skin that came through a garment where the two meet without a gap: a bust's tip through adult_cap_shorts' tee (a red dot on the white), and pinpricks like
   *  it. From each skin vertex a ray along its normal is cast at the garments' faces (those facing the way it faces); where it meets one less than gap out, or
   *  up to 6 mm behind (the skin already through it), the vertex is sunk along its normal to gap under that face, by at most 6 mm. Skin is the innermost
   *  layer, so moving it in cannot put one garment through another; skin with no garment out along its normal (beyond a neckline or a cuff) is not touched.
   *  The head and neck (a collar, a scarf) are left. Returns the number of vertices moved. */
  _sinkSkin(n, gap = 0.004) {
    const T = this.THREE, G = 0.03, grid = new Map(), key = (a, b, c) => a + ',' + b + ',' + c, tri = [], sheer = new Set();   // tri: 9 floats of corners + 3 of the face normal, each
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), nn = new T.Vector3();
    n.traverse((m) => {
      if (!m.isSkinnedMesh || !m.material || !/^cloth_/i.test(m.material.name || '') || /shoe|sneaker|boot|flats|bag|hat|cap|fedora|beret|scarf|glove/i.test(m.material.name)) return;
      const see = m.material.transparent || m.material.alphaTest > 0 || /string|mesh|lace|net/i.test(m.material.name);
      const P = m.geometry.attributes.position, I = m.geometry.index, cm = m.bindMatrix, cnt = I ? I.count : P.count;
      for (let t = 0; t < cnt; t += 3) {
        A.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(cm); B.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(cm); C.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(cm);
        nn.crossVectors(e1.subVectors(B, A), e2.subVectors(C, A)); if (nn.lengthSq() < 1e-14) continue; nn.normalize();
        const j = tri.length / 12; if (see) sheer.add(j); tri.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, nn.x, nn.y, nn.z);
        const k = key(Math.floor((A.x + B.x + C.x) / 3 / G), Math.floor((A.y + B.y + C.y) / 3 / G), Math.floor((A.z + B.z + C.z) / 3 / G)); let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(j);
      }
    });
    if (!tri.length) return 0;
    let moved = 0; const v = new T.Vector3(), w = new T.Vector3(), pv = new T.Vector3(), tv = new T.Vector3(), qv = new T.Vector3();
    const cast = (j) => {   // Moller-Trumbore, both ways along w: the distance from v to the face j, or null
      A.fromArray(tri, j * 12); B.fromArray(tri, j * 12 + 3); C.fromArray(tri, j * 12 + 6); e1.subVectors(B, A); e2.subVectors(C, A); pv.crossVectors(w, e2);
      const det = e1.dot(pv); if (Math.abs(det) < 1e-12) return null; const inv = 1 / det; tv.subVectors(v, A); const u = tv.dot(pv) * inv; if (u < -1e-4 || u > 1 + 1e-4) return null;
      qv.crossVectors(tv, e1); const q = w.dot(qv) * inv; if (q < -1e-4 || u + q > 1 + 1e-4) return null; return e2.dot(qv) * inv; };
    n.traverse((m) => {
      if (!m.isSkinnedMesh || !m.material || !/^skin_/i.test(m.material.name || '') || m.geometry.userData.sunk) return;
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!N || !SI) return; g.userData.sunk = true;
      const names = m.skeleton.bones.map((b) => b.name), bm = m.bindMatrix, bi = bm.clone().invert(), nm = new T.Matrix3().getNormalMatrix(bm), cov = new Uint8Array(P.count); let any = false;
      for (let i = 0; i < P.count; i++) {
        let hd = 0; for (let c = 0; c < 4; c++) if (/head|neck|jaw|eye/.test(names[SI.getComponent(i, c)] || '')) hd += SW.getComponent(i, c); if (hd > 0.3) continue;
        v.fromBufferAttribute(P, i).applyMatrix4(bm); w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        const gx = Math.floor(v.x / G), gy = Math.floor(v.y / G), gz = Math.floor(v.z / G); let best = null;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = grid.get(key(gx + a, gy + b, gz + c)); if (L) for (const j of L) {
          if (tri[j * 12 + 9] * w.x + tri[j * 12 + 10] * w.y + tri[j * 12 + 11] * w.z < 0.3) continue; const t = cast(j); if (t != null && t > -0.006 && t < 0.03 && (best == null || t < best)) { best = t; cov[i] = t < 0.015 && !sheer.has(j) ? 1 : 0; } } }
        if (best == null || best >= gap) continue; const s = Math.min(0.006, gap - best);
        v.addScaledVector(w, -s).applyMatrix4(bi); P.setXYZ(i, v.x, v.y, v.z); moved++; any = true;
      }
      if (any) { P.needsUpdate = true; g.computeBoundingSphere(); }
      if (P.count > 5000) g.userData.unseen = this._dropUnseen(g, cov);
    });
    return moved;
  }
  /** Skin close under a garment and well inside its edges is never seen, except where it should not be: the body is far finer than the clothes, and round an outline it stood
   *  a hair proud of their flat facets, a broken orange line down shoulders, sleeves and hose (shot 01, r267). cov: 1 where a garment lies within 15 mm out along the normal.
   *  Triangles whose corners are all covered, with no bare skin within rim of any, are dropped. Returns how many */
  _dropUnseen(g, cov, rim = 0.028) {
    const P = g.attributes.position, I = g.index; if (!I) return 0; const bare = new Map(), used = new Uint8Array(P.count), key = (x, y, z) => x + ',' + y + ',' + z, q = (v) => Math.floor(v / rim);
    for (let k = 0; k < I.count; k++) used[I.getX(k)] = 1;
    for (let i = 0; i < P.count; i++) if (used[i] && !cov[i]) { const k = key(q(P.getX(i)), q(P.getY(i)), q(P.getZ(i))); let L = bare.get(k); if (!L) bare.set(k, L = []); L.push(i); }
    const deep = new Uint8Array(P.count);
    for (let i = 0; i < P.count; i++) { if (!used[i] || !cov[i]) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = q(x), b = q(y), c = q(z); let ok = 1;
      for (let u = -1; u <= 1 && ok; u++) for (let v = -1; v <= 1 && ok; v++) for (let w = -1; w <= 1 && ok; w++) { const L = bare.get(key(a + u, b + v, c + w)); if (L) for (const j of L) if ((P.getX(j) - x) ** 2 + (P.getY(j) - y) ** 2 + (P.getZ(j) - z) ** 2 < rim * rim) { ok = 0; break; } }
      deep[i] = ok; }
    const keep = []; for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(deep[a] && deep[b] && deep[c])) keep.push(a, b, c); }
    const n = (I.count - keep.length) / 3; if (n) g.setIndex(keep); return n;
  }
  _pushOut(n, re, gap, over = null) {   /* over: the garment underneath to be held off, in place of the skin */
    const T = this.THREE; let body = null; n.traverse((m) => { if (!body && m.isSkinnedMesh && m.material && (over || /^skin_/i).test(m.material.name || '')) body = m; }); if (!body) return 0;
    const BP = body.geometry.attributes.position, BN = body.geometry.attributes.normal; if (!BN) return 0;
    const bm = body.bindMatrix, nm = new T.Matrix3().getNormalMatrix(bm), v = new T.Vector3(), G = 0.04, grid = new Map(), key = (a, b, c) => a + ',' + b + ',' + c, bx = new Float32Array(BP.count * 3), bn = new Float32Array(BP.count * 3);
    for (let i = 0; i < BP.count; i++) { v.fromBufferAttribute(BP, i).applyMatrix4(bm); bx.set([v.x, v.y, v.z], i * 3); v.fromBufferAttribute(BN, i).applyMatrix3(nm).normalize(); bn.set([v.x, v.y, v.z], i * 3);
      const k = key(Math.floor(bx[i * 3] / G), Math.floor(bx[i * 3 + 1] / G), Math.floor(bx[i * 3 + 2] / G)); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
    let moved = 0;
    n.traverse((m) => {
      if (!m.isSkinnedMesh || !m.material || !/^cloth_/i.test(m.material.name || '') || !re.test(m.material.name) || (m.geometry.userData.pushed && !over)) return;
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal; if (!N) return; g.userData.pushed = true;
      const cm = m.bindMatrix, ci = cm.clone().invert(), cn = new T.Matrix3().getNormalMatrix(cm), w = new T.Vector3(); let any = false;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(cm); w.fromBufferAttribute(N, i).applyMatrix3(cn).normalize();
        const gx = Math.floor(v.x / G), gy = Math.floor(v.y / G), gz = Math.floor(v.z / G); let best = -1, bd = 0.04 * 0.04;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = grid.get(key(gx + a, gy + b, gz + c)); if (L) for (const j of L) { const d2 = (bx[j * 3] - v.x) ** 2 + (bx[j * 3 + 1] - v.y) ** 2 + (bx[j * 3 + 2] - v.z) ** 2; if (d2 < bd) { bd = d2; best = j; } } }
        if (best < 0) continue; const nx = bn[best * 3], ny = bn[best * 3 + 1], nz = bn[best * 3 + 2]; if (w.x * nx + w.y * ny + w.z * nz < 0.3) continue;   // (a lining, facing in: left)
        const d = (v.x - bx[best * 3]) * nx + (v.y - bx[best * 3 + 1]) * ny + (v.z - bx[best * 3 + 2]) * nz; if (d >= gap) continue;
        v.set(v.x + nx * (gap - d), v.y + ny * (gap - d), v.z + nz * (gap - d)).applyMatrix4(ci); P.setXYZ(i, v.x, v.y, v.z); moved++; any = true;
      }
      if (any) { P.needsUpdate = true; g.computeBoundingSphere(); }
    });
    return moved;
  }
  /** A boot's shaft, seated: the body's weights (_bodyWeights) from 10 cm above the ankle up, blended in over 6 cm, the foot below as it was. With the knee bent the
   *  shaft of a riding boot, on its own weights, folded in under the knee and let the calf through in triangles (adult_beret, tools/people_gaps.mjs). null when the
   *  boot does not reach that high (an ankle boot) or there is no body. */
  _bootShaft(m, g0, body) {
    const T = this.THREE, sk = m.skeleton, fi = sk ? sk.bones.findIndex((b) => this.canon(b.name) === 'foot_l') : -1; if (fi < 0) return null;
    const ank = new T.Vector3().setFromMatrixPosition(sk.boneInverses[fi].clone().invert()).y, y0 = ank + 0.1, P = g0.attributes.position; let hi = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) > y0 + 0.03) hi++; if (hi < 8) return null;
    const g = this._bodyWeights(m, g0, body, true); if (!g) return null;
    const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, CI = g0.attributes.skinIndex, CW = g0.attributes.skinWeight, Q = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const f = Math.min(1, Math.max(0, (P.getY(i) - y0) / 0.06)); if (f >= 1) continue;
      if (f <= 0) { for (let c = 0; c < 4; c++) { SI.setComponent(i, c, CI.getComponent(i, c)); SW.setComponent(i, c, CW.getComponent(i, c)); } Q.setXYZ(i, P.getX(i), P.getY(i), P.getZ(i)); continue; }
      const acc = new Map(); for (let c = 0; c < 4; c++) { acc.set(SI.getComponent(i, c), (acc.get(SI.getComponent(i, c)) || 0) + SW.getComponent(i, c) * f); acc.set(CI.getComponent(i, c), (acc.get(CI.getComponent(i, c)) || 0) + CW.getComponent(i, c) * (1 - f)); }
      const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0) || 1; for (let c = 0; c < 4; c++) { SI.setComponent(i, c, top[c] ? top[c][0] : 0); SW.setComponent(i, c, top[c] ? top[c][1] / sum : 0); }
      Q.setXYZ(i, P.getX(i) + (Q.getX(i) - P.getX(i)) * f, P.getY(i) + (Q.getY(i) - P.getY(i)) * f, P.getZ(i) + (Q.getZ(i) - P.getZ(i)) * f); }
    return g;
  }
  _smoothWeights(g0, si, sw, ff, rounds = 8) {   /* the weights borrowed from the skin are evened out over the cloth: neighbours whose nearest skin lay either side of the hip crease went with different bones, and the seat of a pair of jeans hung in ragged points */
    const P = g0.attributes.position, I = g0.index, n = P.count; if (!I) return; const at = new Map(), id = new Int32Array(n); let c = 0;
    for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 5e3) + ',' + Math.round(P.getY(i) * 5e3) + ',' + Math.round(P.getZ(i) * 5e3); let j = at.get(k); if (j === undefined) at.set(k, j = c++); id[i] = j; }
    const bones = [...new Set(si)], bi = new Map(bones.map((b, k) => [b, k])), B = bones.length; let w = new Float32Array(c * B); const cnt = new Float32Array(c), f = new Float32Array(c), nb = Array.from({ length: c }, () => new Set());
    for (let i = 0; i < n; i++) { const j = id[i]; cnt[j]++; f[j] = Math.max(f[j], ff[i]); for (let k = 0; k < 4; k++) w[j * B + bi.get(si[i * 4 + k])] += sw[i * 4 + k]; }
    for (let j = 0; j < c; j++) for (let b = 0; b < B; b++) w[j * B + b] /= cnt[j];
    for (let t = 0; t < I.count; t += 3) { const a = id[I.getX(t)], b = id[I.getX(t + 1)], d = id[I.getX(t + 2)]; nb[a].add(b).add(d); nb[b].add(a).add(d); nb[d].add(a).add(b); }
    for (let r = 0; r < rounds; r++) { const o = w.slice(); for (let j = 0; j < c; j++) { if (!(f[j] > 0) || !nb[j].size) continue; const q = 0.6 * f[j] / nb[j].size; for (let b = 0; b < B; b++) { let s = 0; for (const k of nb[j]) s += w[k * B + b]; o[j * B + b] = w[j * B + b] * (1 - 0.6 * f[j]) + s * q; } } w = o; }
    for (let i = 0; i < n; i++) { const j = id[i] * B; if (!(f[id[i]] > 0)) continue; const top = []; for (let b = 0; b < B; b++) if (w[j + b] > 1e-4) top.push([w[j + b], bones[b]]); top.sort((a, b) => b[0] - a[0]); top.length = Math.min(4, top.length); const s = top.reduce((q, e) => q + e[0], 0) || 1; for (let k = 0; k < 4; k++) { si[i * 4 + k] = top[k] ? top[k][1] : 0; sw[i * 4 + k] = top[k] ? top[k][0] / s : 0; } }
  }
  _bodyWeights(m, g0, body, legwear) {
    const T = this.THREE; if (!body || !body.geometry || !body.skeleton || !m.skeleton) return null;
    const bg = body.geometry, BP = bg.attributes.position, BI = bg.attributes.skinIndex, BW = bg.attributes.skinWeight, CI = g0.attributes.skinIndex; if (!BP || !BI || !BW || !CI) return null;
    const bn = body.skeleton.bones.map((b) => b.name), cn = m.skeleton.bones.map((b) => b.name), map = bn.map((n) => cn.indexOf(n)), arm = bn.map((n) => /arm|hand|thumb|index|middle|ring|pinky|finger/i.test(n));
    const bm = body.bindMatrix, cm = m.bindMatrix, v = new T.Vector3(), G = 0.06, grid = new Map(), key = (a, b, c) => a + ',' + b + ',' + c, bx = new Float32Array(BP.count * 3);
    for (let i = 0; i < BP.count; i++) {
      let army = false; for (let c = 0; c < 4; c++) if (BW.getComponent(i, c) > 0.05 && arm[BI.getComponent(i, c)]) army = true; if (army) continue;
      v.fromBufferAttribute(BP, i).applyMatrix4(bm); bx[i * 3] = v.x; bx[i * 3 + 1] = v.y; bx[i * 3 + 2] = v.z;
      const k = key(Math.floor(v.x / G), Math.floor(v.y / G), Math.floor(v.z / G)); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i);
    }
    const P = g0.attributes.position, n = P.count, si = new Float32Array(n * 4), sw = new Float32Array(n * 4), CW = g0.attributes.skinWeight, ff = new Float32Array(n);
    const ti = cn.indexOf(cn.find((nm) => this.canon(nm) === 'thigh_l')), waist = ti >= 0 ? new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[ti].clone().invert()).y + 0.1 : -1e9;
    let low = 1e9; for (let i = 0; i < n; i++) low = Math.min(low, v.fromBufferAttribute(P, i).applyMatrix4(cm).y);
    const hipY = waist - 0.1, long = ti >= 0 && low < hipY - 0.5;   /* long trousers, and a suit in one piece with its trousers, keep their own weights from mid thigh down: the four nearest points of a coarse leg change from one to the next, and the knee bent in flat plates */
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(cm);
      let sleeve = false; if (!legwear) for (let c = 0; c < 4; c++) if (CW.getComponent(i, c) > 0.05 && /arm|hand|thumb|index|middle|ring|pinky|finger|clavicle/i.test(cn[CI.getComponent(i, c)] || '')) sleeve = true;
      const knee = long ? Math.min(1, Math.max(0, (v.y - hipY + 0.28) / 0.14)) : 1, f = legwear ? knee : sleeve ? 0 : Math.min(knee, 1, Math.max(0, (waist + 0.08 - v.y) / 0.08)); ff[i] = f;
      if (f <= 0) { for (let c = 0; c < 4; c++) { si[i * 4 + c] = CI.getComponent(i, c); sw[i * 4 + c] = CW.getComponent(i, c); } continue; } const gx = Math.floor(v.x / G), gy = Math.floor(v.y / G), gz = Math.floor(v.z / G), near = [];
      for (let r = 1; r <= 3 && near.length < 4; r++) { near.length = 0;
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const L = grid.get(key(gx + a, gy + b, gz + c)); if (L) for (const j of L) near.push([(bx[j * 3] - v.x) ** 2 + (bx[j * 3 + 1] - v.y) ** 2 + (bx[j * 3 + 2] - v.z) ** 2, j]); } }
      if (near.length < 1) { for (let c = 0; c < 4; c++) { si[i * 4 + c] = CI.getComponent(i, c); sw[i * 4 + c] = CW.getComponent(i, c); } continue; }
      near.sort((a, b) => a[0] - b[0]); const acc = new Map(), q = near.slice(0, 4); let wsum = 0; for (const [d2] of q) wsum += 1 / (Math.sqrt(d2) + 0.005);
      for (const [d2, j] of q) { const wt = f / (Math.sqrt(d2) + 0.005) / wsum; for (let c = 0; c < 4; c++) { const w = BW.getComponent(j, c), b = map[BI.getComponent(j, c)]; if (w > 0 && b >= 0) acc.set(b, (acc.get(b) || 0) + w * wt); } }
      if (f < 1) for (let c = 0; c < 4; c++) { const w = CW.getComponent(i, c) * (1 - f), b = CI.getComponent(i, c); if (w > 0) acc.set(b, (acc.get(b) || 0) + w); }
      const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0) || 1;
      for (let c = 0; c < 4; c++) { si[i * 4 + c] = top[c] ? top[c][0] : 0; sw[i * 4 + c] = top[c] ? top[c][1] / sum : 0; }
    }
    this._smoothWeights(g0, si, sw, ff);
    const g = g0.clone(); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
    /* points that lie in one place go out one way: along each one's own normal, those either side of a sharp facet or a seam parted by up to 2 cm, and a seated man's jeans had hairline cracks and a black
       three-cornered hole at the knee (blind reviews r142, r143) */
    const NM = g.attributes.normal; let N = NM; if (NM) { const at = new Map(), id = new Int32Array(n), sum = []; for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 5e3) + ',' + Math.round(P.getY(i) * 5e3) + ',' + Math.round(P.getZ(i) * 5e3); let j = at.get(k); if (j === undefined) { at.set(k, j = sum.length / 3); sum.push(0, 0, 0); } id[i] = j; sum[j * 3] += NM.getX(i); sum[j * 3 + 1] += NM.getY(i); sum[j * 3 + 2] += NM.getZ(i); }
      const w = new Float32Array(n * 3), own = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const j = id[i] * 3, l = Math.hypot(sum[j], sum[j + 1], sum[j + 2]), x = NM.getX(i), y = NM.getY(i), z = NM.getZ(i), q = l > 0.2 ? [sum[j] / l, sum[j + 1] / l, sum[j + 2] / l] : [0, 0, 0]; w.set(q, i * 3); own.set(l > 0.2 && q[0] * x + q[1] * y + q[2] * z > 0.6 ? q : [x, y, z], i * 3); }
      N = new T.BufferAttribute(w, 3); g.setAttribute('normal', new T.BufferAttribute(own, 3)); }
    if (N) { const Q = g.attributes.position.clone();   // (and a top's skirt below the waist 2 cm off, so it stays over the legwear it is worn over)
      for (let i = 0; i < n; i++) { const o = legwear ? 0.01 : g0.userData.tucked ? 0 : 0.02 * ff[i];   /* (a tee tucked into shorts stays inside them: pushed out and laid over the lap it came through their waistband) */ if (o > 0) Q.setXYZ(i, Q.getX(i) + o * N.getX(i), Q.getY(i) + o * N.getY(i), Q.getZ(i) + o * N.getZ(i)); }
      g.setAttribute('position', Q); }
    return g;
  }
  /** (top: the part of a jumper or shirt below the hips, which hung down between the thighs of a seated wearer like the leg of a leotard (user report: a jumper on leggings),
   *  is handed to the thighs from 6 cm above the hip joints to 4 cm below them instead, so the hem lies across the lap; the sleeves - any vertex with arm weight - are left alone) */
  _sitWeights(m, g0, top = false) {
    const T = this.THREE, sk = m.skeleton, names = sk.bones.map((b) => this.canon(b.name)), ix = (n) => names.indexOf(n), armB = names.map((n) => /arm|hand|thumb|index|middle|ring|pinky|finger|clavicle/i.test(n));
    const tl = ix('thigh_l'), tr = ix('thigh_r'), cl = ix('calf_l'), cr = ix('calf_r'); if (tl < 0 || tr < 0 || cl < 0 || cr < 0) return null;
    const bindPos = (i) => new T.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());   // the joint in the mesh's bind space
    const hl = bindPos(tl), hr = bindPos(tr), kl = bindPos(cl), kr = bindPos(cr), hipY = (hl.y + hr.y) / 2, kneeY = (kl.y + kr.y) / 2, midX = (hl.x + hr.x) / 2, sl = Math.sign(hl.x - midX) || 1;
    if (!(hipY - kneeY > 0.1)) return null;
    const g = g0.clone(), P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!SI || !SW) return null;
    const si = new Float32Array(SI.count * 4), sw = new Float32Array(SW.count * 4);
    // the hand-over is complete at this garment's own hem (a mini ends mid-thigh: ramped to the knee it was half the hips' still, and stood out as a hoop - review 11)
    let hemY = Infinity; for (let i = 0; i < P.count; i++) hemY = Math.min(hemY, P.getY(i)); const endY = top ? hipY - 0.04 : Math.max(kneeY, hemY + 0.03);
    const give = (idx, w, b, amt) => { let at = idx.indexOf(b); if (at < 0) { at = w.indexOf(Math.min(...w)); idx[at] = b; w[at] = 0; } w[at] += amt; };
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), x = P.getX(i), y0 = top ? hipY + 0.06 : hipY - 0.02, u = (y0 - y) / Math.max(0.05, y0 - endY), t = u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
      const idx = [SI.getX(i), SI.getY(i), SI.getZ(i), SI.getW(i)], w = [SW.getX(i), SW.getY(i), SW.getZ(i), SW.getW(i)];
      let arm = false; if (top) for (let k = 0; k < 4; k++) if ((w[k] > 0.05 && armB[idx[k]]) || (w[k] > 0.6 && (idx[k] === tl || idx[k] === tr || idx[k] === cl || idx[k] === cr))) arm = true;   // (sleeves; and a suit's trouser leg, already on its own thigh)
      if (top && !arm && y < hipY + 0.02) { const c = Math.min(1, Math.max(0, 1.5 - Math.abs(x - midX) / 0.1)); if (c > 0) P.setY(i, y + (hipY + 0.02 - y) * c); }   // (the middle of the hem, between the thighs, folded up on to the lap)
      if (t > 0 && !arm) {
        // near the middle the cloth spans both thighs, shared by how far it lies to each side: split at the middle line it opened between the legs (review 11)
        const bl = Math.min(1, Math.max(0, 0.5 + (x - midX) * sl / 0.09));
        for (let k = 0; k < 4; k++) w[k] *= 1 - t;
        if (bl > 0) give(idx, w, tl, t * bl); if (bl < 1) give(idx, w, tr, t * (1 - bl));
        const sum = w[0] + w[1] + w[2] + w[3]; for (let k = 0; k < 4; k++) w[k] /= sum || 1;
      }
      for (let k = 0; k < 4; k++) { si[i * 4 + k] = idx[k]; sw[i * 4 + k] = w[k]; }
    }
    g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
    return g;
  }
  /** would one more person in ch's garment group make it over half of the people on parent (a car)? (boarders bring their own look: the pick rule never saw them - review 15) */
  mixOver(parent, ch, extra = []) {
    let n = 0, same = 0; const g = garmentGroup(ch); for (const q of this.people) if (q.parent === parent && q.char && q.obj && !q.leaving) { n++; if (garmentGroup(q.char) === g) same++; }   // (one getting off here is not staying - review 18)
    for (const c of extra) { n++; if (garmentGroup(c) === g) same++; }
    if (n + 1 >= 4 && same + 1 > 0.5 * (n + 1)) return true;   // (n + 1: the 3rd and 4th people into a car are checked too - 4 of 4 in trousers for 98 s, review 57)
    // and the grown-ups of one sex kept to 60 % of a car's: the draw's cap holds where the people are drawn, but boarding and alighting changed a car's mix after it, and a car of
    // five grown-ups ran 4 women to 1 man for 118 s (review 67)
    if (ch.kid || !ch.sex) return false; let a = 0, ss = 0; const one = (c) => { if (c && !c.kid && c.sex) { a++; if (c.sex === ch.sex) ss++; } };
    for (const q of this.people) if (q.parent === parent && q.char && q.obj && !q.leaving) one(q.char); for (const c of extra) one(c);
    return (a + 1 >= 4 && ss + 1 > 0.6 * (a + 1)) || (a + 1 === 3 && ss + 1 === 3);   // (and no car of three grown-ups all of one sex: review 69's ran 3 women to 0 men for all 160 s)
  }
  /** would one more person in ch's garment group make it over half of the people of this crowd within r of (x, z)? (riders getting off on to a platform: review 16 counted
   *  a platform near the player over half one garment in 13 of 65 samples) */
  mixNear(ch, x, z, r = 15) {
    let n = 0, same = 0; const g = garmentGroup(ch); for (const q of this.people) if (q.char && q.obj && Math.hypot(q.x - x, q.z - z) < r) { n++; if (garmentGroup(q.char) === g) same++; }
    return n >= 4 && same + 1 > 0.5 * (n + 1);
  }
  /** would the car be left with one garment over half its people if q (and those already leaving) got off? (riders getting off thinned a car to 7 of 12 in trousers - review 15) */
  mixLeaves(q) {
    const t = new Map(); let n = 0; for (const o of this.people) if (o.parent === q.parent && o.char && o.obj && o !== q && !o.leaving) { n++; const g = garmentGroup(o.char); t.set(g, (t.get(g) || 0) + 1); }
    if (n >= 4) for (const v of t.values()) if (v > 0.5 * n) return true;
    // nor of one sex over 60 % of the grown-ups left, where this one's going makes it worse (see mixOver)
    if (q.char && !q.char.kid && q.char.sex) { let a = 0, f = 0; for (const o of this.people) if (o.parent === q.parent && o.char && o.obj && o !== q && !o.leaving && !o.char.kid && o.char.sex) { a++; if (o.char.sex === 'f') f++; }
      const sh = (k, m) => (m ? Math.max(k, m - k) / m : 0), after = sh(f, a), before = sh(f + (q.char.sex === 'f' ? 1 : 0), a + 1); if (a >= 4 && after > 0.6 && after > before) return true; }
    return false;
  }
  /** is (x, z) in this car (its frame) within r of the bag at a seated rider's feet? (it stands in front of their toes, about half a metre in from the hips) */
  _bagNear(car, x, z, r = 0.5) {
    // where the bag really is (stepBag draws it in front of the toes), in the car's frame; the estimate from the hips missed it (review 13: an ankle in a tote for 15 s)
    const v = this._bv || (this._bv = new this.THREE.Vector3());
    for (const q of this.people) {
      if (q.parent !== car || q.state !== 'sit' || !q.bag || !q.obj) continue; let bx, bz;
      const m = q.bagRig && q.bagRig.mesh; if (m && m.parent) { m.updateWorldMatrix(true, false); m.getWorldPosition(v); car.worldToLocal(v); bx = v.x; bz = v.z; } else { bx = q.x - Math.sign(q.x || 1) * 0.5; bz = q.z; }
      if (Math.hypot(bx - x, bz - z) < r + (q.bag.kind === 'trolley' ? 0.08 : 0)) return true;
    }
    return false;
  }
  /** test hook: give a person a bag by hand ({ kind, colour, hand } or null) */
  /** a person handed over from another crowd (on to a train) keeps their case's tow and lift, and it is placed from there now rather than stood up afresh */
  /** what a case was doing, and where it was in the world, as its owner is handed between the platform's crowd and a car's (old: the rig; the snapshot is taken before the old body is dropped) */
  bagSnap(r) { if (!r || !r.mesh) return null; const T = this.THREE, wp = new T.Vector3(), d = new T.Vector3(0, 0, 1); r.mesh.updateWorldMatrix(true, false); r.mesh.getWorldPosition(wp); d.transformDirection(r.mesh.matrixWorld); return { kind: r.kind, tow: r.tow, lw: r.lw, th: r.th, wp, wy: Math.atan2(d.x, d.z), rx: r.mesh.rotation.x }; }
  bagCarry(p, old) {
    const r = p.bagRig; if (!r || !old || old.kind !== r.kind || r.kind !== 'trolley') return; r.tow = old.tow || 0; r.lw = old.lw || 0; r.th = old.th; r.park = null; p.obj.updateMatrixWorld(true);
    const T = this.THREE, par = r.mesh && r.mesh.parent;
    // a pole rider stands the case where it is: parked at its place beside the leg, it was dragged by the hand as the pose blended, then glided 0.85 m over the floor (review 61)
    if (old.wp && par && (p.state === 'pole' || (old.tow || 0) < 0.5)) { const l = par.worldToLocal(old.wp.clone()); r.park = [l.x, l.z]; r.tow = 0; r.lp = null; }   // (a case standing parked stays standing where it was, and is picked up as the new body walks to it: taken in tow at once, it glided 0.5 - 0.67 m to a leaver's hand over the pose blend - review 65)   // (and lets go of it: left in tow, it followed the hand to the pole, 0.22 m a frame)
    stepBag(r, p.state === 'sit', p.state === 'pole', false, this._bagHow(p));
    // and whatever is left between where the case was and where the new body draws it is eased out over the pose blend (getting off, the case went from standing to towed in one
    // frame and jumped 0.20 - 0.27 m - review 61)
    if (old.wp && par) { r.mesh.updateWorldMatrix(true, false); const now = new T.Vector3(); r.mesh.getWorldPosition(now); const a = par.worldToLocal(old.wp.clone()), b = par.worldToLocal(now.clone()), d = new T.Vector3(0, 0, 1).transformDirection(r.mesh.matrixWorld);
      r.carry = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z, ry: angDiff(Math.atan2(d.x, d.z), old.wy), rx: (old.rx || 0) - r.mesh.rotation.x, t: 0 }; this._bagEase(r, 0); }
  }
  _bagEase(r, dt) { const c = r.carry; if (!c) return; c.t += dt; const u = Math.min(1, c.t / POSE_FADE), w = 1 - u * u * (3 - 2 * u); if (w <= 0.001) { r.carry = null; return; } r.mesh.position.x += c.x * w; r.mesh.position.y += c.y * w; r.mesh.position.z += c.z * w; r.mesh.rotation.y += c.ry * w; r.mesh.rotation.x += (c.rx || 0) * w; }
  _bagSet(p, bag) { dropBag(p.bagRig); p.bag = bag; if (p.gait) { if (p.gait.rig) p.gait.rig.restore(); p.gait = null; } this._bagOn(p); return !!p.bagRig; }
  /** how a wheeled case is handled this frame: towed as far as the person is walking, carried on the stairs */
  _bagHow(p) { if (!p.bagRig || p.bagRig.kind !== 'trolley') { if (!p.bagRig || p.state !== 'sit' || !p.obj) return null; const f = this._bf || (this._bf = {}); f.floor = p.y - p.obj.position.y; return f; }   /* (seated: where the floor is, for the bag set down at feet that may hang) */ const w = p.settleTurn || p.settleGait || (p.leaving && (p.state === 'go' || p.state === 'walk')) || (p.routed && p.state !== 'sit') ? 1 : p.gait ? p.gait.wU : (p.cur && /^walk/.test(p.cur.getClip().name) ? 1 : 0);   /* (a leaver only once they move off: standing still at the door, the parked case glided 0.2 - 0.36 m to the hand with no hand on it - review 64) (stepping round or to a new spot, the case is taken by the handle: left standing, it swept round its owner on the floor untouched - review 52. Waiting at the door to get off, or on a route on or off a train (queuing at the door, the first steps off it - where the tow dipped to 0.75 and back), it is held by the handle too: set down there, it slid 0.34 - 0.95 m across the floor to the hand of the walker who took them over - review 62) */ this._bh = this._bh || {}; this._bh.walk = w; this._bh.lift = !!p.stair; this._bh.turn = !!(p.settleTurn || p.settleGait); this._bh.settle = !p.walking && p.state !== 'walk' && p.state !== 'go'; this._bh.dt = this._bagDt || 1 / 60; return this._bh; }
  /** a case carried up or down the stairs is held up by a bent arm (people review 1: the big case stayed at foot level and ran through the steps) */
  _carryStep(p, dt) { const g = p.gait; if (!g || !p.bagRig || p.bagRig.kind !== 'trolley') return; const c = g.carry || (g.carry = [0, 0]), want = p.stair ? 0.5 : 0; c[0] += (want - c[0]) * (1 - Math.exp(-6 * dt)); if (c[0] < 0.002 && !want) c[0] = 0; }
  /** test hook: set a person's smile by hand (0..1) */
  _smileSet(p, w) { if (p.face) p.face.morphTargetInfluences[0] = w; return !!p.face; }
  /** eyelids (blink.js) for a full-detail clone; the far model has none. Where the eyes are is read once per character. */
  _lids(p, obj) {
    p.lids = null; p.eyes = null; p.face = null; p.mouth = null; const ch = p.char; if (p.lod || !ch.node) return;
    if (ch.made) { madeFace(this.THREE, p, obj, this.blinks !== false && (ch.eyeRig === undefined ? (ch.eyeRig = this._eyeRigOf(ch)) : ch.eyeRig)); return; }
    // the smile (smile.js): one morph target on the character's skin, made once; this clone's skin then carries its own amount of it
    if (ch.smileRig === undefined) { try { ch.smileRig = buildSmile(this.THREE, this._clone(ch, false)) || null; } catch (e) { ch.smileRig = null; } }
    p.face = smileMesh(obj, ch.smileRig);
    p.mouth = p.face ? (obj.userData.mouth !== undefined ? obj.userData.mouth : (obj.userData.mouth = mouthParts(this.THREE, obj, ch.smileRig))) : null;   // (the inside of the mouth, seen when it opens)
    if (this.blinks === false) return;
    if (ch.eyeRig === undefined) { try { ch.eyeRig = eyeRig(this.THREE, this._clone(ch, false)); } catch (e) { ch.eyeRig = null; } }
    p.lids = makeLids(this.THREE, obj, ch.eyeRig); if (!p.blink) p.blink = {};
    p.eyes = makeEyes(this.THREE, obj, ch.eyeRig); if (!p.gaze) p.gaze = {};
  }
  _eyeRigOf(ch) { try { return eyeRig(this.THREE, this._clone(ch, false)); } catch (e) { return null; } }
  /** a T-shirt wearer keeps one chest print and shirt colour (tees.js) for as long as they are on screen, through LOD swaps; given back in _drop */
  _dressTee(p, obj) {
    let tee = false; obj.traverse((m) => { if (m.isMesh && m.material && TEE.test(m.material.name || '')) tee = true; });
    if (!tee) return;
    if (p.print == null) { p.print = takePrint(this.printRng); p.teeColour = teeColour(this.printRng); }
    dressTee(this.THREE, obj, p.print, p.teeColour);
  }
  /** On the street, which has a sun: a body throws its shadow and takes the shade of the houses. Set once as the street was made, it was lost with the first swap to the full model, and nobody ever took
   *  the shade: in a block's shadow they stood in full sun, "pasted onto the paving" (reviews r155, r163). Not the soft parts (hair tips, tattoos, the marks at the feet) */
  _sunlit(o) { if (this.sun) o.traverse((m) => { if (m.isMesh && !/_shadow$/.test(m.name)) { m.receiveShadow = true; m.castShadow = !m.material.transparent && !m.userData.isLining; } }); }
  /** LOD0 (people.glb) near, LOD1 (people_lod.glb, same rig/clips) beyond ~12 m: rebuild the clone and resume the same clip at the same time */
  _swapLod(p, lod) {
    const old = p.obj, par = p.parent, t = p.cur ? p.cur.time : 0, clip = p.curClip, vis = old.visible;
    const fe = p.fadeEnd, fd = p.fadeDur, yF = p.yFrom, pa = p.prevAct, mid = pa && fe && this._clock < fe && fd > 0, prev = mid ? pa.getClip() : null, pt = mid ? pa.time : 0;   // (in the middle of a blend - sitting down, getting up: it carries on across the swap, from where it was)
    par.remove(old); p.mixer.stopAllAction(); p.lod = lod; undressTee(old); const obj = this._clone(p.char, lod); obj.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); this._dressTee(p, obj); this._lids(p, obj);
    obj.traverse((b) => { if (b.isBone) b.userData.restPos = b.position.clone(); });   // (the new body's own rest, as add() takes it: without it a body swapped to the full model mid hand-over kept every untracked bone at the clip's, and the pelvis popped 4 - 7 cm - review 65)
    p.obj = obj; par.add(obj); obj.add(this._blob()); obj.visible = vis; p.mixer = new this.THREE.AnimationMixer(obj); p.act = new Map(); p.cur = null; if (p.gait) { p.gait.rig = null; const gb = this._gaitBody(p.char, lod); if (gb) { p.gait.gb = gb; p.gait.g.body = gb.body; } }   // the gait lives on, on the new skeleton
    if (clip) { this._play(p, clip, 0, p.cur ? 1 : (clip.name.startsWith('walk') ? (p.speed ? p.speed / p.char.walkSpeed : 1) : 1)); if (p.cur) { p.cur.time = t; } }
    if (clip && mid && p.cur) { const o = this._action(p, prev); o.enabled = true; o.play(); o.time = pt; p.fadeEnd = fe; p.fadeDur = fd; p.yFrom = yF; p.prevAct = o; p.manFade = { o, n: p.cur }; this._manFade(p); } p.mixer.update(0.0001); p.dirty = false; if (p.hold) { const r0 = p.hold.rig; p.hold.rig = null; this._holdStep(p, 0, false); const r1 = p.hold.rig; if (r0 && r1 && r0.hasSnap && r0 !== r1) { r1.snap.set(r0.snap); r1.hasSnap = true; } }   /* (the hold goes on from where it was, with the pose it rose from: snapped to its end, the hands jumped 0.18 m at a swap during a put-away - review 62) */ this._place(p, true); this._bagOn(p); this._sunlit(obj); if (mid && p.manFade) this._floorFeet(p);
  }
  /** a blend carried across a model swap, weighted by hand to the end it would have had (three's own cross-fade cannot be resumed part-way) */
  /** how far a clip change has blended, 0..1: eased (smoothstep), so that a limb the two clips put in different places sets off and comes to rest gently. Three's own cross-fade moves the
   *  weights at a constant rate and stops them dead: a hand coming down from a phone clip moved 5 cm a frame and stopped in one frame (review 61). Every clip change is weighted here. */
  _fadeE(p) { const w = Math.min(1, Math.max(0, 1 - (p.fadeEnd - this._clock) / p.fadeDur)); return w * w * (3 - 2 * w); }
  _manFade(p, end = false) {
    const f = p.manFade; if (!f) return; const e = end ? 1 : this._fadeE(p);
    if (f.olds) { f.n.setEffectiveWeight(f.n0 + (1 - f.n0) * e); for (const [a, w0] of f.olds) a.setEffectiveWeight(w0 * (1 - e)); }   // (every clip still showing at the change goes out together: sum of weights stays 1)
    else { f.n.setEffectiveWeight(e); f.o.setEffectiveWeight(1 - e); }
    if (e >= 1) { if (f.o) f.o.setEffectiveWeight(0); p.manFade = null; }
  }
  _action(p, clip) { let a = p.act.get(clip.name); if (!a) { a = p.mixer.clipAction(clip); a.setEffectiveWeight(0); a.play(); p.act.set(clip.name, a); } return a; }
  _play(p, clip, fade = this.crossfade, speed = 1) {
    if (!clip) return; const n = this._action(p, clip), o = p.cur; if (o === n) { n.timeScale = speed; return; }
    n.timeScale = speed; n.enabled = true;
    p.manFade = null;
    if (o && fade > 0) { const olds = []; for (const a of p.act.values()) { a.stopFading(); if (a !== n && a.getEffectiveWeight() > 0) olds.push([a, a.getEffectiveWeight()]); } const n0 = Math.min(1, n.getEffectiveWeight()); n.reset().play(); if (/^walk/.test(clip.name) && /^walk/.test(o.getClip().name)) n.time = ((o.time / o.getClip().duration) % 1) * clip.duration;   /* (walk to walk: the new walk picks up at the old one's point in the stride - started from its own beginning, the two crossfaded half a stride apart and a far body's foot jumped 0.15 - 0.20 m in a frame - review 64) */ p.manFade = { n, n0, olds }; }
    else { for (const a of p.act.values()) { a.stopFading(); if (a !== n) a.setEffectiveWeight(0); } n.setEffectiveWeight(1); }
    p.prevAct = o && fade > 0 ? o : null;
    p.cur = n; p.curClip = clip; p.m = this.measure(p.char, clip); p.dirty = true; p.fadeEnd = o && fade > 0 ? this._clock + fade : 0; p.fadeDur = fade; p.yFrom = p.yOff;
    if (p.manFade) this._manFade(p);   // (until fadeEnd the pose is a blend of two clips: audits leave it alone)
  }
  /** state -> clip choice (idle variants rotate, phone/talk/pole/fidget when the asset has them) */
  _enter(p, state, fade = this.crossfade) {
    const ch = p.char, r = this.rng; p.state = state;
    let cat = 'idle';
    if (state === 'walk' || state === 'go') cat = 'walk';
    else if (state === 'sit') { const sp = ch.pools.sitphone && !(this.phones && (ch.kid || ch.staff)); cat = r() < 0.4 ? (sp ? 'sitphone' : ch.pools.sitalt ? 'sitalt' : 'sit') : (ch.pools.sitalt && r() < 0.35 ? 'sitalt' : 'sit');; if (sp && this.phones && p.hold && p.hold.target > 0 && /^(text|sit)$/.test(p.hold.kind)) cat = 'sitphone'; }   // (someone texting who sits down goes on texting: put away mid-sit, the phone clip's empty hands showed by the face - review 45)   // (children and staff have no phone to hold, so they do not take the pose of holding one)
    else if (state === 'pole') cat = ch.pools.pole ? 'pole' : 'idle';
    else { const x = r(); cat = ch.kid && ch.pools.fidget && x < 0.2 ? 'fidget' : 'idle'; }   // idle poses, or a phone (below): talk/wave/point read as flailing arms
    // (the looking-about and crossed-leg sits hold a hand out wide: with someone in the next seat it rested on their knee - review 28, in 2 of 3 rides)
    if (state === 'sit' && cat === 'sitalt' && this.people.some((o) => o !== p && o.parent === p.parent && o.state === 'sit' && Math.sign(o.x) === Math.sign(p.x) && Math.abs(o.z - p.z) < 0.75)) cat = 'sit';
    if (state === 'sit' && cat === 'sitalt' && this._seatDraped(ch)) cat = 'sit';
    /* nor with anyone on the bench opposite: the benches face each other across a narrow aisle, and a crossed or stretched leg went into the knees of the rider facing
       (blind review r122, shot 06). And someone sitting down opposite one already in such a sit has them draw their legs in to the plain sit */
    if (state === 'sit') { const opp = this.people.filter((o) => o !== p && o.parent === p.parent && o.state === 'sit' && Math.sign(o.x) !== Math.sign(p.x) && Math.abs(o.z - p.z) < 1.1);
      if (cat === 'sitalt' && opp.length) cat = 'sit';
      for (const o of opp) { const alt = o.char && o.char.pools && o.char.pools.sitalt; if (alt && o.curClip && (alt.includes(o.curClip) || /cross/.test(o.curClip.name || ''))) this._enter(o, 'sit', fade); } }   // (a skirt draped on the seat was settled in the plain sit: crossed legs would go through it)
    let clip = (cat === 'walk' && this.gaitOn && this._plainWalk(ch)) || this._clip(ch, cat) || this._clip(ch, state === 'sit' ? 'sit' : 'idle') || ch.pools.idle[0];
    if (state === 'pole' && p.poleClip && (ch.pools.pole || []).includes(p.poleClip)) clip = p.poleClip;   // (the clip the rider was placed for: the other one puts the other hand up, in the air)
    if (clip && /cross/.test(clip.name) && (/pencil|midi/.test(ch.outfit) || (p.bag && p.bag.kind))) clip = this._clip(ch, 'sit') || clip;   // (nor does anyone with a bag standing at their feet: the crossed leg went through it - review 8)   // (a pencil skirt does not cross its legs: it split into flaps - review 5)
    // Standing: the quiet stance is the rule. The other idle clip is a gesture of the whole right arm (the forearm swings through 109 degrees); looped for a whole bout, on a
    // platform of people, it read as arms waving about. It is now an occasional single gesture: one pass of the clip, then back to the quiet stance.
    let once = false;
    if (cat === 'idle' && state !== 'sit' && ch.pools.idle.length > 1) { const quiet = ch.pools.idle.find((c) => /idle_a$/.test(c.name)) || ch.pools.idle[0]; if (clip !== quiet) { if (p.cat === 'idle' && p.curClip === quiet && r() < 0.12 && !(p.bag && p.bag.hand) && !/piper/.test(ch.id)) once = true; else clip = quiet; } }   // (no arm-sweeping gesture with a bag in the hand: it swung the bag up to the chest)
    if (cat === 'fidget') once = true;
    const use = this.phones ? this._phoneUse(p, state, cat) : null;   // who is on a phone: it takes the body of the stock phone clip (head down, or to the ear) and the arms of hold_three.js
    if (use && use.clip) clip = use.clip;
    if (!use && p.hold && p.hold.w > 0 && fade > 0) fade = Math.max(fade, HOLD_OUT + 0.1);
    const armUp = (c) => !!c && /phone|hold_(pole|rail)/.test(c.name);   // clips with a hand up by the face or on a pole
    if (fade > 0 && cat !== 'walk' && clip !== p.curClip && (armUp(clip) || armUp(p.curClip))) fade = Math.max(fade, 0.9);   // (in or out of one, the clip's arm swing is the motion, and 0.3 s moved the hand 0.4 - 0.65 m at 3.1 - 3.8 m/s: a phone put away, a call taken, a pole reached for - review 70)
    if (fade > 0 && clip && /hold_(pole|rail)/.test(clip.name) && !(p.curClip && /hold_(pole|rail)/.test(p.curClip.name))) fade = Math.max(fade, 0.8);   // (reaching up for a pole: the hand rose 0.6 m in a third of a second, 3.8 m/s - review 70)
    if (!use && p.hold && fade > 0) p.hold.out = Math.max(HOLD_OUT, fade);   // (out of a phone clip with the hold already gone: the arm came down from the ear in 0.3 s, the hand at 3.1-3.6 m/s - review 70)   // ... nor may the hold let go faster than the clip's arms come down (a 1 s sit: they showed empty by the face for half a second - review 45)   // the phone goes away: the clip's own arms (up by the face, in the stock phone clips) must not drop faster than the hold lets go of them
    const was = p.cat, m0 = p.m;
    this._play(p, clip, fade, cat === 'walk' ? (p.speed ? p.speed / ch.walkSpeed : 1) : 0.9 + r() * 0.2);
    // Walking off from a standing pose: remember the pose that was left. Until the gait has the legs, the height of the body is a blend of that pose's and the gait's (_yOffset); the
    // walk clip being faded in is no part of it: its lowest sole is 12-59 mm lower than any standing clip's (30 characters, every idle / fidget / pole clip; median 28 mm for the idle ones),
    // and the body is placed to put the lowest sole of the clip it is in on the floor, so it hopped 9-25 mm (median 15) at the first step and came back down once the gait had the legs.
    p.cat = cat; if (cat !== 'walk') p.mFrom = null; else if (was !== 'walk') p.mFrom = m0 && was && !was.startsWith('sit') ? m0 : null;
    p.stateT = 0; p.nextT = cat === 'walk' ? 1e9 : once && !use ? clip.duration : 6 + r() * 14; if (use) p.nextT = use.dur; if (cat === 'walk') p.homeYaw = null;
    this._holdTo(p, use);
  }
  // ------------------------------------------------------------------ phones (hold.js: the maths, hold_three.js: the skeleton, phone.js: the phone)
  /** Does this person spend this bout on a phone? Seated: the stock sit_phone clip (cat 'sitphone', already chosen) with a phone in the hands. Standing grown-ups: PHONE_USE of the idle bouts,
   *  a call PHONE_CALL of those, otherwise typing / reading. Walking, riding a pole and children (their arms and eye-lines are not the adults') do not. null, or { kind, clip, dur }. */
  _phoneUse(p, state, cat) {
    const ch = p.char, pr = this.prng;
    if (state === 'sit') return cat === 'sitphone' && !ch.kid && !ch.staff ? { kind: 'sit', clip: null, dur: 8 + pr() * 14 } : null;   // (not with a bag on the lap: the hands and the phone went into it - review 8)
    if (state !== 'stand' || cat !== 'idle' || ch.kid || ch.staff || !ch.pools.phone || pr() >= PHONE_USE) return null;
    const call = pr() < PHONE_CALL, want = call ? /phone_call$/ : /phone_stand$/, find = (a) => a && a.find((c) => want.test(c.name));
    const clip = find(ch.pools.phone) || find(ch.pools0 && ch.pools0.phone); if (!clip) return null;
    const dur = 8 + pr() * 14; if ((p.bag && p.bag.hand) || /piper/.test(ch.id)) return null;   // (a bag in a hand, or the pipes: no phone at all - review 2 saw a holdall hung from the texting hand and a call taken over the pipes; the draws are made all the same)
    return { kind: call ? 'call' : 'text', clip, dur };
  }
  /** start, change or end a person's phone bout (the arms are blended in and out by _holdStep; a change of kind lowers the arms first) */
  _holdTo(p, use) {
    let h = p.hold;
    if (!use) { if (h) { h.target = 0; h.next = null; } return; }
    if (!h) h = p.hold = { kind: use.kind, w: 0, target: 1, next: null, rig: null, variant: Math.floor(this.prng() * PHONE_VARIANTS), cap: false };
    else if (h.kind === use.kind || h.w <= 0.02 || /^(text|sit)$/.test(h.kind) && /^(text|sit)$/.test(use.kind)) { h.kind = use.kind; h.target = 1; h.next = null; } else { h.next = use.kind; h.target = 0; return; }   // (texting standing and seated hold the phone 2-3 cm apart: sitting down, the phone stays out - lowered and raised again, the stock sit_phone clip's empty hands showed between - review 45)
    // the phone is coming out: take the arms as they are NOW, before the animation starts blending in the stock phone clip, so that the first frame of that blend (which swings the hands a tenth
    // of the way to the face) is not shown either: the arms rise from this pose
    if (h.w <= 0.02 && !h.dead && p.obj) {
      if (!h.rig || h.rig.obj !== p.obj) { h.rig = new HoldRig(this.THREE, p.obj, h.variant); if (!h.rig.ok) { h.dead = true; return; } }
      h.rig.capture(); h.cap = true;
    }
  }
  /** the piper's hands on the pipes, over whatever the clip and the gait have the arms doing (hold_three.js, PipeRig) */
  /** a rider's hand closed on the pole they were placed at (hold_three.js, GripRig), over whatever the clip and the gait have the arm doing; it comes on and goes off over GRIP_T */
  _gripStep(p, dt, snap) {
    const on = p.state === 'pole' && p.poleAt && p.poleHand != null && p.cur && /hold_pole/.test(p.cur.getClip().name) && !p.tween && !p.leaving; let g = p.grip; if (!on && !g) return; if (!p.obj) return;
    if (on && (!g || g.obj !== p.obj || g.pole !== p.poleAt)) { const rig = new GripRig(this.THREE, p.obj); g = p.grip = { rig, obj: p.obj, pole: p.poleAt, s: p.poleHand === 0 ? 'l' : 'r', h: null, w: g && g.obj !== p.obj ? g.w : snap || !(p.poseFrom || p.fadeEnd > this._clock) ? 1 : 0 }; }
    if (!g.rig.ok || g.obj !== p.obj) { if (!on) p.grip = null; return; }
    g.w = Math.max(0, Math.min(1, g.w + (on ? dt : -dt) / GRIP_T)); if (!on && (g.w <= 0 || snap)) { p.grip = null; return; }
    const T = this.THREE, o = p.obj, M = this._gm || (this._gm = new T.Matrix4()), v = this._gv || (this._gv = new T.Vector3()), P = g.pole; o.updateMatrix(); M.copy(o.matrix).invert();
    const at = (h) => { v.set(P.x + (P.slant ? P.slant(h) : 0), p.y + h, P.z).applyMatrix4(M); return [v.x, v.y, v.z]; };   /* (the pole at height h over the floor, in the clone's frame) */
    if (g.h == null) { const m = this.measure(p.char, p.cur.getClip()), y = m.grip[g.s][1] - m.minY; g.h = g.rig.height(g.s, at, 0, Math.min(1.62, y)); if (g.h == null) { g.rig.ok = false; return; } }
    const Q = at(g.h), a = G.nrm(G.sub(at(g.h + 0.05), at(g.h - 0.05))); g.rig.apply(g.s, Q, a, 0.019, g.w);
  }
  _pipeStep(p) { if (!/piper/.test(p.char.id) || !p.obj) return; if (!p.pipeRig || p.pipeRig.obj !== p.obj) p.pipeRig = new PipeRig(this.THREE, p.obj); const h = p.poleHand; p.pipeRig.apply(p.state !== 'pole' ? null : h === 0 || h === 'l' ? 'l' : h === 1 || h === 'r' ? 'r' : /rail/.test(p.cur ? p.cur.getClip().name : '') ? 'l' : 'r'); }
  /** One frame of the hold, after the mixer and the gait: ramp its weight, and lay the arms over the pose. snap = the person is not being animated (far, or a one-off pose): no ramp, the weight is the target. */
  _holdStep(p, dt, snap) {
    const h = p.hold; if (!h || h.dead) return; const w0 = h.w;
    h.w = snap ? h.target : h.target > h.w ? Math.min(h.target, h.w + dt / HOLD_IN) : Math.max(h.target, h.w - dt / (h.out || HOLD_OUT)); if (h.target > 0) h.out = null;
    if (h.w <= 0 && h.next) { h.kind = h.next; h.next = null; h.target = 1; if (snap) h.w = 1; }
    if (h.w <= 0) { if (h.rig) h.rig.hide(); return; }
    if (!h.rig || h.rig.obj !== p.obj) { h.rig = new HoldRig(this.THREE, p.obj, h.variant); if (!h.rig.ok) { h.dead = true; return; } }
    if (w0 <= 0) { if (h.cap) h.cap = false; else h.rig.capture(); }   // the arms rise from the pose they were in when the phone came out (taken in _holdTo), not from the stock phone clip's (which swings the hands to the face on its own, fast)
    h.rig.apply(h.kind, h.w * h.w * (3 - 2 * h.w), h.target > 0);   // eased
  }
  /** phones on or off (off: whoever holds one lets go) */
  setPhones(on) { this.phones = !!on; if (!on) for (const p of this.people) if (p.hold) { p.hold.target = 0; p.hold.next = null; p.dirty = true; } }   // (dirty: someone far away, who is not being animated, lets go on the next frame too)
  /** feet exactly on the surface (p.y): lowest sole over the clip sits on it; seated: pelvis contact on the seat top (p.seatY) */
  _yOffset(p) {
    const m = p.m; if (!m) return 0;
    if (p.state === 'sit' && p.seatY != null) {
      const o = this._sitOff(m, p.seatY - p.y);
      // drawn on the far model, the soles are that model's: in a knees-up clip baked on one rig they can sit 5 cm lower on the other (review 70: elder_shorts' feet 5 cm through the car floor for 15 s)
      if (p.lod && p.curClip && p.char.node && p.char.lodNode) return Math.max(o, -this.measure(p.char, p.curClip, true).minY);
      return o;
    }
    const gs = p.gait, b = p.mFrom || m;   // (b: the pose the person is walking out of while the gait takes the legs over - see _enter - otherwise the clip they are in)
    if (gs && gs.wL > 0) return -b.minY * (1 - gs.wL) - gs.gb.sole * gs.wL;   // under the gait the soles are where the gait puts them (the body is NOT lifted to hide a captured stride's feet)
    if (p.mFrom && this._gaitDue(p)) return -p.mFrom.minY;   // the first walking frame: the gait is made after the person has been placed, and is about to have the legs
    if (!gs && p.poseFrom && p.poseFrom.feet && this.gaitOn) { const gb = this._gaitBody(p.char, p.lod); if (gb) return -gb.sole; }   // handed over standing on the old body's feet: the gait takes the legs at full weight next frame, so the body stands on its soles now (placed by the clip's lowest point first, the body rose 4 - 5 cm in one frame with the feet held, and sank back - review 65's boarder pop)
    return -m.minY;
  }
  /** will the gait take this person's legs? (it is on, they are animated people, and the rig is one it can drive; a rig not yet looked at counts: _gaitStep looks at it next) */
  _gaitDue(p) { return this.gaitOn && !p.static && p.char[p.lod && p.char.lodNode ? 'gbLo' : 'gbHi'] !== null; }
  /** pelvis on the seat top; if that would push the shoes through the floor, shoes win; if the feet would hang, sink the pelvis SIT_SINK more into the cushion (_legsDown has brought them as low as the legs go) */
  _sitOff(m, seatRel) { const yA = seatRel - m.contact, feet = yA + m.minY; return feet < 0 ? -m.minY : yA - Math.min(feet, SIT_SINK); }
  /** the haggis of PET_OWNER: follows where its owner was drawn last frame, in the owner's own group; the lead runs to the owner's left hand */
  _petStep(p, dt) {
    const pet = p.pet, o = p.obj, par = o.parent; if (!par) return;
    if (pet.root.parent !== par) { par.add(pet.root); par.add(pet.lead); if (pet.lead2) par.add(pet.lead2); pet.h.v = null; }
    const vis = o.visible && !p.hidden; pet.root.visible = pet.lead.visible = vis; if (pet.lead2) pet.lead2.visible = vis;
    const near = []; for (const q of this.people) if (q !== p && q.obj && q.obj.parent === par && Math.abs(q.obj.position.x - pet.h.x) < 1 && Math.abs(q.obj.position.z - pet.h.z) < 1) { near.push({ x: q.obj.position.x, z: q.obj.position.z }); if (q.state === 'sit') near.push({ x: q.obj.position.x - Math.sin(q.yaw) * 0.45, z: q.obj.position.z - Math.cos(q.yaw) * 0.45 }); }   /* (and a seated rider's feet, half a metre in front: review 32 had it inside a foot for 68 s) */
    followStep(pet.h, { x: o.position.x, z: o.position.z, yaw: p.yaw, sit: p.state === 'sit' }, dt, near, (h) => { if (!p.yAt && this.floor && !this._onFloor(h.x, h.z, 0.15)) { const f = this._toFloor(h.x, h.z, 0.15); h.x = f.x; h.z = f.z; } });   // (on the platform, never in a wall: review 33 had it 60 s inside the wall behind its owner)
    poseHaggis(pet, p.yAt ? p.yAt(pet.h.x, pet.h.z) : p.y);   // (on the stairs, on the tread under it, not at its owner's height: review 33 saw it 0.6 m under the steps)
    if (pet.hand === undefined || pet.handOf !== o) { pet.handOf = o; pet.hand = null; o.traverse((b) => { if (b.isBone && /hand_l$/.test(b.name) && !pet.hand) pet.hand = b; }); }
    const v = this._v;
    if (pet.hand) { o.updateWorldMatrix(true, false); pet.hand.updateWorldMatrix(true, false); par.updateWorldMatrix(true, false); pet.hand.getWorldPosition(v); par.worldToLocal(v); } else v.set(o.position.x, p.y + 0.8, o.position.z);
    poseLead(pet, v.x, v.y, v.z);
  }
  _place(p, snap) {
    const tgt = this._yOffset(p);
    // into or out of a sit the body's height follows the pose's own blend: eased in a quarter of a second, the body sat down before the legs had bent (the feet 22 - 28 cm under
    // the floor) and stood up before they had straightened (the feet 10 - 12 cm off it) - review 44
    if ((!snap || p.manFade) && p.yFrom != null && p.fadeEnd && this._clock < p.fadeEnd && p.fadeDur > 0 && (p.state === 'sit' || p.wasSit)) { const w = this._fadeE(p); p.yOff = p.yFrom + (tgt - p.yFrom) * w; }
    else p.yOff = snap || p.yOff == null ? tgt : p.yOff + (tgt - p.yOff) * 0.25;
    if (!(p.fadeEnd && this._clock < p.fadeEnd)) p.wasSit = p.state === 'sit';
    let x = p.x, z = p.z;
    if (p.state === 'sit' && p.m) { // hips over the seat position (not the root): root = seat - R(yaw) * hipsLocalXZ
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), hx = p.m.hips[0], hz = p.m.hips[2]; x -= c * hx + s * hz; z -= -s * hx + c * hz;
    }
    if (p.rootOff && p.poseFrom) { const u = Math.min(1, p.poseT / POSE_FADE), w = 1 - u * u * (3 - 2 * u); x += p.rootOff.x * w; z += p.rootOff.z * w; }   // (handed over a little way from where they stood: drawn there first, then eased across)
    p.obj.position.set(x, p.y + p.yOff, z); p.obj.rotation.set(0, p.yaw, 0);
  }
  /** the first-person user (crowd-group local frame): nobody spawns within 2.5 m or in the near view cone, and people step around them */
  setWalker(x, z, yaw, on = true, eyeY = null) { this.walker = on ? { x, z, yaw, eyeY: eyeY == null ? undefined : eyeY } : null; }
  _nearWalker(x, z, R, cone) {
    const w = this.walker; if (!w) return false; const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz); if (d < R) return true;
    if (cone && d < cone) { const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw); if ((dx * fx + dz * fz) / (d || 1) > Math.cos(1.15)) return true; }   // inside ~66 deg of the view direction
    return false;
  }
  _free(x, z, r, self) {
    if (!this._onFloor(x, z)) return false;
    if (this._nearWalker(x, z, 0.75 + r * 0.5, 0)) return false;
    for (const a of this.avoid) if (x > a.x0 - r && x < a.x1 + r && z > a.z0 - r && z < a.z1 + r) return false;
    for (const q of this.people) if (q !== self && !q.hidden && q.obj && !q.static && (q.x - x) ** 2 + (q.z - z) ** 2 < 0.45 * 0.45) return false;
    return true;
  }
  // ------------------------------------------------------------------ colliders
  /** The station's floor footprint: people may only stand on the platform slabs (never over the tracks / bore / hall walls) and never inside obstacles. */
  setWorld(zones, obstacles) { this.floor = (zones || []).filter((z) => z.name === 'platform'); this.solid = obstacles || []; }
  /** Doorways of a train standing with its doors open: strips of floor from the platform edge into the car, which only passengers on their way on or off (mode 'go') may use.
   *  Without them boarders stopped and vanished on the platform edge and alighters appeared there. When the doors close, anyone still in a doorway is aboard and is removed. */
  setBays(bays) {
    const had = this.bays && this.bays.length, old = this.bays; this.bays = bays || [];
    if (this.bays.length) { this._exitBays = null; for (const q of this.people) if (!q.bayOut || !this._offSlab(q.x, q.z)) q.bayOut = null; }   /* (kept while still off the slabs: the other face of an island platform opening its doors cleared it, and one 0.25 m out stood over the track - review 81 follow-up) */ else if (had) this._exitBays = old;   // (the doorways of a train that has shut its doors stay floor for anyone still in one, until they have walked off: see below)
    if (had && !this.bays.length && this.floor && this.floor.length) for (let i = this.people.length - 1; i >= 0; i--) { const q = this.people[i]; if (q.static || !q.obj || q.stair) continue; this._goNow = false; this._exitNow = false; if (!this._onFloor(q.x, q.z, 0)) {
      // a boarder is aboard (their onArrive puts them in the car); anyone else - someone getting off - steps back on to the platform edge and goes on from there,
      // rather than vanish in the doorway as it shuts (review 22: 4 a run removed in view)
      if (!q.onArrive && q.obj.visible && !q.hidden) { let bx = q.x, bz = q.z, bd = 1e9; for (const f of this.floor) { const x = Math.min(f.x1 - 0.3, Math.max(f.x0 + 0.3, q.x)), z = Math.min(f.z1 - 0.3, Math.max(f.z0 + 0.3, q.z)), d = (x - q.x) ** 2 + (z - q.z) ** 2; if (d < bd) { bd = d; bx = x; bz = z; } }
        q.bayOut = true; if (q.tx == null || q.mode === 'stand') { q.mode = 'walk'; q.revert = 'stand'; q.tx = bx; q.tz = bz; q.stopHere = true; q.wait = 0; q.sp = 0; q.stuckT = 0; q.bestD = 1e9; this._enter(q, 'walk'); } continue; }   // (they walk off it: put there in one frame, review 34 saw a woman jump 0.82 m)
      if (q.onArrive) q.onArrive(q, false); this._drop(q); this.people.splice(i, 1); } }
  }
  _floors() { return this._goNow && this.bays && this.bays.length ? this.floor.concat(this.bays) : this._exitNow && (this._exitBays || (this.bays && this.bays.length)) ? this.floor.concat(this._exitBays || this.bays) : this.floor; }   /* (one walking off a doorway may use it while the doors are still open, too: a boarder kept there during the dwell - review 81) */
  /** off the platform slabs themselves, whatever doorways are open (release() asked _onFloor during the boarder's own update, which counts the doorways, so the walk off never fired - review 81) */
  _offSlab(x, z) { if (!this.floor || !this.floor.length) return false; for (const f of this.floor) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return false; return true; }
  /** how far (x, z) is from the platform slabs (0 on them) */
  _slabD(x, z, p) { let bd = 1e9; for (const f of this._slabOf(p)) bd = Math.min(bd, Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.z0 - z, 0, z - f.z1))); return bd; }
  /** the nearest point on the platform slabs (inset m), never in a doorway */
  _slab(x, z, m, p) { const S = this._slabOf(p); if (p && p.slabP && S.length === 1) { x = p.slabP.x; z = p.slabP.z; } /* aim across from the doorway: straight for the slab went into the wall between doors (review 81 follow-up) */ let best = { x, z }, bd = 1e9; for (const f of S) { const cx = Math.min(f.x1 - m, Math.max(f.x0 + m, x)), cz = Math.min(f.z1 - m, Math.max(f.z0 + m, z)), d = (cx - x) ** 2 + (cz - z) ** 2; if (d < bd) { bd = d; best = { x: cx, z: cz }; } } return best; }
  /** the slab a person off the platform goes back to: the one beside the doorway nearest them (remembered), not merely the nearest - at Buchanan Street the far face is walled, and a boarder
   *  released mid-car went for it and stood against the wall over the track - review 81 follow-up */
  _slabOf(p) { const F = this.floor || []; if (!p || F.length < 2) return F; if (p.slabF && F.includes(p.slabF)) return [p.slabF]; const B0 = this.bays && this.bays.length ? this.bays : this._exitBays, B = (B0 || []).filter((b) => F.some((f) => b.x0 <= f.x1 && b.x1 >= f.x0 && b.z0 <= f.z1 && b.z1 >= f.z0)); if (!B.length) return F;   /* (doorways only: the car aisles touch no slab, and mid-car the aisle was the nearest bay - its centre is as near the walled face as the open one, review 82) */
    const dR = (r, x, z) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)); let bb = B[0]; for (const b of B) if (dR(b, p.x, p.z) < dR(bb, p.x, p.z)) bb = b;
    const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2; let ff = F[0]; for (const f of F) if (dR(f, cx, cz) < dR(ff, cx, cz)) ff = f; p.slabF = ff; p.slabP = { x: cx, z: cz }; return [ff]; }
  _onFloor(x, z, m = 0.22) {
    const F = this.floor && this._floors(); if (!F || !F.length) return true;
    let ok = false; for (const f of F) if (x >= f.x0 + m && x <= f.x1 - m && z >= f.z0 + m && z <= f.z1 - m) { ok = true; break; }
    if (!ok) return false;
    for (const o of this.solid || []) { const cx = Math.min(o.x1, Math.max(o.x0, x)), cz = Math.min(o.z1, Math.max(o.z0, z)); if ((x - cx) ** 2 + (z - cz) ** 2 < 0.25 * 0.25) return false; }
    return true;
  }
  /** nearest point on the platform slab (inset by m): where a streaming passenger heads for when its real destination (stairs, train door) is off the slab */
  _toFloor(x, z, m = 0.3, go = false) {
    const g0 = this._goNow; if (go) this._goNow = true; const F = this.floor && this._floors(); this._goNow = g0; if (!F || !F.length) return { x, z };
    let best = null, bd = 1e9;
    for (const f of F) { const cx = Math.min(f.x1 - m, Math.max(f.x0 + m, x)), cz = Math.min(f.z1 - m, Math.max(f.z0 + m, z)), d = (cx - x) ** 2 + (cz - z) ** 2; if (d < bd) { bd = d; best = { x: cx, z: cz }; } }
    return best;
  }
  /** Safety net only - steering (`_step`) keeps people apart. Bodies that genuinely overlap are eased apart slowly and in small amounts. R is below the 0.45 m
   *  clearance the steering keeps, so the two never fight, and the push is capped so nobody is ever visibly shoved or made to glide. */
  _separate(dt) {
    const P = this.people, R = 0.42, k = Math.min(1, dt * 8), cap = 0.45 * dt;   // (0.42, was 0.38: two strangers stood 0.27-0.29 m pelvis to pelvis for 3 s, review 76 - the stride's sway takes 5-8 cm off the root gap)
    for (let i = 0; i < P.length; i++) {
      const a = P[i]; if (a.static || a.hidden || !a.obj || (a.delay > 0)) continue;
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j]; if (b.static || b.hidden || !b.obj || (b.delay > 0)) continue;
        let dx = b.x - a.x, dz = b.z - a.z; const d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
        let d = Math.sqrt(d2); if (d < 1e-4) { dx = Math.cos(i * 2.4); dz = Math.sin(i * 2.4); d = 1; }
        const push = Math.min((R - d) * 0.5 * k, cap), ux = dx / d * push, uz = dz / d * push;
        if (this._onFloor(a.x - ux, a.z - uz, 0.12)) { a.x -= ux; a.z -= uz; }
        if (this._onFloor(b.x + ux, b.z + uz, 0.12)) { b.x += ux; b.z += uz; }
      }
    }
  }
  /** What the crowd knows of the platform it stands on (crowd frame): { edgeX, S (+1: the platform lies on the +x side of its edge), backX | null (the wall behind, none on an
   *  island), doors: [z] (where the doors stop), entrances: [{x,z}], board: {x,y,z} | null, trainZ: null | z of the train running in, fromZ: 0 | +-1 (the end trains come
   *  from), due: 0..1 }. Set by the game (index.js); the last three change as trains come and go. */
  setSite(site) { this.site = site || null; }
  /** the way someone waiting faces: the track, give or take */
  _faceTrack() { const s = this.site; return (s ? s.S : 1) * Math.PI / 2 + (this.rng() - 0.5) * 1.1; }
  /** A place to wait (waiting.js): the best of a handful of free places in the rect. late 0..1: how soon the train is as this person comes on to the platform; from: where they come from. */
  _waitSpot(rect, opts = {}) {
    const s = this.site, cands = [], self = opts.self || null;
    for (let k = 0; k < 60 && cands.length < 24; k++) { const x = rect.x0 + this.rng() * (rect.x1 - rect.x0), z = rect.z0 + this.rng() * (rect.z1 - rect.z0); if (this._free(x, z, 0.3, self) && !(opts.clearOfUser && this._nearWalker(x, z, 2.5, 3.6))) cands.push({ x, z }); }
    // nobody waits at the foot of a stair: they walk on, clear of the way down for those behind (review 20: 16 of 81 newcomers stopped within 1 m of the last step)
    const feet = ((s && s.entrances) || []).concat(opts.from ? [opts.from] : []), clear = cands.filter((c) => feet.every((f) => Math.hypot(c.x - f.x, c.z - f.z) > 2.2));
    if (clear.length) cands.splice(0, cands.length, ...clear);
    const others = []; for (const q of this.people) if (q !== self && q.obj && !q.static && !q.hidden) { const e = q.arriving && q.path && q.path.length ? q.path[q.path.length - 1] : q.arriving || (q.mode === 'walk' && q.tx != null) ? { x: q.tx, z: q.tz } : q; others.push({ x: e.x, z: e.z }); }   // (someone on the way to a place has taken it)
    const ctx = { others, late: opts.late || 0, wallLover: this.rng(), entrance: opts.from || null };
    if (s) { ctx.edgeDist = (x) => Math.abs(x - s.edgeX); if (s.backX != null) ctx.backDist = (x) => Math.abs(s.backX - x); ctx.doors = s.doors; if (!ctx.entrance && s.entrances && s.entrances.length) ctx.entrance = s.entrances[Math.floor(this.rng() * s.entrances.length)]; }
    return chooseSpot(cands, ctx, this.rng);
  }
  /** the people already waiting when the player comes on to the platform: standing where people stand (see _waitSpot), facing the track */
  populate(n, rect, y, avoid = []) {
    this.avoid = avoid;
    for (let i = 0; i < n && this.people.length < this.max - this.reserve; i++) {
      const c = this._waitSpot(rect, { clearOfUser: true, late: this.rng() ** 2 * 0.5 }); if (!c) continue;
      this.add({ x: c.x, z: c.z, y, yaw: this._faceTrack(), mode: 'stand', rect, speed: 0.9 + this.rng() * 0.35, wait: 0, restT: 40 + this.rng() * 160 });
    }
  }
  /** Someone comes on to the platform to wait for a train: down the stairs (route: points in the crowd frame, each { x, z, rail?, speed? }; yAt(x, z) the height of the
   *  floor along it), then across the platform to a place to wait, where they stop and stand. Without a route they start at `from`. Returns the person, or null. */
  arrive(rect, y, o = {}) {
    if (this.people.length >= this.max - this.reserve) return null;
    const route = o.route || [], from = route.length ? route[route.length - 1] : o.from, start = route.length ? route[0] : o.from;
    const c = this._waitSpot(rect, { late: o.late || 0, from }); if (!c) return null;
    const path = route.slice(1).map((q) => ({ ...q, rail: true, stair: true })).concat([{ x: c.x, z: c.z, speed: 1.0 + this.rng() * 0.3 }]), first = path.shift();
    const p = this.add({ x: start.x, z: start.z, y: o.yAt ? o.yAt(start.x, start.z) : y, yaw: Math.atan2(-(first.x - start.x), -(first.z - start.z)), mode: 'go', tx: first.x, tz: first.z, rail: !!first.rail, stair: !!first.stair, ty: y, speed: first.speed || o.speed || 0.7, delay: o.delay || 0, path, onArrive: () => 'keep', arriving: true, yAt: o.yAt || null, rect });
    if (!p.obj) return null;
    if (p.delay > 0) { p.hidden = true; p.obj.visible = false; }
    return p;
  }
  /** Passengers who step off a train / come down the stairs and vanish at the far end. Both ends are clamped onto the platform slab (the stairs and the train are
   *  off it), and `delay0 + i * 0.5` staggers the batch so it never appears stacked on one spot. */
  stream(from, to, n, y0, y1, spread = 0.4, delay0 = 0) {
    for (let i = 0; i < n && this.people.length < this.max; i++) {
      const f0 = this._toFloor(from.x + (this.rng() - 0.5) * spread, from.z + (this.rng() - 0.5) * spread, 0.3, true), f1 = this._toFloor(to.x + (this.rng() - 0.5) * spread, to.z + (this.rng() - 0.5) * spread, 0.3, true);
      const p = this.add({ x: f0.x, z: f0.z, y: y0, yaw: Math.atan2(-(f1.x - f0.x), -(f1.z - f0.z)), mode: 'go', tx: f1.x, tz: f1.z, ty: y1, speed: 1.1 + this.rng() * 0.3, delay: delay0 + i * 0.5 + this.rng() * 0.6 });
      if (p.obj) { p.hidden = true; p.obj.visible = false; }
    }
  }
  /** platform people walk to the train doors and wait there (queue); board() sends them in when the doors open */
  queue(n, slots) {
    const cand = this.people.filter((q) => !q.static && q.obj && q.mode !== 'go' && q.mode !== 'queue'); const used = [];
    for (const s of slots) { if (used.length >= n) break; let best = null, bd = 1e9; for (const q of cand) { if (used.includes(q)) continue; const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < bd) { bd = d; best = q; } } if (!best) break;
      const f = this._toFloor(s.x, s.z, 0.3);
      used.push(best); best.revert = null; best.mode = 'queue'; best.tx = f.x; best.tz = f.z; best.qyaw = s.yaw; best.slot = { x: f.x, z: f.z, yaw: s.yaw }; best.speed = Math.max(best.speed || 1, 1); best.wait = 0; best.blockT = 0; best.bestD = 1e9; best.stuckT = 0; this._enter(best, 'walk'); }
    return used.length;
  }
  /** the doors are open: everyone in the queue steps in, one after another (they keep idling in the line until their turn, then walk) */
  board(door, delayStep = 0.35) {
    let i = 0;
    for (const q of this.people) if (q.mode === 'queue') {
      q.mode = 'go'; q.revert = null; q.delay = i++ * delayStep + this.rng() * 0.3; { const d = this._toFloor(door(q).x, door(q).z, 0.25, true); q.tx = d.x; q.tz = d.z; }
      q.speed = 1.1 + this.rng() * 0.3; q.hidden = false; q.goStarted = false;
    }
    return i;
  }
  /** seated / standing passengers riding in a car: slots in the parent's (car group) frame: seated {x,y,z,yaw,seatY,mode:'sit'} (x,z = pelvis position),
   *  standing {x,y,z,yaw,mode:'stand'|'pole', maxH} (maxH = tallest allowed person: headroom(x) - 0.08) */
  seat(parent, slots) {
    const made = [];
    for (const s of slots) {
      if (this.people.length >= this.max) break;
      const f0 = s.fit ? s.fit : s.mode !== 'sit' && s.ceilAt ? (c) => this._fitsStandAt(c, s) : (s.mode === 'sit' ? (c) => this._canSit(c, s) : null);
      const filter = s.mode === 'sit' ? f0 : (c) => !c.kid && (!f0 || f0(c));   // (a child does not stand alone in a car, at a pole or anywhere else: review 33 saw girl_school_kilt by herself at a pole)
      const p = this.add({ ...s, static: true }, parent, filter); if (p.obj) made.push(p);
    }
    return made;
  }
  /** a person whose legs do not fit the seat's height. Shorter than it is high: _legsDown. Longer: they sit as a tall person does on a low seat, knees up. Each sit clip is baked again for them (once, for the first
   *  seat height asked) with both thighs pitched up about the pelvis's own side-to-side axis and the calves turned back, so each shin keeps its slope and the soles stay
   *  flat while they rise to the floor. Up to 32 degrees; past that, or with no thigh/calf keys, the clip is left as it was (and the feet test may still stand them) */
  _kneesUp(c, seatRel) {
    if (c.kneeSeat !== undefined) return; c.kneeSeat = seatRel;
    for (const cat of ['sit', 'sitalt', 'sitphone']) if (c.pools[cat]) c.pools[cat] = c.pools[cat].map((clip) => {
      const gap = (m) => seatRel - m.contact + m.minY;   // soles' height over the floor with the pelvis on the seat (< 0: through it)
      const d0 = gap(this.measure(c, clip));
      if (d0 > 0.004) { const nc = this._legsDown(c, clip, d0, cat !== 'sitphone'); if (nc) { this.meas.delete(c.id + ':' + clip.name); this.meas.delete(c.id + ':' + clip.name + ':L'); } return nc || clip; }
      if (d0 > -0.012) return clip;
      let lo = 0, hi = 45 * Math.PI / 180, best = null;
      for (let it = 0; it < 7; it++) { const a = (lo + hi) / 2, nc = this._kneeClip(c, clip, a); if (!nc) return clip; this.meas.delete(c.id + ':' + clip.name); const d = gap(this.measure(c, nc)); this.meas.delete(c.id + ':' + clip.name);
        if (d > -0.012) { best = nc; hi = a; } else lo = a; }
      if (!best) { const nc = this._kneeClip(c, clip, hi); this.meas.delete(c.id + ':' + clip.name); if (nc && gap(this.measure(c, nc)) > d0 + 0.01) best = nc; }   // (not all the way: still better than as it was)
      this.meas.delete(c.id + ':' + clip.name); this.meas.delete(c.id + ':' + clip.name + ':L'); return best || clip;
    });
    for (const cat of ['sit', 'sitalt']) if (c.pools[cat]) c.pools[cat] = c.pools[cat].map((clip) => { const nc = this._lapHands(c, clip); if (nc) { this.meas.delete(c.id + ':' + clip.name); this.meas.delete(c.id + ':' + clip.name + ':L'); } return nc || clip; });
  }
  /** hands laid on the far model's coarse lap before the full one had loaded (up to 3 cm out on it): laid again, the new angles written into the clips already playing */
  _relap(c) {
    if (c.node) for (const cat of ['sit', 'sitalt']) for (const clip of c.pools[cat] || []) { if (clip.lap !== 'far') continue; const nc = this._lapHands(c, clip.lapFrom); clip.lap = 'full'; if (nc) nc.tracks.forEach((t, i) => { if (t !== clip.lapFrom.tracks[i]) clip.tracks[i].values.set(t.values); }); }
  }
  /** The sit clips hold the hands in the air beside the knees (turned out with the arms, armfit.js), and in a wide sleeve seen from the other side there was no hand at all ("the sleeve tapers to a closed point",
   *  both reviews r153). Here each palm is laid on its own thigh, wherever this person's clothes put the top of it: the wrist goes to a point 64 % of the way to the knee, the elbow stays out on the side it was,
   *  the fingers lie along the thigh turned in a little. Not for skirts and kilts, whose lap is another shape. Null: clip left alone */
  _lapHands(c, clip) {
    if (!this.THREE || !this.SU || !(c.node || c.lodNode) || !clip.tracks || c.kid || c.pet || this._skirted(c)) return null;
    const T = this.THREE, obj = this._clone(c), B = {}; obj.traverse((o) => { if (o.isBone && !B[o.name]) B[o.name] = o; });
    for (const s of ['l', 'r']) if (['thigh_', 'calf_', 'upperarm_', 'lowerarm_', 'hand_', 'middle_01_', 'index_01_', 'pinky_01_'].some((n) => !B[n + s])) return null;
    const mixer = new T.AnimationMixer(obj); mixer.clipAction(clip).play(); mixer.setTime(0); obj.updateMatrixWorld(true);
    const V = () => new T.Vector3(), pos = (b) => b.getWorldPosition(V()), wq = (b) => b.getWorldQuaternion(new T.Quaternion()), Y = new T.Vector3(0, 1, 0), legs = {};
    for (const s of ['l', 'r']) { const h = pos(B['thigh_' + s]), k = pos(B['calf_' + s]), d = k.clone().sub(h); legs[s] = [0.64, 0.9].map((u) => { const p = h.clone().addScaledVector(d, u); return { p, top: p.y + 0.05 }; }); }
    this._lapTop(obj, [...legs.l, ...legs.r]);
    const at = new Map(), basis = (f, l) => { const x = f.clone().normalize(), z = x.clone().cross(l).normalize(), y = z.clone().cross(x); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); };
    const aim = (s) => {   /* where the wrist goes (G) and which way the fingers point (F) */
      const [a, b] = legs[s], A = a.p.clone().setY(a.top), F = b.p.clone().setY(b.top).sub(A).normalize(), other = legs[s === 'l' ? 'r' : 'l'][0].p, inward = other.clone().sub(a.p).setY(0).normalize(), nrm = F.clone().cross(inward); if (nrm.y < 0) nrm.negate();
      F.applyAxisAngle(Y, (new T.Vector3().crossVectors(F, inward).y > 0 ? 1 : -1) * 0.12);   F.y -= 0.24 * Math.min(1, Math.max(0, 1 - F.y / 0.12)); if (legs[s].rise != null) F.y = Math.max(F.y, legs[s].rise); F.normalize();   /* (turned in 7 degrees, and the fingers let down on the cloth, which falls away to the knee; not on a crossed leg, which rises to it) */
      return { G: A.addScaledVector(nrm.normalize(), 0.02).addScaledVector(inward, -0.012), F, inward }; };
    { /* the cloth can stand higher under the knuckles than at either point: lifted by what they would sink into it */
      const kn = ['l', 'r'].map((s) => { const { G, F } = aim(s), p = G.addScaledVector(F, pos(B['middle_01_' + s]).distanceTo(pos(B['hand_' + s]))); return { s, p, top: p.y - 0.05 }; });
      this._lapTop(obj, kn); for (const q of kn) legs[q.s][0].top += Math.min(0.03, Math.max(0, q.top + 0.006 - q.p.y));
      /* nor may the fingers dip into it further on: one man's went into the knee up to the knuckles (review r158) */
      const tips = ['l', 'r'].flatMap((s) => { const { G, F } = aim(s), l = pos(B['middle_01_' + s]).distanceTo(pos(B['hand_' + s])); return [l + 0.035, l + 0.075].map((d) => { const p = G.clone().addScaledVector(F, d); return { s, d, G, p, top: p.y - 0.05 }; }); });
      this._lapTop(obj, tips); for (const q of tips) { const up = (q.top + 0.012 - q.G.y) / q.d; if (q.top + 0.012 > q.p.y) legs[q.s].rise = Math.max(legs[q.s].rise == null ? -1 : legs[q.s].rise, Math.min(0.5, up)); }
      /* (but the knuckles stay down on the cloth: lifted with the fingers, a few stood 3.5 cm over it) */
      for (const q of kn) if (legs[q.s].rise != null) { const { G } = aim(q.s), l = pos(B['middle_01_' + q.s]).distanceTo(pos(B['hand_' + q.s])); legs[q.s].rise = Math.min(legs[q.s].rise, (q.top + 0.017 - G.y) / l); } }
    const pose = (t) => { let P = at.get(t); if (P) return P; at.set(t, P = {}); mixer.setTime(t); obj.updateMatrixWorld(true);
      for (const s of ['l', 'r']) { const up = B['upperarm_' + s], fa = B['lowerarm_' + s], ha = B['hand_' + s], S = pos(up), E = pos(fa), H = pos(ha); if (fa.parent !== up || ha.parent !== fa) continue;
        const { G, F, inward } = aim(s), l1 = S.distanceTo(E), l2 = E.distanceTo(H), SG = G.clone().sub(S), r = Math.min(SG.length(), (l1 + l2) * 0.985), dir = SG.normalize();
        /* the elbow: in the plane it was in, at the bend the reach asks for */
        const pole = E.clone().sub(S); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-5) pole.copy(inward).negate(); pole.normalize().addScaledVector(inward, -0.1); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
        const x = (r * r + l1 * l1 - l2 * l2) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), E1 = S.clone().addScaledVector(dir, x).addScaledVector(pole, h), H1 = S.clone().addScaledVector(dir, r);
        const q1 = new T.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), E1.clone().sub(S).normalize()).multiply(wq(up)), mid = E1.clone().add(H.clone().sub(E).applyQuaternion(new T.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), E1.clone().sub(S).normalize()))).sub(E1).normalize();
        const q2 = new T.Quaternion().setFromUnitVectors(mid, H1.clone().sub(E1).normalize()).multiply(q1).multiply(fa.quaternion);
        const now = basis(pos(B['middle_01_' + s]).sub(H), pos(B['index_01_' + s]).sub(pos(B['pinky_01_' + s]))), want = basis(F, inward), q3 = want.multiply(now.invert()).multiply(wq(ha));
        P['upperarm_' + s] = wq(up.parent).invert().multiply(q1); P['lowerarm_' + s] = q1.clone().invert().multiply(q2); P['hand_' + s] = q2.clone().invert().multiply(q3); }
      return P; };
    const tracks = clip.tracks.map((tr) => { const m = /^((?:upperarm|lowerarm|hand)_[lr])\.quaternion$/.exec(tr.name); if (!m) return tr;
      const nt = tr.clone(); for (let k = 0; k < tr.times.length; k++) { const q = pose(tr.times[k])[m[1]]; if (q) nt.values.set([q.x, q.y, q.z, q.w], k * 4); } return nt; });
    mixer.stopAllAction(); const nc = new T.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode); nc.lap = c.node ? 'full' : 'far'; nc.lapFrom = clip; return nc;
  }
  /** the top of the lap over those points, trousers and all (what goes with the legs only: a loose shirt front or a belly over the hip held the hands off it). obj: a posed clone; spots: [{ p, top }], top raised to the highest point of the legs within 4 cm of p */
  _lapTop(obj, spots) {
    const v = new this.THREE.Vector3();
    obj.traverse((m) => { if (!m.isSkinnedMesh || !m.skeleton || !/^(skin_|cloth_)/.test((m.material && m.material.name) || '')) return; m.skeleton.update(); const g = m.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, leg = m.skeleton.bones.map((b) => /^(thigh|calf)/.test(b.name));
      const n = g.attributes.position.count, P = new Float32Array(n * 3), on = new Float32Array(n), ix = g.index, nt = (ix ? ix.count : n) / 3, D = 0.03;
      for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (leg[SI.getComponent(i, k)]) w += SW.getComponent(i, k); if (w < 0.3) continue; on[i] = w; m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(P, i * 3); }
      /* the surface, not its corners: a far model has none within a hand's breadth */
      for (let t = 0; t < nt; t++) { const [a, b, c] = [0, 1, 2].map((k) => ix ? ix.getX(t * 3 + k) : t * 3 + k); if (!on[a] || !on[b] || !on[c] || on[a] + on[b] + on[c] < 2) continue;
        const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], cx = P[c * 3], cz = P[c * 3 + 2], den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-10) continue;
        for (const q of spots) { if (Math.min(ax, bx, cx) > q.p.x + D || Math.max(ax, bx, cx) < q.p.x - D || Math.min(az, bz, cz) > q.p.z + D || Math.max(az, bz, cz) < q.p.z - D) continue;
          for (const [dx, dz] of [[0, 0], [D, 0], [-D, 0], [0, D], [0, -D]]) { const x = q.p.x + dx - cx, z = q.p.z + dz - cz, u = ((bz - cz) * x + (cx - bx) * z) / den, w = ((cz - az) * x + (ax - cx) * z) / den; if (u < 0 || w < 0 || u + w > 1) continue;
            const y = u * P[a * 3 + 1] + w * P[b * 3 + 1] + (1 - u - w) * P[c * 3 + 1]; if (y > q.top && y < q.p.y + 0.14) q.top = y; } } } });
  }
  /** for the tests: how each hand lies in a sit clip _lapHands has baked, measured on a posed clone: [how far the knuckles are from the middle line of their own thigh seen from above, the least and the most they stand over the cloth under them] (m), over both hands */
  lapAudit(c, clip) {
    const T = this.THREE, obj = this._clone(c), B = {}; obj.traverse((o) => { if (o.isBone && !B[o.name]) B[o.name] = o; }); const mixer = new T.AnimationMixer(obj); mixer.clipAction(clip).play(); let off = 0, lo = 9, hi = -9; const pos = (b) => b.getWorldPosition(new T.Vector3());
    for (const t of [0, 0.5]) { mixer.setTime(t * clip.duration); obj.updateMatrixWorld(true); const at = ['l', 'r'].map((s) => { const h = pos(B['thigh_' + s]), d = pos(B['calf_' + s]).sub(h), k = pos(B['middle_01_' + s]), m = k.clone().sub(h), u = (m.x * d.x + m.z * d.z) / (d.x * d.x + d.z * d.z); off = Math.max(off, Math.hypot(m.x - u * d.x, m.z - u * d.z)); const p = k.clone().setY(h.y + u * d.y); return { k, p, top: p.y }; });
      this._lapTop(obj, at); for (const q of at) { lo = Math.min(lo, q.k.y - q.top); hi = Math.max(hi, q.k.y - q.top); } }
    mixer.stopAllAction(); return [off, lo, hi].map((v) => +v.toFixed(3));
  }
  /** clip with the thighs pitched up by a (radians) about the pelvis's x axis, the calves countering it so their world turn is unchanged */
  _kneeClip(c, clip, a) {
    if (!this.THREE || !this.SU || !(c.node || c.lodNode) || !clip.tracks) return null;   // (nothing to bake on)
    const T = this.THREE, obj = this._clone(c); const bones = {}; obj.traverse((o) => { if (o.isBone && !bones[o.name]) bones[o.name] = o; });
    const mixer = new T.AnimationMixer(obj), act = mixer.clipAction(clip); act.play();
    const qp = new T.Quaternion(), R = new T.Quaternion(), Rw = new T.Quaternion(), w = new T.Quaternion(), q = new T.Quaternion(), X = new T.Vector3(1, 0, 0); let ok = 0;
    const tracks = clip.tracks.map((tr) => {
      const m = /^(thigh|calf|foot)_([lr])\.quaternion$/.exec(tr.name); if (!m) return tr; const th = bones['thigh_' + m[2]], ca = bones['calf_' + m[2]]; if (!th || !th.parent || !ca) return tr;
      const nt = tr.clone(), v = nt.values, t = nt.times;
      for (let k = 0; k < t.length; k++) {
        mixer.setTime(t[k]); obj.updateMatrixWorld(true); th.parent.getWorldQuaternion(qp);
        // Rw: about the body's side-to-side axis (x; the person faces +z), knee forward-and-up. In the thigh's parent frame that is qp^-1 Rw qp
        /* the thigh rises by a third of a and the shin swings forward by a, the foot turned back to stay flat: thighs alone pitched up to 32 degrees put a tall
           teenager's knees at his chest, his forearms through them (graphics review r149). Feet forward is how long legs sit on a low seat */
        const at = a * 0.35; q.set(v[k * 4], v[k * 4 + 1], v[k * 4 + 2], v[k * 4 + 3]);
        if (m[1] === 'thigh') { Rw.setFromAxisAngle(X, at); q.premultiply(R.copy(qp).invert().multiply(Rw).multiply(qp)); }
        else if (m[1] === 'calf') { Rw.setFromAxisAngle(X, a - at); w.copy(qp).multiply(th.quaternion); q.premultiply(R.copy(w).invert().multiply(Rw).multiply(w)); }   // calf' = W^-1 Rw(a - at) W calf (W: the thigh's turn in the body): the shin turns a in all
        else { Rw.setFromAxisAngle(X, -a); w.copy(qp).multiply(th.quaternion).multiply(ca.quaternion); q.premultiply(R.copy(w).invert().multiply(Rw).multiply(w)); }   // foot' = C^-1 Rw(-a) C foot: the sole keeps its turn
        v[k * 4] = q.x; v[k * 4 + 1] = q.y; v[k * 4 + 2] = q.z; v[k * 4 + 3] = q.w;
      }
      ok++; return nt;
    });
    mixer.stopAllAction(); return ok >= 4 ? new T.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode) : null;
  }
  /** short legs: the clip with the soles `drop` metres lower. The thighs slope down from the hips (the cushion ends 12 cm in front of them), up to LEG_DOWN; shins and feet keep their
   *  turn in the world, and a hand resting on a thigh goes down with it (arms: false for the phone clip, whose hands are not on the lap). What is left of the drop, the feet hang, toes down */
  _legsDown(c, clip, drop, arms) {
    if (!this.THREE || !this.SU || !(c.node || c.lodNode) || !clip.tracks) return null;
    const T = this.THREE, obj = this._clone(c), B = {}; obj.traverse((o) => { if (o.isBone && !B[o.name]) B[o.name] = o; });
    if (['thigh', 'calf', 'foot'].some((n) => !B[n + '_l'] || !B[n + '_r'])) return null;
    const mixer = new T.AnimationMixer(obj); mixer.clipAction(clip).play();
    const V = () => new T.Vector3(), pos = (b) => b.getWorldPosition(V()), X = new T.Vector3(1, 0, 0);
    // how far: by the leg whose foot is the lower
    mixer.setTime(0); obj.updateMatrixWorld(true); const low = pos(B.foot_l).y < pos(B.foot_r).y ? 'l' : 'r', h0 = pos(B['thigh_' + low]), k0 = pos(B['calf_' + low]), L = h0.distanceTo(k0), sn = (k0.y - h0.y) / L;
    const a = LEGS_LEVEL.has(c.id) ? 0 : Math.min(LEG_DOWN, Math.asin(sn) - Math.asin(Math.max(-1, sn - drop / L))), left = drop - L * (sn - Math.sin(Math.asin(sn) - a)), toe = TOE_DROP * Math.min(1, Math.max(0, (left - 0.02) / 0.03));
    const R = new T.Quaternion().setFromAxisAngle(X, -a), Rf = new T.Quaternion().setFromAxisAngle(X, -toe), at = new Map();
    const pose = (t) => {   // the changed bones' own rotations at time t
      let P = at.get(t); if (P) return P; at.set(t, P = {}); mixer.setTime(t); obj.updateMatrixWorld(true);
      const wq = (b) => b.getWorldQuaternion(new T.Quaternion()), local = (n, parentQ, q) => { P[n] = parentQ.clone().invert().multiply(q); return q; }, legs = {};
      for (const s of ['l', 'r']) { const th = B['thigh_' + s], ca = B['calf_' + s], fo = B['foot_' + s]; legs[s] = [pos(th), pos(ca)]; const cq = wq(ca), fq = wq(fo), t1 = local('thigh_' + s, wq(th.parent), R.clone().multiply(wq(th))); local('calf_' + s, t1, cq); local('foot_' + s, cq, Rf.clone().multiply(fq)); }
      if (arms) for (const s of ['l', 'r']) {
        const up = B['upperarm_' + s], fa = B['lowerarm_' + s], ha = B['hand_' + s]; if (!up || !fa || !ha || fa.parent !== up || ha.parent !== fa) continue;
        const S = pos(up), E = pos(fa), H = pos(ha); let best = null;
        for (const [p, q] of Object.values(legs)) { const e = q.clone().sub(p), u = Math.max(0, Math.min(1.15, H.clone().sub(p).dot(e) / e.lengthSq())), pt = e.multiplyScalar(u), d = pt.clone().add(p).distanceTo(H); if (!best || d < best.d) best = { d, pt }; }
        const over = H.y - Math.max(legs.l[0].y, legs.r[0].y); if (best.d > 0.26 || over > 0.16) continue;   // (not on the lap)
        const G = H.clone().add(best.pt.clone().applyQuaternion(R)).sub(best.pt), l1 = S.distanceTo(E), l2 = E.distanceTo(H), r = Math.min(S.distanceTo(G), (l1 + l2) * 0.995), ax = E.clone().sub(S).cross(H.clone().sub(E)); if (ax.lengthSq() < 1e-8) continue; ax.normalize();
        const bend = (x) => Math.acos(Math.max(-1, Math.min(1, (x * x - l1 * l1 - l2 * l2) / (2 * l1 * l2)))), turn = new T.Quaternion().setFromAxisAngle(ax, bend(r) - bend(S.distanceTo(H)));   // (the elbow opens or closes to the new reach)
        const H1 = H.clone().sub(E).applyQuaternion(turn).add(E), aim = new T.Quaternion().setFromUnitVectors(H1.sub(S).normalize(), G.clone().sub(S).normalize());   // (and the whole arm turns to it)
        const uq = local('upperarm_' + s, wq(up.parent), aim.clone().multiply(wq(up))), eq = local('lowerarm_' + s, uq, aim.clone().multiply(turn).multiply(wq(fa))); local('hand_' + s, eq, R.clone().multiply(wq(ha)));
      }
      return P; };
    const tracks = clip.tracks.map((tr) => {
      const m = /^((?:thigh|calf|foot|upperarm|lowerarm|hand)_[lr])\.quaternion$/.exec(tr.name); if (!m) return tr;
      const nt = tr.clone(); for (let k = 0; k < tr.times.length; k++) { const q = pose(tr.times[k])[m[1]]; if (q) nt.values.set([q.x, q.y, q.z, q.w], k * 4); } return nt;
    });
    mixer.stopAllAction(); return new T.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
  }
  _canSit(c, s) {   // every vertex of the seated body, in every sit clip, must stay under the ceiling profile and inside the side walls at this seat
    // a knee-length winter coat (punkduck_winter_coat, MakeHuman's rig) balloons into a crumpled shell over the thighs in every sit clip: its wearers stand (review 4)
    if (c.longCoat === undefined) { c.longCoat = false; const n = c.node || c.lodNode; if (n) n.traverse((o) => { if (o.isMesh && o.material && /^cloth_coat\./i.test(o.material.name || '')) c.longCoat = true; }); }
    if (c.longCoat && !this._seatDraped(c)) return false;
    // ... and the skirts and kilts that still break on a seat even with the seated skin weights (_skirtSit): teen_tube's mini balloons from the hips,
    // man_kilt_casual's knee comes through his kilt; the pipers' and boy_kilt's kilts are not yet seen seated. Their wearers stand (review 8 had stood every
    // kilt and five skirts; review 9 then found seated cars were all trousers and shorts)
    if (/^(woman_mini|teen_skirt|teen_tube|elder_woman_dress|adult_beret|woman_coat|man_kilt_casual|man_highland|adult_piper)$/.test(c.id)) return false;   /* (adult_piper: nobody sits down under the car's low roof with three drones over his shoulder; and his kilt is hung for standing, _kiltBell) */   // (woman_midi, woman_sash and ya_smile_dress stood too, reviews 46 - 50; what tore their hems was bodyfit.js legCapsule, mended 2026-12-24, and they sit)   // (review 43: woman_coat's skirt split at the crotch with a sheet below the seat, man_kilt_casual's thighs through gaps in the kilt, man_highland's kilt up to a band at the hips)   // (draped, still broken seated - review 42: the minis shred round the thighs, elder_woman_dress's dress rides to the crotch, adult_beret's skirt leaves bare thigh above the boots)
    if (!this._seatDraped(c) && /^(teen_tube|man_kilt_casual|man_highland|adult_piper|boy_kilt|woman_mini|teen_skirt|elder_woman_dress|woman_sash|woman_midi|adult_beret|woman_dress|woman_coat|ya_smile_dress|girl_small|girl_school_kilt)$/.test(c.id)) return false;   // (review 37: let sit again after stills in the viewer looked whole, in the game elder_woman_dress's skirt rode to the hip in stiff flaps and ya_smile_dress's hem hung as a half-disc below the seat - both stand again)   // (review 18: woman_dress torn at the knee, woman_coat showing the underside of her skirt) (review 16: woman_sash's dress a stiff tube with the knee through it, woman_midi's skirt holed at both knees, adult_beret's knees through her pencil skirt)   // (review 11: seated, the short pleated minis stood as a hoop round the hips with the crotch showing, at eye height in the car; review 12: elder_woman_dress's dress parted to the hip)
    // and the soles must reach the floor with the pelvis on the seat: _sitOff lifts a body whose feet would go through the floor, so legs (with heels) too long
    // for this seat would leave the person hovering above it (the audit allows 8 cm). Such a person stands instead.
    if (s.seatY != null) this._kneesUp(c, s.seatY - s.y);   // (long legs: the knees come up rather than the person standing - review 68 had 13 trouser and shorts wearers who never sat)
    if (s.seatY != null) for (const cat of ['sit', 'sitalt', 'sitphone']) for (const clip of c.pools[cat] || []) { const m = this.measure(c, clip); if (s.seatY - s.y - m.contact + m.minY < -SIT_FEET) return false; }
    if (!s.ceilAt) return true; const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (const cat of ['sit', 'sitalt', 'sitphone']) for (const clip of c.pools[cat] || []) {
      const m = this.measure(c, clip), yOff = this._sitOff(m, s.seatY - s.y), V = m.verts;
      for (let i = 0; i < V.length; i += 3) { const rx = V[i] - m.hips[0], rz = V[i + 2] - m.hips[2], x = s.x + cs * rx + sn * rz, y = s.y + yOff + V[i + 1]; if (Math.abs(x) > 1.07 || y > s.ceilAt(x) - 0.035) return false; }
    }
    return !!(c.pools.sit && c.pools.sit.length);
  }
  // ------------------------------------------------------------------ riders changing place (used by the game's boarding / alighting: index.js _exchange)
  /** hand a person over to another crowd: they are removed here and what makes them recognisable (who they are, their print and shirt colour) is returned, to be given to add() there */
  /** the pose a person has now (each bone's local rotation and position, by name), for whoever takes them over in another crowd to start from */
  snapPose(q) { if (!q || !q.obj) return null; const m = new Map(); q.obj.traverse((o) => { if (o.isBone && !m.has(o.name)) m.set(o.name, [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.position.x, o.position.y, o.position.z]); });
    q.obj.updateMatrixWorld(true); const V = this.THREE.Vector3, feet = []; for (const n of ['foot_l', 'foot_r']) { let b = null; q.obj.traverse((x) => { if (!b && x.isBone && x.name.endsWith(n)) b = x; }); if (b) feet.push(b.getWorldPosition(new V())); }
    if (q.state === 'pole' || (q.curClip && /hold_(pole|rail)/.test(q.curClip.name))) m.armUp = true;
    // and any hand held up (a phone at the ear, a hand at the chest): lowered over the 0.4 s, a phone hand fell 0.6 m in 0.17 s at the doors (review 68)
    if (!m.armUp) { let pel = null; const hs = []; q.obj.traverse((x) => { if (!x.isBone) return; if (!pel && /^pelvis/.test(x.name)) pel = x; if (/^hand_[lr]/.test(x.name) && hs.length < 2) hs.push(x); });
      if (pel) { const py = pel.getWorldPosition(new V()).y; if (hs.some((h) => h.getWorldPosition(new V()).y - py > 0.22)) m.armUp = true; } }   // (an arm up on a pole: it comes down over ARM_FADE, not the 0.4 s of the rest - review 65's release whip, 0.6 m in 0.2 s)
    if (feet.length === 2) m.feet = feet;   // (the ankles where the old body DREW them, in the world: the new body's gait plants its feet there - see _plantFrom)
    return m; }
  /** the feet of a body handed over from another crowd, in the new parent's frame ([x, z] per ankle), while its pose is still being blended from the old one. Planted from the new clip's
   *  ankles at the new root instead, the drawn feet were dragged 0.08 - 0.23 m across the floor to them over the 0.4 s blend as the person stepped off the train (review 61) */
  _plantFrom(p) {
    const f = p.poseFrom && p.poseFrom.feet, par = p.obj && p.obj.parent; if (!f || !par) return null;
    par.updateMatrixWorld(true); return f.map((w) => { const v = par.worldToLocal(w.clone()); return [v.x, v.z]; });
  }
  /** handed over from another crowd (getting on or off a train): the new body starts in the old one's pose and where it stood, and goes over to its own in POSE_FADE s.
   *  Made afresh in its own clip's pose, the whole body jumped in one frame at the door - feet 0.20 - 0.44 m, hands up to 0.53 m, 11 of 11 people (review 60) */
  /** end a hand-over's pose blend now: bones whose position the clip does not set go back to their rest */
  /** put back the pose the mixer wrote before the blend went over it (see _poseBlend). The mixer writes a bone only when its value changes, so a blended bone the clip holds still
   *  kept the blend and was slerped again the next frame: the tote carrier's arm stayed in the phone pose for 0.3 s, then dropped 0.16 m in one frame (review 75) */
  _poseRestore(p) { const S = p._poseSave; if (!S || !S.n) return; for (let i = 0; i < S.n; i++) { const e = S.a[i], o = e[0]; o.quaternion.set(e[1], e[2], e[3], e[4]); o.position.set(e[5], e[6], e[7]); } S.n = 0; }
  _poseEnd(p) { this._poseRestore(p); const tr = p._poseTr && p._poseTr.clip === p.curClip ? p._poseTr : null; if (p.obj) p.obj.traverse((o) => { if (o.isBone && o.userData.restPos && !(tr && tr.pos.has(o.name))) o.position.copy(o.userData.restPos); }); p.poseFrom = null; p.rootOff = null; }
  /** (arms always take ARM_FADE: a 0.4 s blend carried a phone-holding hand 0.116 m in a frame when a rider was handed into the car - review 77, man_longcoat) */
  _poseBlend(p, dt) {
    p.poseT += dt; const u = Math.min(1, p.poseT / POSE_FADE), w0 = 1 - u * u * (3 - 2 * u), ua = Math.min(1, p.poseT / ARM_FADE), wa = 1 - ua * ua * (3 - 2 * ua); if (wa <= 0.001) { this._poseEnd(p); return; }
    const tr = p.curClip ? (p._poseTr && p._poseTr.clip === p.curClip ? p._poseTr : (p._poseTr = { clip: p.curClip, set: new Set(p.curClip.tracks.map((t) => t.name.split('.')[0])), pos: new Set(p.curClip.tracks.filter((t) => /\.position$/.test(t.name)).map((t) => t.name.split('.')[0])) })) : null;
    const Q = this._pq || (this._pq = new this.THREE.Quaternion()), V = this._pv || (this._pv = new this.THREE.Vector3()), S = p._poseSave || (p._poseSave = { a: [], n: 0 }); this._poseRestore(p);
    p.obj.traverse((o) => { if (!o.isBone || (tr && !tr.set.has(o.name))) return; const a = p.poseFrom.get(o.name); if (!a) return; const w = ARM_BONE.test(o.name) ? wa : w0; if (w <= 0.001) return; const e = S.a[S.n] || (S.a[S.n] = [null, 0, 0, 0, 0, 0, 0, 0]); S.n++; e[0] = o; e[1] = o.quaternion.x; e[2] = o.quaternion.y; e[3] = o.quaternion.z; e[4] = o.quaternion.w; e[5] = o.position.x; e[6] = o.position.y; e[7] = o.position.z; o.quaternion.slerp(Q.set(a[0], a[1], a[2], a[3]), w); if (!tr || tr.pos.has(o.name)) o.position.lerp(V.set(a[4], a[5], a[6]), w); else if (o.userData.restPos) o.position.copy(o.userData.restPos).lerp(V.set(a[4], a[5], a[6]), w); });   // (only bones the clip sets afresh every frame: any other would keep the blend. And position only where the clip sets position: idle_a turns the pelvis but does not move it, so the lerp piled up frame on frame and left a boarder's pelvis at the old body's, 15 cm down - the both-circles audit's woman_scarf. Such a bone is eased from the old body's to its own rest, not left at its rest from the first frame: that popped boarders up 4 - 16 cm at the door - review 64. The rest is read off the body when it is made, before any clip runs: read at the first blend, a clip had already moved the pelvis, and the both-circles audit's woman_scarf stood 16 cm down again; read off the character's template, other bones' rests differed and boarders popped up 8 - 17 cm)
  }
  take(q) { const i = this.people.indexOf(q); if (i < 0) return null; const look = { char: q.char, print: q.print, teeColour: q.teeColour, bag: q.bag, force: true, pose: this.snapPose(q), bagOld: this.bagSnap(q.bagRig) }; q.print = null; this._drop(q); this.people.splice(i, 1); return look; }
  /** a walking passenger who is visible from the first frame and follows a route (points in the crowd's frame); onArrive(p, reached) is called at the end, then they are removed */
  walkOn(look, from, yaw, path, y, onArrive, speed) {
    const p = this.add({ ...look, x: from.x, z: from.z, y, yaw, yawT: yaw, mode: 'go', tx: path[0].x, tz: path[0].z, rail: !!path[0].rail, ty: y, speed: speed || 1.0 + this.rng() * 0.25, delay: 0, path: path.slice(1), onArrive, routed: true });
    return p.obj ? p : null;
  }
  /** a passenger who gives up on their route (the doors closed, or no way through the crowd) is one of the people on the platform again */
  release(q) {
    if (q.hidden || !q.obj) { const i = this.people.indexOf(q); if (i >= 0) { this._drop(q); this.people.splice(i, 1); } return; }
    const any = this.people.find((o) => o.rect); q.rect = q.rect || (any && any.rect); if (!q.rect) { const f = this.floor && this.floor[0]; q.rect = f ? { x0: f.x0 + 0.4, x1: f.x1 - 0.4, z0: f.z0 + 0.4, z1: f.z1 - 0.4 } : { x0: q.x - 2, x1: q.x + 2, z0: q.z - 2, z1: q.z + 2 }; }
    q.mode = 'stand'; q.routed = false; q.arriving = false; q.yAt = null; q.onArrive = null; q.path = null; q.rail = false; q.legR = 0; q.delay = 0; q.tx = null; q.stopHere = false; q.wait = 0; q.sp = 0; q.stuckT = 0; q.speed = 0.9 + this.rng() * 0.35; q.restT = 40 + this.rng() * 160; q.yawT = this._faceTrack(); this._enter(q, 'stand');
    if (this.floor && this.floor.length && !q.stair && this._offSlab(q.x, q.z)) { q.slabF = null; q.slabP = null; q.bayN = 0; const f = this._slab(q.x, q.z, 0.35, q); q.bayOut = true; q.mode = 'walk'; q.revert = 'stand'; q.tx = f.x; q.tz = f.z; q.stopHere = true; q.bestD = 1e9; this._enter(q, 'walk'); }   /* (a boarder kept on the platform after the doors began to close was left standing where their walk ended, 7 cm out over the edge, for 82 s - review 80) */
  }
  /** end a routed passenger's walk now, wherever they are (the doors are closing on someone already in the doorway) */
  finish(q) { const i = this.people.indexOf(q); if (i < 0) return; if (q.onArrive && q.onArrive(q, false) === 'keep') return this.release(q); this._drop(q); this.people.splice(i, 1); }
  /** a seated rider gets up: into a standing pose while moving to `to` {x,z,yaw} (the aisle in front of the seat), then(p) */
  rise(p, to, dur = 0.9, then = null) {
    if (p.state === 'sit' && p.gait) { if (p.gait.rig) p.gait.rig.restore(); p.gait = null; }   // (a gait left from before they sat would be blended in while the body is still carried out of the seat: both feet slid 21 cm sideways at 2.7 m/s - review 52)
    // standing up: straight up where the feet are, facing the way they sat, then a stepped turn to to.yaw (turned while rising - the whole body spun about 86 degrees in the
    // 0.75 s - each foot glided 30 - 52 cm across the floor - review 47). Where the ceiling will not have them standing there, or the gait cannot step them round, as before.
    if (p.state === 'sit' && !to.plain && (to.mode || 'stand') === 'stand' && this._canStepTurn(p)) {
      const f = this.seatFeet(p.char, { x: p.x, z: p.z, yaw: p.yaw }), at = f && { ...to, x: f.x, z: f.z, yaw: p.yaw };
      if (at && this._fitsStandAt(p.char, at)) { const yaw = to.yaw; return this.rise(p, { ...at, plain: true }, dur, (q) => { if (Math.abs(angDiff(q.yaw, yaw)) > 0.3 && this._canStepTurn(q)) this._stepTurn(q, yaw, then); else if (then) then(q); }); }
    }
    if (p.state === 'sit' && p.m) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), hx = p.m.hips[0], hz = p.m.hips[2]; p.x -= c * hx + s * hz; p.z -= -s * hx + c * hz; }   // from here on x,z are the root's (see _place)
    const stepIt = p.state !== 'sit' && this._canStepTurn(p);   // (a standing rider moved to a new spot - room made, a pole taken: the gait steps them there; glided, the feet slid 30 - 50 cm - review 47)
    p.mode = to.mode || 'stand'; p.seatY = null; this._enter(p, p.mode, to.plain ? dur : 0.5);   // (plain - straight up where the feet are: the pose blends over the whole rise, the body moving in step; stood in 0.5 s and moved on for 0.9, the feet slid 8 cm)
    p.tween = { lin: !!to.plain, x0: p.x, z0: p.z, a0: p.yaw, x1: to.x, z1: to.z, a1: to.yaw, t: 0, dur, then };
    if (stepIt) { p.tween.dur = Math.max(dur, Math.hypot(to.x - p.x, to.z - p.z) / RISE_STEP_V); p.tween.step = Math.hypot(to.x - p.x, to.z - p.z) > 0.2; if (p.tween.step) p.tween.dur += 0.3; p.static = false; p.settleGait = true; p.yawT = p.yaw; p.tween.a1 = p.yaw; p.tween.then = (q) => this._stepTurn(q, to.yaw, then); }   // (moved facing as they were, then turned by steps: the yaw tweened over feet the gait had pinned twisted the legs 85 - 133 degrees - review 48)
  }
  /** a standing rider sits down on `seat` {x,z,yaw,seatY} */
  /** where a seated person's feet will be (car frame): the seat (the hips) plus the plain sit clip's feet-from-hips, turned to the seat's facing. A boarder walks to here, turns
   *  their back to the seat and sits down without moving their feet (walked to the aisle and slid back into the seat, the feet skated 15 - 50 cm - review 45) */
  seatFeet(ch, seat) {
    const clip = (ch.pools.sit || []).find((c) => /sit_idle/.test(c.name)) || (ch.pools.sit || [])[0]; if (!clip) return null;
    const m = this.measure(ch, clip), dx = m.feet[0] - m.hips[0], dz = m.feet[1] - m.hips[2], c = Math.cos(seat.yaw), s = Math.sin(seat.yaw);
    return { x: seat.x + c * dx + s * dz, z: seat.z - s * dx + c * dz };
  }
  /** half sat (a blend of a standing and a sitting clip) the feet are not where either clip has them: the body's height is a blend too, and the balls of the feet went 4-6 cm
   *  through the floor half way down. Lift the body until the lowest foot bone is FLOOR_BONE above the floor. */
  _floorFeet(p) {
    const bs = this._footBones(p); if (!bs) return; p.obj.updateMatrixWorld(true); const v = this._v; let lo = 1e9;
    for (const o of bs) { o.getWorldPosition(v); p.obj.parent.worldToLocal(v); lo = Math.min(lo, v.y); }
    const under = p.y + FLOOR_BONE - lo; if (under > 0) { p.yOff += under; p.obj.position.y += under; p.obj.updateMatrixWorld(true); }
  }
  _footBones(p) {
    if (!p.obj) return null; const c = p._feetB && p._feetB.obj === p.obj ? p._feetB : (p._feetB = { obj: p.obj, b: [] });
    if (!c.b.length) p.obj.traverse((o) => { if (o.isBone && /^(foot|ball)_[lr]$/.test(o.name) && !c.b.some((x) => x.name === o.name)) c.b.push(o); }); return c.b.length ? c.b : null;
  }
  /** where the feet are now (the mean of the foot and ball bones), in the person's own frame [x, z]: the clip's average is 2 - 5 cm off at any one moment of an idle */
  _feetNow(p) {
    const bs = this._footBones(p); if (!bs) return null;
    p.obj.updateMatrixWorld(true); const v = this._v, inv = this._inv || (this._inv = new this.THREE.Matrix4()); inv.copy(p.obj.matrixWorld).invert(); let x = 0, z = 0;
    for (const o of bs) { o.getWorldPosition(v).applyMatrix4(inv); x += v.x / bs.length; z += v.z / bs.length; }
    return [x, z];
  }
  settle(p, seat, dur = 1.0, then = null) {
    const turn = angDiff(p.yaw, seat.yaw);   // first a turn on the spot, back to the seat (turning while being lowered swung the feet round the hips)
    // the turn is stepped by the gait, as on a platform (a rider is static - no gait - so for the turn and until the gait has let go of the legs, they are not): rotated as a
    // whole about the feet, each foot slid 24 - 53 cm round an arc flat on the floor, a person on a turntable - review 46
    if (Math.abs(turn) > 0.3 && p.state !== 'sit' && this._canStepTurn(p)) { this._stepTurn(p, seat.yaw, (q) => this.settle(q, seat, dur, then)); p.settling = seat; return; }
    if (Math.abs(turn) > 0.3 && p.state !== 'sit') { const f = this._feetNow(p) || (p.m && p.m.feet) || [0, 0], c0 = Math.cos(p.yaw), s0 = Math.sin(p.yaw); p.tween = { pivot: [p.x + c0 * f[0] + s0 * f[1], p.z - s0 * f[0] + c0 * f[1], f[0], f[1]], x0: p.x, z0: p.z, a0: p.yaw, x1: p.x, z1: p.z, a1: seat.yaw, t: 0, dur: 0.3 + 0.3 * Math.min(1, Math.abs(turn) / (Math.PI / 2)), then: (q) => this.settle(q, seat, dur, then) }; p.settling = seat; return; }
    p.settling = null;
    p.mode = 'sit'; p.seatY = seat.seatY; this._enter(p, 'sit', Math.min(1.0, dur));   // (the sit blends in over the move itself: in 0.5 s of a 1 s settle the body squatted in the air ahead of the seat - review 43)
    if (p.m) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), hx = p.m.hips[0], hz = p.m.hips[2]; p.x += c * hx + s * hz; p.z += -s * hx + c * hz; }   // x,z become the hips' again
    p.tween = { lin: true, x0: p.x, z0: p.z, a0: p.yaw, x1: seat.x, z1: seat.z, a1: seat.yaw, t: 0, dur, then };   // (lin: the hips go back in step with the pose's blend, which is linear: eased, the feet ran 10 cm ahead and back mid-sit)
  }
  /** the stepped turn before sitting down: when they face the seat's way and the last step has landed, they sit (a few seconds at the most, whatever happens) */
  /** a turn on the spot to yaw, stepped by the gait (a rider is static - no gait - so for the turn, and until the gait has given the legs back to the clip, they are not), then cb(p) */
  _stepTurn(p, yaw, cb) { p.static = false; p.settleGait = true; p.yawT = yaw; p.tween = null; p.settleTurn = { yaw, cb, t: 0, done: 0 }; }
  _canStepTurn(p) { return this.gaitOn && p.char[p.lod && p.char.lodNode ? 'gbLo' : 'gbHi'] !== null && !p.settleTurn; }
  _settleTurnStep(p, dt) {
    const w = p.settleTurn; w.t += dt; const g = p.gait && p.gait.g, still = !g || (!g.walking && !g.feet.some((f) => f.mode === 'swing'));
    if (Math.abs(angDiff(p.yaw, w.yaw)) < 0.03) w.done += dt; else w.done = 0;
    const aligned = !g || g.feet.every((f) => Math.abs(angDiff(f.psi, w.yaw)) < 0.45);   // (both feet round too: released with one still 70 - 90 degrees off, the clip swept it 20 - 42 cm - review 48)
    if (!w.rel && ((w.done > 0.25 && still && aligned) || w.done > 2 || w.t > 7)) { w.rel = true; p.gaitRelease = true; p.yawT = w.yaw; }   // faced round: the gait lets go of the legs, standing (GAIT_OUT)...
    if (w.rel && (!p.gait || (p.gait.wL <= 0 && p.gait.wU <= 0) || w.t > 9)) {   /* (the failsafe after the gait has had time to let go: at 4 s, a turn of 140 degrees or more snapped the legs back to the clip in one frame - review 49) */ p.settleTurn = null; p.gaitRelease = false; p.settleGait = false; p.static = true; p.yawT = null; p.yaw += angDiff(p.yaw, w.yaw);   /* (by the short way: set outright, a turn across +-180 degrees made the facing jump a whole turn and the gait spun both feet round in 0.17 s - review 51) */ if (w.cb) w.cb(p); }   // ...then on (sitting down: with the gait still on the legs as the hips went back, the feet slid 13 - 22 cm)
  }
  _tweenStep(p, dt) {
    const w = p.tween; w.t += dt; const u = Math.min(1, w.t / w.dur), k = w.lin ? u : w.step ? trap(w.t, w.dur, Math.min(0.3, w.dur / 3)) : u * u * (3 - 2 * u);   /* (a stepped move: 0.3 s up to speed, then steady - eased all the way, it peaked at 0.83 m/s for a 0.55 average - review 80) */
    p.x = w.x0 + (w.x1 - w.x0) * k; p.z = w.z0 + (w.z1 - w.z0) * k; p.yaw = w.a0 + angDiff(w.a0, w.a1) * k; p.dirty = true;
    if (w.pivot) { const [X, Z, fx, fz] = w.pivot, c = Math.cos(p.yaw), sn = Math.sin(p.yaw); p.x = X - (c * fx + sn * fz); p.z = Z - (-sn * fx + c * fz); }   // (a turn on the spot turns about the feet, not the root)
    if (u >= 1) { p.tween = null; if (w.then) w.then(p); }
  }
  setEnabled(on) { if (this.enabled === on) return; this.enabled = on; if (!on) for (const p of this.people) if (p.obj) p.obj.visible = false; }
  update(dt, t, yAt, camWorld) {
    this._bagDt = dt;   // (for the cases: see bags.js's trailer)
    if (this.enabled === false) return;
    const cam = camWorld || null, v = this._v; this._clock += dt; let swaps = 0;
    // LOD0 (~8k tris) only for the nearest few people within ~11 m; everyone else uses the ~2.2k-tri LOD1 model
    let hiSet = null, swapOk = null; if (cam) { const arr = []; for (const q of this.people) { if (!q.obj || q.hidden) continue; q.obj.getWorldPosition(v); arr.push([v.distanceTo(cam) - (q.lod ? 0 : 2) - (LOD_POOR.has(q.char.id) ? 8 : 0), q]); } arr.sort((a, b) => a[0] - b[0]); hiSet = new Set(); for (const [d, q] of arr) { if ((hiSet.size >= (share.hi < 1 ? Math.max(2, Math.round(this.maxHi * share.hi)) : this.maxHi) && d > 8) || d > (this.quality === 'low' ? 11 : 18)) break; hiSet.add(q); }
      const ok = (q) => q.char.lodNode && q.char.node, up = arr.filter(([, q]) => ok(q) && q.lod && hiSet.has(q)), down = arr.filter(([, q]) => ok(q) && !q.lod && !hiSet.has(q)).reverse(); swapOk = new Set();   /* (4 swaps a frame, the nearest up and the farthest down first: taken in list order, a full train pulling in left 10 - 13 riders within 18 m on the far model, the nearest 7.4 m away - review 80) */
      for (let i = 0; swapOk.size < 4 && (i < up.length || i < down.length); i++) { if (i < up.length) swapOk.add(up[i][1]); if (i < down.length && swapOk.size < 4) swapOk.add(down[i][1]); } }   // (8 m, not 10: at 10 the riders of an arriving train took the budget and the platform at 12-18 m went to the far model 76% more often - review 81) (everyone within 8 m is on the full model whatever the budget: review 4 still saw up to 10 far models within 6 m beside a train, review 80 a full arriving train's riders on it at 7.4 m) (and at high quality the full model to 18 m, budget allowing: the far model's baked faces split and smear mouths at 11 - 15 m - review 65, and were still seen at 13.9 m - review 79)
    this._goNow = false; this._exitNow = false; this._separate(dt); this._chats(dt, cam);
    for (let i = this.people.length - 1; i >= 0; i--) {
      const p = this.people[i]; if (!p.obj) continue;
      if (p.obj.userData.beyond !== !!this.beyondGlass) this._drawOrder(p.obj, !!this.beyondGlass);
      if (p.pet) this._petStep(p, dt);
      if (((p.state === 'sit') !== !!p.skirtSit || (p.skirtSit && p.skirtObj !== p.obj)) && this._sitCloth(p.char)) this._skirtSit(p, p.state === 'sit');
      if (this._skirted(p.char)) this._seatCloth(p);
      if (this._skirted(p.char) && this._seatDraped(p.char)) this._seatMorph(p, dt);   // (and again on a new model: swapped between the near and far model, a seated skirt kept its standing weights - review 37's dresses)
      if (p.bagRig && p.obj.visible && (p.bagRig.kind !== 'ruck' || p.state === 'sit' || p.bagRig.where !== 'back')) { if (p.leaving) p.obj.updateMatrixWorld(true); stepBag(p.bagRig, p.state === 'sit', p.state === 'pole', !!(p.lod && p.state === 'sit'), this._bagHow(p)); if (p.bagRig.carry) this._bagEase(p.bagRig, dt); }   // (a far-model rider is not animated every frame: its bones' world matrices can still be the standing bind pose's, which put the lap bag at the chin - review 8. fresh = read them after an update. And for one getting off, whose case is held by the hand at the door: a rider not animated every frame has the hand's world matrix from where the train was, up to 1 km back, and the case was handed over there and flew in to the walker - review 62's fix, caught by its own probe. Only the matrices: stepBag's fresh also sets the tow at once, and the case jumped to the hand in one frame - review 63)
      if (p.face) { let w = 0, open = 0, frown = 0; const r0 = REST_SMILE[p.char.id] || 0, I = p.face.morphTargetInfluences;
        if (cam && !p.hidden) { p.obj.getWorldPosition(v); if (v.distanceTo(cam) < BLINK.range) { const a = p.att; w = Math.max(r0, a ? a.sm || 0 : 0);
          // talking, laughing and frowning (expr.js): the mouth and brows, from what they are doing
          const e = moodStep(p.mood || (p.mood = {}), dt, this.rng, { talking: !!(p.chat && p.chat.talk[p.chat.a === p ? 0 : 1]), laughing: a && a.laugh > 0 ? 1 - a.laugh / LOOK.laughDur : 0, smile: w, press: !!(a && a.press > 0), phone: !!(p.hold && p.hold.target > 0), busy: p.state === 'walk' || p.state === 'go' });
          open = e.open; frown = e.frown; } }
        if (Math.abs(w - I[0]) > 0.002 || (!w && I[0])) I[0] = w; if (I.length > 2) { if (Math.abs(open - I[1]) > 0.002 || (!open && I[1])) I[1] = open; if (Math.abs(frown - I[2]) > 0.002 || (!frown && I[2])) I[2] = frown; }
        const br = p.face.userData.brow; if (br && br.morphTargetInfluences) br.morphTargetInfluences[0] = frown; if (p.mouth) p.mouth.set(open); }
      if (p.eyes && cam && !p.hidden) { p.obj.getWorldPosition(v); if (v.distanceTo(cam) < BLINK.range) { const a = p.att, g = gazeStep(p.gaze, dt, this.rng, { phone: !!p.hold, want: a && a.tgt && a.tgt !== 'about' ? (a.wy || 0) - (a.yaw || 0) : 0 }); if (Math.abs(g.y - p.eyes.y) + Math.abs(g.p - p.eyes.p) > 0.002) p.eyes.set(g.y, g.p); } }
      if (p.lids) { let c = 0; if (cam && !p.hidden) { p.obj.getWorldPosition(v); if (v.distanceTo(cam) < BLINK.range) c = blinkStep(p.blink, dt, this.rng, { sit: p.state === 'sit', phone: !!p.hold }); } if (p.face) c = Math.max(c, 0.2 * p.face.morphTargetInfluences[0]); if (c !== p.lids.c) p.lids.set(c); }   // a real smile narrows the eyes (the cheeks push the lower lids up): without it review 6 read the smiles as faint smirks
      p.stateT += dt; this._goNow = p.mode === 'go'; this._exitNow = false; if (p.bayOut && !this._offSlab(p.x, p.z)) { p.bayOut = null; p.bayN = 0; } this._exitNow = !!p.bayOut;
      /* (still off the platform and standing - their walk off it was held up and gave up: walk off again a second later. Nothing retried, and 4 in 10 visits left someone stood over the empty track for the rest of the visit - review 81) */
      if (p.bayOut && p.mode !== 'walk' && p.mode !== 'go' && !p.onArrive && !p.static && !p.stair && !p.hidden) { if ((p.bayT = (p.bayT || 0) + dt) > 1.0 + Math.min(2, 0.5 * (p.bayN || 0))) { p.bayT = 0; p.bayN = (p.bayN || 0) + 1; const f = this._slab(p.x, p.z, 0.35, p), S = this._slabOf(p)[0]; let tz = f.z; if (p.bayN > 2 && S) { const k = p.bayN - 2, o = (k & 1 ? 1 : -1) * Math.min(2.4, 0.6 * Math.ceil(k / 2)); tz = Math.min(S.z1 - 0.35, Math.max(S.z0 + 0.35, f.z + o)); } if (p.bayN >= 2) { let qb = null, eb = 1.0; for (const q of this.people) if (q !== p && !q.bayOut && q.mode === 'stand' && !q.onArrive && !q.static && !q.stair && !q.hidden) { const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < eb) { eb = e; qb = q; } } if (qb) this.standBack(qb); }   /* (the nearest stander, not the first found - review 83) */
        const w = this.walker; if (p.bayN >= 5 && w && ((p.x - w.x) * -Math.sin(w.yaw) + (p.z - w.z) * -Math.cos(w.yaw) < -1)) { p.x = f.x; p.z = tz; }   /* (still held off the edge after five tries, and behind the player: put on the slab - ya_knit looped walk/stand 30 s 0.3 m off it, review 83; not when merely far off - a 2.05 m jump at 19 m in front could be seen, review 84) */
        p.mode = 'walk'; p.revert = 'stand'; p.tx = f.x; p.tz = tz; p.stopHere = true; p.wait = 0; p.stuckT = 0; p.bestD = 1e9; this._enter(p, 'walk'); } } else p.bayT = 0;
      if (!p.static) {
        if (p.mode === 'walk') {
          if (p.wait > 0) { p.wait -= dt; p.sp = 0; if (p.wait <= 0) this._enter(p, 'walk'); }
          else {
            if (p.tx == null || arrived(p, Math.hypot(p.tx - p.x, p.tz - p.z))) {
              if (p.revert) this._settle(p);   // finished stepping out of the user's way: back to standing / the queue
              else { p.mode = 'stand'; p.tx = null; p.sp = 0; p.stopHere = false; p.yawT = this._faceTrack(); p.restT = 40 + this.rng() * 160; this._enter(p, 'stand'); }   // it walked to a place to wait: it waits there
            }
            if (p.mode === 'walk' && !(p.wait > 0)) {
              const moved = this._step(p, dt, p.speed * 0.85), dd = Math.hypot(p.tx - p.x, p.tz - p.z);
              this._progress(p, moved, dd, dt, 0.05);
              if ((!moved && !p.standingBack) || p.stuckT > 1.6) { const wasBack = p.standingBack; p.standingBack = false; p.tx = null;   /* (one walking back from the doors keeps trying for a moment: one blocked frame ended the walk at the edge - review 27, 8 of 37) */ p.stopHere = false; p.sp = 0; p.stuckT = 0; if (p.revert) this._settle(p); else { p.mode = 'stand'; p.yawT = this._faceTrack(); p.restT = 40 + this.rng() * 160; this._enter(p, 'stand'); }
                if (wasBack && (p.backTries = (p.backTries || 0) + 1) < 14 && this.site && this.site.edgeX != null && Math.abs(p.x - this.site.edgeX) < 1.0) this.standBack(p, true); else if (!wasBack) p.backTries = 0; }   // boxed in / going nowhere: wait here instead, never shuffle on the spot (but one stuck on the way back from the edge tries another spot, three times: review 33)
            }
          }
        } else if (p.mode === 'stand') {
          // people wait where they stand. Once in a long while one of them moves to another place (never while someone is close to them, or a train is due)
          if (p.restT != null && (p.restT -= dt) < 0 && p.rect && !(p.att && p.att.near) && !(this.site && this.site.due > 0.5)) {
            p.restT = 60 + this.rng() * 180; const c = this._waitSpot(p.rect, { self: p, from: { x: p.x, z: p.z }, late: 0.6 });
            if (c && Math.hypot(c.x - p.x, c.z - p.z) > 1.5) { p.mode = 'walk'; p.tx = c.x; p.tz = c.z; p.wait = 0; p.stopHere = true; p.bestD = 1e9; p.stuckT = 0; p.turnT = 0; p.speed = 0.8 + this.rng() * 0.25; this._enter(p, 'walk'); }
          }
        } else if (p.mode === 'queue') {
          const dq = Math.hypot(p.tx - p.x, p.tz - p.z); p.stopHere = true;   // its place in the line is somewhere to stand: it brakes into it
          if (p.state === 'walk' ? !arrived(p, dq) : dq > 0.15) {
            const moved = this._step(p, dt, p.speed * 0.9);
            this._progress(p, moved, dq, dt, 0.05);
            if (moved) { p.blockT = 0; if (p.state !== 'walk') this._enter(p, 'walk'); }
            else { p.blockT = (p.blockT || 0) + dt; if (p.state === 'walk' && p.blockT > 0.3) this._enter(p, 'stand'); }   // boxed in: wait quietly
            if (p.stuckT > 2.5) { p.tx = p.x; p.tz = p.z; p.stuckT = 0; p.yawT = p.qyaw; p.sp = 0; this._enter(p, 'stand'); }   // no way through to its place: wait where it stands
          } else if (p.state === 'walk') { p.yawT = p.qyaw; p.sp = 0; this._enter(p, 'stand'); }
        } else if (p.mode === 'go') {
          if (p.delay > 0) { p.delay -= dt; if (p.hidden) continue; }   // streamers stay invisible until their turn; queued boarders idle in the line
          else {
            if (!p.goStarted) {
              p.goStarted = true; p.bestD = 1e9; p.stuckT = 0; p.turnT = 0; p.blockT = 0; p.sp = 0; p.stopHere = false;   // a passenger on the way to a door or the stairs does not stop for them
              if (p.hidden) { p.hidden = false; p.obj.visible = true; p.yaw = p.yawT = Math.atan2(-(p.tx - p.x), -(p.tz - p.z)); p.yw = 0; }   // a streamer appears already facing the way it goes
              this._enter(p, 'go', 0.2);
            }
            const moved = p.rail ? this._railStep(p, dt, p.speed) : this._step(p, dt, p.speed, p.blockT > 0.8 ? 2 : 1);   // walks round people and furniture; only a person truly boxed in for a moment goes through
            p.blockT = moved ? 0 : p.blockT + dt; if (p.yAt) p.y = p.stair ? p.yAt(p.x, p.z) : p.ty ?? p.y; else if (yAt) p.y = yAt(p.x, p.z, p.y);
            const dd = Math.hypot(p.tx - p.x, p.tz - p.z);   // progress-based watchdog: sliding along a wall without getting closer is being stuck too
            this._progress(p, moved, dd, dt, 0.03); if (p.stair) p.stuckT = 0;   // (on the stairs there is nowhere else to go: wait for the person in front)
            if (dd < (p.legR || 0.35) && p.path && p.path.length) { const n = p.path.shift(); p.tx = n.x; p.tz = n.z; p.rail = !!n.rail; p.stair = !!n.stair; p.legR = n.r || 0; if (n.speed) p.speed = n.speed; p.bestD = 1e9; p.stuckT = 0; p.turnT = 0; p.stopHere = !p.path.length && !!p.onArrive; }   // the next leg of a route (door, aisle, seat)
            else if (dd < (p.onArrive ? 0.12 : 0.35) || p.stuckT > (p.routed && p.onArrive ? 6 : 2.5)) {   /* (one getting off, held up, joins those waiting after 2.5 s as anyone else does: review 23 saw them stand frozen for 6 s first) */ if (p.onArrive && p.onArrive(p, dd < 0.6) === 'keep') { this.release(p); continue; } if (!p.onArrive && dd >= 0.35 && p.obj.visible && !p.hidden && this._onFloor(p.x, p.z, 0)) { this.release(p); continue; } this._drop(p); this.people.splice(i, 1); continue; }   // (stuck in plain view on the platform - someone getting off, held up on the way to the stairs - they stand there, one of the people waiting, rather than vanish: review 22, 27 in 10 runs)
          }
        }
      }
      if (p.madeWayT > 0) p.madeWayT -= dt;
      if (!p.hidden && p.obj.visible) this._attend(p, dt);   // (riders too, though they are static: review 3 counted no smile and no look round in 1512 rider samples)
      if (!p.static) this._turn(p, dt); if (p.tween && (p.static || p.settleGait)) this._tweenStep(p, dt);
      if (p.settleTurn) this._settleTurnStep(p, dt);
      if (p.settleGait && p.state === 'sit' && (!p.gait || (p.gait.wL <= 0 && p.gait.wU <= 0))) { p.settleGait = false; p.static = true; p.yawT = null; }   // (the gait has let go of the legs: a rider again)
      // idle-variant rotation (phone / talk / look / fidget ...)
      if (p.state !== 'walk' && p.state !== 'go' && p.stateT > p.nextT && p.obj.visible) this._enter(p, p.state);
      this._pace(p, dt);
      this._place(p, false);
      let dist = 0; if (cam) { p.obj.getWorldPosition(v); dist = v.distanceTo(cam); }
      if (cam && hiSet && p.char.lodNode && p.char.node && (swapOk.has(p) || (p.lod && dist < 6.5)) && !p.hidden) {   /* (in the middle of sitting down or getting up too: the blend is carried across - review 44's boarder who sat on air was the clip restarted at full weight; held back to the end of the blend, the far model stayed in use at 6-7 m - review 45) */ const wantLod = !hiSet.has(p); if (wantLod !== !!p.lod) { this._swapLod(p, wantLod); swaps++; } }   // (anyone within 6.5 m on the far model swaps at once: review 3 saw everyone near on it for half a second after boarding)
      if (!p.hidden) p.obj.visible = dist < this.rVis;
      const gw = p.gait && p.gait.g, animate = (dist < this.rAnim || p.v > 0.2 || ((p.state === 'walk' || p.state === 'go') && !p.paused) || (gw && (gw.walking || gw.wk > 0 || p.gait.wU > 0)) || (p.fadeEnd && this._clock < p.fadeEnd + 1)) && p.obj.visible, upd = animate || p.dirty, hold = p.hold;
      if (upd && p.look) p.look.restore();
      if (upd && p.grip) p.grip.rig.restore();
      if (upd && p.pipeRig) p.pipeRig.restore();
      if (upd && hold && hold.rig) hold.rig.restore();   // the layers come off in the reverse order they went on: the hold's (arms, phone), then the gait's, leaving the mixer's own pose on the bones before it advances (see gait_three.js)
      if (upd && p.gait && p.gait.rig) p.gait.rig.restore();
      if (upd) this._poseRestore(p);   // (and the pose blend's, which went on first)
      if (p.manFade) this._manFade(p);
      if (animate) { p.mixer.update(dt); p.dirty = false; if (p.poseFrom) this._poseBlend(p, dt); if (this.gaitOn && !p.static) { this._carryStep(p, dt); this._gaitStep(p, dt); } else if (this.gaitOn && (p.state === 'stand' || p.state === 'pole' || p.gait) && !(p.tween && !p.settleGait && !p.gait)) this._gaitStep(p, dt);   /* (not while a rider is carried by a tween with no gait of their own - standing up out of a seat: made then, it skated a foot 24 - 39 cm as the body left the seat - review 50) */   /* (a standing rider too: the idle clips turn the pelvis but never move it, so the shoes slid 8 - 12 cm side to side together every few seconds - review 49; planted by the gait they stay, and step when the body has drifted off them) */ } else if (p.dirty) { if (p.manFade) this._manFade(p, true); p.mixer.update(this.crossfade + 0.05); p.dirty = false; }
      // (a far person is animated until the walk has wound down and the clip's fade is over, and for a second after any clip change, so the feet step to the new stance: frozen at the moment they slowed below
      // 0.2 m/s, then switched to the idle clip with the gait stripped off, the hand jumped 0.28 - 0.35 m in one frame - review 60's grip snap at a stop, caught 40 m out at Partick; the gait re-applied in no time over the new clip instead held a 0.28 m straddle; and anyone setting off: frozen until 0.2 m/s, the first step was caught up in one frame, a 0.12 - 0.15 m foot pop at half of all far starts - review 61)
      if (p.poseFrom && !animate && (p.poseIdle = (p.poseIdle || 0) + dt) > 0.5) { this._poseEnd(p); p.dirty = true; } else if (animate) p.poseIdle = 0;   // (only after half a second un-animated: a walker pausing for a frame lost the rest of a 0.8 s arm blend and the hand jumped 0.16 m - review 68)   /* (dropped part-way - not animated now - the bones the clip never moves go back to their rest: left as the blend had them, a boarder made far off kept the old walker's pelvis and stood 15 cm into the floor - the both-circles audit's woman_scarf) */   // (the blend itself goes on before the gait, above: done after it, it pulled the legs the gait had planted on the old body's feet back towards the old pose, and the feet slid 0.1 - 0.3 m - review 61)
      if (upd && p.fadeEnd && this._clock < p.fadeEnd && (p.state === 'sit' || p.wasSit)) this._floorFeet(p);
      if (upd) this._pipeStep(p); if (hold && upd) this._holdStep(p, dt, !animate);
      if (upd) this._gripStep(p, dt, !animate);
      if (upd) this._fingers(p, dt, !animate);
      // the look goes on after the hold (put on first, it sent a texting arm to 97% of full stretch at a full turn of the head). Someone holding a phone turns head and neck only: the shoulders, and so the hands, stay put
      if (upd || p._fsOn !== (dist < 16 && !p.hidden && p.obj.visible)) { p._fsOn = dist < 16 && !p.hidden && p.obj.visible; this._footShade(p, p._fsOn); }
      if (animate && p.att && dist < 14) {
        const a = p.att, still = p.state !== 'walk' && p.state !== 'go', chest = still && dist < 8 ? Math.sin(a.breath) * 0.011 + a.bob * 0.03 : 0, pitch = a.pitch - (a.drop || 0) * 0.13;
        if (Math.abs(a.yaw) > 0.004 || Math.abs(pitch) > 0.004 || chest) { if (!p.look || p.look.obj !== p.obj) p.look = new LookRig(this.THREE, p.obj); const e = hold && hold.w > 0 ? hold.w * hold.w * (3 - 2 * hold.w) : 0, hk = 1 - e * (hold && hold.kind === 'call' ? 0.7 : 0); const gw = p.grip ? p.grip.w : 0, b = 1 - Math.max(e, gw * gw * (3 - 2 * gw)); p.look.apply(a.yaw * hk, pitch * hk, chest * b, b); }   /* (nor the shoulders of a rider holding a pole: turned after the hand had closed on it, they took it 5 cm off and the fist held air - both reviews r160) */   // (held to the hold's own eased weight: switched on whole when the weight fell under 0.02, the shoulders turned back with the head in one frame and the hand jumped 0.12 m as the phone went away - review 61)
      }
      if (upd && p.pipeRig) p.pipeRig.lay();   /* (after the look: the blowpipe goes to the mouth where the head has turned it) */
      if (upd && p.bagRig && p.bagRig.where === 'hand' && p.obj.visible) stepBag(p.bagRig, false, p.state === 'pole', false, HELD);   /* (a bag in the hand goes on last, where the hand is this frame: placed from the frame before, a walker's handbag hung up to 8 cm beside the fist - both reviews r162) */
    }
  }
  // ------------------------------------------------------------------ the procedural walk (gait.js: the maths, gait_three.js: the skeleton)
  /** switch the procedural walk on or off: off = the captured clip walk the game had before it (the baseline of research/people-motion-rubric.md) */
  setGait(on) {
    this.gaitOn = !!on;
    if (!on) for (const p of this.people) if (p.gait) { if (p.gait.rig) p.gait.rig.restore(); p.gait = null; }
  }
  /** the plain `walk` clip of a character (not walk_bag, whose hand is curled round a bag there is no model of), or null */
  _plainWalk(ch) { const a = ch.pools.walk; return a && a.find((c) => /(^|__)walk$/.test(c.name)) || null; }
  /** a character's rest skeleton and feet for the gait (gait_three.readBody), measured once from an unanimated clone of the level of detail the person wears: the simplified
   *  model's skeleton is NOT the full one's (bones a percent or so shorter, the root an inch higher), and a gait solved for the wrong one leaves the feet floating. null (never
   *  retried) if the rig is not the expected one. */
  _gaitBody(ch, lod) {
    const key = lod && ch.lodNode ? 'gbLo' : 'gbHi';
    if (ch[key] === undefined) { try { ch[key] = readBody(this.THREE, this._clone(ch, key === 'gbLo')); } catch (e) { ch[key] = null; } }
    return ch[key];
  }
  /** the options a person's gait is made with: a little individuality (it is a crowd, not a squad) - how much each arm swings, how much the body bobs and sways, how the feet
   *  toe out, how quick their steps are for their speed - none of it is in the clip. Fixed for the person, so a re-plant (below) does not change who they are. The traits and the
   *  seed of the step-to-step wander (gait.js VARY) come from the character's id and how many of that character have walked before, not from the order the crowd was made in, so a
   *  recording of one character is the same whatever else is on the platform. */
  /** Fingers. The clips leave the hands nearly flat (a quarter of a radian over three joints), which reads as an open, offering palm on a swinging arm. A hand at
   *  rest hangs half closed, and a hand on a handle is closed round it. This goes on after the mixer (which writes the fingers afresh at every update): relaxed
   *  for both hands, a grip for the hand with a bag or a case handle in it. A hand on a phone, a pole or a rail, waving or pointing keeps the clip's own fingers. */
  _fingers(p, dt, snap) {
    const clip = p.cur ? p.cur.getClip().name : '', onPole = p.poleAt && p.poleHand != null && /pole|rail/.test(clip), ph = p.hold && p.hold.w > 0.02 ? p.hold : null; if ((/phone|wave|point/.test(clip) && !ph) || (/pole|rail/.test(clip) && !onPole)) return;   // (a hand on a pole is closed round it: review 15 saw an open claw)
    let f = p.fing; if (!f || f.obj !== p.obj) f = p.fing = this._fingerRig(p.obj, f, p.char.made ? (p.lod && p.char.lodNode) || p.char.node : null); if (!f.ok) return;
    const rg = p.bagRig, gh = rg && p.obj.visible ? rg.gh : -1, held = p.hold && p.hold.w > 0;
    for (let s = 0; s < 2; s++) {
      if (held && !ph) continue;
      // a phone is held with the fingers bent round its edges, not on a flat open hand (review 35/36): a call in the right hand
      const want = ph ? (ph.kind === 'call' ? (s === PHONE_SIDE ? 0.55 * ph.w : 0) : 0) :   /* (texting: the fingers stay flat on the phone's back - bent, they left it floating over them, review 39) */ gh === s || (onPole && p.poleHand === s) ? 1 : /piper/.test(p.char.id) ? 0.3 : 0; f.c[s] = snap || f.c[s] < 0 ? want : f.c[s] + (want - f.c[s]) * Math.min(1, dt * 7); const c = f.c[s], q = this._fq || (this._fq = new this.THREE.Quaternion()), X = this._fx || (this._fx = new this.THREE.Vector3(1, 0, 0));
      for (const b of f.side[s]) { const a = b.rel + (b.grip - b.rel) * c; b.bone.quaternion.copy(b.rest).multiply(q.setFromAxisAngle(X, a)); }
    }
  }
  /** `tpl`: a made person's own unposed figure, to read the resting fingers from - their inverse bind matrices hold the pose they were modelled in, not the rest */
  _fingerRig(obj, old, tpl = null) {
    const T = this.THREE, f = { obj, ok: false, side: [[], []], c: old ? old.c : [-1, -1] }; let skel = null; obj.traverse((o) => { if (!skel && o.isSkinnedMesh) skel = o.skeleton; }); if (!skel) return f;
    const restW = new Map(), m = new T.Matrix4(); skel.bones.forEach((b, i) => restW.set(b, m.clone().copy(skel.boneInverses[i]).invert()));
    const tplQ = tpl ? new Map() : null; if (tpl) tpl.traverse((o) => { if (o.isBone) tplQ.set(this.canon(o.name), o.quaternion.clone()); });
    const REL = { index: [0.30, 0.42, 0.26], middle: [0.38, 0.50, 0.30], ring: [0.46, 0.56, 0.34], pinky: [0.52, 0.60, 0.36], thumb: [0.10, 0.16, 0.20] }, GRIP = { index: [1.05, 1.20, 0.65], middle: [1.10, 1.25, 0.70], ring: [1.12, 1.25, 0.70], pinky: [1.12, 1.22, 0.70], thumb: [0.22, 0.45, 0.50] };
    for (const b of skel.bones) {
      const k = /^(index|middle|ring|pinky|thumb)_0([123])_([lr])$/.exec(b.name); if (!k || !restW.has(b.parent)) continue;
      const loc = m.clone().copy(restW.get(b.parent)).invert().multiply(restW.get(b)), rest = (tplQ && tplQ.get(b.name)) || new T.Quaternion().setFromRotationMatrix(loc);
      f.side[k[3] === 'l' ? 0 : 1].push({ bone: b, rest, rel: FINGER_SIGN * REL[k[1]][k[2] - 1], grip: FINGER_SIGN * GRIP[k[1]][k[2] - 1] });
    }
    f.ok = f.side[0].length > 0; return f;
  }
  _gaitOpts(p) {
    const id = p.char.id, n = this._gcount[id] = (this._gcount[id] || 0) + 1, r = mulberry32(G.seedOf(id) + 977 * n), tab = ARM_OUT[id];
    const bg = p.bag && p.bag.hand ? p.bag.kind : '', ao = ((tab && tab.walk) || [8, 8]).slice(); if (bg === 'trolley') ao[0] += 7;   // (the left hand carries: bags.js)
    return { armOut: ao, hold: [bg === 'trolley' ? 1 : /case|holdall|shopper/.test(bg) ? 0.8 : bg ? 0.35 : 0, 0], trail: [bg === 'trolley' ? 22 : 0, 0], seed: (G.seedOf(id) + 7919 * n) >>> 0,
      var: { arm: (0.8 + 0.4 * r()) * (p.char.elder ? 0.7 : p.char.kid ? 1.15 : 1), elbow: (0.7 + 0.6 * r()) * (p.char.elder ? 0.8 : p.char.kid ? 1.2 : 1), bob: 0.9 + 0.2 * r(), sway: 0.85 + 0.3 * r(), yawBias: (r() - 0.5) * 3, cad: (0.95 + 0.1 * r()) * (/pencil/.test(p.char.outfit) ? 1.1 : 1) * (p.char.elder ? 1.04 : 1), wid: (0.75 + 0.55 * r()) * (p.char.elder ? 1.25 : 1), stoop: p.char.elder ? 4 + 4 * r() : 0 } };
  }
  /** One frame of the gait, after the mixer: the gait is told where the person is (position, heading, the ground speed they actually covered) and writes over the clip's pose.
   *  Two layers, with their own weights (gait_three.js): the upper body (pelvis, trunk, head, arms; wU) is the gait's while the person walks and for GAIT_TAIL after the last step
   *  (the arms settle), then goes back to the clip; the legs (wL) are the gait's from the first step for good, solved against whatever pelvis the person has, so the feet that were
   *  planted stay planted whatever the idle clips do, and a person who turns on the spot re-plants them with steps. Hands stay with the clip. */
  /** where the person's ankles are now, as drawn (the parent's frame, [x, z] each), for a gait to plant its feet on; null if the bones cannot be read */
  _clipAnkles(p) {
    const o = p.obj, par = o && o.parent; if (!par) return null;
    o.updateMatrixWorld(true); const v = this._v, out = [];
    for (const n of ['foot_l', 'foot_r']) { let b = null; o.traverse((x) => { if (!b && x.isBone && x.name.endsWith(n)) b = x; }); if (!b) return null; b.getWorldPosition(v); par.worldToLocal(v); out.push([v.x, v.z]); }
    return out;
  }
  _rootOffNow(p) { if (!(p.rootOff && p.poseFrom)) return [0, 0]; const u = Math.min(1, p.poseT / POSE_FADE), w = 1 - u * u * (3 - 2 * u); return [p.rootOff.x * w, p.rootOff.z * w]; }
  _gaitStep(p, dt) {
    const ro = this._rootOffNow(p), X = p.x + ro[0], Z = p.z + ro[1];   // (where the body is DRAWN: handed over, it is drawn where the old body stood and eased across - told the gait it was already at its new spot, the planted feet jumped 0.12 m and glid back - review 61)
    const walking = ((p.state === 'walk' || p.state === 'go') && !p.paused) || !!(p.tween && p.tween.step && p.settleGait && p.state !== 'sit'), standing = (p.state === 'stand' || p.state === 'pole' || !!p.paused || (p.settleGait && p.state !== 'sit')) && !p.gaitRelease; let gs = p.gait;   // (gaitRelease: turned to sit down, the legs go back to the clip before the sit starts)
    if (!gs) {
      if (!walking && !standing) return;   // (anyone standing has the gait on the legs: their feet stay planted while the clip sways the body)   // nobody who has neither walked nor is about to pivot needs it; one who pivots on the spot does (the idle clip's feet turn with the body)
      const gb = this._gaitBody(p.char, p.lod); if (!gb) return;
      const opts = this._gaitOpts(p); gs = p.gait = { g: G.newGait(gb.body, { ...opts, plantAt: this._plantFrom(p) || this._clipAnkles(p) }),   // (handed over: the legs are the gait's from the first frame, on the feet the old body stood on; eased in from the clip, the clip's legs dragged them)
      opts, gb, wU: 0, wL: p.poseFrom && p.poseFrom.feet ? 1 : 0, hold: walking ? 0 : GAIT_TAIL, rig: null, phase: 0, t: this._clock, px: X, pz: Z, py: p.yaw };
    }
    if (this._clock - gs.t > 0.3 || Math.hypot(X - gs.px, Z - gs.pz) > 0.6) { gs.opts.seed = (gs.opts.seed + 0x9e3779b1) >>> 0; gs.g = G.newGait(gs.gb.body, { ...gs.opts, plantAt: this._clipAnkles(p) }); gs.px = X; gs.pz = Z; gs.py = p.yaw; }   // not seen for a while / moved bodily (not walked): plant afresh
    { const quiet = p.settleGait && p.state !== 'pole' ? (p.char.pools.idle || []).find((c) => /idle_a$/.test(c.name)) : standing && p.curClip && !/^walk/.test(p.curClip.name) ? p.curClip : null; gs.g.standAt = quiet ? this.measure(p.char, quiet).ankles2 : null; }   // (a stepped turn ends standing where the idle clip has its feet: the hand-back to the clip slid a foot 35 - 39 cm - review 47)
    if (walking) gs.hold = 0; else gs.hold += dt;
    gs.wU = walking || gs.hold < GAIT_TAIL ? Math.min(1, gs.wU + dt / GAIT_IN) : Math.max(0, gs.wU - dt / GAIT_OUT);
    gs.wL = walking || standing ? Math.min(1, gs.wL + dt / GAIT_IN) : Math.max(0, gs.wL - dt / GAIT_OUT); gs.t = this._clock;
    if (gs.wU <= 0 && gs.wL <= 0) { gs.g.placed = false; gs.g.walking = false; gs.px = X; gs.pz = Z; gs.py = p.yaw; return; }   // by clip again: the next walk plants its feet where the person stands then
    const n = Math.min(4, Math.max(1, Math.ceil(dt * 30))), dy = angDiff(gs.py, p.yaw), stopD = p.stopHere && p.tx != null && walking ? Math.max(0, Math.hypot(p.tx - p.x, p.tz - p.z) - STEER.ARR) : null;   // metres to go to the place where it will stand (steer.js brakes to rest ARR short of it)
    for (let i = 1; i <= n; i++) { const f = i / n; G.gaitUpdate(gs.g, dt / n, { x: gs.px + (X - gs.px) * f, z: gs.pz + (Z - gs.pz) * f, yaw: gs.py + dy * f, v: p.v, walking, stopD }); }
    gs.px = X; gs.pz = Z; gs.py = p.yaw;
    if (!gs.rig) gs.rig = new GaitRig(this.THREE, p.obj, gs.gb);
    const T = G.gaitTargets(gs.g), sol = gs.wU > 0 ? G.gaitSolve(gs.g, T) : null; let legs = sol;
    if (!sol || gs.wU < 0.999) {   // the legs reach for their planted feet from the pelvis the person really has: the clip's, or the blend of the clip's and the gait's
      let pel = gs.rig.clipPelvis();
      if (sol) { const c = pel, w = gs.wU, b = sol.pelvisW; pel = { pos: [c.pos[0] + (b.pos[0] - c.pos[0]) * w, c.pos[1] + (b.pos[1] - c.pos[1]) * w, c.pos[2] + (b.pos[2] - c.pos[2]) * w], q: G.qslerp(c.q, b.q, w) }; }
      legs = G.gaitSolve(gs.g, T, { legsOnly: true, pelvis: pel });
    }
    let wArm = gs.wU; if (p.poseFrom && p.poseFrom.armUp) { const ua = Math.min(1, p.poseT / ARM_FADE); wArm = Math.min(wArm, ua * ua * (3 - 2 * ua)); }   // (the walk's arm swing comes in as the pole arm comes down, not over GAIT_IN: that dropped the hand 0.6 m in 0.2 s - review 65)
    gs.rig.apply(sol, gs.wU, legs, gs.wL, wArm); gs.phase = gs.g.phase;
  }
  /** ground speed (m/s) at which the walk cycle's planted foot does not slip: on the real skinned soles the mean contact-point speed over the stance is the asset's own
   *  `walkSpeedMps` x ~1.07 (adults 1.02-1.10, children 1.06-1.09 across the rigs), so nothing needs measuring at run time */
  _strideOf(ch) { return ch.walkSpeed * 1.07; }
  /** stride matching: the walk cycle's playback rate follows the speed the person ACTUALLY moved this frame (steering, separation, the user's
   *  body-avoidance shove and wall slides all included), so planted feet stay planted instead of skating. */
  _pace(p, dt) {
    if (p.px == null || !(dt > 0)) { p.px = p.x; p.pz = p.z; p.v = 0; return; }
    // standing (held up): the crowd's little nudges are not taken - feet planted in the standing pose do not slide (review 24: 16 of 30 pauses slid over 10 cm,
    // up to 0.41 m). How far the crowd asked them to move decides when they walk on.
    p.intent = Math.hypot(p.x - p.px, p.z - p.pz) / dt;
    if (p.paused && !p.static && p.intent < 0.5) { p.x = p.px; p.z = p.pz; }
    const v = Math.hypot(p.x - p.px, p.z - p.pz) / dt; p.px = p.x; p.pz = p.z;
    p.vRise = v > p.v + 0.02 ? (p.vRise || 0) + dt : 0;   // (how long the speed has been rising, frame on frame: a walk-off, not a queue's nudge)
    p.v = v > 4 ? 0 : p.v + (v - p.v) * Math.min(1, dt * (v < 0.7 && p.v < 0.7 && !(p.vRise > 0.066) ? 4 : 12));   // teleports are not walking   (shuffling in a queue the crowd's nudges come and go frame to frame: smoothed at 12/s there, the speed flicked 0.16 - 0.41 - 0.20 m/s and the planted foot stepped 5 cm a frame - review 65; but a speed rising for more than two frames is a walk-off and is followed at once: eased at 4/s, the gait was told 0.37 m/s of a body doing 0.62, and its feet fell behind - review 66)
    if (p.v > 0.15 && p.hold && p.hold.target > 0 && p.state !== 'sit' && !p.settleTurn && !p.settleGait) this._holdTo(p, null);   // moving off (stepping aside for someone, shuffled along): the phone goes away (not the slide back into a seat: that put the phone away for good and left the sit_phone clip cupping nothing - review 45)
    if ((p.state === 'walk' || p.state === 'go') && p.cur) {
      // held up (a jam on the way to the doors): after half a second still, they stand - feet together, the quiet stance - and walk on when there is room. Left in the walk
      // with no speed, the stride froze half taken with the arms mid-swing for seconds at a time (review 19: 1.4 - 5.1 s, a bent-knee half stride in a crowd)
      if (p.v < 0.08) p.stillT = (p.stillT || 0) + dt; else if (p.v > 0.15) p.stillT = 0;
      p.pauseT = p.paused ? (p.pauseT || 0) + dt : 0;
      p.goT = p.paused ? 0 : (p.goT == null ? 9 : p.goT + dt);   // (how long since they last walked on)
      // (in sooner, out only on a clear move after a moment: review 20 saw a crawling jam flick between the two up to 39 times a minute)
      const still = !p.static && (p.paused ? !((p.intent > 0.25 && p.pauseT > 1.5) || p.intent > 0.5) : p.stillT > 0.3 && p.goT > 1.0);   /* (out only after 1.5 s: at 0.8 a jam stopped and started up to 50 times a minute - review 37; held walking longer than 1 s, walkers froze in the walk clip instead) */   // (and once on the move, a moment before they stop again: review 33 counted 47 stops and starts a minute)   // (but moved along briskly, they walk at once: review 21 saw a pushed walker glide 0.42 m in the standing pose)
      if (still !== !!p.paused) { p.paused = still; if (!still) p.stillT = 0;   /* (walking on, the stillness that stopped them is spent: left at 0.3 s or more it stopped them again the next frame, before the smoothed speed had reached 0.15) */
         const ch = p.char, qi = [...ch.id].reduce((h, k) => h + k.charCodeAt(0), 0) % 2 ? /idle_b$/ : /idle_a$/, quiet = ch.pools.idle.find((c) => qi.test(c.name)) || ch.pools.idle[0];   /* (one stance or the other by who they are: two held up together stood "in near-identical mannequin poses" - reviews r164, both) */ this._play(p, still ? quiet : (this.gaitOn && this._plainWalk(ch)) || this._clip(ch, 'walk') || quiet, 0.4); }
      if (!p.paused && p.cur) p.cur.timeScale = Math.min(1.8, p.v / this._strideOf(p.char));
    } else if (p.paused) p.paused = false;
  }
  /** a boxed-in passenger may squeeze past people (closer than the 0.45 m everyone else keeps) but not through them: no step ends inside 0.3 m of anyone, unless it moves
   *  away from them (gp7: alighters in a crush passed 0.07 m apart, centre to centre) */
  _core(p, nx, nz, R = 0.3) {
    for (const q of this.people) { if (q === p || q.hidden || !q.obj || q.static) continue; const dn2 = (q.x - nx) ** 2 + (q.z - nz) ** 2; if (dn2 < R * R && dn2 < (q.x - p.x) ** 2 + (q.z - p.z) ** 2) return false; }
    return true;
  }
  /** does a step to (nx,nz) keep clear of closing on anyone within R? The shorter-step fallback in _step must not let side-by-side walkers creep into each other: with only the
   *  0.45 m rule, pelvis pairs under 0.30 m rose from 0 to 98 frames in 130 s at St Enoch (review 73) */
  _noCloser(p, nx, nz, R) {
    const sx = nx - p.x, sz = nz - p.z, sl = Math.hypot(sx, sz) || 1;
    for (const q of this.people) { if (q === p || q.hidden || !q.obj || q.static) continue; const dn2 = (q.x - nx) ** 2 + (q.z - nz) ** 2; if (dn2 >= R * R || dn2 >= (q.x - p.x) ** 2 + (q.z - p.z) ** 2) continue;
      // ... but someone straight ahead is a leader to follow, not a neighbour to creep into: closing on them is fine while the gap stays 0.40 m (refusing it halted
      // staff_woman dead five times in 0.55 s, trailing a walker 0.45 m ahead - review 74)
      const qx = q.x - p.x, qz = q.z - p.z; if ((qx * sx + qz * sz) / sl > 0.8 * Math.hypot(qx, qz) && dn2 >= 0.40 * 0.40) continue;
      return false; }
    return true;
  }
  /** may this person stand at (nx,nz)? On the slab (inset m), clear of furniture, the user and every other person - except that stepping AWAY from something already too close is always allowed */
  /** a braking coast (a few cm) may end where the floor map allows, or anywhere when the walker already stands outside it: the map changes under people as trains come and go,
   *  and a walker it left outside stopped dead from 0.73 m/s in one frame at 2.5 m (review 77, woman_elder; 4 of the 4 one-frame stops traced at St Enoch) */
  _coastFloor(p, x, z) { return this._onFloor(x, z, 0.12) || !this._onFloor(p.x, p.z, 0.12); }
  /** one standing inside the edge margin (asked to stand back from the edge, or pushed there) may step further in: no step passed the 0.22 m inset, even an inward one, and a
   *  stander at the slab edge held a walk-off neighbour and themselves in walk mode for 74 s (review 84 item 2) */
  _deeper(x, z, nx, nz, m) { if (!this._onFloor(nx, nz, 0) || !this._onFloor(x, z, 0)) return false; const dep = (a, b) => { let lo = 0, hi = m; for (let k = 0; k < 10; k++) { const c = 0.5 * (lo + hi); if (this._onFloor(a, b, c)) lo = c; else hi = c; } return lo; };
    return dep(nx, nz) > dep(x, z) + 1e-5; }
  _freeStep(p, nx, nz, m = 0.22) {
    if (!this._onFloor(nx, nz, m) && !(p.bayOut && this._slabD(nx, nz, p) < this._slabD(p.x, p.z, p) - 1e-4) && !this._deeper(p.x, p.z, nx, nz, m)) return false;   /* (one left off the platform between the doorways may step anywhere nearer it: every step failed the floor test, and they stood over the track - review 81) */
    const w = this.walker; if (w) { const dn = Math.hypot(nx - w.x, nz - w.z); if (dn < 0.86 && dn < Math.hypot(p.x - w.x, p.z - w.z)) return false; }
    for (const a of this.avoid) if (nx > a.x0 - 0.22 && nx < a.x1 + 0.22 && nz > a.z0 - 0.22 && nz < a.z1 + 0.22) return false;
    for (const q of this.people) {
      if (q === p || q.hidden || !q.obj || q.static) continue;
      const dn2 = (q.x - nx) ** 2 + (q.z - nz) ** 2; if (dn2 >= 0.45 * 0.45) continue;
      if (dn2 > (q.x - p.x) ** 2 + (q.z - p.z) ** 2) continue;   // already inside each other's space: moving apart is fine
      return false;
    }
    return true;
  }
  /** One steering step toward (tx,tz). The straight line is tried first, then wider and wider veers (to the person's preferred side first, so two people meeting head-on pass on
   *  opposite sides); the chosen direction is the heading the person wants, and steer.js turns them toward it and speeds them up or brakes them (a person is a unicycle: they move
   *  the way they face, at a limited acceleration and braking, slowly while their facing is far off, and braking into the target when p.stopHere) - no snapping, no crab-walking,
   *  no jitter, nobody stopped dead.
   *  lvl 0: normal wanderer / queuer (slab inset 0.22); 1: passenger going for a door / the stairs (inset 0.12, still walks round people); 2: boxed-in passenger (floor, and no
   *  closer than 0.36 m to anyone it is closing on - 0.3 m let one brush past another at 0.19 m pelvis to pelvis, review 76).
   *  Returns false when there is no way forward (the person then faces the goal and stands still - never a random shuffle). */
  /** the player, ahead on the way a walker faces: brake for the 0.86 m _freeStep keeps them off, from far enough out to do it at a walking pace. Without it the picked heading veered round
   *  the player, the way they faced did not yet, the step failed and they braked at 3.9 m/s2 from 1.1 m/s - in the first five seconds of every St Enoch visit, 1.8 m from the eye (review 82) */
  /** does the way (ux, uz) enter the player's circle (0.88 m) within the distance d to the target, or the next 1.2 m of it? */
  _intoWalker(p, ux, uz, d) { const w = this.walker; if (!w) return false; const ex = w.x - p.x, ez = w.z - p.z, proj = ex * ux + ez * uz, L = Math.abs(ex * uz - ez * ux); if (proj <= 0 || L >= 0.88) return false; return proj - Math.sqrt(0.88 * 0.88 - L * L) < Math.min(d, 1.2); }
  _walkerCap(p, hx, hz) { const w = this.walker; if (!w) return Infinity; const ex = w.x - p.x, ez = w.z - p.z, dd = Math.hypot(p.tx - p.x, p.tz - p.z) || 1; let cap = Infinity;   /* (along the way they face and the heading _step picked - not the line to the target, which stopped a piper dead before the player with 9 m to go, though a veer round was clear: a line that keeps out of the 0.86 m circle is not braked for - someone walking past is not stopped alongside) */
    for (const [ux, uz, lo] of [[-Math.sin(p.yaw), -Math.cos(p.yaw), 0.3], [hx, hz, 0]]) { const proj = ex * ux + ez * uz, L = Math.abs(ex * uz - ez * ux); if (proj <= 0 || L >= 0.88) continue;   /* (stop where the 0.4 m look-ahead of _step would enter the circle: there every heading fails, and that brake is 3.9 m/s2) */
      cap = Math.min(cap, Math.max(lo, Math.sqrt(2 * 1.2 * Math.max(0, proj - Math.sqrt(0.88 * 0.88 - L * L) - Math.min(dd, 0.4) - 0.02)))); }
    return cap; }   /* (lo: the way they face never caps below 0.3 m/s - one turning away from the player, inside the stopping distance, was capped to 0 by the old facing and stood frozen mid-walk 11-70 s, review 83; the heading picked has no floor - floored too, walkers crept on until no heading was clear and stopped dead 1 m from the player, review 84) */
  _step(p, dt, sp, lvl = 0) {
    sp *= this._paceK(p); sp = Math.min(sp, (p.char ? p.char.walkSpeed : 1.3) * 1.3);   // never faster than the walk cycle can plausibly cover (stride matching handles the rest)
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); if (d < 1e-4) return true;
    const ok = (x, z) => (lvl === 2 ? (this._onFloor(x, z, 0.12) || (p.bayOut && this._slabD(x, z, p) < this._slabD(p.x, p.z, p) - 1e-4)) && this._core(p, x, z, 0.36) : this._freeStep(p, x, z, lvl === 1 ? 0.12 : 0.22));
    const h0 = Math.atan2(dz, dx), side = p.side || 1, near = Math.min(d, 0.4), far = Math.min(d, 0.85);
    if (p.sideT > 0) p.sideT -= dt;
    // pick a heading: straight on if it is clear well ahead, else the smallest veer that is (preferred side first, and once a side is chosen the person COMMITS to it for a
    // second - flipping sides every frame in front of an obstacle is the dithering this prevents); pass 1 settles for "clear just ahead", pass 2 may swap sides
    let pick = null;
    for (let pass = 0; pass < 3 && !pick; pass++) for (const off of SIDESTEPS) {
      if (pass < 2 && p.sideT > 0 && off * side < 0) continue;
      const h = h0 + off * side, ux = Math.cos(h), uz = Math.sin(h);
      if (!ok(p.x + ux * near, p.z + uz * near)) continue;
      if (pass === 0 && !ok(p.x + ux * far, p.z + uz * far)) continue;
      if (pass < 2 && this._intoWalker(p, ux, uz, d)) continue;   /* (a heading that runs into the player's 0.86 m circle short of the target is not "clear": kept, the player brake held them at 0 until the stuck timer ended the walk where they stood - St Enoch's opening walkers on every visit, review 85) */
      pick = { ux, uz, off }; break;
    }
    if (!pick) {   // no way on: brake to a stop, coasting on the way it faces while 0.42 m stays clear - set to 0 outright, walkers stopped from 1.1 m/s in one frame (review 75: 84 in 520 s)
      p.sp = Math.max(0, (p.sp || 0) - STEER.BMAX * 1.3 * dt); /* (1.3x BMAX, not 2x: a coast the 0.34 m check allows is a step people take; at 2x, 4 in 6 hard brakes left were this - review 78) */ const cm = p.sp * dt, cx = p.x - Math.sin(p.yaw) * cm, cz = p.z - Math.cos(p.yaw) * cm;
      if (cm > 1e-4 && this._coastFloor(p, cx, cz) && this._core(p, cx, cz, COAST_R)) { p.x = cx; p.z = cz; p.steered = true; } else p.sp = 0;   // (steered: _turn zeroes the speed of anyone it finds unsteered, so every coast lasted one frame - review 76)
      p.yawT = Math.atan2(-dx, -dz); return false; }
    if (pick.off * side < 0) { p.side = -side; p.sideT = 1.0; } else if (pick.off !== 0) p.sideT = Math.max(p.sideT || 0, 0.8);
    // a veer round something is a heading to follow, but it must not shorten the planned stop: the distance to brake into is still the distance to the target
    const move = steerStep(p, dt, { hT: Math.atan2(-pick.ux, -pick.uz), want: Math.min(sp, this._followCap(p, dx / d, dz / d), this._followCap(p, pick.ux, pick.uz, 0.35, true), lvl === 2 ? Infinity : this._followCap(p, pick.ux, pick.uz, 0.35), this._ttcCap(p, pick.ux, pick.uz), this._walkerCap(p, pick.ux, pick.uz)), d, stop: !!p.stopHere });
    p.steered = true; p.yawT = p.yaw;
    let sx = -Math.sin(p.yaw) * move, sz = -Math.cos(p.yaw) * move;
    if (!ok(p.x + sx, p.z + sz)) {   // not facing the checked way yet and the way it faces is blocked: hold, turn, then go
      // ... but a shorter step first, if that is clear: zeroed outright, the root halted dead for single frames mid-walk, six times in 0.8 s (review 72: ya_smile_halter)
      const fy = Math.atan2(-pick.ux, -pick.uz), dyw = Math.abs(angDiff(p.yaw, fy)); let slid = false;   /* (first the same step, along the way picked or half way round to it - it is clear - while that is within 60 degrees of the way they face: cut to 15 percent, boy_shorts went 0.83 -> 0.11 m/s in a frame - review 80) */
      if (dyw < 1.05) for (const a of [0.5, 1]) { const hy = p.yaw + angDiff(p.yaw, fy) * a, tx = -Math.sin(hy) * move, tz = -Math.cos(hy) * move; if (ok(p.x + tx, p.z + tz) && this._noCloser(p, p.x + tx, p.z + tz, 0.6)) { sx = tx; sz = tz; slid = true; break; } }
      if (!slid) { p.sp = Math.max(0, p.sp - 1.3 * STEER.BMAX * dt); const k = [0.6, 0.3, 0.15].find((f) => ok(p.x + sx * f, p.z + sz * f) && this._noCloser(p, p.x + sx * f, p.z + sz * f, 0.6)); if (k) { sx *= k; sz *= k; } else { const cm = p.sp * dt; if (cm > 1e-4 && this._coastFloor(p, p.x - Math.sin(p.yaw) * cm, p.z - Math.cos(p.yaw) * cm) && this._core(p, p.x - Math.sin(p.yaw) * cm, p.z - Math.cos(p.yaw) * cm, COAST_R)) { sx = -Math.sin(p.yaw) * cm; sz = -Math.cos(p.yaw) * cm; } else { sx = sz = 0; p.sp = 0; } } }   // (none clear: coast on at the braking speed while 0.34 m stays clear, rather than a one-frame dead stop; 0.34 let two stand 0.28 m apart - review 75)
    }
    p.x += sx; p.z += sz;
    return true;
  }
  /** A step along a leg of a route through a doorway or down a car's aisle (a path point marked rail): straight for the point, with the same turning and braking as any walker, but
   *  no steering round things - the platform's floor map does not reach in there, and a veer would be through the door jamb. They wait behind anyone in the way ahead. */
  /** a person's own pace against the crowd's: older people walk at about 1.0-1.1 m/s against 1.3-1.4 for younger adults (Bohannon 1997, Bohannon & Andrews 2011);
   *  a tight skirt shortens the step (people review 2: elders walked like everyone else, a pencil skirt tore at a full stride) */
  _paceK(p) { const c = p.char; if (!c) return 1; return c._pace || (c._pace = (c.elder ? 0.78 : 1) * (/pencil/.test(c.outfit) ? 0.85 : 1)); }
  /** following someone walking the same way: the pace that keeps a comfortable gap behind them (their speed at 0.6 m, less when closer, braking smoothly to a stop 0.6 m behind
   *  if they stop). Without it the follower closed in at full pace until no heading was clear, then stopped dead for a frame - 21 times in 4.4 s behind one walker (review 70). */
  /** two walking at each other (or across): ease off as the time to their closest approach falls, as people do a second or more out (Karamouzas, Skinner & Guy 2014: the
   *  interaction energy goes with time to collision, not distance) - braked for only when no heading was left clear, two converging walkers stopped from 1.1 m/s in 0.2 s (review 78) */
  _ttcCap(p, ux, uz) {
    const v = p.sp || 0; if (v < 0.35) return Infinity; let cap = Infinity; const vx = ux * v, vz = uz * v;
    for (const q of this.people) { if (q === p || q.hidden || !q.obj || q.static) continue; const rx = q.x - p.x, rz = q.z - p.z, r2 = rx * rx + rz * rz; if (r2 > 4 || r2 < 0.16) continue;
      const qv = (q.v || 0) > 0.1 ? q.v : 0, wx = -Math.sin(q.yaw) * qv - vx, wz = -Math.cos(q.yaw) * qv - vz, w2 = wx * wx + wz * wz; if (w2 < 0.04) continue;
      const t = -(rx * wx + rz * wz) / w2; if (!(t > 0) || t > 1.2) continue; const mx = rx + wx * t, mz = rz + wz * t; if (mx * mx + mz * mz > 0.45 * 0.45) continue;
      cap = Math.min(cap, Math.max(0.3, v * Math.min(1, t / 0.8))); }
    return cap;
  }
  _followCap(p, ux, uz, any = false, only = false) {
    let cap = Infinity; const sx = -uz, sz = ux;
    for (const q of this.people) { if (q === p || q.hidden || !q.obj || q.static) continue; const walking = q.mode === 'go' || q.mode === 'walk'; if (!walking && !any) continue;
      const ex = q.x - p.x, ez = q.z - p.z, proj = ex * ux + ez * uz;
      if (any === true && proj > 0.05 && proj < 1.6) { const e = Math.hypot(ex, ez); if (proj > 0.3 * e && Math.abs(ex * sx + ez * sz) < 0.5) {   // (review 78: inside the hold-up check's cone, braked for in time)
        const vq = walking ? Math.max(0, (q.v || 0) * (-Math.sin(q.yaw) * ux - Math.cos(q.yaw) * uz)) : 0; cap = Math.min(cap, Math.sqrt(vq * vq + 2 * 1.5 * Math.max(0, e - 0.44))); } } if (proj <= 0.05 || proj > 1.6 || Math.abs(ex * sx + ez * sz) > (only ? 0.3 : 0.42)) continue;
      // any: on a rail route (_railStep, not walking past), anyone else in the way is braked for too, to a stop 0.5 m short - only the same-way walker was, so a walker met someone
      // standing or crossing at full pace, inside the 0.5 m it looks, and stopped dead in a frame (review 76: every one-frame stop traced at St Enoch was this, often in chains)
      if (!walking || -Math.sin(q.yaw) * ux - Math.cos(q.yaw) * uz < 0.5) { if (any === true) { const e = Math.hypot(ex, ez); if (proj > 0.3 * e) cap = Math.min(cap, Math.max(0, 1.2 * (e - 0.4))); else if (e < 0.55 && !(walking && Math.hypot(p.tx - p.x, p.tz - p.z) < Math.hypot(q.tx - q.x, q.tz - q.z) - 0.05)) cap = Math.min(cap, Math.max(0.3, 1.2 * (e - 0.4))); }   /* (two abreast: the one nearer their door goes on at their pace, the other eases - both eased, neither got through and they were slid in together, legs on the platform: review 78) */ else if (any) cap = Math.min(cap, Math.max(any, 1.2 * (proj - 0.5))); continue; }   // (any: true brakes to a stop; a number brakes to that pace - a _step walker can still steer round them)   // (going the same way, below)
      if (only) continue; cap = Math.min(cap, Math.max(0, (q.v || 0) + 1.2 * (proj - 0.6))); }
    // (review 77: the pace floor was looked for along the line to the target, so a walker veering round someone standing there crept past them at 0.35 m/s - 80 shuffles in 520 s;
    //  _step now looks only along the heading it picked (only: a 0.3 m band, standers and crossers only). On a rail leg the stop is 0.4 m short (centre to centre, and only for someone
    //  in the hold-up check's own cone ahead), inside the 0.5 m that check looks: a stop 0.5 m short, or for someone alongside, left a boarder stood 5.6 s behind one (one level with them now eases the pace to 0.3 m/s, not to a stop: let walk on at full pace, two boarders abreast closed to 0.27 m); and stopped at 0.5 m, the walker was never "held up", so the one ahead never made way and the boarder timed out short of the door and was slid in, legs still)
    return cap;
  }
  _railStep(p, dt, sp) {
    sp *= this._paceK(p);
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); if (d < 1e-4) return true; const ux = dx / d, uz = dz / d;
    if (p.blockT > 1.5) p.passT = 1.0;   // (held up 1.5 s: walk on for a second before looking again - one free frame per 1.5 s made a 5 cm/s creep)
    const pass = p.passT > 0; if (pass) p.passT -= dt;
    for (const q of this.people) { if (q === p || q.hidden || !q.obj || q.static) continue; const ex = q.x - p.x, ez = q.z - p.z, e = Math.hypot(ex, ez); if (e > 0.5 || e < 1e-4) continue;
      // someone going the same way, level with or ahead of this walker and too close, is followed, never walked through: the one behind gives way (gp7: two climbers abreast held
      // 0.16-0.25 m apart for 11 s - the cone ahead missed a neighbour alongside).  A walk-past (pass) only ever goes by someone standing or coming the other way.
      const qd = q.mode === 'go' ? Math.hypot(q.tx - q.x, q.tz - q.z) : 0, same = qd > 1e-3 && ((q.tx - q.x) * ux + (q.tz - q.z) * uz) / qd > 0.3, proj = ex * ux + ez * uz;
      const follow = same && (!pass || (q.v || 0) > 0.15);   // (a walker who has waited 1.5 s may pass one who has stopped too: two on different legs of the stairs each saw the other ahead and stood for 42 s)
      if ((follow && e < 0.42 && proj >= 0) || (!pass && proj > 0.3 * e) || (follow && proj > 0.3 * e)) {
        // someone standing in the way (a waiter at the stair foot) steps aside, out of the line of the stairs, and the walker waits for them (review 5: they held whole flights
        // up for 98 s; review 6: ignoring them walked people through each other)
        if (q.mode !== 'go' && q.mode !== 'walk' && !(q.madeWayT > 0)) { q.madeWayT = 4; const sx = -uz, sz = ux, k = ex * sx + ez * sz >= 0 ? 1 : -1; this._makeWay(q, sx * k, sz * k); }
        // braking, not a dead stop: the walker coasts on at its falling speed while that keeps 0.42 m from everyone (stopped dead from 1.07 m/s in one frame - review 74, adult_piper)
        const v0 = p.sp || 0, bk = Math.min(2 * STEER.BMAX, Math.max(STEER.BMAX, v0 * v0 / (2 * Math.max(0.03, e - 0.36))));   // (the braking it needs to stop 0.36 m short, between BMAX and twice it: always 2x BMAX, holds-up were 4x the control's hard brakes - review 78)
        p.sp = Math.max(0, v0 - bk * dt); const cm = p.sp * dt, cx = p.x - Math.sin(p.yaw) * cm, cz = p.z - Math.cos(p.yaw) * cm; if (cm > 1e-4 && this._core(p, cx, cz, COAST_R)) { p.x = cx; p.z = cz; p.steered = true; } else p.sp = 0;
        p.yawT = Math.atan2(-dx, -dz); return false; } }
    const move = steerStep(p, dt, { hT: Math.atan2(-ux, -uz), want: Math.min(sp, (p.char ? p.char.walkSpeed : 1.3) * 1.3, this._followCap(p, ux, uz, !pass), pass ? Infinity : this._ttcCap(p, ux, uz)), d, stop: !!p.stopHere });
    /* (walking past is not capped: eased to 0.35 m/s for the one in the way, a door queue crept, was stopped again and stuttered - halts 17 against 12 a run, review 81) */
    p.steered = true; p.yawT = p.yaw;
    // even walking past, a step never ends inside another body (0.32 m, centre to centre) unless it moves away from them: the walker edges sideways round them instead
    // (review 8: alighters on door routes passed 0.04-0.25 m apart for up to 1.8 s). Held up 3 s, they may squeeze through (4.5 s let a stair walker stand 8 s - review 10 run), so nobody is stuck for good
    const fx = p.x - Math.sin(p.yaw) * move, fz = p.z - Math.cos(p.yaw) * move, held = pass && (p.blockT || 0) < 3 && !this._core(p, fx, fz, 0.36);   // (0.36: at 0.3, with the pelvis's own sway, an alighter and a boarder passing in a doorway came 0.27 m apart - review 77 follow-up)
    if (!held) { p.x = fx; p.z = fz; } else p.sp = Math.max(0, (p.sp || 0) - 2 * STEER.BMAX * dt);
    if (pass) {   // walking past someone standing on the stairs: edge round them, sideways, rather than through them (gp8: 0.14-0.29 m for up to 12 s)
      const sx = -uz, sz = ux; let lat = 0;
      for (const q of this.people) { if (q === p || q.hidden || !q.obj || q.static) continue; const ex = q.x - p.x, ez = q.z - p.z, e = Math.hypot(ex, ez); if (e < 0.42 && e > 1e-4) { const l = ex * sx + ez * sz; lat -= (l >= 0 ? 1 : -1) * (0.42 - e); } }
      if (lat) { const k = Math.max(-0.5 * dt, Math.min(0.5 * dt, lat)), nx = p.x + sx * k, nz = p.z + sz * k; if (this._onFloor(nx, nz, 0.12) || held) { p.x = nx; p.z = nz; } }
    }
    return !held;
  }
  /** the watchdog of a person on the way somewhere: getting closer (by tol) resets it; turning to face the way (a few seconds at most) is neither progress nor being stuck */
  _progress(p, moved, dd, dt, tol) {
    if (dd < (p.bestD ?? 1e9) - tol) { p.bestD = dd; p.stuckT = 0; p.turnT = 0; }
    else if (moved && p.turning && (p.turnT = (p.turnT || 0) + dt) < 4) { /* pivoting to face the way */ }
    else p.stuckT = (p.stuckT || 0) + dt;
  }
  /** a person who is not being steered this frame is standing: they have no speed, and turn on the spot toward p.yawT (a queue slot, the user) at a pivoting pace. A person who WAS steered
   *  (_step has turned them) is left alone. */
  _turn(p, dt) {
    if (p.steered) { p.steered = false; return; }
    p.sp = 0;
    if (p.yawT == null || (!p.yw && Math.abs(angDiff(p.yaw, p.yawT)) < 1e-3)) return;
    let tgt = p.yawT; const g = p.settleTurn && p.gait && p.gait.g;
    if (g) { const F = g.feet, m = F[0].psi + angDiff(F[0].psi, F[1].psi) / 2; tgt = m + Math.max(-1.0, Math.min(1.0, angDiff(m, p.yawT))); g.stoppedAt = g.t; }   // (stepped round: the body faces no more than 46 degrees past its feet and waits for them; the steps follow on as a walk's closing steps do, not an idle re-plant's)
    turnToward(p, tgt, dt, p.settleTurn ? STEP_TURN : STEER.PIVOT);   // (a rider's stepped turn: at the platform's 126 deg/s the body led a planted foot by 90 - 140 degrees before it stepped - review 48)
  }
  /** Conversations (expr.js): two people standing or sitting together, near enough the camera for their faces to be drawn, may talk - taking turns, the
   *  listener nodding, now and then a laugh between them - and look at each other while they do. Paired up afresh a few times a second; a pair breaks up when
   *  one of them moves off, and after a while falls quiet for a spell (user report: "people chatting/talking, laughing"). */
  _chats(dt, cam) {
    const L = this.chats || (this.chats = []), ok = (p) => p.obj && !p.hidden && !p.pet && !p.lod && p.face && (p.state === 'stand' || p.state === 'sit' || p.state === 'idle' || p.state === 'pole') && p.mode !== 'go' && !p.leaving;
    for (let k = L.length - 1; k >= 0; k--) { const c = L[k], a = c.a, b = c.b, gone = !this.people.includes(a) || !this.people.includes(b) || !ok(a) || !ok(b) || Math.hypot(a.x - b.x, a.z - b.z) > 2.2;
      const o = gone ? { over: true } : chatStep(c.st, dt, this.rng);
      if (o.over) { a.chat = null; b.chat = null; a.chatQuiet = b.chatQuiet = this._clock + EXPR.lullMin + this.rng() * (EXPR.lullMax - EXPR.lullMin); L.splice(k, 1); continue; }
      c.talk = o.talk;
      if (o.laugh) for (const q of [a, b]) if (q.att && !(q.att.laugh > 0)) q.att.laugh = LOOK.laughDur * (0.8 + 0.5 * this.rng());
      o.nod.forEach((n, i) => { const q = i ? b : a; if (n && q.att && !(q.att.laugh > 0) && !(q.att.nod > 0)) q.att.nod = LOOK.nodDur; }); }
    if ((this._chatT = (this._chatT || 0) - dt) > 0 || !cam) return; this._chatT = 0.4;
    const v = this._v, near = []; for (const p of this.people) { if (p.chat || !ok(p) || (p.chatQuiet || 0) > this._clock) continue; p.obj.getWorldPosition(v); if (v.distanceTo(cam) < BLINK.range + 2) near.push(p); }
    for (let i = 0; i < near.length; i++) { const p = near[i]; if (p.chat) continue; let best = null, bd = 1e9;
      for (let j = i + 1; j < near.length; j++) { const q = near[j]; if (q.chat || (q.state === 'sit') !== (p.state === 'sit') || Math.abs(q.y - p.y) > 0.4) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < (p.state === 'sit' ? 1.0 : 1.7) && d < bd) { bd = d; best = q; } }
      if (!best) continue;
      // (the same two people either are the talking kind of pair or are not: decided from who they are, so that the pair does not flip each time it is looked at)
      const uid = (q) => q.uid || (q.uid = (this._uid = (this._uid || 0) + 1)), key = [uid(p), uid(best)].sort((x, y) => x - y).join('|'); let h = 2166136261; for (let k = 0; k < key.length; k++) h = Math.imul(h ^ key.charCodeAt(k), 16777619) >>> 0;
      if ((h % 1000) / 1000 >= EXPR.chatShare) { p.chatQuiet = best.chatQuiet = this._clock + 6; continue; }
      const c = { a: p, b: best, st: {}, talk: [false, false] }; p.chat = c; best.chat = c; L.push(c); }
  }
  /** What a person on the platform is looking at, and what they do about the player (waiting.js). Nobody walks off when the player comes close: they stay where they are,
   *  look, turn toward the player if they must, and laugh or nod. Only someone the player keeps pressing into (inside 0.45 m) steps back. */
  _attend(p, dt) {
    const a = p.att || (p.att = newAttention(this.rng)), w = this.walker, s = this.site, busy = p.state === 'walk' || p.state === 'go' || p.state === 'sit';
    const eye = p.y + (p.char.metaH || 1.7) * 0.93, rel = (x, z) => angDiff(p.yaw, Math.atan2(-(x - p.x), -(z - p.z)));
    const ctx = { player: null, train: null, board: null, due: s ? s.due || 0 : 0, phone: !!(p.hold && p.hold.target > 0), busy };
    let d = 9, dx = 0, dz = 0;
    if (w) { dx = w.x - p.x; dz = w.z - p.z; d = Math.hypot(dx, dz); if (d < PROX.social + 1) ctx.player = { yaw: rel(w.x, w.z), pitch: Math.atan2((w.eyeY ?? p.y + 1.62) - eye, Math.max(0.3, d)) + (ctx.phone ? 0.3 : 0), d }; }
    if (s) {
      const tz = s.trainZ != null ? s.trainZ : s.fromZ ? s.fromZ * 60 : null; if (tz != null && Math.abs(tz - p.z) > 6) ctx.train = { yaw: rel(s.edgeX - s.S * 1.4, tz) };
      if (s.board) { const bz = s.board.zs ? s.board.zs.reduce((b, z) => (Math.abs(z - p.z) < Math.abs(b - p.z) ? z : b), s.board.zs[0]) : s.board.z, bd = Math.hypot(s.board.x - p.x, bz - p.z); if (bd > 1.5 && bd < 14) { const y = rel(s.board.x, bz); if (Math.abs(y) < 1.3) ctx.board = { yaw: y, pitch: Math.atan2(s.board.y - eye, bd) }; } }
    }
    if (p.chat) { const q = p.chat.a === p ? p.chat.b : p.chat.a; const qe = q.y + (q.char.metaH || 1.7) * 0.93; ctx.mate = { yaw: rel(q.x, q.z), pitch: Math.atan2(qe - eye, Math.max(0.3, Math.hypot(q.x - p.x, q.z - p.z))), talking: !!p.chat.talk[p.chat.a === p ? 1 : 0] }; }
    const o = attend(a, dt, this.rng, ctx);
    if (busy || p.mode === 'go' || p.static) { p.homeYaw = null; return; }   // (a rider or anyone placed by hand keeps their place: the face and eyes only)
    if (o.turn != null) { if (p.homeYaw == null) p.homeYaw = p.yawT ?? p.yaw; p.yawT = p.yaw + o.turn; }
    else if (!a.near && p.homeYaw != null) { p.yawT = p.homeYaw; p.homeYaw = null; }
    if (o.yield && w && !p.revert && d > 1e-4) this._makeWay(p, -dx / d, -dz / d);
  }
  /** someone who is not boarding after all (the train is full, or would be all one garment) walks back from the doors to a place to wait, standing there as
   *  the others do, rather than stand at the doorway for the next train or two (review 24: 0.3 - 0.9 m from the edge for 250 s) */
  standBack(q, retry = false) {
    if (!retry) q.backTries = 0;   // (a fresh turn-away starts its tries afresh)
    if (!this.people.includes(q)) return; this.release(q); if (!this.people.includes(q) || !q.rect) return;
    // (well back from the edge: review 26 still found 7 of 9 within a metre of it - the first spot drawn may be at the edge itself)
    const s = this.site, back = (c) => !s || s.edgeX == null || Math.abs(c.x - s.edgeX) > 1.5; let c = null;
    const w = this.walker, past = (t) => { if (!w) return 0; const dx = t.x - q.x, dz = t.z - q.z, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((w.x - q.x) * dx + (w.z - q.z) * dz) / L2)); return Math.hypot(q.x + u * dx - w.x, q.z + u * dz - w.z) < 1.0 ? 50 : 0; };   /* (a way that runs through the player is held up at their 0.86 m circle: a stander sent behind the player stood walk-paused 29 s, 1.2 m from the eye - review 84 sb probe) */
    { const score = (t) => (back(t) ? 0 : 100 - (s && s.edgeX != null ? Math.abs(t.x - s.edgeX) : 0)) + Math.hypot(t.x - q.x, t.z - q.z) + past(t);   // well back first, then the nearest: a spot 16 m off took one along the edge and stuck him there (review 33)
      for (let k = 0; k < 24; k++) { const t = this._waitSpot(q.rect, { self: q }); if (t && (!c || score(t) < score(c))) c = t; } }
    if (!c || (!back(c) && s && s.edgeX != null && Math.abs(c.x - s.edgeX) <= Math.abs(q.x - s.edgeX) + 0.3) || Math.hypot(c.x - q.x, c.z - q.z) < 0.5) return;   // (a spot short of 1.5 m still does, if it is well back from where they are)
    q.standingBack = true; q.revert = 'stand'; q.mode = 'walk'; q.tx = c.x; q.tz = c.z; q.wait = Math.min(6, Math.max(0, (q.backTries || 0) - 2) * 1.5); q.sp = 0; q.stopHere = true; q.bestD = 1e9; q.stuckT = 0; q.turnT = 0; this._enter(q, 'walk');   // (after a few goes, a pause before the next: they keep trying, every few seconds, while the crowd shifts - review 35: one left 2 - 9 cm from the edge for 200 s after three)
  }
  /** someone the user keeps pressing into: walk a couple of metres clear (legs moving), then go back to standing / the queue slot. false: nowhere to go */
  _makeWay(p, ux, uz) {
    const a0 = Math.atan2(uz, ux);
    for (const dist of [1.8, 1.2]) for (const off of [0, 0.8, -0.8, 1.6, -1.6, 2.4]) {
      const tx = p.x + Math.cos(a0 + off) * dist, tz = p.z + Math.sin(a0 + off) * dist;
      if (!this._free(tx, tz, 0.3, p)) continue;
      if (p.mode !== 'walk') { p.revert = p.mode; p.mode = 'walk'; }
      p.tx = tx; p.tz = tz; p.wait = 0; p.sp = 0; p.stopHere = true; p.bestD = 1e9; p.stuckT = 0; p.turnT = 0; this._enter(p, 'walk'); return true;
    }
    return false;
  }
  /** back from stepping aside: queue people return to their place in the line, everyone else just stands where they are */
  _settle(p) {
    const m = p.revert; p.revert = null; p.sp = 0; p.stopHere = false; p.standingBack = false;   // (review 28: left set, it carried into later walks)
    if (m === 'queue' && p.slot) { p.mode = 'queue'; p.tx = p.slot.x; p.tz = p.slot.z; p.qyaw = p.slot.yaw; p.blockT = 0; p.bestD = 1e9; p.stuckT = 0; return; }
    p.mode = m || 'stand'; p.tx = null; this._enter(p, 'stand');
  }
  // ------------------------------------------------------------------ audit (regression tests)
  /** Real skinned-vertex metrics of every person, in the frame of `refMatrixInv` (default: the person's parent). Returns {id,state,foot,head,x,z,verts:[[x,y,z]...]} */
  bodyOf(p, inv) {
    const THREE = this.THREE, v = new THREE.Vector3(), pts = []; p.obj.updateMatrixWorld(true);
    const m0 = inv || (p.parent ? new THREE.Matrix4().copy(p.parent.matrixWorld).invert() : new THREE.Matrix4());
    p.obj.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.update(); const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i += 2) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).applyMatrix4(m0); pts.push(v.x, v.y, v.z); } } });
    let foot = 1e9, head = -1e9; for (let i = 1; i < pts.length; i += 3) { foot = Math.min(foot, pts[i]); head = Math.max(head, pts[i]); }
    return { id: p.char.id, state: p.state, mode: p.mode, foot, head, pts };
  }
}
