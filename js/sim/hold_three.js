// Puts js/sim/hold.js (pure maths: where the phone is, where the wrists go, the arm that reaches them) on the live skeleton of a person - a three.js clone of one of the people of
// models/people.glb - and carries the phone (phone.js) in the right hand. Nothing here decides who uses a phone or when; people.js does, and sets the weight.
//
// Like gait_three.js it writes over what the animation mixer (and the gait, which comes first) has just put on the bones, so the same hazard applies: the mixer writes a bone only when
// the value it computes has CHANGED since the frame before, so a bone this overlay has moved would keep the move for ever wherever the clip holds still. restore() puts the pose the
// overlay found back, and must be called BEFORE the gait's restore() (the overlay sits on top of the gait's pose: undo the top layer first).
//
// Everything is worked out in the frame of the clone (its own x right / y up / z back, whatever the clone's yaw or the car it rides in): the bones' poses are composed by hand along
// their parent chains from their local transforms, so nothing depends on the scene graph's matrices being up to date.
import * as G from './gait.js';
import { phonePose, holdHands, solveArm } from './hold.js';
import { attachPhone } from './phone.js';

const NEEDED = ['head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];
const SIDES = ['r', 'l'];
const ARM_REF = 0.51;   // m: shoulder-to-wrist length of the adult hold.js's numbers were worked out for
const UP = [0, 1, 0];
const KTW = 0.6;        // the forearm takes this share of the hand's turn about the forearm axis, the wrist the rest
const EYE = { up: 0.055, fwd: 0.085 }, EAR = { side: 0.075, up: 0.03 };   // from the head bone (m, for an adult): the middle of the eyes, and the right ear
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** which way each elbow bows, in the person's frame (r right, u up, f forward): hanging down and a little outward and back to type, down and forward and a little outward to call */
const pole = (kind, side, r, u, f) => (kind === 'call'
  ? G.add(G.add(G.mul(u, -0.7), G.mul(f, 0.45)), G.mul(r, 0.3 * side))
  : G.add(G.add(G.mul(u, -1), G.mul(r, 0.35 * side)), G.mul(f, -0.25)));

/** The piper's arms: the right hand on the top of the chanter, the left arm round the bag with the hand on its front. The pipes are rigid on the chest (spine_03), so the wrists are placed in that
 *  bone's frame, from where the pipes were built in the rest pose (tools/assets_people_mpfb.py, build_pipes; metres, x = the person's right, y up, z back, soles at 0). The clips swing both arms free,
 *  and the pipes hung on the shoulder held by nothing (blind reviews r265, r266). ok is false on a skeleton without the bones. */
/* (both hands on the chanter, the left above, the fingers across its front and the palms to the body: Q is how far down the chanter the middle finger lies) */
const PIPES = { l: { Q: 0.3, Y: [0.93, -0.2, -0.16], Z: [0.1, -0.35, 0.93], pole: [-0.8, -0.65, 0.3] }, r: { Q: 0.66, Y: [-0.93, 0.02, -0.16], Z: [-0.1, -0.35, 0.93], pole: [0.75, -0.65, 0.35] } };
/* the blowpipe was built to stop at the collar and the chanter ran down inside the kilt ("the blowpipe ends in mid-chest, nowhere near his mouth", "his hands hold no chanter" - blind reviews r137): both are
 *  drawn here instead, in the frame of the rest pose. The blowpipe follows the mouth as the head turns; the chanter hangs from its stock, out in front, under the hands */
const BLOW = { stock: [-0.036, 1.098, -0.142], mouth: [-0.004, 1.326, -0.139], box: [[-0.08, 1.09, -0.19], [0, 1.21, -0.12]] };
const CHANT = { top: [-0.050, 1.010, -0.172], foot: [-0.018, 0.700, -0.300], stock: [[-0.085, 0.80, -0.22], [-0.01, 0.905, -0.1]], boxes: [[[-0.09, 0.54, -0.23], [0.02, 0.853, -0.13]]] };
/** a mesh's faces whose three corners all lie in one of these boxes, left out (once: the geometry is shared by every copy of the piper) */
function dropBoxes(m, boxes, tag) {
  const g = m.geometry; if (g.userData[tag] || !g.index) return; g.userData[tag] = true; const P = g.attributes.position, I = g.index.array, keep = [], inside = (i) => boxes.some(([a, b]) => P.getX(i) > a[0] && P.getX(i) < b[0] && P.getY(i) > a[1] && P.getY(i) < b[1] && P.getZ(i) > a[2] && P.getZ(i) < b[2]);
  for (let t = 0; t < I.length; t += 3) if (!(inside(I[t]) && inside(I[t + 1]) && inside(I[t + 2]))) keep.push(I[t], I[t + 1], I[t + 2]); g.setIndex(keep);
}
/** a turned pipe along +y from 0 to 1 (its length is set by scale): [t, radius] stations */
function turned(THREE, st) { return new THREE.LatheGeometry(st.map(([t, r]) => new THREE.Vector2(r, t)), 16); }
export class PipeRig {
  constructor(THREE, obj) {
    this.obj = obj; this.q = new THREE.Quaternion(); const by = {}; obj.traverse((b) => { if (b.isBone) by[b.name] = b; }); this.ok = [...NEEDED, 'spine_03'].every((n) => by[n]); if (!this.ok) return;
    this.sp = by.spine_03; this.arm = {}; for (const s of SIDES) this.arm[s] = { clav: by['clavicle_' + s], up: by['upperarm_' + s], lo: by['lowerarm_' + s], hand: by['hand_' + s], L1: by['lowerarm_' + s].position.length(), L2: by['hand_' + s].position.length() };
    this.bones = [this.arm.r.up, this.arm.r.lo, this.arm.r.hand, this.arm.l.up, this.arm.l.lo, this.arm.l.hand]; this.saved = this.bones.map(() => new THREE.Quaternion()); this.applied = false;
    /* the chest in the rest pose, from the bind matrices: the frame the pipes were built in */
    let sk = null; obj.traverse((o) => { if (o.isSkinnedMesh && !sk && o.skeleton.bones.includes(this.sp)) sk = o; }); this.ok = !!sk; if (!sk) return;
    const M = new THREE.Matrix4().copy(sk.skeleton.boneInverses[sk.skeleton.bones.indexOf(this.sp)]), at = (v) => new THREE.Vector3(...v).applyMatrix4(M).toArray(), dir = (v) => new THREE.Vector3(...v).transformDirection(M).toArray();   /* rest space to the chest's own */
    this.at = {}; for (const s of SIDES) { const P = PIPES[s], Y = G.nrm(P.Y), Z = G.nrm(G.sub(P.Z, G.mul(Y, G.dot(P.Z, Y)))), Q = G.add(CHANT.top, G.mul(G.sub(CHANT.foot, CHANT.top), P.Q)), O = G.sub(G.sub(Q, G.mul(Y, by['middle_01_' + s] ? by['middle_01_' + s].position.length() + 0.025 : 0.115)), G.mul(Z, 0.024)); this.at[s] = { O: at(O), Y: dir(Y), Z: dir(Z), pole: dir(P.pole) }; }
    /* the two pipes the hands and the mouth are on */
    let wood = null, ivory = null; obj.traverse((o) => { if (o.isSkinnedMesh && o.material) { if (o.material.name === 'pipes_wood') wood = o; else if (o.material.name === 'pipes_ivory') ivory = o; } }); this.head = by.head;
    if (wood && ivory && by.head) {
      dropBoxes(wood, [BLOW.box, ...CHANT.boxes], 'pipesOff'); dropBoxes(ivory, CHANT.boxes, 'pipesOff'); let bag = null; obj.traverse((o) => { if (o.isSkinnedMesh && o.material && o.material.name === 'pipes_bag') bag = o; }); if (bag) dropBoxes(bag, [CHANT.stock], 'pipesOff'); const Mh = new THREE.Matrix4().copy(sk.skeleton.boneInverses[sk.skeleton.bones.indexOf(by.head)]);
      const pipe = (nm, a, b, inHead, wst, ist, cst) => { let g = obj.getObjectByName(nm); if (!g) { g = new THREE.Group(); g.name = nm; for (const [st, m] of [[wst, wood.material], [ist, ivory.material], [cst, bag && bag.material]]) { if (!st || !m) continue; const q = new THREE.Mesh(turned(THREE, st), m); q.castShadow = wood.castShadow; q.receiveShadow = wood.receiveShadow; g.add(q); } obj.add(g); } return { g, a: at(a), b: inHead ? new THREE.Vector3(...b).applyMatrix4(Mh).toArray() : at(b), inHead }; };
      this.pipes = [pipe('blowpipe', BLOW.stock, BLOW.mouth, true, [[-0.02, 0.0001], [-0.02, 0.0105], [0.10, 0.0105], [0.12, 0.0085], [0.74, 0.0075], [0.76, 0.0001]], [[0.72, 0.0001], [0.72, 0.0098], [0.755, 0.0105], [0.79, 0.0085], [0.97, 0.0058], [1.03, 0.0050], [1.035, 0.0001]]),
        pipe('chanter', CHANT.top, CHANT.foot, false, [[-0.03, 0.0001], [-0.03, 0.0125], [0.05, 0.0125], [0.07, 0.0092], [0.60, 0.0105], [0.92, 0.0135], [0.93, 0.0001]], [[0.91, 0.0001], [0.91, 0.0150], [0.93, 0.0215], [0.965, 0.0235], [0.99, 0.0205], [1.0, 0.0120], [1.0, 0.0001]], [[-0.13, 0.0001], [-0.13, 0.0185], [0.035, 0.0165], [0.035, 0.0001]])];
    }
  }
  /** lay the two pipes where the chest and the head are now */
  lay() {
    if (!this.pipes) return; const c = this.worldOf(this.sp), h = this.worldOf(this.head);
    for (const { g, a, b, inHead } of this.pipes) { const A = G.add(c.p, G.qrot(c.q, a)), k = inHead ? h : c, B = G.add(k.p, G.qrot(k.q, b)), d = G.sub(B, A), L = G.len(d), y = G.mul(d, 1 / L), t = G.nrm(G.cross(UP, y)), w = Math.acos(Math.max(-1, Math.min(1, y[1]))) / 2, s = Math.sin(w); g.position.set(A[0], A[1], A[2]); g.quaternion.set(t[0] * s, t[1] * s, t[2] * s, Math.cos(w)); g.scale.set(1, L, 1); }
  }
  worldOf(b) { return HoldRig.prototype.worldOf.call(this, b); }
  /** busy: the hand ('l' or 'r') that is on a grab pole and stays there, or null */
  apply(busy = null) {
    if (!this.ok || this.applied) return; this.bones.forEach((b, i) => this.saved[i].copy(b.quaternion)); this.applied = true; this.busy = busy; const c = this.worldOf(this.sp);
    for (const s of SIDES) { if (s === busy) continue; const A = this.arm[s], T = this.at[s], rot = (v) => G.qrot(c.q, v), Y = rot(T.Y), Z = rot(T.Z), hand = { O: G.add(c.p, rot(T.O)), X: G.cross(Y, Z), Y, Z }, cl = this.worldOf(A.clav), up = this.worldOf(A.up), sol = solveArm(up.p, A.L1, A.L2, hand, rot(T.pole), KTW);
      const set = (b, k) => b.quaternion.set(k[0], k[1], k[2], k[3]); set(A.up, G.qmul(G.qinv(cl.q), sol.qu)); set(A.lo, G.qmul(G.qinv(sol.qu), sol.ql)); set(A.hand, G.qmul(G.qinv(sol.ql), sol.qh)); (this.dbg || (this.dbg = {}))[s] = sol.reach; }
  }
  restore() { if (!this.ok || !this.applied) return; this.bones.forEach((b, i) => { if (this.busy !== (i < 3 ? 'r' : 'l')) b.quaternion.copy(this.saved[i]); }); this.applied = false; }
}

/** A rider's hand on a grab pole. The clip holds the hand up near the pole and the body sways under it: the fingers curled on air beside it ("his hand hovers beside the pole without gripping it", blind
 *  reviews r137, both). The wrist is put where the pole runs through the closed hand - across the palm, in the crook of the fingers - and the arm is solved to it, so the hand stays on the pole and the body
 *  moves. Everything in the clone's own frame. */
export class GripRig {
  constructor(THREE, obj) {
    this.obj = obj; const by = {}; obj.traverse((b) => { if (b.isBone) by[b.name] = b; }); this.ok = NEEDED.every((n) => by[n]) && !!by.middle_01_l && !!by.middle_01_r; if (!this.ok) return;
    this.arm = {}; for (const s of SIDES) this.arm[s] = { clav: by['clavicle_' + s], up: by['upperarm_' + s], lo: by['lowerarm_' + s], hand: by['hand_' + s], L1: by['lowerarm_' + s].position.length(), L2: by['hand_' + s].position.length(), palm: by['middle_01_' + s].position.length() };
    this.saved = [0, 1, 2].map(() => new THREE.Quaternion()); this.applied = null;
  }
  worldOf(b) { return HoldRig.prototype.worldOf.call(this, b); }
  /** s: the hand; Q: a point of the pole, a: the pole's direction there (up); r: its radius; w: how far the hand has gone from the clip's place to the pole's */
  apply(s, Q, a, r, w) {
    if (!this.ok || this.applied) return; const A = this.arm[s], B = [A.up, A.lo, A.hand]; B.forEach((b, i) => this.saved[i].copy(b.quaternion)); this.applied = B;
    const cl = this.worldOf(A.clav), up = this.worldOf(A.up), h0 = this.worldOf(A.hand), sg = s === 'r' ? 1 : -1; let d = G.sub(Q, up.p); d = G.nrm(G.sub(d, G.mul(a, G.dot(d, a))));
    const Y = G.nrm(G.add(d, G.mul(a, 0.42))), X = G.nrm(G.sub(G.mul(a, sg), G.mul(Y, G.dot(G.mul(a, sg), Y)))), Z = G.cross(X, Y);   /* fingers on past the pole and a little up it, the palm turned in to it, the thumb's side up */
    let O = G.sub(G.sub(Q, G.mul(Y, A.palm * 0.90)), G.mul(Z, r + 0.013)), m = [X, Y, Z];
    if (w < 1) { const e = w * w * (3 - 2 * w), ax = (v) => G.qrot(h0.q, v); O = G.add(G.mul(h0.p, 1 - e), G.mul(O, e)); const y = G.nrm(G.add(G.mul(ax([0, 1, 0]), 1 - e), G.mul(Y, e))), x0 = G.add(G.mul(ax([1, 0, 0]), 1 - e), G.mul(X, e)), x = G.nrm(G.sub(x0, G.mul(y, G.dot(x0, y)))); m = [x, y, G.cross(x, y)]; }
    const sol = solveArm(up.p, A.L1, A.L2, { O, X: m[0], Y: m[1], Z: m[2] }, [0.55 * sg, -1, 0.1], KTW), set = (b, k) => b.quaternion.set(k[0], k[1], k[2], k[3]);
    set(A.up, G.qmul(G.qinv(cl.q), sol.qu)); set(A.lo, G.qmul(G.qinv(sol.qu), sol.ql)); set(A.hand, G.qmul(G.qinv(sol.ql), sol.qh)); this.reach = sol.reach;
  }
  /** the height on the pole for this hand: where the clip has it, brought within reach of the arm */
  height(s, pole, floor, want) {
    const A = this.arm[s], S = this.worldOf(A.up).p, L = (A.L1 + A.L2) * 0.93 + A.palm * 0.6; for (let h = want; h > 0.9; h -= 0.03) { const Q = pole(h); if (Math.hypot(Q[0] - S[0], Q[1] - S[1], Q[2] - S[2]) < L) return h; } return null;
  }
  restore() { if (!this.applied) return; this.applied.forEach((b, i) => b.quaternion.copy(this.saved[i])); this.applied = null; }
}

/** The hold on ONE clone's skeleton (a level-of-detail swap makes a new clone, hence a new HoldRig; who is holding what lives on in people.js). */
export class HoldRig {
  constructor(THREE, obj, variant = 0) {
    this.THREE = THREE; this.obj = obj; this.q = new THREE.Quaternion();
    const by = {}; obj.traverse((b) => { if (b.isBone) by[b.name] = b; });
    this.by = by; this.ok = NEEDED.every((n) => by[n]);
    this.saved = new Float32Array(24); this.snap = new Float32Array(24); this.hasSnap = false; this.applied = false; this.dbg = null; this.phone = null;
    if (!this.ok) return;
    this.arm = {};
    for (const s of SIDES) this.arm[s] = { clav: by['clavicle_' + s], up: by['upperarm_' + s], lo: by['lowerarm_' + s], hand: by['hand_' + s], L1: by['lowerarm_' + s].position.length(), L2: by['hand_' + s].position.length() };
    this.size = clamp((this.arm.r.L1 + this.arm.r.L2) / ARM_REF, 0.7, 1.15);
    this.bones = [this.arm.r.up, this.arm.r.lo, this.arm.r.hand, this.arm.l.up, this.arm.l.lo, this.arm.l.hand];
    this.phone = attachPhone(THREE, by.hand_r, variant);
  }
  /** pose of a bone in the clone's frame, composed from the local transforms up the parent chain: { p: [x, y, z], q: [x, y, z, w] } */
  worldOf(bone) {
    const chain = []; for (let b = bone; b && b !== this.obj; b = b.parent) chain.push(b);
    let p = [0, 0, 0], q = [0, 0, 0, 1];
    for (let i = chain.length - 1; i >= 0; i--) { const b = chain[i], lp = b.position, lq = b.quaternion; p = G.add(p, G.qrot(q, [lp.x, lp.y, lp.z])); q = G.qmul(q, [lq.x, lq.y, lq.z, lq.w]); }
    return { p, q };
  }
  /** the person's frame right now, in the clone's frame, as hold.js wants it: the middle of the eyes, the right ear, the level forward / up / right, the head's own axes */
  frame() {
    const h = this.worldOf(this.by.head), s = this.size, hs = 0.55 + 0.45 * s, hx = G.qrot(h.q, [1, 0, 0]), hy = G.qrot(h.q, [0, 1, 0]), hz = G.qrot(h.q, [0, 0, 1]);   // the head bone: x = the person's left, y up, z forward; a child's head is nearer an adult's size than its arms are (hs)
    let f = G.sub(hz, G.mul(UP, G.dot(hz, UP)));
    if (G.len(f) < 0.3) { const t = this.worldOf(this.by.spine_03 || this.by.head), tz = G.qrot(t.q, [0, 0, 1]); f = G.sub(tz, G.mul(UP, G.dot(tz, UP))); }   // looking (nearly) straight down: the trunk's forward instead
    f = G.nrm(f);
    return { eye: G.add(h.p, G.add(G.mul(hy, EYE.up * hs), G.mul(hz, EYE.fwd * hs))), ear: G.add(G.sub(h.p, G.mul(hx, EAR.side * hs)), G.mul(hy, EAR.up * hs)),
      f, u: UP, r: G.cross(f, UP), s, hf: hz, hu: hy, hr: G.mul(hx, -1) };
  }
  /** Where the phone and the hands should be for this use: { ph (the phone's pose), hands ({ r, l } hold.js hands) }. kind = 'text' | 'sit' | 'walk' | 'call' */
  target(kind) { const F = this.frame(), ph = phonePose(kind, F); return { F, ph, hands: holdHands(kind, ph) }; }
  /** Remember the arms as they are now. The hold then rises from THIS pose (see apply) and not from whatever the animation clip is doing with the arms while it is blended in - the stock
   *  phone clips swing the hands up to the face within a third of a second, and that on top of the hold's own rise whipped the hands up to 18 cm in a frame (measured). */
  capture() { if (!this.ok) return; const S = this.snap, B = this.bones; for (let i = 0; i < B.length; i++) { const q = B[i].quaternion; S[i * 4] = q.x; S[i * 4 + 1] = q.y; S[i * 4 + 2] = q.z; S[i * 4 + 3] = q.w; } this.hasSnap = true; }
  /** Lay the arms (and the phone) over the pose on the bones with weight w (0..1). The pose the bones had is remembered for restore(). rising: the phone is coming out (or is out), so
   *  until w reaches 1 the arms come from the captured pose; otherwise (it is going away) from the pose the animation has them in now. */
  apply(kind, w, rising = false) {
    if (!this.ok) return;
    if (w <= 0) { this.phone.visible = false; return; }
    const S = this.saved, B = this.bones;
    if (!this.applied) { for (let i = 0; i < B.length; i++) { const q = B[i].quaternion; S[i * 4] = q.x; S[i * 4 + 1] = q.y; S[i * 4 + 2] = q.z; S[i * 4 + 3] = q.w; } this.applied = true; }
    const T = this.target(kind), F = T.F, err = {};
    if (rising) this.wFall = w < 0.999 ? -1 : 0; else if (this.wFall === -1) this.wFall = w;   // (-1: rising from the captured pose; a weight: the rise was cut off there)
    if (!rising && this.wFall > 0 && this.hasSnap) {
      // a rise cut off part-way (walked off mid-raise): its arms stood on the captured pose, so they go back to the animation's own as the weight falls, not in one frame
      // (review 74: adult_heel_boots's two hands jumped 0.097 m when go -> walk cut off a phone_stand raise at 0.48)
      const N = this.snap, q = this.q2 || (this.q2 = this.q.clone()), k = Math.min(1, w / this.wFall);
      for (let i = 0; i < B.length; i++) { const free = !T.hands[i < 3 ? 'r' : 'l'], s = free ? (1 - this.wFall) * k : k; q.set(N[i * 4], N[i * 4 + 1], N[i * 4 + 2], N[i * 4 + 3]); B[i].quaternion.slerp(q, s); }
    }
    if (rising && this.hasSnap && w < 0.999) {
      // a hand the hold does not take (the free one, on a call) goes from the captured pose to the animation's own by w, not all at once when w reaches 1 (review 71: woman_dress's
      // free hand stepped 0.55 m in a frame going from texting to a call)
      const N = this.snap, q = this.q2 || (this.q2 = this.q.clone());
      for (let i = 0; i < B.length; i++) { const free = !T.hands[i < 3 ? 'r' : 'l']; q.set(N[i * 4], N[i * 4 + 1], N[i * 4 + 2], N[i * 4 + 3]); if (free) B[i].quaternion.copy(q.slerp(B[i].quaternion, w)); else B[i].quaternion.copy(q); }
    }
    for (const sd of SIDES) {
      const hand = T.hands[sd], A = this.arm[sd]; if (!hand) continue;
      const side = sd === 'r' ? 1 : -1, cl = this.worldOf(A.clav), up = this.worldOf(A.up);
      const sol = solveArm(up.p, A.L1, A.L2, hand, pole(kind, side, F.r, F.u, F.f), KTW);
      this._lay(A.up, G.qmul(G.qinv(cl.q), sol.qu), w); this._lay(A.lo, G.qmul(G.qinv(sol.qu), sol.ql), w); this._lay(A.hand, G.qmul(G.qinv(sol.ql), sol.qh), w);
      err[sd] = { miss: G.len(G.sub(hand.O, sol.W)), reach: sol.reach, S: up.p, E: sol.E, W: sol.W, flex: Math.acos(clamp(G.dot(G.nrm(G.sub(sol.E, up.p)), G.nrm(G.sub(sol.W, sol.E))), -1, 1)) * 180 / Math.PI };
    }
    this.dbg = { kind, ph: T.ph, hands: T.hands, err };
    this.phone.setGrip(kind === 'call' ? 'call' : 'text'); this.phone.visible = w > 0.3;
  }
  _lay(bone, k, w) { const q = this.q.set(k[0], k[1], k[2], k[3]); if (w >= 0.999) bone.quaternion.copy(q); else bone.quaternion.slerp(q, w); }
  /** put back the pose the bones had when apply() found them (call before the next mixer update, and whenever the hold is let go) */
  restore() {
    if (!this.ok || !this.applied) return; const S = this.saved;
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.set(S[i * 4], S[i * 4 + 1], S[i * 4 + 2], S[i * 4 + 3]);
    this.applied = false;
  }
  /** the phone goes back in the pocket */
  hide() { if (this.phone) this.phone.visible = false; }
}
