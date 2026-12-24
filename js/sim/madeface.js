// The face of a person made by tools/people_clachan.mjs. The people of people.glb have no face shapes: smile.js works a smile out of their lips and blink.js hangs lids over their
// eyes. These come with four shapes of their own - smile, mouth open, frown, lids shut, in that order - on every mesh of the face (skin, lashes, brows, mouth), so playing them is
// one list of four numbers shared by those meshes. The eyes still turn by blink.js, which only needs to find the eyeballs.
import { makeEyes } from './blink.js';

export const SMILE = 0, OPEN = 1, FROWN = 2, BLINK = 3;

/** lids: how far they hang at rest (the shape's own zero is an eye opened wide: every one of them stared); back: how far (m) the eyeball gives way under a shut lid, whose few
 *  triangles cut the corner of the round of the eye */
export const REST = { lids: 0.16, back: 0.0016 };

/** give person p's clone `obj` its face: p.face, p.lids and p.eyes with what people.js asks of them (people.js _lids, update). rig: blink.js eyeRig of the character, or null */
export function madeFace(THREE, p, obj, rig) {
  const w = [0, 0, 0, REST.lids]; let n = 0; p.face = p.lids = p.eyes = p.mouth = null;
  obj.traverse((m) => { if (m.isMesh && m.geometry.morphAttributes.position && m.morphTargetInfluences && m.morphTargetInfluences.length === 4) { m.morphTargetInfluences = w; n++; } });
  if (!n) return; if (!p.blink) p.blink = {}; if (!p.gaze) p.gaze = {};
  if (rig) p.eyes = makeEyes(THREE, obj, rig);
  const balls = []; if (p.eyes) obj.traverse((o) => { if (o.name === 'eyeball') balls.push({ o, at: o.position.clone(), out: new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion) }); });
  p.face = { morphTargetInfluences: w, userData: {} };
  p.lids = { c: 0, set(c) { this.c = c; w[BLINK] = REST.lids + (1 - REST.lids) * c; for (const b of balls) b.o.position.copy(b.at).addScaledVector(b.out, -REST.back * c); } };
}
