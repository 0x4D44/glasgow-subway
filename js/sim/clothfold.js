/* The folds of people's clothes. The garments came as smooth shells ("balloon-like shoulders and sleeves with hardly any fabric folds", "a stiff tube" - blind reviews, both): their creases were a noise
   that knew nothing of the body. Cloth creases where the body bends it: across the inside of an elbow, behind a knee and over the lap, in fans out of the armpit and the crotch, crushed above a cuff and a
   trouser's hem, slack at the waist, and hanging in flutes to the hem of a coat. All of it is worked out from where a point lies on the body in the bind pose, so it goes with the cloth and cannot swim,
   and from how far the joint beside it is bent at the moment (two bones read in the vertex shader), so an arm that lifts a phone gathers its sleeve. One height field gives the relief, the shade
   in the valleys and, for the broad folds, the shape (clBig, pushed out in the vertex shader; out only, so nothing worn under it can come through). */
const canon = (x) => x.replace(/_\d+$/, (d) => (/_0\d$/.test(d) ? d : ''));
/** a garment by its material's name: amp, the relief of its folds, m; len, from one fold to the next, m; big, how far its broad folds stand out, m; round, how soft the valleys are; gloss, the least roughness (0: matt cloth's own);
 *  fuzz, how much more light the nap takes at the outline; zone 1 a top, 2 legwear, 3 both, 4 a coat's skirt, 0 neither (its own creases only) */
export function fabricOf(n) {
  const F = (amp, len, big, round, gloss, fuzz, zone) => ({ amp, len, big, round, gloss, fuzz, zone });
  if (/shoe|boot|sneaker|flats|sock|hose|cap_|hat|belt|strap|bag|tartan|kilt|crude|under_/i.test(n)) return F(0, 0.03, 0, 0.1, 0, 1, 0);
  if (/coat_skirt/i.test(n)) return F(0.008, 0.05, 0.016, 0.08, 0, 1.3, 4);
  if (/skirt|dress/i.test(n)) return F(0.004, 0.034, 0, 0.1, 0, 1, /_dress/i.test(n) ? 1 : 0);
  if (/suit/i.test(n)) return F(0.005, 0.036, 0, 0.08, 0, 1, 3);
  if (/legging|lycra|tights/i.test(n)) return F(0.002, 0.024, 0, 0.14, 0, 1, 2);
  if (/jean|denim/i.test(n) && !/shirt|jacket/i.test(n)) return F(0.0064, 0.034, 0.003, 0.07, 0, 1, 2);
  if (/slack|chino|trouser|jogger|short(?!s?leeve|0)|pant/i.test(n) && !/shirt/i.test(n)) return F(0.0068, 0.04, 0.005, 0.06, 0, 1, 2);
  if (/gilet|puffer|quilt/i.test(n)) return F(0.004, 0.034, 0, 0.06, 0.46, 0.6, 1);
  if (/sport_top|tank|camisole|halter|crop/i.test(n)) return F(0.0028, 0.026, 0, 0.1, 0, 1, 1);
  if (/cardigan|jumper|sweat|knit|hoodie/i.test(n)) return F(0.0105, 0.042, 0.009, 0.06, 0, 1.5, 1);
  if (/coat|blazer/i.test(n)) return F(0.0115, 0.046, 0.009, 0.035, 0, 1.3, 1);
  if (/jacket/i.test(n)) return F(0.0065, 0.036, 0.006, 0.035, 0.6, 0.8, 1);
  return F(0.007, 0.034, 0.004, 0.045, 0, 1, 1);
}
const OVER = /coat|jacket|cardigan|gilet|vest|blazer/i;   // (not the staff's hi-vis: it is painted on the suit, and its triangles' edge drew a dark outline inside the vest)
/** once for each model: which two bones bend the cloth at each point (aBnd: the bone above, the bone below, how deep the point lies in the shade of the garment over it), and on each material where its person's joints are */
export function foldRig(T, root) {
  const L = []; root.traverse((m) => { const mt = m.isSkinnedMesh && m.material, g = m.geometry; if (!mt || !/^cloth_/.test(mt.name || '') || !g.attributes.skinIndex || m.userData.isLining) return; const F = fabricOf(mt.name); if (F.zone) L.push({ m, mt, g, F }); });
  const outer = L.filter((q) => OVER.test(q.mt.name)), v = new T.Vector3();
  for (const q of L) {
    const { m, mt, g, F } = q, nm = m.skeleton.bones.map((b) => canon(b.name)), ix = (b) => nm.indexOf(b), at = (b) => { const i = ix(b); return i < 0 ? null : v.clone().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()); };
    const J = ['upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l'].map(at); if (J.some((j) => !j)) continue; const side = Math.sign(J[0].x) || 1; for (const j of J) j.x = Math.abs(j.x);
    const P = g.attributes.position; let lo = 9; for (let i = 0; i < P.count; i++) lo = Math.min(lo, P.getY(i));
    if (!mt._clRig) mt._clRig = { J, F, lo, big: outer.length && !outer.includes(q) && F.zone === 1 ? 0 : F.big };
    if (g.attributes.aBnd) continue;
    const B = new Float32Array(P.count * 3), b = {}; for (const s of ['l', 'r']) for (const k of ['clavicle', 'upperarm', 'lowerarm', 'thigh', 'calf']) b[k + s] = Math.max(0, ix(k + '_' + s)); const sp = Math.max(0, ix('spine_03')), pe = Math.max(0, ix('pelvis'));
    const seg = (x, y, z, a, c) => { const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz))); return [Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t), t]; };
    for (let i = 0; i < P.count; i++) { const X = P.getX(i), x = Math.abs(X), y = P.getY(i), z = P.getZ(i), s = X * side >= 0 ? 'l' : 'r'; let u, w;
      if (y > J[3].y + 0.17) { const e = seg(x, y, z, J[0], J[1]), f = seg(x, y, z, J[1], J[2]); if (f[0] < e[0] || e[1] > 0.5) { u = b['upperarm' + s]; w = b['lowerarm' + s]; } else { u = sp; w = b['upperarm' + s]; } }
      else if (F.zone !== 2 && Math.min(seg(x, y, z, J[1], J[2])[0]) < 0.12) { u = b['upperarm' + s]; w = b['lowerarm' + s]; }
      else if (y > (J[3].y + J[4].y) / 2) { u = pe; w = b['thigh' + s]; } else { u = b['thigh' + s]; w = b['calf' + s]; }
      B[i * 3] = u; B[i * 3 + 1] = w; }
    /* where one garment goes in under another it lies in its shade: its points within 4 cm of the other's open edge, less the farther */
    const over = F.zone === 2 ? L.filter((o) => o.F.zone === 1) : outer.includes(q) ? [] : outer;
    for (const o of over) { const e = rim(o.g); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let d = 0.0016; for (let k = 0; k < e.length; k += 3) { const dy = e[k + 1] - y; if (dy > 0.04 || dy < -0.04) continue; const dx = e[k] - x, dz = e[k + 2] - z, r = dx * dx + dy * dy + dz * dz; if (r < d) d = r; } if (d < 0.0016) B[i * 3 + 2] = Math.max(B[i * 3 + 2], 1 - Math.sqrt(d) / 0.04); } }
    g.setAttribute('aBnd', new T.BufferAttribute(B, 3));
  }
}
/** the points along a garment's open edges, by place (a seam in the picture is no edge) */
function rim(g) {
  if (g.userData.clRim) return g.userData.clRim; const P = g.attributes.position, I = g.index, id = new Map(), key = new Int32Array(P.count), E = new Map(), out = [], seen = new Set();
  for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 4000) + ',' + Math.round(P.getY(i) * 4000) + ',' + Math.round(P.getZ(i) * 4000); if (!id.has(k)) id.set(k, i); key[i] = id.get(k); }
  if (I) for (let t = 0; t < I.count; t += 3) for (let k = 0; k < 3; k++) { const a = key[I.getX(t + k)], b = key[I.getX(t + (k + 1) % 3)]; if (a === b) continue; const e = a < b ? a * 1e5 + b : b * 1e5 + a; E.set(e, (E.get(e) || 0) + 1); }
  for (const [e, n] of E) if (n === 1) for (const i of [Math.floor(e / 1e5), e % 1e5]) if (!seen.has(i)) { seen.add(i); out.push(P.getX(i), P.getY(i), P.getZ(i)); }
  Object.defineProperty(g.userData, 'clRim', { value: out, enumerable: false }); return out;
}
/** the uniforms of a garment's folds: uClJ, its person's left joints with x positive (shoulder, elbow, wrist, hip, knee, ankle); uClF, amp, len, big, round; uClG, zone, the hem's height */
export function foldUniforms(T, mt) {
  const R = mt._clRig, F = R ? R.F : { amp: 0, len: 0.03, round: 0.1, zone: 0 }; const top = F.zone === 1 || F.zone === 3, ka = top ? 0.35 : 1, kb = top ? 0.6 : 1;   /* (at full height the folds of a coat or a jumper caught the lamps along their backs in broad pale smears, over scarf and coat alike: "smeared white fold highlights", reviews r160 and r161, both) */
  return { uClJ: { value: R ? R.J : Array.from({ length: 6 }, () => new T.Vector3()) }, uClF: { value: new T.Vector4(F.amp * ka, F.len, R ? R.big * kb : 0, F.round) }, uClG: { value: new T.Vector2(R ? F.zone : 0, R ? R.lo : 0) } };
}
/* both shaders: noise (the fragment shader brings its own clH, clN) and the broad folds, 0 - 1 */
export const FOLD_NOISE = `float clH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float clN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( clH( i ), clH( i + vec3( 1, 0, 0 ) ), f.x ), mix( clH( i + vec3( 0, 1, 0 ) ), clH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( clH( i + vec3( 0, 0, 1 ) ), clH( i + vec3( 1, 0, 1 ) ), f.x ), mix( clH( i + vec3( 0, 1, 1 ) ), clH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
export const FOLD_BOTH = `
uniform vec3 uClJ[ 6 ]; uniform vec4 uClF; uniform vec2 uClG;
/* one fold to a unit: a ridge, steeper on one side, between two narrow valleys, each its own height (they meet at nothing, so the heights may differ) and most of them slight: folds all of a size read as ripples in sand */
float clW( float u ) { float a = fract( sin( floor( u ) * 12.9898 + 4.1 ) * 43758.5453 ), f = fract( u ); f = a > 0.5 ? f : 1.0 - f; f = pow( f, 1.5 ); a = fract( a * 7.13 ); float s = sin( 3.14159265 * f ), r = uClF.w; return ( sqrt( s * s + r ) - sqrt( r ) ) / ( sqrt( 1.0 + r ) - sqrt( r ) ) * ( 0.12 + 0.88 * a * a ); }
vec2 clSeg( vec3 p, vec3 a, vec3 b ) { vec3 d = b - a; float t = clamp( dot( p - a, d ) / dot( d, d ), 0.0, 1.0 ); return vec2( length( p - a - d * t ), t ); }
/* the broad folds: a sleeve's slack hanging round the arm in long slanting swags, and the flutes a coat falls in */
float clBig( vec3 p0 ) {
  if ( uClF.z <= 0.0 ) return 0.0; vec3 p = vec3( abs( p0.x ), p0.yz ); float w = clN( p0 * 7.0 + 3.0 ) - 0.5;
  if ( uClG.x > 3.5 ) { float a = atan( p0.x, p0.z - uClJ[ 0 ].z + 0.03 ); return clW( a * 2.2282 + 1.1 * w ) * smoothstep( uClJ[ 3 ].y + 0.08, uClG.y, p.y ); }
  if ( uClG.x > 1.5 ) { vec2 k = clSeg( p, uClJ[ 4 ], uClJ[ 5 ] ); return clW( p.y / 0.085 + 1.2 * w + 2.0 * p.z ) * smoothstep( uClJ[ 4 ].y + 0.05, uClJ[ 5 ].y + 0.12, p.y ) * 0.8; }
  vec2 u = clSeg( p, uClJ[ 0 ], uClJ[ 1 ] ), l = clSeg( p, uClJ[ 1 ], uClJ[ 2 ] ); vec3 sw = uClJ[ 2 ] - uClJ[ 0 ]; float arm = 1.0 - smoothstep( 0.1, 0.135, min( u.x, l.x ) ), t = dot( p - uClJ[ 0 ], sw ) / dot( sw, sw );
  return arm * clW( t * 4.4 + 5.0 * ( p.z - uClJ[ 0 ].z ) + 1.3 * w ) * smoothstep( 0.02, 0.25, t ) * ( 1.0 - smoothstep( 0.8, 0.93, t ) );
}`;
export const FOLD_VERT_PARS = `attribute vec3 aBnd; varying vec3 vClFx; varying float vClAo;\n` + FOLD_NOISE + FOLD_BOTH;
/* after skinbase_vertex: how the bone below has swung against the one above since the bind pose, as a vector on the body (0 when it has not; its length twice the sine of half the angle) */
export const FOLD_VERT = `
vClFx = vec3( 0.0 ); vClAo = aBnd.z;
#ifdef USE_SKINNING
if ( uClG.x > 0.0 && aBnd.x != aBnd.y ) { vec3 sd = vec3( position.x < 0.0 ? -1.0 : 1.0, 1.0, 1.0 ), pa = position * sd; vec3 ax = pa.y > uClJ[ 3 ].y + 0.17 || ( uClG.x < 1.5 && clSeg( pa, uClJ[ 1 ], uClJ[ 2 ] ).x < 0.12 ) ? ( clSeg( pa, uClJ[ 0 ], uClJ[ 1 ] ).y > 0.5 || clSeg( pa, uClJ[ 1 ], uClJ[ 2 ] ).x < clSeg( pa, uClJ[ 0 ], uClJ[ 1 ] ).x ? uClJ[ 2 ] - uClJ[ 1 ] : uClJ[ 1 ] - uClJ[ 0 ] ) : pa.y > 0.5 * ( uClJ[ 3 ].y + uClJ[ 4 ].y ) ? uClJ[ 4 ] - uClJ[ 3 ] : uClJ[ 5 ] - uClJ[ 4 ];
  ax = normalize( ax ) * sd; vClFx = ( transpose( mat3( getBoneMatrix( aBnd.x ) ) ) * ( mat3( getBoneMatrix( aBnd.y ) ) * ax ) - ax ) * sd; }
#endif`;
export const FOLD_FRAG_PARS = `varying vec3 vClFx; varying float vClAo;` + FOLD_BOTH + `
/* the creases at a joint J on a limb running along ax: close together on the side it closes (inn), fanning out and dying away round to the other, deeper the more it is bent */
float clJoint( vec3 p, vec3 J, vec3 ax, vec3 inn, float b, float len, float wide, float wn, float slant ) {
  vec3 d = p - J; float s = dot( d, ax ), g = exp( - s * s / ( wide * wide ) ), o = 0.5 - 0.5 * dot( normalize( d - s * ax + 1e-5 ), inn );
  return clW( s / ( len * ( 0.7 + 1.2 * o ) ) + 1.7 * wn + 0.35 + 9.0 * ( slant - 0.35 ) * dot( d, cross( ax, inn ) ) ) * g * ( 0.1 + 0.9 * smoothstep( 0.9, 0.25, o ) ) * min( 1.3, 0.25 + 1.1 * b ); }
/* all the folds that lie at p (bind pose), 0 - 1 and a little over */
float clCloth( vec3 p0, vec3 fx ) {
  float L = uClF.y, z = uClG.x; if ( z < 0.5 ) return 0.0; vec3 p = vec3( abs( p0.x ), p0.yz ); float sd = p0.x < 0.0 ? 17.0 : 0.0, bk = 9.0 * ( p0.z - uClJ[ 0 ].z ), sm = 2.0 * smoothstep( -0.07, 0.07, p0.x ), sl = p0.x < 0.0 ? -0.6 : 1.3;   /* (the two sides never fold alike) */
  /* (wander: slow; and where there are folds at all: cloth lies smooth between) */
  float wn = clN( p0 * 6.5 + 1.7 ) - 0.5 + 0.22 * ( clN( p0 * 17.0 + 5.1 ) - 0.5 ), v = smoothstep( 0.3, 0.72, clN( p0 * 5.5 + 9.0 ) ), v2 = smoothstep( 0.3, 0.7, clN( p0 * 4.5 + 31.0 ) ), h = 0.0, b = min( 1.0, length( fx ) );
  if ( z < 1.5 || z > 2.5 && z < 3.5 ) {
    vec2 u = clSeg( p, uClJ[ 0 ], uClJ[ 1 ] ), l = clSeg( p, uClJ[ 1 ], uClJ[ 2 ] ); float arm = 1.0 - smoothstep( 0.095, 0.13, min( u.x, l.x ) ), tr = 1.0 - arm;
    if ( arm > 0.0 ) { vec3 ua = normalize( uClJ[ 1 ] - uClJ[ 0 ] ), la = normalize( uClJ[ 2 ] - uClJ[ 1 ] );
      h += arm * clJoint( p, uClJ[ 1 ], normalize( ua + la ), vec3( 0.0, 0.1, -0.995 ), 0.3 + length( fx ) * smoothstep( 0.6, 0.95, u.y ), L, 0.1, wn, sl );
      /* the slack let down from the shoulder, slanting round the arm; and the end of the sleeve, crushed against the hand */
      float a = dot( p - uClJ[ 0 ], ua ); h += arm * ( 0.25 + 0.75 * v ) * clW( a / ( L * 2.1 ) + 8.0 * ( p.z - uClJ[ 0 ].z ) + 1.6 * wn + sd ) * smoothstep( 0.03, 0.1, a ) * ( 1.0 - smoothstep( 0.17, 0.27, a ) );
      float c = dot( p - uClJ[ 2 ], la ); h += arm * ( 0.3 + 0.7 * v2 ) * clW( c / L + 2.0 * wn + 5.0 * p.z + sd ) * smoothstep( -0.19, -0.08, c ) * ( 1.0 - smoothstep( -0.045, -0.015, c ) ); }
    /* the pull from the armpit over the chest and the shoulder blade: a few long folds, nothing at the point they come from */
    { vec2 q = p.xy - uClJ[ 0 ].xy - vec2( 0.03, -0.1 ); float r = length( q ); h += clW( atan( q.y, - q.x ) * 2.3 + 0.9 * wn + 0.3 + sm + bk ) * smoothstep( 0.05, 0.1, r ) * ( 1.0 - smoothstep( 0.12, 0.24, r ) ) * ( 0.75 + 0.5 * b ) * smoothstep( 0.02, -0.03, q.x ); }
    /* the slack of the body: long folds slanting in from the sides to the waist, crushed level when the person sits; and it hangs in flutes to the hem */
    { float wy = mix( uClJ[ 3 ].y, uClJ[ 0 ].y, 0.3 ), y = ( p.y - wy ) / 0.15, lap = b * ( 1.0 - smoothstep( uClJ[ 3 ].y + 0.02, uClJ[ 3 ].y + 0.15, p.y ) );
      h += tr * ( v * ( 0.3 + 0.7 * smoothstep( 0.02, 0.12, p.x ) ) + 0.6 * lap ) * clW( ( p.y + 0.55 * p.x ) / ( L * 1.7 ) + 1.5 * wn + sm + bk ) * exp( - y * y );
      h += tr * 0.75 * v2 * clW( atan( p0.x, p0.z - uClJ[ 0 ].z + 0.03 ) * 2.2282 + 1.3 * wn ) * ( 1.0 - smoothstep( uClG.y + 0.05, uClG.y + 0.3, p.y ) ) * smoothstep( uClJ[ 0 ].y - 0.15, uClJ[ 0 ].y - 0.3, uClG.y ); }
    h *= 1.0 - smoothstep( uClJ[ 0 ].y + 0.05, uClJ[ 0 ].y + 0.09, p.y );
    if ( z > 2.5 ) h *= smoothstep( uClJ[ 3 ].y - 0.02, uClJ[ 3 ].y + 0.06, p.y );
  }
  if ( z > 1.5 && z < 3.5 ) {
    vec3 ta = normalize( uClJ[ 4 ] - uClJ[ 3 ] ), ca = normalize( uClJ[ 5 ] - uClJ[ 4 ] ); float k = 0.0, my = 0.5 * ( uClJ[ 3 ].y + uClJ[ 4 ].y ), up = smoothstep( my - 0.05, my + 0.05, p.y );
    k += clJoint( p, uClJ[ 4 ], normalize( ta + ca ), vec3( 0.0, 0.0, 1.0 ), 0.35 + length( fx ) * ( 1.0 - up ), L * 1.1, 0.12, wn, sl );
    k += clJoint( p, uClJ[ 3 ] - vec3( 0.0, 0.03, 0.0 ), ta, vec3( 0.0, 0.0, -1.0 ), 0.05 + length( fx ) * up, L * 1.3, 0.1, wn, sl );
    { vec2 q = vec2( p.x + 0.02, p.y - uClJ[ 3 ].y + 0.07 ); float r = length( q ); k += ( 0.3 + 0.7 * v ) * clW( atan( q.y, q.x ) * 2.4 + 0.9 * wn + sm + bk ) * smoothstep( 0.03, 0.08, r ) * ( 1.0 - smoothstep( 0.1, 0.22, r ) ); }
    { float c = p.y - uClJ[ 5 ].y; k += ( 0.3 + 0.7 * v ) * clW( c / ( L * 1.15 ) + 2.2 * wn + 6.0 * p.z + sd ) * ( 1.0 - smoothstep( 0.04, 0.24, c ) ); }
    k += 0.35 * v2 * clW( dot( p - uClJ[ 3 ], ta ) / ( L * 2.6 ) + 8.0 * p.z + 1.8 * wn + sd );
    h += z > 2.5 ? k * ( 1.0 - smoothstep( uClJ[ 3 ].y - 0.02, uClJ[ 3 ].y + 0.06, p.y ) ) : k;
  }
  return min( h, 1.35 );
}`;

/** two of the made people wore shells well clear of the body: winston's sleeves stood 8 - 11 cm out from the bone ("balloon-like shoulders and sleeves"), and isla's gilet widened from the chest to a bell at
 *  the hem ("a stiff, balloon-like shell"). What a sleeve stands out past the arm is cut by 40 %; the gilet is taken in at the waist. Bind pose, once a mesh, near and far alike */
export function slimMade(T, id, root) {
  if (id !== 'winston' && id !== 'isla') return; root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.material || !/^cloth_(cardigan|gilet)/.test(m.material.name || '') || m.geometry.userData.slimmed) return; const g = m.geometry, P = g.attributes.position, v = new T.Vector3(), d = new T.Vector3(); g.userData.slimmed = true;
    const nm = m.skeleton.bones.map((b) => canon(b.name)), at = (b) => new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[Math.max(0, nm.indexOf(b))].clone().invert()), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    if (id === 'winston') for (const s of ['l', 'r']) { const S = at('upperarm_' + s), E = at('lowerarm_' + s), W = at('hand_' + s), up = E.clone().sub(S), lo = W.clone().sub(E), U = up.length(), L = lo.length(); up.divideScalar(U); lo.divideScalar(L);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.x * S.x < 0) continue; const a = d.copy(v).sub(S).dot(up), b = d.copy(v).sub(E).dot(lo), q = a < U && (b < 0 || a < U * 0.8) ? S.clone().addScaledVector(up, a) : E.clone().addScaledVector(lo, Math.max(0, b)); d.copy(v).sub(q); const r = d.length();
        if (a < 0 || r > 0.14 || r < 0.046) continue; const k = 0.4 * ss(0.02, 0.16, a) * (1 - ss(0.95 * L, 1.02 * L, b)) * (1 - ss(0.115, 0.14, r)) * (1 - 0.046 / r); P.setXYZ(i, v.x - d.x * k, v.y - d.y * k, v.z - d.z * k); } }
    else { const h = at('thigh_l').y, c = at('pelvis'); for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 0.1 * Math.exp(-(((y - h - 0.17) / 0.11) ** 2)) + 0.055 * (1 - ss(h, h + 0.2, y)); if (k < 1e-3) continue; P.setX(i, P.getX(i) * (1 - k)); P.setZ(i, c.z + (P.getZ(i) - c.z) * (1 - 0.6 * k)); } }
    P.needsUpdate = true; if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true; });
}

/** The stitching of isla's gilet, read off its picture (1024 to its width): at each place across it, the lines from the hem up. The front, the back */
const QUILT = [[[8, 466, 415, 365, 313], [40, 467, 417, 368, 317, 267, 218], [80, 469, 422, 374, 324, 274, 227, 185], [120, 474, 428, 380, 331, 282, 239, 197], [160, 479, 432, 383, 335, 290, 249, 210, 153, 103], [200, 480, 434, 384, 337, 293, 252, 208, 143, 91], [245, 480, 434, 384, 337, 293, 252, 207, 139, 87], [281, 480, 434, 384, 337, 293, 252, 207, 139, 87], [320, 480, 434, 384, 337, 293, 252, 208, 142, 91], [360, 479, 433, 383, 335, 291, 250, 211, 152, 101], [400, 474, 428, 381, 331, 283, 240, 199], [440, 470, 422, 375, 325, 274, 228, 185], [480, 467, 418, 369, 318, 268, 219], [512, 466, 415, 365, 314, 261]],
  [[535, 448], [560, 453, 401, 350], [600, 460, 408, 358, 309, 261, 215], [640, 465, 415, 366, 317, 268, 223, 185], [680, 467, 420, 374, 325, 276, 232, 188, 147, 103, 52], [720, 466, 422, 380, 330, 280, 237, 191, 141, 96, 41], [770, 466, 426, 384, 334, 283, 239, 191, 139, 91, 35], [820, 466, 422, 381, 331, 280, 238, 191, 140, 95, 40], [860, 468, 420, 375, 326, 276, 233, 188, 146, 103, 52], [900, 465, 416, 367, 318, 269, 224, 185], [940, 461, 409, 359, 310, 262, 216], [980, 453, 402, 352], [1005, 449]]];
/** Isla's gilet was quilted in paint only: "a smooth tube with quilting painted on, no puffed silhouette" (every round to r162). Its triangles are split in four and the cloth between two lines of
 *  stitching stands out from them, h metres at the middle; nothing at the zip, the hem and the armholes. split: bodyfit.js roundOnce. Bind pose, once, the near model only. Returns the points moved */
export function puffGilet(T, root, split, h = 0.011) {
  let moved = 0; root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.material || !/^cloth_gilet_vest_isla/.test(m.material.name || '') || m.geometry.userData.puffed) return; const g = m.geometry; g.userData.puffed = true; split(T, g, -1);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, ix = g.index.array, id = new Int32Array(n), at = new Map(), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 2e4) + ',' + Math.round(P.getY(i) * 2e4) + ',' + Math.round(P.getZ(i) * 2e4); if (!at.has(k)) at.set(k, i); id[i] = at.get(k); }
    const E = new Map(), rim = new Uint8Array(n); for (let t = 0; t < ix.length; t += 3) for (let c = 0; c < 3; c++) { const a = id[ix[t + c]], b = id[ix[t + (c + 1) % 3]], k = a < b ? a * 1e6 + b : b * 1e6 + a; E.set(k, (E.get(k) || 0) + 1); }
    for (const [k, c] of E) if (c === 1) { rim[Math.floor(k / 1e6)] = 1; rim[k % 1e6] = 1; }
    const puff = (x, y) => { const L = QUILT[x < 520 ? 0 : 1]; let j = 0; while (j + 2 < L.length && L[j + 1][0] < x) j++; const A = L[j], B = L[j + 1], f = Math.min(1, Math.max(0, (x - A[0]) / (B[0] - A[0]))), K = Math.max(A.length, B.length);
      const line = (k) => (k >= A.length ? B[k] : k >= B.length ? A[k] : A[k] + (B[k] - A[k]) * f); let lo = line(1) + 43; if (y >= lo) return 0;
      for (let k = 1; k <= K; k++) { const up = k < K ? line(k) : lo - 46; if (y >= up) { const t = (lo - y) / (lo - up); return Math.pow(4 * t * (1 - t), 0.6) * (x < 520 ? ss(3, 24, Math.abs(x - 263)) : 1); } lo = up; } return 0; };
    const R = [], near = new Float32Array(n); for (let i = 0; i < n; i++) if (rim[i] && id[i] === i) R.push(P.getX(i), P.getY(i), P.getZ(i));   /* (flat under the binding, or the armhole's edge went up and down with the padding) */
    for (let i = 0; i < n; i++) if (id[i] === i) { let b = 1; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); for (let k = 0; k < R.length; k += 3) { const dx = R[k] - x, dy = R[k + 1] - y, dz = R[k + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < b) b = d2; } near[i] = ss(0.012, 0.036, Math.sqrt(b)); }
    const H = new Float32Array(n), C = new Uint16Array(n), M = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = id[i]; H[q] += near[q] * puff(U.getX(i) * 1024, U.getY(i) * 1024); C[q]++; M[q * 3] += N.getX(i); M[q * 3 + 1] += N.getY(i); M[q * 3 + 2] += N.getZ(i); }
    for (let i = 0; i < n; i++) { const q = id[i], d = h * H[q] / C[q]; if (d < 1e-5) continue; const l = Math.hypot(M[q * 3], M[q * 3 + 1], M[q * 3 + 2]) || 1; P.setXYZ(i, P.getX(i) + M[q * 3] / l * d, P.getY(i) + M[q * 3 + 1] / l * d, P.getZ(i) + M[q * 3 + 2] / l * d); moved++; }
    P.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); }); return moved;
}
