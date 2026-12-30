// Body fitting for the animated crowd (models/people.glb, people_lod.glb).
// The characters were authored without any collision between their layers: a ponytail hangs straight through a hoodie, a thigh swings out through a
// skirt, a forearm can end up inside a coat. There is no Blender here, so every fix is applied to the loaded meshes (never the .glb files):
//   fitScalp()     - load time, once per skin: the scalp under the hair is drawn again in the hair's colour, so a gap between strands is not a bare patch.
//   fitHair()      - load time, once per geometry: hair that hangs below the neck is pushed out of the garment / skin it is sunk into (bind pose).
//   fitLegs()      - load time: a skirt, dress or kilt is held off the thighs and calves while the character moves (shader patch), and the thigh skin hidden
//                    under it is slimmed (bind pose), so a leg swinging forward no longer comes out through the cloth (see the long comments above fitLegs).
//   trimUnderSkirt() - load time, once per geometry: the part of a top that lies under a skirt's waist edge is not drawn (it only pokes out through the cloth).
//   trimWebbing()  - load time, once per geometry: the triangles of the simplified bodies that join a hand to a thigh are dropped (they stretch into skin-coloured flaps).
//   armRig() / armAxes() / armClip() - load time: the shared clips hang the arms where a slimmer body has room for them, so hands and forearms sink into hips,
//                    skirts and coats. Each character's arm clips are re-keyed with the upper arms turned out by a few degrees (angles solved offline, see armfit.js).
//   armProbe()     - measuring stick for that fit (tests and tools/armfit.mjs; not used while the game runs).
// All maths runs in the meshes' bind space, which is where the garment, skin and hair of one character share a skeleton.

const isHair = (m) => /^alpha_hair/i.test(m.material.name || '');
const isBlocker = (m) => /^(cloth_|belt|hose|skin_)/i.test(m.material.name || '');   // anything the hair must not be buried in

/** bind-pose position of the first bone of the mesh's skeleton whose name matches re (GLTFLoader suffixes duplicate rigs: neck_01_5, ...) */
export function jointBind(THREE, mesh, re) {
  const sk = mesh.skeleton; if (!sk) return null;
  const i = sk.bones.findIndex((b) => re.test(b.name)); if (i < 0 || !sk.boneInverses[i]) return null;
  return new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
}

const triangles = (g) => {   // packed xyz of every triangle corner (9 floats per triangle) from a possibly interleaved, possibly non-indexed geometry
  const P = g.attributes.position, idx = g.index, n = idx ? idx.count : P.count, out = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { const i = idx ? idx.getX(k) : k; out[k * 3] = P.getX(i); out[k * 3 + 1] = P.getY(i); out[k * 3 + 2] = P.getZ(i); }
  return out;
};

/** Push hair that hangs below the neck out of the garments / skin it is buried in, along the character's front-back (z) axis.
 *  The hair strands and the garments are all skinned to the spine / neck / head, which barely move against each other, so one correction in the bind pose
 *  holds through the animations; a small margin covers the rest. Vertices are tested with a ray along z against the blockers' triangles: a vertex is buried
 *  when the first surface behind it faces away (an exit wall). It leaves through the nearer wall (back strands out of the back, front strands out of the chest).
 *  The correction is spread to neighbouring vertices with decay so a strand never kinks, and fades out over the nape so the hair stays attached to the head.
 *  Returns { hairVerts, moved, max } or null when the character has no hair below the neck. */
export function fitHair(THREE, root, o = {}) {
  const margin = o.margin != null ? o.margin : 0.018, maxPush = o.maxPush != null ? o.maxPush : 0.1, fade = o.fade != null ? o.fade : 0.09, CELL = 0.02;
  const hair = [], blockers = [];
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !m.geometry || !m.geometry.attributes.position) return; if (isHair(m)) hair.push(m); else if (isBlocker(m)) blockers.push(m); });
  if (!hair.length || !blockers.length) return null;
  if (hair.every((m) => m.geometry.userData.hairFit)) {   // already fitted (every AnimCrowd runs this on the same shared character geometry): skip the triangle grid
    const done = hair.map((m) => m.geometry.userData.hairFitStats).filter(Boolean), tot = { hairVerts: 0, moved: 0, max: 0 };
    for (const s of done) { tot.hairVerts += s.hairVerts; tot.moved += s.moved; tot.max = Math.max(tot.max, s.max); }
    return tot.hairVerts ? tot : null;
  }
  const neck = jointBind(THREE, hair[0], /^neck_01(_\d+)?$/); if (!neck) return null;
  const stats = { hairVerts: 0, moved: 0, max: 0 };
  // triangle grid over (x, y) for the vertical line tests
  const tris = blockers.map((m) => triangles(m.geometry)), grid = new Map(), key = (ix, iy) => ix * 8192 + iy;
  const cellOf = (v) => Math.floor(v / CELL);
  tris.forEach((T, mi) => {
    for (let t = 0; t < T.length; t += 9) {
      const x0 = Math.min(T[t], T[t + 3], T[t + 6]), x1 = Math.max(T[t], T[t + 3], T[t + 6]), y0 = Math.min(T[t + 1], T[t + 4], T[t + 7]), y1 = Math.max(T[t + 1], T[t + 4], T[t + 7]);
      if (y0 > neck.y + fade) continue;   // nothing above the nape matters
      for (let ix = cellOf(x0); ix <= cellOf(x1); ix++) for (let iy = cellOf(y0); iy <= cellOf(y1); iy++) { const k = key(ix, iy + 2048); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(mi, t); }
    }
  });
  const hit = [];   // reused: z, nz pairs for one vertex
  for (const m of hair) {
    const g = m.geometry; if (g.userData.hairFit) continue; g.userData.hairFit = true;
    const P = g.attributes.position, n = P.count, d = new Float32Array(n);   // signed push along z (+ = backwards)
    for (let i = 0; i < n; i++) {
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i); if (py > neck.y + fade) continue;
      const cell = grid.get(key(cellOf(px), cellOf(py) + 2048)); if (!cell) continue;
      let zb = Infinity, nb = 0, zf = -Infinity, nf = 0;
      for (let c = 0; c < cell.length; c += 2) {
        const T = tris[cell[c]], t = cell[c + 1];
        const ax = T[t], ay = T[t + 1], az = T[t + 2], e1x = T[t + 3] - ax, e1y = T[t + 4] - ay, e1z = T[t + 5] - az, e2x = T[t + 6] - ax, e2y = T[t + 7] - ay, e2z = T[t + 8] - az;
        const det = e1x * e2y - e1y * e2x; if (Math.abs(det) < 1e-10) continue;   // edge-on to the line of sight
        const dx = px - ax, dy = py - ay, u = (dx * e2y - e2x * dy) / det, v = (e1x * dy - dx * e1y) / det, e = 1e-4;
        if (u < -e || v < -e || u + v > 1 + e) continue;
        const z = az + u * e1z + v * e2z, nz = det > 0 ? 1 : -1;
        if (z > pz + 1e-4) { if (z < zb) { zb = z; nb = nz; } } else if (z < pz - 1e-4) { if (z > zf) { zf = z; nf = nz; } }
      }
      if (nb <= 0 || zb === Infinity) continue;   // outside (first wall behind us faces us) or nothing behind: not buried
      const mid = nf < 0 && zf > -Infinity ? (zf + zb) / 2 : neck.z;
      let push = 0;
      if (pz >= mid) push = zb - pz + margin; else if (nf < 0 && zf > -Infinity) push = -(pz - zf + margin);
      if (!push) continue;
      d[i] = Math.max(-maxPush, Math.min(maxPush, push));
    }
    // spread the correction to the neighbours (decaying) so the strands bend instead of kinking; front and back pushes spread separately
    const idx = g.index; if (idx) {
      const nbr = Array.from({ length: n }, () => []);
      for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); nbr[a].push(b, c); nbr[b].push(a, c); nbr[c].push(a, b); }
      let back = d.map((v) => Math.max(v, 0)), front = d.map((v) => Math.max(-v, 0));
      for (let it = 0; it < 5; it++) {
        const b2 = back.slice(), f2 = front.slice();
        for (let i = 0; i < n; i++) for (const j of nbr[i]) { if (back[j] * 0.8 > b2[i]) b2[i] = back[j] * 0.8; if (front[j] * 0.8 > f2[i]) f2[i] = front[j] * 0.8; }
        back = b2; front = f2;
      }
      for (let i = 0; i < n; i++) d[i] = back[i] >= front[i] ? back[i] : -front[i];
    }
    const gs = g.userData.hairFitStats = { hairVerts: n, moved: 0, max: 0 };   // kept on the geometry: later fitHair() calls on the same (shared) geometry return it instead of redoing the work
    for (let i = 0; i < n; i++) {
      if (!d[i]) continue;
      const y = P.getY(i), k = Math.max(0, Math.min(1, (neck.y + fade - y) / (fade * 0.6))), w = k * k * (3 - 2 * k);   // 1 at / below the neck joint, 0 at the top of the fade
      const push = d[i] * w; if (Math.abs(push) < 1e-4) continue;
      P.setZ(i, P.getZ(i) + push); stats.moved++; stats.max = Math.max(stats.max, Math.abs(push)); gs.moved++; gs.max = Math.max(gs.max, Math.abs(push));
    }
    if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true; else P.needsUpdate = true;
    stats.hairVerts += n;
  }
  return stats.hairVerts ? stats : null;
}


// ---------------------------------------------------------------------------------------------------------------------
// Legs vs skirts.
// A skirt, dress or kilt is skinned to the pelvis, spine and thighs, but it is a tube hanging from the waist: when a thigh swings forward (or a knee lifts) the
// leg's skin comes out through the front of the cloth. The cloth cannot be re-authored here, so two things are done at load time (neither edits the .glb):
//  1. The cloth is held off the legs on the GPU, in the skinning step of the garment's own vertex shader: each of its vertices is kept outside two capsules per leg
//     (hip -> knee and knee -> ankle) whose axes follow the thigh and calf bones, with radii measured from the character's own skin. A vertex is only ever asked to
//     keep min(its distance from the capsule axis in the bind pose, capsule radius + margin): in the bind pose nothing moves, loose cloth that stays clear of the leg
//     is untouched, and only cloth the leg really runs into is pushed (radially, out of the capsule). The garment's bind-pose distances to the four capsule axes ride
//     along as a per-vertex attribute (aLegRest). Materials are cloned per garment mesh (the bone indices and rest joints are per character); the compiled program is
//     shared through customProgramCacheKey.
//  2. That alone is not enough: the cloth is a coarse mesh (flat faces 8 - 12 cm across) round a round thigh, so only its vertices can be kept outside the capsule, and
//     the flat faces between them still cut ~1 cm into the leg. Measured over walks, sits and idles of the characters in skirts, pushing vertices alone left a third
//     to a half of the skin that shows through; pushing harder balloons the skirt. So the thigh skin that is hidden anyway is slimmed too (slimThighs): the
//     remaining sag then has room to hide in.
const LEG_SKIP = /shoe|boot|hose|sock|sweater|jacket|camisole|shirt|belt/i;   // cloth that is never a skirt (tops, footwear, legwear)
export const legFit = { k: { value: 1 } };   // strength of the push, shared by every garment: 1 = on (default), 0 = off (before / after comparisons in tests)
const LEG_STATIONS = 8;   // radius stations along each capsule, t = k / (LEG_STATIONS - 1)
const LEG_PARS = `
#ifdef USE_SKINNING
attribute vec4 aLegRest;
attribute vec4 aLegSide;
uniform vec4 uLegBone;
uniform vec3 uLegJ[6];
uniform float uLegR[${4 * LEG_STATIONS}];
uniform float uLegM;
uniform float uLegK;
uniform vec2 uLegSeat;
float legRadius( int base, float t ) {
	float x = clamp( t, 0.0, 1.0 ) * ${(LEG_STATIONS - 1).toFixed(1)}, k = min( floor( x ), ${(LEG_STATIONS - 2).toFixed(1)} );
	int i = base + int( k );
	return mix( uLegR[ i ], uLegR[ i + 1 ], x - k );
}
vec3 legCapsule( vec3 p, vec3 a, vec3 b, int base, float rest, float side, float hang ) {
	vec3 ab = b - a;
	float t = clamp( dot( p - a, ab ) / max( dot( ab, ab ), 1e-8 ), 0.0, 1.0 );
	vec3 q = a + ab * t, dv = p - q;
	float d = length( dv ), R = legRadius( base, t ), need = min( rest, R + uLegM );
	vec3 o = ( d < need && d > 1e-5 ) ? p + dv * ( ( need - d ) / d ) : p;
	if ( hang > 0.0 && side != 0.0 && d > 1e-5 && d < R + 0.09 && side * dv.z < -0.35 * d ) return mix( o, q - dv * ( need / d ), hang );   /* cloth that sat in front of (or behind) this leg in the bind pose and has the leg now on its far side: the knee swung through it. Pushed straight out it went out of the back, and the leg showed through the kilt (blind reviews r205) - so it goes round to its own side.
		Only while the skirt hangs (hang, below): on a seat the lap's cloth lies above the thigh and behind the knee, and was sent over the knee and down the shin in shreds */
	return o;
}
#endif
`;
const LEG_MAIN = `
#ifdef USE_SKINNING
if ( uLegK > 0.0 ) {
	mat4 legT0 = bindMatrixInverse * getBoneMatrix( uLegBone.x ) * bindMatrix, legC0 = bindMatrixInverse * getBoneMatrix( uLegBone.y ) * bindMatrix;
	mat4 legT1 = bindMatrixInverse * getBoneMatrix( uLegBone.z ) * bindMatrix, legC1 = bindMatrixInverse * getBoneMatrix( uLegBone.w ) * bindMatrix;
	vec3 hip0 = ( legT0 * vec4( uLegJ[0], 1.0 ) ).xyz, knee0 = ( legC0 * vec4( uLegJ[1], 1.0 ) ).xyz, ank0 = ( legC0 * vec4( uLegJ[2], 1.0 ) ).xyz;
	vec3 hip1 = ( legT1 * vec4( uLegJ[3], 1.0 ) ).xyz, knee1 = ( legC1 * vec4( uLegJ[4], 1.0 ) ).xyz, ank1 = ( legC1 * vec4( uLegJ[5], 1.0 ) ).xyz;
	/* how far each thigh still points down: 1 through a walk or up a stair, 0 with the thigh raised level to sit */
	float hang0 = smoothstep( 0.3, 0.6, ( hip0.y - knee0.y ) / max( distance( hip0, knee0 ), 1e-5 ) ), hang1 = smoothstep( 0.3, 0.6, ( hip1.y - knee1.y ) / max( distance( hip1, knee1 ), 1e-5 ) );
	vec3 legP = transformed;
	for ( int it = 0; it < 2; it ++ ) {
		legP = legCapsule( legP, hip0, knee0, 0, aLegRest.x, aLegSide.x, hang0 );
		legP = legCapsule( legP, knee0, ank0, ${LEG_STATIONS}, aLegRest.y, aLegSide.y, hang0 );
		legP = legCapsule( legP, hip1, knee1, ${2 * LEG_STATIONS}, aLegRest.z, aLegSide.z, hang1 );
		legP = legCapsule( legP, knee1, ank1, ${3 * LEG_STATIONS}, aLegRest.w, aLegSide.w, hang1 );
	}
	/* on a seat the cloth under the thighs lies on the cushion as far as its front edge (uLegSeat: the cushion's height and how far it reaches in front of the hips): sunk through it with the thighs,
	   it came out again under the edge of the seat, and the seat's cover showed between the lap and the hem */
	float fwd = sign( knee0.z + knee1.z - hip0.z - hip1.z ), sat = 1.0 - max( hang0, hang1 );
	float over = max( ( legP.z - 0.5 * ( hip0.z + hip1.z ) ) * fwd - uLegSeat.y - 0.01, 0.0 );   /* (past the edge it may hang, the lower the further out: let go at once, the small girl's hem went through the corner of the seat in spikes) */
	legP.y += max( uLegSeat.x + 0.012 - 1.2 * over - legP.y, 0.0 ) * sat;
	transformed = mix( transformed, legP, uLegK );
}
#endif
`;

/** distance from p to the segment a-b, and the position t in [0, 1] of its closest point */
const segDist = (px, py, pz, a, b, out) => {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, l2 = abx * abx + aby * aby + abz * abz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby + (pz - a.z) * abz) / l2));
  const dx = px - (a.x + abx * t), dy = py - (a.y + aby * t), dz = pz - (a.z + abz * t);
  out.t = t; out.dx = dx; out.dy = dy; out.dz = dz; return Math.sqrt(dx * dx + dy * dy + dz * dz);   // out: position along the segment, and the offset from the closest point
};

/** bone indices (in the mesh's own skeleton) and rest joints (mesh-local) of the legs: [thigh_l, calf_l, thigh_r, calf_r], [hip_l, knee_l, ankle_l, hip_r, knee_r, ankle_r] */
export function legRig(THREE, mesh) {
  const sk = mesh.skeleton; if (!sk) return null;
  const inv = new THREE.Matrix4().copy(mesh.bindMatrix).invert(), bone = [], J = [];
  for (const sd of ['l', 'r']) {
    const at = (name) => { const i = sk.bones.findIndex((b) => new RegExp('^' + name + '_' + sd + '(_\\d+)?$').test(b.name)); return i < 0 || !sk.boneInverses[i] ? null : { i, p: new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()).applyMatrix4(inv) }; };
    const th = at('thigh'), ca = at('calf'), ft = at('foot'); if (!th || !ca || !ft) return null;
    bone.push(th.i, ca.i); J.push(th.p, ca.p, ft.p);
  }
  return { bone, J };
}

/** radii of the four capsules at LEG_STATIONS stations along each axis (hip/knee end -> knee/ankle end): the upper envelope of the distance to the axis of the skin
 *  dominated by that bone, over a window of +-0.1 of the length around each station (a leg tapers fast: three coarse stations under-estimated the thigh by up to 1 cm
 *  just above the knee, and that is where the skin came out of the cloth). A station with fewer than 3 vertices in its window takes its 3 nearest. */
export function legRadii(THREE, skin, rig) {
  const g = skin.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = P.count, out = [], o = {}, N = LEG_STATIONS;
  if (!SI || !SW) return null;
  for (let s = 0; s < 4; s++) {
    const bi = rig.bone[s], a = rig.J[Math.floor(s / 2) * 3 + (s % 2)], b = rig.J[Math.floor(s / 2) * 3 + (s % 2) + 1], T = [], D = [];
    for (let i = 0; i < n; i++) {
      let k = 0, w = SW.getX(i); for (let c = 1; c < 4; c++) { const wc = SW.getComponent(i, c); if (wc > w) { w = wc; k = c; } }
      if (w < 0.6 || SI.getComponent(i, k) !== bi) continue;
      D.push(segDist(P.getX(i), P.getY(i), P.getZ(i), a, b, o)); T.push(o.t);
    }
    const r = [];
    for (let q = 0; q < N; q++) {
      const tq = q / (N - 1); let m = 0, c = 0;
      for (let i = 0; i < D.length; i++) if (Math.abs(T[i] - tq) <= 0.1) { m = Math.max(m, D[i]); c++; }
      if (c < 3 && D.length >= 3) { const near = D.map((d, i) => [Math.abs(T[i] - tq), d]).sort((x, y) => x[0] - y[0]).slice(0, 3); m = Math.max(...near.map((e) => e[1])); c = 3; }
      r.push(c >= 3 ? m : (r.length ? r[r.length - 1] : (s % 2 ? 0.05 : 0.07)));
    }
    out.push(r);
  }
  return out;
}

/** Slim the thighs of the skin that are hidden under a skirt (bind pose, once per geometry): every vertex weighted to a thigh bone moves towards that thigh's
 *  axis by `amount` (default 2.5 cm, at most a quarter of its distance from the axis), fading to nothing between 12 cm and 2 cm above the lowest hem, so the legs
 *  as they come out of the skirt are untouched. Cloth is only vertices and flat triangles round a round thigh, and it is skinned in other proportions than the skin:
 *  its triangles cut the thigh's curve (a flat face 8 - 12 cm across sags ~1 cm below its corners) and its blended vertices lag behind a swinging thigh, so the
 *  skin shows through in patches that no vertex push can reach without ballooning the whole skirt. The skin that is hidden anyway simply gives way instead.
 *  The authored positions are kept on the geometry (userData.legSlimOrig) and put back first, so calling it again with another amount (0 = none) is safe.
 *  Options: cap (largest fraction of a vertex's distance from the axis it may give up, default 0.25), ramp (length in m of the fade-in above the hem, default 0.1).
 *  Returns { verts, max, amount, hem } or null. */
export function slimThighs(THREE, skin, rig, hem, amount, o = {}) {
  const cap = o.cap != null ? o.cap : 0.25, ramp = o.ramp != null ? o.ramp : 0.1;
  const g = skin.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = P.count;
  if (!SI || !SW || !rig) return null;
  if (!g.userData.legSlimOrig) { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o[i * 3] = P.getX(i); o[i * 3 + 1] = P.getY(i); o[i * 3 + 2] = P.getZ(i); } g.userData.legSlimOrig = o; }
  const orig = g.userData.legSlimOrig, sides = [0, 1].map((s) => ({ bone: rig.bone[s * 2], a: rig.J[s * 3], b: rig.J[s * 3 + 1] })), tmp = {}, stats = { verts: 0, max: 0, amount, hem: +hem.toFixed(3) };
  for (let i = 0; i < n; i++) {
    let x = orig[i * 3], y = orig[i * 3 + 1], z = orig[i * 3 + 2];
    if (amount > 0) {
      const f = Math.max(0, Math.min(1, (y - (hem + 0.02)) / ramp)), sm = f * f * (3 - 2 * f);   // 0 at the hem (+ 2 cm), 1 from `ramp` (10 cm) above that
      if (sm > 0) for (const sd of sides) {
        let w = 0; for (let c = 0; c < 4; c++) if (SI.getComponent(i, c) === sd.bone) w += SW.getComponent(i, c);
        if (w < 0.01) continue;
        const d = segDist(x, y, z, sd.a, sd.b, tmp); if (d < 1e-4) continue;
        const a = Math.min(amount * w * sm, d * cap); x -= tmp.dx / d * a; y -= tmp.dy / d * a; z -= tmp.dz / d * a;
        stats.verts++; stats.max = Math.max(stats.max, a);
      }
    }
    P.setXYZ(i, x, y, z);
  }
  if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true; else P.needsUpdate = true;
  g.userData.legSlim = stats;
  return stats;
}

/** Hold the skirt / dress / kilt cloth of one character off its legs (see above), and slim the thigh skin that hides under it (slimThighs). `root` = the character's
 *  node (bones + meshes). Returns { garments, verts, radii, slim } or null.
 *  Options: margin (m, default 0.006), slim (m, default 0.025; 0 = leave the skin alone), slimCap / slimRamp (see slimThighs), radii (the four capsules' LEG_STATIONS
 *  radii each, from another level of detail of the same character). Idempotent: every AnimCrowd runs this over the same shared template. */
export function fitLegs(THREE, root, o = {}) {
  const margin = o.margin != null ? o.margin : 0.006, slim = o.slim != null ? o.slim : 0.025;
  const skins = [], cloth = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.material || !m.geometry || !m.geometry.attributes.position) return;
    const nm = m.material.name || '';
    if (/^skin_/i.test(nm)) skins.push(m); else if (/^(cloth_|sporran)/i.test(nm) && !LEG_SKIP.test(nm)) cloth.push(m);
  });
  if (!skins.length || !cloth.length) return null;
  const skin = skins.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a));
  if (skin.userData.legFitStats) return skin.userData.legFitStats;
  const srig = legRig(THREE, skin), radii = srig && (o.radii || legRadii(THREE, skin, srig)); if (!radii) return null;   // o.radii: a lower level of detail reuses the legs measured on the full mesh (its own skin is too coarse to measure)
  const hipY = (srig.J[0].y + srig.J[3].y) / 2, stats = { garments: 0, verts: 0, radii: radii.map((r) => r.map((v) => +v.toFixed(4))), margin, slim: null }, tmp = {};
  const hang = [];   // the garments that hang over the legs, with their rigs
  let hem = Infinity;
  for (const m of cloth) {
    const g = m.geometry, P = g.attributes.position, n = P.count; if (g.userData.legFit || m.material.userData.legFit) continue;
    let low = 0, lo = Infinity; for (let i = 0; i < n; i++) { const y = P.getY(i); if (y < hipY - 0.05) low++; if (y < lo) lo = y; }
    if (low < n * 0.05) continue;   // a hat, a scarf: nothing of it hangs over the legs (a mini skirt only has ~15% of its vertices under the hip joint)
    const rig = legRig(THREE, m); if (!rig) continue;
    hang.push({ m, rig }); hem = Math.min(hem, lo);
    m.material.side = THREE.DoubleSide;   // (where the legs push a big decimated face of the skirt over on itself it was culled: a hole with the thigh behind it. Now its inside shows - review 3, woman_coat)
  }
  if (hang.length && slim > 0) stats.slim = slimThighs(THREE, skin, srig, hem, slim, { cap: o.slimCap, ramp: o.slimRamp });   // the skin is slimmed AFTER its radii are taken: the cloth is still held off the real legs
  for (const { m, rig } of hang) {
    const g = m.geometry, P = g.attributes.position, n = P.count;
    const rest = new Float32Array(n * 4), side = new Float32Array(n * 4);   // bind-pose distance of every vertex to the four capsule axes, and whether it is in front of the axis (+1), behind it (-1) or beside it (0)
    for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) { const k = Math.floor(s / 2) * 3 + (s % 2), d = segDist(P.getX(i), P.getY(i), P.getZ(i), rig.J[k], rig.J[k + 1], tmp); rest[i * 4 + s] = d; side[i * 4 + s] = d > 1e-5 && Math.abs(tmp.dz) > 0.6 * d ? Math.sign(tmp.dz) : 0; }
    g.setAttribute('aLegRest', new THREE.BufferAttribute(rest, 4)); g.setAttribute('aLegSide', new THREE.BufferAttribute(side, 4)); g.userData.legFit = true;
    const U = { uLegBone: { value: new THREE.Vector4(...rig.bone) }, uLegJ: { value: rig.J }, uLegR: { value: radii.flat() }, uLegM: { value: margin }, uLegK: legFit.k, uLegSeat: { value: new THREE.Vector2(-1e3, 0) } };   // (uLegSeat: set by people.js _seatCloth)
    const mat = m.material.clone(); mat.userData = Object.assign({}, mat.userData, { legFit: U });   // the uniforms, for the tests
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\n' + LEG_PARS).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + LEG_MAIN);
    };
    mat.customProgramCacheKey = () => 'legfit5';
    m.material = mat; stats.garments++; stats.verts += n;
  }
  skin.userData.legFitStats = stats;
  return stats;
}


// ---------------------------------------------------------------------------------------------------------------------
// Legs for the people in long socks.
// Five people wear a kilt and knee-length hose. When they were made, the skin that a garment hid in the standing pose was deleted - and for them that was the whole
// leg: the thigh under the kilt, the calf in the sock, and the knee between, which the hem and the sock top just cover when standing. Sitting down, or seen from
// above, there was nothing there: an open sock like a cup, and no leg going into the kilt. The man in Highland dress had no leg skin at all below the hip.
// The socks were holed the same way (half of one was gone), and strips of the suit's trousers were left hanging beside the legs.
// The legs are made again here: a plain tube of skin per leg, hip to mid-calf, bending at the knee, and over it a new sock from where the old one's top was down
// into the shoe, with its turned-over cuff. The shards of the old leg skin, the old socks and the trouser strips are dropped. The tube's radii (a little more) are what the kilt is then held off (fitLegs).
export const HOSE_LEGS = { thigh: 1.5, knee: 1.1, inside: 0.9, under: 0.88, seg: 12, to: 0.62, minHose: 0.03, maxHose: 0.085, hipTaper: 0.45 };

/** radius of a leg tube at t along the thigh (s = 0) or the calf (s = 1), given the radius of the sock just under its top (pure, for the tests) */
export function hoseLegRadius(s, t, rh) {
  const H = HOSE_LEGS, sm = (x) => x * x * (3 - 2 * x);
  if (s === 0) return rh * (H.thigh + (H.knee - H.thigh) * sm(Math.min(1, Math.max(0, t))));   // a thigh is half as thick again as the top of the calf
  if (t < 0.18) return rh * (H.knee + (1.0 - H.knee) * sm(t / 0.18));                              // the knee
  const C = [[0.18, 1], [0.32, 1.04], [0.6, 0.86], [0.85, 0.64], [1, 0.6]]; let i = 0; while (i < C.length - 2 && t > C[i + 1][0]) i++;   // the calf swells, then narrows to the ankle
  const k = Math.min(1, Math.max(0, (t - C[i][0]) / (C[i + 1][0] - C[i][0]))); return rh * (C[i][1] + (C[i + 1][1] - C[i][1]) * sm(k));
}

/** Give a hose wearer legs. Returns { tris, dropped, rh: [l, r], radii (for fitLegs), color } or null (no hose, no skin). Patches the shared skin geometry once. */
export function fitHoseLegs(THREE, root) {
  const T = THREE, H = HOSE_LEGS; let skin = null; const hose = [];
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !m.geometry) return; const n = m.material.name || ''; if (/^skin_/.test(n)) { if (!skin || m.geometry.attributes.position.count > skin.geometry.attributes.position.count) skin = m; } else if (/^hose_#/.test(n)) hose.push(m); });
  if (!skin || !hose.length) return null;
  const g = skin.geometry; if (g.userData.hoseLegs) return g.userData.hoseLegs;
  const rig = legRig(T, skin); if (!rig || !g.index) return null;
  const o = {}, rh = [], top = [];
  for (let L = 0; L < 2; L++) {   // the sock on this leg: how wide it is just under its top, and how far up the calf the top is
    const D = [];
    for (const m of hose) { const hr = legRig(T, m), P = m.geometry.attributes.position; if (!hr) continue; const ha = hr.J[L * 3 + 1], hb = hr.J[L * 3 + 2];
      for (let i = 0; i < P.count; i++) { const d = segDist(P.getX(i), P.getY(i), P.getZ(i), ha, hb, o); if (d < 0.14 && o.t > 0 && o.t < 1) D.push([o.t, d]); } }
    if (D.length < 12) { rh.push(0.055); top.push(0.1); continue; }
    D.sort((x, y) => x[0] - y[0]); const t0 = D[Math.floor(D.length * 0.02)][0], band = D.filter((e) => e[0] < t0 + 0.2).map((e) => e[1]).sort((x, y) => x - y);
    rh.push(Math.min(H.maxHose, Math.max(H.minHose, band[Math.floor(band.length * 0.15)]))); top.push(t0);
  }
  // drop what is left of the old legs (hip to mid-calf): the tube stands in for all of it
  const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, idx = g.index, keep = [];
  const legW = (i, L) => { let w = 0; for (let c = 0; c < 4; c++) { const bi = SI.getComponent(i, c); if (bi === rig.bone[L * 2] || bi === rig.bone[L * 2 + 1]) w += SW.getComponent(i, c); } return w; };
  const inTube = (i) => { for (let L = 0; L < 2; L++) { if (legW(i, L) < 0.5) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      segDist(x, y, z, rig.J[L * 3], rig.J[L * 3 + 1], o); const tt = o.t; segDist(x, y, z, rig.J[L * 3 + 1], rig.J[L * 3 + 2], o); if (tt > 0.1 && o.t < 0.94) return true; } return false; };   // (to the ankle: the new sock runs down into the shoe, and the old calf and heel came out through the back of it)
  for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(inTube(a) && inTube(b) && inTube(c))) keep.push(a, b, c); }
  const dropped = (idx.count - keep.length) / 3; if (dropped) g.setIndex(new T.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  // strips of trousers left from a suit, hanging by the legs: no top reaches below the hips on a leg bone
  let strips = 0;
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^cloth_/.test(m.material.name || '') || /tartan|shoe|boot|flat|strap/i.test(m.material.name) || !m.geometry.index || m.geometry.userData.hoseStrips != null) return;
    const mg = m.geometry, mi = mg.index, MI = mg.attributes.skinIndex, MW = mg.attributes.skinWeight; if (!MI || !MW) return; const leg = m.skeleton.bones.map((b) => /^(thigh|calf|foot|ball)_/.test(b.name)), kp = [];
    const on = (i) => { let w = 0; for (let c = 0; c < 4; c++) if (leg[MI.getComponent(i, c)]) w += MW.getComponent(i, c); return w > 0.7; };
    for (let t = 0; t < mi.count; t += 3) { const a = mi.getX(t), b = mi.getX(t + 1), c = mi.getX(t + 2); if (!(on(a) && on(b) && on(c))) kp.push(a, b, c); }
    mg.userData.hoseStrips = (mi.count - kp.length) / 3; strips += mg.userData.hoseStrips; if (kp.length < mi.count) mg.setIndex(new T.BufferAttribute(mg.attributes.position.count > 65535 ? new Uint32Array(kp) : new Uint16Array(kp), 1)); });
  // an Oxford shoe comes with its own white sock, 20 cm up the leg (a few blocky triangles after the decimation): it stood out behind the new hose as a white slab at the heel
  const ankY = Math.max(rig.J[2].y, rig.J[5].y) + 0.035;
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/shoe/i.test(m.material.name || '') || !m.geometry.index || m.geometry.userData.hoseCollar != null) return;
    const mg = m.geometry, mi = mg.index, MP = mg.attributes.position, kp = [];
    for (let t = 0; t < mi.count; t += 3) { const a = mi.getX(t), b = mi.getX(t + 1), c = mi.getX(t + 2); if (Math.max(MP.getY(a), MP.getY(b), MP.getY(c)) < ankY + 0.02 || Math.min(MP.getY(a), MP.getY(b), MP.getY(c)) < ankY - 0.03) kp.push(a, b, c); }
    mg.userData.hoseCollar = (mi.count - kp.length) / 3; if (kp.length < mi.count) mg.setIndex(new T.BufferAttribute(MP.count > 65535 ? new Uint32Array(kp) : new Uint16Array(kp), 1)); });
  let cuffCol = null; const sockCol = hose[0].material.color ? hose[0].material.color.clone() : new T.Color(0xdddddd), gone = [];
  root.traverse((m) => { if (m.isSkinnedMesh && m.material && /^hose_/.test(m.material.name || '')) { gone.push(m); if (/^hose_cuff/.test(m.material.name) && m.material.color) cuffCol = m.material.color.clone(); } });
  for (const m of gone) if (m.parent) m.parent.remove(m);
  const skinCol = skinColour(T, skin, rig);
  // the tubes
  const pos = [], colr = [], si = [], sw = [], ind = [], N = H.seg, radii = [];
  const st = [[0, 0.04, 1, 0], [0, 0.25, 1, 0], [0, 0.5, 1, 0], [0, 0.68, 1, 0], [0, 0.74, 1, 0], [0, 0.79, 0.95, 0.05], [0, 0.845, 0.89, 0.11], [0, 0.9, 0.82, 0.18], [0, 0.95, 0.66, 0.34], [0, 1, 0.5, 0.5], [1, 0.035, 0.35, 0.65], [1, 0.07, 0.2, 0.8], [1, 0.125, 0.08, 0.92], [1, 0.18, 0, 1], [1, 0.32, 0, 1], [1, 0.47, 0, 1], [1, H.to, 0, 1]];
  for (let L = 0; L < 2; L++) {
    const hip = rig.J[L * 3], knee = rig.J[L * 3 + 1], ank = rig.J[L * 3 + 2], R = rh[L], t0 = Math.min(0.3, Math.max(0.03, top[L]));
    const sock = [[t0 - 0.006, 0.9, sockCol], [t0, 1.01, sockCol], [0.32, 1, sockCol], [0.47, 1, sockCol], [0.62, 1, sockCol], [0.78, 1, sockCol], [0.9, 1, sockCol], [0.98, 1, sockCol]].filter((e, i) => i < 2 || e[0] > t0 + 0.05);
    const cuff = cuffCol ? [[t0 - 0.008, 0.9, cuffCol], [t0 - 0.004, 1.07, cuffCol], [t0 + 0.085, 1.07, cuffCol], [t0 + 0.088, 1.0, cuffCol]] : [];
    for (const part of [st.filter((e) => !e[0] || e[1] <= t0 + 0.1).map((e) => [e[0], e[1], e[2], e[3], 0, skinCol]), sock.map((e) => [1, e[0], 0, 1, e[1], e[2]]), cuff.map((e) => [1, e[0], 0, 1, e[1], e[2]])]) {
    if (!part.length) continue; const base = pos.length / 3;
    for (const [s, t, wt, wc, k0, cc] of part) {
      const a = s ? knee : hip, b = s ? ank : knee, ax = new T.Vector3().subVectors(b, a).normalize(), c = new T.Vector3().lerpVectors(a, b, t);
      const u = new T.Vector3(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), v = new T.Vector3().crossVectors(ax, u);
      const r = k0 ? hoseLegRadius(1, t, R) * k0 : hoseLegRadius(s, t, R) * (s && t > t0 ? H.inside : H.under) * (s ? 1 : Math.min(1, H.hipTaper + (1 - H.hipTaper) * Math.max(0, t - 0.3) / 0.5));   // (narrow toward the hip: the full thigh came out through the kilt at the side and the back, a bare triangle from waist to mid-kilt - people review 1)
      for (let k = 0; k < N; k++) { const an = k / N * 2 * Math.PI; pos.push(c.x + (u.x * Math.cos(an) + v.x * Math.sin(an)) * r, c.y + (u.y * Math.cos(an) + v.y * Math.sin(an)) * r, c.z + (u.z * Math.cos(an) + v.z * Math.sin(an)) * r); si.push(rig.bone[L * 2], rig.bone[L * 2 + 1], 0, 0); sw.push(wt, wc, 0, 0); colr.push(cc.r, cc.g, cc.b); }
    }
    for (let i = 0; i + 1 < part.length; i++) for (let k = 0; k < N; k++) { const a = base + i * N + k, b = base + i * N + (k + 1) % N, c = base + (i + 1) * N + (k + 1) % N, d = base + (i + 1) * N + k; ind.push(a, b, c, a, c, d); }
    }
    for (const s of [0, 1]) { const r = []; for (let q = 0; q < LEG_STATIONS; q++) r.push(+hoseLegRadius(s, q / (LEG_STATIONS - 1), R).toFixed(4)); radii.push(r); }
  }
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new T.Float32BufferAttribute(colr, 3)); tg.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); tg.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4));
  tg.setIndex(ind); tg.computeVertexNormals(); tg.computeBoundingSphere(); tg.computeBoundingBox();
  const col = skinCol, ankles = [];
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: skin.material.roughness != null ? skin.material.roughness : 0.7, metalness: 0, side: T.DoubleSide }); mat.name = 'legs_' + (skin.material.name || '');
  const mesh = new T.SkinnedMesh(tg, mat); mesh.name = 'hose_legs'; mesh.position.copy(skin.position); mesh.quaternion.copy(skin.quaternion); mesh.scale.copy(skin.scale);
  mesh.frustumCulled = skin.frustumCulled; mesh.castShadow = false; mesh.receiveShadow = skin.receiveShadow;
  skin.parent.add(mesh); mesh.bind(skin.skeleton, skin.bindMatrix);
  // the shoe's own short sock, from its opening up to the hose: painted white and dyed with the shoe, it was a ragged brown frill between the two (shot 01, reviews r136). It is a patch
  // of its own in the shoes' pictures: those triangles are drawn as hose instead
  root.traverse((m) => { const n = (m.isSkinnedMesh && m.material && m.material.name) || '', box = /Monk_Strap/.test(n) ? [0.015, 0.585, 0.585, 0.945] : /Shoes_Oxford/.test(n) ? [0.76, 0.99, 0.07, 0.445] : null, sg = m.geometry; if (!box || !sg.index || !sg.attributes.uv || sg.userData.ownSock != null) return;
    const UV = sg.attributes.uv, SX = sg.index, on = (i) => UV.getX(i) > box[0] && UV.getX(i) < box[1] && UV.getY(i) > box[2] && UV.getY(i) < box[3], kp = [], own = [];
    for (let t = 0; t < SX.count; t += 3) { const a = SX.getX(t), b = SX.getX(t + 1), c = SX.getX(t + 2); (on(a) && on(b) && on(c) ? own : kp).push(a, b, c); }
    sg.userData.ownSock = own.length / 3; if (!own.length) return; sg.setIndex(kp); ankles.push([m, own]); });
  for (const [m, own] of ankles) { const ag = new T.BufferGeometry(), n = m.geometry.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([sockCol.r, sockCol.g, sockCol.b], i * 3);
    for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) if (m.geometry.attributes[k]) ag.setAttribute(k, m.geometry.attributes[k]); ag.setAttribute('color', new T.Float32BufferAttribute(C, 3)); ag.setIndex(own);
    const am = new T.SkinnedMesh(ag, mat); am.name = 'hose_ankles'; am.position.copy(m.position); am.quaternion.copy(m.quaternion); am.scale.copy(m.scale); am.frustumCulled = m.frustumCulled; am.castShadow = false; am.receiveShadow = m.receiveShadow; m.parent.add(am); am.bind(m.skeleton, m.bindMatrix); }
  return (g.userData.hoseLegs = { tris: ind.length / 3, dropped, strips, socks: gone.length, rh: rh.map((x) => +x.toFixed(4)), top: top.map((x) => +x.toFixed(3)), radii, color: '#' + col.getHexString() });
}

const SKINCOL = new WeakMap();
/** the colour of a person's skin, on the whole: the middle of what its picture shows on the forearms and hands (bare on everybody) */
function skinColour(THREE, skin, rig) {
  const m = skin.material, col = m.color ? m.color.clone() : new THREE.Color(0xffffff), img = m.map && m.map.image, dflt = new THREE.Color(0xc69a7e);
  if (!img || typeof document === 'undefined') return m.map ? dflt : col;
  let hit = SKINCOL.get(skin.geometry); if (hit) return hit.clone();
  try {
    const cv = document.createElement('canvas'), w = cv.width = 256, h = cv.height = 256, x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const px = x.getImageData(0, 0, w, h).data;
    const g = skin.geometry, uv = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, arm = skin.skeleton.bones.map((b) => /^(lowerarm|hand)_/.test(b.name)); let r = 0, gg = 0, b = 0, k = 0;
    for (let i = 0; i < uv.count; i++) { let wa = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) wa += SW.getComponent(i, c); if (wa < 0.8) continue;
      const u = uv.getX(i), vv = m.map.flipY ? 1 - uv.getY(i) : uv.getY(i), X = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w))), Y = Math.min(h - 1, Math.max(0, Math.floor((vv - Math.floor(vv)) * h))), j = (Y * w + X) * 4; r += px[j]; gg += px[j + 1]; b += px[j + 2]; k++; }
    void rig; hit = k > 20 ? col.multiply(new THREE.Color().setRGB(r / k / 255, gg / k / 255, b / k / 255, THREE.SRGBColorSpace)) : dflt;
  } catch (e) { hit = dflt; }
  SKINCOL.set(skin.geometry, hit); return hit.clone();
}

// ---------------------------------------------------------------------------------------------------------------------
// Shorts under a skirt.
// The people in skirts and dresses had bare skin under them. From the seat opposite one looks straight under the hem of a seated wearer, and where the lap folds at the hip
// the cloth opens in slits. They wear short, close shorts there now, in the garment's own colour: the body's own surface from the waist to part way down the thighs, drawn
// just in front of the skin (4 mm out, they came through a dress that is close at the waist), cut off level by the shader (cut along the body's triangles, the legs of the shorts were saw-toothed).
export const SHORTS = { up: 0.46, down: 0.65, hem: 0.1, waist: 0.03 };   // of the thigh's length: above the hip joints, below them, clear of the hem; and below a waistband, in metres

/** Dress a skirt wearer's hips (after every other fit: it copies the skin as they leave it). Adds a skinned mesh 'under_shorts' beside the skin, once per template.
 *  Returns { tris, lo, hi, color } or null (no skirt, or no skin under it). */
export function underShorts(THREE, root) {
  const T = THREE, H = SHORTS, skirts = []; let skin = null, had = null;
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !m.geometry) return; if (m.name === 'under_shorts') had = m; const n = m.material.name || '';
    if (/^skin_/i.test(n)) { if (!skin || m.geometry.attributes.position.count > skin.geometry.attributes.position.count) skin = m; } else if (/^cloth_/i.test(n) && !LEG_SKIP.test(n)) skirts.push(m); });
  if (had) return had.userData.shorts; if (!skin || !skin.geometry.index) return null;
  const rig = legRig(T, skin); if (!rig) return null;
  const hipY = (rig.J[0].y + rig.J[3].y) / 2, len = hipY - (rig.J[1].y + rig.J[4].y) / 2; let hem = Infinity, waist = Infinity, of = null;
  for (const m of skirts) { const P = m.geometry.attributes.position; let a = Infinity, b = -Infinity; for (let i = 0; i < P.count; i++) { a = Math.min(a, P.getY(i)); b = Math.max(b, P.getY(i)); }
    if (a > hipY - 0.15 * len || b < hipY) continue; if (a < hem) { hem = a; of = m; } waist = Math.min(waist, b); }
  if (!of) return null;
  const lo = Math.max(hipY - H.down * len, hem + H.hem * len), hi = Math.min(hipY + H.up * len, waist - H.waist); if (!(hi > lo)) return null;
  const g = skin.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, I = g.index, arm = skin.skeleton.bones.map((b) => NOTLEG.test(b.name)); if (!N || !SI) return null;
  const isArm = (i) => { let w = 0; for (let c = 0; c < 4; c++) if (arm[SI.getComponent(i, c)]) w += SW.getComponent(i, c); return w > 0.1; };
  const at = new Map(), pos = [], nor = [], si = [], sw = [], ind = [];
  for (let t = 0; t < I.count; t += 3) {
    const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], y = v.map((i) => P.getY(i)); if (Math.max(...y) < lo || Math.min(...y) > hi || v.some(isArm)) continue;
    for (const i of v) { let k = at.get(i); if (k == null) { at.set(i, k = pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); for (let c = 0; c < 4; c++) { si.push(SI.getComponent(i, c)); sw.push(SW.getComponent(i, c)); } } ind.push(k); }
  }
  if (!ind.length) return null;
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); sg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  sg.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); sg.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); sg.setIndex(ind); sg.computeBoundingSphere(); sg.computeBoundingBox();
  const col = clothColour(T, of, hipY), mat = new T.MeshStandardMaterial({ color: col, roughness: 0.9, metalness: 0, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), cut = { value: new T.Vector2(lo, hi) }; mat.name = 'under_shorts';
  mat.onBeforeCompile = (sh) => { sh.uniforms.uCut = cut;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vMadeY;\nvoid main() {\n\tvMadeY = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec2 uCut;\nvarying float vMadeY;\nvoid main() {\n\tif ( vMadeY < uCut.x || vMadeY > uCut.y ) discard;'); };
  mat.customProgramCacheKey = () => 'undershorts1';
  const mesh = new T.SkinnedMesh(sg, mat); mesh.name = 'under_shorts'; mesh.position.copy(skin.position); mesh.quaternion.copy(skin.quaternion); mesh.scale.copy(skin.scale);
  mesh.frustumCulled = skin.frustumCulled; mesh.castShadow = false; mesh.receiveShadow = skin.receiveShadow; skin.parent.add(mesh); mesh.bind(skin.skeleton, skin.bindMatrix);
  return (mesh.userData.shorts = { tris: ind.length / 3, lo: +lo.toFixed(3), hi: +hi.toFixed(3), hem: +hem.toFixed(3), color: '#' + col.getHexString() });
}

/** the colour of a garment below the hips, on the whole: the mean of its picture there, a little darker (it is seen in the shade of the skirt) */
function clothColour(THREE, m, hipY) {
  const col = m.material.color ? m.material.color.clone() : new THREE.Color(0xffffff), img = m.material.map && m.material.map.image, uv = m.geometry.attributes.uv, P = m.geometry.attributes.position;
  if (!img || !uv || typeof document === 'undefined') return img ? new THREE.Color(0x2a2a2e) : col.multiplyScalar(0.8);
  try {
    const cv = document.createElement('canvas'), w = cv.width = cv.height = 128, x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, w); const px = x.getImageData(0, 0, w, w).data, c = new THREE.Color(); let r = 0, g = 0, b = 0, k = 0;
    for (let i = 0; i < uv.count; i++) { if (P.getY(i) > hipY) continue; const u = uv.getX(i), v = m.material.map.flipY ? 1 - uv.getY(i) : uv.getY(i), j = (Math.min(w - 1, Math.floor((v - Math.floor(v)) * w)) * w + Math.min(w - 1, Math.floor((u - Math.floor(u)) * w))) * 4;
      if (px[j + 3] < 128) continue; c.setRGB(px[j] / 255, px[j + 1] / 255, px[j + 2] / 255, THREE.SRGBColorSpace); r += c.r; g += c.g; b += c.b; k++; }
    return k ? col.multiply(new THREE.Color(r / k, g / k, b / k)).multiplyScalar(0.8) : col.multiplyScalar(0.8);
  } catch (e) { return new THREE.Color(0x2a2a2e); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Tops vs skirts.
// A top that reaches below the waist edge of a skirt (the knit of the woman in the midi skirt) is hidden by it there, but the two are cut in different shapes and
// skinned in different proportions: wherever the top is the wider, the part under the edge pokes out through the cloth as red, ragged shards at the hip, and more so
// when the hips swing in a walk. None of that part can be seen when everything is in place, so it is simply not drawn.
const TOP = /sweater|camisole|shirt/i;   // not jackets: a jacket is worn over the waistband and is meant to be seen there
const ARM = /arm|hand|clavicle|shoulder|neck|head/i;   // a sleeve hangs beside the skirt, outside it: never hidden

/** Drop the triangles of a top that lie wholly (every corner) more than `margin` (default 3 cm) below the waist edge of the character's skirt, and carry no arm weight.
 *  The waist edge is the 97th percentile height of a skirt-like garment whose top lies within 35 cm above the hips (a dress or a sash reaches the shoulders: no waist).
 *  Patches each shared geometry once. Returns { tops, dropped, waist } (dropped: triangles) or null when there is no top over a skirt. */
export function trimUnderSkirt(THREE, root, o = {}) {
  const margin = o.margin != null ? o.margin : 0.03, tops = [], skirts = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.material || !m.geometry || !m.geometry.attributes.position) return;
    const nm = m.material.name || '';
    if (/^cloth_/i.test(nm) && TOP.test(nm)) tops.push(m); else if (/^(cloth_|sporran)/i.test(nm) && !LEG_SKIP.test(nm)) skirts.push(m);
  });
  if (!tops.length || !skirts.length) return null;
  let waist = null;
  for (const m of skirts) {
    const rig = legRig(THREE, m), P = m.geometry.attributes.position, n = P.count; if (!rig) continue;
    const hipY = (rig.J[0].y + rig.J[3].y) / 2, ys = new Float32Array(n); let low = 0;
    for (let i = 0; i < n; i++) { ys[i] = P.getY(i); if (ys[i] < hipY - 0.05) low++; }
    if (low < n * 0.05) continue;
    ys.sort(); const y = ys[Math.floor((n - 1) * 0.97)];
    if (y > hipY + 0.35 || y < hipY) continue;
    waist = waist == null ? y : Math.max(waist, y);
  }
  if (waist == null) return null;
  const stats = { tops: 0, dropped: 0, waist: +waist.toFixed(3) }, limit = waist - margin;
  // o.skirtTo: the skirt's own top band is brought down to this far above the line, so the hem overlaps it only that much and nothing of the band shows through gaps in the
  // trimmed hem (woman_midi: dark notches in the jumper's edge where her skirt's 3 cm band stood over it as she moved - reviews 74, 75)
  if (o.skirtTo != null) for (const m of skirts) { const g = m.geometry; if (g.userData.skirtTo != null) continue; const P = g.attributes.position, top = limit + o.skirtTo; let k = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) > top) { P.setY(i, top); k++; } P.needsUpdate = true; g.userData.skirtTo = k; stats.skirtTo = k; }
  for (const m of tops) {
    const g = m.geometry, idx = g.index; if (!idx || !m.skeleton) continue;
    if (g.userData.underSkirt != null) { stats.tops++; stats.dropped += g.userData.underSkirt; continue; }
    const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!SI || !SW) continue;
    const arm = m.skeleton.bones.map((b) => ARM.test(b.name)), keep = [];
    const hidden = (i) => { if (P.getY(i) >= limit) return false; for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > 0.02 && arm[SI.getComponent(i, c)]) return false; return true; };
    for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(hidden(a) && hidden(b) && hidden(c))) keep.push(a, b, c); }
    // what is left reaching below the line is lifted on to it: the dropped triangles left the hem as saw-teeth hanging over the skirt (people review 2, woman_midi)
    for (let i = 0; i < P.count; i++) if (hidden(i)) P.setY(i, limit);
    P.needsUpdate = true;
    g.userData.underSkirt = (idx.count - keep.length) / 3; stats.tops++; stats.dropped += g.userData.underSkirt;
    if (keep.length < idx.count) g.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  }
  return stats;
}

const NOTLEG = /arm|hand|clavicle|shoulder|neck|head|thumb|index|middle|ring|pinky|finger/i;
/** Drop the skin under a pair of trousers or shorts. The pipeline masks the body away under the clothes only where the garment's own mask says so, and what is left
 *  (seat, backs of the thighs, hips) comes through the cloth as soon as the person sits or strides: skin-coloured holes in the trousers (people review 1). Nothing
 *  under trousers is ever meant to be seen, so every skin triangle that lies wholly between the garment's waist edge and its leg openings (margin 4 cm from each), and
 *  carries no arm or hand weight (a hand beside the thigh is at the same height), goes. Not for skirts, kilts or dresses: under those the legs are seen from below.
 *  Returns { dropped, lo, hi } or null (no such garment). */
export function trimUnderTrousers(THREE, root, o = {}) {
  const margin = o.margin != null ? o.margin : 0.04; let skin = null; const legs = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.material || !m.geometry || !m.geometry.attributes.position) return;
    const nm = m.material.name || '';
    if (/^skin_/i.test(nm)) skin = m; else if (/^cloth_/i.test(nm) && !LEG_SKIP.test(nm)) legs.push(m);
  });
  if (!skin || !legs.length || !skin.skeleton) return null;
  const rig = legRig(THREE, skin); if (!rig) return null;
  const hipY = (rig.J[0].y + rig.J[3].y) / 2; let lo = null, hi = null;
  for (const m of legs) {
    const P = m.geometry.attributes.position, n = P.count, ys = new Float32Array(n); for (let i = 0; i < n; i++) ys[i] = P.getY(i); ys.sort();
    const top = ys[Math.floor((n - 1) * 0.9)], bot = ys[Math.floor((n - 1) * 0.02)];
    if (top > hipY + 0.3 || top < hipY - 0.02 || bot > hipY - 0.12) continue;   // a top, a dress, a belt: not legwear
    lo = lo == null ? bot : Math.min(lo, bot); hi = hi == null ? top : Math.max(hi, top);
  }
  if (lo == null) return null;
  const g = skin.geometry, idx = g.index, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!idx || !SI || !SW) return null;
  if (g.userData.underTrousers != null) return { dropped: g.userData.underTrousers, lo: +lo.toFixed(3), hi: +hi.toFixed(3) };
  const leg = skin.skeleton.bones.map((b) => !NOTLEG.test(b.name)), y0 = lo + margin, y1 = hi - margin, keep = [];
  const hidden = (i) => { const y = P.getY(i); if (y <= y0 || y >= y1) return false; for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > 0.02 && !leg[SI.getComponent(i, c)]) return false; return true; };
  for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(hidden(a) && hidden(b) && hidden(c))) keep.push(a, b, c); }
  g.userData.underTrousers = (idx.count - keep.length) / 3;
  if (keep.length < idx.count) g.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  return { dropped: g.userData.underTrousers, lo: +lo.toFixed(3), hi: +hi.toFixed(3) };
}

/** Draw in the part of a pair of trousers that lies inside a top worn over it (above the top's hem). The waistband of the low-poly trousers came
 *  through a tank top or a sweater as dark shards across the small of the back, worst on the simplified model (people review 2: ya_tattoo_tank, woman_elder).
 *  Returns { dropped (vertices moved), hem } or null. */
export function trimUnderTop(THREE, root, o = {}) {
  const inset = o.inset != null ? o.inset : 0.015, tops = [], legs = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.material || !m.geometry || !m.geometry.attributes.position) return;
    const nm = m.material.name || '';
    if (!/^cloth_/i.test(nm)) return;
    if (/sweater|camisole|shirt|tank|top|hood|blouse|tee|polo|cloth_coat\./i.test(nm) && !/shoe|boot|sock|tucked|jacket|suit/i.test(nm)) tops.push(m);   // (not an open jacket, nor a shirt tucked in)
    else if (!LEG_SKIP.test(nm)) legs.push(m);
  });
  if (!tops.length || !legs.length) return null;
  let hem = 1e9;
  for (const m of tops) { const P = m.geometry.attributes.position, n = P.count, ys = new Float32Array(n); for (let i = 0; i < n; i++) ys[i] = P.getY(i); ys.sort(); const lo = ys[Math.floor((n - 1) * 0.02)], hi = ys[n - 1]; if (hi - lo > 0.25) hem = Math.min(hem, lo); }
  if (hem > 5) return null;
  // a top tucked INTO the trousers is left alone: drawing the trousers in under it bared a band of skin all round the waist (review 5: man_commuter, man_trews -
  // the shirts' material names do not say 'tucked')
  let legTop = -1e9; for (const m of legs) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) legTop = Math.max(legTop, P.getY(i)); }
  const hangs = tops.some((m) => /sweater|hood|knit|jumper|tank|camisole|lusekofta|blouse|cloth_coat\./i.test(m.material.name || ''));   // knitwear, hoodies and tanks hang over the waistband
  if (!hangs && legTop - hem > 0.12) return { dropped: 0, hem: +hem.toFixed(3), tucked: true };   // a shirt or tee whose hem is that far down inside the waistband is tucked in
  // a long coat swings further off the leg than a sweater: the trousers under it go in by 2.5 cm (review 7: ya_winter's and elder_woman_coat's jeans came through a hole at the thigh walking)
  const deep = tops.some((m) => /cloth_coat\./i.test(m.material.name || '')) ? Math.max(inset, 0.025) : inset;
  let dropped = 0;
  for (const m of legs) {
    const g = m.geometry, idx = g.index, P = g.attributes.position; if (!idx) continue;
    if (g.userData.underTop != null) { dropped += g.userData.underTop; continue; }
    let hi = -1e9; for (let i = 0; i < P.count; i++) hi = Math.max(hi, P.getY(i)); if (hi <= hem) { g.userData.underTop = 0; continue; }
    // under the top the trousers are drawn in, along their own normals, by up to `inset` (eased in over the first 2 cm above the hem): solid still, but behind the
    // top's cloth (the body there is dropped by trimUnderTrousers, so nothing is pushed into view). Dropping them instead opened holes when a sweater rode up.
    const N = g.attributes.normal; let moved = 0;
    if (N) for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y <= hem) continue; const k = deep * Math.min(1, (y - hem) / 0.02); P.setXYZ(i, P.getX(i) - N.getX(i) * k, y - N.getY(i) * k, P.getZ(i) - N.getZ(i) * k); moved++; }
    P.needsUpdate = true; g.userData.underTop = moved; dropped += moved;
  }
  return { dropped, hem: +hem.toFixed(3) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Webbing between a hand and a leg.
// The simplified body (level of detail 1, what everyone beyond the nearest few people is drawn with) of the three long-skirted women was decimated in the bind pose, with
// the arms hanging against the thighs: a few of its triangles join a finger vertex to two thigh vertices. As soon as the arm swings away they stretch into long
// skin-coloured wedges that stick out of the skirt (and the detailed body has none).
const WEB_HAND = /^(hand|thumb|index|middle|ring|pinky)/i, WEB_LEG = /^(thigh|calf|pelvis|foot)/i;

/** vertex -> 1 (its heaviest bone is a hand / finger), 2 (a thigh / calf / pelvis / foot) or 0, for a skinned mesh (cached per vertex). */
function webKind(m) {
  const g = m.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, kind = new Map();
  const names = m.skeleton.bones.map((b) => b.name.replace(/_\d+$/, ''));   // GLTFLoader suffixes the duplicate bone names (thigh_l_5)
  return (i) => {
    let k = kind.get(i);
    if (k === undefined) { let best = 0, bi = 0; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c); if (w > best) { best = w; bi = SI.getComponent(i, c); } } const nm = names[bi] || ''; k = WEB_HAND.test(nm) ? 1 : WEB_LEG.test(nm) ? 2 : 0; kind.set(i, k); }
    return k;
  };
}

/** How many triangles of this skinned mesh (as it stands now) join a hand / finger to a leg. */
export function countWebbing(m) {
  const g = m.geometry, idx = g && g.index; if (!idx || !m.skeleton || !g.attributes.skinIndex || !g.attributes.skinWeight) return 0;
  const of = webKind(m); let n = 0;
  for (let t = 0; t < idx.count; t += 3) if ((of(idx.getX(t)) | of(idx.getX(t + 1)) | of(idx.getX(t + 2))) === 3) n++;   // 1 | 2 = a hand and a leg in one triangle
  return n;
}

/** Close the pinholes in the garments: small open loops in a garment's mesh - the holes left where a belt loop or a rivet was cut out of a pair of jeans -
 *  through which the skin, or nothing, showed as specks (adult_baggy_knit's hips, tools/people_gaps.mjs). Every open loop of at most maxN corners, and less
 *  than maxD across, is filled with a fan of triangles, wound as the faces round it are. The waistband, the cuffs, a neckline, a pocket mouth are all bigger, and
 *  stay open. Patches each shared geometry once. Returns the number of holes filled. */
export function fillPinholes(THREE, root, maxD = 0.015, maxN = 8) {
  let filled = 0;
  root.traverse((m) => {
    if (!m.isMesh || !m.material || !/^cloth_/i.test(m.material.name || '') || !m.geometry.index) return;
    const g = m.geometry; if (g.userData.pinholes != null) { filled += g.userData.pinholes; return; }
    const P = g.attributes.position, I = g.index, key = (i) => P.getX(i).toFixed(5) + ',' + P.getY(i).toFixed(5) + ',' + P.getZ(i).toFixed(5), canon = new Map(), cid = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) { const k = key(i); if (!canon.has(k)) canon.set(k, i); cid[i] = canon.get(k); }
    const E = new Map();   // an undirected edge -> [the count of faces on it, the directed a->b of the last face, a vertex of that face's own]
    for (let t = 0; t < I.count; t += 3) for (let j = 0; j < 3; j++) { const ra = I.getX(t + j), rb = I.getX(t + (j + 1) % 3), a = cid[ra], b = cid[rb], k = a < b ? a + '_' + b : b + '_' + a, e = E.get(k); if (e) e[0]++; else E.set(k, [1, ra, rb]); }
    const next = new Map();   // along the open edges, the way the faces run: a hole's fill runs the other way
    for (const [, e] of E) if (e[0] === 1) { const a = cid[e[1]]; if (next.has(a)) next.set(a, -1); else next.set(a, e); }
    const add = [], done = new Set();
    for (const [s, e0] of next) {
      if (done.has(s) || e0 === -1) continue; const loop = []; let a = s, ok = true;
      while (true) { const e = next.get(a); if (!e || e === -1 || loop.length > maxN) { ok = false; break; } loop.push(e[1]); done.add(a); a = cid[e[2]]; if (a === s) break; if (done.has(a)) { ok = false; break; } }
      if (!ok || loop.length < 3) continue;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const i of loop) { x0 = Math.min(x0, P.getX(i)); x1 = Math.max(x1, P.getX(i)); y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); z0 = Math.min(z0, P.getZ(i)); z1 = Math.max(z1, P.getZ(i)); }
      if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) > maxD) continue;
      for (let k = 1; k + 1 < loop.length; k++) add.push(loop[0], loop[k + 1], loop[k]);   // (reversed: the faces round the hole run a->b along its rim)
      filled++; g.userData.pinholes = (g.userData.pinholes || 0) + 1;
    }
    if (g.userData.pinholes == null) { g.userData.pinholes = 0; return; }
    const old = I.array, arr = new (old.constructor === Uint16Array && P.count < 65536 ? Uint16Array : Uint32Array)(old.length + add.length); arr.set(old); arr.set(add, old.length);
    const n0 = old.length; g.setIndex(new THREE.BufferAttribute(arr, 1));
    for (const gr of g.groups) if (gr.start + gr.count === n0) gr.count += add.length;
  });
  return filled;
}

/** Drop every triangle that has a corner whose heaviest bone is a hand / finger and another whose heaviest bone is a thigh / calf / pelvis / foot. Patches each
 *  shared geometry once. Returns { meshes, dropped } (dropped: triangles) or null when nothing was found. */
export function trimWebbing(THREE, root) {
  const stats = { meshes: 0, dropped: 0 };
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.geometry || !m.geometry.index || !m.skeleton || !m.geometry.attributes.skinIndex || !m.geometry.attributes.skinWeight) return;
    const g = m.geometry, idx = g.index;
    if (g.userData.webbing == null) {
      const of = webKind(m), keep = [];
      for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if ((of(a) | of(b) | of(c)) !== 3) keep.push(a, b, c); }
      g.userData.webbing = (idx.count - keep.length) / 3;
      if (keep.length < idx.count) g.setIndex(new THREE.BufferAttribute(g.attributes.position.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
    }
    if (g.userData.webbing) { stats.meshes++; stats.dropped += g.userData.webbing; }
  });
  return stats.dropped ? stats : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Stiff shoes.
// A shoe bends at the ball of the foot and nowhere else. The authored skin weights smear that one bend over the whole toe box (the front of the sole is
// ~60 % toe bone and ~40 % foot bone), which does no harm while the toes hardly move - but a stride's push-off bends the toe joint 50-70 degrees with the heel
// in the air, and a toe box that is half carried by the foot then dips 7-10 mm below the floor the toe bone is standing on (measured on the rendered mesh, tools/people_motion.mjs).
// Re-weighting the vertices that only the foot and the toe bone carry to a narrow blend about the ball joint (all foot behind it, all toe bone ahead of it) turns the shoe
// into the two rigid parts and the hinge the gait plants: the dip falls to 3-5 mm. Patches each shared geometry once. Returns { meshes, verts } or null when there is no shoe to fit.
const SHOE = /shoe|boot|sneaker|flats/i;
export function fitShoes(THREE, root, o = {}) {
  const half = o.blend == null ? 0.02 : o.blend, stats = { meshes: 0, verts: 0 };
  root.updateMatrixWorld(true);
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.geometry || !m.skeleton || !m.geometry.attributes.skinIndex || !m.geometry.attributes.skinWeight) return;
    if (!SHOE.test((m.material && m.material.name) || m.name)) return;
    const g = m.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, P = g.attributes.position;
    if (g.userData.shoeFit == null) {
      const names = m.skeleton.bones.map((b) => b.name.replace(/_\d+$/, '')), side = {}, v = new THREE.Vector3();
      for (const s of ['l', 'r']) {
        const fi = names.indexOf('foot_' + s), bi = names.indexOf('ball_' + s); if (fi < 0 || bi < 0) continue;
        const a = m.skeleton.bones[fi].getWorldPosition(new THREE.Vector3()), b = m.skeleton.bones[bi].getWorldPosition(new THREE.Vector3());
        side[fi] = side[bi] = { fi, bi, ball: b, ax: new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize() };   // ax: along the foot, heel to toe, level
      }
      let n = 0;
      for (let i = 0; i < P.count; i++) {
        const idx = []; for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > 1e-4) idx.push(SI.getComponent(i, c));
        const S = side[idx[0]]; if (!S || idx.some((k) => side[k] !== S)) continue;   // only vertices that one foot and its toe bone carry between them
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
        const t = ((v.x - S.ball.x) * S.ax.x + (v.z - S.ball.z) * S.ax.z) / half, u = Math.max(0, Math.min(1, 0.5 + 0.5 * t)), wb = u * u * (3 - 2 * u);   // 0 behind the ball joint, 1 ahead of it
        SI.setXYZW(i, S.fi, S.bi, 0, 0); SW.setXYZW(i, 1 - wb, wb, 0, 0); n++;
      }
      g.userData.shoeFit = n; SI.needsUpdate = true; SW.needsUpdate = true;
    }
    if (g.userData.shoeFit) { stats.meshes++; stats.verts += g.userData.shoeFit; }
  });
  return stats.verts ? stats : null;
}


// ---------------------------------------------------------------------------------------------------------------------
// Arms kept out of the body.
// The shared clips (idle, walk, sit, hold-the-rail ...) were keyed on one slimmer body: the arms hang and swing where that body has room for them. On the
// real characters - hips and thighs, a skirt's flare, a coat's hem, a hoodie - the forearm and hand end up inside the body and vanish (4-13 cm deep in
// almost every standing clip, 18 cm in walk_bag). A vertex-shader push cannot cure it: the hand would only be squashed flat against the outline. The cure is
// the one an animator uses - turn the arm out from the shoulder until the hand clears the hip. Each character's arm clips are re-keyed once, at load, with
// every upper-arm key turned (abducted) by a constant angle about the axis that carries the hanging arm outwards. The angles (per character, clip and side)
// were solved offline against the real skinned skin + cloth, as the smallest turn that leaves the forearm and hand outside the outline of everything else
// near them; they live in armfit.js and tools/armfit.mjs regenerates them. Premultiplying every key of a slerped track by one rotation is exact, so the
// baked clip plays just like the original with the shoulders turned.

const armBones = (root) => { const b = {}; root.traverse((o) => { if (o.isBone) b[o.name.replace(/_\d+$/, '')] = o; }); return b; };

/** What a rig needs for turning its arms out, read in the bind pose of the template: per side the outward direction (in the shoulder's parent frame) and the
 *  direction of the upper arm to the elbow (in the upper arm's own frame). null when the rig has no arms. */
export function armRig(THREE, root) {
  root.updateMatrixWorld(true);
  const b = armBones(root), rq = new THREE.Quaternion(), rp = new THREE.Vector3(); root.getWorldQuaternion(rq); root.getWorldPosition(rp);
  const lat = new THREE.Vector3(1, 0, 0).applyQuaternion(rq), rig = {};   // the character's left-right axis: the rig faces +/- z
  for (const sd of ['l', 'r']) {
    const up = b['upperarm_' + sd], lo = b['lowerarm_' + sd]; if (!up || !lo || !up.parent || lo.position.lengthSq() < 1e-10) return null;
    const pq = new THREE.Quaternion(), sp = new THREE.Vector3(); up.parent.getWorldQuaternion(pq); up.getWorldPosition(sp);
    const sgn = Math.sign(sp.sub(rp).dot(lat)) || 1;
    rig[sd] = { out: lat.clone().multiplyScalar(sgn).applyQuaternion(pq.clone().invert()).normalize(), dir: lo.position.clone().normalize() };
  }
  return rig;
}

/** The axis (in the shoulder's parent frame) that turns this clip's hanging upper arm outwards, per side - the arm's direction x the outward direction, from the
 *  clip's first key. A side is missing when the arm already points straight out (nothing to turn). Clip tracks must carry the canonical bone names. */
export function armAxes(THREE, rig, clip) {
  const ax = {};
  for (const sd of ['l', 'r']) {
    const r = rig && rig[sd], tr = clip.tracks.find((t) => t.name === 'upperarm_' + sd + '.quaternion'); if (!r || !tr) continue;
    const d = r.dir.clone().applyQuaternion(new THREE.Quaternion(tr.values[0], tr.values[1], tr.values[2], tr.values[3])), a = new THREE.Vector3().crossVectors(d, r.out);
    if (a.lengthSq() > 0.04) ax[sd] = a.normalize();
  }
  return ax;
}

/** A copy of the clip (same name, same length, the other tracks shared) whose upper-arm keys are turned out by degL / degR degrees about axes[side]. */
export function armClip(THREE, clip, axes, degL, degR) {
  const q = new THREE.Quaternion(), a = new THREE.Quaternion(); let changed = false;
  const tracks = clip.tracks.map((tr) => {
    const m = /^upperarm_([lr])\.quaternion$/.exec(tr.name); if (!m) return tr;
    const deg = m[1] === 'l' ? degL : degR, ax = axes[m[1]]; if (!ax || !(deg > 0.05)) return tr;
    q.setFromAxisAngle(ax, deg * Math.PI / 180); const nt = tr.clone(), v = nt.values;
    for (let i = 0; i < v.length; i += 4) { a.set(v[i], v[i + 1], v[i + 2], v[i + 3]).premultiply(q); v[i] = a.x; v[i + 1] = a.y; v[i + 2] = a.z; v[i + 3] = a.w; }
    changed = true; return nt;
  });
  return changed ? new THREE.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode) : clip;
}

/** Measuring stick for the arm fit. Wraps one clone (canonical bone names) of a character: pose(clip, t) poses it and files everything that is not an arm into a
 *  height x depth grid of left / right outline extents; depth(turn) then says, per side, how deep the forearm / hand (and the upper arm beyond the shoulder) lie
 *  inside that outline: the 95th percentile (m) of the vertices' distance inside the outermost body vertex found within about +-3 cm up and +-6 cm front-back.
 *  turn = { l: [axis, radians], r: [axis, radians] } turns the shoulders further, for the solver. Returns { l, r, nl, nr } (n = vertices deeper than 2 cm). */
export function armProbe(THREE, obj) {
  const meshes = []; obj.traverse((m) => { if (m.isSkinnedMesh && m.skeleton && m.geometry.attributes.skinIndex && m.geometry.attributes.skinWeight && !/hivis/i.test((m.material && m.material.name) || '')) meshes.push(m); });   // (not the staff's hi-vis vest: a loose open shell over the suit, it widened the body the arms are measured against)
  const bones = armBones(obj), v = new THREE.Vector3(), q = new THREE.Quaternion(), mixer = new THREE.AnimationMixer(obj);
  const ARM = /^(hand|thumb|index|middle|ring|pinky|lowerarm)/i, UP = /^upperarm/i, NY = 128, NZ = 56, Y0 = -0.1, Z0 = -1.1, DY = 0.02, DZ = 0.04;
  const gmax = new Float32Array(NY * NZ), gmin = new Float32Array(NY * NZ);
  const parts = meshes.map((m) => {   // per vertex: 0 body, 1 forearm / hand, 2 upper arm; and the side of an arm vertex
    const g = m.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = g.attributes.position.count, names = m.skeleton.bones.map((b) => b.name.replace(/_\d+$/, '')),
      kind = new Int8Array(n), side = new Int8Array(n), arm = [];
    for (let i = 0; i < n; i++) {
      let best = 0, bi = 0; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c); if (w > best) { best = w; bi = SI.getComponent(i, c); } }
      const nm = names[bi] || ''; kind[i] = ARM.test(nm) ? 1 : UP.test(nm) ? 2 : 0; side[i] = /_l$/.test(nm) ? 1 : /_r$/.test(nm) ? -1 : 0; if (kind[i] && side[i]) arm.push(i);
    }
    return { m, kind, side, arm: Int32Array.from(arm) };
  });
  const cell = (y, z) => Math.max(0, Math.min(NY - 1, Math.floor((y - Y0) / DY))) * NZ + Math.max(0, Math.min(NZ - 1, Math.floor((z - Z0) / DZ)));
  const saved = { l: new THREE.Quaternion(), r: new THREE.Quaternion() }, sh = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  let act = null;
  const skinAll = () => { obj.updateMatrixWorld(true); for (const p of parts) p.m.skeleton.update(); };
  return {
    /** pose the clone at time t of the clip and file the body into the grid */
    pose(clip, t) {
      if (!act || act.getClip() !== clip) { mixer.stopAllAction(); mixer.uncacheRoot(obj); act = mixer.clipAction(clip); act.play(); }
      mixer.setTime(t); skinAll(); gmax.fill(-9); gmin.fill(9);
      const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();   // everything is measured in the clone's own frame (x = left-right, y = up, z = front-back)
      for (const sd of ['l', 'r']) { const b = bones['upperarm_' + sd]; saved[sd].copy(b.quaternion); b.getWorldPosition(sh[sd]).applyMatrix4(inv); }
      for (const p of parts) {
        const n = p.kind.length, M = new THREE.Matrix4().multiplyMatrices(inv, p.m.matrixWorld);
        for (let i = 0; i < n; i++) { if (p.kind[i]) continue; p.m.getVertexPosition(i, v).applyMatrix4(M); const c = cell(v.y, v.z); if (v.x > gmax[c]) gmax[c] = v.x; if (v.x < gmin[c]) gmin[c] = v.x; }
      }
    },
    /** burial of the arms in the pose, with the shoulders turned further by turn (or not at all) */
    depth(turn) {
      const bl = bones.upperarm_l, br = bones.upperarm_r;
      if (turn) for (const sd of ['l', 'r']) if (turn[sd] && turn[sd][0]) bones['upperarm_' + sd].quaternion.premultiply(q.setFromAxisAngle(turn[sd][0], turn[sd][1]));
      skinAll();
      const ds = { l: [], r: [] }, inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
      for (const p of parts) for (let j = 0, M = new THREE.Matrix4().multiplyMatrices(inv, p.m.matrixWorld); j < p.arm.length; j++) {
        const i = p.arm[j], sd = p.side[i] > 0 ? 'l' : 'r'; p.m.getVertexPosition(i, v).applyMatrix4(M);
        if (p.kind[i] === 2 && v.distanceTo(sh[sd]) < 0.14) continue;   // the shoulder itself belongs to the body
        const sg = sh[sd].x >= 0 ? 1 : -1, cy = Math.floor((v.y - Y0) / DY), cz = Math.floor((v.z - Z0) / DZ); let ext = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const yy = cy + dy, zz = cz + dz; if (yy < 0 || yy >= NY || zz < 0 || zz >= NZ) continue; const c = yy * NZ + zz, e = sg > 0 ? gmax[c] : -gmin[c]; if (e > ext && e < 5) ext = e;
        }
        ds[sd].push(Math.max(0, ext - sg * v.x));
      }
      bl.quaternion.copy(saved.l); br.quaternion.copy(saved.r);   // the mixer will not rewrite an unchanged key: leave the bones as it left them
      const pct = (a) => { if (a.length < 8) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * 0.95))]; };
      return { l: pct(ds.l), r: pct(ds.r), nl: ds.l.filter((d) => d > 0.02).length, nr: ds.r.filter((d) => d > 0.02).length };
    },
  };
}

// ---- the scalp under the hair ----
// Some hair is an open shell of strands (the ponytail, the bun) or a picture with see-through gaps: between the strands the bare, skin-coloured scalp shows in
// patches. Nobody's scalp looks like that - hair grows out of it. So the part of the head's skin that lies under the hair is drawn once more, in the colour of
// the hair, as a thin cap on the skin: a gap in the hair now shows hair-coloured roots. The cap uses the skin's own vertices (no new geometry, same bones).
// Which skin is "under the hair": seen from the middle of the head, some hair lies in that direction, near the skin. Small holes in that cover are closed up
// (they are the very patches this is for); the face, the ears and the neck are never included.
/* the cap's front edge: strand ends of uneven length, 1 - 3 mm wide, over the roots painted on the forehead. Cut along one level line it was the straight lid of a helmet, a finger's width above them */
const STRANDY = `
float scH(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float scN(float x) { float i = floor(x), f = fract(x); return mix(scH(i), scH(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float scStrand(vec2 q) { float a = atan(q.x, q.y); float s = scN(a * 95.0 + 400.0 + 6.0 * vScRest.y / uScD) * 0.55 + scN(a * 41.0 + 190.0) * 0.27 + scN(a * 8.0 + 40.0) * 0.3; return s * s; }`;
const SCALP = { topUp: 1.5, topFw: 1.0, lineUp: 0.35, near: 0.6, under: 0.07, ang: 0.07, close: 0.34, sparse: 0.6, brow: 0.92, ear: 0.2, front: 0.3, back: 0.7, nape: 1.0, minTris: 12, smooth: 3 };   // lengths in eye-to-eye distances

/** The hair models are 850 triangles a head and their outline showed it: "faceted silhouette", "chiselled helmet" (every round to r140). Every edge that bends is split, twice over, and the new
 *  point lifted on to the curve the normals at its two ends imply (the midpoint of a curved PN triangle). An edge's fate is settled by its two positions alone, so both sides of a seam split alike
 *  and nothing opens. Creases, and sheets lying back to back, are left. Returns the triangles added */
export function roundHair(THREE, root, o = {}) {
  let added = 0, ey = 0, en = 0; root.traverse((m) => { if (m.isSkinnedMesh && m.material && /^eye_/.test(m.material.name || '')) { const E = m.geometry.attributes.position; for (let i = 0; i < E.count; i++) { ey += E.getY(i); en++; } } }); if (en) ey /= en;
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !/^alpha_hair/.test(m.material.name || '') || m.geometry.userData.rounded) return; m.geometry.userData.rounded = true; for (let k = 0; k < (o.levels != null ? o.levels : 2); k++) added += roundOnce(THREE, m.geometry, o.bend || 0.00045);
    /* (how far this is hairline, over the forehead and temples, and not the hanging ends of a bob: the shader breaks the one into strands and leaves the other) */
    if (en) { const P = m.geometry.attributes.position, U = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { const t = Math.min(1, Math.max(0, (P.getY(i) - ey + 0.035) / 0.03)); U[i] = t * t * (3 - 2 * t); } m.geometry.setAttribute('aHairUp', new THREE.BufferAttribute(U, 1)); } }); return added;
}
/** Loose hairs. Every outline was as clean as a helmet's: now some hundred single hairs stand a few millimetres off each near head, part of the hair's own mesh (no draw call; 6 triangles a hair).
 *  Each grows from a point of the surface, lies along it and lifts at its middle or its end, and is a blade standing on edge, so that it shows where the head turns away from the camera and is gone (the
 *  shader fades what is side-on) where the hair is seen from in front. Long hair's fall; cropped hair's are short and go every way */
export function looseHairs(THREE, root, count = 110) {
  let made = 0, hat = false, ey = 0, en = 0; root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || ''; if (/^cloth_(cap_|tophat|beret|glengarry)/.test(nm)) hat = true; if (/^eye_/.test(nm)) { const E = m.geometry.attributes.position; for (let i = 0; i < E.count; i++) { ey += E.getY(i); en++; } } }); if (hat || !en) return 0; ey /= en;
  root.traverse((m) => { const nm = (m.isSkinnedMesh && m.material && m.material.name) || '', g = m.geometry; if (!/^alpha_hair_.*\.png/.test(nm) || /afro/.test(nm) || g.userData.loose || g.userData.hatted || !g.index || !g.attributes.normal) return; g.userData.loose = true;
    const crop = /short0|maxhair|grump/.test(nm), P = g.attributes.position, N = g.attributes.normal, n = P.count, names = Object.keys(g.attributes), add = {}, ix = Array.from(g.index.array); for (const k of names) add[k] = []; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let cx = 0, cz = 0, c = 0, top = -1e9; for (let i = 0; i < n; i++) if (P.getY(i) > ey) { cx += P.getX(i); cz += P.getZ(i); c++; top = Math.max(top, P.getY(i)); } if (!c) return; cx /= c; cz /= c; let next = n; const a = new THREE.Vector3(), nn = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3();
    for (let tries = 0, got = 0; got < count * (crop ? 0.7 : 1) && tries < count * 14; tries++) { const v = Math.floor(rnd() * n); a.fromBufferAttribute(P, v); nn.fromBufferAttribute(N, v); const out = (a.x - cx) * nn.x + (a.z - cz) * nn.z + (a.y - ey - 0.02) * nn.y; if (a.y < ey + (crop ? 0.05 : -0.02) || out < 0.03 || (a.z < cz - 0.06 && a.y < ey + 0.075)) continue;   /* (the outer face only, and none over the brow) */
      if (crop) d.set(rnd() - 0.5, rnd() * 0.6 - 0.1, rnd() - 0.5); else d.set((rnd() - 0.5) * 0.5 + (a.x - cx) * 4, -1, (rnd() - 0.5) * 0.5 + (a.z - cz) * 4); d.addScaledVector(nn, -d.dot(nn)); if (d.length() < 0.15) continue; d.normalize(); side.crossVectors(d, nn).normalize();
      const L = crop ? 0.012 + 0.014 * rnd() : 0.03 + 0.045 * rnd(), lift = crop ? 0.0015 + 0.0035 * rnd() : 0.002 + 0.005 * rnd() * rnd(), end = rnd() < 0.45, w = 0.00035 + 0.0002 * rnd(), sway = (rnd() - 0.5) * 0.006; got++;
      for (let k = 0; k < 4; k++) { const t = k / 3, h = end ? lift * t * t : lift * 4 * t * (1 - t) - 0.001 * t, bow = crop ? 0 : -L * L * t * t * 3.5; q.copy(a).addScaledVector(d, L * t).addScaledVector(nn, h + bow).addScaledVector(side, sway * t * t); const ww = w * (1 - 0.75 * t);
        for (const e of [-1, 1]) for (const nm2 of names) { const T = g.attributes[nm2], o = add[nm2]; if (nm2 === 'position') o.push(q.x + nn.x * ww * e, q.y + nn.y * ww * e, q.z + nn.z * ww * e); else if (nm2 === 'normal') o.push(side.x, side.y, side.z); else if (nm2 === 'aHairUp') o.push(0); else for (let j = 0; j < T.itemSize; j++) o.push(T.getComponent(v, j)); }
        if (k < 3) ix.push(next, next + 1, next + 2, next + 1, next + 3, next + 2); next += 2; } }
    for (const nm2 of names) { const T = g.attributes[nm2], it = T.itemSize, arr = new (nm2 === 'skinIndex' ? Uint16Array : Float32Array)(next * it); for (let i = 0; i < n; i++) for (let j = 0; j < it; j++) arr[i * it + j] = T.getComponent(i, j); arr.set(add[nm2], n * it); g.setAttribute(nm2, new THREE.BufferAttribute(arr, it)); }
    g.setIndex(ix); g.computeBoundingSphere(); g.computeBoundingBox(); made += (next - n) / 8; }); return made;
}
/** A soft fringe over a hairline that was one clean arc across the brow, the rim of a helmet ("a smooth grey helmet with a hard edge against the forehead", reviews r160 - r162). The hairline is found
 *  round the front of the head as the lowest hair over the brow in each direction; from inside it fine strands sweep out from the parting to either side and a little way down over it, each a narrow blade lying on
 *  the head, part of the hair's own mesh. Returns the strands made */
export function softFringe(THREE, root, { count = 300, len = 0.013, texels = null } = {}) {
  let ey = 0, en = 0, ez = 0, made = 0; root.traverse((m) => { if (m.isSkinnedMesh && m.material && /^eye_/.test(m.material.name || '')) { const E = m.geometry.attributes.position; for (let i = 0; i < E.count; i++) { ey += E.getY(i); ez += E.getZ(i); en++; } } }); if (!en) return 0; ey /= en; ez /= en;
  root.traverse((m) => { const g = m.geometry; if (made || !m.isSkinnedMesh || !m.material || !/^alpha_hair/.test(m.material.name || '') || !g.index || g.userData.fringed) return; g.userData.fringed = true; const P = g.attributes.position, N = g.attributes.normal, n = P.count, F = ez < 0 ? -1 : 1, cz = ez - F * 0.085, B = 41, low = new Array(B).fill(null), az = (i) => Math.atan2(P.getX(i), F * (P.getZ(i) - cz));
    for (let i = 0; i < n; i++) { const a = az(i), y = P.getY(i), k = Math.round((a + 1) * (B - 1) / 2); if (k < 0 || k >= B || y < ey + 0.035 || y > ey + 0.1 || N.getZ(i) * F * Math.cos(a) + N.getX(i) * Math.sin(a) < 0.1) continue; if (!low[k] || y < P.getY(low[k])) low[k] = i; }
    const line = low.map((v, k) => (v == null ? null : [(k * 2) / (B - 1) - 1, P.getY(v), Math.hypot(P.getX(v), P.getZ(v) - cz), v])).filter(Boolean); if (line.length < 8) return;
    const at = (a) => { let j = 0; while (j + 2 < line.length && line[j + 1][0] < a) j++; const p = line[j], q = line[j + 1], t = Math.min(1, Math.max(0, (a - p[0]) / (q[0] - p[0]))); return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, t < 0.5 ? p[3] : q[3]]; };
    const names = Object.keys(g.attributes), add = {}, ix = Array.from(g.index.array); for (const k of names) add[k] = []; let next = n, seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, hi = Math.max(...line.map((l) => l[1])), brow = line.filter((l) => l[1] > hi - 0.02), a0 = line[0][0], a1 = line[line.length - 1][0], b0 = brow[0][0], b1 = brow[brow.length - 1][0], top = []; for (let i = 0; i < n; i++) if (P.getY(i) > ey + 0.095 && F * (P.getZ(i) - cz) > 0 && N.getY(i) > 0.3) top.push(i); if (!top.length) return;
    { const rd = texels && texels(m.material), U = g.attributes.uv, lum = new Map(); if (rd) { for (const i of top) lum.set(i, rd(U.getX(i), U.getY(i))[1]); top.sort((p, q) => lum.get(q) - lum.get(p)); top.length = Math.max(1, Math.floor(top.length / 4)); } }   /* (a strand is the colour of one spot of the picture: of the light ones, or half were near-black) */
    for (let c = 0; c < count; c++) { const lock = Math.floor(rnd() * 34), a = b0 + (b1 - b0) * (0.04 + 0.92 * (lock + 0.5 + 1.1 * (rnd() - 0.5)) / 34), w = 0.00035 + 0.00045 * rnd(), L = len * (0.35 + 0.65 * Math.abs(Math.sin(lock * 2.3 + 1))) * (0.5 + 0.8 * rnd()), sw = Math.sign(a - (b0 + b1) / 2 - 0.03) * (0.24 + 0.1 * Math.sin(lock * 1.7)) * (0.7 + 0.6 * rnd()), lift = 0.0006 + 0.0016 * rnd(), up = 0.006 + 0.01 * rnd(), K = 7, src = top[Math.floor(rnd() * top.length)];
      for (let k = 0; k < K; k++) { const t = k / (K - 1), b = Math.min(a1, Math.max(a0, a + sw * t * Math.min(1, (sw > 0 ? b1 + 0.1 - a : a - b0 + 0.1) / Math.abs(sw)))), [y, r, v] = at(b), h = up * (1 - t) * (1 - t) - L * t * t * (3 - 2 * t), R = r - 0.012 * Math.max(0, h) / 0.03 - 0.0012 * (1 - t) + lift * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.0006, X = Math.sin(b) * R, Z = cz + F * Math.cos(b) * R, ww = w * Math.min(1, 0.15 + 4 * t) * (1 - 0.85 * t * t), sx = 0.3 * Math.cos(b), szz = -0.3 * F * Math.sin(b);
        for (const e of [-1, 1]) for (const nm of names) { const T = g.attributes[nm], o = add[nm]; if (nm === 'position') o.push(X + sx * ww * e, y + h + 0.95 * ww * e * Math.sign(sw), Z + szz * ww * e); else if (nm === 'normal') { const u = 0.35, l = Math.hypot(1, u); o.push(Math.sin(b) / l, u / l, F * Math.cos(b) / l); } else for (let j = 0; j < T.itemSize; j++) o.push(T.getComponent(nm === 'uv' || nm === 'color' ? src : v, j)); }
        if (k < K - 1) ix.push(next, next + 1, next + 2, next + 1, next + 3, next + 2); next += 2; } made++; }
    for (const nm of names) { const T = g.attributes[nm], it = T.itemSize, arr = new (nm === 'skinIndex' ? Uint16Array : Float32Array)(next * it); for (let i = 0; i < n; i++) for (let j = 0; j < it; j++) arr[i * it + j] = T.getComponent(i, j); arr.set(add[nm], n * it); g.setAttribute(nm, new THREE.BufferAttribute(arr, it)); }
    g.setIndex(ix); g.computeBoundingSphere(); g.computeBoundingBox(); }); return made;
}
export function roundOnce(THREE, g, bend) {
  const P = g.attributes.position, N = g.attributes.normal, n = P.count; if (!N || n > 30000) return 0; const src = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  const id = new Int32Array(n), byPos = new Map(); for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 2e4) + ',' + Math.round(P.getY(i) * 2e4) + ',' + Math.round(P.getZ(i) * 2e4); let a = byPos.get(k); if (!a) byPos.set(k, a = []); a.push(i); id[i] = a[0]; }
  /* one normal for all the corners that meet at a point and face the same way */
  const W = new Float32Array(n * 3); for (const a of byPos.values()) for (const i of a) { let x = 0, y = 0, z = 0; const ax = N.getX(i), ay = N.getY(i), az = N.getZ(i); for (const j of a) { const bx = N.getX(j), by = N.getY(j), bz = N.getZ(j); if (ax * bx + ay * by + az * bz > 0.3) { x += bx; y += by; z += bz; } } const l = Math.hypot(x, y, z) || 1; W[i * 3] = x / l; W[i * 3 + 1] = y / l; W[i * 3 + 2] = z / l; }
  const names = Object.keys(g.attributes), add = {}; for (const k of names) add[k] = []; let next = n; const made = new Map();
  const split = (a, b) => { if (id[a] === id[b]) return -1; const k = a < b ? a * 1e6 + b : b * 1e6 + a; const had = made.get(k); if (had !== undefined) return had;
    const ex = P.getX(b) - P.getX(a), ey = P.getY(b) - P.getY(a), ez = P.getZ(b) - P.getZ(a), L = Math.hypot(ex, ey, ez), A = a * 3, B = b * 3, dt = W[A] * W[B] + W[A + 1] * W[B + 1] + W[A + 2] * W[B + 2];
    if (dt < 0.25 || L * Math.acos(Math.min(1, dt)) / 8 < bend) { made.set(k, -1); return -1; }
    const da = 0.125 * (ex * W[A] + ey * W[A + 1] + ez * W[A + 2]), db = -0.125 * (ex * W[B] + ey * W[B + 1] + ez * W[B + 2]); let dx = -(da * W[A] + db * W[B]), dy = -(da * W[A + 1] + db * W[B + 1]), dz = -(da * W[A + 2] + db * W[B + 2]); const dl = Math.hypot(dx, dy, dz), cap = Math.min(0.16 * L, 0.006); if (dl > cap) { dx *= cap / dl; dy *= cap / dl; dz *= cap / dl; }
    for (const nm of names) { const T = g.attributes[nm], out = add[nm], it = T.itemSize; if (nm === 'position') out.push(P.getX(a) + ex / 2 + dx, P.getY(a) + ey / 2 + dy, P.getZ(a) + ez / 2 + dz);
      else if (nm === 'normal') { const x = W[A] + W[B], y = W[A + 1] + W[B + 1], z = W[A + 2] + W[B + 2], l = Math.hypot(x, y, z) || 1; out.push(x / l, y / l, z / l); }
      else if (nm === 'skinIndex') { const w = g.attributes.skinWeight, mix = new Map(); for (const v of [a, b]) for (let c = 0; c < 4; c++) { const q = w.getComponent(v, c); if (q > 0) mix.set(T.getComponent(v, c), (mix.get(T.getComponent(v, c)) || 0) + q / 2); } const top = [...mix].sort((p, q) => q[1] - p[1]).slice(0, 4), s = top.reduce((p, q) => p + q[1], 0) || 1; for (let c = 0; c < 4; c++) { out.push(top[c] ? top[c][0] : 0); add.skinWeight.push(top[c] ? top[c][1] / s : 0); } }
      else if (nm !== 'skinWeight') for (let c = 0; c < it; c++) out.push((T.getComponent(a, c) + T.getComponent(b, c)) / 2); }
    made.set(k, next); return next++; };
  const ix = []; for (let t = 0; t < src.length; t += 3) { const a = src[t], b = src[t + 1], c = src[t + 2], x = split(a, b), y = split(b, c), z = split(c, a), s = (x >= 0) + (y >= 0) + (z >= 0);
    if (s === 0) ix.push(a, b, c); else if (s === 3) ix.push(a, x, z, x, b, y, z, y, c, x, y, z);
    else { const V = x >= 0 && z < 0 ? [a, b, c, x, y] : y >= 0 && x < 0 ? [b, c, a, y, z] : [c, a, b, z, x], [p, q, r, u, v] = V; if (v >= 0) ix.push(u, q, v, p, u, v, p, v, r); else ix.push(p, u, r, u, q, r); } }   /* (turned so that the first edge, p to q, is split, and the third is not) */
  if (next === n) return 0;
  for (const nm of names) { const T = g.attributes[nm], it = T.itemSize, Arr = nm === 'skinIndex' ? Uint16Array : Float32Array, arr = new Arr(next * it); for (let i = 0; i < n; i++) for (let c = 0; c < it; c++) arr[i * it + c] = nm === 'normal' && c < 3 ? W[i * 3 + c] : T.getComponent(i, c); arr.set(add[nm], n * it); g.setAttribute(nm, new THREE.BufferAttribute(arr, it)); }
  g.setIndex(ix); if (g.morphAttributes) for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k]; g.computeBoundingSphere(); g.computeBoundingBox(); return (ix.length - src.length) / 3;
}
/** Give a character a hair-coloured scalp under its hair. root: the character's node (bind pose). Returns { tris, verts, covered, filled, color } or null
 *  (no hair, no eyes, no head, or nothing of the scalp is under hair). Runs once per skin geometry; a second call returns the first result. */
export function fitScalp(THREE, root, o = {}) {
  const T = THREE, S = Object.assign({}, SCALP, o); let skin = null, eye = null; const hair = [];
  root.traverse((m) => { if (!m.isSkinnedMesh || !m.material || !m.geometry) return; const n = m.material.name || ''; if (isHair(m)) hair.push(m); else if (/^skin_/.test(n)) skin = skin || m; else if (/^eye_/.test(n)) eye = eye || m; });
  if (!skin || !hair.length) return null;
  const g = skin.geometry; if (g.userData.scalp !== undefined) return g.userData.scalp;
  g.userData.scalp = null;
  const P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, head = jointBind(T, skin, /^head(_\d+)?$/), hi = skin.skeleton.bones.findIndex((b) => /^head(_\d+)?$/.test(b.name));
  if (!head || hi < 0 || !si || !sw || !eye) return null;
  // the eyes: the line they are on, how far apart, which way the face looks
  const E = eye.geometry.attributes.position; let mx = 0; for (let i = 0; i < E.count; i++) mx += E.getX(i); mx /= E.count || 1;
  const c = [[0, 0, 0, 0], [0, 0, 0, 0]]; for (let i = 0; i < E.count; i++) { const k = E.getX(i) < mx ? 0 : 1; c[k][0] += E.getX(i); c[k][1] += E.getY(i); c[k][2] += E.getZ(i); c[k][3]++; }
  if (c[0][3] < 3 || c[1][3] < 3) return null; for (const k of c) { k[0] /= k[3]; k[1] /= k[3]; k[2] /= k[3]; }
  const d = Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1], c[0][2] - c[1][2]), ex = (c[0][0] + c[1][0]) / 2, ey = (c[0][1] + c[1][1]) / 2, ez = (c[0][2] + c[1][2]) / 2; if (!(d > 0.02 && d < 0.12)) return null;
  let fx = ex - head.x, fz = ez - head.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
  const cx = ex - fx * 1.35 * d, cy = ey + 0.55 * d, cz = ez - fz * 1.35 * d;   // about the middle of the skull
  // the hair, as points seen from there: which way, how far out
  const cell = S.ang, key = (x, y, z) => (Math.floor(x / cell) + 64) * 16384 + (Math.floor(y / cell) + 64) * 128 + (Math.floor(z / cell) + 64), dirs = new Map();
  const put = (x, y, z) => { const dx = x - cx, dy = y - cy, dz = z - cz, r = Math.hypot(dx, dy, dz); if (r < 1e-4) return; const ux = dx / r, uy = dy / r, uz = dz / r, k = key(ux, uy, uz); let a = dirs.get(k); if (!a) dirs.set(k, a = []); a.push(ux, uy, uz, r); };
  for (const h of hair) { const t = triangles(h.geometry);
    for (let i = 0; i < t.length; i += 9) { const L = Math.max(Math.hypot(t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]), Math.hypot(t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]), Math.hypot(t[i + 6] - t[i + 3], t[i + 7] - t[i + 4], t[i + 8] - t[i + 5]));
      if (Math.min(t[i + 1], t[i + 4], t[i + 7]) < ey - 2.5 * d && Math.max(t[i + 1], t[i + 4], t[i + 7]) < ey - 2.5 * d) continue;   // (hair far below the head)
      const n = Math.max(1, Math.min(8, Math.ceil(L / (0.09 * d))));
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const u = a / n, v = b / n, w = 1 - u - v; put(t[i] * w + t[i + 3] * u + t[i + 6] * v, t[i + 1] * w + t[i + 4] * u + t[i + 7] * v, t[i + 2] * w + t[i + 5] * u + t[i + 8] * v); } } }
  // the skin of the head that could be scalp
  const n = P.count, cand = new Uint8Array(n), cov = new Uint8Array(n); let nc = 0, ncov = 0;
  for (let i = 0; i < n; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k); if (w < 0.5) continue;
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), up = (y - ey) / d, fw = ((x - cx) * fx + (z - cz) * fz) / d;
    if ((up < S.ear && !(fw < -S.back && up > -S.nape)) || (fw > S.front && up < S.brow)) continue;   // the face, the ears, the neck (but the back of the head down to the nape)
    cand[i] = 1; nc++;
    const dx = x - cx, dy = y - cy, dz = z - cz, r = Math.hypot(dx, dy, dz), ux = dx / r, uy = dy / r, uz = dz / r;
    look: for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const A = dirs.get(key(ux + a * cell, uy + b * cell, uz + e * cell)); if (!A) continue;
      for (let j = 0; j < A.length; j += 4) if (A[j + 3] > r - S.under * d && A[j + 3] < r + S.near * d && (A[j] - ux) ** 2 + (A[j + 1] - uy) ** 2 + (A[j + 2] - uz) ** 2 < cell * cell) { cov[i] = 1; ncov++; break look; } }
  }
  // the top of the skull, behind the forehead, is hair wherever there is hair at all: strands drawn back tight over it (a ponytail, a bun) lie in the skin, or above
  // it further than the test allows, and left it bare skin between them in patches (user report: missing patches of hair at the crown; tools/people_gaps.mjs)
  if (S.topUp != null) for (let i = 0; i < n; i++) if (cand[i] && !cov[i]) { const up = (P.getY(i) - ey) / d, fw = ((P.getX(i) - cx) * fx + (P.getZ(i) - cz) * fz) / d; if (up > S.topUp && fw < S.topFw) { cov[i] = 1; ncov++; } }
  if (S.crown != null) for (let i = 0; i < n; i++) if (cand[i] && !cov[i] && (P.getY(i) - ey) / d > S.crown) { cov[i] = 1; ncov++; }   /* (crown: the top of the head counts as covered - a parting the strands leave open showed skin at the crown, review 82; the shader still cuts the front hairline) */
  if (!ncov) return null;
  // close the small holes: grow the cover by a little, then shrink it back by as much
  const R = S.close * d, gc = R, gk = (x, y, z) => (Math.floor(x / gc) + 512) * 1048576 + (Math.floor(y / gc) + 512) * 1024 + (Math.floor(z / gc) + 512), grid = new Map();
  for (let i = 0; i < n; i++) if (cand[i]) { const k = gk(P.getX(i), P.getY(i), P.getZ(i)); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
  const nearAny = (i, flag, want) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const A = grid.get(gk(x + a * gc, y + b * gc, z + e * gc)); if (!A) continue;
      for (const j of A) if (flag[j] === want && (P.getX(j) - x) ** 2 + (P.getY(j) - y) ** 2 + (P.getZ(j) - z) ** 2 < R * R) return true; }
    return false; };
  const dil = new Uint8Array(n), keep = new Uint8Array(n); let filled = 0, verts = 0;
  const sparse = ncov < S.sparse * nc;   // hair that covers less than this much of the scalp is a few strands on a bare head (the bun): the whole scalp is hair then, pulled back flat
  for (let i = 0; i < n; i++) if (cand[i]) dil[i] = sparse || cov[i] || nearAny(i, cov, 1) ? 1 : 0;
  for (let i = 0; i < n; i++) if (cand[i] && dil[i]) { keep[i] = cov[i] || !nearAny(i, dil, 0) ? 1 : 0; if (keep[i]) { verts++; if (!cov[i]) filled++; } }
  const idx = g.index, m = idx ? idx.count : n, out = [];
  // how covered each vertex is, smoothed over its neighbours (welded by place: the head's seams must not stop it), so the edge of the cap runs as a line and not from vertex to vertex
  const cv = new Float32Array(n); for (let i = 0; i < n; i++) cv[i] = keep[i];
  if (!sparse) { const wk = (i) => Math.round(P.getX(i) * 2e4) + ',' + Math.round(P.getY(i) * 2e4) + ',' + Math.round(P.getZ(i) * 2e4), wid = new Int32Array(n).fill(-1), wm = new Map(); let nw = 0;
    for (let i = 0; i < n; i++) if (cand[i]) { const k = wk(i); let w = wm.get(k); if (w === undefined) wm.set(k, w = nw++); wid[i] = w; }
    const nb = Array.from({ length: nw }, () => new Set());
    for (let k = 0; k < m; k += 3) { const t = [0, 1, 2].map((j) => wid[idx ? idx.getX(k + j) : k + j]); if (t[0] < 0 || t[1] < 0 || t[2] < 0) continue; for (let j = 0; j < 3; j++) { nb[t[j]].add(t[(j + 1) % 3]); nb[t[j]].add(t[(j + 2) % 3]); } }
    let v = new Float32Array(nw); for (let i = 0; i < n; i++) if (wid[i] >= 0) v[wid[i]] = Math.max(v[wid[i]], keep[i]);
    for (let it = 0; it < S.smooth; it++) { const u = new Float32Array(nw); for (let w = 0; w < nw; w++) { let a = v[w], c = 1; for (const j of nb[w]) { a += v[j]; c++; } u[w] = a / c; } v = u; }
    for (let i = 0; i < n; i++) cv[i] = wid[i] >= 0 ? v[wid[i]] : 0; }
  // (a bare head with a few strands: every triangle of the head near the scalp is in, and the hairline is cut smoothly across them when they are drawn)
  const headW = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k); return w >= 0.5 && (P.getY(i) - ey) / d > -S.nape - 0.4; };
  for (let k = 0; k < m; k += 3) { const a = idx ? idx.getX(k) : k, b = idx ? idx.getX(k + 1) : k + 1, e = idx ? idx.getX(k + 2) : k + 2;
    if (sparse ? (keep[a] || keep[b] || keep[e]) && headW(a) && headW(b) && headW(e) : Math.max(cv[a], cv[b], cv[e]) >= 0.5 && cand[a] && cand[b] && cand[e]) out.push(a, b, e); }
  if (out.length < S.minTris * 3) return null;
  // the cap: the same vertices, its own triangles, the colour of the hair
  const cg = new T.BufferGeometry(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) if (g.attributes[a]) cg.setAttribute(a, g.attributes[a]);
  cg.setIndex(out); if (g.boundingSphere) cg.boundingSphere = g.boundingSphere.clone(); if (g.boundingBox) cg.boundingBox = g.boundingBox.clone();
  const hm = hair[0].material, col = S.col ? new T.Color(S.col) : hairColour(T, hm).multiplyScalar(S.dim || 1);   /* (col: sRGB, read off the lit strands where the texture's mean is far darker than they render - review 82) */   /* (dim: the texture's mean under a light dyed tint reads lighter and flatter than the shaded strands - a wedge at the parting, review 81) */
  const mat = new T.MeshStandardMaterial({ color: col, roughness: Math.max(0.92, hm.roughness != null ? hm.roughness : 0), metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mat.name = 'scalp_' + (hm.name || '');
  mat.alphaToCoverage = true;   /* (its front edge is strand ends, below) */
  if (!sparse) {   // the edge of the cap is cut across its outermost triangles, half way between a covered vertex and a bare one, so the hairline is a smooth line and not the saw-teeth of the mesh
    // (low: behind the ears - not at the nape, between them - the cap stops this far below the eyes, in eye widths. Hair drawn up into a ponytail ends there in
  // see-through tips, and a cap reaching as far as the hair mesh showed under them as flat hair-coloured shapes: user report, a dark mark behind ya_winter's ear)
  // ...and at the front it stops at a rounded hairline set back from the brow and curving down to the ears (people review 2: the hair's see-through wisps at the
    // temples were filled with flat hair colour, a square notch at each side of the forehead). Behind the temples the covered cut alone decides.
    cg.setAttribute('aScCov', new T.BufferAttribute(cv, 1));
    const U = { uScC: { value: new T.Vector3(cx, ey, cz) }, uScF: { value: new T.Vector2(fx, fz) }, uScD: { value: d } };
    mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aScCov; varying float vScCov; varying vec3 vScRest;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvScCov = aScCov; vScRest = position;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying float vScCov; varying vec3 vScRest; uniform vec3 uScC; uniform vec2 uScF; uniform float uScD; float scEdge = 1.0;${STRANDY}
void main() {
\tif (vScCov < 0.5) discard;
\tvec2 scq = vScRest.xz - uScC.xz; float scf = dot(scq, uScF), scs = abs(dot(scq, vec2(uScF.y, -uScF.x))), sct = atan(scs, scf);
\tif (sct < 1.6) { float scr = (vScRest.y - uScC.y) / uScD - mix(${(S.brow + S.lineUp).toFixed(3)}, ${S.ear.toFixed(3)}, smoothstep(1.0, 1.8, sct)) + 0.34 * scStrand(scq); scEdge = clamp(scr / max(fwidth(scr), 1e-4) + 0.5, 0.0, 1.0); if (scEdge <= 0.0) discard; }${S.low != null ? `
\tif ((vScRest.y - uScC.y) / uScD < mix(-9.0, ${S.low.toFixed(3)}, smoothstep(1.4, 1.7, sct) * (1.0 - smoothstep(2.5, 2.8, sct)))) discard;` : ''}`).replace('#include <alphatest_fragment>', 'diffuseColor.a *= scEdge;\n#include <alphatest_fragment>'); };
    mat.customProgramCacheKey = () => 'scalpedge7:' + (S.brow + S.lineUp).toFixed(3) + ':' + S.ear.toFixed(3) + ':' + (S.low != null ? S.low.toFixed(3) : '-');   /* (the numbers are in the shader text: under one key every cap drew with the first one compiled, and sum_crop_bike's brow never reached the GPU - review 83) */
  }

  if (sparse) {   // the hairline, in the head's own (bind) space: high over the brow, down past the temple to just over the ear, down again to the nape behind it
    const U = { uScC: { value: new T.Vector3(cx, ey, cz) }, uScF: { value: new T.Vector2(fx, fz) }, uScD: { value: d } };
    mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vScRest;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvScRest = position;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vScRest; uniform vec3 uScC; uniform vec2 uScF; uniform float uScD; float scEdge = 1.0;${STRANDY}
void main() {
\tvec2 scq = vScRest.xz - uScC.xz; float scf = dot(scq, uScF), scs = abs(dot(scq, vec2(uScF.y, -uScF.x))), sct = atan(scs, scf);
\tfloat scl = mix(${(S.brow - 0.1).toFixed(3)}, ${S.ear.toFixed(3)}, smoothstep(0.85, 1.5, sct)); scl = mix(scl, ${(-S.nape + 0.1).toFixed(3)}, smoothstep(2.0, 2.5, sct));
\tfloat scr = (vScRest.y - uScC.y) / uScD - scl + (sct < 1.9 ? 0.2 * scStrand(scq) : 0.0); scEdge = clamp(scr / max(fwidth(scr), 1e-4) + 0.5, 0.0, 1.0); if (scEdge <= 0.0) discard;`).replace('#include <alphatest_fragment>', 'diffuseColor.a *= scEdge;\n#include <alphatest_fragment>'); };
    mat.customProgramCacheKey = () => 'scalpline3:' + S.brow.toFixed(3) + ':' + S.ear.toFixed(3) + ':' + S.nape.toFixed(3);
  }
  const cap = new T.SkinnedMesh(cg, mat); cap.name = 'scalp_cap'; cap.position.copy(skin.position); cap.quaternion.copy(skin.quaternion); cap.scale.copy(skin.scale);
  cap.frustumCulled = skin.frustumCulled; cap.castShadow = false; cap.receiveShadow = skin.receiveShadow; cap.renderOrder = skin.renderOrder;
  skin.parent.add(cap); cap.bind(skin.skeleton, skin.bindMatrix);
  return (g.userData.scalp = { tris: out.length / 3, verts, covered: verts - filled, filled, cand: nc, sparse, color: '#' + col.getHexString() });
}

/** A hair picture made even, in place (px: the RGBA bytes, w x h): what is left is its strands, light and dark about one middle grey, as strong here as there. The pictures had highlights and shade
 *  the size of a hand painted in, and the ones lightened for fair and grey heads are clipped to white and cut to black between: on the head a tortoiseshell, a cow-hide, a plaid
 *  (reviews to r272). Every texel is set by how far it stands from the mean of the strands about it (some 5 % of the picture round), measured in their own spread. Clear texels take the
 *  middle grey, so nothing bleeds into the mips. Returns the mean colour the picture had, linear, and the mean it has now, or null for an empty picture: the shader puts the colour back */
export function evenStrands(px, w, h) {
  const k = Math.max(1, Math.round(w / 128)), gw = Math.ceil(w / k), gh = Math.ceil(h / k), n = gw * gh, A = new Float32Array(n), S = new Float32Array(n), Q = new Float32Array(n), lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  let r = 0, g = 0, b = 0, na = 0; for (let y = 0; y < h; y += 2) { const row = Math.floor(y / k) * gw; for (let x = 0, i = y * w * 4; x < w; x += 2, i += 8) { if (px[i + 3] < 100) continue; const L = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255, c = row + Math.floor(x / k); A[c]++; S[c] += L; Q[c] += L * L; r += lin[px[i]]; g += lin[px[i + 1]]; b += lin[px[i + 2]]; na++; } } if (!na) return null;
  const T = new Float32Array(Math.max(gw, gh)), blur = (F) => { for (let pass = 0; pass < 4; pass++) { const across = pass % 2 === 0, N = across ? gw : gh, M = across ? gh : gw, st = across ? 1 : gw, sm = across ? gw : 1; for (let m = 0; m < M; m++) { const o = m * sm; for (let i = 0; i < N; i++) { let s = 0; for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) s += F[o + j * st]; T[i] = s; } for (let i = 0; i < N; i++) F[o + i * st] = T[i]; } } };
  blur(A); blur(S); blur(Q); const D = new Float32Array(n); for (let i = 0; i < n; i++) { const a = A[i] || 1, m = S[i] / a; D[i] = 0.16 / Math.max(Math.sqrt(Math.max(0, Q[i] / a - m * m)), 0.14 * m + 0.006); S[i] = m; }
  let now = 0, nn = 0; const Z = new Float32Array(w * h), R0 = new Float32Array(gw + 1), R1 = new Float32Array(gw + 1);
  for (let y = 0, i = 0; y < h; y++) { const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / k - 0.5)), y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0; for (let c = 0; c < gw; c++) { R0[c] = S[y0 * gw + c] * (1 - ty) + S[y1 * gw + c] * ty; R1[c] = D[y0 * gw + c] * (1 - ty) + D[y1 * gw + c] * ty; } R0[gw] = R0[gw - 1]; R1[gw] = R1[gw - 1];
    for (let x = 0; x < w; x++, i++) { const fx = Math.max(0, (x + 0.5) / k - 0.5), x0 = Math.min(gw - 1, Math.floor(fx)), tx = Math.min(1, fx - x0), p = i * 4; Z[i] = px[p + 3] < 100 ? 0 : ((px[p] * 0.3 + px[p + 1] * 0.59 + px[p + 2] * 0.11) / 255 - R0[x0] * (1 - tx) - R0[x0 + 1] * tx) * (R1[x0] * (1 - tx) + R1[x0 + 1] * tx); } }
  for (let y = 0, i = 0; y < h; y++) { const up = y ? -w : 0, dn = y < h - 1 ? w : 0; for (let x = 0; x < w; x++, i++) { const l = x ? -1 : 0, q = x < w - 1 ? 1 : 0, p = i * 4; let v = 128;   /* (softened by a texel: the files hold 48 to 256 colours, and the steps between them were drawn as contour lines) */
    if (px[p + 3] >= 100) { const z = Z[i] * 0.28 + (Z[i + l] + Z[i + q] + Z[i + up] + Z[i + dn]) * 0.12 + (Z[i + up + l] + Z[i + up + q] + Z[i + dn + l] + Z[i + dn + q]) * 0.06; v = Math.round(255 * (0.5 + Math.min(0.42, Math.max(-0.4, z * 1.25)))); now += lin[v]; nn++; } px[p] = px[p + 1] = px[p + 2] = v; } }
  return { was: [r / na, g / na, b / na], now: now / nn };
}

const HAIRCOL = new WeakMap();
/** the colour hair is drawn in, on the whole: the middle of its picture where it is not see-through, times the material's colour */
export function hairColour(THREE, m) {
  const col = m.color ? m.color.clone() : new THREE.Color(0x2a2018), img = m.map && m.map.image; if (m.userData && m.userData.grown) return col;   /* (crophair.js: the colour is all in the material) */
  if (!img || typeof document === 'undefined') return m.map ? col.multiplyScalar(0.55) : col;
  let a = HAIRCOL.get(img);
  if (a === undefined) { a = null; try { const cv = document.createElement('canvas'), w = cv.width = 64, h = cv.height = 64, x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const px = x.getImageData(0, 0, w, h).data; let r = 0, gg = 0, b = 0, k = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { r += px[i]; gg += px[i + 1]; b += px[i + 2]; k++; } if (k) a = new THREE.Color().setRGB(r / k / 255, gg / k / 255, b / k / 255, THREE.SRGBColorSpace); } catch (e) { a = null; } HAIRCOL.set(img, a); }
  return a ? col.multiply(a) : col.multiplyScalar(0.55);
}


// ---------------------------------------------------------------------------------------------------------------------
// Kilts.
// The kilts in the file are 72 faces round with seven soft waves a side and a tartan 27 pixels to the sett: from in front a stiff printed board, square at the hip and the hem, and on the weights of two
// thighs it sheared into a slab at every stride (blind reviews to set 141: "a stiff board with square corners"). The cloth is laid out afresh on the old one's outline: a flat apron across the front, its free
// edge at the wearer's right, and thirty knife pleats round the rest, sewn flat at the waist and opening toward the hem, each darker in its fold. Its picture is one sett to a unit of uv, running on over the
// pleats as a kilt pleated to the sett does.
const ss01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** m: the kilt's mesh, bind pose, facing -z. bell: hang it as one bell for someone who never sits: narrowed to a line from the waist to the hem, all on the pelvis, and swung by kiltSwing. Returns { front(x, y): z of the cloth's front, y0, y1, k } */
export function pleatKilt(THREE, m, bell) {
  const g = m.geometry; if (g.userData.pleated) return g.userData.pleated; const P = g.attributes.position, I = g.index; if (!P || !I) return null;
  const A0 = 0.8, NP = 30, SETT = 0.13, used = new Set(I.array), rows = new Map(); let y0 = 9, y1 = -9, cx = 0, cz = 0; for (const i of used) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); cx += P.getX(i) / used.size; cz += P.getZ(i) / used.size; } const H = y1 - y0, k = Math.min(1.1, H / 0.5);
  for (const i of used) { const y = Math.round(P.getY(i) * 1e3); let r = rows.get(y); if (!r) rows.set(y, r = []); r.push(i); } const ring = [...rows.keys()].sort((a, b) => b - a).map((y) => ({ y: y / 1e3, v: rows.get(y) })).filter((r) => r.v.length > 40); if (ring.length < 4) return null;
  /* each old ring as the taut line round its outside, by angle (0 at the front, on toward the wearer's right) */
  const N = 180, ang = (x, z) => (Math.atan2(x, -z) / (2 * Math.PI) + 1) % 1;
  for (const r of ring) { const p = r.v.map((i) => [P.getX(i) - cx, P.getZ(i) - cz]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (q) => { const h = []; for (const v of q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; }, hull = half(p).concat(half(p.slice().reverse()));
    const R = new Float32Array(N); for (let a = 0; a < N; a++) { const t = a / N * 2 * Math.PI, dx = Math.sin(t), dz = -Math.cos(t); let best = 0; for (let i = 0; i < hull.length; i++) { const [ax, az] = hull[i], [bx, bz] = hull[(i + 1) % hull.length], ex = bx - ax, ez = bz - az, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-12) continue; const s = (ax * ez - az * ex) / d, u = (ax * dz - az * dx) / d; if (s > 0 && u > -1e-6 && u < 1 + 1e-6) best = Math.max(best, s); } R[a] = best; }
    for (let e = 0; e < 3; e++) { const S = Float32Array.from(R); for (let a = 0; a < N; a++) R[a] = 0.5 * S[a] + 0.25 * (S[(a + 1) % N] + S[(a + N - 1) % N]); } r.R = R; }
  const base = (u, y) => { let j = 0; while (j < ring.length - 2 && ring[j + 1].y > y) j++; const a = ring[j], b = ring[j + 1], f = Math.max(0, Math.min(1, (a.y - y) / (a.y - b.y))), q = ((u % 1) + 1) % 1 * N, i = Math.floor(q) % N, w = q - Math.floor(q), at = (R) => R[i] * (1 - w) + R[(i + 1) % N] * w; return at(a.R) * (1 - f) + at(b.R) * f; };
  /* the bell: half as wide again at most as its waist, no corner at the hip */
  const wide = (y) => { let w = 0; for (let a = 0; a < N; a++) w = Math.max(w, base(a / N, y) * Math.abs(Math.sin(a / N * 2 * Math.PI))); return w; }, w0 = wide(y1), slim = (t, y) => { if (!bell) return 1; return Math.min(1, w0 * (1 + 0.24 * (1 - Math.pow(1 - t, 1.8))) / wide(y)); };
  /* the columns round: [angle 0..1, how far out of the pleat's depth, shade, uv across] - the apron, then each pleat as its face and the fold behind it, with corners of their own so the edge is a crease */
  const col = [], strip = [], a0 = A0 / (2 * Math.PI), back = 1 - 2 * a0; for (let i = 0; i <= 14; i++) col.push([-a0 + 2 * a0 * i / 14, 0.45, i > 0 && i < 14 ? 1 : 0.8]); for (let i = 0; i < 14; i++) strip.push([i, i + 1]);
  for (let i = 0; i < NP; i++) { const s = a0 + back * i / NP, w = back / NP, b = col.length; col.push([s, 0, 0.42], [s + 0.24 * w, 0.28, 0.9], [s + 0.88 * w, 1, 1.08], [s + 0.88 * w, 1, 0.6], [s + w, 0, 0.36]); strip.push([b, b + 1], [b + 1, b + 2], [b + 3, b + 4]); }
  const T = [0, 0.1, 0.22, 0.35, 0.48, 0.61, 0.74, 0.87, 1], nc = col.length, n = nc * T.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), cl = new Float32Array(n * 3), tri = [];
  let round = 0; { let px = 0, pz = 0; for (let a = 0; a <= N; a++) { const r = base(a / N, y0 + 0.3 * H) * 1, x = Math.sin(a / N * 2 * Math.PI) * r * slim(0.7, y0 + 0.3 * H), z = -Math.cos(a / N * 2 * Math.PI) * r; if (a) round += Math.hypot(x - px, z - pz); px = x; pz = z; } } const setts = Math.max(1, Math.round(round / (SETT * Math.max(0.75, k))));
  T.forEach((t, j) => { const y = y1 - H * t, f = slim(t, y), amp = (0.002 + 0.0105 * ss01(0.08, 0.9, t)) * k, dark = 0.35 + 0.65 * ss01(0, 0.6, t); col.forEach(([u, d, c], i) => { const q = j * nc + i, front = Math.abs(u) <= a0 + 1e-6 && i < 15, wave = front ? 0.004 * k * t * t * Math.sin(u / a0 * 4.2 + 0.6) : 0, r = base(u, y) - (bell ? 0.004 : 0.002) + amp * d + wave, a = u * 2 * Math.PI;
    pos.set([cx + Math.sin(a) * r * f, y - (front ? 0 : 0.003 * k * t * (1 - d)), cz - Math.cos(a) * r], q * 3); uv.set([u * setts, (y - y0) / (SETT * Math.max(0.75, k))], q * 2); const s = c < 1 ? 1 + (c - 1) * dark : c; cl.set([s, s, s], q * 3); }); });
  const nb = strip.length; for (let j = 0; j < T.length - 1; j++) for (let s = 0; s < nb; s++) { const [a, b] = strip[s], p = j * nc + a, q = j * nc + b, r = p + nc, w = q + nc; tri.push(p, r, q, q, r, w); }
  /* normals from the faces, shared only where the corners are */
  for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const e of [a, b, c]) { nor[e] += nx; nor[e + 1] += ny; nor[e + 2] += nz; } }
  { let out = 0; for (let i = 0; i < n; i++) out += nor[i * 3] * (pos[i * 3] - cx) + nor[i * 3 + 2] * (pos[i * 3 + 2] - cz); if (out < 0) { for (let i = 0; i < nor.length; i++) nor[i] = -nor[i]; for (let t = 0; t < tri.length; t += 3) { const s = tri[t + 1]; tri[t + 1] = tri[t + 2]; tri[t + 2] = s; } } }
  for (let i = 0; i < n; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; nor[i * 3] /= l; nor[i * 3 + 1] /= l; nor[i * 3 + 2] /= l; }
  /* the weights, and the place on a seat, from the old cloth's nearest points */
  const G = new THREE.BufferGeometry(), SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, ST = g.attributes._seat, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), st = ST ? new Float32Array(n * 3) : null, pts = [...used];
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], near = []; for (const v of pts) { const d = (P.getX(v) - x) ** 2 + 0.6 * (P.getY(v) - y) ** 2 + (P.getZ(v) - z) ** 2; if (near.length < 5 || d < near[4][0]) { near.push([d, v]); near.sort((a, b) => a[0] - b[0]); if (near.length > 5) near.pop(); } }
    let sum = 0; const acc = new Map(); for (const e of near) { e[2] = 1 / (e[0] + 1e-4); sum += e[2]; } for (const [, v, w] of near) { for (let c = 0; c < 4; c++) { const b = SI.getComponent(v, c), q = SW.getComponent(v, c) * w / sum; if (q > 0) acc.set(b, (acc.get(b) || 0) + q); } if (st) { st[i * 3] += ST.getX(v) * w / sum; st[i * 3 + 1] += ST.getY(v) * w / sum; st[i * 3 + 2] += ST.getZ(v) * w / sum; } }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, e) => s + e[1], 0) || 1; top.forEach((e, c) => { si[i * 4 + c] = e[0]; sw[i * 4 + c] = e[1] / all; }); }
  G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.BufferAttribute(cl, 3)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); if (st) G.setAttribute('_seat', new THREE.BufferAttribute(st, 3)); G.setIndex(tri); G.computeBoundingSphere();
  G.userData.unlined = true; G.userData.pleated = { y0, y1, k, cx, cz, half: w0, front: (y) => cz - base(0, y) }; m.geometry = G; return G.userData.pleated;
}
/** The swing of a kilt hung as a bell. On the weights of the two thighs its sides ran fore and aft with them and the whole sheared into a slab. It hangs from the pelvis, and gives way only to a leg that pushes it
 *  outward: the front to the thigh that is forward, over a spread that dies out at the far hip, the back to the one that is behind. share(x, y, z): one point's [left, right, depth, front], or none for its own place */
export function kiltSwing(THREE, m, K, at = null) {
  const g = m.geometry, sk = m.skeleton, ix = (re) => sk.bones.findIndex((b) => re.test(b.name)), pv = ix(/^pelvis(_\d+)?$/), tl = ix(/^thigh_l(_\d+)?$/), tr = ix(/^thigh_r(_\d+)?$/); if (pv < 0 || tl < 0 || tr < 0) return false;
  if (!g.attributes.aSwing) { const P = g.attributes.position, n = P.count, a = new Float32Array(n * 4), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), inv = new THREE.Matrix4().copy(m.bindMatrix).invert(), jx = (i) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()).applyMatrix4(inv).x, dir = Math.sign(jx(tl) - jx(tr)) || 1;
    for (let i = 0; i < n; i++) { const x = (at ? at[0] : P.getX(i)) - K.cx, y = at ? at[1] : P.getY(i), z = (at ? at[2] : P.getZ(i)) - K.cz, h = K.half * 1.1, t = (K.y1 - y) / (K.y1 - K.y0); a.set([ss01(-1, 0.35, x * dir / h), ss01(-1, 0.35, -x * dir / h), 0.92 * ss01(0, 0.4, t), ss01(-0.45, 0.45, -z / (K.cz - K.front(y) || 0.1))], i * 4); si[i * 4] = pv; sw[i * 4] = 1; }
    g.setAttribute('aSwing', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  const mt = m.material; if (mt.userData.swing) return true; mt.userData.swing = true; const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey, U = { uSwB: { value: new THREE.Vector3(tl, tr, pv) } };
  mt.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); if (sh.vertexShader.indexOf('uSwB') >= 0) return; Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#ifdef USE_SKINNING\nattribute vec4 aSwing;\nuniform vec3 uSwB;\n#endif').replace('#include <project_vertex>', `#ifdef USE_SKINNING
if ( aSwing.z > 0.0 ) { vec4 sp = bindMatrix * vec4( position, 1.0 );
  vec3 s0 = ( bindMatrixInverse * getBoneMatrix( uSwB.z ) * sp ).xyz, dl = ( bindMatrixInverse * getBoneMatrix( uSwB.x ) * sp ).xyz - s0, dr = ( bindMatrixInverse * getBoneMatrix( uSwB.y ) * sp ).xyz - s0;
  dl *= aSwing.x * aSwing.z * mix( smoothstep( -0.01, 0.06, dl.z ), smoothstep( -0.01, 0.06, -dl.z ), aSwing.w ); dr *= aSwing.y * aSwing.z * mix( smoothstep( -0.01, 0.06, dr.z ), smoothstep( -0.01, 0.06, -dr.z ), aSwing.w );
  float la = length( dl ), lb = length( dr ); transformed += ( dl * la + dr * lb ) / ( la + lb + 1e-5 ); }
#endif
#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  if ( ! gl_FrontFacing ) diffuseColor.rgb *= 0.35;'); };
  mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|swing1'; }; mt.needsUpdate = true; return true;
}
/** The sporran was two squashed balls under one picture, a decal in mid-air. A pouch with a flat back lying on the cloth, a silver cantle over its mouth, three tassels on their cords and the ends of its strap going up
 *  under the jumper. m: its mesh (rigid: every point keeps the weights of the old one's first). K: pleatKilt's. Its picture is sporranPicture */
export function sporranMade(THREE, m, K) {
  const g = m.geometry; if (g.userData.made) return g.userData.made; const P = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, s = (b.max.y - b.min.y) / 0.156, cy = (b.min.y + b.max.y) / 2 - 0.022 * s, W = 0.068 * s, Hh = 0.088 * s;
  const z0 = Math.min(K.front(cy + Hh * 0.6), K.front(cy - Hh * 0.6)) - 0.003, pos = [], uv = [], tri = [], put = (x, y, z, u, v) => { pos.push(cx + x, cy + y, z0 - z); uv.push(u, v); return pos.length / 3 - 1; };
  const rim = (a) => { const c = Math.cos(a), q = Math.sin(a), e = 2 / 2.7, y = Hh * Math.sign(q) * Math.pow(Math.abs(q), e); return [W * Math.sign(c) * Math.pow(Math.abs(c), e) * (1 - 0.13 * y / Hh), y]; }, dome = (x, y) => { const r = Math.min(1, Math.hypot(x / W, y / Hh)); return 0.026 * s * Math.sqrt(Math.max(0, 1 - r * r * r * r)) + 0.004 * s; };
  const grid = (nu, nv, f, wrap) => { const at = pos.length / 3, t0 = tri.length; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) put(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at + j * (nu + 1) + i; tri.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
    /* faces to the front (-z): summed over those that look any way but edge on, front half of the piece only */
    let zm = 0; const e = pos.length / 3; for (let i = at; i < e; i++) zm += pos[i * 3 + 2] / (e - at); let o = 0; for (let t = t0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3]; if ((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 > zm + 1e-4) continue; o += (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]); } if (o > 0) for (let t = t0; t < tri.length; t += 3) { const q = tri[t + 1]; tri[t + 1] = tri[t + 2]; tri[t + 2] = q; } };
  /* the pouch: out from its middle to the rim, then straight back to the cloth */
  grid(24, 6, (u, v) => { const [x, y] = rim(u * 2 * Math.PI), r = Math.min(1, v * 1.2), q = v > 0.99 ? 0 : dome(x * r, y * r); return [x * r, y * r, q, 0.25 + 0.23 * x * r / W, 0.5 + 0.48 * y * r / Hh]; });
  /* the cantle, a band of silver round the top, its lower edge an arch */
  grid(14, 5, (u, v) => { const x0 = 2 * u - 1, yl = Hh * (0.34 + 0.2 * (1 - x0 * x0) * -1 + 0.12), yt = Hh * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x0) * 0.985, 2.7)), 1 / 2.7), y = yl + (Math.max(yl, yt) - yl) * Math.min(1, v * 1.25), x = x0 * W * 1.035 * (1 - 0.13 * y / Hh); return [x, y + (v > 0.99 ? 0.003 * s : 0), v > 0.99 ? 0 : dome(x * 0.96, y * 0.96) + (v === 0 ? 0.0005 : 0.0045) * s, 0.75 + 0.23 * x0, 0.53 + 0.44 * Math.min(1, v * 1.25)]; });
  /* turned pieces down the front of it: cord, cap and hair */
  const turn = (x, yT, yB, st, u0, u1, v0, v1) => grid(8, st.length - 1, (u, v) => { const [t, r] = st[Math.round(v * (st.length - 1))], a = u * 2 * Math.PI, y = yT + (yB - yT) * t; return [x + Math.sin(a) * r * s, y, dome(x, y) + (0.004 - Math.cos(a) * r * 0.7) * s + 0.002 * s, u0 + (u1 - u0) * u, v1 + (v0 - v1) * t]; });
  for (const [x, d] of [[-0.52, 0], [0, 0.13], [0.52, 0]]) { const X = x * W, top = Hh * (0.3 + 0.1 * Math.abs(x)); turn(X, top, -Hh * (0.12 + d), [[0, 0.0016], [1, 0.0016]], 0.53, 0.58, 0.02, 0.1); turn(X, -Hh * (0.1 + d), -Hh * (0.3 + d), [[0, 0.002], [0.25, 0.0062], [0.8, 0.0078], [1, 0.0068]], 0.55, 0.95, 0.55, 0.95); turn(X, -Hh * (0.29 + d), -Hh * (0.82 + d), [[0, 0.0066], [0.5, 0.0085], [1, 0.0098], [1.0, 0.0005]], 0.55, 0.95, 0.12, 0.46); }
  for (const e of [-1, 1]) grid(1, 3, (u, v) => { const y = Hh * 0.86 + v * 0.06 * s, x = e * (W * 0.62 + v * 0.05 * s) + (u - 0.5) * 0.009 * s, zc = K.front(cy + y); return [x, y, z0 - zc + 0.006 * s - 0.3 * x * x / 0.07 * s, 0.53 + 0.05 * u, 0.02 + 0.08 * v]; });
  /* (both ways round: the pieces are drawn on both sides, and each shows the side its normal is on) */
  const G = new THREE.BufferGeometry(), n = pos.length / 3; G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(tri); G.computeVertexNormals();
  for (const nm of ['skinIndex', 'skinWeight', '_seat']) { const A = g.attributes[nm]; if (!A) continue; const it = A.itemSize, o = nm === 'skinIndex' ? new Uint16Array(n * it) : new Float32Array(n * it); for (let i = 0; i < n; i++) for (let c = 0; c < it; c++) o[i * it + c] = A.getComponent(0, c); G.setAttribute(nm, new THREE.BufferAttribute(o, it)); }
  G.userData.made = [cx, cy, z0]; m.geometry = G; G.userData.sporUV = true; return G.userData.made;
}
