// The strip lights a station's people and trains reflect. The halls light them with a hemisphere (hall.js hallProbe), which has no highlight in it, so skin, hair, paint and
// black enamel under rows of tubes had no sheen at all: "waxy", "plastic", "flat white slab". The halls' own walls reflect the tubes at their real places instead (hall.js GLAZE).

/** the way the hall runs (world x and z); index.js sets it with the hall's light (_hallProbe) */
export const AXIS = { value: null };
/** gain: a tube against the hall's mean light; base: the rest of the room; skin, cloth: how much of it each takes */
export const LAMPS = { gain: 5.5, skin: 1, cloth: 0.7, base: 0.45 };
const f3 = (x) => x.toFixed(4);

/** GLSL: float lampSky(vec3 r, float rough), the light from direction r (world) blurred by roughness, against the light falling on the surface: two rows of tubes either side of the zenith in a dim room */
export const lampGLSL = () => `uniform vec2 uAxis;
float lampSky( vec3 r, float rough ) { float w = mix( 0.1, 0.75, rough ), s = ( r.x * uAxis.y - r.z * uAxis.x ) / max( r.y, 0.08 ), a = ( abs( s ) - 0.55 ) / w, up = smoothstep( 0.0, 0.35, r.y );
  return ${f3(LAMPS.base)} * ( 0.4 + 0.8 * max( r.y, 0.0 ) ) + ${f3(LAMPS.gain)} * 0.16 / ( 0.1 + w ) * exp( - a * a ) * up; }`;

/** paint, enamel and black glass on the train: the tubes as long highlights down its curves, sharp by `rough`, `k` times as strong as on skin; and no paint blacker than 2 % */
export function lampGloss(THREE, mt, rough, k) {
  if (!mt || mt._lampHook) return; mt._lampHook = true; if (!AXIS.value) AXIS.value = new THREE.Vector2(0, 1);   /* (a property, not userData: a clone loses the hook with it) */
  const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey;
  mt.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r); if (sh.fragmentShader.indexOf('lampSky') >= 0) return; sh.uniforms.uAxis = AXIS;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + lampGLSL())
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ndiffuseColor.rgb = 0.02 + 0.98 * diffuseColor.rgb;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular ) && defined( RE_IndirectDiffuse )
radiance += irradiance * RECIPROCAL_PI * ${f3(k)} * lampSky( inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ), ${f3(rough)} );
#endif`); };
  mt.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|lamp1:' + rough + ':' + k; }; mt.needsUpdate = true;
}
