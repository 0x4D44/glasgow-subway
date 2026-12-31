// Street dressing for the city chunks around a station entrance (graphics review r0, E9 scored 2: "placeholder dark
// walls, olive ground, no props, no shadows"). The chunks are Blender-built OSM masses (data/city): the 'plain' walls
// (sheds and unclassified buildings) carry a 0..1 UV per wall and no texture, and the terrain is vertex colour only.
// Here, at load: plain walls get world-metric UVs and a rendered facade with windows, lifted out of the dark tint;
// the ground near the entrance gets a paving texture; lamp posts, bins and bollards go round the entrance; and the
// sun casts shadows from the buildings nearest the camera.
import { mulberry32 } from './util.js';
import { canvasTex } from './gfx.js';
import { cityBus, carDriver } from './bus.js';
import { cafeTerrace, fruitStall, placeOn } from './terrace.js';
import { gridCaster } from './raygrid.js';

const COURSE = 0.3;   // m, a course of the ashlar (stoneGLSL), from y = 0.3
const FLOOR = 3.4;   // m, one storey of the facade texture (the city build's levels x 3.4 m)
export const PAVE_M = 1.2;   /* (1.2 from 1.8: flags of 0.3 m - at 0.45 m every reviewer from r4 to r11 still called the paving oversized) */  // m per repeat of the paving texture (4 courses of 0.45 m flags: at 0.6 m the reviewers read them as oversized - graphics review r4)
let _pav = null, _pavT = null;
/* the one paving texture (forecourt, ground, the entrance model's own square), so they meet without a seam */
function paving(THREE, rng) { if (!_pav || _pavT !== THREE) { _pav = pavingTex(THREE, rng); _pavT = THREE; } return _pav; }

/* the ashlar's block layout, shared by the colour and relief maps so their joints coincide: blocks of 0.6 - 1.0 m (45 - 75 px of the 6.8 m tile),
   the joints of each course offset from the last. A fixed hash per course, not the tile's rng, so both maps draw the same blocks. Returns [x, width] pairs */
function ashlarRow(r, w) {
  let h = Math.imul(r + 101, 2654435761) >>> 0; const rnd = () => ((h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
  const out = []; let x = -((r % 2) ? 30 : 0) - rnd() * 20; while (x < w) { const bw = 45 + rnd() * 30; out.push([x, bw]); x += bw; } return out;
}
function facadeTex(THREE, rng) {   /* (for the walls past facadeTrim's reach; the near ones are laid in the shader, stoneGLSL) */
  // 2 bays x 2 storeys of a Glasgow ashlar sandstone tenement front (6.8 m square): coursed blocks, a string course,
  // moulded architraves, deep reveals and sash windows that reflect the sky, each with its own blind or curtains.
  return canvasTex(THREE, 512, 512, (g, w, h) => {
    g.fillStyle = '#a3927a'; g.fillRect(0, 0, w, h);   /* (the mortar: at the stone's own tone the joints vanished and the courses read as planks - blind review r236) */
    const course = 512 / 20;                                     // ~0.34 m courses
    for (let r = 0; r < 20; r++) for (const [x, bw] of ashlarRow(r, w)) {   // blocks: each its own tone, joints offset course to course
      const v = rng() * 26 - 13;
      g.fillStyle = `rgb(${205 + v | 0},${191 + v | 0},${168 + v * 0.8 | 0})`; g.fillRect(x + 1, r * course + 1, bw - 2, course - 2);
      g.fillStyle = 'rgba(255,250,236,0.10)'; g.fillRect(x + 1, r * course + 1, bw - 2, 1); g.fillStyle = 'rgba(60,48,34,0.10)'; g.fillRect(x + 1, r * course + course - 2, bw - 2, 1);   /* (each block's arris: lit along the top, shaded along the foot) */
    }
    for (let i = 0; i < 9000; i++) { const v = 120 + rng() * 110 | 0; g.fillStyle = `rgba(${v},${v - 10},${v - 24},0.12)`; g.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 2); }
    for (let i = 0; i < 14; i++) {                               // soot and weathering streaks running down from ledges
      const x = rng() * w, y = rng() * h * 0.6, ww = 6 + rng() * 24, hh = 60 + rng() * 160; const gr = g.createLinearGradient(0, y, 0, y + hh);
      gr.addColorStop(0, 'rgba(60,50,40,0.16)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(x, y, ww, hh);
    }
    const kinds = [0, 1, 2, 3].sort(() => rng() - 0.5);
    for (let fy = 0; fy < 2; fy++) {
      const y0 = fy * 256;
      g.fillStyle = '#b9a78c'; g.fillRect(0, y0 + 236, w, 12);   // string course
      g.fillStyle = 'rgba(255,248,232,0.45)'; g.fillRect(0, y0 + 236, w, 2);
      g.fillStyle = 'rgba(50,40,30,0.35)'; g.fillRect(0, y0 + 248, w, 5);
      for (let bx = 0; bx < 2; bx++) {
        const x0 = bx * 256 + 70, x1 = bx * 256 + 186, wy0 = y0 + 46, wy1 = y0 + 200, kind = kinds[fy * 2 + bx];
        g.fillStyle = '#ddd0b8'; g.fillRect(x0 - 14, wy0 - 14, x1 - x0 + 28, wy1 - wy0 + 22);   // moulded architrave
        g.fillStyle = 'rgba(70,58,44,0.35)'; g.fillRect(x0 - 14, wy0 - 14, x1 - x0 + 28, 3);
        g.fillStyle = '#7a6a56'; g.fillRect(x0 - 6, wy0 - 6, x1 - x0 + 12, wy1 - wy0 + 6);        // reveal (in shadow)
        // glass: the sky above reflected at the top, the street's dark at the bottom
        const gr = g.createLinearGradient(0, wy0, 0, wy1); gr.addColorStop(0, '#9fb4c8'); gr.addColorStop(0.45, '#5c6e80'); gr.addColorStop(1, '#2e3640'); g.fillStyle = gr; g.fillRect(x0, wy0, x1 - x0, wy1 - wy0);
        if (kind === 1) { g.fillStyle = '#e8e0cf'; g.fillRect(x0, wy0, x1 - x0, (wy1 - wy0) * 0.42); g.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 10; k++) g.fillRect(x0, wy0 + k * 6.4, x1 - x0, 1); }   // roller blind
        if (kind === 2) { g.fillStyle = '#8c3c34'; g.fillRect(x0, wy0, 20, wy1 - wy0); g.fillRect(x1 - 20, wy0, 20, wy1 - wy0); }       // curtains
        if (kind === 3) { g.fillStyle = 'rgba(240,236,226,0.55)'; g.fillRect(x0, wy0 + (wy1 - wy0) * 0.5, x1 - x0, (wy1 - wy0) * 0.5); }   // net curtain, lower sash
        const sh = g.createLinearGradient(x0, 0, x1, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.3, 'rgba(255,255,255,0.10)'); sh.addColorStop(0.36, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(x0, wy0, x1 - x0, wy1 - wy0);   // sheen
        g.fillStyle = '#efe9dc'; const mx = (x0 + x1) / 2, my = (wy0 + wy1) / 2;                // sashes: frame, meeting rail, glazing bars
        g.fillRect(x0, wy0, x1 - x0, 5); g.fillRect(x0, wy1 - 5, x1 - x0, 5); g.fillRect(x0, wy0, 5, wy1 - wy0); g.fillRect(x1 - 5, wy0, 5, wy1 - wy0);
        g.fillRect(x0, my - 4, x1 - x0, 8); g.fillRect(mx - 2, wy0, 4, wy1 - wy0);
        g.fillStyle = '#c7b89e'; g.fillRect(x0 - 18, wy1, x1 - x0 + 36, 9);                    // sill
        g.fillStyle = 'rgba(40,30,20,0.25)'; g.fillRect(x0 - 18, wy1 + 9, x1 - x0 + 36, 4);
        const st = g.createLinearGradient(0, wy1 + 13, 0, wy1 + 40); st.addColorStop(0, 'rgba(60,48,36,0.22)'); st.addColorStop(1, 'rgba(60,48,36,0)'); g.fillStyle = st; g.fillRect(x0 - 10, wy1 + 13, x1 - x0 + 20, 27);
      }
    }
  }, { repeat: true, aniso: 8 });
}

function pavingTex(THREE, rng) {
  // 600 mm Caithness-style flags in courses, worn and stained
  return canvasTex(THREE, 512, 512, (g, w, h) => {
    g.fillStyle = '#6e6c68'; g.fillRect(0, 0, w, h);
    const s = 128;
    for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) {
      const x = c * s + (r % 2 ? s / 2 : 0), y = r * s, v = 150 + (rng() * 26 | 0);
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(x + 2, y + 2, s - 4, s - 4);
    }
    for (let i = 0; i < 5000; i++) { const v = 60 + rng() * 120 | 0; g.fillStyle = `rgba(${v},${v},${v},0.16)`; g.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2); }
    for (let i = 0; i < 26; i++) {   // stains, gum
      const x = rng() * w, y = rng() * h, r = 6 + rng() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(40,36,32,0.10)'); gr.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.fillStyle = 'rgba(30,30,30,0.35)'; for (let i = 0; i < 24; i++) g.fillRect(rng() * w, rng() * h, 2, 2);
  }, { repeat: true, aniso: 8 });
}

/* the flags repeat every PAVE_M; over the square that read as one grey tile stamped out (graphics review r104:
 * "paving repetition"), so each flag gets its own tone from its world cell, with broad worn and damp patches over them */
export function pavingWear(mt) {
  if (!mt || mt.userData.wear) return; mt.userData.wear = true;
  mt.onBeforeCompile = (sh) => {
    sh.uniforms.uPvC = { value: new Float32Array(UV_C || [1e6, 1e6]) }; sh.uniforms.uPvO = { value: new Float32Array(UV_O ? [UV_O.x, UV_O.z] : [0, 0]) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPW; uniform vec2 uPvO, uPvC;
float pH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float pN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pH(i), pH(i + vec2(1, 0)), f.x), mix(pH(i + vec2(0, 1)), pH(i + vec2(1, 1)), f.x), f.y); }
float pDamp;`)
      .replace('#include <map_fragment>', `diffuseColor *= texture2D(map, (vPW.xz - uPvO) / ${PAVE_M.toFixed(3)});   /* (by world position, as the tones below: by each mesh's own UVs one of them lay half a course out, tones cut across its flags and ended in a hard diagonal - blind A/B reviews s3, both) */
{ vec2 q = vPW.xz / ${(PAVE_M / 4).toFixed(3)}; q.x += 0.5 * mod(floor(q.y) + 1.0, 2.0); vec2 cell = floor(q);   /* (the texture's top row is its last in v: offset on the other rows, every tone ran over two half flags) */
  float ft = pH(cell + 7.3), n = pN(vPW.xz * 0.18) * 0.6 + pN(vPW.xz * 0.9) * 0.4;
  pDamp = smoothstep(0.5, 0.7, pN(vPW.xz * 0.16 + 3.7)) * (0.6 + 0.4 * pN(vPW.xz * 1.7));
  float g = (0.8 + 0.34 * ft) * mix(0.72, 1.15, n) * (1.0 - 0.45 * pDamp);
  diffuseColor.rgb *= g * mix(vec3(1.0), vec3(1.03, 1.0, 0.94), ft); }
{ /* the square is laid out in panels, each framed by a course of dark whinstone setts, as Glasgow's are: one even field of small flags ran from wall to wall */
  float F_ = ${(PAVE_M / 4).toFixed(3)}; vec2 w = (vPW.xz - uPvO) / F_, c0 = floor((uPvC - uPvO) / F_), i_ = floor(w) - c0 + 6.0, bf = max(fwidth(w), 1e-4), on = clamp((0.5 - abs(mod(w - c0 + 11.5, 12.0) - 6.0)) / bf + 0.5, 0.0, 1.0) * min(vec2(1.0), 1.0 / bf);   /* (how much of the pixel lies in the course: a yes or no gave every band a saw-toothed edge, reviews r145, both) */ float ext = (i_.x >= -36.0 && i_.x <= 48.0 && i_.y >= -36.0 && i_.y <= 48.0) ? 1.0 : 0.0;
  float bc = max(on.x, on.y) * ext; if (bc > 0.004) { bool yb = on.y >= on.x; vec2 dl = clamp(mod(w - c0 + 11.5, 12.0) - 5.5, 0.001, 0.999), cr = floor((w - c0 + 11.5) / 12.0) * 3.0, sv = yb ? vec2(w.x * 1.5, dl.y * 3.0 + cr.y) : vec2(w.y * 1.5, dl.x * 3.0 + cr.x); sv.x += 0.5 * mod(floor(sv.y), 2.0); vec2 sf = fract(sv), fw = (yb ? bf : bf.yx) * vec2(1.5, 3.0), e = 0.5 - abs(sf - 0.5);   /* (the pixels at the course's edge are held to its own outer row, and the joint's width comes from the ground's own rate: they took the next row's tone and a runaway width, a dotted line along every band - reviews r147, both) */
    vec2 jn = smoothstep(vec2(0.03, 0.05), vec2(0.03, 0.05) + fw, e); float j_ = mix(jn.x * jn.y, 0.8, clamp(max(fw.x, fw.y) * 1.6 - 0.3, 0.0, 1.0)), t_ = pH(floor(sv) + 3.1);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.122, 0.115, 0.108) * (0.72 + 0.6 * t_) * mix(0.4, 1.0, j_) * (0.8 + 0.3 * pN(vPW.xz * 7.0)) * (1.0 - 0.35 * pDamp), bc); } }
{ /* the pavement's own edge, where it drops to the road beyond the granite kerbs: the flags, laid by position on the ground, ran down it in slanting shards ("paving covers the kerb face" - review r140). Stone kerb there, jointed every 0.9 m */
  vec3 fe = cross(dFdx(vPW), dFdy(vPW)); float fy = abs(fe.y) / max(length(fe), 1e-12), st = 1.0 - smoothstep(0.45, 0.75, fy); vec2 al = normalize(vec2(-fe.z, fe.x) + 1e-9); al *= al.x < 0.0 ? -1.0 : 1.0; float ku = dot(vPW.xz - uPvO, al) / 0.9, kw = max(fwidth(ku), 1e-4);
  float kj = 1.0 - (1.0 - smoothstep(0.007, 0.007 + kw, 0.5 - abs(fract(ku) - 0.5))) * clamp(1.2 - kw * 6.0, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.21, 0.205, 0.195) * (0.82 + 0.3 * pH(vec2(floor(ku), 3.0)) + 0.12 * pN(vPW.xz * 9.0)) * mix(0.35, 1.0, kj), st); pDamp *= 1.0 - st; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1.0, 0.3, pDamp);');
  };
  mt.customProgramCacheKey = () => 'pavingWear8'; mt.needsUpdate = true;
}

/* the carriageway, on top of tarmacTex's 4 m tile: "a large untextured asphalt plane" (blind reviews r149, both). In world space, so it never repeats: utility-trench
   and pothole repairs - squared patches of darker, newer tarmac with a pale sealed edge - big tonal blotches of old resurfacing, and oil drips */
/* the stones the surface is made of: chippings 6 - 14 mm across, each its own grey, the binder dark between them, lit on the side toward the sun. The paint wears off the same stones (paintWear), so what shows
   through it is this road. x: tone, y: how far in from the stone's edge, z: the stone's own number */
const ROAD_STONES = `
vec2 rH2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec3 roadStones(vec2 p, float px) {
  float k = 1.0 - smoothstep(0.35, 1.1, px * 80.0); if (k <= 0.0) return vec3(1.0, 0.5, 0.5);
  vec2 u = mod(p, 64.0) * 80.0 + 1.1 * vec2(rN(p * 31.0 + 3.0), rN(p * 31.0 + 47.0)) + 0.5 * vec2(rN(p * 97.0 + 13.0), rN(p * 97.0 + 71.0)), i = floor(u), f = fract(u), bo = vec2(0.0), bi = vec2(0.0); float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = g + rH2(i + g) - f; float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; bo = o; bi = i + g; } else if (d < d2) d2 = d; }
  float id = rH2(bi + 7.0).x, edge = sqrt(d2) - sqrt(d1), aw = 0.08 + px * 80.0, top = smoothstep(0.02, 0.2 + aw, edge);
  float tone = mix(0.74, 0.86 + 0.32 * id * id + 0.5 * smoothstep(0.92, 0.99, id), top) * (1.0 - 0.22 * dot(bo, vec2(0.7, 0.7)) * top) * 1.05;
  return vec3(mix(1.0, tone, k), mix(0.5, top, k), mix(0.5, id, k)); }`;
function roadWear(mt) {
  if (!mt || mt.userData.roadWear) return; mt.userData.roadWear = true;
  mt.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRW;
float rH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float rN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }${ROAD_STONES}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 p = vRW.xz; float g = mix(0.93, 1.06, rN(p * 0.07)) * mix(0.93, 1.06, rN(p * 0.6 + 4.1)) * mix(0.88, 1.12, rN(p * 3.1 + 8.0)) * mix(0.9, 1.1, rN(p * 11.0 + 2.0));   /* (the last two: where the mix came off the paver coarse or fine, a hand's breadth across) */
  /* (squared repair patches read as shadows with nothing to cast them - reviews r149, r150.) Cracks: thin wandering lines, some sealed with a band of black bitumen, and the chippings showing pale where the binder has worn */
  float px = max(length(dFdx(p)), length(dFdy(p))); vec2 q = p + 0.5 * vec2(rN(p * 1.3), rN(p * 1.3 + 9.2)) + 0.07 * vec2(rN(p * 9.0), rN(p * 9.0 + 5.0));
  float e = 0.03, a0 = rN(q * 0.33 + 17.0) - 0.5, b0 = rN(q * 0.75 + 31.0) - 0.5;   /* (how far off the line is: the noise over its own slope, or the line swells wherever the noise lies flat) */
  float n1 = abs(a0) / max(0.12, length(vec2(rN((q + vec2(e, 0.0)) * 0.33 + 17.0) - 0.5 - a0, rN((q + vec2(0.0, e)) * 0.33 + 17.0) - 0.5 - a0)) / e), n2 = abs(b0) / max(0.3, length(vec2(rN((q + vec2(e, 0.0)) * 0.75 + 31.0) - 0.5 - b0, rN((q + vec2(0.0, e)) * 0.75 + 31.0) - 0.5 - b0)) / e);
  float m1 = smoothstep(0.55, 0.62, rN(p * 0.16 + 3.0)), m2 = smoothstep(0.55, 0.66, rN(p * 0.27 + 12.0));
  float rag = 0.014 * (rN(p * 24.0) + rN(p * 61.0) - 1.0), seal = m1 * (1.0 - smoothstep(0.008, 0.022 + 0.7 * px, n1 + rag)), crack = m2 * (1.0 - smoothstep(0.003, 0.009 + px, n2)) * min(1.0, 0.012 / max(px, 0.004));
  g *= mix(1.0, 0.7, seal) * mix(1.0, 0.6, crack);   /* (clean-edged and near black, they read as drawn in ink - reviews r163, both) */
  g *= mix(1.0, roadStones(p, px).x, 1.0 - 0.6 * seal);
  diffuseColor.rgb *= g * vec3(1.05, 1.0, 0.92); }   /* (the sky's blue lay on it: "slate") */   /* (no oil stains: soft and metres long, they read as "big dark blotches with nothing casting them" - blind reviews r150, r151, and still as stray shadows at r267) */`);
  };
  mt.customProgramCacheKey = () => 'roadWear9'; mt.needsUpdate = true;
}

/* road paint, worn: scuffed through to the tarmac in patches and pitted all over, where it was flat clean white (blind A/B reviews s3: "unworn white paint") */
function paintWear(mt) {
  mt.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRW;
float rH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float rN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }${ROAD_STONES}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ /* flaked and scuffed: chips a centimetre or three across with the tarmac's own grey in them, thicker in patches where the wheels run. (Broad soft grey patches read as "leaf shade that darkens
     only the white paint, never the asphalt beside it" - blind reviews r267, both) */
  vec2 p = vRW.xz; float px = max(length(dFdx(p)), length(dFdy(p))), worn = mix(0.05, 0.42, smoothstep(0.35, 0.8, rN(p * 0.8 + 3.7) * 0.7 + rN(p * 4.3 + 1.7) * 0.3));
  /* the paint goes stone by stone, off the tops first, and what shows is the same stone the road beside it is made of (blobs of one flat grey cut through it read as camouflage - reviews r163, both) */
  vec3 st = roadStones(p, px); float k = 1.0 - smoothstep(0.35, 1.1, px * 80.0), go = st.z * 0.34 + rN(p * 41.0) * 0.33 + rN(p * 13.0 + 5.0) * 0.33;
  float m = mix(worn, (1.0 - smoothstep(worn * 0.75 + 0.14, worn * 0.75 + 0.3, go)) * smoothstep(-0.1, 0.5, st.y), k);
  vec3 paint = diffuseColor.rgb * mix(0.78, 1.0, rN(p * 2.3 + 6.0) * 0.6 + rN(p * 17.0) * 0.4) * mix(1.0, 0.84 + 0.16 * st.y, k) * (1.0 + 0.25 * k * (st.x - 1.0));   /* (rubbed grey by tyres, and the stones' shape still in it) */
  diffuseColor.rgb = mix(paint, vec3(0.115, 0.115, 0.117) * st.x, m * 0.92); }`);
  };
  mt.customProgramCacheKey = () => 'paintWear5'; return mt;
}

function tarmacTex(THREE, rng) {
  // 1024 px over 4 m (4 mm a texel): fine aggregate, not 5 cm grains coarser than the flags beside it (graphics review r23),
  // with a few hairline cracks (patches tiled into a visible grid of dark squares)
  return canvasTex(THREE, 1024, 1024, (g, w, h) => {
    g.fillStyle = '#76787c'; g.fillRect(0, 0, w, h);   /* (neutral, a shade cool: the warm low sun and sky turned the old warm grey into a brown smear - graphics review r13) */
    for (let i = 0; i < 14; i++) { const x = rng() * w, y = rng() * h, r = 80 + rng() * 220; const gr = g.createRadialGradient(x, y, 0, x, y, r); const d = rng() < 0.5; gr.addColorStop(0, d ? 'rgba(40,40,40,0.10)' : 'rgba(150,150,150,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 160000; i++) { const v = 40 + rng() * 120 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},${0.25 + rng() * 0.35})`; g.fillRect(rng() * w, rng() * h, 1 + (rng() < 0.15), 1 + (rng() < 0.15)); }
    for (let i = 0; i < 1800; i++) { const v = 170 + rng() * 60 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.55)`; g.fillRect(rng() * w, rng() * h, 2, 2); }   // light chippings
    /* cracks as the council leaves them, run over with tar: a band of sealant 2 - 3 cm wide, a darker crack down it. Bare 6 mm hairlines wandering
       every way read as "squiggles", stray hairs on the road (blind reviews r255). (The same draws from rng as before, so nothing after them moves) */
    g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < 3; i++) { let x = rng() * w, y = rng() * h, a = rng() * 6.28; const P = [[x, y]];
      for (let k = 0; k < 14; k++) { a += (rng() - 0.5) * 0.35; x += Math.cos(a) * 15; y += Math.sin(a) * 15; P.push([x, y]); }
      continue;   /* (none now: even one to a 4 m tile came round as the same lone worm all down the road - "isolated worm-like cracks", blind reviews r137) */
      for (const [lw, st] of [[8, 'rgba(26,26,29,0.22)'], [2, 'rgba(16,16,18,0.32)']]) { g.strokeStyle = st; g.lineWidth = lw; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (const q of P) g.lineTo(q[0], q[1]); g.stroke(); } }
  }, { repeat: true, aniso: 8 });
}

/* world-metric UVs (u along the wall, v up) for every triangle of geometry group `gi`; returns the vertex set touched */
/* relief for facadeTex, as a tangent-space normal map: the same layout (it uses only the fixed positions, none of the
 * random tones) drawn as heights - courses sunk, string courses, architraves and sills proud, reveals and glass deep -
 * so the low sun models each window instead of lighting a painted card (graphics review r7: "boxy cardboard facades") */
function facadeNormals(THREE) {
  if (typeof document === 'undefined') return null;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const H = (v) => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})`; };
  g.fillStyle = H(0.5); g.fillRect(0, 0, N, N);
  const course = 512 / 20; g.fillStyle = H(0.38); for (let r = 0; r < 20; r++) { g.fillRect(0, r * course, 512, 2); for (const [x] of ashlarRow(r, 512)) g.fillRect(x - 1, r * course, 2, course); }   /* (perpends too: grooves along the courses alone modelled planks - blind review r236) */
  for (let fy = 0; fy < 2; fy++) {
    const y0 = fy * 256;
    g.fillStyle = H(0.78); g.fillRect(0, y0 + 236, N, 12); g.fillStyle = H(0.66); g.fillRect(0, y0 + 248, N, 3);
    for (let bx = 0; bx < 2; bx++) {
      const x0 = bx * 256 + 70, x1 = bx * 256 + 186, wy0 = y0 + 46, wy1 = y0 + 200;
      g.fillStyle = H(0.68); g.fillRect(x0 - 14, wy0 - 14, x1 - x0 + 28, wy1 - wy0 + 22);
      g.fillStyle = H(0.12); g.fillRect(x0 - 6, wy0 - 6, x1 - x0 + 12, wy1 - wy0 + 6);
      g.fillStyle = H(0.04); g.fillRect(x0, wy0, x1 - x0, wy1 - wy0);
      g.fillStyle = H(0.16); const mx = (x0 + x1) / 2, my = (wy0 + wy1) / 2;
      g.fillRect(x0, wy0, x1 - x0, 5); g.fillRect(x0, wy1 - 5, x1 - x0, 5); g.fillRect(x0, wy0, 5, wy1 - wy0); g.fillRect(x1 - 5, wy0, 5, wy1 - wy0);
      g.fillRect(x0, my - 4, x1 - x0, 8); g.fillRect(mx - 2, wy0, 4, wy1 - wy0);
      g.fillStyle = H(0.86); g.fillRect(x0 - 18, wy1, x1 - x0 + 36, 9);
    }
  }
  const src = g.getImageData(0, 0, N, N).data, out = g.createImageData(N, N), o = out.data, K = 6;
  const hc = document.createElement('canvas'); hc.width = hc.height = N; hc.getContext('2d').drawImage(c, 0, 0);
  const ht = new THREE.CanvasTexture(hc); ht.wrapS = ht.wrapT = THREE.RepeatWrapping; ht.anisotropy = 8;
  const h = (x, y) => src[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = -(h(x + 1, y) - h(x - 1, y)) * K, ny = (h(x, y + 1) - h(x, y - 1)) * K, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.height = ht; return t;
}

/* parallax occlusion on the dressed walls: the height map above marches the texture lookup into the wall, so the window
 * reveals read as recesses ~0.25 m deep and the architraves stand proud as you walk past (graphics review r8: the normal
 * map alone left "flat textured boxes"). The tangent frame comes from screen derivatives; flat faces fall back to plain uv. */
const POM_DEPTH = 0.6 / (2 * FLOOR);   /* (0.25 m did not read at street distance; 2.5 m stepped on oblique walls) */
/* a wall out of the sun is lit by the whole blue sky and by the sunlit paving and houses across the street; one hemisphere lamp gives it half of that, in brown. With the tone curve's toe taking the same amount off every
   channel, blond stone in shade came out umber ("muddy brown", every street review to r271). So the stone, and only the stone, takes more of its indirect light, cooler up the wall and warm off the paving at its foot */
const STONE = [0.58, 0.485, 0.35];   /* what a wall's tint is multiplied by: sandstone, linear */
const SHADE_SKY = 'vec3(1.45, 1.66, 1.98)', SHADE_FOOT = 'vec3(1.75, 1.8, 1.82)';
/* the grain of the stone, 1.7 m of it, tiling: beds of the sandstone lying flat, sand, a few pits. R its tone about a half, G and B the slope of its face (so the far mips average to flat, and nothing crawls) */
let _grain = null, _grainT = null;
function grainTex(THREE) {
  if (_grain && _grainT === THREE) return _grain; _grainT = THREE;
  const N = 512, r = mulberry32(419), H = new Float32Array(N * N), D = new Uint8Array(N * N * 4);
  for (const [nx, ny, a, pit] of [[4, 7, 0.34], [6, 44, 0.3], [31, 37, 0.24], [150, 170, 0.34], [70, 90, 0.9, 0.8]]) { const T = Float32Array.from({ length: nx * ny }, () => r()), ss = (f) => f * f * (3 - 2 * f);
    for (let y = 0; y < N; y++) { const v = y * ny / N, j = v | 0, fv = ss(v - j), j0 = j * nx, j1 = (j + 1) % ny * nx; for (let x = 0; x < N; x++) { const u = x * nx / N, i = u | 0, fu = ss(u - i), i1 = (i + 1) % nx, t = (T[j0 + i] * (1 - fu) + T[j0 + i1] * fu) * (1 - fv) + (T[j1 + i] * (1 - fu) + T[j1 + i1] * fu) * fv; H[y * N + x] += pit ? -a * Math.max(0, t - pit) / (1 - pit) : a * (t - 0.5); } } }
  const q = (v) => Math.max(0, Math.min(255, Math.round(v * 255))), h = (x, y) => H[(y & 511) * N + (x & 511)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; D[i] = q(0.5 + 0.8 * h(x, y)); D[i + 1] = q(0.5 + 0.9 * (h(x + 1, y) - h(x - 1, y))); D[i + 2] = q(0.5 + 0.9 * (h(x, y + 1) - h(x, y - 1))); D[i + 3] = 255; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return (_grain = t);
}
/* Ashlar laid by formula. As a picture it came round every 6.8 m in blocks of a random tint each, a pixel's hard edge to every joint: "a tiled texture, not weathered sandstone", round after round. Here each
   stone of the city has its own number, so nothing repeats: 30 cm courses of long stones close in tone, a dark or a renewed one now and then, thin joints, arrises worn round; and each line is widened and
   weakened to the pixel it falls in, so a far wall settles to plain stone. p: metres along the wall and up from y = 0.3; g: the slope of the face, for stoneTilt.
   dressedWall adds the weather, from what facadeTrim knows of the wall (aWall: the first storey's floor, a storey's height, the eaves, the top of the channelled ground storey) */
const stoneGLSL = `
uniform sampler2D uGrain;
float sH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(sH(i), sH(i + vec2(1, 0)), f.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), f.x), f.y); }
float sLine(float d, float hw, float w) { return clamp((hw - d) / w + 0.5, 0.0, 1.0) * min(1.0, 2.0 * hw / w); }   /* how much of a pixel w wide a line 2 hw wide covers, d off its middle */
vec3 stoneTilt(vec3 N, vec3 P, vec2 q, vec2 g) { vec3 px = dFdx(P), py = dFdy(P), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); return normalize(abs(det) * N - sign(det) * (dot(g, dFdx(q)) * r1 + dot(g, dFdy(q)) * r2)); }
vec3 ashlar(vec2 p, vec2 dx, vec2 dy, float rust, out vec2 g) {
  const float C = ${COURSE.toFixed(3)}, L = 0.72; vec2 w = max(abs(dx) + abs(dy), vec2(1e-5));
  float r = floor(p.y / C), fy = p.y - r * C, x = p.x / L + 0.5 * mod(r, 2.0) + 0.37 * sH(vec2(r, 3.0)), i = floor(x), a = i + (sH(vec2(i, r)) - 0.5) * 0.56, b = i + 1.0 + (sH(vec2(i + 1.0, r)) - 0.5) * 0.56;
  if (x < a) { i -= 1.0; b = a; a = i + (sH(vec2(i, r)) - 0.5) * 0.56; } else if (x >= b) { i += 1.0; a = b; b = i + 1.0 + (sH(vec2(i + 1.0, r)) - 0.5) * 0.56; }
  vec2 id = vec2(i, r), lo = vec2((x - a) * L, fy), hi = vec2((b - x) * L, C - fy); float h1 = sH(id + 17.3), h2 = sH(id + 5.1), h3 = sH(id + 41.7), chip = (sN(p * vec2(19.0, 27.0)) - 0.4) * 0.008 * clamp(1.0 - w.x * 60.0, 0.0, 1.0);
  vec2 d = min(lo, hi) - chip; float hw = mix(0.0035 + 0.002 * h1, 0.012, rust), R = mix(0.017, 0.03, rust), jt = max(sLine(d.x, hw, w.x), sLine(d.y, hw, w.y));
  vec2 Rw = max(vec2(R), 1.6 * w), e = (1.0 - clamp((d - hw) / Rw, 0.0, 1.0)) * R / Rw; g = e * mix(0.75, 1.5, rust) * (1.0 - jt) * vec2(lo.x < hi.x ? 1.0 : -1.0, lo.y < hi.y ? 1.0 : -1.0) + (vec2(h1, h3) - 0.5) * 0.07;
  vec4 gr = textureGrad(uGrain, p / 1.7 + id.xy * vec2(0.37, 0.61), dx / 1.7, dy / 1.7); g -= (gr.gb - 0.5) * 1.3;   /* (each stone cut from its own piece of the quarry) */
  float k = 1.0 + 0.13 * (h1 - 0.5) + 0.2 * (sN(p * vec2(0.4, 0.7) + 9.0) - 0.5); if (h2 < 0.05) k *= 0.8; else if (h2 > 0.965) k *= 1.12;
  return vec3(1.0 + 0.07 * (h3 - 0.5), 1.0, 1.0 - 0.13 * (h3 - 0.5)) * k * (0.7 + 0.6 * gr.r) * (1.0 - mix(0.5, 0.68, rust) * jt); }
vec3 dressedWall(vec2 q, vec2 dx, vec2 dy, vec4 wall, out vec2 g) {
  float y = q.y + 0.3; vec3 c = ashlar(q, dx, dy, step(y, wall.w), g) * vec3(${STONE.join(', ')});
  float sth = max(wall.y, 1.0), led = y > wall.x ? (1.0 - fract((y - wall.x) / sth)) * sth : max(wall.x - y, 0.0), n = 0.6 * sN(q * vec2(0.2, 0.26)) + 0.4 * sN(q * vec2(0.8, 0.7) + 3.0), soot = smoothstep(0.42, 0.8, n);
  float run = smoothstep(0.45, 0.9, sN(vec2(q.x * 6.5, q.y * 0.3))) * exp(-led * 1.3) + 0.45 * smoothstep(0.55, 0.9, sN(vec2(q.x * 2.7 + 7.0, q.y * 0.13)));
  float clean = (1.0 - smoothstep(0.9, 2.8, wall.z - y)) * smoothstep(0.3, 0.65, sN(vec2(q.x * 1.2, q.y * 0.5) + 31.0));
  c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.95, 0.88), 0.55 * soot);
  /* smoke lying thickest under each ledge and up beneath the eaves, damp and splash dark at the foot, and some stones flaked back to a paler face: the fronts were "crisp but uniform, with little soot, staining or edge wear" (reviews r168, both) */
  float lee = exp(-led * 2.6) * (0.35 + 0.65 * sN(vec2(q.x * 1.7, y * 0.4))) + 0.8 * exp(-max(wall.z - y, 0.0) * 1.4) * sN(vec2(q.x * 0.9, 4.0)), foot = (1.0 - smoothstep(0.1, 1.3 + 0.7 * sN(vec2(q.x * 1.3, 8.0)), y)) * (0.5 + 0.5 * sN(q * vec2(3.0, 4.0)));
  float fl = smoothstep(0.7, 0.76, sN(q * vec2(2.3, 3.1) + 50.0) * 0.75 + 0.25 * sN(q * 17.0)) * (1.0 - smoothstep(3.0, 7.0, max(dx.x + dy.x, 0.0) * 100.0)); c = mix(c, c * vec3(1.32, 1.24, 1.12), fl * 0.6);
  return c * (1.0 - 0.4 * soot - 0.4 * min(run, 1.0) * (1.0 - clean)) * (1.0 - 0.42 * min(lee, 1.0)) * (1.0 - 0.3 * foot) * (1.0 + 0.17 * clean); }
`;
/* the built trim is stone too, where aStoneK says so: 1 a dressed member (cut to lengths, its arrises rounded, soot on its underside), 2 a face of ashlar (the bay windows); 0 is paint and iron.
   aEdge: metres across the face from its corner, and the face's size */
function stoneShade(THREE, mt, gy) { mt.onBeforeCompile = (sh) => { sh.uniforms.uGy = { value: gy }; sh.uniforms.uGrain = { value: grainTex(THREE) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aEdge; attribute float aStoneK; varying vec4 vEdge; varying float vStoneK; varying vec4 vSky;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSky = vec4((modelMatrix * vec4(transformed, 1.0)).xyz, 0.0); vSky.w = normalize(mat3(modelMatrix) * normal).y; vEdge = aEdge; vStoneK = aStoneK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vEdge; varying float vStoneK; varying vec4 vSky; uniform float uGy;' + stoneGLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 sg_ = vec2(0.0), sq_ = vEdge.xy, sx_ = dFdx(sq_), sy_ = dFdy(sq_);
      if (vStoneK > 1.5) { diffuseColor.rgb *= ashlar(sq_, sx_, sy_, 0.0, sg_) * (1.0 - 0.28 * smoothstep(0.45, 0.9, sN(vec2(sq_.x * 6.5, sq_.y * 0.3)))); }
      else if (vStoneK > 0.5) { vec2 w = max(abs(sx_) + abs(sy_), vec2(1e-5)), hi = vEdge.zw - sq_, d = min(sq_, hi); bool tall = vEdge.w > vEdge.z; vec2 wp = vec2(vSky.x + vSky.z, vSky.y);
        float len = tall ? vEdge.w : vEdge.z, at = tall ? wp.y - 0.3 : sq_.x, pit = tall ? ${(2 * COURSE).toFixed(3)} : 0.95, n = floor(at / pit), up = vSky.w * (gl_FrontFacing ? 1.0 : -1.0), id = sH(vec2(n, floor(wp.x + 0.5)) + 3.7), chip = (sN(wp * 24.0) - 0.4) * 0.008;
        if (len > 1.5 * pit) diffuseColor.rgb *= 1.0 - 0.45 * sLine((0.5 - abs(at / pit - n - 0.5)) * pit, 0.0035, tall ? w.y : w.x);
        vec2 Rw = max(vec2(0.02), 1.6 * w), e = (1.0 - clamp((d - chip * clamp(1.0 - w.x * 60.0, 0.0, 1.0)) / Rw, 0.0, 1.0)) * 0.02 / Rw * step(0.05, vEdge.zw); vec4 gr = textureGrad(uGrain, sq_ / 1.7 + id * 7.0, sx_ / 1.7, sy_ / 1.7);
        sg_ = e * 0.8 * vec2(sq_.x < hi.x ? 1.0 : -1.0, sq_.y < hi.y ? 1.0 : -1.0) - (gr.gb - 0.5) * 1.1;
        float soot = smoothstep(0.4, 0.85, 0.55 * sN(wp * vec2(0.5, 0.35)) + 0.45 * sN(wp * vec2(5.0, 1.1))) * (1.0 - 0.6 * max(up, 0.0));
        diffuseColor.rgb *= vec3(1.0 + 0.05 * (id - 0.5), 1.0, 1.0 - 0.1 * (id - 0.5)) * (0.94 + 0.12 * id) * (0.72 + 0.56 * gr.r) * (1.0 - 0.3 * soot) * (1.0 + 0.1 * max(e.x, e.y)) * mix(1.0, 0.6, smoothstep(0.3, 0.9, -up)); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vStoneK > 0.5) normal = stoneTilt(normal, -vViewPosition, sq_, sg_);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n{ float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), sat = (hi - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(hi, 1e-4);   /* (a painted shopfront shares this mesh: maroon went magenta, teal went cyan, so strong colours keep theirs) */\n reflectedLight.indirectDiffuse *= mix(mix(${SHADE_FOOT}, ${SHADE_SKY}, smoothstep(0.0, 6.0, vSky.y - uGy)), vec3(1.0), smoothstep(0.68, 0.84, sat)); }`); };
  mt.customProgramCacheKey = () => 'stoneShade3'; return mt; }
function facadeParallax(THREE, mat, height, ground = null) {   /* the walls marked aDress (facadeTrim builds their windows; painted ones slid out from behind those by parallax, a second grey window beside every real one) wear no picture: their ashlar is laid by stoneGLSL */
  if (!height) return;
  mat.onBeforeCompile = (sh) => { sh.uniforms.uGrain = { value: grainTex(THREE) };
    sh.uniforms.pomHeight = { value: height }; sh.uniforms.pomDepth = { value: POM_DEPTH };
    /* the walls met the ground in a clean seam, lit as brightly at the pavement as at the eaves (graphics review r87: "no ambient
       occlusion where buildings meet the ground"): darken the bottom 1.2 m, near the entrance where the ground is the square's level */
    sh.uniforms.uGround = { value: new THREE.Vector3(ground ? ground.x : 0, ground && ground.y != null ? ground.y : -1e4, ground ? ground.z : 0) };
    sh.vertexShader = 'attribute float aDress; attribute vec4 aWall; varying float vDress; varying vec4 vWall; varying vec3 vFacW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvDress = aDress; vWall = aWall; vFacW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float gh = vFacW.y - uGround.y, gr = length(vFacW.xz - uGround.xz), gk = 1.0 - smoothstep(55.0, 75.0, gr);
        float occ = mix(0.55, 1.0, smoothstep(-0.25, 1.2, gh)); reflectedLight.indirectDiffuse *= mix(1.0, occ, gk) * mix(${SHADE_FOOT}, ${SHADE_SKY}, smoothstep(0.0, 6.0, gh)); reflectedLight.directDiffuse *= mix(1.0, mix(0.8, 1.0, smoothstep(-0.25, 0.7, gh)), gk); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D pomHeight; uniform float pomDepth; uniform vec3 uGround; varying vec3 vFacW; varying float vDress; varying vec4 vWall;\n' + stoneGLSL +
        'float fgH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
        'float fgN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fgH(i), fgH(i + vec3(1,0,0)), f.x), mix(fgH(i + vec3(0,1,0)), fgH(i + vec3(1,1,0)), f.x), f.y), mix(mix(fgH(i + vec3(0,0,1)), fgH(i + vec3(1,0,1)), f.x), mix(fgH(i + vec3(0,1,1)), fgH(i + vec3(1,1,1)), f.x), f.y), f.z); }')
      .replace('#include <map_fragment>', `
      vec2 pomUv = vMapUv; vec3 pomV = vec3(0.0, 0.0, 1.0); vec3 roomE = vec3(0.0); float roomK = 0.0;
      vec2 sq_ = vMapUv * ${(2 * FLOOR).toFixed(1)}, sx_ = dFdx(sq_), sy_ = dFdy(sq_), sg_ = vec2(0.0);
      if (vDress > 0.5) diffuseColor.rgb *= dressedWall(sq_, sx_, sy_, vWall, sg_);
      else {
        vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
        vec3 Ng = normalize(cross(dp1, dp2));
        vec3 d2p = cross(dp2, Ng), d1p = cross(Ng, dp1);
        vec3 T = d2p * du1.x + d1p * du2.x, B = d2p * du1.y + d1p * du2.y; float m2 = max(dot(T, T), dot(B, B));
        if (m2 > 1e-14) {
          float im = inversesqrt(m2); vec3 V = normalize(vViewPosition);
          vec3 vt = vec3(dot(V, T * im), dot(V, B * im), dot(V, Ng)); pomV = vt;
          if (vt.z > 0.05) {
            vec2 dir = -vt.xy / max(vt.z, 0.25) * pomDepth; const int L = 14; float stepD = 1.0 / float(L), d = 0.0;
            vec2 uv = vMapUv, duv = dir * stepD; float h = 1.0 - texture2D(pomHeight, uv).r, prevH = h; vec2 prevUv = uv;
            for (int i = 0; i < L; i++) { if (d >= h) break; prevUv = uv; prevH = h; uv += duv; d += stepD; h = 1.0 - texture2D(pomHeight, uv).r; }
            float a = h - d, b = prevH - (d - stepD); float w = a / (a - b + 1e-5); pomUv = mix(uv, prevUv, clamp(w, 0.0, 1.0));
          }
        }
      }
      #ifdef USE_MAP
      if (vDress < 0.5) {
        vec4 sampledDiffuseColor = texture2D(map, pomUv);
        /* interior mapping (blind reviews r132, r133: "painted-on windows", "no depth in the window recesses"): the painted glass is the only
           blue in the texture - stone, sashes, blinds and curtains are all warm - so where a texel is blue the view ray is traced on into a room
           4 m deep behind the pane (sill 0.9 m above its floor), and the wall, floor or ceiling it meets shows through, dim by day, a third of
           rooms with a lamp on. Emitted, not lit: the sun on the facade does not reach inside */
        { vec3 sc = sampledDiffuseColor.rgb; float gl = smoothstep(0.08, 0.2, (sc.b - sc.r) / (sc.b + 0.02));
          if (gl > 0.0 && pomV.z > 0.02) {
            const float F = ${FLOOR.toFixed(2)}, D = 4.0; vec2 cell = floor(pomUv * 2.0), tl = fract(pomUv * 2.0);
            float hs = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453), hs2 = fract(hs * 91.7), hs3 = fract(hs * 53.3);
            vec3 P = vec3(tl * F, 0.0), r = normalize(-pomV);
            float x0 = -0.3 * F, x1 = 1.3 * F, y0 = 0.219 * F - 0.9, y1 = y0 + 2.9;
            float tx = (r.x > 0.0 ? x1 - P.x : x0 - P.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x);
            float ty = (r.y > 0.0 ? y1 - P.y : y0 - P.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y);
            float tz = -D / min(r.z, -1e-4), t = min(tz, min(tx, ty)); vec3 Hh = P + r * t;
            vec3 paper = mix(vec3(0.55, 0.47, 0.36), mix(vec3(0.36, 0.42, 0.40), vec3(0.52, 0.36, 0.30), hs2), step(0.45, hs));
            vec3 c;
            if (t == tz) { c = paper;
              vec2 q = Hh.xy - vec2(0.5 * F + (hs3 - 0.5) * 1.6, y0 + 1.6);
              if (abs(q.x) < 0.42 && abs(q.y) < 0.3) c = abs(q.x) < 0.36 && abs(q.y) < 0.24 ? mix(vec3(0.25, 0.32, 0.38), vec3(0.45, 0.38, 0.24), hs3) : vec3(0.2, 0.15, 0.1);   /* a framed picture */
              float dx = Hh.x - (hs2 < 0.5 ? x0 + 0.5 : x1 - 1.4); if (dx > 0.0 && dx < 0.9 && Hh.y < y0 + 2.05) c = vec3(0.22, 0.16, 0.11);   /* a door */ }
            else if (t == ty) { if (r.y < 0.0) { c = vec3(0.34, 0.22, 0.13) * (0.85 + 0.15 * step(0.5, fract(Hh.x / 0.14))); }   /* floorboards */
                                else c = vec3(0.78, 0.76, 0.72); }
            else c = paper * 0.62;
            float depth = clamp(-Hh.z / D, 0.0, 1.0), lit = step(0.66, hs2);
            float lamp = lit * (0.35 + 0.65 * exp(-dot(Hh.xz - vec2(0.5 * F, -0.45 * D), Hh.xz - vec2(0.5 * F, -0.45 * D)) / 3.0));
            roomE = c * (mix(0.26, 0.09, depth) + lamp * vec3(0.30, 0.22, 0.12) / max(c, vec3(0.05)) * 0.35);
            roomK = gl * mix(0.5, 0.88, clamp(pomV.z, 0.0, 1.0)); } }
        sampledDiffuseColor.rgb *= 1.0 - roomK;
        diffuseColor *= sampledDiffuseColor;
        /* a century of coal smoke (blind reviews r195: "the sandstone repeats as one flat, uniform albedo with no grime or weathering"): the
           facade texture tiles every two bays, so the soot is laid in world space over it - broad blackened patches that run across bays and
           storeys, the stone dulled toward grey under them, and long rain streaks washed down the face. The glass is left clean */
        { vec3 wp = vFacW; float n1 = fgN(wp * 0.16) * 0.7 + fgN(wp * 0.62) * 0.3, soot = smoothstep(0.3, 0.68, n1);
          float streak = smoothstep(0.5, 0.8, fgN(vec3((wp.x + wp.z) * 2.4, wp.y * 0.14, 0.0))) * smoothstep(0.25, 0.6, fgN(wp * 0.3));
          vec3 col = diffuseColor.rgb; float lum = dot(col, vec3(0.3, 0.59, 0.11));
          col = mix(col, vec3(lum) * vec3(0.96, 0.93, 0.9), 0.5 * soot) * (1.0 - 0.3 * soot - 0.2 * streak);
          diffuseColor.rgb = mix(diffuseColor.rgb, col, 1.0 - roomK); } }
      #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance += roomE * roomK;')
      .replace('#include <normal_fragment_maps>', 'if (vDress > 0.5) normal = stoneTilt(normal, -vViewPosition, sq_, sg_);\nelse {\n' + THREE.ShaderChunk.normal_fragment_maps.replace(/vNormalMapUv/g, 'pomUv') + '\n}');
  };
  mat.customProgramCacheKey = () => 'facadePOM8';
}

function wallUVs(THREE, mesh, grp) {
  const geo = mesh.geometry, P = geo.attributes.position, idx = geo.index;
  const old = geo.attributes.uv, n = P.count, uv = new Float32Array(n * 2);
  if (old) for (let i = 0; i < n; i++) { uv[2 * i] = old.getX(i); uv[2 * i + 1] = old.getY(i); }
  const M = mesh.matrixWorld, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3(), t = new THREE.Vector3();
  const touched = new Set(), V = [];
  for (let k = grp.start; k < grp.start + grp.count; k += 3) {
    const i0 = idx ? idx.getX(k) : k, i1 = idx ? idx.getX(k + 1) : k + 1, i2 = idx ? idx.getX(k + 2) : k + 2;
    a.fromBufferAttribute(P, i0).applyMatrix4(M); b.fromBufferAttribute(P, i1).applyMatrix4(M); c.fromBufferAttribute(P, i2).applyMatrix4(M);
    nrm.subVectors(b, a).cross(t.subVectors(c, a)); nrm.y = 0;
    if (nrm.lengthSq() < 1e-9) {   // a horizontal face (a canopy's soffit, a ledge): one plain-stone texel, and its dark tint lifted with the walls'
      for (const i of [i0, i1, i2]) { uv[2 * i] = 0.06; uv[2 * i + 1] = 0.02; touched.add(i); }
      continue;
    }
    nrm.normalize();
    const tx = -nrm.z, tz = nrm.x;
    V[0] = [i0, a]; V[1] = [i1, b]; V[2] = [i2, c];
    for (const [i, p] of V) { uv[2 * i] = (p.x * tx + p.z * tz) / (2 * FLOOR); uv[2 * i + 1] = (p.y - 0.3) / (2 * FLOOR); touched.add(i); }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return touched;
}

/* a 3 m tile of mown park grass: dark and light tufts over a mid green, a few bare scuffs */
function grassTex(THREE, rng) {
  if (typeof document === 'undefined') return null;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#6a8a46'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) { const x = rng() * S, y = rng() * S, r = 18 + rng() * 40, l = rng() < 0.5;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, l ? 'rgba(122,142,74,0.22)' : 'rgba(40,62,30,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } }
  for (let i = 0; i < 6000; i++) { const x = rng() * S, y = rng() * S, l = rng(); g.strokeStyle = l < 0.45 ? 'rgba(34,54,24,0.5)' : l < 0.9 ? 'rgba(104,132,62,0.45)' : 'rgba(150,160,96,0.5)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 2.5, y - 1.5 - rng() * 3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/* over the 3 m tile, in world space so that nothing repeats: broad patches of lusher and drier growth, the mower's stripes, trodden earth, daisies and blown leaves
   ("a flat, uniform lawn" - blind reviews r137) */
function grassWear(mt) {
  mt.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGW;
float gH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float gN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 p = vGW.xz; float far = clamp(length(fwidth(p)) * 5.0, 0.0, 1.0), n = gN(p * 0.13) * 0.55 + gN(p * 0.47 + 9.0) * 0.3 + gN(p * 1.9) * 0.15, st = smoothstep(-0.25, 0.25, sin(dot(p, vec2(0.83, 0.56)) * 3.6 + 0.5 * gN(p * 0.4)));
  diffuseColor.rgb *= mix(vec3(0.66, 0.74, 0.62), vec3(1.2, 1.12, 0.96), smoothstep(0.25, 0.75, n)) * (0.93 + 0.12 * st);
  diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * vec3(1.12, 1.03, 0.7), 0.45 + 0.25 * gN(p * 0.21 + 70.0));   // (a Glasgow winter's turf, not a snooker table: "flat saturated green", review r157)
  float bare = smoothstep(0.66, 0.8, gN(p * 0.31 + 21.0) * 0.7 + gN(p * 2.3) * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.125, 0.075) * (0.8 + 0.4 * gN(p * 6.0)), bare * 0.75);
  vec2 c = floor(p / 0.16), o = fract(p / 0.16) - 0.5 - 0.6 * (vec2(gH(c), gH(c + 31.7)) - 0.5); float k = gH(c + 5.3), on = smoothstep(0.35, 0.6, gN(p * 0.23 + 40.0)) * (1.0 - far);
  if (k > 0.86 && length(o) < 0.1) diffuseColor.rgb = mix(diffuseColor.rgb, k > 0.93 ? vec3(0.82, 0.82, 0.76) : vec3(0.4, 0.22, 0.06), on); }`); };
  mt.customProgramCacheKey = () => 'grassWear2';
}
/* and a stone edging round it, set a hand's width proud of the turf: the green stopped at a knife's edge on the flags */
function greenKerbs(THREE, greens, centre) {
  const pos = [], v = new THREE.Vector3();
  for (const m of greens) { const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, E = new Map(), at = (i) => { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m.matrixWorld); return [v.x, v.y, v.z]; }, key = (p) => p.map((q) => Math.round(q * 50)).join(',');
    for (let t = 0; t < n; t += 3) { const q = [at(t), at(t + 1), at(t + 2)], ks = q.map(key); for (let e = 0; e < 3; e++) { const a = ks[e], b = ks[(e + 1) % 3]; if (a === b) continue; const k = a < b ? a + '|' + b : b + '|' + a, g = E.get(k); if (g) g.n++; else E.set(k, { n: 1, a: q[e], b: q[(e + 1) % 3] }); } }
    for (const { n: c, a, b } of E.values()) { if (c !== 1 || Math.hypot((a[0] + b[0]) / 2 - centre.x, (a[2] + b[2]) / 2 - centre.z) > 110) continue; const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 0.05) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, N = Math.max(1, Math.round(L / 0.9));
      for (let j = 0; j < N; j++) { const f0 = (j + 0.006) / N, f1 = (j + 0.994) / N, w = 0.075, C = (f, s, h) => [a[0] + (b[0] - a[0]) * f - uz * s, a[1] + (b[1] - a[1]) * f + h, a[2] + (b[2] - a[2]) * f + ux * s];
        const A = [C(f0, -w, -0.1), C(f1, -w, -0.1), C(f1, w, -0.1), C(f0, w, -0.1)], B = [C(f0, -w, 0.09), C(f1, -w, 0.09), C(f1, w, 0.09), C(f0, w, 0.09)];
        const Q = (p, q, r, s) => pos.push(...p, ...r, ...q, ...p, ...s, ...r); Q(B[0], B[1], B[2], B[3]); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; Q(A[i], A[k], B[k], B[i]); } } } }
  if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const k = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'mat_green_kerb', color: 0x8d8980, roughness: 0.9, side: THREE.DoubleSide })); k.name = 'street_green_kerb'; k.receiveShadow = k.castShadow = true; return k;
}

/* Glasgow sandstone is soot-dulled: pull the stone tint toward its own grey, a little toward grey-pink (graphics review r16: "oversaturated mustard or orange") */
function weatherStone(THREE, geo, verts) {
  const C = geo.attributes.color; if (!C) return; const done = geo.userData.weathered || (geo.userData.weathered = new Set());
  const tone = [0.74, 0.66, 0.62];
  for (const i of verts) { if (done.has(i)) continue; done.add(i); const r = C.getX(i), g = C.getY(i), b = C.getZ(i), L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    /* and brought to a stone's own brightness - cleaned blond sandstone reflects half the light, the red a quarter: at the city build's dark tints under this texture every
       block was the same umber, black in shade (blind review r255: "muddy brown") */
    const red = Math.max(0, Math.min(1, (r / Math.max(b, 1e-3) - 1.9) / 1.4)), k = (0.3 * L + 0.7 * (0.86 - 0.4 * red)) / Math.max(L, 0.02);
    C.setXYZ(i, Math.min(1, k * (0.3 * r + 0.4 * L + 0.3 * L * tone[0] / 0.68)), Math.min(1, k * (0.3 * g + 0.4 * L + 0.3 * L * tone[1] / 0.68)), Math.min(1, k * (0.3 * b + 0.4 * L + 0.3 * L * tone[2] / 0.68))); }
  C.needsUpdate = true;
}

/* lift a dark vertex tint to a facade-render brightness, keeping some of its hue, warmed toward Glasgow sandstone */
function liftColours(THREE, geo, verts) {
  const C = geo.attributes.color; if (!C) return;
  const out = new Float32Array(C.count * C.itemSize);
  for (let i = 0; i < C.count; i++) for (let k = 0; k < C.itemSize; k++) out[i * C.itemSize + k] = k === 0 ? C.getX(i) : k === 1 ? C.getY(i) : k === 2 ? C.getZ(i) : C.getW(i);
  const warm = [0.80, 0.70, 0.56];
  for (const i of verts) {
    const o = i * C.itemSize, r = out[o], g = out[o + 1], bl = out[o + 2], L = Math.max(0.05, 0.2126 * r + 0.7152 * g + 0.0722 * bl), s = 0.72 / L;
    out[o] = 0.45 * Math.min(1, r * s) + 0.55 * warm[0]; out[o + 1] = 0.45 * Math.min(1, g * s) + 0.55 * warm[1]; out[o + 2] = 0.45 * Math.min(1, bl * s) + 0.55 * warm[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, C.itemSize));
}

/* planar world UVs (x, z) for a ground mesh, at `scale` m per texture repeat */
// ground UVs are taken from a local origin (a multiple of 72 m, which every paving scale here divides, so the flags still run on across meshes):
// in raw world metres they reached -1100, and across the long triangles of the forecourt's disc they smeared into stripes (graphics review r6)
let UV_O = null, UV_C = null;
export function setGroundOrigin(x, z) { UV_C = [x, z]; UV_O = { x: Math.round(x / 72) * 72, z: Math.round(z / 72) * 72 }; }
export function groundUVs(THREE, mesh, scale) {
  const geo = mesh.geometry, P = geo.attributes.position, uv = new Float32Array(P.count * 2), v = new THREE.Vector3(), ox = UV_O ? UV_O.x : 0, oz = UV_O ? UV_O.z : 0;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); uv[2 * i] = (v.x - ox) / scale; uv[2 * i + 1] = (v.z - oz) / scale; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* Remove the city building the entrance stands inside (Hillhead: the OSM station building is a solid mass, so you came
 * up inside a box of dark walls). Its roof is found by a ray straight down on the entrance, grown into the whole
 * footprint by shared corners; then every building triangle on or inside that footprint whose face looks out of it is
 * collapsed (a neighbour's party wall looks into it and is kept). Returns the number of triangles removed. */
export function clearEntranceBuilding(THREE, group, centre, y0) {
  const bl = []; group.traverse((m) => { if (m.isMesh && /^buildings/.test(m.name)) bl.push(m); });
  group.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(new THREE.Vector3(centre.x, y0 + 300, centre.z), new THREE.Vector3(0, -1, 0)); rc.far = 299;
  const hit = rc.intersectObjects(bl, false)[0]; if (!hit || hit.point.y < y0 + 1.5) return 0;
  const m0 = hit.object, g0 = m0.geometry, P0 = g0.attributes.position, I0 = g0.index; if (!I0) return 0;
  // The building is grown from the roof it was hit on, through corners shared in 3D: first over all its faces (walls join
  // the levels of a stepped roof), and if that runs into a merged block, over upward faces only. (Corners shared in plan
  // took in the next building's roof and left its gables standing in the sky; roof faces alone missed the upper level of a
  // stepped roof, whose walls were then cleared and the roof left floating.)
  const key = (i) => { const v = new THREE.Vector3().fromBufferAttribute(P0, i).applyMatrix4(m0.matrixWorld); return `${Math.round(v.x * 20)},${Math.round(v.y * 20)},${Math.round(v.z * 20)}`; };
  const nt = I0.count / 3, ua = new THREE.Vector3(), ub = new THREE.Vector3(), uc = new THREE.Vector3();
  const up = (t) => { ua.fromBufferAttribute(P0, I0.getX(3 * t)).applyMatrix4(m0.matrixWorld); ub.fromBufferAttribute(P0, I0.getX(3 * t + 1)).applyMatrix4(m0.matrixWorld); uc.fromBufferAttribute(P0, I0.getX(3 * t + 2)).applyMatrix4(m0.matrixWorld);
    const n = ub.sub(ua).cross(uc.sub(ua)); return Math.abs(n.y) > 0.3 * n.length(); };
  const w = (i) => new THREE.Vector3().fromBufferAttribute(P0, i).applyMatrix4(m0.matrixWorld);
  const grow = (ok, cap) => {
    const byKey = new Map();
    for (let t = 0; t < nt; t++) { if (!ok(t)) continue; for (let k = 0; k < 3; k++) { const kk = key(I0.getX(3 * t + k)); if (!byKey.has(kk)) byKey.set(kk, []); byKey.get(kk).push(t); } }
    const seen = new Set([hit.faceIndex]), q = [hit.faceIndex], out = [];
    while (q.length) {
      const t = q.pop(); out.push(t);
      for (let k = 0; k < 3; k++) for (const u of byKey.get(key(I0.getX(3 * t + k))) || []) if (!seen.has(u)) { seen.add(u); q.push(u); }
      if (seen.size > cap) return null;
    }
    return out;
  };
  const comp = grow(() => true, 600) || grow(up, 4000); if (!comp) return 0;
  const tris = comp.filter(up).map((t) => [w(I0.getX(3 * t)), w(I0.getX(3 * t + 1)), w(I0.getX(3 * t + 2))]);
  if (!tris.length) return 0;
  const inTri = (x, z, [a, b, c]) => { const d = (p, q2, r) => (p.x - r.x) * (q2.z - r.z) - (q2.x - r.x) * (p.z - r.z); const P = { x, z }; const d1 = d(P, a, b), d2 = d(P, b, c), d3 = d(P, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
  const segD = (x, z, a, b) => { const vx = b.x - a.x, vz = b.z - a.z, L = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / L)); return Math.hypot(x - a.x - vx * t, z - a.z - vz * t); };
  const inside = (x, z, tol) => tris.some((T) => inTri(x, z, T) || (tol > 0 && (segD(x, z, T[0], T[1]) < tol || segD(x, z, T[1], T[2]) < tol || segD(x, z, T[2], T[0]) < tol)));
  let removed = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (const m of bl) {
    const g = m.geometry, P = g.attributes.position, I = g.index; if (!I) continue;
    g.computeBoundingSphere(); const bs = g.boundingSphere.clone().applyMatrix4(m.matrixWorld); if (Math.hypot(bs.center.x - centre.x, bs.center.z - centre.z) > bs.radius + 80) continue;
    const arr = I.array; let changed = false;
    for (let t = 0; t < I.count / 3; t++) {
      a.fromBufferAttribute(P, arr[3 * t]).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, arr[3 * t + 1]).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, arr[3 * t + 2]).applyMatrix4(m.matrixWorld);
      const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3;
      if (Math.hypot(cx - centre.x, cz - centre.z) > 120 || !inside(cx, cz, 0.35)) continue;
      n.subVectors(b, a).cross(e.subVectors(c, a)); n.y = 0;
      if (n.lengthSq() > 1e-8) { n.normalize(); if (inside(cx + n.x * 0.6, cz + n.z * 0.6, 0)) continue; }   // a neighbour's wall looking in: keep
      arr[3 * t + 1] = arr[3 * t + 2] = arr[3 * t]; removed++; changed = true;
    }
    if (changed) I.needsUpdate = true;
  }
  return removed;
}

/** Low blocks near the entrance taken up to tenement height. The map data has many of them at one or two storeys, and a corner block of two under a flat top read as "a plain box, like a model kit" (blind
 *  reviews r148, r149); the tenements of these streets are three and four. A block is every wall and roof that meets at a point, raised as one, so its party walls and roofline hold together; low ones that
 *  are no more than a kiosk or a shed stay. Run before the walls are dressed: their storeys, windows and cornices follow the height. Returns the blocks raised */
export const RAISE = { R: 120, lo: 5, hi: 12, area: 90, floors: [4, 4, 4, 3.5] };
export function raiseBlocks(THREE, group, centre, groundAt = null, opt = RAISE) {
  group.updateMatrixWorld(true); const v = new THREE.Vector3(), up = new Map(), ms = [], find = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  group.traverse((m) => { if (m.isMesh && /^buildings/.test(m.name || '') && m.geometry.attributes.position) ms.push(m); });
  const col = new Map(), data = ms.map((m) => { const P = m.geometry.attributes.position, C = new Array(P.count), W = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); W[3 * i] = v.x; W[3 * i + 1] = v.y; W[3 * i + 2] = v.z; const k = C[i] = Math.round(v.x * 25) + ',' + Math.round(v.z * 25), c = col.get(k); if (c) { c[0] = Math.min(c[0], v.y); c[1] = Math.max(c[1], v.y); } else col.set(k, [v.y, v.y]); }
    return { m, P, C, W }; });
  /* the points of a roofline: all but the foot of each wall. Those joined by a face at one height are one block; a taller or lower neighbour, sharing only the party wall's foot, is another */
  for (const d of data) { const { m, P, C, W } = d, I = m.geometry.index, n = I ? I.count : P.count, K = d.K = new Array(P.count).fill(null);
    for (let i = 0; i < P.count; i++) { const y = W[3 * i + 1], c = col.get(C[i]); if (c[1] - c[0] > 2 && y - c[0] < 1) continue; const k = K[i] = C[i] + ',' + Math.round(y * 10); if (!up.has(k)) up.set(k, k); }
    for (let t = 0; t < n; t += 3) { const q = [0, 1, 2].map((e) => (I ? I.getX(t + e) : t + e)).filter((e) => K[e]); for (let e = 1; e < q.length; e++) if (Math.abs(W[3 * q[e] + 1] - W[3 * q[0] + 1]) < 4) up.set(find(K[q[e]]), find(K[q[0]])); } }
  const B = new Map(); for (const { C, K, W } of data) K.forEach((k, i) => { if (!k) return; const r = find(k), x = W[3 * i], y = W[3 * i + 1], z = W[3 * i + 2], f = col.get(C[i])[0]; let b = B.get(r); if (!b) B.set(r, b = { x0: x, x1: x, z0: z, z1: z, top: y, foot: 1e9, d: Infinity });
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); b.top = Math.max(b.top, y); if (y - f > 2) b.foot = Math.min(b.foot, f); b.d = Math.min(b.d, Math.hypot(x - centre.x, z - centre.z)); });
  let n = 0; for (const b of B.values()) { if (groundAt) { let g = 0; for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) g += groundAt(x, z) / 4; b.foot = Math.max(b.foot, g); }   /* (their walls run metres down into the slope: what counts is what stands over the pavement) */ b.h = b.top - b.foot; const area = (b.x1 - b.x0) * (b.z1 - b.z0); if (b.d > opt.R || !(b.h >= opt.lo && b.h <= opt.hi) || area < opt.area) continue;
    const q = Math.abs(Math.sin(Math.round(b.x0) * 12.9898 + Math.round(b.z0) * 78.233) * 43758.5453) % 1, want = opt.floors[Math.floor(q * opt.floors.length)] * FLOOR; b.add = Math.max(0, Math.round((want - b.h) / FLOOR)) * FLOOR; if (b.add) n++; }
  for (const { m, P, K, W } of data) { let hit = false; const inv = m.matrixWorld.clone().invert(); for (let i = 0; i < P.count; i++) { const b = K[i] && B.get(find(K[i])); if (!b || !b.add) continue; v.set(W[3 * i], W[3 * i + 1] + b.add, W[3 * i + 2]).applyMatrix4(inv); P.setXYZ(i, v.x, v.y, v.z); hit = true; }
    if (hit) { P.needsUpdate = true; if (P.isInterleavedBufferAttribute) P.data.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); } }
  return n;
}

export function dressCity(THREE, group, centre, seed) {
  setGroundOrigin(centre.x, centre.z);
  const rng = mulberry32(seed);
  const facade = facadeTex(THREE, rng), facadeN = facadeNormals(THREE), tarmac = tarmacTex(THREE, rng);
  const plainMats = new Map(), ridges = [], greens = [];
  group.updateMatrixWorld(true);
  group.traverse((m) => {
    if (!m.isMesh) return;
    const name = m.name || '', mats = Array.isArray(m.material) ? m.material : [m.material];
    if (/^buildings/.test(name)) {
      m.castShadow = m.receiveShadow = true;
      mats.forEach((mt, gi) => {
        // plain walls and the city build's stone walls (its 128 px facade had black holes for windows) both take the ashlar facade;
        // the stone walls keep their own tint (red and blond sandstone), the plain ones are lifted out of their dark tint
        if (mt && /roof/.test(mt.name || '')) {   // Welsh slate in courses running along each pitch (graphics review r15: "flat untextured roofs")
          const geo = m.geometry, grp = Array.isArray(m.material) ? geo.groups.find((g) => (g.materialIndex ?? 0) === gi) : { start: 0, count: geo.index ? geo.index.count : geo.attributes.position.count }; if (!grp) return;
          roofUVs(THREE, m, grp);
          ridgeEdges(THREE, m, grp, ridges);
          let rm = plainMats.get(mt); if (!rm) { rm = new THREE.MeshStandardMaterial({ name: 'mat_roof_slate', map: slateTex(THREE, rng), color: 0xe8e6e2, roughness: 0.68, metalness: 0, envMapIntensity: 0.5 }); plainMats.set(mt, rm); }
          if (Array.isArray(m.material)) m.material[gi] = rm; else m.material = rm;
          return;
        }
        const stone = /wall_stone/.test(mt && mt.name || '');
        if (!mt || !(stone || /wall_plain/.test(mt.name || ''))) return;
        const geo = m.geometry, all = { start: 0, count: geo.index ? geo.index.count : geo.attributes.position.count };
        let grp = Array.isArray(m.material) ? geo.groups.find((g) => (g.materialIndex ?? 0) === gi) : all; if (!grp) return;
        // most city blocks have no roof material: their pitches came in as wall, so the facade (windows and all) was stretched
        // up each slope as flat orange triangles (graphics review r57). The sloped faces are split off and slated.
        const sl = splitSloped(THREE, m, grp, centre);
        if (sl) {
          if (!Array.isArray(m.material)) { m.material = [mt]; geo.clearGroups(); grp = { start: 0, count: sl.start, materialIndex: 0 }; geo.groups.push(grp); }
          else grp.count = sl.start - grp.start;
          let rm = plainMats.get('slate'); if (!rm) { rm = new THREE.MeshStandardMaterial({ name: 'mat_roof_slate', map: slateTex(THREE, rng), color: 0xe8e6e2, roughness: 0.68, metalness: 0, envMapIntensity: 0.5 }); plainMats.set('slate', rm); }
          let ri = m.material.indexOf(rm); if (ri < 0) { ri = m.material.length; m.material.push(rm); }
          const sg = { start: sl.start, count: sl.count, materialIndex: ri }; geo.groups.push(sg); roofUVs(THREE, m, sg);
          ridgeEdges(THREE, m, sg, ridges);
        }
        const verts = wallUVs(THREE, m, grp); if (!stone) liftColours(THREE, geo, verts); else weatherStone(THREE, geo, verts);
        let nm = plainMats.get(mt); if (!nm) { nm = new THREE.MeshStandardMaterial({ name: stone ? 'mat_wall_stone_dressed' : 'mat_wall_plain_dressed', map: facade, normalMap: facadeN, normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 12 });   /* (pushed back behind the glass and trim built 2 - 3 cm proud of it: a strip of its masonry won the depth test inside a shop window 25 m off - blind reviews r267) */ facadeParallax(THREE, nm, facadeN && facadeN.userData.height, centre); plainMats.set(mt, nm); }
        if (Array.isArray(m.material)) m.material[gi] = nm; else m.material = nm;
      });
    } else if (/^(roads|terrain|green|rail|water)/.test(name)) {
      m.receiveShadow = true;
      /* some park tiles come in without normals, which a lit material shades pure black whatever its colour
       * (graphics review r26: "a black void under the plaza edge, a hole in the world") */
      if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
      if (/^terrain/.test(name)) {
        // the vertex tint is landuse colour (olive in the built-up core); near the entrance it is tarmac, back lanes and yards
        // (paved like the forecourt: tarmac here met the forecourt's flags in a hard seam across the view)
        groundUVs(THREE, m, PAVE_M);
        m.material = new THREE.MeshStandardMaterial({ name: 'mat_terrain_dressed', map: paving(THREE, rng), color: 0xd4d0c8, roughness: 0.92 }); pavingWear(m.material);
      } else if (/^green/.test(name)) {   // park grass: tufted, patchy, with worn edges (graphics review r16: "the grass is a flat green pad")
        groundUVs(THREE, m, 3);
        m.material = new THREE.MeshStandardMaterial({ name: 'mat_grass_dressed', map: grassTex(THREE, rng), color: 0xd8d2c4, roughness: 0.95 }); grassWear(m.material); if (!/^green_tree/.test(name)) greens.push(m);
      } else if (/^roads/.test(name)) {
        groundUVs(THREE, m, 4);
        mats.forEach((mt, gi) => {
          if (!mt || !/road|pavement/.test(mt.name || '')) return;
          const nm = mt.clone(); if (/pavement/.test(mt.name)) { nm.map = paving(THREE, rng).clone(); nm.map.repeat.set(4 / PAVE_M, 4 / PAVE_M); pavingWear(nm); } else { nm.map = tarmac; roadWear(nm); }   /* (the same flags as the forecourt, at the same size) */ nm.needsUpdate = true;
          nm.vertexColors = false; nm.color.set(/pavement/.test(mt.name) ? 0xd8d4cc : 0xc8cacf);   /* (asphalt ~0.1 albedo: map x tint was 0.04, a black slab - graphics review r15) */ nm.roughness = /pavement/.test(mt.name) ? nm.roughness : 0.86;   // (the vertex tint is a dark brown; under a map it went near-black and muddy)
          // near the entrance the road layer (built 0.30 / 0.42 m above the terrain) is brought down to the ground the walker stands on, so the forecourt shows
          const drop = /pavement/.test(mt.name) ? 0.40 : 0.255,   /* (road 0.255: it now lies 1.5 cm over the forecourt disc, so the carriageway runs through the square instead of stopping at its edge - graphics review r7) */ P = m.geometry.attributes.position, inv = m.matrixWorld.clone().invert(), v = new THREE.Vector3();
          let moved = false;
          for (let i = 0; i < P.count; i++) {
            v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); const d = Math.hypot(v.x - centre.x, v.z - centre.z); if (d > 32) continue;
            v.y -= drop * (d < 20 ? 1 : (32 - d) / 12) + (/pavement/.test(mt.name) ? 0 : kerbDrop(d));   /* (and the carriageway a kerb's height under the forecourt's flags, which are cut away over it: the two lay level and crossed in a raw diagonal - graphics review r22) */ v.applyMatrix4(inv); P.setXYZ(i, v.x, v.y, v.z); moved = true;
          }
          if (moved) { P.needsUpdate = true; m.geometry.computeBoundingSphere(); }
          if (Array.isArray(m.material)) m.material[gi] = nm; else m.material = nm;
        });
      }
    }
  });
  try { dropMisfitRoofs(THREE, group, centre, ridges); } catch (e) { console.warn('misfit roofs', e); }
  try { const vg = groundVerge(THREE, group, centre); if (vg) group.add(vg); } catch (e) { console.warn('ground verge', e); }
  try { const rc = ridgeCaps(THREE, group, ridges); if (rc) group.add(rc); } catch (e) { console.warn('ridge caps', e); }
  try { group.add(kerbs(THREE, group, centre)); } catch (e) { console.warn('kerbs', e); }
  try { const k = greenKerbs(THREE, greens, centre); if (k) { k.applyMatrix4(group.matrixWorld.clone().invert()); group.add(k); } } catch (e) { console.warn('green kerbs', e); }
  try { group.userData.parkCentre = centre; group.add(parkTrees(THREE, group, rng)); } catch (e) { console.warn('park trees', e); }
}

/** a tree's leaf-card and bark materials (the street's planes and the parks' trees) */
function treeMats(THREE) {
  const lv = leafCardTex(THREE);
    const cardM = new THREE.MeshStandardMaterial({ name: 'mat_leaf_cards', map: lv, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75, color: 0xc4c8bc, vertexColors: true, emissive: 0x8c9a4e, emissiveMap: lv, emissiveIntensity: 0.07 });   /* (the faint glow: light coming through the leaves) */
    const barkT = canvasTex(THREE, 256, 512, (g, w, h) => { const r = mulberry32(31); g.fillStyle = '#77705f'; g.fillRect(0, 0, w, h);   /* a London plane's bark: olive-grey plates flaked off to cream, over fine vertical fissures */
      for (let k = 0; k < 90; k++) { const x = r() * w, y = r() * h, q = r(), c = q < 0.4 ? '#8f8972' : q < 0.65 ? '#a9a184' : q < 0.85 ? '#5e5a4b' : '#6a6b52'; g.fillStyle = c; g.globalAlpha = 0.75; g.beginPath(); for (let a = 0; a < 8; a++) { const t = a / 8 * 6.283, R = (8 + r() * 20); g.lineTo(x + Math.cos(t) * R * 0.7, y + Math.sin(t) * R * 1.5); } g.closePath(); g.fill(); }
      g.globalAlpha = 1; for (let k = 0; k < 420; k++) { const x = r() * w, y = r() * h; g.strokeStyle = r() < 0.6 ? 'rgba(40,34,26,0.35)' : 'rgba(190,182,156,0.22)'; g.lineWidth = 0.8 + r() * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 14 + r() * 50); g.stroke(); } }, { repeat: true, aniso: 4 });
    const bark = new THREE.MeshStandardMaterial({ name: 'mat_bark', map: barkT, bumpMap: barkT, bumpScale: 2.5, roughness: 0.95, vertexColors: true });
  leafEdge(cardM); return { cardM, bark };
}
/** a leaf card seen edge-on is drawn as nothing: the sprig on it squeezed into a line, and against the sky every crown was streaked with long green dashes (reviews r141: "leaf cards smear into diagonal streaks").
 *  By the card's own plane, from the screen derivatives: its normals are the crown's, bent for the shading */
function leafEdge(mt) {
  mt.alphaToCoverage = true;   /* (the cut edge is shared out over the pixel's samples: with the bare alpha test every leaf ended in square steps - street review r271) */
  mt.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `{ vec3 cp = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ); float ne = abs( dot( normalize( cp ), normalize( vViewPosition ) ) ), ca = diffuseColor.a;
  diffuseColor.rgb /= max( ca, 0.3 );   /* the clear ground is black: it bled into every leaf's rim and drew the crown round in dark */
  vec2 lx = dFdx( vMapUv ) * 1024.0, ly = dFdy( vMapUv ) * 1024.0; float lod = max( 0.0, 0.5 * log2( max( dot( lx, lx ), dot( ly, ly ) ) ) );   /* far leaves average with the sky between them and thinned to nothing */
  float cw = clamp( fwidth( ca ), 0.25, 0.8 ); diffuseColor.a = clamp( ( min( 1.0, ca * ( 1.0 + 0.1 * lod ) ) - 0.42 ) / cw + 0.5, 0.0, 1.0 ) * smoothstep( 0.22, 0.5, ne ); if ( diffuseColor.a < 0.12 ) discard; }`)   /* (the leaf's edge is shared out by how much of the pixel it covers: three's own ramp starts at the test and is one texel wide, a hard serrated edge at any distance) */
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;   /* the normal is the crown\'s, whichever side of the card shows: turned about on the backs, half the leaves were lit from the wrong side */')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float bk = saturate( dot( - normal, directLight.direction ) ), fw = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3.0 ); reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 1.1, 1.12, 0.6 ) * ( 0.24 * bk + 0.3 * fw + 0.03 ); }   /* sun through the leaf: yellow-green, brightest looking toward it */
#endif`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vec3( 1.5, 1.55, 1.4 );   /* (the sky lights a leaf from both sides) */'); };
  mt.customProgramCacheKey = () => 'leafedge6'; return mt;
}
/* a street plane, grown not assembled: a flared trunk running on as a leader, boughs spiralling off it and bending up to an egg-shaped crown, twigs off the boughs and leafy
   sprays along the outer half of each. The crown shades itself by depth and height. (Every tree since r86 forked at one point into a goblet of bare stems with a ball of leaves on
   each tip: "lollipop trees", "balloon crowns", round after round to r255) */
function growPlane(THREE, r) {
  let out0, out1; const P = [], N = [], U = [], v3 = (x, y, z) => new THREE.Vector3(x, y, z), Y = v3(0, 1, 0);
      const H = 7.4 + r() * 1.2, h0 = 2.5 + r() * 0.4, RM = 2.0 + r() * 0.3, yc = h0 + (H - h0) * 0.46, cen = v3(0, yc, 0), tips = [];
      const env = (y) => { const t = (y - yc) / (y > yc ? H - yc + 0.1 : yc - h0 + 0.75); return RM * Math.sqrt(Math.max(0, 1 - t * t)); };
      const tube = (pts, rad, S) => { const ring = []; let u = v3(1, 0, 0), len = 0;
        pts.forEach((p, i) => { const d = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(), a = v3().crossVectors(d, u).normalize(); u = v3().crossVectors(a, d).normalize(); if (i) len += p.distanceTo(pts[i - 1]);
          ring.push(Array.from({ length: S + 1 }, (_, k) => { const t = k / S * 6.28319, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(a, Math.sin(t)); return [p.clone().addScaledVector(n, rad[i] * (S > 8 && i < 5 ? 1 + 0.2 * (1 - i / 5) * Math.cos(5 * t + H * 9) + 0.05 * Math.cos(3 * t + i) : 1)), n, k / S, len / 1.6]; })); });
        for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < S; k++) for (const q of [ring[i][k], ring[i][k + 1], ring[i + 1][k + 1], ring[i][k], ring[i + 1][k + 1], ring[i + 1][k]]) { P.push(q[0].x, q[0].y, q[0].z); N.push(q[1].x, q[1].y, q[1].z); U.push(q[2] * Math.max(1, Math.round(rad[0] * 8)), q[3]); } };
      const lean = v3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3), axis = (y) => v3(lean.x * Math.sin(y / H * 3) + 0.035 * Math.sin(y * 1.9 + H * 5), y, lean.z * Math.sin(y / H * 2.4) + 0.035 * Math.sin(y * 1.6 + H * 3));   /* (and never quite straight) */
      tube([0, 0.09, 0.24, 0.5, 0.95, 1.6, h0 - 0.1, h0 + 0.5, h0 + 1.4, h0 + 2.6, H - 0.7].map(axis), [0.37, 0.3, 0.25, 0.22, 0.2, 0.188, 0.19, 0.155, 0.12, 0.075, 0.02], 14); tips.push(axis(H - 0.6), axis(H - 1.1));
      const nB = 15; for (let b = 0; b < nB; b++) { const f = b / (nB - 1), y = h0 + 0.05 + f * (H - h0 - 1.5), a = b * 2.39996 + r() * 0.5, rise = 0.5 + 0.5 * f + r() * 0.2, p0 = axis(y); let L = 0.6;
        const out = v3(Math.cos(a), 0, Math.sin(a)); for (let k = 0; k < 30 && L < env(p0.y + L * rise * 0.75) * 0.9; k++) L += 0.1;
        const at = (t) => p0.clone().addScaledVector(out, L * t).addScaledVector(Y, L * rise * (0.35 * t + 0.4 * t * t)), r0 = (0.03 + 0.022 * L * (1 - 0.3 * f)) * (1.5 - 0.5 * f);
        tube([0, 0.33, 0.66, 1].map(at), [r0, r0 * 0.75, r0 * 0.5, r0 * 0.2], 7); tips.push(at(1), at(0.82), at(0.6));
        for (let k = 0; k < 6; k++) { const t = 0.32 + 0.12 * k + r() * 0.06, q = at(Math.min(1, t)), sd = k % 2 ? 1 : -1, aa = a + sd * (0.7 + r() * 0.6), l = (0.55 + r() * 0.5) * (1.15 - 0.5 * t) * Math.min(1.3, L * 0.7), e = q.clone().add(v3(Math.cos(aa) * l, (r() - 0.25) * l * 0.8, Math.sin(aa) * l)), m = q.clone().lerp(e, 0.55).addScaledVector(Y, 0.05);
          tube([q, m, e], [r0 * 0.4, r0 * 0.26, 0.006], 5); tips.push(e, m); } }
      { const g = new THREE.BufferGeometry(), WC = []; for (let i = 0; i < P.length; i += 3) { const y = P[i + 1], q = Math.hypot(P[i], P[i + 2]), k = (0.62 + 0.38 * Math.min(1, y / 0.7)) * (y < h0 - 0.4 ? 1 : 0.5 + 0.35 * Math.min(1, q / env(y) || 1) + 0.15 * Math.max(0, (h0 - y) / 0.4)); WC.push(k, k * (y < 0.7 ? 1.02 : 1), k * 0.97); }   /* (green and damp at the foot, in the crown's own shade above) */
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(WC, 3)); out0 = g; }
      { const CP = [], CN = [], CU = [], CC = [], d = v3(), n = v3(), t1 = v3(), t2 = v3(), c = v3();
        for (const tp of tips) for (let k = 0; k < 14; k++) { c.set(r() - 0.5, r() - 0.55, r() - 0.5).multiplyScalar(0.72).add(tp); d.subVectors(c, cen); const e = Math.max(0.3, env(c.y)), dep = Math.min(1.1, Math.hypot(d.x, d.z) / e), hi = Math.max(0, Math.min(1, (c.y - h0) / (H - h0)));
          /* (twice as many sprays at two thirds the size: a leaf came out a hand and a half across, "coarse, smeared, similar cards" - reviews r151, both) */ const sz = 0.165 + r() * 0.12, lit0 = (0.36 + 0.64 * Math.max(dep * dep, Math.max(0, hi - 0.55) * 1.9)) * (0.72 + 0.4 * hi) * (0.9 + r() * 0.2), hj = (r() - 0.5) * 0.14 + 0.13 * (dep - 0.6); d.normalize();
          n.set(r() - 0.5, r() * 0.9 + 0.1, r() - 0.5).addScaledVector(d, 0.45).normalize(); t1.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); t2.crossVectors(n, t1).multiplyScalar(sz); t1.multiplyScalar(sz);
          /* lit by the clump it hangs in, not card by card: each corner's normal leans out from the clump's own middle, and the underside of a clump is dark, so the crown is a heap of rounded masses with shade between ("flat jagged cards ... little depth") */ const sn = v3(), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
          for (const i of [0, 1, 2, 0, 2, 3]) { const [a_, b_] = q[i], dr = -0.12 * sz * (a_ * a_ + b_ * b_), px = c.x + t1.x * a_ + t2.x * b_, py = c.y + t1.y * a_ + t2.y * b_ + dr, pz = c.z + t1.z * a_ + t2.z * b_, lit = lit0 * Math.max(0.5, Math.min(1.25, 0.92 + 0.75 * (py - tp.y))); CP.push(px, py, pz); sn.set(px - tp.x, py - tp.y + 0.08, pz - tp.z).multiplyScalar(1.7).addScaledVector(d, 0.6).addScaledVector(Y, 0.15).addScaledVector(n, 0.12).normalize(); CN.push(sn.x, sn.y, sn.z); CU.push(a_ * 0.5 + 0.5, b_ * 0.5 + 0.5); CC.push(lit * (1 + hj), lit, lit * (1 - hj)); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(CP, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(CN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(CU, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3));
        out1 = g; }
  return { wood: out0, leaves: out1, H, R: RM };
}

/* the city model's park trees (green_tree_*) were 30-triangle cones and balls in the grass material: "low-poly green blobs" in every street shot
   that looks past the square (blind reviews r145, r146). Each one is swapped, at its own size and place, for a trunk, a dark crown core and a
   shell of leaf cards in the street trees' sprig texture, shaded top-lit; all of them merged into three meshes. Broadleaves within PARK_GROWN m are the street's own
   grown trees, three of them instanced at each one's size and turned about: as cored shells they stood in the squares as balls on posts (blind reviews r265, r266) */
export const PARK = { grown: 150 };   /* (a phone grows fewer: index.js) */
function parkTrees(THREE, group, rng) {
  const found = []; group.traverse((m) => { if (m.isMesh && /^green_tree/.test(m.name || '')) found.push(m); });
  const G = new THREE.Group(); G.name = 'street_park_trees'; if (!found.length) return G;
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), M = new THREE.Matrix4(), box = new THREE.Box3();
  const TP = [], TN = [], CP = [], CN = [], P = [], N = [], U = [], C = [], v = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const push = (g, A, B) => { const q = g.index ? g.toNonIndexed() : g; A.push(...q.attributes.position.array); B.push(...q.attributes.normal.array); };
  const IM = new THREE.Matrix4(), near = group.userData.parkCentre, grown = [];
  for (const m of found) for (let ii = 0, nI = m.isInstancedMesh ? m.count : 1; ii < nI; ii++) {   /* (the city model instances each tree kind across its whole chunk) */
    m.geometry.computeBoundingBox(); M.multiplyMatrices(inv, m.matrixWorld); if (m.isInstancedMesh) { m.getMatrixAt(ii, IM); M.multiply(IM); } box.copy(m.geometry.boundingBox).applyMatrix4(M); m.visible = false;
    if (near && Math.hypot((box.min.x + box.max.x) / 2 - near.x, (box.min.z + box.max.z) / 2 - near.z) > 260) continue;   /* (past the far city's ring nothing is drawn) */
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, y0 = box.min.y, H = Math.max(2, box.max.y - y0), R = Math.max(0.8, Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2);
    if (near && !/conifer/.test(m.name) && Math.hypot(cx - near.x, cz - near.z) < PARK.grown) { grown.push([cx, y0, cz, H, R]); continue; }
    const conifer = /conifer/.test(m.name), ch = conifer ? 0.12 : 0.38, cy = y0 + H * (conifer ? 0.55 : 0.64), rv = H * (conifer ? 0.45 : 0.36), rh = R * (conifer ? 0.75 : 0.95);
    push(new THREE.CylinderGeometry(Math.max(0.08, R * 0.07), Math.max(0.12, R * 0.11), H * (ch + 0.3), 7).translate(cx, y0 + H * (ch + 0.3) / 2, cz), TP, TN);
    const core = new THREE.IcosahedronGeometry(1, 1); core.scale(rh * 0.72, rv * 0.72, rh * 0.72); core.translate(cx, cy, cz); push(core, CP, CN); core.dispose();
    const n = Math.round(Math.min(260, 70 + rh * rv * 28));
    for (let k = 0; k < n; k++) {
      v.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1); if (v.lengthSq() > 1 || v.lengthSq() < 0.05) { k--; continue; } v.normalize();
      const f = 0.82 + rng() * 0.22, px = cx + v.x * rh * f, py = cy + v.y * rv * f * (conifer ? 1 - 0.5 * Math.max(0, v.y) : 1), pz = cz + v.z * rh * f * (conifer ? 1 : 1);
      const sz = 0.35 + rng() * 0.3, lit = 0.7 + 0.55 * Math.max(0, Math.min(1, v.y * 0.55 + 0.5 + v.x * 0.12)), hj = rng() * 0.16 - 0.08, tint = [lit * (1 + hj * 1.5), lit * (1 + hj * 0.4), lit * (1 - hj)];
      t1.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(v).normalize().multiplyScalar(sz); t2.crossVectors(v, t1).normalize().multiplyScalar(sz);
      const q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([a_, b_, u_, w_]) => [px + t1.x * a_ + t2.x * b_, py + t1.y * a_ + t2.y * b_, pz + t1.z * a_ + t2.z * b_, u_, w_]);
      for (const i of [0, 1, 2, 0, 2, 3]) { P.push(q[i][0], q[i][1], q[i][2]); N.push(v.x * 0.8, v.y * 0.8 + 0.2, v.z * 0.8); U.push(q[i][3], q[i][4]); C.push(...tint); }
    }
  }
  if (grown.length) { const { cardM, bark } = treeMats(THREE), kinds = [3, 8, 21].map((k) => growPlane(THREE, mulberry32(k))), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    kinds.forEach((T, kk) => { const mine = grown.filter((_, i) => i % 3 === kk); if (!mine.length) return; const wood = new THREE.InstancedMesh(T.wood, bark, mine.length), lf = new THREE.InstancedMesh(T.leaves, cardM, mine.length);
      mine.forEach(([x, y, z, H, R], i) => { const sy = H / (T.H + 0.2), sr = Math.max(0.75 * sy, Math.min(1.35 * sy, R / T.R)); M.compose(v.set(x, y - 0.05, z), q.setFromAxisAngle(Y, rng() * 6.283), t1.set(sr, sy, sr)); wood.setMatrixAt(i, M); lf.setMatrixAt(i, M); const t = 0.86 + rng() * 0.2, h = rng() * 0.12 - 0.06; lf.setColorAt(i, col.setRGB(t * (1 + h), t, t * (1 - h))); });
      for (const o of [wood, lf]) { o.castShadow = o.receiveShadow = true; o.name = 'street_park_grown'; o.computeBoundingSphere(); G.add(o); } }); }
  if (!TP.length) return G;
  const mk = (pos, nrm, mat, extra) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); if (extra) extra(g); const o = new THREE.Mesh(g, mat); o.castShadow = true; o.receiveShadow = true; G.add(o); return o; };
  mk(TP, TN, new THREE.MeshStandardMaterial({ name: 'mat_bark', color: 0x4a3f35, roughness: 0.95 }));
  mk(CP, CN, new THREE.MeshStandardMaterial({ name: 'mat_leaves', color: 0x4d5a36, roughness: 1, map: leafTex(THREE) }));
  mk(P, N, leafEdge(new THREE.MeshStandardMaterial({ name: 'mat_leaf_cards', map: leafCardTex(THREE), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, color: 0xc8ccb8, vertexColors: true })),
    (g) => { g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); });
  return G;
}

/* Stone trim in relief on the dressed tenement walls near the entrance (graphics review r14: "flat-faced boxes with painted
   windows, no cornices or sills"): a projecting sill under every window of the facade texture, a string course along each storey
   and a moulded cornice at the eaves, laid to the texture's own layout (two 3.4 m bays a storey, window 0.93-2.47 m along a bay
   and 0.74-2.79 m up it, string course 0.11-0.27 m up). Walls are found as runs of coplanar wall triangles. */
const SHOP_COL = [[0.03, 0.12, 0.06], [0.22, 0.03, 0.04], [0.03, 0.05, 0.16], [0.02, 0.02, 0.02], [0.02, 0.13, 0.13], [0.2, 0.1, 0.02]];   /* fascia paint (linear): bottle green, maroon, navy, black, teal, brown */
let shopN = 0, shopBay = 0;   /* (a running count of bays over every wall: the name was (shopN * 3 + bays) % 8, restarted per wall, and two walls at a corner both read PHARMACY side by side - blind review r147) */
/* the room behind each shop's glass, by the name over it (shopSigns' order): 0 shelving, 1 a menu board over a counter, 2 clothes rails, 3 a barber's mirrors
   (blind reviews r138 - r142: "bookshelves in every shop, including the bakery and pharmacy") */
const SHOP_KIND = [0, 1, 11, 7, 4, 3, 5, 1, 9, 2, 8, 6, 11, 2, 10, 1];
/* shop windows: interior mapping. Each pane traces the view ray into a virtual room 3 m deep behind the glass (back wall with
   stocked shelves, side walls, floor, ceiling with a light strip, a counter) and mixes in a sky reflection by Fresnel, so the
   frontage has depth that moves with the eye. The plate glass was a dark slab before (blind graphics review r30, r31: "the
   shop windows show no interiors") */
/** tenement windows' stone reveal (shopInteriorMat): depth behind the architrave's face (m), sash frame width (m), shade of jambs, sill and soffit, darkening at the back */
export const REVEAL = { depth: 0.24, frame: 0.07, jamb: 0.72, sill: 0.92, soffit: 0.45, ao: 0.55 };
/* the shops' insides, painted: for each trade a back wall, a middle (counter, tables, chairs) and the window's own display, each a 3.4 m square (floor to ceiling), x to the viewer's right. Drawn in
   the shader by formula, every edge was one pixel hard and each thing a flat cut-out ("jagged, pixelated goods", "dim": the street reviews to r271). Painted they are mipped, so clean at any distance,
   and carry shading, labels and price tickets. Layer = 3 * kind + depth; premultiplied by alpha, so a cut-out's rim takes no dark fringe */
export const SHOP_ART = { px: 512, m: 3.4, kinds: 12 };
let _shopArt = null, _shopArtT = null;
export function shopArt(THREE) {
  if (_shopArt && _shopArtT === THREE) return _shopArt; if (typeof document === 'undefined') return null;
  const N = SHOP_ART.px, K = N / SHOP_ART.m, NL = SHOP_ART.kinds * 3, data = new Uint8Array(N * N * 4 * NL), cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true });
  let r = null; const X = (x) => x * K, Y = (y) => N - y * K, pick = (a) => a[(r() * a.length) | 0], shade = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, v * k | 0)); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(X(x), Y(y + h), X(w), X(h)); };
  const grad = (x0, y0, x1, y1, S) => { const q = g.createLinearGradient(X(x0), Y(y0), X(x1), Y(y1)); S.forEach(([t, c]) => q.addColorStop(t, c)); return q; };
  const cyl = (x, y, w, h, c) => R(x, y, w, h, grad(x, 0, x + w, 0, [[0, shade(c, 0.5)], [0.3, shade(c, 1.2)], [0.62, shade(c, 0.95)], [1, shade(c, 0.45)]]));   /* a tin, a jar, a pail: round */
  const bx = (x, y, w, h, c) => { R(x, y, w, h, grad(0, y, 0, y + h, [[0, shade(c, 0.72)], [1, shade(c, 1.1)]])); R(x, y + h - 0.008, w, 0.008, shade(c, 1.4)); R(x + w - 0.008, y, 0.008, h, shade(c, 0.6)); };
  const el = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), X(a), X(b), 0, 0, 7); g.fill(); };
  const ball = (x, y, a, b, c) => { const q = g.createRadialGradient(X(x - a * 0.3), Y(y + b * 0.4), 0, X(x), Y(y), X(Math.max(a, b)) * 1.05); q.addColorStop(0, shade(c, 1.35)); q.addColorStop(0.55, c); q.addColorStop(1, shade(c, 0.5)); el(x, y, a, b, q); };
  const poly = (P, c) => { g.fillStyle = c; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.fill(); };
  const line = (P, w, c) => { g.strokeStyle = c; g.lineWidth = X(w); g.lineCap = g.lineJoin = 'round'; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); };
  const T = (x, y, s, h, c, f = 'bold') => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${f} ${X(h)}px Georgia, serif`; g.fillText(s, X(x), Y(y)); };
  const card = (x, y, s) => { bx(x - 0.055, y, 0.11, 0.075, '#f6f1e2'); T(x, y + 0.036, s, 0.055, '#5a1210'); };   /* a price ticket */
  const soft = (x, y, a, b, c) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(X(x), Y(y)); g.scale(X(a), X(b)); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  const shelves = (y0, y1, n, c, back, item) => { R(0, y0, 3.4, y1 - y0, grad(0, y0, 0, y1, [[0, shade(back, 0.55)], [1, back]])); const p = (y1 - y0) / n;
    for (let i = 0; i < n; i++) { const y = y0 + i * p; let x = 0.02; while (x < 3.36) x += item(x, y + 0.03, p - 0.07, i); R(0, y + p - 0.1, 3.4, 0.1, grad(0, y + p - 0.1, 0, y + p, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.5)']])); R(0, y, 3.4, 0.03, shade(c, 1.15)); R(0, y - 0.008, 3.4, 0.01, shade(c, 0.5)); }
    for (let k = 0; k < 4; k++) { R(k * 0.85 - 0.02, y0, 0.04, y1 - y0, shade(c, 0.85)); R(k * 0.85 + 0.02, y0, 0.012, y1 - y0, 'rgba(0,0,0,0.35)'); } };
  const wall = (c, dado, y = 1.0) => { R(0, 0, 3.4, 3.4, grad(0, 0, 0, 3.4, [[0, shade(c, 0.62)], [0.55, c], [1, shade(c, 0.94)]])); if (dado) { R(0, 0, 3.4, y, grad(0, 0, 0, y, [[0, shade(dado, 0.6)], [1, dado]])); R(0, y, 3.4, 0.04, shade(dado, 1.25)); for (let k = 0; k < 17; k++) R(k * 0.2, 0, 0.012, y, 'rgba(0,0,0,0.25)'); } };
  const tiles = (c, s = 0.15) => { R(0, 0, 3.4, 3.4, shade(c, 0.8)); const n = Math.round(3.4 / s), q = 3.4 / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) R(i * q + 0.004, j * q + 0.004, q - 0.008, q - 0.008, shade(c, 0.93 + r() * 0.1)); };
  const lamps = (n, y, c = '#fff2cf') => { for (let i = 0; i < n; i++) { const x = (i + 0.5) * 3.4 / n; line([[x, 3.4], [x, y + 0.08]], 0.008, '#222'); soft(x, y - 0.02, 0.45, 0.4, 'rgba(255,220,150,0.5)'); poly([[x - 0.13, y], [x + 0.13, y], [x + 0.05, y + 0.12], [x - 0.05, y + 0.12]], '#2c3a34'); el(x, y, 0.1, 0.035, c); } };
  const counter = (x, w, c, topc, h = 0.95) => { bx(x, 0, w, h, c); for (let k = 0; k < w / 0.42 - 0.5; k++) { R(x + 0.06 + k * 0.42, 0.14, 0.32, h - 0.3, shade(c, 0.85)); R(x + 0.06 + k * 0.42, 0.14, 0.32, 0.012, shade(c, 1.4)); } R(x - 0.03, h, w + 0.06, 0.045, topc); R(x - 0.03, h - 0.03, w + 0.06, 0.03, 'rgba(0,0,0,0.4)'); };
  const book = (x, y, h, C) => { const w = 0.03 + r() * 0.035, bh = h * (0.66 + r() * 0.3), c = pick(C); R(x, y, w, bh, grad(x, 0, x + w, 0, [[0, shade(c, 0.7)], [0.35, shade(c, 1.25)], [1, shade(c, 0.6)]])); if (r() < 0.6) R(x + 0.005, y + bh * 0.72, w - 0.01, 0.018, '#d9c38a'); return w + 0.003; };
  const bottle = (x, y, h, c, lab) => { const w = h * 0.27, b = h * 0.62; cyl(x, y, w, b, c); poly([[x, y + b], [x + w, y + b], [x + w * 0.66, y + h * 0.76], [x + w * 0.34, y + h * 0.76]], shade(c, 0.9)); cyl(x + w * 0.34, y + h * 0.74, w * 0.32, h * 0.22, c); R(x + w * 0.3, y + h * 0.92, w * 0.4, h * 0.08, lab === '#f2e8cf' ? '#7a1420' : '#c9a24a'); R(x + w * 0.04, y + h * 0.16, w * 0.92, h * 0.28, lab); R(x + w * 0.2, y + h * 0.32, w * 0.6, h * 0.03, '#5a2a20'); R(x + w * 0.2, y + h * 0.05, w * 0.1, b * 0.85, 'rgba(255,255,255,0.4)'); return w; };
  const loaf = (x, y, w, h) => { ball(x + w / 2, y + h * 0.48, w / 2, h * 0.52, pick(['#c98a45', '#b87333', '#a8642c', '#d6a05c'])); for (let k = 0; k < 3; k++) line([[x + w * (0.25 + k * 0.2), y + h * 0.62], [x + w * (0.36 + k * 0.2), y + h * 0.9]], 0.012, 'rgba(255,226,170,0.75)'); };
  const plant = (x, y, s) => { cyl(x - s * 0.22, y, s * 0.44, s * 0.4, '#a4532f'); for (let k = 0; k < 26; k++) { const a = 0.2 + r() * 2.75, l = s * (0.4 + r() * 0.6), c = pick(['#3f6b33', '#5a8a42', '#2f5429', '#78a455']); g.save(); g.translate(X(x), Y(y + s * 0.4)); g.rotate(-a); g.fillStyle = c; g.beginPath(); g.ellipse(X(l * 0.6), 0, X(l * 0.42), X(s * 0.09), 0, 0, 7); g.fill(); g.restore(); } };
  const garment = (x, y, l, c) => { const w = 0.2; line([[x - 0.09, y - 0.06], [x, y], [x + 0.09, y - 0.06]], 0.012, '#8d8d90'); const G = grad(x - w, 0, x + w, 0, [[0, shade(c, 0.55)], [0.35, shade(c, 1.15)], [0.7, shade(c, 0.85)], [1, shade(c, 0.5)]]);
    poly([[x - 0.05, y - 0.03], [x + 0.05, y - 0.03], [x + 0.16, y - 0.09], [x + 0.2, y - 0.09 - l * 0.62], [x + 0.13, y - 0.09 - l * 0.62], [x + 0.12, y - 0.2], [x + 0.135, y - l], [x - 0.135, y - l], [x - 0.12, y - 0.2], [x - 0.13, y - 0.09 - l * 0.62], [x - 0.2, y - 0.09 - l * 0.62], [x - 0.16, y - 0.09]], G); line([[x, y - 0.12], [x, y - l + 0.02]], 0.008, 'rgba(0,0,0,0.4)'); poly([[x - 0.045, y - 0.03], [x + 0.045, y - 0.03], [x, y - 0.2]], 'rgba(240,236,226,0.85)'); };
  const dummy = (x, y, c, tie) => { line([[x, y], [x, y + 0.5]], 0.025, '#6b5a44'); poly([[x - 0.15, y], [x + 0.15, y], [x + 0.02, y + 0.07], [x - 0.02, y + 0.07]], '#4d4031'); const G = grad(x - 0.24, 0, x + 0.24, 0, [[0, shade(c, 0.5)], [0.3, shade(c, 1.25)], [0.65, shade(c, 0.9)], [1, shade(c, 0.45)]]); g.fillStyle = G; g.beginPath(); const Q = (a, b, cx, cy) => g.quadraticCurveTo(X(x + a), Y(y + b), X(x + cx), Y(y + cy)); g.moveTo(X(x - 0.2), Y(y + 0.42)); Q(-0.13, 0.8, -0.19, 1.05); Q(-0.25, 1.2, -0.2, 1.24); Q(-0.1, 1.31, -0.05, 1.33); g.lineTo(X(x + 0.05), Y(y + 1.33)); Q(0.1, 1.31, 0.2, 1.24); Q(0.25, 1.2, 0.19, 1.05); Q(0.13, 0.8, 0.2, 0.42); g.closePath(); g.fill();
    cyl(x - 0.045, y + 1.3, 0.09, 0.09, '#caa67c'); if (tie) { poly([[x - 0.06, y + 1.33], [x + 0.06, y + 1.33], [x, y + 0.9]], '#f1eee6'); poly([[x - 0.02, y + 1.31], [x + 0.02, y + 1.31], [x + 0.025, y + 0.98], [x, y + 0.93], [x - 0.025, y + 0.98]], tie); line([[x - 0.06, y + 1.32], [x - 0.09, y + 1.12], [x, y + 0.9], [x + 0.09, y + 1.12], [x + 0.06, y + 1.32]], 0.02, shade(c, 0.6)); } line([[x, y + 0.9], [x + 0.01, y + 0.44]], 0.008, 'rgba(0,0,0,0.45)'); for (const k of [0.62, 0.74]) el(x + 0.02, y + k, 0.01, 0.01, '#d8c79a'); };
  const pail = (x, y, C) => { const w = 0.24, f = pick(C); for (let k = 0; k < 14; k++) line([[x + (r() - 0.5) * 0.12, y + 0.2], [x + (r() - 0.5) * 0.36, y + 0.42 + r() * 0.1]], 0.012, pick(['#3b6a30', '#4f7f3c'])); for (let k = 0; k < 34; k++) { const a = r() * 6.28, q = Math.sqrt(r()); ball(x + Math.cos(a) * q * 0.2, y + 0.46 + Math.sin(a) * q * 0.14, 0.032, 0.03, r() < 0.2 ? '#4c7a3a' : f); if (r() < 0.4) el(x + Math.cos(a) * q * 0.2, y + 0.46 + Math.sin(a) * q * 0.14, 0.009, 0.009, '#f3dc8a'); } cyl(x - w / 2, y, w, 0.26, '#9aa3a6'); R(x - w / 2 - 0.01, y + 0.25, w + 0.02, 0.018, '#d5dadb'); };
  const bed = (c, h = 0.52) => { R(0, 0.3, 3.4, h - 0.3, grad(0, 0.3, 0, h, [[0, shade(c, 0.5)], [1, c]])); R(0, h - 0.012, 3.4, 0.02, shade(c, 1.35)); };   /* the window's bed: what the display stands on */
  const open = (x, y) => { line([[x - 0.12, y + 0.16], [x, y + 0.26], [x + 0.12, y + 0.16]], 0.006, '#333'); bx(x - 0.17, y, 0.34, 0.17, '#f4efe2'); T(x, y + 0.085, 'OPEN', 0.1, '#9b1c1c'); };
  const CT = ['#b5423a', '#2f5f8a', '#d8b04a', '#4b7d52', '#e6e0d2', '#7a4a6e', '#c97a35', '#3d3f46'], BK = ['#6e2420', '#20385c', '#2a4c33', '#8b7442', '#cfc6ae', '#3a2c40', '#7c4a24', '#a83c2c'], CL = ['#27303f', '#5b4a38', '#6e2530', '#34473a', '#7f8288', '#a08a68', '#1f2226', '#51618a', '#b7ad98'], FL = ['#d43f4d', '#ecc23f', '#f3eee4', '#d07aa8', '#7a5bb0', '#ee8a4a'], GL = ['#1f4a28', '#6d3d12', '#c8b98a', '#4a1018', '#2d5a3a'];
  const A = [
    /* 0 newsagent */ [() => { wall('#d8d0bd'); shelves(0.5, 2.5, 5, '#8a6b48', '#54402c', (x, y, h) => { const w = 0.17 + r() * 0.05, c = pick(CT); bx(x, y, w, h * 0.92, c); R(x + 0.012, y + h * 0.7, w - 0.024, h * 0.15, '#f5f1e6'); ball(x + w / 2, y + h * 0.36, w * 0.3, h * 0.24, pick(CT)); return w + 0.012; }); R(0, 2.55, 3.4, 0.3, '#23406b'); T(1.0, 2.7, 'NEWS', 0.2, '#f6f2e4'); T(2.6, 2.7, 'SWEETS', 0.2, '#f6f2e4'); },
      () => { counter(1.6, 1.7, '#7d5a3a', '#d9cdb4'); bx(2.4, 1.0, 0.4, 0.26, '#30343a'); R(2.44, 1.13, 0.32, 0.1, '#9fd0c0'); for (let k = 0; k < 4; k++) { cyl(1.66 + k * 0.17, 1.0, 0.14, 0.24, pick(FL)); R(1.68 + k * 0.17, 1.24, 0.1, 0.04, '#8a2a2a'); } },
      () => { bed('#a58a62'); for (let k = 0; k < 5; k++) { const x = 0.06 + k * 0.42; bx(x, 0.52, 0.36, 0.1 + r() * 0.12, '#ded8c8'); R(x + 0.02, 0.62, 0.32, 0.05, '#3a3a3a'); T(x + 0.18, 0.565, 'DAILY', 0.05, '#222'); } for (let k = 0; k < 7; k++) { cyl(2.2 + k * 0.165, 0.52, 0.14, 0.27, pick(FL)); R(2.21 + k * 0.165, 0.79, 0.12, 0.045, '#7c2323'); } for (let k = 0; k < 6; k++) { const x = 0.12 + k * 0.22; bx(x, 1.7 + (k % 2) * 0.03, 0.15, 0.21, pick(CT)); } open(2.9, 1.75); }],
    /* 1 cafe */ [() => { wall('#c9785a', '#4a5f55', 1.15); lamps(3, 2.45); for (const x of [0.25, 1.3]) { bx(x, 1.55, 0.85, 0.72, '#6b4a2c'); R(x + 0.035, 1.585, 0.78, 0.65, '#20262a'); T(x + 0.42, 2.12, x < 1 ? 'COFFEE' : 'TODAY', 0.1, '#f2e6c4'); for (let k = 0; k < 6; k++) { R(x + 0.08, 1.98 - k * 0.065, 0.3 + r() * 0.16, 0.018, '#d6d2c2'); R(x + 0.64, 1.98 - k * 0.065, 0.09, 0.018, '#e6b04e'); } } for (const y of [1.5, 1.95]) { R(2.35, y, 0.95, 0.035, '#8b6238'); for (let k = 0; k < 7; k++) { cyl(2.4 + k * 0.13, y + 0.035, 0.09, 0.09, pick(['#f1ece0', '#c94f3a', '#e8c15a', '#f1ece0'])); } } bx(2.3, 1.0, 0.85, 0.42, '#b9bdc0'); for (let k = 0; k < 3; k++) { R(2.42 + k * 0.24, 1.02, 0.1, 0.12, '#23272a'); el(2.47 + k * 0.24, 1.32, 0.03, 0.03, '#e8eef0'); } },
      () => { counter(1.75, 1.6, '#5f7a6c', '#e9e2d2', 1.0); R(1.85, 1.04, 0.9, 0.34, 'rgba(200,225,225,0.35)'); for (let k = 0; k < 5; k++) loaf(1.9 + k * 0.165, 1.05, 0.14, 0.1); for (const x of [0.45, 1.25]) { line([[x, 0.02], [x, 0.72]], 0.03, '#1c1c1c'); el(x, 0.03, 0.18, 0.025, '#1c1c1c'); el(x, 0.74, 0.3, 0.035, '#e8dcc3'); for (const s of [-1, 1]) { line([[x + s * 0.33, 0], [x + s * 0.33, 0.45], [x + s * 0.36, 0.92]], 0.022, '#5d3a20'); line([[x + s * 0.33, 0.45], [x + s * 0.14, 0.45], [x + s * 0.14, 0]], 0.025, '#5d3a20'); } cyl(x - 0.05, 0.76, 0.07, 0.07, '#f4efe4'); } },
      () => { bed('#c8b48c'); plant(0.3, 0.52, 0.42); plant(3.1, 0.52, 0.36); for (const [x, c] of [[0.95, '#8a4a2a'], [1.6, '#f0d9d6'], [2.25, '#e3b85c']]) { line([[x, 0.52], [x, 0.7]], 0.03, '#dedbd2'); el(x, 0.71, 0.19, 0.028, '#efece4'); cyl(x - 0.14, 0.72, 0.28, 0.12, c); R(x - 0.14, 0.82, 0.28, 0.03, '#fbf4ea'); for (let k = 0; k < 5; k++) ball(x - 0.1 + k * 0.05, 0.865, 0.02, 0.02, '#c22f3a'); card(x + 0.02, 0.53, '£3'); } open(2.72, 1.7); }],
    /* 2 clothes */ [() => { wall('#d9cdb6', '#7b5e42', 0.7); for (const x of [0.1, 1.8]) { line([[x, 1.95], [x + 1.45, 1.95]], 0.03, '#c9b274'); for (let k = 0; k < 9; k++) garment(x + 0.1 + k * 0.158, 1.94, 0.72 + r() * 0.3, pick(CL)); } R(0, 2.2, 3.4, 0.04, '#6e5236'); for (let k = 0; k < 11; k++) { const x = 0.06 + k * 0.31; for (let j = 0; j < 3; j++) bx(x, 2.24 + j * 0.065, 0.24, 0.06, pick(CL)); } },
      () => { bx(0.9, 0, 1.6, 0.78, '#6f5238'); R(0.86, 0.78, 1.68, 0.05, '#a98759'); for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) bx(0.96 + k * 0.26, 0.83 + j * 0.055, 0.21, 0.05, pick(CL)); },
      () => { bed('#8d7452', 0.5); dummy(0.42, 0.42, '#27303f', '#8c2733'); dummy(1.25, 0.42, '#6d5a43', '#2f4a6a'); dummy(2.1, 0.42, '#5e6166', '#7a3b52'); dummy(2.95, 0.42, '#33463a', '#b98a3a'); for (const x of [0.84, 1.68, 2.53]) { cyl(x - 0.1, 0.5, 0.2, 0.1, '#e8e0cc'); ball(x, 0.64, 0.12, 0.05, pick(CL)); card(x + 0.13, 0.51, '£45'); } }],
    /* 3 barber */ [() => { tiles('#e6e4da', 0.17); R(0, 0, 3.4, 0.95, grad(0, 0, 0, 0.95, [[0, '#3a1f18'], [1, '#6e3a28']])); R(0, 0.95, 3.4, 0.06, '#e9e2d2'); for (let k = 0; k < 3; k++) { const x = 0.57 + k * 1.133; bx(x - 0.36, 1.2, 0.72, 0.95, '#6a4124'); R(x - 0.31, 1.25, 0.62, 0.85, grad(x - 0.31, 1.25, x + 0.31, 2.1, [[0, '#8fa0a6'], [0.45, '#d3dee0'], [0.5, '#f2f6f6'], [0.56, '#c3d0d3'], [1, '#e9eeee']])); soft(x, 2.32, 0.4, 0.34, 'rgba(255,236,190,0.75)'); ball(x, 2.32, 0.1, 0.1, '#fff0cc'); for (let j = 0; j < 5; j++) cyl(x - 0.3 + j * 0.13, 1.01, 0.055, 0.09 + r() * 0.09, pick(['#2f6f86', '#b5642a', '#e9e4d6', '#3f7d58', '#a02c34'])); } },
      () => { for (let k = 0; k < 3; k++) { const x = 0.57 + k * 1.133;   /* leather and chrome chairs, seen from behind; a customer in the middle one under a striped cape, and the barber beside them */
          const lea = (x0, y0, w, h, q) => { g.fillStyle = grad(x0, 0, x0 + w, 0, [[0, '#1d0a08'], [0.16, '#5a2019'], [0.42, '#7c3226'], [0.7, '#4f1b15'], [1, '#180807']]); g.beginPath(); g.roundRect(X(x0), Y(y0 + h), X(w), X(h), X(q)); g.fill(); g.strokeStyle = 'rgba(214,170,130,0.35)'; g.lineWidth = X(0.007); g.beginPath(); g.roundRect(X(x0 + 0.018), Y(y0 + h - 0.018), X(w - 0.036), X(h - 0.036), X(q * 0.8)); g.stroke(); };
          el(x, 0.05, 0.27, 0.045, '#6f757a'); el(x, 0.065, 0.24, 0.035, '#c3c9cd'); cyl(x - 0.055, 0.07, 0.11, 0.36, '#c9ced2'); cyl(x - 0.075, 0.2, 0.15, 0.05, '#8d9499');
          for (const q of [-1, 1]) { line([[x + q * 0.24, 0.48], [x + q * 0.32, 0.52], [x + q * 0.33, 0.74]], 0.028, '#8e959a'); line([[x + q * 0.235, 0.49], [x + q * 0.315, 0.53], [x + q * 0.325, 0.74]], 0.01, '#eef2f4'); lea(x + q * 0.325 - 0.045, 0.74, 0.09, 0.06, 0.025); }
          lea(x - 0.27, 0.42, 0.54, 0.13, 0.04); R(x - 0.27, 0.41, 0.54, 0.02, '#b9bfc3');
          if (k === 1) { ball(x, 1.44, 0.088, 0.115, '#c99a78'); el(x, 1.475, 0.094, 0.095, '#4a3323'); poly([[x - 0.08, 1.36], [x + 0.08, 1.36], [x + 0.27, 1.24], [x + 0.36, 0.76], [x - 0.36, 0.76], [x - 0.27, 1.24]], grad(x - 0.36, 0, x + 0.36, 0, [[0, '#7f8890'], [0.35, '#e6e9ea'], [0.7, '#c3c9cd'], [1, '#6d767e']])); for (let q = -4; q <= 4; q++) line([[x + q * 0.02, 1.34], [x + q * 0.075, 0.78]], 0.006, 'rgba(40,60,90,0.45)'); }
          lea(x - 0.22, 0.56, 0.44, k === 1 ? 0.5 : 0.62, 0.07); for (const q of [-0.075, 0.075]) line([[x + q, 0.62], [x + q, k === 1 ? 1.0 : 1.12]], 0.008, 'rgba(12,4,3,0.7)'); for (const y of [0.74, 0.92]) { line([[x - 0.18, y], [x + 0.18, y]], 0.006, 'rgba(12,4,3,0.55)'); for (const q of [-0.075, 0.075]) el(x + q, y, 0.011, 0.011, '#c79a6a'); }
          if (k !== 1) { for (const q of [-0.05, 0.05]) line([[x + q, 1.17], [x + q, 1.27]], 0.016, '#c9ced2'); lea(x - 0.125, 1.25, 0.25, 0.13, 0.05); } }
        { const x = 2.2; for (const q of [-0.085, 0.085]) cyl(x + q - 0.075, 0.06, 0.15, 0.82, '#262a33'); for (const q of [-0.09, 0.09]) el(x + q, 0.05, 0.075, 0.035, '#15120f');   /* the barber: a white tunic, sleeves rolled, scissors to the customer's head */
          poly([[x - 0.2, 0.8], [x + 0.2, 0.8], [x + 0.17, 1.1], [x + 0.225, 1.44], [x + 0.08, 1.52], [x - 0.08, 1.52], [x - 0.225, 1.44], [x - 0.17, 1.1]], grad(x - 0.22, 0, x + 0.22, 0, [[0, '#8f979b'], [0.35, '#f3f2ec'], [0.65, '#dcdcd6'], [1, '#858d92']])); line([[x - 0.17, 1.02], [x + 0.17, 1.02]], 0.022, '#5d646a'); line([[x, 1.5], [x + 0.01, 0.82]], 0.006, 'rgba(60,66,72,0.5)');
          line([[x + 0.2, 1.4], [x + 0.27, 1.14], [x + 0.2, 0.92]], 0.085, '#d6d7d2'); line([[x + 0.2, 0.96], [x + 0.17, 0.88]], 0.055, '#b98462'); line([[x - 0.19, 1.4], [x - 0.27, 1.28]], 0.095, '#e9e8e2'); line([[x - 0.27, 1.28], [x - 0.4, 1.44]], 0.055, '#c08a66'); line([[x - 0.4, 1.45], [x - 0.49, 1.5]], 0.012, '#e4e9ec');
          cyl(x - 0.045, 1.49, 0.09, 0.08, '#a87353'); ball(x, 1.66, 0.09, 0.12, '#c08a66'); el(x + 0.005, 1.70, 0.096, 0.095, '#231a15'); el(x + 0.092, 1.65, 0.014, 0.026, '#b57c5a'); } },
      () => { bed('#b9ab90'); const x = 0.32; cyl(x - 0.07, 0.6, 0.14, 0.92, '#f2f0ea'); g.save(); g.beginPath(); g.rect(X(x - 0.07), Y(1.52), X(0.14), X(0.92)); g.clip(); for (let k = -1; k < 8; k++) { line([[x - 0.12, 0.5 + k * 0.16], [x + 0.12, 0.66 + k * 0.16]], 0.036, '#b3202a'); line([[x - 0.12, 0.58 + k * 0.16], [x + 0.12, 0.74 + k * 0.16]], 0.036, '#27408c'); } g.restore(); R(x - 0.07, 0.6, 0.14, 0.92, grad(x - 0.07, 0, x + 0.07, 0, [[0, 'rgba(0,0,0,0.5)'], [0.35, 'rgba(255,255,255,0.25)'], [1, 'rgba(0,0,0,0.5)']])); for (const y of [0.52, 1.5]) cyl(x - 0.09, y, 0.18, 0.09, '#c3a05a'); ball(x, 1.66, 0.08, 0.08, '#d9bb74'); plant(2.95, 0.52, 0.4); bx(1.95, 0.52, 0.42, 0.56, '#26302c'); T(2.16, 1.0, 'CUTS', 0.09, '#f0e6c8'); for (let k = 0; k < 4; k++) { R(1.99, 0.86 - k * 0.08, 0.2, 0.02, '#cfcab8'); R(2.26, 0.86 - k * 0.08, 0.07, 0.02, '#e6b04e'); } for (let k = 0; k < 6; k++) cyl(0.75 + k * 0.17, 0.52, 0.075, 0.13 + r() * 0.1, pick(['#2f6f86', '#c97a2a', '#e9e4d6', '#3f7d58'])); open(1.35, 1.72); }],
    /* 4 books */ [() => { wall('#7b6242'); shelves(0.1, 2.75, 7, '#7a5533', '#3a2817', (x, y, h) => (r() < 0.06 ? 0.08 : book(x, y, h, BK))); },
      () => { bx(0.5, 0, 2.3, 0.7, '#6b4a2c'); R(0.45, 0.7, 2.4, 0.05, '#94693e'); for (let k = 0; k < 9; k++) { const n = 2 + (r() * 5 | 0); for (let j = 0; j < n; j++) bx(0.52 + k * 0.255, 0.75 + j * 0.045, 0.2, 0.042, pick(BK)); } },
      () => { bed('#93734a'); for (let k = 0; k < 9; k++) { const x = 0.05 + k * 0.375, y = 0.54 + (k % 2) * 0.03, c = pick(BK), h = 0.3 + r() * 0.08; poly([[x + 0.03, y], [x + 0.3, y], [x + 0.3, y + 0.03], [x + 0.03, y + 0.03]], '#3a2a18'); bx(x + 0.04, y + 0.03, 0.24, h, c); R(x + 0.07, y + h * 0.75, 0.18, 0.03, '#efe4c4'); R(x + 0.1, y + h * 0.63, 0.12, 0.018, '#efe4c4'); el(x + 0.16, y + h * 0.38, 0.055, 0.06, pick(CT)); } for (let k = 0; k < 4; k++) { const x = 0.35 + k * 0.85; R(x - 0.22, 1.18, 0.44, 0.02, '#c9b48a'); line([[x - 0.2, 1.19], [x - 0.2, 3.4]], 0.006, '#b9b9b9'); line([[x + 0.2, 1.19], [x + 0.2, 3.4]], 0.006, '#b9b9b9'); for (let j = 0; j < 2; j++) { const c = pick(BK); bx(x - 0.2 + j * 0.21, 1.2, 0.18, 0.26, c); R(x - 0.17 + j * 0.21, 1.38, 0.12, 0.025, '#efe4c4'); } } }],
    /* 5 off sales */ [() => { wall('#6e5a40'); shelves(0.35, 2.75, 6, '#8d6a42', '#4a3826', (x, y, h) => bottle(x, y, h * (0.84 + r() * 0.12), pick(GL), pick(['#f2e8cf', '#e8d9a8', '#ddd2c0', '#2a2a2a'])) + 0.012); },
      () => { counter(1.9, 1.45, '#5d4126', '#b99763'); for (let k = 0; k < 3; k++) for (let j = 0; j < 3 - k; j++) { bx(0.1 + j * 0.47 + k * 0.23, k * 0.3, 0.44, 0.28, '#a3814f'); T(0.32 + j * 0.47 + k * 0.23, k * 0.3 + 0.14, 'WINE', 0.09, '#5b2a1c'); } bx(2.4, 1.0, 0.36, 0.24, '#30343a'); },
      () => { bed('#7a5c38'); let x = 0.05; while (x < 3.2) { x += bottle(x, 0.52, 0.38 + r() * 0.06, pick(GL), pick(['#f2e8cf', '#e8d9a8', '#ddd2c0'])) + 0.04; if (r() < 0.2) { card(x + 0.07, 0.53, '£9'); x += 0.18; } } R(0.35, 1.95, 1.1, 0.3, '#7a1622'); T(0.9, 2.1, 'WINES', 0.17, '#f3e3b0'); R(2.0, 1.95, 1.1, 0.3, '#1f4a34'); T(2.55, 2.1, 'BEERS', 0.17, '#f3e3b0'); }],
    /* 6 hardware */ [() => { wall('#c2a878'); for (let j = 0; j < 22; j++) for (let i = 0; i < 42; i++) el(0.04 + i * 0.081, 1.2 + j * 0.075, 0.009, 0.009, 'rgba(70,50,28,0.55)'); shelves(0.1, 1.15, 3, '#8a6a42', '#4b3a25', (x, y, h) => { const w = 0.2, c = pick(CT); cyl(x, y, w, h * 0.86, '#b8bcc0'); cyl(x, y + h * 0.14, w, h * 0.5, c); R(x + 0.04, y + h * 0.3, w - 0.08, h * 0.16, '#f1ecdc'); return w + 0.02; });
      for (let k = 0; k < 13; k++) for (const y of [1.45, 2.0, 2.45]) { const x = 0.12 + k * 0.262, q = r(), hd = pick(['#a3302a', '#8a5a2c', '#2f5a3a', '#c98a2a']), st = '#b9bec4'; if (q < 0.3) { line([[x, y], [x, y + 0.26]], 0.03, hd); R(x - 0.075, y + 0.25, 0.15, 0.055, st); } else if (q < 0.55) { poly([[x - 0.03, y + 0.1], [x + 0.03, y + 0.1], [x + 0.11, y + 0.36], [x - 0.02, y + 0.36]], st); line([[x, y], [x, y + 0.1]], 0.045, hd); } else if (q < 0.8) { line([[x, y], [x, y + 0.14]], 0.042, hd); line([[x, y + 0.14], [x, y + 0.34]], 0.016, st); } else { line([[x, y], [x, y + 0.3]], 0.024, st); g.strokeStyle = st; g.lineWidth = X(0.02); g.beginPath(); g.arc(X(x), Y(y + 0.33), X(0.035), 0.6, 5.7); g.stroke(); } } },
      () => { counter(1.95, 1.4, '#6d5335', '#b8965e'); line([[0.35, 0], [0.55, 2.2]], 0.045, '#c49a5e'); line([[0.75, 0], [0.95, 2.2]], 0.045, '#c49a5e'); for (let k = 0; k < 7; k++) line([[0.38 + k * 0.026, 0.25 + k * 0.28], [0.78 + k * 0.026, 0.25 + k * 0.28]], 0.035, '#a97f49'); for (let k = 0; k < 4; k++) { const x = 1.2 + k * 0.17; line([[x, 0.3], [x + 0.05, 1.6]], 0.022, '#c9a56c'); poly([[x - 0.09, 0], [x + 0.09, 0], [x + 0.05, 0.3], [x - 0.05, 0.3]], pick(['#d2b36a', '#8a3a2a', '#3a6a4a'])); } },
      () => { bed('#8a7350'); for (let k = 0; k < 3; k++) for (let j = 0; j < 4 - k; j++) { const x = 0.08 + j * 0.21 + k * 0.105, c = pick(CT); cyl(x, 0.52 + k * 0.21, 0.19, 0.2, c); R(x + 0.03, 0.57 + k * 0.21, 0.13, 0.08, '#f1ecdc'); } for (let k = 0; k < 3; k++) { cyl(1.15 + k * 0.32, 0.52, 0.26, 0.24, pick(['#9aa3a6', '#a4312c', '#2f5f8a'])); g.strokeStyle = '#c9ced0'; g.lineWidth = X(0.012); g.beginPath(); g.arc(X(1.28 + k * 0.32), Y(0.76), X(0.125), Math.PI, 0); g.stroke(); } for (let k = 0; k < 4; k++) cyl(2.2 + k * 0.17, 0.52, 0.15, 0.13 + k * 0.02, '#b3562f'); bx(2.95, 0.52, 0.36, 0.3, '#8a6a3c'); card(2.72, 0.7, '£8'); for (let k = 0; k < 5; k++) { const x = 0.35 + k * 0.62; line([[x, 3.4], [x, 2.35]], 0.006, '#888'); line([[x - 0.02, 1.85], [x, 2.3]], 0.022, '#b98d54'); poly([[x - 0.08, 1.65], [x + 0.06, 1.65], [x + 0.02, 1.9], [x - 0.05, 1.9]], '#a7adb3'); } open(2.55, 1.3); }],
    /* 7 pharmacy */ [() => { wall('#e8ebe6'); shelves(0.4, 2.35, 6, '#f1f2ee', '#b9c4c0', (x, y, h) => { const w = 0.07 + r() * 0.09, c = pick(['#3f8a68', '#3a6a9c', '#c76a7c', '#d3a13f', '#f4f4f0', '#7aa7bd']), hh = h * (0.5 + r() * 0.4); bx(x, y, w, hh, '#f3f3ee'); R(x, y + hh * 0.35, w, hh * 0.32, c); return w + 0.012; }); soft(1.7, 2.72, 0.5, 0.35, 'rgba(120,240,170,0.4)'); R(1.6, 2.5, 0.2, 0.52, '#1c8a4c'); R(1.44, 2.66, 0.52, 0.2, '#1c8a4c'); },
      () => { counter(1.2, 2.1, '#dfe4e0', '#7fa596'); bx(2.3, 1.0, 0.34, 0.26, '#2f3438'); for (let k = 0; k < 6; k++) bx(1.3 + k * 0.14, 1.0, 0.1, 0.13 + r() * 0.09, pick(['#3f8a68', '#3a6a9c', '#c76a7c', '#f4f4f0'])); },
      () => { bed('#cfd6d2'); for (const [x, c] of [[0.3, '#c2392f'], [0.78, '#2c8a57'], [1.26, '#2f62a8']]) { ball(x, 0.74, 0.17, 0.2, c); el(x - 0.06, 0.8, 0.025, 0.06, 'rgba(255,255,255,0.7)'); cyl(x - 0.04, 0.92, 0.08, 0.12, c); ball(x, 1.08, 0.05, 0.05, '#d9dfe0'); } for (let k = 0; k < 4; k++) for (let j = 0; j < 5 - k; j++) { bx(1.72 + j * 0.17 + k * 0.085, 0.52 + k * 0.13, 0.16, 0.125, '#f4f4f0'); R(1.72 + j * 0.17 + k * 0.085, 0.565 + k * 0.13, 0.16, 0.04, '#3a6a9c'); } bx(2.78, 0.55, 0.46, 0.66, '#f6f7f4'); R(2.78, 1.0, 0.46, 0.21, '#1c8a4c'); T(3.01, 1.1, 'FLU JABS', 0.085, '#ffffff'); ball(3.01, 0.8, 0.1, 0.12, '#d9b49a'); R(2.88, 0.6, 0.26, 0.07, '#3a6a9c'); }],
    /* 8 florist */ [() => { wall('#8fa888', '#5b7358', 0.8); for (let k = 0; k < 260; k++) { const x = r() * 3.4, y = 1.0 + Math.pow(r(), 0.6) * 2.1; el(x, y, 0.05 + r() * 0.05, 0.03 + r() * 0.03, pick(['#3c6034', '#54803f', '#2c4a27', '#7ba05a'])); } for (const y of [1.2, 1.75]) { R(0, y, 3.4, 0.035, '#a98a5e'); for (let k = 0; k < 11; k++) { const x = 0.15 + k * 0.31; cyl(x - 0.055, y + 0.035, 0.11, 0.16, pick(['#e6e0d2', '#5a86a0', '#b5533a', '#cdbb8a'])); for (let j = 0; j < 9; j++) ball(x + (r() - 0.5) * 0.18, y + 0.24 + r() * 0.13, 0.026, 0.026, pick(FL)); } } },
      () => { for (let k = 0; k < 9; k++) pail(0.2 + k * 0.375, 0.42 + (k % 2) * 0.05, FL); bx(0, 0.36, 3.4, 0.07, '#8a6a44'); bx(0, 0, 3.4, 0.36, '#6d5236'); },
      () => { bed('#6f8a62', 0.5); for (let k = 0; k < 8; k++) pail(0.22 + k * 0.425, 0.46, FL); plant(1.7, 0.98, 0.0001); for (const x of [0.55, 1.75, 2.9]) { line([[x, 3.4], [x, 2.35]], 0.008, '#4a3a28'); ball(x, 2.2, 0.17, 0.12, '#6a4a2c'); for (let k = 0; k < 40; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.27; el(x + Math.cos(a) * q, 2.24 + Math.sin(a) * q * 0.75 - 0.05, 0.035, 0.022, pick(['#4a7a3a', '#6a9a4c', '#2f5a2a'])); } for (let k = 0; k < 14; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.24; ball(x + Math.cos(a) * q, 2.2 + Math.sin(a) * q * 0.7, 0.03, 0.03, pick(FL)); } } }],
    /* 9 butcher */ [() => { tiles('#eceae2', 0.17); R(0, 1.12, 3.4, 0.17, '#2f5a4a'); R(0, 2.62, 3.4, 0.05, '#b9bec2'); for (let k = 0; k < 10; k++) { const x = 0.17 + k * 0.34, q = r(), l = 0.55 + r() * 0.35; line([[x, 2.64], [x, 2.52]], 0.014, '#9da3a7'); if (q < 0.35) { ball(x, 2.5 - l * 0.55, 0.12, l * 0.5, '#a8423a'); ball(x + 0.02, 2.5 - l * 0.62, 0.075, l * 0.3, '#c96a58'); el(x - 0.05, 2.5 - l * 0.4, 0.025, l * 0.28, '#efdcc8'); } else if (q < 0.7) for (let j = 0; j < 6; j++) { ball(x - 0.03, 2.46 - j * 0.12, 0.034, 0.066, '#a85a44'); ball(x + 0.04, 2.42 - j * 0.12, 0.034, 0.066, '#b8664c'); } else { ball(x, 2.5 - l * 0.45, 0.1, l * 0.42, '#d9a27c'); line([[x - 0.08, 2.5 - l * 0.4], [x + 0.08, 2.5 - l * 0.5]], 0.012, '#f3e6cc'); } } },
      () => { counter(0.2, 3.0, '#e4e2da', '#c9ced0', 0.92); R(0.2, 0.96, 3.0, 0.36, 'rgba(205,228,228,0.3)'); R(0.2, 1.31, 3.0, 0.02, '#dfe6e6'); for (let k = 0; k < 7; k++) { const x = 0.28 + k * 0.42; R(x, 0.965, 0.36, 0.025, '#f4f4f0'); for (let j = 0; j < 4; j++) ball(x + 0.05 + j * 0.085, 1.02, 0.045, 0.035, pick(['#b23a34', '#c65a48', '#8f2a28', '#d9917a'])); } },
      () => { bed('#e6e6e0', 0.56); for (let k = 0; k < 6; k++) { const x = 0.06 + k * 0.565; R(x, 0.57, 0.48, 0.03, '#f8f8f4'); const q = k % 3; if (q === 0) for (let j = 0; j < 7; j++) { ball(x + 0.05 + j * 0.062, 0.63, 0.036, 0.05, '#b8604a'); ball(x + 0.08 + j * 0.055, 0.69, 0.034, 0.045, '#c4705a'); } else if (q === 1) for (let j = 0; j < 4; j++) { ball(x + 0.08 + j * 0.105, 0.65, 0.07, 0.055, '#a32c2a'); line([[x + 0.03 + j * 0.105, 0.69], [x + 0.13 + j * 0.105, 0.685]], 0.014, '#f1ddcb'); } else { ball(x + 0.24, 0.7, 0.19, 0.13, '#c07a54'); line([[x + 0.1, 0.72], [x + 0.38, 0.7]], 0.01, '#f3e6cc'); line([[x + 0.12, 0.65], [x + 0.36, 0.64]], 0.01, '#f3e6cc'); } for (let j = 0; j < 7; j++) el(x + r() * 0.48, 0.6, 0.03, 0.02, '#4c8a3c'); card(x + 0.4, 0.62, pick(['£4', '£6', '£9'])); } line([[0, 2.35], [3.4, 2.35]], 0.02, '#b9bec2'); for (const x of [0.4, 0.7, 2.6, 2.95]) for (let j = 0; j < 5; j++) { ball(x - 0.035, 2.24 - j * 0.12, 0.034, 0.064, '#a8553f'); ball(x + 0.035, 2.2 - j * 0.12, 0.034, 0.064, '#bb6a50'); } }],
    /* 10 jeweller */ [() => { wall('#26304e', '#1c2338', 0.9); for (let k = 0; k < 3; k++) { const x = 0.12 + k * 1.133; bx(x, 1.2, 0.9, 1.15, '#7a5c34'); R(x + 0.05, 1.25, 0.8, 1.05, grad(0, 1.25, 0, 2.3, [[0, '#a89468'], [1, '#fdf2cf']])); for (let j = 0; j < 3; j++) { R(x + 0.05, 1.25 + j * 0.35, 0.8, 0.015, '#e9f2f0'); for (let i = 0; i < 6; i++) { const q = x + 0.12 + i * 0.13, y = 1.27 + j * 0.35; if (r() < 0.5) { cyl(q - 0.03, y, 0.07, 0.14, pick(['#d9b550', '#dfe3e6'])); } else { cyl(q - 0.035, y, 0.08, 0.09, '#2a2436'); ball(q, y + 0.11, 0.025, 0.025, '#ffe39a'); } } } } lamps(3, 2.6); },
      () => { bx(0.5, 0, 2.4, 0.6, '#3a2a1c'); R(0.5, 0.6, 2.4, 0.38, 'rgba(225,238,238,0.4)'); R(0.47, 0.98, 2.46, 0.025, '#e9f0f0'); for (let k = 0; k < 9; k++) bx(0.56 + k * 0.26, 0.6, 0.2, 0.05, k % 2 ? '#5a1c2c' : '#22304e'); },
      () => { bed('#5a1c30', 0.54); for (let k = 0; k < 7; k++) { const x = 0.25 + k * 0.48, c = k % 2 ? '#e6ddcc' : '#2a3358', h = 0.3 + r() * 0.12; g.fillStyle = grad(x - 0.12, 0, x + 0.12, 0, [[0, shade(c, 0.6)], [0.35, shade(c, 1.2)], [1, shade(c, 0.55)]]); g.beginPath(); g.moveTo(X(x - 0.13), Y(0.54)); g.quadraticCurveTo(X(x - 0.13), Y(0.54 + h * 0.7), X(x - 0.045), Y(0.54 + h * 0.8)); g.lineTo(X(x - 0.04), Y(0.54 + h)); g.lineTo(X(x + 0.04), Y(0.54 + h)); g.lineTo(X(x + 0.045), Y(0.54 + h * 0.8)); g.quadraticCurveTo(X(x + 0.13), Y(0.54 + h * 0.7), X(x + 0.13), Y(0.54)); g.fill(); g.strokeStyle = '#f0c85a'; g.lineWidth = X(0.012); g.beginPath(); g.arc(X(x), Y(0.54 + h * 0.76), X(0.065), 0.1, 3.04); g.stroke(); ball(x, 0.54 + h * 0.76 - 0.075, 0.018, 0.022, pick(['#d8313a', '#3aa0d8', '#fff2c0', '#48b070'])); for (let j = 0; j < 2; j++) { bx(x + 0.16 + j * 0.09, 0.545, 0.075, 0.06, '#22283c'); el(x + 0.197 + j * 0.09, 0.61, 0.02, 0.012, '#f3cf68'); } } ball(1.7, 2.0, 0.24, 0.24, '#b98d3c'); el(1.7, 2.0, 0.2, 0.2, '#f8f3e4'); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; line([[1.7 + Math.sin(a) * 0.15, 2 + Math.cos(a) * 0.15], [1.7 + Math.sin(a) * 0.18, 2 + Math.cos(a) * 0.18]], 0.012, '#222'); } line([[1.7, 2], [1.76, 2.08]], 0.018, '#222'); line([[1.7, 2], [1.62, 2.12]], 0.012, '#222'); line([[1.7, 2.24], [1.7, 3.4]], 0.012, '#7a5c24'); }],
    /* 11 bakery, delicatessen */ [() => { wall('#c9a878'); lamps(3, 2.75); shelves(0.95, 2.5, 4, '#9a6e40', '#6a4c2e', (x, y, h) => { const w = 0.2 + r() * 0.12; if (r() < 0.12) { bx(x, y, w, h * 0.5, '#8a6238'); loaf(x + 0.02, y + h * 0.4, w - 0.04, h * 0.4); } else loaf(x, y, w, h * (0.5 + r() * 0.25)); return w + 0.02; }); R(0, 0, 3.4, 0.95, grad(0, 0, 0, 0.95, [[0, '#4d3420'], [1, '#85603a']])); },
      () => { counter(0.7, 2.6, '#8a6440', '#e2d3b4'); for (let k = 0; k < 6; k++) { const x = 0.8 + k * 0.42; bx(x, 0.98, 0.34, 0.1, '#a67c4a'); for (let j = 0; j < 4; j++) loaf(x + 0.02 + j * 0.075, 1.06, 0.09, 0.09); } bx(2.5, 1.0, 0.0001, 0.0001, '#30343a'); },
      () => { bed('#c39a62'); for (let k = 0; k < 4; k++) { const x = 0.12 + k * 0.85; bx(x, 0.52, 0.42, 0.11, '#9a6f3e'); for (let j = 0; j < 8; j++) line([[x + 0.03 + j * 0.05, 0.53], [x + 0.055 + j * 0.05, 0.62]], 0.012, '#6b4a26'); for (let j = 0; j < 4; j++) loaf(x + 0.01 + j * 0.095, 0.61, 0.13, 0.12); for (let j = 0; j < 3; j++) loaf(x + 0.05 + j * 0.1, 0.69, 0.13, 0.11); card(x + 0.21, 0.53, '£2'); } for (let k = 0; k < 4; k++) { const x = 0.75 + k * 0.85; el(x, 0.55, 0.15, 0.02, '#f1ede2'); for (let j = 0; j < 5; j++) { ball(x - 0.1 + j * 0.05, 0.585, 0.035, 0.035, pick(['#7a4526', '#f0d2c8', '#e8c06a'])); } line([[x, 0.55], [x, 0.85]], 0.014, '#d8d2c2'); el(x, 0.86, 0.11, 0.016, '#f1ede2'); for (let j = 0; j < 3; j++) ball(x - 0.05 + j * 0.05, 0.89, 0.034, 0.034, pick(['#7a4526', '#f0d2c8', '#c23a3a'])); } open(0.62, 1.75); }],
  ];
  const lin = new Float32Array(256), enc = new Uint8Array(4097); for (let i = 0; i < 256; i++) { const s = i / 255; lin[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); } for (let i = 0; i <= 4096; i++) { const l = i / 4096; enc[i] = Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055)); }
  A.forEach((D, k) => D.forEach((fn, j) => { g.clearRect(0, 0, N, N); for (const o of [-1, 0, 1]) { r = mulberry32(k * 31 + j * 7 + 5); g.save(); g.translate(o * N, 0); fn(); g.restore(); }   /* (thrice, a tile either side: what crosses the edge comes round on the other) */
    const s = g.getImageData(0, 0, N, N).data, at = (k * 3 + j) * N * N * 4; for (let i = 0; i < s.length; i += 4) { const a = s[i + 3] / 255; for (let c = 0; c < 3; c++) data[at + i + c] = enc[lin[s[i + c]] * a * 4096 | 0]; data[at + i + 3] = s[i + 3]; } }));
  const t = new THREE.DataArrayTexture(data, N, N, NL); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  _shopArt = t; _shopArtT = THREE; return t;
}
/* what the glass across the pavement mirrors: 48 m of the street's other side, 18 m high, in afternoon light - tenements, shops, a tree, people, cars, and the sky over them */
let _across = null, _acrossT = null;
function acrossTex(THREE) {
  if (_across && _acrossT === THREE) return _across;
  _acrossT = THREE; return (_across = canvasTex(THREE, 1024, 384, (g, w, h) => { const r = mulberry32(2024), K = w / 48, Y = (y) => h - y * K, R = (x, y, a, b, c) => { g.fillStyle = c; for (const o of [-w, 0, w]) g.fillRect(x * K + o, Y(y + b), a * K, b * K); };
    const sk = g.createLinearGradient(0, 0, 0, h); sk.addColorStop(0, '#7fa6d0'); sk.addColorStop(1, '#dfe8ee'); g.fillStyle = sk; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h * 0.45, a = 40 + r() * 90; for (const o of [-w, 0, w]) { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(255,255,255,0.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(x + o, y); g.scale(a, a * 0.28); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); } }
    let x = 0; for (const [L, H, c, d] of [[13, 10.4, '#d8bd92', '#b99a70'], [9, 13.4, '#b8694a', '#8e4a34'], [4, 0, '', ''], [12, 10.8, '#cdb48c', '#ad9068'], [10, 12.6, '#d9c6a2', '#b59c74']]) { if (H) { R(x, 0, L, H, c); R(x, H - 0.4, L, 0.4, d); for (let s = 4.2; s + 2.2 < H; s += 3.1) { R(x, s - 0.7, L, 0.18, d); for (let u = 0.9; u + 1.4 < L; u += 2.7) { R(x + u - 0.15, s - 0.15, 1.6, 2.2, d); R(x + u, s, 1.3, 1.9, r() < 0.4 ? '#8fa9c0' : '#39434e'); R(x + u, s + 0.9, 1.3, 0.1, '#e8e4da'); } }
        const fc = ['#7a1c22', '#1f3f36', '#1d2d54', '#20201f', '#8a5a1c'][(r() * 5) | 0]; for (let u = 0.3; u + 3 < L; u += 3.3) { R(x + u, 0, 3, 3.3, fc); R(x + u + 0.15, 0.5, 2.7, 2.1, '#4a4438'); R(x + u + 0.3, 0.7, 2.4, 1.2, r() < 0.5 ? '#c9a86a' : '#8a8478'); R(x + u + 0.6, 2.85, 1.8, 0.22, '#e9dcb4'); } for (let k = 0; k < 2; k++) R(x + 2 + k * 5, H, 1, 1.5, d); } x += L; }
    for (const [tx, s] of [[23.7, 1], [41, 0.85]]) { R(tx - 0.15, 0, 0.3, 3, '#4d4234'); for (let k = 0; k < 90; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 2.3 * s; g.fillStyle = r() < 0.45 ? '#7f9a4c' : '#46622f'; g.beginPath(); g.arc((tx + Math.cos(a) * q) * K, Y(5 + Math.sin(a) * q * 1.1), 9, 0, 7); g.fill(); } }
    for (const [cx, c] of [[4.5, '#8c2a2a'], [16, '#31506e'], [31, '#9a9da0'], [37, '#2b2d30']]) { R(cx, 0.35, 4.1, 0.6, c); R(cx + 0.8, 0.95, 2.4, 0.5, '#26313a'); R(cx + 0.9, 1.4, 2.1, 0.1, c); for (const u of [0.55, 2.9]) R(cx + u, 0.05, 0.65, 0.6, '#151515'); }
    for (let k = 0; k < 11; k++) { const px = r() * 48, c = ['#2d3748', '#7a3030', '#d8d2c4', '#3f5a44', '#1f1f22'][(r() * 5) | 0]; R(px, 0, 0.36, 0.8, '#24262c'); R(px - 0.05, 0.75, 0.46, 0.65, c); R(px + 0.08, 1.42, 0.2, 0.24, '#c49a80'); } }, { aniso: 8 }), _across.wrapS = THREE.RepeatWrapping, _across);
}
function shopInteriorMat(THREE, groundY = 0) {
  return new THREE.ShaderMaterial({ name: 'mat_shop_glass', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -6, uniforms: { uArt: { value: shopArt(THREE) }, uAcross: { value: acrossTex(THREE) }, uGy: { value: groundY } },
    vertexShader: `attribute vec4 aRoom; attribute vec4 aFrame; attribute float aSeed; attribute vec3 aStone;
      varying vec4 vRoom; varying vec3 vView; varying vec3 vT; varying vec3 vN; flat varying float vSeed; varying vec3 vStone; varying vec2 vAt;
      void main() { vRoom = aRoom; vSeed = aSeed; vStone = aStone; vec4 wp = modelMatrix * vec4(position, 1.0);
        vT = normalize(mat3(modelMatrix) * vec3(aFrame.x, 0.0, aFrame.y)); vN = normalize(mat3(modelMatrix) * vec3(aFrame.z, 0.0, aFrame.w)); vAt = vec2(dot(wp.xyz, vT), wp.y);
        vView = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    /* (the seed is flat: interpolated over the pane it drifted in its last bits, and the hash blew those up into noise, so every room's curtains, paper and goods
         came out as jagged vertical stripes of a dozen rooms at once - blind reviews r250, r255: "generic window interiors", "flat cards") */
    fragmentShader: `uniform mediump sampler2DArray uArt; uniform sampler2D uAcross; uniform float uGy;
      varying vec4 vRoom; varying vec3 vView; varying vec3 vT; varying vec3 vN; flat varying float vSeed; varying vec3 vStone; varying vec2 vAt;
      float h1(float n) { return fract(sin(n) * 43758.5453); }
      float cv(float x, float w) { return clamp(x / w + 0.5, 0.0, 1.0); }   /* how much of a pixel w wide lies inside an edge x away: every line drawn here goes through it */
      void main() {
        vec3 V = normalize(vView); vec3 d = vec3(dot(V, vT), V.y, dot(V, vN));   /* local: x along the wall, y up, z out of it (into the room is -z) */
        float W = vRoom.z, H = vRoom.w, D = 3.0; vec2 p = vRoom.xy, pw = max(fwidth(vRoom.xy), vec2(1e-4)); float w = max(pw.x, pw.y);
        d.z = min(d.z, -0.05); bool flat_ = vSeed < 0.0; float s1 = h1(vSeed), s2 = h1(vSeed + 3.1), s3 = h1(vSeed + 7.7), cosv = clamp(-d.z, 0.0, 1.0);
        /* the shop's three painted layers (shopArt), where the eye's ray meets each; x to the viewer's right */
        vec2 qF = p + d.xy * (0.42 / -d.z), qM = p + d.xy * (1.4 / -d.z), qB = p + d.xy * (2.6 / -d.z);
        vec2 uF = vec2(W - qF.x + 0.17, 2.9 - qF.y) / 3.4, uM = vec2(W - qM.x + 0.17, 2.9 - qM.y) / 3.4, uB = vec2(W - qB.x + 0.17, 2.9 - qB.y) / 3.4;
        vec2 uFx = dFdx(uF), uFy = dFdy(uF), uMx = dFdx(uM), uMy = dFdy(uM), uBx = dFdx(uB), uBy = dFdy(uB);
        /* what the glass mirrors: the far side of the street 16 m off (acrossTex), the pavement and carriageway before it. Each pane sits a hair out of true, so the picture breaks from pane to pane as it does in old plate */
        float pane = flat_ ? step(W * 0.5, p.x) + 2.0 * step(H * 0.5, p.y) : floor(p.x / (W / 3.0)); vec3 Nn = normalize(vN + vT * (h1(vSeed + pane * 3.3) - 0.5) * 0.03 + vec3(0.0, (h1(vSeed + pane * 5.7) - 0.5) * 0.02, 0.0)), rd = V - 2.0 * dot(V, Nn) * Nn;
        float ro = max(dot(rd, vN), 0.06), hy = flat_ ? max(vAt.y - uGy, 0.5) : p.y + 0.5, rt = 16.0 / ro, ry = hy + rd.y * rt; vec2 ra = vec2(-(vAt.x + dot(rd, vT) * rt) / 48.0, ry / 18.0);
        vec3 refl = texture2D(uAcross, vec2(ra.x, min(ra.y, 0.995))).rgb; if (rd.y < -1e-4) { float go = ro * hy / -rd.y; vec3 gr = mix(vec3(0.25, 0.24, 0.22), vec3(0.085, 0.087, 0.095), smoothstep(3.2, 3.7, go) * (1.0 - smoothstep(12.4, 12.9, go))); refl = mix(refl, gr, 1.0 - smoothstep(15.0, 16.0, go)); }
        /* a tenement window's reveal: the pane spans the architrave's opening at its face, and the ray first crosses a stone recess REVEAL.depth deep -
           jambs, sill and soffit, darkening inwards - to the sash frame and glass at its back. The sashes were boxes 3 cm proud of the wall over a
           pane 1 cm proud, and the windows read as "painted textures with no depth" (blind reviews r180, both) */
        if (flat_) {
          float RD = ${REVEAL.depth.toFixed(3)}, FW = ${REVEAL.frame.toFixed(3)}, tR = -RD / d.z; vec2 h = p + d.xy * tR;
          float tx_ = d.x < -1e-4 ? -p.x / d.x : (d.x > 1e-4 ? (W - p.x) / d.x : 1e9), ty_ = d.y < -1e-4 ? -p.y / d.y : (d.y > 1e-4 ? (H - p.y) / d.y : 1e9);
          float rz = clamp(-d.z * min(tx_, ty_) / RD, 0.0, 1.0), sh = tx_ < ty_ ? ${REVEAL.jamb.toFixed(3)} : (d.y < 0.0 ? ${REVEAL.sill.toFixed(3)} : ${REVEAL.soffit.toFixed(3)});
          vec3 rv = vStone * vec3(0.62, 0.7, 0.82) * sh * mix(1.0, ${REVEAL.ao.toFixed(3)}, rz);
          float e = min(min(h.x, W - h.x), min(h.y, H - h.y)), ao = mix(${REVEAL.ao.toFixed(3)}, 1.0, smoothstep(0.0, 0.18, e)), up = step(H * 0.5, h.y);
          float rs = step(0.86, h1(vSeed + 31.0)) * H * (0.1 + 0.16 * h1(vSeed + 33.0)), op = step(1e-3, rs) * cv(rs - h.y, w);   /* a lower sash pushed up for air, here and there */
          float sash = max(1.0 - cv(e - FW, w), max(1.0 - cv(abs(h.y - H * 0.5) - 0.034, w), (1.0 - cv(abs(h.x - W * 0.5) - 0.016, w)) * (1.0 - op))); sash = max(sash, step(1e-3, rs) * max(1.0 - cv(abs(h.y - rs) - 0.034, w), 1.0 - cv(abs(h.y - H * 0.5 - rs) - 0.022, w)));
          float fh = h1(vSeed + 21.0); vec3 sc = (fh < 0.68 ? vec3(0.52, 0.53, 0.52) : fh < 0.78 ? vec3(0.045, 0.08, 0.055) : fh < 0.87 ? vec3(0.13, 0.06, 0.03) : fh < 0.95 ? vec3(0.5, 0.44, 0.31) : vec3(0.09, 0.13, 0.19)) * mix(0.6, 0.95, cv(e - 0.018, w)) * ao * (1.0 - 0.35 * cv(H * 0.5 - 0.02 - h.y, w) * cv(h.y - H * 0.5 + 0.034, w));
          p = h - vec2(FW); W -= 2.0 * FW; H -= 2.0 * FW;
          float tb = -D / d.z, ts = ((d.x > 0.0 ? W : 0.0) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), tf = ((d.y > 0.0 ? H + 0.35 : -0.5) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
          ts = ts < 0.0 ? 1e9 : ts; tf = tf < 0.0 ? 1e9 : tf; float t = min(tb, min(ts, tf)); vec3 q = vec3(p, 0.0) + d * t; float dep = clamp(-q.z / D, 0.0, 1.0); vec3 c;
          /* a flat: papered walls, a framed picture, carpet, a sofa, curtains, blinds and nets on the glass; the odd lamp lit */
          float lit = step(0.8, h1(vSeed + 11.0)); vec3 paper = mix(vec3(0.72, 0.64, 0.5), vec3(0.55, 0.62, 0.6), s1);
          if (t == tb) { c = paper; vec2 dd = abs(q.xy - vec2(W * (0.3 + 0.3 * s3), 1.25)); c = mix(c, vec3(0.32, 0.22, 0.1), cv(0.32 - dd.x, w) * cv(0.24 - dd.y, w)); c = mix(c, mix(vec3(0.3, 0.38, 0.3), vec3(0.6, 0.5, 0.36), 0.5 + 0.5 * sin(q.y * 9.0 + s2 * 6.0)), cv(0.27 - dd.x, w) * cv(0.19 - dd.y, w)); }
          else if (t == ts) c = paper * 0.82; else if (d.y < 0.0) c = mix(vec3(0.36, 0.16, 0.14), vec3(0.22, 0.24, 0.32), s2);
          else { vec2 lp = vec2(q.x - W * 0.5, q.z + 1.5); c = mix(vec3(0.86, 0.84, 0.78), vec3(1.9, 1.6, 1.15), lit * smoothstep(0.24, 0.14, length(lp))); }
          { float sz = 1.2 + 0.8 * s2; vec2 qc = p + d.xy * (sz / -d.z); if (sz / -d.z < t) c = mix(c, mix(vec3(0.42, 0.2, 0.16), vec3(0.3, 0.34, 0.26), s3) * mix(0.75, 1.1, smoothstep(0.0, 0.1, qc.y)), cv(0.15 - qc.y, w) * cv(qc.x - W * 0.1, w) * cv(W * 0.9 - qc.x, w)); }
          c = pow(c, vec3(2.2)) * mix(1.0, 0.45, dep) * mix(vec3(0.3, 0.32, 0.36), vec3(1.0, 0.72, 0.42), lit * 0.8);
          float day = 0.55 + 0.45 * smoothstep(0.0, 0.25, min(p.x, W - p.x)), k9 = h1(vSeed + 9.0);
          c = mix(c, vec3(0.66, 0.67, 0.66) * (0.8 + 0.14 * sin(p.x * 95.0 + 4.0 * s1) * clamp(1.0 - w * 40.0, 0.0, 1.0) + 0.1 * sin(p.x * 17.0)), 0.6 * step(0.45, k9) * cv(H * 0.55 - p.y, w) * (1.0 - op));   /* nets on the lower sash */
          float cw = W * (0.1 + 0.12 * s2), ce = min(p.x, W - p.x); vec3 cc = mix(vec3(0.2, 0.06, 0.05), mix(vec3(0.3, 0.26, 0.15), vec3(0.1, 0.15, 0.2), step(0.7, s3)), step(0.4, h1(vSeed + 5.0)));
          c = mix(c, cc * (0.62 + 0.3 * sin(p.x * 46.0 + 2.0 * sin(p.y * 1.7)) * clamp(1.0 - w * 16.0, 0.0, 1.0)) * mix(0.75, 1.25, ce / cw), cv(cw * (0.72 + 0.28 * smoothstep(H * 0.35, H, p.y)) - ce, w) * step(0.22, s1));   /* curtains, drawn in a little lower down */
          { float by = H * (0.42 + 0.45 * h1(vSeed + 13.0)); c = mix(c, vec3(0.6, 0.56, 0.45) * (0.9 - 0.2 * cv(by + 0.03 - p.y, w)), step(0.68, h1(vSeed + 17.0)) * cv(p.y - by, w)); }   /* a roller blind */
          c *= mix(0.6, 1.0, smoothstep(0.0, 0.14, e - FW));
          float fr = (0.2 + 0.75 * pow(1.0 - cosv, 4.0)) * (1.0 - op); c = mix(c * 0.85, refl * 0.95, fr);
          gl_FragColor = vec4(mix(rv, mix(c, sc, sash), cv(e, w)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float kind = floor(vSeed / 100.0) * 3.0, tb = 2.6 / -d.z, tf = ((d.y > 0.0 ? 2.9 : -0.5) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y); tf = tf < 0.0 ? 1e9 : tf; vec3 c;
        /* back wall under its own lamps; floor and ceiling run back to it, daylight coming in over them from the window */
        c = textureGrad(uArt, vec3(uB, kind), uBx, uBy).rgb; { float lx = (fract(uB.x * 3.0) - 0.5) * 2.4; c *= 0.62 + 0.75 * exp(-lx * lx) * (1.0 - smoothstep(0.15, 0.9, uB.y)); }
        if (tf < tb) { vec3 q = vec3(p, 0.0) + d * tf; float zz = -q.z / 2.6, fw = max(fwidth(q.x), fwidth(q.z)), fd = clamp(1.4 - fw * 3.0, 0.0, 1.0);
          if (d.y < 0.0) { vec2 tl = q.xz / 0.45, tu = abs(fract(tl) - 0.5); float ck = mod(floor(tl.x) + floor(tl.y), 2.0); c = mix(vec3(0.17, 0.125, 0.085), vec3(0.24, 0.19, 0.135), s1) * (1.0 + 0.35 * (ck - 0.5) * fd * step(0.5, s2)) * (1.0 - 0.45 * smoothstep(0.47, 0.5, max(tu.x, tu.y)) * fd); c *= mix(1.5, 0.5, smoothstep(0.0, 0.9, zz)) * (1.0 - 0.4 * smoothstep(0.75, 1.0, zz)); }
          else { vec2 sp = (fract(vec2(q.x / 1.133, q.z / 0.87)) - 0.5) * vec2(1.133, 0.87); float sl = length(sp); c = vec3(0.5, 0.47, 0.4) * mix(0.95, 0.55, zz) * (1.0 + 0.5 * exp(-sl * sl * 16.0)); c = mix(c, vec3(2.6, 2.3, 1.75), 1.0 - smoothstep(0.075 - fw, 0.075 + fw, sl)); } }
        c *= 0.95; { vec4 m = textureGrad(uArt, vec3(uM, kind + 1.0), uMx, uMy); m *= cv(qM.y + 0.5, w * 2.0) * cv(2.9 - qM.y, w * 2.0); c = m.rgb * 0.95 + c * (1.0 - m.a); }
        { vec4 m = textureGrad(uArt, vec3(uF, kind + 2.0), uFx, uFy); m *= cv(qF.y + 0.5, w * 2.0) * cv(2.9 - qF.y, w * 2.0); c = m.rgb * 1.3 + c * (1.0 - m.a); }
        c *= mix(vec3(1.12, 1.0, 0.82), vec3(0.96, 1.0, 1.02), s3) * (0.72 + 0.28 * s2) * mix(0.55, 1.0, smoothstep(0.0, 0.16, min(p.x, W - p.x))) * mix(0.6, 1.0, smoothstep(-0.02, 0.3, H - p.y));
        float fr = 0.13 + 0.8 * pow(1.0 - cosv, 4.0);
        gl_FragColor = vec4(c * (1.0 - fr) + refl * fr, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
function shopSigns(THREE) {   /* 16 shop names, one per row, gilt on a clear ground (the fascia's paint shows through); 8 names came round again on every frontage (blind review r205: "the shopfronts repeat across several buildings") */
  const names = ['NEWSAGENT', 'CAFE', 'BAKERY', 'PHARMACY', 'BOOKSELLER', 'BARBER', 'OFF SALES', 'FISH  &  CHIPS', 'BUTCHER', 'TAILOR', 'FLORIST', 'HARDWARE', 'DELICATESSEN', 'OUTFITTERS', 'JEWELLER', 'TEA ROOM'];
  return canvasTex(THREE, 2048, 2048, (g, w, h) => {   /* (at 1024 the gilt names read "fuzzy, low-resolution shopfront text" - blind reviews r140, r141. 4096 high was 530 px to the metre, 44 MB: the shops' insides, shopArt, are paid for out of it) */
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(2, 1); w /= 2;
    names.forEach((t, i) => { const y = i * 128 + 64; g.font = 'bold 84px Georgia, "Times New Roman", serif';
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(t, w / 2 + 2, y + 3, w * 0.86); g.strokeStyle = 'rgba(30,20,4,0.85)'; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeText(t, w / 2, y, w * 0.86); g.fillStyle = '#fbeec4'; g.fillText(t, w / 2, y, w * 0.86);   /* (pale gilt with a dark edge: the deeper gold sank into the teal and brown boards across the road - reviews r139 - r140) */
      g.strokeStyle = 'rgba(232,207,138,0.8)'; g.lineWidth = 3; g.strokeRect(14, i * 128 + 14, w - 28, 100); });
  }, { aniso: 16 });
}
export function facadeTrim(THREE, group, centre, R = 75, plazaY = null) {   // (built once the entrance's own building is cleared: street.js clears it a second time after the kiosk loads)
  group.updateMatrixWorld(true);
  const planes = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  group.traverse((m) => {
    if (!m.isMesh || !/^buildings/.test(m.name || '')) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material], geo = m.geometry, P = geo.attributes.position, C = geo.attributes.color, idx = geo.index;
    mats.forEach((mt, gi) => {
      if (!mt || !/^mat_wall_(stone|plain)_dressed$/.test(mt.name || '')) return;
      const grp = Array.isArray(m.material) ? geo.groups.find((g) => (g.materialIndex ?? 0) === gi) : { start: 0, count: idx ? idx.count : P.count }; if (!grp) return;
      for (let k = grp.start; k < grp.start + grp.count; k += 3) {
        const ii = [0, 1, 2].map((j) => (idx ? idx.getX(k + j) : k + j));
        a.fromBufferAttribute(P, ii[0]).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, ii[1]).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, ii[2]).applyMatrix4(m.matrixWorld);
        if (Math.hypot(a.x - centre.x, a.z - centre.z) > R) continue;
        n.subVectors(b, a).cross(e.subVectors(c, a)); n.y = 0; if (n.lengthSq() < 1e-6) continue; n.normalize();
        const tx = -n.z, tz = n.x, d = a.x * n.x + a.z * n.z, key = Math.round(Math.atan2(n.z, n.x) * 200) + '|' + Math.round(d * 10);
        let pl = planes.get(key); if (!pl) planes.set(key, pl = { n: n.clone(), d, tris: [], col: [0, 0, 0, 0] });
        const ss = [a, b, c].map((p) => p.x * tx + p.z * tz), ys = [a.y, b.y, c.y];
        if (!geo.attributes.aDress) geo.setAttribute('aDress', new THREE.BufferAttribute(new Float32Array(P.count), 1)); for (const i of ii) geo.attributes.aDress.setX(i, 1);
        pl.dm = Math.max(pl.dm ?? d, d); pl.tris.push({ geo, C, ii, apex: gableApex(a, b, c, e.subVectors(b, a).cross(n.clone().subVectors(c, a))), s0: Math.min(...ss), s1: Math.max(...ss), ys, ss });
        if (C) for (const i of ii) { pl.col[0] += C.getX(i); pl.col[1] += C.getY(i); pl.col[2] += C.getZ(i); pl.col[3]++; }
      }
    });
  });
  const pos = [], col = [], gpos = [], groom = [], gfr = [], gsd = [], gst = [], spos = [], suv = [], apos = [], acol = [], edg = [], sk = [];
  const gnd = []; group.traverse((m) => { if (m.isMesh && /^(terrain|roads|green$|green_\d|street_plaza|street_underlay)/.test(m.name || '')) gnd.push(m); });
  const rc = gridCaster(THREE), ro = new THREE.Vector3(), rd = new THREE.Vector3(0, -1, 0);
  const under = groundSampler(THREE, group, centre, R + 20), groundAt = (x, z, y) => { let gy = under(x, z, 0, y, 40); if (gy == null) { ro.set(x, y + 40, z); rc.set(ro, rd); rc.far = 80; const h = rc.intersectObjects(gnd, false)[0]; gy = h ? h.point.y : null; } if (plazaY != null) { const r = Math.hypot(x - centre.x, z - centre.z); if (r < 19) gy = Math.max(gy ?? -Infinity, squareLevel(plazaY, gy, r)); } return gy; };   /* (the entrance plaza, 18 m round, is laid later, and stands above the terrain) */   /* (a wall's foot can run below the street: the city's buildings stand on the terrain under it) */
  /* every quad knows its own size, and whether it is stone (rgb.k: 1 a dressed member, 2 ashlar), for stoneShade; ashlar carries its place on the wall in place of the size */
  const quadE = (p0, p1, p2, p3, W, H, rgb, u = 0, v = 0) => { const k = rgb.k || 0; pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); edg.push(u, v, W, H, u + W, v, W, H, u + W, v + H, W, H, u, v, W, H, u + W, v + H, W, H, u, v + H, W, H); for (let i = 0; i < 6; i++) { col.push(rgb[0], rgb[1], rgb[2]); sk.push(k); } };
  const as = (k, rgb) => { rgb.k = k; return rgb; };
  const box = (n, d, s0, s1, y0, y1, out, rgb, inset = 0, insetB = inset) => {   // a slab proud of the wall plane: s along the wall, y up, out from the face
    const tx = -n.z, tz = n.x, P = (s, y, o) => [n.x * (d + o) + tx * s, y, n.z * (d + o) + tz * s], W = s1 - s0, H = y1 - y0;
    const f0 = P(s0, y0, out), f1 = P(s1, y0, out), f2 = P(s1, y1, out), f3 = P(s0, y1, out), b0 = P(s0 - inset, y0, 0), b1 = P(s1 + insetB, y0, 0), b2 = P(s1 + insetB, y1, 0), b3 = P(s0 - inset, y1, 0);
    quadE(f0, f1, f2, f3, W, H, rgb); quadE(f3, f2, b2, b3, W, out, rgb); quadE(b0, b1, f1, f0, W, out, rgb); quadE(b0, f0, f3, b3, out, H, rgb); quadE(f1, b1, b2, f2, out, H, rgb);   // front, top, underside, ends
  };
  /* a wall with another building's wall within 7 m in front of it at eye height has no shop: a second row of signs stood over the single-storey shops, on the block behind */
  const hidden = (pl, s, y) => { const tx = -pl.n.z, tz = pl.n.x, wx = pl.n.x * pl.d + tx * s, wz = pl.n.z * pl.d + tz * s;
    for (const q of planes.values()) { if (q === pl) continue; const k = pl.n.x * q.n.x + pl.n.z * q.n.z; if (Math.abs(k) < 0.2) continue;
      const t = (q.d - (wx * q.n.x + wz * q.n.z)) / k; if (t < 0.5 || t > 7) continue;
      const sq = (wx + pl.n.x * t) * -q.n.z + (wz + pl.n.z * t) * q.n.x;
      if (q.tris.some((r) => sq > r.s0 && sq < r.s1 && y > Math.min(...r.ys) && y < Math.max(...r.ys))) return true; }
    return false; };
  /* a gable's stone is the stone of the wall it stands on: the city build tints it apart, and a red block carried a blond pediment */
  for (const pl of planes.values()) for (const t of pl.tris) { if (!t.apex || !t.C) continue; const yb = Math.min(...t.ys); let best = null, bd = 9;
    for (const q of planes.values()) { const f = q.n.dot(pl.n); if (Math.abs(f) < 0.98) continue; const g = Math.sign(f), dd = Math.abs(q.d - g * pl.d), t0 = g > 0 ? t.s0 : -t.s1, t1 = g > 0 ? t.s1 : -t.s0; if (dd >= bd) continue; const w = q.tris.find((x) => !x.apex && x.C && x.s1 > t0 + 0.5 && x.s0 < t1 - 0.5 && Math.abs(Math.max(...x.ys) - yb) < 4.5 && Math.min(...x.ys) < yb - 2.5); if (w) { best = w; bd = dd; } }
    if (!best) continue; const i0 = best.ii[0], cl = [best.C.getX(i0), best.C.getY(i0), best.C.getZ(i0)];
    for (const u of pl.tris) if (u === t || (u.C && Math.min(...u.ys) > yb - 0.1 && u.s1 > t.s0 - 0.1 && u.s0 < t.s1 + 0.1)) { for (const i of u.ii) u.C.setXYZ(i, ...cl); u.C.needsUpdate = true; } }
  { const L = [...planes.values()]; for (const q of L) { q.a = Math.min(...q.tris.map((t) => t.s0)); q.b = Math.max(...q.tris.map((t) => t.s1)); }
    for (const pl of L) { pl.lift = 0; for (const q of L) { if (q === pl || q.n.dot(pl.n) < 0.995 || q.b - q.a > pl.b - pl.a) continue; const dd = q.dm - pl.dm; if (dd > 0.01 && dd < 0.6 && Math.min(q.b, pl.b) - Math.max(q.a, pl.a) > 0.3) pl.lift = Math.max(pl.lift, dd); } }
    for (const pl of L) pl.dm += pl.lift; }
  for (const pl of planes.values()) pl.d = pl.dm;   /* (the outermost of the slabs taken for one wall: a piece standing 5 cm proud of the rest hid the shop glass behind it) */
  /* the walls' runs, and where they meet: a cornice stopped square and short at every corner of a block, a notch with a loose wedge beside it ("a broken cornice", reviews r138, both). turn(pl, s, sg) is
     the tangent of half the angle the wall turns through at its end s, outward: a slab `out` deep is carried out x turn further along its front edge, a true mitre. 0 where no wall meets it, or it turns inward */
  const ends = [];
  for (const pl of planes.values()) { pl.tris.sort((p, q) => p.s0 - q.s0);
    const runs = pl.runs = []; for (const t of pl.tris) { const r = runs[runs.length - 1]; if (r && t.s0 <= r.s1 + 0.05) { r.s1 = Math.max(r.s1, t.s1); r.tris.push(t); } else runs.push({ s0: t.s0, s1: t.s1, tris: [t] }); }
    for (const r of runs) for (const s of [r.s0, r.s1]) ends.push([pl.n.x * pl.d - pl.n.z * s, pl.n.z * pl.d + pl.n.x * s, pl]); }
  const turn = (pl, s, sg) => { const x = pl.n.x * pl.d - pl.n.z * s, z = pl.n.z * pl.d + pl.n.x * s; let best = 0, bd = 0.4; for (const [ex, ez, q] of ends) { if (q === pl) continue; const k = q.n.x * pl.n.x + q.n.z * pl.n.z, d = Math.hypot(ex - x, ez - z); if (d >= bd || k > 0.995 || k < -0.6 || (q.n.x * -pl.n.z + q.n.z * pl.n.x) * sg <= 0) continue; bd = d; best = Math.sqrt((1 - k) / (1 + k)); } return best; };
  for (const pl of planes.values()) {
    const runs = pl.runs;
    const base = pl.col[3] ? pl.col.slice(0, 3).map((v) => v / pl.col[3]) : [0.8, 0.75, 0.66];
    const stone = as(1, STONE.map((k, i) => Math.min(1, base[i] * k * 1.08))), dark = as(1, stone.map((v) => v * 0.9)), wallC = as(2, STONE.map((k, i) => base[i] * k));   // (the wall's tint times the facade texture's mean, in linear: as pale as the walls, not paler)
    for (const r of runs) {
      let y0 = Infinity, yMax = -Infinity; for (const t of r.tris) for (const y of t.ys) { y0 = Math.min(y0, y); yMax = Math.max(yMax, y); }
      const know = (...w) => { for (const t of r.tris) { if (!t.geo.attributes.aWall) t.geo.setAttribute('aWall', new THREE.BufferAttribute(new Float32Array(t.geo.attributes.position.count * 4), 4)); for (const i of t.ii) t.geo.attributes.aWall.setXYZW(i, ...w); } }; know(y0, 60, yMax, -1e3);
      if (r.s1 - r.s0 < 2.5) continue;
      // the eaves: the lowest of the wall's upper corners (a gable's apex stands above them)
      let eave = yMax; for (const t of r.tris) t.ys.forEach((y, j) => { if (y > y0 + 2.5 && (Math.abs(t.ss[j] - r.s0) < 0.3 || Math.abs(t.ss[j] - r.s1) < 0.3)) eave = Math.min(eave, y); });
      if (eave - y0 < 3) continue;
      const L0 = r.s0 + 0.02, L1 = r.s1 - 0.02;
      const cov = (sq, y) => r.tris.some((t) => { const [s0, s1, s2] = t.ss, [y0_, y1_, y2_] = t.ys, d = (s1 - s0) * (y2_ - y0_) - (s2 - s0) * (y1_ - y0_); if (Math.abs(d) < 1e-9) return false;
        const u = ((sq - s0) * (y2_ - y0_) - (s2 - s0) * (y - y0_)) / d, v = ((s1 - s0) * (y - y0_) - (sq - s0) * (y1_ - y0_)) / d; return u >= -1e-3 && v >= -1e-3 && u + v <= 1 + 1e-3; });
      const nBay = Math.max(1, Math.floor((L1 - L0 - 0.3) / FLOOR)), bay0 = (L0 + L1 - nBay * FLOOR) / 2;   /* whole bays, centred on the wall: on one grid for the whole city, windows were cut off at the corners and short walls had none */
      const shopSpans = [];
      const tA = turn(pl, r.s0, -1), tB = turn(pl, r.s1, 1);
      const band = (y0b, y1b, out, rgb, ext = 0, holes = null) => {   // a horizontal member, only along the stretches where the wall stands at that height
        const ym = (y0b + y1b) / 2; let a0 = null;
        for (let sq = L0; sq <= L1 + 0.25; sq += 0.25) { const ok = sq <= L1 && cov(sq, ym) && !(holes && holes.some(([h0, h1]) => sq > h0 && sq < h1));
          if (ok && a0 === null) a0 = sq; else if (!ok && a0 !== null) { const a1 = Math.min(L1, sq - 0.25); if (a1 - a0 > 0.4) { const eA = a0 <= L0 + 0.01 ? (tA ? out * tA + 0.02 : ext) : 0, eB = a1 >= L1 - 0.26 ? (tB ? out * tB + L1 - a1 + 0.02 : ext) : 0; box(pl.n, pl.d, a0 - eA, a1 + eB, y0b, y1b, out, rgb, tA && eA ? -out * tA : 0, tB && eB ? -out * tB : 0); } a0 = null; } } };
      const near_ = Math.hypot(pl.n.x * pl.d - pl.n.z * (r.s0 + r.s1) / 2 - centre.x, pl.n.z * pl.d + pl.n.x * (r.s0 + r.s1) / 2 - centre.z) < 140, At = (s_, y, o) => [pl.n.x * (pl.d + o) - pl.n.z * s_, y, pl.n.z * (pl.d + o) + pl.n.x * s_];
      /* soot and soft shade on the stone, drawn with the wall's contact shade: v = four corners and their darkness. Under every sill, string course and cornice the rain does not reach, and a century of smoke stays */
      const smut = (v) => { for (const i of [0, 1, 2, 0, 2, 3]) { apos.push(...At(v[i][0], v[i][1], 0.014)); acol.push(0.012, 0.01, 0.012, v[i][2]); } };
      const under_ = (a, b, y, h, k) => smut([[a, y - h, 0], [b, y - h, 0], [b, y, k], [a, y, k]]), run_ = (s_, y, w, h, k) => { smut([[s_ - w, y - h, 0], [s_, y - h, 0], [s_, y, k], [s_ - w, y, 0]]); smut([[s_, y - h, 0], [s_ + w, y - h, 0], [s_ + w, y, 0], [s_, y, k]]); };
      const quad_ = (p0, p1, p2, p3, rgb) => quadE(p0, p1, p2, p3, Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), Math.hypot(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]), rgb), tri_ = (p0, p1, p2, rgb) => { pos.push(...p0, ...p1, ...p2); for (let i = 0; i < 3; i++) { col.push(rgb[0], rgb[1], rgb[2]); edg.push(0.5, 0.5, 1, 1); sk.push(rgb.k || 0); } };
      const pipe = (s_, y0b, y1b, o0, o1, rgb, R_ = 0.05) => { const C = (k, y, o) => At(s_ + Math.cos(k * Math.PI / 4) * R_, y, o + Math.sin(k * Math.PI / 4) * R_); for (let k = 0; k < 8; k++) quad_(C(k, y0b, o0), C(k + 1, y0b, o0), C(k + 1, y1b, o1), C(k, y1b, o1), rgb); };
      const shadeUnder = (y, h, k) => { if (!near_) return; let a0 = null; for (let sq = L0; sq <= L1 + 0.25; sq += 0.25) { const ok = sq <= L1 && cov(sq, y - h * 0.5); if (ok && a0 === null) a0 = sq; else if (!ok && a0 !== null) { if (sq - 0.25 - a0 > 0.4) under_(a0, Math.min(L1, sq - 0.25), y, h, k); a0 = null; } } };
      // shopfronts on the ground storey of the walls nearest the entrance (graphics review r54: "nothing at eye level", "painted windows"):
      // stone pilasters between the bays, a painted fascia carrying a sign, plate glass in a timber frame over a stall riser
      const sm = (r.s0 + r.s1) / 2, mx = pl.n.x * pl.d - pl.n.z * sm, mz = pl.n.z * pl.d + pl.n.x * sm, shop = Math.hypot(mx - centre.x, mz - centre.z) < 55;
      // contact shade where the wall meets the ground: a darkening up the stone's foot and out across the flags
      // (graphics review r26: "no ambient occlusion where walls meet the ground", "flat-lit boxes")
      if (Math.hypot(mx - centre.x, mz - centre.z) < 140) {
        const tx = -pl.n.z, tz = pl.n.x, P = (s_, y, o) => [pl.n.x * (pl.d + o) + tx * s_, y, pl.n.z * (pl.d + o) + tz * s_];
        const aq = (p0, p1, p2, p3, a0, a1) => { apos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); acol.push(0, 0, 0, a0, 0, 0, 0, a0, 0, 0, 0, a1, 0, 0, 0, a0, 0, 0, 0, a1, 0, 0, 0, a1); };
        let prev = null;
        for (let s_ = L0; ; s_ = Math.min(L1, s_ + 2)) {
          const [wx, , wz] = P(s_, 0, 0.6), gy = groundAt(wx, wz, y0), cur = gy != null && gy > y0 - 0.5 && cov(s_, Math.max(y0, gy) + 0.3) ? [s_, gy] : null;
          if (prev && cur) { const [sa, ga] = prev, [sb_, gb] = cur;
            aq(P(sa, ga - 0.05, 0.012), P(sb_, gb - 0.05, 0.012), P(sb_, gb + 1.3, 0.012), P(sa, ga + 1.3, 0.012), 0.42, 0);   /* up the wall */
            aq(P(sa, ga + 0.025, 0.012), P(sb_, gb + 0.025, 0.012), P(sb_, gb + 0.025, 1.1), P(sa, ga + 0.025, 1.1), 0.38, 0); }   /* out over the ground */
          prev = cur; if (s_ >= L1) break;
        }
      }
      let shopTop = -Infinity;
      if (shop) {
        const gy = groundAt(mx + pl.n.x * 1.5, mz + pl.n.z * 1.5, y0), yb = gy == null ? y0 : Math.max(y0, gy);
        shopTop = Math.min(yb + 3.75, eave - 0.45);   /* (a single-storey frontage: under its own cornice) */
        if (shopTop - yb < 2.9) shopTop = -Infinity;
        const fc = SHOP_COL[shopN % SHOP_COL.length], fr = fc.map((v) => v * 0.75);
        let prevEnd = -Infinity, bays = 0;
        if (shopTop > -Infinity) for (let j = 0, s = bay0; j < nBay && s > L0 - 0.02; j++, s += FLOOR) {
          if (!cov(s + 0.3, yb + 0.3) || !cov(s + FLOOR - 0.3, yb + 0.3) || !cov(s + 1.7, shopTop - 0.3) || hidden(pl, s + 1.7, yb + 1.6)) continue;
          shopSpans.push([s - 0.18, s + FLOOR + 0.18]);
          if (Math.abs(prevEnd - s) > 0.01) box(pl.n, pl.d, s - 0.17, s + 0.17, y0 - 0.05, shopTop, 0.14, stone);
          box(pl.n, pl.d, s + FLOOR - 0.17, s + FLOOR + 0.17, y0 - 0.05, shopTop, 0.14, stone); prevEnd = s + FLOOR;
          const a0 = s + 0.17, a1 = s + FLOOR - 0.17, ft = shopTop - 0.04, fb = shopTop - 0.64, gt = fb - 0.04;
          box(pl.n, pl.d, a0, a1, fb, ft, 0.16, fc);                                   // fascia
          box(pl.n, pl.d, a0, a1, ft, ft + 0.06, 0.2, dark);                            // its cornice
          /* a door to every shop, in the first, last or middle third of its front: they had none (nobody could have gone in) */
          const no = (shopBay + bays) % 16, kd = SHOP_KIND[no], third = (a1 - a0) / 3, dr = [2, 0, 1][no % 3], d0 = a0 + dr * third, d1 = d0 + third, brass = [0.42, 0.29, 0.08], hd = yb + 2.16;
          for (let k = 0; k < 3; k++) if (k !== dr) { const u0 = a0 + k * third, u1 = u0 + third; box(pl.n, pl.d, u0, u1, y0 - 0.05, yb + 0.5, 0.07, fr); box(pl.n, pl.d, u0 + 0.1, u1 - 0.1, yb + 0.12, yb + 0.42, 0.085, fc.map((v) => v * 1.15)); box(pl.n, pl.d, u0, u1, yb + 0.5, yb + 0.58, 0.09, fc); }   // stall riser, its panel, sill rail
          box(pl.n, pl.d, d0, d1, y0 - 0.05, yb + 0.05, 0.2, dark); box(pl.n, pl.d, d0, d1, yb + 0.05, yb + 0.32, 0.045, fc.map((v) => v * 1.3 + 0.004)); box(pl.n, pl.d, d0 + 0.13, d1 - 0.13, yb + 0.09, yb + 0.25, 0.052, brass);   /* step, bottom rail, kicking plate */
          for (const x of [d0 + 0.03, d1 - 0.12]) box(pl.n, pl.d, x, x + 0.09, yb + 0.32, hd, 0.045, fc.map((v) => v * 1.3 + 0.004)); box(pl.n, pl.d, d0, d1, hd - 0.09, hd + 0.05, 0.06, fc); { const x = dr ? d0 + 0.15 : d1 - 0.18; box(pl.n, pl.d, x, x + 0.03, yb + 0.92, yb + 1.32, 0.11, brass); }
          if ([1, 8, 9, 11, 0].includes(kd) && no % 5 !== 2 && shopTop - yb > 3.6) {   /* a canvas blind drawn out over the pavement, striped, with its scalloped fall */
            const N = 12, dy = 0.46, o1 = 1.05, cream = [0.68, 0.62, 0.5], st = fc.map((v) => Math.min(0.5, v * 1.5 + 0.01)), yt = fb + 0.02;
            for (let k = 0; k < N; k++) { const u0 = a0 + (a1 - a0) * k / N, u1 = a0 + (a1 - a0) * (k + 1) / N, um = (u0 + u1) / 2, c_ = k % 2 ? cream : st, yo = yt - dy; quad_(At(u0, yt, 0.17), At(u1, yt, 0.17), At(u1, yo, o1), At(u0, yo, o1), c_); quad_(At(u0, yo, o1), At(u1, yo, o1), At(u1, yo - 0.13, o1), At(u0, yo - 0.13, o1), c_); tri_(At(u0, yo - 0.13, o1), At(u1, yo - 0.13, o1), At(um, yo - 0.2, o1), c_); }
            for (const u of [a0 + 0.02, a1 - 0.05]) quad_(At(u, yt - dy - 0.02, o1), At(u + 0.03, yt - dy - 0.02, o1), At(u + 0.03, yt - 0.75, 0.05), At(u, yt - 0.75, 0.05), [0.03, 0.03, 0.03]); }
          else if (no % 3 === 1 && shopTop - yb > 3.6) {   /* or a board hung out over the pavement on an iron bracket, its name both sides */
            const sm = s + FLOOR / 2;   /* (over the middle of its own shop: on the pier between two it was seen against the neighbour's, OUTFITTERS on the DELICATESSEN - review r157) */
            const y1b = yb + 3.0, y0h = y1b - 0.42; quad_(At(sm - 0.02, y0h, 0.24), At(sm - 0.02, y0h, 1.0), At(sm - 0.02, y1b, 1.0), At(sm - 0.02, y1b, 0.24), fc); quad_(At(sm + 0.02, y0h, 0.24), At(sm + 0.02, y0h, 1.0), At(sm + 0.02, y1b, 1.0), At(sm + 0.02, y1b, 0.24), fc); quad_(At(sm - 0.02, y0h, 1.0), At(sm + 0.02, y0h, 1.0), At(sm + 0.02, y1b, 1.0), At(sm - 0.02, y1b, 1.0), brass); quad_(At(sm - 0.02, y0h, 0.24), At(sm + 0.02, y0h, 0.24), At(sm + 0.02, y0h, 1.0), At(sm - 0.02, y0h, 1.0), dark); box(pl.n, pl.d, sm - 0.012, sm + 0.012, y1b + 0.05, y1b + 0.08, 1.04, [0.02, 0.02, 0.02]);
            const v0 = 1 - (no + 1) / 16, v1 = 1 - no / 16; for (const sg of [-1, 1]) { const oL = sg > 0 ? 0.28 : 0.96, oR = sg > 0 ? 0.96 : 0.28, u = sm + sg * 0.023, c0 = At(u, y0h + 0.12, oL), c1 = At(u, y0h + 0.12, oR), c2 = At(u, y1b - 0.12, oR), c3 = At(u, y1b - 0.12, oL); spos.push(...c0, ...c1, ...c2, ...c0, ...c2, ...c3); suv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1); } }
          box(pl.n, pl.d, a0, a1, gt - 0.06, gt, 0.06, fc);                            // head rail
          box(pl.n, pl.d, a0, a1, gt - 0.42, gt - 0.36, 0.06, fc);                     // transom
          for (const f of [0, 1 / 3, 2 / 3, 1]) { const x = a0 + (a1 - a0) * f; box(pl.n, pl.d, x - (f === 0 ? 0 : 0.035), x + (f === 1 ? 0 : 0.035), yb + 0.58, gt - 0.06, 0.06, fc); }   // mullions
          { const tx = -pl.n.z, tz = pl.n.x, o = pl.d + 0.021, P = (s_, y) => [pl.n.x * o + tx * s_, y, pl.n.z * o + tz * s_], W = a1 - a0, H = gt - (yb + 0.5), sd = 100 * SHOP_KIND[(shopBay + bays) % 16] + (shopN * 7.31 + bays * 1.7) % 97;   // plate glass, with a room behind it (interior mapping, below); the hundreds carry the room's kind, matched to the name on the fascia above
            const q = [[a0, yb + 0.5, 0, 0], [a1, yb + 0.5, W, 0], [a1, gt, W, H], [a0, yb + 0.5, 0, 0], [a1, gt, W, H], [a0, gt, 0, H]];
            const v0 = -0.18, u0 = d0 - a0, u1 = d1 - a0; q.push([d0, yb + 0.32, u0, v0], [d1, yb + 0.32, u1, v0], [d1, yb + 0.5, u1, 0], [d0, yb + 0.32, u0, v0], [d1, yb + 0.5, u1, 0], [d0, yb + 0.5, u0, 0]);   /* (and down the door) */
            for (const [s_, y, u, v] of q) { gpos.push(...P(s_, y)); groom.push(u, v, W, H); gfr.push(tx, tz, pl.n.x, pl.n.z); gsd.push(sd); gst.push(...stone); } }
          { const tx = -pl.n.z, tz = pl.n.x, o = pl.d + 0.163, P = (s_, y) => [pl.n.x * o + tx * s_, y, pl.n.z * o + tz * s_], row = (shopBay + bays) % 16, v0 = 1 - (row + 1) / 16, v1 = 1 - row / 16;
            const c0 = P(a0 + 0.08, fb + 0.06), c1 = P(a1 - 0.08, fb + 0.06), c2 = P(a1 - 0.08, ft - 0.06), c3 = P(a0 + 0.08, ft - 0.06);
            spos.push(...c0, ...c1, ...c2, ...c0, ...c2, ...c3); suv.push(1, v0, 0, v0, 0, v1, 1, v0, 0, v1, 1, v1); }   /* (s runs leftwards for a viewer facing the wall: u runs the other way, or the name reads mirrored) */
          bays++;
        }
        if (bays) { shopN++; shopBay += bays; } else shopTop = -Infinity;
      }
      /* the storeys: whole ones between the shopfront's head (or the pavement) and the eaves, each with a string course at its floor and a window to a bay. They had followed one
         3.4 m grid from sea level, whatever the street's height: storeys cut off by the eaves had no windows, and some stood with their sills at the pavement */
      const gw = shop ? null : groundAt(mx + pl.n.x * 1.5, mz + pl.n.z * 1.5, y0), foot0 = shopTop > -Infinity ? shopTop + 0.08 : Math.max(y0, gw ?? centre.y ?? y0);
      let foot = foot0; if (shopTop === -Infinity) while (foot < eave - 1 && [0.2, 0.5, 0.8].some((f) => hidden(pl, L0 + (L1 - L0) * f, foot + 0.35))) foot += 0.25; if (foot > foot0) foot = Math.min(foot + 0.55, Math.max(foot, eave - 2.5));   /* (and clear of its parapet from the pavement: its cap cut the sills off - blind reviews r267) */   /* (where a lower building stands in front, the storeys start above its roof: its cornice cut through the windows) */
      const rise = eave - 0.5 - foot;
      const nSt = rise < 1.9 ? 0 : Math.max(1, Math.round(rise / 3.5)), sth = nSt ? rise / nSt : 0, wh = Math.min(2.05, sth - 0.75), doorBay = foot > foot0 || shopTop > -Infinity || nBay < 3 || sth < 2.7 ? -1 : nBay >> 1;
      know(nSt ? foot : eave, sth || 60, eave, shopTop > -Infinity ? shopTop : foot > foot0 ? -1e3 : nSt > 1 ? foot + sth - 0.05 : eave - y0 < 5 ? eave : -1e3);
      /* every wall its own hand: how wide its windows are, what stands over them, whether bays are thrown out ("facades are clean repeated boxes with identical windows") */
      const rv = (n_) => { const v = Math.sin(pl.d * 3.17 + r.s0 * 1.93 + n_ * 12.99) * 43758.5; return v - Math.floor(v); }, hw_ = [0.6, 0.68, 0.76][(rv(1) * 3) | 0], hood = (rv(2) * 4) | 0;
      const pane = (n, d, a0, a1, y0_, y1_, sd) => { const tx = -n.z, tz = n.x, o = d + 0.071, W = a1 - a0, H = y1_ - y0_;   // the glass, with a room behind it (negative seed: a flat, not a shop)
        for (const [s_, y, u, v] of [[a0, y0_, 0, 0], [a1, y0_, W, 0], [a1, y1_, W, H], [a0, y0_, 0, 0], [a1, y1_, W, H], [a0, y1_, 0, H]]) { gpos.push(n.x * o + tx * s_, y, n.z * o + tz * s_); groom.push(u, v, W, H); gfr.push(tx, tz, n.x, n.z); gsd.push(sd); gst.push(...stone); } };
      const seed_ = (d, s_, y) => -(1 + Math.abs(Math.round(s_ * 7.3 + y * 13.1 + d * 3.7)) % 997);
      const win = (n, d, sc, hw, w0, w1, hd) => { const a0 = sc - hw, a1 = sc + hw, t = 0.15, b0 = a0 - t, b1 = a1 + t;   /* a sash window: the architrave stands 7 cm proud, the glass set back in a reveal behind it (review r24); hd what is over it: 0 a keystone, 1 a flat hood, 2 a cornice on consoles, 3 a pediment */
        box(n, d, b0 - 0.06, b1 + 0.06, w0 - 0.13, w0, 0.12, stone);   // sill
        if (near_) { const h_ = (n_) => { const v = Math.sin(sc * 12.99 + w0 * 7.7 + d * 3.1 + n_ * 37.7) * 43758.5; return v - Math.floor(v); }; under_(b0 - 0.04, b1 + 0.04, w0 - 0.13, 0.24, 0.42); run_(b0, w0 - 0.13, 0.12, 0.7 + h_(1) * 0.9, 0.24 + 0.2 * h_(2)); run_(b1, w0 - 0.13, 0.12, 0.7 + h_(3) * 0.9, 0.24 + 0.2 * h_(4)); run_(sc + h_(5) - 0.5, w0 - 0.13, 0.5, 0.6 + h_(6) * 0.5, 0.22); smut([[b0 - 0.2, w0 - 0.1, 0], [b0, w0 - 0.1, 0.22], [b0, w1 + 0.14, 0.22], [b0 - 0.2, w1 + 0.14, 0]]); smut([[b1, w0 - 0.1, 0.22], [b1 + 0.2, w0 - 0.1, 0], [b1 + 0.2, w1 + 0.14, 0], [b1, w1 + 0.14, 0.22]]); }
        box(n, d, b0, a0, w0, w1 + 0.14, 0.07, stone); box(n, d, a1, b1, w0, w1 + 0.14, 0.07, stone); box(n, d, a0, a1, w1, w1 + 0.14, 0.07, stone);
        if (hd === 0) box(n, d, sc - 0.09, sc + 0.09, w1 - 0.03, w1 + 0.19, 0.1, stone); else if (hd === 1) box(n, d, b0 - 0.02, b1 + 0.02, w1 + 0.14, w1 + 0.25, 0.13, stone);
        else { for (const e of [b0 + 0.01, a1 + 0.03]) box(n, d, e, e + 0.11, w1 - 0.14, w1 + 0.18, 0.13, stone); box(n, d, b0 - 0.08, b1 + 0.08, w1 + 0.18, w1 + 0.27, 0.22, stone);
          if (hd === 3) { const tx = -n.z, tz = n.x, A = (s_, y, o) => [n.x * (d + o) + tx * s_, y, n.z * (d + o) + tz * s_], yb = w1 + 0.27, yp = yb + 0.3; tri_(A(b0 - 0.04, yb, 0.09), A(b1 + 0.04, yb, 0.09), A(sc, yp - 0.02, 0.09), stone);
            for (const e of [b0 - 0.08, b1 + 0.08]) { quad_(A(e, yb, 0.22), A(sc, yp, 0.22), A(sc, yp + 0.09, 0.22), A(e, yb + 0.08, 0.22), stone); quad_(A(e, yb + 0.08, 0.22), A(sc, yp + 0.09, 0.22), A(sc, yp + 0.09, 0), A(e, yb + 0.08, 0), stone); quad_(A(e, yb, 0.22), A(sc, yp, 0.22), A(sc, yp, 0.05), A(e, yb, 0.05), dark); } } }
        if (near_ && hd > 1) under_(b0 - 0.06, b1 + 0.06, w1 + 0.18, 0.2, 0.3);
        pane(n, d, a0, a1, w0, w1, seed_(d, sc - 1.7, w0)); };
      /* somebody lives there: a window box in flower, a satellite dish */
      const extras = (sc, w0, w1, h) => { if (h < 0.05) { const c = sc + hw_ + 0.5, y = w1 - 0.35, g_ = [0.4, 0.41, 0.42]; box(pl.n, pl.d, c - 0.02, c + 0.02, y - 0.2, y - 0.16, 0.24, g_); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, b = a + Math.PI / 6; tri_(At(c, y, 0.24), At(c + Math.cos(a) * 0.27, y + Math.sin(a) * 0.3, 0.3 - Math.sin(a) * 0.07), At(c + Math.cos(b) * 0.27, y + Math.sin(b) * 0.3, 0.3 - Math.sin(b) * 0.07), g_); } quad_(At(c - 0.01, y - 0.28, 0.37), At(c + 0.01, y - 0.28, 0.37), At(c + 0.02, y - 0.02, 0.56), At(c - 0.02, y - 0.02, 0.56), [0.2, 0.2, 0.2]); }
        else if (h < 0.2) { const q = mulberry32((h * 1e6) | 0), bl = [[0.5, 0.05, 0.04], [0.6, 0.55, 0.5], [0.55, 0.12, 0.25], [0.5, 0.3, 0.03]][(q() * 4) | 0]; box(pl.n, pl.d, sc - hw_ + 0.04, sc + hw_ - 0.04, w0, w0 + 0.18, 0.27, SHOP_COL[(q() * 6) | 0]);
          for (let i = 0; i < 60; i++) { const x = sc + (q() * 2 - 1) * (hw_ - 0.08), y = w0 + 0.17 + q() * q() * 0.2 - (i % 5 ? 0 : 0.1), o = 0.1 + q() * 0.2, z = 0.022 + q() * 0.026, a = q() * 6.28, c = Math.cos(a) * z, e = Math.sin(a) * z; quad_(At(x - c, y - e, o), At(x + e, y - c, o + z * (q() - 0.3)), At(x + c, y + e, o), At(x - e, y + c, o + z * (q() - 0.3)), i % 3 ? [0.05 + 0.04 * q(), 0.11 + 0.05 * q(), 0.03] : bl); } } };
      /* canted bays from the first floor to the eaves on a corbelled foot, the thing that makes a street of tenements: they stand clear of the pavement, and of any wall in front */
      const bays_ = new Set(), k0 = shopTop > -Infinity ? 0 : 1;
      if (near_ && nSt > k0 && nBay > 2 && foot === foot0 && sth > 2.8 && rv(3) < 0.72) { const st = rv(4) < 0.55 ? 2 : 3; for (let j = ((nBay - 1) % st) >> 1; j < nBay; j += st) if ((j > 0 || tA) && (j < nBay - 1 || tB)) bays_.add(j); if (!bays_.size && nBay === 3) bays_.add(1);
        for (const j of bays_) { const sc = bay0 + j * FLOOR + 1.7, yb = foot + k0 * sth + 0.32, yt = eave - 0.8, plan = [[-1.3, 0], [-0.76, 0.66], [0.76, 0.66], [1.3, 0]];
          if (yt - yb < 2.6 || [-1.4, 0, 1.4].some((u) => !cov(sc + u, yb) || !cov(sc + u, yt)) || hidden(pl, sc, yb + 1) || hidden(pl, sc, yt - 0.5)) { bays_.delete(j); continue; }
          const ring = (y, f, o = 0) => plan.map(([u, v]) => At(sc + u * (0.4 + 0.6 * f) + Math.sign(u) * o * 0.6, y, v * f + (v ? o : 0))), skirt = (A, B, c) => { for (let i = 0; i < 3; i++) quad_(A[i], A[i + 1], B[i + 1], B[i], c); };
          skirt(ring(yb - 0.52, 0.12), ring(yb - 0.3, 0.42), dark); skirt(ring(yb - 0.3, 0.42), ring(yb - 0.1, 0.9), dark); skirt(ring(yb - 0.1, 0.9), ring(yb, 1, 0.05), stone);
          const lead = as(0, [0.1, 0.105, 0.115]), R0 = ring(yt + 0.01, 1, 0.2); quad_(R0[1], R0[2], At(sc + 0.7, yt + 0.16, 0.02), At(sc - 0.7, yt + 0.16, 0.02), lead); tri_(R0[0], R0[1], At(sc - 0.7, yt + 0.16, 0.02), lead); tri_(R0[2], R0[3], At(sc + 0.7, yt + 0.16, 0.02), lead);
          for (let i = 0; i < 3; i++) { const [u0, v0] = plan[i], [u1, v1] = plan[i + 1], L = Math.hypot(u1 - u0, v1 - v0), c = (u1 - u0) / L, e = -(v1 - v0) / L, n = { x: pl.n.x * c - pl.n.z * e, z: pl.n.z * c + pl.n.x * e }, A = At(sc + u0, 0, v0), d = A[0] * n.x + A[2] * n.z, s0 = -A[0] * n.z + A[2] * n.x, s1 = s0 + L, m = (s0 + s1) / 2, hw = i === 1 ? 0.5 : 0.25;
            const P = (s_, y) => [n.x * d - n.z * s_, y, n.z * d + n.x * s_]; quadE(P(s0, yb), P(s1, yb), P(s1, yt), P(s0, yt), L, yt - yb, wallC, s0, yb - 0.3);
            const rail = (a, b, out, c_) => box(n, d, s0 - (i ? out * 0.45 : 0), s1 + (i < 2 ? out * 0.45 : 0), a, b, out, c_, i ? -out * 0.45 : 0, i < 2 ? -out * 0.45 : 0);
            rail(yb, yb + 0.1, 0.06, stone); rail(yt - 0.34, yt - 0.2, 0.05, stone); rail(yt - 0.12, yt + 0.01, 0.2, stone);
            for (let k = k0; k < nSt; k++) { const sb = foot + k * sth, w0 = sb + 0.14 + (sth - 0.2 - wh) * 0.5, w1 = Math.min(w0 + wh, yt - 0.5); rail(w0 - 0.12, w0, 0.09, stone); if (k > k0) rail(sb - 0.05, sb + 0.11, 0.07, dark); if (k < nSt - 1) rail(w1 + 0.12, w1 + 0.2, 0.05, stone);
              box(n, d, m - hw - 0.1, m - hw, w0, w1 + 0.12, 0.07, stone); box(n, d, m + hw, m + hw + 0.1, w0, w1 + 0.12, 0.07, stone); box(n, d, m - hw, m + hw, w1, w1 + 0.12, 0.07, stone); pane(n, d, m - hw, m + hw, w0, w1, seed_(pl.d, sc, w0)); } } } }
      for (let k = 0; k < nSt; k++) {
        const sb = foot + k * sth; if (k > 0) { band(sb - 0.05, sb + 0.11, 0.07, dark); shadeUnder(sb - 0.05, 0.3, 0.3); }   // string course
        for (let j = 0; j < nBay; j++) { const s = bay0 + j * FLOOR, w0 = sb + 0.14 + (sth - 0.2 - wh) * 0.5, w1 = w0 + wh;
          if (s + 0.7 < L0 || s + 2.7 > L1 || !cov(s + 0.8, w0) || !cov(s + 2.6, w0) || !cov(s + 1.7, w1 + 0.1)) continue;
          if (k === 0 && j === doorBay) {   /* the close: the common stair's door, in a moulded surround with a fanlight - no block had a way in */
            const dt = foot + Math.min(2.75, sth - 0.35), dc = SHOP_COL[(Math.abs(Math.round(s * 3.1 + pl.d)) * 7) % SHOP_COL.length].map((v) => v * 1.3 + 0.01);
            for (const e of [s + 0.88, s + 2.26]) { box(pl.n, pl.d, e, e + 0.26, foot - 0.3, dt, 0.13, stone); box(pl.n, pl.d, e - 0.03, e + 0.29, foot - 0.3, foot + 0.28, 0.17, dark); }
            box(pl.n, pl.d, s + 0.76, s + 2.64, dt, dt + 0.2, 0.17, stone); box(pl.n, pl.d, s + 0.7, s + 2.7, dt + 0.2, dt + 0.29, 0.27, dark);
            box(pl.n, pl.d, s + 1.14, s + 2.26, foot - 0.3, dt - 0.52, 0.02, dc); box(pl.n, pl.d, s + 1.14, s + 2.26, foot - 0.3, foot + 0.08, 0.3, dark);   /* leaf and step */
            for (const [x0, x1, u0, u1] of [[1.24, 1.64, 0.24, 0.85], [1.76, 2.16, 0.24, 0.85], [1.24, 1.64, 1.0, 2.0], [1.76, 2.16, 1.0, 2.0]]) if (foot + u1 < dt - 0.6) box(pl.n, pl.d, s + x0, s + x1, foot + u0, foot + u1, 0.05, dc.map((v) => v * 1.25));
            box(pl.n, pl.d, s + 1.14, s + 2.26, dt - 0.52, dt - 0.46, 0.06, [0.62, 0.6, 0.55]); box(pl.n, pl.d, s + 1.14, s + 2.26, dt - 0.46, dt, 0.015, [0.05, 0.06, 0.075]); box(pl.n, pl.d, s + 1.68, s + 1.72, dt - 0.46, dt, 0.05, [0.62, 0.6, 0.55]);
            box(pl.n, pl.d, s + 1.68, s + 1.72, foot + 1.08, foot + 1.13, 0.1, [0.5, 0.36, 0.1]);   /* its brass knob */
            continue; }
          if (bays_.has(j) && k >= k0) continue;
          win(pl.n, pl.d, s + 1.7, hw_, w0, w1 - (k === nSt - 1 ? 0.12 : 0), k === nSt - 1 ? Math.min(hood, 1) : k ? Math.min(hood, 2) : hood);
          if (near_ && k) extras(s + 1.7, w0, w1, rv(20 + k * 31 + j * 7.3));
        }
      }
      if (yMax - eave > 2.4) { let sa = 0; for (const t of r.tris) t.ys.forEach((y, j) => { if (y > yMax - 0.02) sa = t.ss[j]; });   /* a gable: an attic light under its apex, and skews up both slopes */
        const aw = 0.55, w0 = eave + 0.5, w1 = Math.min(w0 + 1.35, yMax - 0.75); if (w1 - w0 > 0.8 && cov(sa - aw - 0.15, w1 + 0.1) && cov(sa + aw + 0.15, w1 + 0.1)) {
          box(pl.n, pl.d, sa - aw - 0.18, sa + aw + 0.18, w0 - 0.13, w0, 0.11, stone); box(pl.n, pl.d, sa - aw - 0.14, sa - aw, w0, w1 + 0.12, 0.07, stone); box(pl.n, pl.d, sa + aw, sa + aw + 0.14, w0, w1 + 0.12, 0.07, stone); box(pl.n, pl.d, sa - aw, sa + aw, w1, w1 + 0.12, 0.07, stone);
          const tx = -pl.n.z, tz = pl.n.x, o = pl.d + 0.071, P = (s_, y) => [pl.n.x * o + tx * s_, y, pl.n.z * o + tz * s_], W = aw * 2, Hh = w1 - w0, q = [[-aw, w0, 0, 0], [aw, w0, W, 0], [aw, w1, W, Hh], [-aw, w0, 0, 0], [aw, w1, W, Hh], [-aw, w1, 0, Hh]];
          for (const [s_, y, u, v] of q) { gpos.push(...P(sa + s_, y)); groom.push(u, v, W, Hh); gfr.push(tx, tz, pl.n.x, pl.n.z); gsd.push(-(1 + Math.abs(Math.round(sa * 7.3 + pl.d * 3.7)) % 997)); gst.push(...stone); } } }
      /* quoins: long and short dressed stones up each corner of the block, where the courses had simply stopped at an arris */
      for (const [e0, sg] of [[L0, 1], [L1, -1]]) for (let k = Math.max(0, Math.ceil((y0 - 0.3) / COURSE - 0.02)), y = 0.3 + k * COURSE; y + COURSE < eave - 0.45; k++, y = 0.3 + k * COURSE)   /* (on the wall's own courses: at a pitch of their own, 0.36 m against 0.34, they sliced through its joints up the whole corner - reviews r141) */
      { const w = k % 2 ? 0.58 : 0.34, a = Math.min(e0, e0 + sg * w), b = Math.max(e0, e0 + sg * w);
        if (!cov(e0 + sg * 0.1, y + COURSE / 2) || shopSpans.some(([h0, h1]) => y < shopTop && Math.max(e0, e0 + sg * 0.58) > h0 && Math.min(e0, e0 + sg * 0.58) < h1)) continue; box(pl.n, pl.d, a, b, y + 0.004, y + COURSE - 0.022, 0.035, stone); }
      shadeUnder(eave - 0.42, 0.75, 0.5);
      if (near_ && nBay > 1) for (let j = 0; j <= nBay; j += 3) {   /* cast-iron rainwater pipes from the gutter down between the bays: a hopper at the head, a collar at each length, set out over a shopfront's pilaster */
        const s_ = Math.max(L0 + 0.12, Math.min(L1 - 0.12, bay0 + j * FLOOR)), at_ = shopTop > -Infinity && shopSpans.some(([h0, h1]) => s_ > h0 && s_ < h1), yk = at_ ? shopTop + 0.25 : foot0, yT = eave - 0.42, irn = [[0.022, 0.032, 0.028], [0.075, 0.06, 0.045], [0.035, 0.035, 0.04]][Math.abs(Math.round(pl.d)) % 3]; if (!cov(s_, yT - 0.3) || !cov(s_, foot0 + 0.6) || yT - yk < 2) continue;
        const gp = at_ ? foot0 - 3.8 : foot0; pipe(s_, yk, yT, 0.09, 0.09, irn); if (at_) { pipe(s_, yk - 0.3, yk, 0.25, 0.09, irn); pipe(s_, gp, yk - 0.3, 0.25, 0.25, irn); } else if (shopTop > -Infinity && cov(s_, foot0 - 1.5)) { pipe(s_, foot0 - 3.8, foot0 + 0.02, 0.09, 0.09, irn); }   /* (between shops it runs on down the pier behind the cornice) */
        quad_(At(s_ - 0.13, yT, 0.2), At(s_ + 0.13, yT, 0.2), At(s_ + 0.09, yT - 0.24, 0.13), At(s_ - 0.09, yT - 0.24, 0.13), irn); for (const g_ of [-1, 1]) quad_(At(s_ + g_ * 0.13, yT, 0), At(s_ + g_ * 0.13, yT, 0.2), At(s_ + g_ * 0.09, yT - 0.24, 0.13), At(s_ + g_ * 0.09, yT - 0.24, 0), irn);
        for (let y = yT - 0.9; y > yk; y -= 1.8) box(pl.n, pl.d, s_ - 0.08, s_ + 0.08, y, y + 0.06, 0.15, irn); run_(s_, yT, 0.35, 2.2, 0.2); }
      band(eave - 0.42, eave - 0.18, 0.12, dark); band(eave - 0.2, eave - 0.02, 0.3, stone, 0.1);   // cornice: a frieze and a projecting cap
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edg, 4)); g.setAttribute('aStoneK', new THREE.Float32BufferAttribute(sk, 1)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, stoneShade(THREE, new THREE.MeshStandardMaterial({ name: 'mat_facade_trim', vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), plazaY ?? centre.y ?? 0));
  mesh.name = 'street_facade_trim'; mesh.castShadow = true; mesh.receiveShadow = true;
  if (apos.length) { const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(apos, 3)); ag.setAttribute('color', new THREE.Float32BufferAttribute(acol, 4));
    const ao = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ name: 'mat_wall_contact', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ao.name = 'street_wall_contact'; ao.renderOrder = 1; mesh.add(ao); }
  if (!gpos.length) return mesh;
  const G = new THREE.Group(); G.name = 'street_facade_dressing'; G.add(mesh);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3)); gg.computeVertexNormals();
  gg.setAttribute('aRoom', new THREE.Float32BufferAttribute(groom, 4)); gg.setAttribute('aFrame', new THREE.Float32BufferAttribute(gfr, 4)); gg.setAttribute('aSeed', new THREE.Float32BufferAttribute(gsd, 1)); gg.setAttribute('aStone', new THREE.Float32BufferAttribute(gst, 3));
  const glass = new THREE.Mesh(gg, shopInteriorMat(THREE, plazaY ?? 0));
  glass.name = 'street_shop_glass'; glass.receiveShadow = true; G.add(glass);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2)); sg.computeVertexNormals();
  const sign = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ name: 'mat_shop_sign', map: shopSigns(THREE), transparent: true, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  sign.name = 'street_shop_signs'; G.add(sign);
  return G;
}

/* granite kerbs along the carriageway's edge near the entrance (graphics review r6: "no kerbs, no road edge" - the tarmac met the
   flags in a bare seam). An edge of the road's triangles is a kerb only where no road lies just beyond it (not across a junction
   or where one road tile meets the next). */
/** a test for whether a spot lies on the city's carriageway (not its pavements): (x, z, y) -> boolean */
export function roadProbe(THREE, group) {
  group.updateMatrixWorld(true);
  const roads = []; group.traverse((m) => { if (m.isMesh && /^roads/.test(m.name)) roads.push(m); });
  const isRoad = (m, fi) => { const mt = Array.isArray(m.material) ? (m.geometry.groups.find((g) => fi * 3 >= g.start && fi * 3 < g.start + g.count) || {}).materialIndex : null; const x = mt == null ? m.material : m.material[mt]; return !!x && /road/.test(x.name || '') && !/pavement/.test(x.name || ''); };
  const rc = gridCaster(THREE), o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0);
  const f = (x, z, y) => { o.set(x, y + 3, z); rc.set(o, dn); rc.far = 6; for (const h of rc.intersectObjects(roads, false)) if (isRoad(h.object, h.faceIndex)) { f.y = h.point.y; return true; } return false; };   // (f.y: the carriageway's height at the last hit)
  // a top-down mask of the carriageway round (cx, cz), half-width h m: white flags, black road (the forecourt is cut away over it)
  f.mask = (cx, cz, h, N = 512) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.fillStyle = '#000';
    const v = new THREE.Vector3(), px = (q) => [(q.x - cx) / (2 * h) * N + N / 2, (q.z - cz) / (2 * h) * N + N / 2];
    for (const m of roads) { const G = m.geometry, P = G.attributes.position, I = G.index, n = I ? I.count : P.count;
      for (let k = 0; k < n; k += 3) { if (!isRoad(m, k / 3)) continue; const pts = [0, 1, 2].map((j) => px(v.fromBufferAttribute(P, I ? I.getX(k + j) : k + j).applyMatrix4(m.matrixWorld)));
        if (pts.every(([x]) => x < 0) || pts.every(([x]) => x > N) || pts.every(([, y]) => y < 0) || pts.every(([, y]) => y > N)) continue;
        g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.lineTo(...pts[2]); g.closePath(); g.fill(); } }
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(0, 0, N, N);   /* (a white rim: clamped beyond the mask, nothing is cut) */
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.channel = 1; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const D = g.getImageData(0, 0, N, N).data;   // (on the road? - for the walker, who steps down the kerb onto it)
    t.userData.road = (x, z) => { const i = Math.floor((x - cx) / (2 * h) * N + N / 2), j = Math.floor((z - cz) / (2 * h) * N + N / 2); return i >= 0 && j >= 0 && i < N && j < N && D[4 * (j * N + i)] < 128; };
    return t;
  };
  return f;
}

/** The entrance's square is laid level where you come up, but the street falls away under one side of it: level to its rim it stood half a metre proud there, a step nobody had drawn, and hid the feet of whoever
 *  stood past it (reviews r139: "two pedestrians have no feet"). From 8.5 m out it is graded down to the street instead. g: the drawn ground there, or null */
export function squareLevel(level, g, r) { if (g == null || g >= level || level - g > 2 || r <= 8.5) return level; const t = Math.min(1, (r - 8.5) / 9); return level + (g + 0.012 - level) * t * t * (3 - 2 * t); }

/** The ground beside the raised pavements. The city's pavements are laid 42 cm over its ground (one sheet of 20 m triangles) and only brought down to it round the entrance, so past 20 m each stood over a gully along the
 *  shopfronts: the shops' own panels showed through it as "a gap through the ground", and whoever stood by it was cut off at the shins (reviews r139 - r140, all). A half-metre grid that lies level with the nearest
 *  pavement's edge for 2.5 m, then runs down to the ground again by 13 m; none on a carriageway or grass, nor where the ground is as high already. */
export function groundVerge(THREE, group, centre, R = 62, S = 0.5) {
  group.updateMatrixWorld(true); const C = 4, nc = Math.ceil(2 * R / C), cells = Array.from({ length: nc * nc }, () => []), T = [], v = [0, 1, 2].map(() => new THREE.Vector3()), x0 = centre.x - R, z0 = centre.z - R; let mat = null;
  group.traverse((m) => { if (!m.isMesh || !/^(terrain|green|roads)/.test(m.name || '') || !m.geometry.attributes.position) return; const P = m.geometry.attributes.position, I = m.geometry.index, N = I ? I.count : P.count, mats = [].concat(m.material), G = m.geometry.groups; if (/^terrain/.test(m.name) && !mat) mat = mats[0];
    for (let k = 0; k < N; k += 3) { for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, I ? I.getX(k + j) : k + j).applyMatrix4(m.matrixWorld); const [a, b, c] = v, ax = Math.min(a.x, b.x, c.x), bx = Math.max(a.x, b.x, c.x), az = Math.min(a.z, b.z, c.z), bz = Math.max(a.z, b.z, c.z);
      if (bx < x0 || bz < z0 || ax > x0 + 2 * R || az > z0 + 2 * R) continue; const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-6) continue;
      const g = mats.length > 1 ? G.find((q) => k >= q.start && k < q.start + q.count) : null, nm = ((g ? mats[g.materialIndex] : mats[0]) || {}).name || '', kind = /^terrain/.test(m.name) ? 0 : /pavement/.test(nm) ? 1 : /^green/.test(m.name) ? 3 : 2, id = T.length; T.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, det, kind);
      for (let i = Math.max(0, Math.floor((ax - x0) / C)); i <= Math.min(nc - 1, Math.floor((bx - x0) / C)); i++) for (let j = Math.max(0, Math.floor((az - z0) / C)); j <= Math.min(nc - 1, Math.floor((bz - z0) / C)); j++) cells[j * nc + i].push(id); } });
  if (!mat) return null; const Q = new Float64Array(T), n = Math.round(2 * R / S) + 1, NN = n * n, gy = new Float32Array(NN).fill(NaN), py = new Float32Array(NN).fill(NaN), bar = new Uint8Array(NN), seed = new Int32Array(NN).fill(-1), dg = new Float32Array(NN).fill(99);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * S, z = z0 + j * S, o = j * n + i, ci = Math.min(nc - 1, Math.floor(i * S / C)), cj = Math.min(nc - 1, Math.floor(j * S / C)); if (Math.hypot(x - centre.x, z - centre.z) > R) { bar[o] = 1; continue; }
    for (const t of cells[cj * nc + ci]) { const cx = Q[t + 6], cz = Q[t + 8], d = Q[t + 9], u = ((Q[t + 5] - cz) * (x - cx) + (cx - Q[t + 3]) * (z - cz)) / d, w = ((cz - Q[t + 2]) * (x - cx) + (Q[t] - cx) * (z - cz)) / d; if (u < -1e-5 || w < -1e-5 || u + w > 1.00001) continue;
      const h = u * Q[t + 1] + w * Q[t + 4] + (1 - u - w) * Q[t + 7], k = Q[t + 10]; if (k === 0) gy[o] = isNaN(gy[o]) ? h : Math.max(gy[o], h); else if (k === 1) py[o] = isNaN(py[o]) ? h : Math.max(py[o], h); else { bar[o] = Math.max(bar[o], k === 3 ? 2 : 1); if (k === 3) dg[o] = 0; } } }
  for (let o = 0; o < NN; o++) if (!isNaN(py[o]) && !(bar[o] === 1)) { if (isNaN(gy[o]) || py[o] - gy[o] > 1.2 || py[o] < gy[o]) py[o] = NaN; else seed[o] = o; }
  /* each point's nearest pavement (and how far off the grass is), swept forward and back */
  const dist = (o, s) => Math.hypot(o % n - s % n, Math.floor(o / n) - Math.floor(s / n)) * S;
  for (let pass = 0; pass < 4; pass++) { const f = pass % 2 === 0; for (let a = 0; a < NN; a++) { const o = f ? a : NN - 1 - a, i = o % n, j = (o - i) / n; for (const [di, dj] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) { const i2 = i + (f ? di : -di), j2 = j + (f ? dj : -dj); if (i2 < 0 || j2 < 0 || i2 >= n || j2 >= n) continue; const q = j2 * n + i2; dg[o] = Math.min(dg[o], dg[q] + S * Math.hypot(di, dj));
      if (bar[o] || !isNaN(py[o]) || seed[q] < 0) continue; if (seed[o] < 0 || dist(o, seed[q]) < dist(o, seed[o])) seed[o] = seed[q]; } } }
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lift = new Float32Array(NN);
  for (let o = 0; o < NN; o++) { if (bar[o] || seed[o] < 0 || isNaN(gy[o])) continue; const d = dist(o, seed[o]); lift[o] = !isNaN(py[o]) ? py[o] - gy[o] : d > 13 ? 0 : Math.max(0, py[seed[o]] - gy[o]) * (1 - ss(1.5, 13, d))   /* (let down over 2.5 m it was a bank by the corner shop, one in five: "paving swells into a hump", reviews r151, r152) */ * ss(0, 1.5, dg[o]); }
  for (let pass = 0; pass < 4; pass++) { const L = lift.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const o = j * n + i; if (bar[o] || !isNaN(py[o]) || !(L[o] > 0) || dist(o, seed[o]) < 0.6) continue; let s = L[o] * 2, w = 2; for (const q of [o - 1, o + 1, o - n, o + n]) if (!bar[q]) { s += L[q]; w++; } lift[o] = s / w; } }
  const id = new Int32Array(NN).fill(-1), pos = [], ix = [], at = (o) => { if (id[o] < 0) { id[o] = pos.length / 3; pos.push(x0 + (o % n) * S, gy[o] + (!isNaN(py[o]) ? lift[o] - 0.03 : lift[o] > 0.012 ? lift[o] : -0.04), z0 + Math.floor(o / n) * S); } return id[o]; };
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i, q = [a, a + 1, a + n, a + n + 1]; if (q.some((o) => bar[o] || isNaN(gy[o])) || q.every((o) => !isNaN(py[o])) || !q.some((o) => lift[o] > 0.05)) continue; ix.push(at(a), at(a + n), at(a + 1), at(a + 1), at(a + n), at(a + n + 1)); }
  if (!ix.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = 'terrain_verge'; m.receiveShadow = true; groundUVs(THREE, m, PAVE_M); g.applyMatrix4(group.matrixWorld.clone().invert()); return m;
}

/** The height of the ground as it is drawn: the player walked at the terrain model's own height, but the street's ground is drawn from other pieces (the city's terrain and pavements, a few centimetres over it; the
 *  square, laid level up to 65 cm over it on the low side), so the eye was too low there; and the furniture, set at the square's level, was sunk wherever the terrain is drawn over the square. Triangles within R m of the centre, in 4 m cells. f(x, z, road, near) -> the top one there within 1.5 m
 *  of the height `near` (of the carriageway alone if road), or null */
export function groundSampler(THREE, group, centre, R = 95) {
  group.updateMatrixWorld(true); const C = 4, n = Math.ceil(2 * R / C), cells = Array.from({ length: n * n }, () => []), T = [], v = [0, 1, 2].map(() => new THREE.Vector3()), x0 = centre.x - R, z0 = centre.z - R;
  group.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || !/^(terrain|green_\d|roads)/.test(m.name || '') || !m.geometry.attributes.position) return; const P = m.geometry.attributes.position, I = m.geometry.index, N = I ? I.count : P.count, mats = [].concat(m.material), G = m.geometry.groups;
    for (let k = 0; k < N; k += 3) { for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, I ? I.getX(k + j) : k + j).applyMatrix4(m.matrixWorld); const [a, b, c] = v, ax = Math.min(a.x, b.x, c.x), bx = Math.max(a.x, b.x, c.x), az = Math.min(a.z, b.z, c.z), bz = Math.max(a.z, b.z, c.z);
      if (bx < x0 || bz < z0 || ax > x0 + 2 * R || az > z0 + 2 * R) continue; const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-6) continue;
      const g = mats.length > 1 ? G.find((q) => k >= q.start && k < q.start + q.count) : null, nm = ((g ? mats[g.materialIndex] : mats[0]) || {}).name || '', road = /^roads/.test(m.name) && /road/.test(nm) && !/pavement/.test(nm) ? 1 : 0, id = T.length; T.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, det, road);
      for (let i = Math.max(0, Math.floor((ax - x0) / C)); i <= Math.min(n - 1, Math.floor((bx - x0) / C)); i++) for (let j = Math.max(0, Math.floor((az - z0) / C)); j <= Math.min(n - 1, Math.floor((bz - z0) / C)); j++) cells[j * n + i].push(id); } });
  const Q = new Float64Array(T);
  return (x, z, road, near, tol = 1.5) => { const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C); if (i < 0 || j < 0 || i >= n || j >= n) return null; let y = null;
    for (const t of cells[j * n + i]) { if (road && !Q[t + 10]) continue; const cx = Q[t + 6], cz = Q[t + 8], d = Q[t + 9], u = ((Q[t + 5] - cz) * (x - cx) + (cx - Q[t + 3]) * (z - cz)) / d, w = ((cz - Q[t + 2]) * (x - cx) + (Q[t] - cx) * (z - cz)) / d; if (u < -1e-5 || w < -1e-5 || u + w > 1.00001) continue;
      const h = u * Q[t + 1] + w * Q[t + 4] + (1 - u - w) * Q[t + 7]; if (Math.abs(h - near) < tol && (y == null || h > y)) y = h; } return y; };
}

/* granite kerb stones: one flat grey colour read as "a huge flat grey slab with no bevel" (blind reviews r168, r169). A canvas of grey granite speckle, a dark
   joint at each stone's end, a pale worn arris where the top meets the face and a gutter-dirty foot; u counts stones along the run, v is the top (0 - 0.5)
   then the face (0.5 - 1). The face is shaded darker again by vertex colour */
export const KERB_STONE = { len: 0.9, phase: (x, z) => ((x * 0.61 + z * 0.79) / 0.9) % 1 };
let _kerbTex = null;
function kerbStoneTex(THREE) {
  if (_kerbTex || typeof document === 'undefined') return _kerbTex;
  const W = 512, Hh = 256, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'), im = g.createImageData(W, Hh);
  let sd = 1234567; const rnd = () => ((sd = (Math.imul(sd, 1103515245) + 12345) >>> 0) / 4294967296);   /* (imul: as a plain product it ran past the exact integers and repeated every 419 draws - the stones were woven like a doormat) */
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const v = j / Hh, u = i / W; let L = 0.86 + (rnd() - 0.5) * 0.16;
    if (rnd() < 0.06) L *= 0.7; else if (rnd() < 0.04) L *= 1.15;   /* the granite's dark and light grains */
    if (v < 0.5) { const t = v / 0.5; if (t > 0.86) L *= 1.12; L *= 0.96 + 0.04 * Math.sin(u * 9.0 + 1.3); }   /* top: the arris at its road edge worn pale */
    else { const t = (v - 0.5) / 0.5; if (t < 0.08) L *= 1.1; L *= 1 - 0.28 * Math.pow(t, 2); }   /* face: pale arris, darkening to gutter dirt at its foot */
    if (u < 0.006 || u > 0.994) L *= 0.5; else if (u < 0.014 || u > 0.986) L *= 0.8;   /* the joint between stones */
    const o = (j * W + i) * 4, q = Math.max(0, Math.min(255, Math.round(L * 228))); im.data[o] = q; im.data[o + 1] = Math.round(q * 0.985); im.data[o + 2] = Math.round(q * 0.96); im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); _kerbTex = new THREE.CanvasTexture(c); _kerbTex.colorSpace = THREE.SRGBColorSpace; _kerbTex.wrapS = THREE.RepeatWrapping; _kerbTex.wrapT = THREE.ClampToEdgeWrapping; _kerbTex.anisotropy = 8;
  return _kerbTex;
}

/* what a city carriageway has let into it: round manhole covers and square hatches in their tar collars, and the long reinstated trenches of the gas and the cable, darker tarmac between two sealed edges. The
   road in front of the entrance was bare grey from kerb to kerb ("bare asphalt fills the lower half", reviews r138, both). Laid out from the square outward, square to the nearest kerb */
let _ironM = null;
function ironAtlas(THREE) {
  return canvasTex(THREE, 512, 512, (g) => { const r = mulberry32(4711); g.clearRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(100,99,98,0.88)'; g.fillRect(0, 0, 250, 512); for (let i = 0; i < 26000; i++) { const v = 55 + r() * 110 | 0; g.fillStyle = `rgba(${v},${v},${v},0.4)`; g.fillRect(r() * 250, r() * 512, 1 + (r() < 0.2), 1 + (r() < 0.2)); }
    for (const x0 of [4, 234]) { g.fillStyle = 'rgba(56,56,57,0.6)'; g.beginPath(); g.moveTo(x0, 0); for (let y = 0; y <= 512; y += 32) g.lineTo(x0 + (y % 512 ? (r() - 0.5) * 5 : 0), y); for (let y = 512; y >= 0; y -= 32) g.lineTo(x0 + 13 + (y % 512 ? (r() - 0.5) * 5 : 0), y); g.fill(); }
    const cell = (cy, round) => { const cx = 384, R0 = 122; const ring = (q, st) => { g.fillStyle = st; g.beginPath(); if (round) g.arc(cx, cy, q, 0, 7); else g.rect(cx - q * 0.94, cy - q * 0.94, q * 1.88, q * 1.88); g.fill(); };
      ring(R0, 'rgba(66,66,66,0.92)'); ring(R0 - 12, '#8b8985'); ring(R0 - 20, '#191919'); ring(R0 - 24, '#6d6964');
      g.save(); g.beginPath(); if (round) g.arc(cx, cy, R0 - 26, 0, 7); else g.rect(cx - 90, cy - 90, 180, 180); g.clip();
      for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) { const px = cx + x * 15 + (y % 2 ? 7.5 : 0), py = cy + y * 13; g.save(); g.translate(px, py); g.rotate((x + y) % 2 ? 0.785 : -0.785); g.fillStyle = 'rgba(26,24,22,0.75)'; g.fillRect(-5.5, -1.2, 12, 5); g.fillStyle = '#a29d95'; g.fillRect(-6, -2.2, 12, 4.4); g.restore(); }
      if (!round) { g.strokeStyle = '#161616'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx - 90, cy - 90); g.lineTo(cx + 90, cy + 90); g.stroke(); }
      for (const [x, y] of round ? [[-58, 0], [58, 0]] : [[-52, 40], [52, -40]]) { g.fillStyle = '#151515'; g.fillRect(cx + x - 9, cy + y - 6, 18, 12); }
      const sh = g.createRadialGradient(cx - 30, cy - 30, 10, cx, cy, 110); sh.addColorStop(0, 'rgba(120,84,52,0.05)'); sh.addColorStop(1, 'rgba(70,44,26,0.32)'); g.fillStyle = sh; g.fillRect(cx - 120, cy - 120, 240, 240); g.restore(); };
    cell(128, true); cell(384, false); }, { aniso: 16 });
}
function roadIron(THREE, k, hit, segs, centre, R, dashes = []) {
  if (!segs.length || typeof document === 'undefined') return; const rng = mulberry32(9173), pos = [], uv = [], idx = [];
  const near = (x, z) => { let b = null, bd = 1e9; for (const s of segs) { const d = Math.hypot(s[0] - x, s[1] - z); if (d < bd) { bd = d; b = s; } } return [b, bd]; };
  const quad = (P, U) => { const n = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(...P[i]); uv.push(...U[i]); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const cand = []; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const x = centre.x + (i + (rng() - 0.5) * 0.8) * 4.5, z = centre.z + (j + (rng() - 0.5) * 0.8) * 4.5, d = Math.hypot(x - centre.x, z - centre.z); if (d < R - 4 && d > 6) cand.push([d, x, z, rng(), rng()]); }
  cand.sort((p, q) => p[0] - q[0]); const cov = [], tr = [];
  for (const [, x, z, u, v] of cand) { if (cov.length >= 18 && tr.length >= 5) break; const [s, sd] = near(x, z); if (!s || sd < 1.3 || sd > 9) continue; const y = hit(x, z, s[4]); if (y == null) continue; const tx = -s[3], tz = s[2], nx = s[2], nz = s[3];
    if (tr.length < 5 && !tr.some(([a, b]) => Math.hypot(a - x, b - z) < 13)) {   /* a trench: along the kerb, 0.7 m wide, as far as the road goes on level with it */
      const run = []; for (let q = -5; q <= 5; q++) { const px = x + tx * q * 1.4, pz = z + tz * q * 1.4, yl = hit(px - nx * 0.38, pz - nz * 0.38, y), yr = hit(px + nx * 0.38, pz + nz * 0.38, y); if (yl == null || yr == null || near(px, pz)[1] < 0.9) { if (q < 0) { run.length = 0; continue; } break; } run.push([px, pz, yl, yr]); }
      if (run.length > 4) { tr.push([x, z]); for (let q = 0; q + 1 < run.length; q++) { const [ax, az, al, ar] = run[q], [bx, bz, bl, br] = run[q + 1], E = 0.006, w = 0.3;
          quad([[ax - nx * w, al + E, az - nz * w], [bx - nx * w, bl + E, bz - nz * w], [bx + nx * w, br + E, bz + nz * w], [ax + nx * w, ar + E, az + nz * w]], [[0.008, 0], [0.008, 1], [0.48, 1], [0.48, 0]]); } continue; } }
    if (cov.length >= 18 || cov.some(([a, b]) => Math.hypot(a - x, b - z) < 5.5) || dashes.some(([a, b]) => Math.hypot(a - x, b - z) < 2.1)) continue;   /* (nor under a lane mark: the paint ran straight over the iron - reviews r139 - r140, all) */ const h = 0.41 * (v < 0.55 ? 1 : 0.9), rnd = v < 0.55, P = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([p, q]) => { const px = x + tx * p + nx * q, pz = z + tz * p + nz * q, yy = hit(px, pz, y); return yy == null ? null : [px, yy + 0.008, pz]; });
    if (P.some((p) => !p)) continue; cov.push([x, z]); const v0 = rnd ? 0.5 : 0; quad(P, [[0.505, v0 + 0.004], [0.995, v0 + 0.004], [0.995, v0 + 0.496], [0.505, v0 + 0.496]]); }
  if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  _ironM = _ironM || new THREE.MeshStandardMaterial({ name: 'mat_road_iron', map: ironAtlas(THREE), roughness: 0.75, metalness: 0.1, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  if (!_ironM.userData.stones) { _ironM.userData.stones = true; _ironM.onBeforeCompile = (sh) => {   /* the filled trench is stones and binder too: smooth between its edges, it lay like a strip of lino */
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRW;
float rH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float rN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }${ROAD_STONES}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
if (vMapUv.x < 0.49) { vec2 p = vRW.xz + 17.0; diffuseColor.rgb *= roadStones(p, max(length(dFdx(p)), length(dFdy(p)))).x * mix(0.88, 1.12, rN(p * 3.1)) * mix(0.9, 1.1, rN(p * 11.0)); }`); };
    _ironM.customProgramCacheKey = () => 'roadIron1'; }
  const m = new THREE.Mesh(g, _ironM); m.name = 'street_road_iron'; m.receiveShadow = true; m.userData.count = { covers: cov.length, trenches: tr.length }; k.add(m);
}

/* the kerb-run lamp columns of the last kerbs() built, so streetFurniture's forecourt lamps keep clear of them (r146: two columns side by side in 09b) */
let _kerbPosts = [];
function kerbs(THREE, group, centre, R = 45) {
  group.updateMatrixWorld(true);
  const roads = []; group.traverse((m) => { if (m.isMesh && /^roads/.test(m.name)) roads.push(m); });
  const isRoad = (m, fi) => { const mt = Array.isArray(m.material) ? (m.geometry.groups.find((g) => fi * 3 >= g.start && fi * 3 < g.start + g.count) || {}).materialIndex : null; const x = mt == null ? m.material : m.material[mt]; return !!x && /road/.test(x.name || '') && !/pavement/.test(x.name || ''); };
  const rc = gridCaster(THREE), o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0);
  const roadAt = (x, z, y) => { o.set(x, y + 3, z); rc.set(o, dn); rc.far = 6; for (const h of rc.intersectObjects(roads, false)) if (isRoad(h.object, h.faceIndex)) return true; return false; };
  const edges = [], lpos = [], cpos = [], cdash = [], grates = [], posts = []; let run = 0, cl = 0, prun = 7; _kerbPosts = posts;
  const segs = [], pos = [], idx = [], H = 0.13, W = 0.24, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const nrm = [], kuv = [], kcol = [], quad = (p0, p1, p2, p3, nv, uv4, sh = 1) => { const n = pos.length / 3; pos.push(...p0, ...p1, ...p2, ...p3); for (let q = 0; q < 4; q++) { nrm.push(...nv); kcol.push(sh, sh, sh); } kuv.push(...(uv4 || [0, 0, 0, 0, 0, 0, 0, 0]));
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];   /* wind each quad to face its normal (DoubleSide flips a back face's) */
    if ((uy * vz - uz * vy) * nv[0] + (uz * vx - ux * vz) * nv[1] + (ux * vy - uy * vx) * nv[2] >= 0) idx.push(n, n + 1, n + 2, n, n + 2, n + 3); else idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
  for (const m of roads) {
    const g = m.geometry, P = g.attributes.position, I = g.index; if (!I) continue; const cnt = new Map(), key = (i, j) => (i < j ? i + ',' + j : j + ',' + i);
    for (let f = 0; f < I.count / 3; f++) { if (!isRoad(m, f)) continue; const t = [I.getX(3 * f), I.getX(3 * f + 1), I.getX(3 * f + 2)];
      for (let e = 0; e < 3; e++) { const i = t[e], j = t[(e + 1) % 3], k = key(i, j); const q = cnt.get(k); if (q) q.n++; else cnt.set(k, { n: 1, i, j, o: t[(e + 2) % 3] }); } }
    // the outward normals summed at each corner, so neighbouring lengths meet in a mitre instead of a sawtooth of
    // offset rectangles (graphics review r25: "the kerb's stepped, sawtooth edge, like stacked rectangles")
    const vn = new Map(), addN = (i, x, z) => { const q = vn.get(i) || [0, 0]; q[0] += x; q[1] += z; vn.set(i, q); };
    for (const { n, i, j, o: ko } of cnt.values()) { if (n !== 1) continue;
      a.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, j).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, ko).applyMatrix4(m.matrixWorld);
      const L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 1e-4) continue; let nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
      if ((c.x - (a.x + b.x) / 2) * nx + (c.z - (a.z + b.z) / 2) * nz > 0) { nx = -nx; nz = -nz; } addN(i, nx, nz); addN(j, nx, nz); }
    const miter = (i, nx, nz) => { const q = vn.get(i); if (!q) return [nx * W, nz * W]; const l = Math.hypot(q[0], q[1]); if (l < 1e-6) return [nx * W, nz * W];
      const mx = q[0] / l, mz = q[1] / l, cos = Math.max(0.5, mx * nx + mz * nz); return [mx * W / cos, mz * W / cos]; };
    for (const { n, i, j, o: ko } of cnt.values()) { if (n !== 1) continue;
      a.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, j).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, ko).applyMatrix4(m.matrixWorld);
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, L = Math.hypot(b.x - a.x, b.z - a.z); const dc = Math.min(Math.hypot(a.x - centre.x, a.z - centre.z), Math.hypot(b.x - centre.x, b.z - centre.z)); if (L < 0.2 || dc > R) continue;   /* (not under the forecourt's disc, which paves over the road there) */
      let nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; if ((c.x - mx) * nx + (c.z - mz) * nz > 0) { nx = -nx; nz = -nz; }   // outward, away from the road
      if (roadAt(mx + nx * 0.4, mz + nz * 0.4, (a.y + b.y) / 2)) continue;
      segs.push([mx, mz, nx, nz, (a.y + b.y) / 2]); edges.push([a.x, a.z, b.x, b.z, nx, nz]);
      const ya = a.y + 0.005, yb = b.y + 0.005, [oax, oaz] = miter(i, nx, nz), [obx, obz] = miter(j, nx, nz);
      const us = KERB_STONE.phase(a.x, a.z), ue = us + L / KERB_STONE.len;   /* (u in stones along the run: a joint every 0.9 m) */
      quad([a.x, ya + H, a.z], [b.x, yb + H, b.z], [b.x + obx, yb + H, b.z + obz], [a.x + oax, ya + H, a.z + oaz], [0, 1, 0], [us, 0.52, ue, 0.52, ue, 0.98, us, 0.98], 1);   /* top: one shared up normal, so the short lengths shade as a single stone */
      quad([a.x, ya - 0.05, a.z], [b.x, yb - 0.05, b.z], [b.x, yb + H, b.z], [a.x, ya + H, a.z], [-nx, 0, -nz], [us, 0.02, ue, 0.02, ue, 0.48, us, 0.48], 1);  /* face to the road (a canvas's first row is its last in v: the pale arris lay at the gutter and the dirt along the top, on a face shaded near black - review r147) */
      // double yellow lines in the gutter, and a drain grate every 9 m or so (graphics review r13: "a muddy slab with no markings or gutters")
      for (const off of [0.16, 0.34]) { const ix = -nx * off, iz = -nz * off, jx = -nx * (off + 0.1), jz = -nz * (off + 0.1);
        lpos.push(a.x + ix, ya + 0.008, a.z + iz, b.x + ix, yb + 0.008, b.z + iz, b.x + jx, yb + 0.008, b.z + jz, a.x + jx, ya + 0.008, a.z + jz); }
      /* a dashed white centre line: the carriageway in front of every street shot was a bare grey plane (blind reviews r38 - r40: "a vast empty road") */
      cl += L; if (cl > 4.5) { cl = 0; let w = 0.5; const yy = (a.y + b.y) / 2; while (w < 18 && roadAt(mx - nx * w, mz - nz * w, yy)) w += 0.5;
        const cx = mx - nx * w / 2, cz = mz - nz * w / 2; if (w > 5.5 && w < 18 && !cdash.some(([qx, qz]) => Math.hypot(qx - cx, qz - cz) < 3)) { cdash.push([cx, cz]); const dx = (b.x - a.x) / L * 1.4, dz = (b.z - a.z) / L * 1.4, px = nx * 0.06, pz = nz * 0.06, Y = yy + 0.009;
          cpos.push(cx - dx - px, Y, cz - dz - pz, cx + dx - px, Y, cz + dz - pz, cx + dx + px, Y, cz + dz + pz, cx - dx + px, Y, cz - dz + pz); } }
      /* lamp columns and the odd litter bin along the pavement beyond the forecourt, set back from the kerb face: the streets away from the entrance stood bare (blind review r125: "no street furniture density") */
      prun += L; if (prun > 10 && dc > 14) { const px = mx + nx * 0.62, pz = mz + nz * 0.62; if (!posts.some((q) => Math.hypot(q[0] - px, q[2] - pz) < 11) && !roadAt(px + nx * 0.5, pz + nz * 0.5, (a.y + b.y) / 2)) { prun = 0; posts.push([px, (a.y + b.y) / 2 + H, pz, Math.atan2(-nx, -nz), posts.length % 2 === 1]); } }
      run += L; if (run > 9) { run = 0; grates.push([mx - nx * 0.25, (a.y + b.y) / 2 + 0.01, mz - nz * 0.25, Math.atan2(b.x - a.x, b.z - a.z), nx, nz]); }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(kuv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(kcol, 3));
  const k = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'mat_kerb', color: 0xb0aea8, map: kerbStoneTex(THREE), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); k.name = 'street_kerbs'; k.receiveShadow = true; k.castShadow = true;
  if (cpos.length) { const cg = new THREE.BufferGeometry(), ci = []; for (let n = 0; n < cpos.length / 3; n += 4) ci.push(n, n + 1, n + 2, n, n + 2, n + 3);
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3)); cg.setIndex(ci); cg.computeVertexNormals();
    const cm = new THREE.Mesh(cg, paintWear(new THREE.MeshStandardMaterial({ name: 'mat_road_centre', color: 0xdcdcd4, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); cm.name = 'street_centre_lines'; cm.receiveShadow = true; k.add(cm); }
  if (lpos.length) { const lg = new THREE.BufferGeometry(), li = []; for (let n = 0; n < lpos.length / 3; n += 4) li.push(n, n + 1, n + 2, n, n + 2, n + 3);
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3)); lg.setIndex(li); lg.computeVertexNormals();
    const lm = new THREE.Mesh(lg, paintWear(new THREE.MeshStandardMaterial({ name: 'mat_road_lines', color: 0xd9a514, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); lm.name = 'street_lines'; lm.receiveShadow = true; k.add(lm); }
  /* on a bend the kerb curves in over the ends of a straight grate: push each one out from the kerb until its four corners lie clear of every length near it */
  for (const g of grates) { const near = edges.filter((e) => Math.hypot(e[0] - g[0], e[1] - g[2]) < 3 || Math.hypot(e[2] - g[0], e[3] - g[2]) < 3), s_ = Math.sin(g[3]), c_ = Math.cos(g[3]);
    const cuts = () => { for (const [u, v] of [[0.23, 0.31], [0.23, -0.31], [-0.23, 0.31], [-0.23, -0.31], [0.23, 0], [-0.23, 0]]) { const x = g[0] + u * c_ + v * s_, z = g[2] - u * s_ + v * c_; for (const [x0, z0, x1, z1, nx, nz] of near) { const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz))), px = x - x0 - dx * t, pz = z - z0 - dz * t; if (Math.hypot(px, pz) < 0.04 || (t > 0 && t < 1 && px * nx + pz * nz > 0 && px * nx + pz * nz < 0.4)) return true; } } return false; };
    for (let k = 0; k < 12 && cuts(); k++) { g[0] -= g[4] * 0.05; g[2] -= g[5] * 0.05; } }
  if (grates.length) { const gm = new THREE.MeshStandardMaterial({ name: 'mat_grate', color: 0x66625c, roughness: 0.6, metalness: 0.15 }), sm = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 1 });
    for (const [x, y, z, yaw] of grates) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.01, 0.62), sm));
      for (let i = -3; i <= 3; i++) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, 0.56).translate(i * 0.055, 0.008, 0), gm));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.03).translate(0, 0.008, 0.3), gm), new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.03).translate(0, 0.008, -0.3), gm));
      g.position.set(x, y, z); g.rotation.y = yaw; /* (its long side to the kerb: across the road it read as "a black strip lying over the zig-zag" - blind reviews r267) */ g.name = 'street_grate'; k.add(g); } }
  if (posts.length) {   /* instanced: one draw per part for every column, not a mesh each (the station hand-over budget) */
    const green = new THREE.MeshStandardMaterial({ name: 'mat_lamp_column', color: 0x2b3530, roughness: 0.45, metalness: 0.55 }), lens = new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffe6bf, emissiveIntensity: 0.5, roughness: 0.3 }),
      binM = new THREE.MeshStandardMaterial({ name: 'mat_street_bin', color: 0x1c1d1f, roughness: 0.55, metalness: 0.35 }), bandM = new THREE.MeshStandardMaterial({ color: 0xa8842c, roughness: 0.45, metalness: 0.6 });
    const parts = [[new THREE.CylinderGeometry(0.15, 0.19, 0.9, 10).translate(0, 0.45, 0), green, 0], [new THREE.CylinderGeometry(0.065, 0.11, 7.2, 10).translate(0, 4.5, 0), green, 0],
      [new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10).translate(0, 0.94, 0), green, 0],
      [new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8).rotateX(Math.PI / 2 - 0.12).translate(0, 8.15, 0.72), green, 0],
      [new THREE.BoxGeometry(0.26, 0.11, 0.62).translate(0, 8.22, 1.6), green, 0], [new THREE.BoxGeometry(0.21, 0.025, 0.5).translate(0, 8.155, 1.6), lens, 0],
      [new THREE.CylinderGeometry(0.24, 0.21, 0.82, 14).translate(0.55, 0.41, -0.15), binM, 1], [new THREE.CylinderGeometry(0.265, 0.265, 0.09, 14).translate(0.55, 0.86, -0.15), binM, 1],
      [new THREE.CylinderGeometry(0.245, 0.245, 0.05, 14).translate(0.55, 0.62, -0.15), bandM, 1]];
    const mtx = new THREE.Matrix4(), qy = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    const byMat = new Map();   /* merged into one plain mesh per material: an InstancedMesh compiled fresh shader variants and slowed the stairs hand-over */
    for (const [g, m, isBin] of parts) { const src = g.index ? g.toNonIndexed() : g; for (const [x, y, z, yaw, hasBin] of posts) { if (isBin && !hasBin) continue;
        qy.setFromAxisAngle(up, yaw); at.set(x, y, z); mtx.compose(at, qy, one); const c = src.clone().applyMatrix4(mtx); const e = byMat.get(m) || { P: [], N: [], bin: isBin }; e.P.push(...c.attributes.position.array); e.N.push(...c.attributes.normal.array); byMat.set(m, e); c.dispose(); } }
    for (const [m, e] of byMat) { const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(e.P, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(e.N, 3));
      const mm = new THREE.Mesh(bg, m); mm.castShadow = true; mm.receiveShadow = true; mm.name = e.bin ? 'street_bin_row' : 'street_lamp_row'; k.add(mm); }
  }
  try { roadIron(THREE, k, (x, z, y) => { o.set(x, y + 3, z); rc.set(o, dn); rc.far = 6; for (const h of rc.intersectObjects(roads, false)) if (isRoad(h.object, h.faceIndex)) return h.point.y; return null; }, segs, centre, R, cdash); } catch (e) { console.warn('[sim] road ironwork', e && e.message); }
  return k;
}

/* how far the carriageway is let down below the forecourt's flags, d m from the entrance: a kerb's height in the square, easing out by 30 m */
export const kerbDrop = (d) => 0.145 * (d < 18.5 ? 1 : Math.max(0, (30 - d) / 11.5));

/* cuts a ground mesh away over the carriageway mask (half-width h round centre): the flags stop at the kerb */
export function cutForRoad(THREE, mesh, mask, centre, h) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const cut = mats.map((m) => { const c = m.clone(); c.alphaMap = mask; c.alphaTest = 0.5; c.userData.aoCut = true; if (m.userData.wear) { c.userData.wear = false; pavingWear(c); }   /* (a clone keeps no shader hook: the forecourt and terrain had lost their wear, and the entrance's own square stood out from them in a hard edge) */ return c; }); mesh.material = Array.isArray(mesh.material) ? cut : cut[0];
  mesh.updateMatrixWorld(true); const P = mesh.geometry.attributes.position, uv1 = new Float32Array(P.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); uv1[2 * i] = (v.x - centre.x) / (2 * h) + 0.5; uv1[2 * i + 1] = (v.z - centre.z) / (2 * h) + 0.5; }
  mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  const rc3 = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { rc3[3 * i] = uv1[2 * i]; rc3[3 * i + 1] = uv1[2 * i + 1]; rc3[3 * i + 2] = 1; }
  mesh.geometry.setAttribute('aRoadCut', new THREE.BufferAttribute(rc3, 3));   /* (the occlusion pass cuts by the same mask: index.js _initAO) */
}

/* a paved forecourt round the entrance and the furniture on it; returns the group */
/** Drop the yellow gutter-line quads inside a crossing's zig-zag zone (streetFurniture's G.userData.crossZone). */
export function trimYellowsAtCrossing(group, Zc) {
  const lm = Zc && group.getObjectByName('street_lines'); if (!lm) return;
  lm.updateMatrixWorld(true); const P = lm.geometry.getAttribute('position'), I = lm.geometry.index, keep = [], e4 = lm.matrixWorld.elements;
  for (let q = 0; q < I.count; q += 6) { let mx = 0, mz = 0; for (let e = 0; e < 3; e++) { const n = I.getX(q + e), x = P.getX(n), y = P.getY(n), z = P.getZ(n); mx += e4[0] * x + e4[4] * y + e4[8] * z + e4[12]; mz += e4[2] * x + e4[6] * y + e4[10] * z + e4[14]; }
    mx = mx / 3 - Zc.x; mz = mz / 3 - Zc.z; const u = mx * Zc.cx + mz * Zc.cz, v = mx * Zc.tx + mz * Zc.tz;
    if (Math.abs(v) < Zc.v && u > Zc.u0 && u < Zc.u1) continue;
    if (Zc.pts && Zc.pts.some(([x, z]) => Math.hypot(mx + Zc.x - x, mz + Zc.z - z) < 1.9)) continue;   /* (and within 1.9 m of an apex: on the bend the kerb leaves the box, and the zig-zag was painted across the double yellows - reviews r141) */
    for (let e = 0; e < 6; e++) keep.push(I.getX(q + e)); }
  lm.geometry.setIndex(keep);
}
/* what a car's lacquer and glass mirror: the kerb-to-kerb road, a pavement and shopfronts, tenements to either side with rows of windows, and a bright, clouded sky that comes down to the roofs
   at the street's ends (x). One picture for all the cars; each turns it to its own heading */
let _carEnv = null, _carEnvT = null;
function streetReflection(THREE) {
  if (_carEnv && _carEnvT === THREE) return _carEnv;
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), Y = (el) => H / 2 - el / Math.PI * H; let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const sk = g.createLinearGradient(0, 0, 0, H / 2); sk.addColorStop(0, '#5f8fc8'); sk.addColorStop(0.6, '#a9c8e6'); sk.addColorStop(1, '#f2f6f8'); g.fillStyle = sk; g.fillRect(0, 0, W, H / 2);
  g.filter = 'blur(7px)'; g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(rnd() * W, Y(0.6 + rnd() * 0.7), 30 + rnd() * 60, 6 + rnd() * 10, 0, 0, 7); g.fill(); } g.filter = 'none';
  const gd = g.createLinearGradient(0, H / 2, 0, H); gd.addColorStop(0, '#8b8880'); gd.addColorStop(0.12, '#6e6c69'); gd.addColorStop(0.5, '#4a4a4b'); gd.addColorStop(1, '#2c2c2d'); g.fillStyle = gd; g.fillRect(0, H / 2, W, H / 2);
  /* the houses: a wall 9 m off on each side, 13 m high, seen at each bearing */
  for (let x = 0; x < W; x++) { const a = (x / W - 0.5) * 2 * Math.PI, s = Math.abs(Math.sin(a)), d = 9 / Math.max(s, 0.09), along = Math.cos(a) * d, sd = Math.sin(a) > 0 ? 1 : 0, lot = Math.floor(along / 9 + 40), top = 11.5 + ((lot * 7 + sd * 3) % 4), e = Math.atan(top / d); const hue = ['#9c6a50', '#b08a62', '#8c5846', '#a87c58'][(lot + sd) % 4];
    g.fillStyle = hue; g.fillRect(x, Y(e), 1, H / 2 - Y(e)); g.fillStyle = 'rgba(40,36,34,0.85)'; g.fillRect(x, Y(e), 1, Math.max(1, (e - Math.atan((top - 0.9) / d)) / Math.PI * H));
    const bay = ((along % 2.6) + 2.6) % 2.6; if (bay > 0.7 && bay < 1.9) for (const h of [4.2, 7.4]) { g.fillStyle = '#28303a'; g.fillRect(x, Y(Math.atan((h + 1.7) / d)), 1, Y(Math.atan(h / d)) - Y(Math.atan((h + 1.7) / d))); }
    g.fillStyle = bay < 2.3 ? '#2b2822' : '#54301f'; g.fillRect(x, Y(Math.atan(2.4 / d)), 1, Y(Math.atan(0.2 / d)) - Y(Math.atan(2.4 / d))); if (bay < 2.2 && lot % 3) { g.fillStyle = '#d8b070'; g.fillRect(x, Y(Math.atan(1.9 / d)), 1, Y(Math.atan(1.0 / d)) - Y(Math.atan(1.9 / d))); }
    g.fillStyle = '#a09c94'; g.fillRect(x, H / 2, 1, Math.max(1, Math.atan(1.0 / (d * 0.6)) / Math.PI * H * 0.35)); }
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; _carEnvT = THREE; return (_carEnv = t);
}
/* road dust on a car's lacquer: a film low down, thrown up behind each wheel and over the tail, thin on the ledges. k: how dirty this one is */
function dusty(m, k) {
  m.customProgramCacheKey = () => 'cardust'; const amt = { value: 0.5 + 0.5 * k };
  m.onBeforeCompile = (sh) => { sh.uniforms.uDust = amt;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCarP; uniform float uDust; float carDust = 0.0;
float cdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cdH(i), cdH(i + vec2(1, 0)), f.x), mix(cdH(i + vec2(0, 1)), cdH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 q = vec2(vCarP.x + vCarP.z * 0.7, vCarP.y); float n = 0.6 * cdN(q * vec2(5.0, 9.0)) + 0.4 * cdN(q * vec2(23.0, 31.0));
  float low = 1.0 - smoothstep(0.26, 0.62, vCarP.y + 0.16 * (n - 0.5));
  float b1 = -1.4 - vCarP.x, b2 = 1.02 - vCarP.x, plume = max(smoothstep(0.0, 0.12, b1) * (1.0 - smoothstep(0.25, 0.75, vCarP.y)), smoothstep(-0.25, 0.05, b2) * (1.0 - smoothstep(0.15, 0.6, b2)) * (1.0 - smoothstep(0.3, 0.7, vCarP.y)));
  carDust = clamp((0.6 * low + 0.45 * plume) * (0.55 + 0.9 * n), 0.0, 0.8) * uDust + 0.035 * n * uDust;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.145, 0.115), carDust); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, carDust);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - 0.9 * carDust; material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.6, carDust);'); };
}

export function streetFurniture(THREE, centre, y0, blockers, seed, onRoad = null, carTpl = null, groundAt = null, inside = null, behind = null) {
  const rng = mulberry32(seed + 7), G = new THREE.Group(); G.name = 'street_furniture';
  const pmat = new THREE.MeshStandardMaterial({ name: 'mat_paving', map: paving(THREE, rng), color: 0xd4d0c8, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); pavingWear(pmat);
  const plaza = new THREE.Mesh(new THREE.RingGeometry(0, 18, 56, 36).rotateX(-Math.PI / 2), pmat)   /* (rings, not a fan of 18 m slivers; 0.5 m rings, as a 1.5 m first ring that crossed the near plane at your feet drew one flat untextured triangle - graphics review r9) */;
  plaza.position.set(centre.x, y0 + 0.035, centre.z); plaza.receiveShadow = true;
  const square = (x, z) => squareLevel(y0 + 0.035, groundAt ? groundAt(x, z) : null, Math.hypot(x - centre.x, z - centre.z));
  if (groundAt) { const P = plaza.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, square(centre.x + P.getX(i), centre.z + P.getZ(i)) - (y0 + 0.035)); plaza.geometry.computeVertexNormals(); }
  plaza.name = 'street_plaza'; plaza.updateMatrixWorld(true); groundUVs(THREE, plaza, PAVE_M); G.add(plaza);
  if (onRoad && onRoad.mask) {   // the flags stop at the carriageway, which runs a kerb's height below them (graphics review r22: "asphalt runs into the paving in a raw diagonal")
    G.userData.roadMask = onRoad.mask(centre.x, centre.z, 32); cutForRoad(THREE, plaza, G.userData.roadMask, centre, 32);
  }
  G.userData.paving = pmat;
  // under everything, a ground of the same flags: the city's road and terrain pieces do not quite meet once lowered round the entrance, and the sky showed in the cracks
  { const um = new THREE.MeshStandardMaterial({ name: 'mat_underlay', map: pmat.map, color: 0xb8b4ac, roughness: 0.95 });
    const ul = new THREE.Mesh(new THREE.RingGeometry(0, 160, 64, 40).rotateX(-Math.PI / 2), um); ul.position.set(centre.x, y0 - 0.45, centre.z); ul.name = 'street_underlay'; ul.receiveShadow = true; ul.updateMatrixWorld(true); groundUVs(THREE, ul, PAVE_M); G.add(ul); }
  const green = new THREE.MeshStandardMaterial({ color: 0x1f2a24, roughness: 0.45, metalness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.5, metalness: 0.5 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffe2b0, emissiveIntensity: 0.6, roughness: 0.3 });
  const rc = gridCaster(THREE), from = new THREE.Vector3(), dir = new THREE.Vector3();
  const clear = (x, z, r) => {   // nothing solid between the spot and the entrance (short of the entrance building itself), nor within r of it
    if (!blockers.length) return true; if (inside && inside(x, z, 0.3)) return false;   /* (a cafe's board stood inside the station) */
    from.set(x, y0 + 1.2, z); dir.set(centre.x - x, 0, centre.z - z); const d = dir.length(); dir.normalize();
    rc.set(from, dir); rc.far = Math.max(0.5, d - 6); if (rc.intersectObjects(blockers, false).length) return false;   /* (cast from the entrance it began inside the kiosk and hit its walls: every piece was rejected, and the square stood empty - graphics review r2) */
    for (let k = 0; k < 4; k++) { dir.set(Math.cos(k * 1.571), 0, Math.sin(k * 1.571)); rc.set(from, dir); rc.far = r; if (rc.intersectObjects(blockers, false).length) return false; }
    return true;
  };
  /* the ground a piece stands on. The square is laid level at the entrance, but the street climbs through it, half a metre in 14: set on the level, whatever stood uphill was sunk in the paving to its shins, its foot and its
     contact shade buried with it (reviews to r138: "tree trunk with no pit", "nothing grounds the street furniture") */
  const top = (x, z) => { const g = groundAt ? groundAt(x, z) : null; return Math.max(square(x, z), g != null && Math.abs(g - y0) < 3 ? g : -1e9); };
  const put = (o, x, z, yaw = 0) => { o.position.set(x, top(x, z), z); o.rotation.y = yaw; o.traverse((q) => { if (q.isMesh && !q.userData.noShadow) { q.castShadow = true; q.receiveShadow = true; } }); G.add(o); };
  const lamp = () => {
    const o = new THREE.Group();
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 10).translate(0, 0.35, 0), green));
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6.2, 10).translate(0, 3.8, 0), green));
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6).rotateZ(Math.PI / 2).translate(0.5, 6.6, 0), green));
    o.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.28).translate(1.05, 6.55, 0), green));
    o.add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.22).translate(1.05, 6.485, 0), glow));
    return o;
  };
  const bin = () => {
    const o = new THREE.Group();
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.95, 16).translate(0, 0.475, 0), black));
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 16).translate(0, 1.0, 0), black));
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 16).translate(0, 0.72, 0), new THREE.MeshStandardMaterial({ color: 0xb08a2a, roughness: 0.5, metalness: 0.6 })));
    return o;
  };
  const bollard = () => {
    const o = new THREE.Group();
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.95, 12).translate(0, 0.475, 0), black));
    o.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.95, 0), black));
    return o;
  };
  // a zebra crossing over the nearest carriageway, with a Belisha beacon at each kerb: what stands outside a station entrance
  // (graphics review r23: "half the frame is an untextured asphalt sheet")
  const rm = G.userData.roadMask && G.userData.roadMask.userData.road;
  if (rm && onRoad) {
    let best = null; const hits = [];
    for (let k = 0; k < 180; k++) { const a = (k / 180) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      for (let r = 4; r < 28; r += 0.25) if (rm(centre.x + cx * r, centre.z + cz * r)) { let w = r; while (w < r + 16 && rm(centre.x + cx * (w + 0.25), centre.z + cz * (w + 0.25))) w += 0.25; hits.push({ r, cx, cz, w: w - r }); break; } }
    /* square across the carriageway: of the headings that reach the near kerb within 3 m of the nearest, the one that crosses the road in the shortest span.
       The nearest heading alone crossed on the skew, its stripes cut off at the kerb on a slant and its far beacon metres along the pavement from them (blind reviews r137 - r138) */
    { const r0 = Math.min(...hits.map((h) => h.r)); for (const h of hits) if (h.r <= r0 + 3 && h.w > 4 && (!best || h.w < best.w - 1e-6 || (Math.abs(h.w - best.w) < 1e-6 && h.r < best.r))) best = h; }
    if (best) { const { cx, cz } = best; while (best.r > 0.5 && rm(centre.x + cx * (best.r - 0.25), centre.z + cz * (best.r - 0.25))) best.r -= 0.25;   /* (back to the true near kerb: the search starts 4 m out, so a road closer than that began the stripes mid-carriageway) */
      let r1 = best.r; while (r1 < best.r + 16 && rm(centre.x + cx * (r1 + 0.25), centre.z + cz * (r1 + 0.25))) r1 += 0.25;
      if (r1 - best.r > 4 && r1 - best.r < 15.5) {
        const tx = -cz, tz = cx, pos = [], ix = [], at = (u, v) => { const x = centre.x + cx * u + tx * v, z = centre.z + cz * u + tz * v; return [x, onRoad(x, z, y0) ? onRoad.y + 0.012 : y0, z]; };
        for (let u = best.r + 0.4; u + 0.5 < r1 - 0.3; u += 1.0) { const n = pos.length / 3; pos.push(...at(u, -1.3), ...at(u, 1.3), ...at(u + 0.5, 1.3), ...at(u + 0.5, -1.3)); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
        for (const v of [-1.55, 1.55]) for (let u = best.r + 0.4; u < r1 - 0.5; u += 0.6) { const n = pos.length / 3; pos.push(...at(u, v - 0.05), ...at(u, v + 0.05), ...at(u + 0.3, v + 0.05), ...at(u + 0.3, v - 0.05)); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }   // the studs' dashed edge lines
        /* the zig-zag lines along each kerb on both approaches: without them the stripes stopped dead in plain asphalt (blind review r139: "zebra crossing ends abruptly") */
        const ribbon = (Q) => { const h = 0.05, N = (a, b) => { const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv) || 1; return [-dv / l, du / l]; }, off = [];
          for (let j = 0; j < Q.length; j++) { const n0 = N(Q[Math.max(0, j - 1)], Q[Math.max(1, j)]), n1 = N(Q[Math.min(Q.length - 2, j)], Q[Math.min(Q.length - 1, j + 1)]);
            let mu = n0[0] + n1[0], mv = n0[1] + n1[1]; const ml = Math.hypot(mu, mv) || 1; mu /= ml; mv /= ml; const c = Math.max(0.35, mu * n1[0] + mv * n1[1]); off.push([mu * h / c, mv * h / c]); }   /* (mitre, capped at ~3x) */
          for (let j = 0; j < Q.length - 1; j++) { const a = Q[j], b = Q[j + 1], oa = off[j], ob = off[j + 1], n = pos.length / 3;
            pos.push(...at(a[0] - oa[0], a[1] - oa[1]), ...at(a[0] + oa[0], a[1] + oa[1]), ...at(b[0] + ob[0], b[1] + ob[1]), ...at(b[0] - ob[0], b[1] - ob[1])); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); } };
        const kerbU = (v, near) => { const on = (u) => rm(centre.x + cx * u + tx * v, centre.z + cz * u + tz * v);   /* the kerb at v along the road: it curves, and a straight run drifted 2 m off it */
          if (near) { for (let u = best.r - 4; u < best.r + 4; u += 0.1) if (on(u)) return u + 0.25; } else { for (let u = r1 + 4; u > r1 - 4; u -= 0.1) if (on(u)) return u - 0.25; } return null; };   /* (0.25 m off the kerb, from 0.45: with the inner points a further 0.35 out, the line stood up to 0.8 m into the lane and read as "wandering across the lane" - blind reviews r156, both) */
        /* 16 legs of 1 m each side (16 m, the standard run), the kerb line smoothed over its neighbours: legs of 0.75 m on a kerb found to 0.1 m
           jittered into a ragged scribble (blind review r144: "zig-zag road markings are crude polylines"), and legs of 2 m foreshortened
           down the road into a straight line with odd kinks (blind review r145: "the edge line kinks in a sharp zigzag") */
        const zpts = [];   /* every apex, in the world: trimYellowsAtCrossing drops the yellow lines beside them */
        for (const dir of [1, -1]) for (const sg of [-1, 1]) {
          /* the kerb found every 0.25 m, then at each apex a tricube-weighted local line over +-3 m, with no clamp to the raw samples. The kerb comes off
             a raster in 0.1 m steps, and the old clamp (within 0.15 m of the step found at the apex) kept up to half the 0.3 m apex offset as noise, so the legs
             still came out at uneven angles - "a ragged, irregular jagged line, not regular zig-zags" (blind review r184). A +-3 m window still follows a kerb
             that bends, which is all the clamp was for. */
          const KS = []; for (let t = 0; t <= 64; t++) { const k = kerbU(sg * (2.1 + t * 0.25), dir > 0); if (k != null) KS.push([t * 0.25, k]); }
          const Ks = []; for (let i = 0; i <= 16; i++) {   /* (a local line, not a quadratic: at the ends of the run the window is one-sided and a quadratic swung the end legs off the kerb) */
            let s0 = 0, s1 = 0, s2 = 0, r0 = 0, r1 = 0, nw = 0;
            for (const [x0, y] of KS) { const x = x0 - i, d = Math.abs(x) / 3; if (d >= 1) continue; const w = (1 - d * d * d) ** 3; nw++; s0 += w; s1 += w * x; s2 += w * x * x; r0 += w * y; r1 += w * x * y; }
            const det = s0 * s2 - s1 * s1; Ks.push(nw < 6 || Math.abs(det) < 1e-9 ? null : (r0 * s2 - r1 * s1) / det); }   /* (the line's value at x = 0, the apex) */
          /* each apex stepped 0.3 m off the kerb square to the kerb, and each run laid as one mitred ribbon: legs drawn as separate 10 cm bars left a notch
             on one side of every apex and a spur on the other - "erratic kinks and spikes", "breaks and kinks" (blind reviews r163, r164) */
          const P = (j) => { const k = Ks[j]; if (k == null) return null; const du = (Ks[Math.min(16, j + 1)] ?? k) - (Ks[Math.max(0, j - 1)] ?? k), dv = sg * (Math.min(16, j + 1) - Math.max(0, j - 1)), l = Math.hypot(du, dv) || 1, o = j % 2 ? 0.3 : 0;
            let nu = dv / l, nv = -du / l; if (nu * dir < 0) { nu = -nu; nv = -nv; } const q = [k + nu * o, sg * (2.1 + j * 1.0) + nv * o]; return rm(centre.x + cx * q[0] + tx * q[1], centre.z + cz * q[0] + tz * q[1]) ? q : null; };
          let run = []; for (let j = 0; j <= 17; j++) { const q = j <= 16 ? P(j) : null; if (q) { run.push(q); zpts.push([centre.x + cx * q[0] + tx * q[1], centre.z + cz * q[0] + tz * q[1]]); continue; } if (run.length > 1) ribbon(run); run = []; } }
        const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); zg.setIndex(ix); zg.computeVertexNormals();
        const zm = new THREE.Mesh(zg, paintWear(new THREE.MeshStandardMaterial({ name: 'mat_zebra', color: 0xe8e6e0, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
        zm.name = 'street_zebra'; zm.receiveShadow = true; G.add(zm);
        /* SLOW painted in each approaching lane, long letters read from the driver's seat: the road each side of the stripes was a bare sheet of tarmac (blind reviews r149, r150, both) */
        if (typeof document !== 'undefined' && r1 - best.r > 5) { const lw = (r1 - best.r) / 2, sp = [], su = [], si = [], NX = 6, NY = 8, wd = Math.min(2.2, lw - 1.2), len = 3;
          for (const sg of [1, -1]) { const uc = sg > 0 ? best.r + lw / 2 : r1 - lw / 2, n = sp.length / 3; let ok = true;
            for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const u = uc + sg * (i / NX - 0.5) * wd, v = sg * (5 + (1 - j / NY) * len); if (!rm(centre.x + cx * u + tx * v, centre.z + cz * u + tz * v)) ok = false; sp.push(...at(u, v)); su.push(i / NX, j / NY); }
            if (!ok) { sp.length = n * 3; su.length = n * 2; continue; }
            for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const q = n + j * (NX + 1) + i; si.push(q, q + 1, q + NX + 2, q, q + NX + 2, q + NX + 1); } }
          if (si.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); g.setIndex(si); g.setAttribute('normal', new THREE.Float32BufferAttribute(sp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
            const t = canvasTex(THREE, 512, 512, (c) => { c.clearRect(0, 0, 512, 512); c.fillStyle = '#fff'; c.font = 'bold 150px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const w = c.measureText('SLOW').width; c.save(); c.translate(256, 490); c.scale(490 / w, 4.3); c.fillText('SLOW', 0, 0); c.restore(); }, { aniso: 8 });
            const m = new THREE.Mesh(g, paintWear(new THREE.MeshStandardMaterial({ name: 'mat_slow', map: t, transparent: true, depthWrite: false, color: 0xe8e6e0, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); m.name = 'street_slow'; m.receiveShadow = true; G.add(m); } }
        /* the red blister paving a zebra has at each side, eight flags wide along the kerb and two deep, following it: people with little sight find the crossing by it */
        { const tp = [], tu = [], F_ = 0.4; for (const near of [true, false]) { let n_ = 0, m0 = 0, m1 = 0, m2 = 0; for (let j = -8; j <= 8; j++) { const v = j * F_ / 2, k = kerbU(v, near); if (k != null) { n_++; m0 += k; m1 += k * v; m2 += v * v; } } if (n_ < 17) continue; const line = (v) => m0 / n_ + v * m1 / m2;   /* (laid to a straight line: the kerb is found in 0.1 m steps, and flags set to each step wandered) */
          for (let j = -4; j < 4; j++) { const k0 = line(j * F_), k1 = line((j + 1) * F_), sg = near ? -1 : 1, e0 = k0 + sg * 0.55, e1 = k1 + sg * 0.55;
            const C = (u, v) => { const x = centre.x + cx * u + tx * v, z = centre.z + cz * u + tz * v; return [x, top(x, z) + 0.014, z]; };
            for (let i = 0; i < 2; i++) { const q = [C(e0 + sg * i * F_, j * F_), C(e1 + sg * i * F_, (j + 1) * F_), C(e1 + sg * (i + 1) * F_, (j + 1) * F_), C(e0 + sg * (i + 1) * F_, j * F_)]; if (Math.max(...q.map((c) => c[1])) - Math.min(...q.map((c) => c[1])) > 0.2) continue; if (near) q.reverse();   /* (wound to face up on both sides of the road: from below its normal turns over, and the near strip was black) */ tp.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]); tu.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); } } }
          if (tp.length && typeof document !== 'undefined') { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(tp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
            const t = canvasTex(THREE, 256, 256, (c) => { c.fillStyle = '#94756b'; c.fillRect(0, 0, 256, 256); const r = mulberry32(77); for (let i = 0; i < 1500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(40,22,18,0.16)' : 'rgba(190,150,130,0.14)'; c.fillRect(r() * 256, r() * 256, 2, 2); }
              for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const X = (x + 0.5) * 42.7, Y = (y + 0.5) * 42.7; c.fillStyle = 'rgba(30,14,10,0.5)'; c.beginPath(); c.arc(X + 2.5, Y + 2.5, 12, 0, 6.29); c.fill(); const g_ = c.createRadialGradient(X - 4, Y - 4, 1, X, Y, 12); g_.addColorStop(0, '#bfa196'); g_.addColorStop(1, '#987970'); c.fillStyle = g_; c.beginPath(); c.arc(X, Y, 11, 0, 6.29); c.fill(); } c.strokeStyle = '#54423c'; c.lineWidth = 5; c.strokeRect(0, 0, 256, 256); }, { aniso: 8 });
            const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'mat_tactile', map: t, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.name = 'street_tactile'; m.receiveShadow = true; G.add(m); } }
        /* no double yellows inside the zig-zag zone: the zig-zags replace them there, and the two ran side by side along one kerb (blind review r155: "wrong for a UK crossing") */
        G.userData.crossZone = { x: centre.x, z: centre.z, cx, cz, tx, tz, u0: best.r - 3, u1: r1 + 3, v: 2.1 + 16 * 1.0 + 0.3, pts: zpts };   /* (street.js trims the kerb lines, built in dressCity's group) */
        const amber = new THREE.MeshStandardMaterial({ name: 'mat_belisha', color: 0xffa21a, emissive: 0xff8a00, emissiveIntensity: 0.9, roughness: 0.3 }),
          white = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5 });
        const beacon = () => { const o = new THREE.Group();
          for (let i = 0; i < 8; i++) o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 12).translate(0, 0.15 + i * 0.3, 0), i % 2 ? white : black));
          o.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16).translate(0, 2.58, 0), amber));
          o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 16).translate(0, 2.425, 0), black));   // the collar the globe sits in
          o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 0.05, 16).translate(0, 2.77, 0), black)); return o; };   // and its cap (an orange ball on a stick read as a toy - blind review r138)
        for (const [u, side] of [[best.r - 0.3, 1], [r1 + 0.3, 1], [best.r - 0.3, -1], [r1 + 0.3, -1]]) {
          const x = centre.x + cx * u + tx * 1.75 * side, z = centre.z + cz * u + tz * 1.75 * side; if (rm(x, z)) continue;
          const b = beacon(); b.name = 'street_belisha'; b.position.set(x, top(x, z), z);   /* (on the ground as drawn: once the square sloped to the street the nearer pair stood in the air - reviews r140, three of four) */
          b.traverse((q) => { if (q.isMesh) q.castShadow = q.material !== amber; }); G.add(b);   /* (not the globe: its shadow fell alone on the road, the thin pole's lost on the way, "an unattached shadow smear" - blind review r149) */
          if (side < 0) break; }
      } }
  }
  const bench = () => {
    const o = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.75 });
    for (let i = 0; i < 4; i++) o.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.09).translate(0, 0.45, -0.15 + i * 0.1), wood));
    for (let i = 0; i < 2; i++) o.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.04).translate(0, 0.62 + i * 0.13, 0.24), wood));
    for (const x of [-0.8, 0.8]) o.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.5).translate(x, 0.225, 0.04), black), new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.05).translate(x, 0.64, 0.26), black));
    return o;
  };
  let lamps = 0, bins = 0, benches = 0;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2 + rng() * 0.12, r = 8.5 + rng() * 6.5, x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r;
    if (!clear(x, z, 1.2)) continue;
    if (onRoad && [[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([dx, dz]) => onRoad(x + dx, z + dz, y0))) continue;   /* (once the road showed through the forecourt, a lamp post stood in the carriageway - graphics review r7) */
    const face = Math.atan2(centre.x - x, centre.z - z);
    if (k % 4 === 0 && lamps < 6) { if (onRoad && _kerbPosts.some((q) => Math.hypot(q[0] - x, q[2] - z) < 8)) continue; const l = lamp(); put(l, x, z, face + Math.PI / 2); l.name = 'street_forecourt_lamp'; lamps++; }
    else if (k % 6 === 1 && bins < 4) { const b = bin(); put(b, x, z); b.name = 'street_bin'; bins++; }
    else if (k % 8 === 3 && benches < 3) { put(bench(), x, z, face + Math.PI); benches++; }
    else if (r > 12.5) put(bollard(), x, z);
  }
  // the square's edge with the carriageway: a line of bollards where the flags give onto the road (graphics review r17: "the plaza runs into the road with no edge")
  if (onRoad) { let nb = 0;
    for (let k = 0; k < 120 && nb < 28; k++) { const a = (k / 120) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      for (let r = 6; r <= 17.5; r += 0.5) { const x = centre.x + cx * r, z = centre.z + cz * r;
        if (onRoad(x, z, y0)) break;
        if (onRoad(x + cx * 0.9, z + cz * 0.9, y0)) { if (clear(x, z, 0.4) && !G.children.some((q) => q.name === 'street_bollard' && Math.hypot(q.position.x - x, q.position.z - z) < 1.5)) { const b = bollard(); put(b, x, z); b.name = 'street_bollard'; nb++; } break; } } } }
  // stone planters with clipped box shrubs: something to stand among in the open middle of the square
  { const stoneM = new THREE.MeshStandardMaterial({ name: 'mat_planter', color: 0xb9ad98, roughness: 0.9 }), soilM = new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 1 }),
      boxR = mulberry32(seed + 4711), boxM = leafEdge(new THREE.MeshStandardMaterial({ name: 'mat_leaf_cards', map: leafCardTex(THREE), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, color: 0x9fb088, vertexColors: true })),
      shrubM = new THREE.MeshStandardMaterial({ name: 'mat_shrub', color: 0x26381c, roughness: 0.9, map: leafTex(THREE) });
    const planter = () => { const o = new THREE.Group(), L = 2.2, W = 0.9;
      o.add(new THREE.Mesh(new THREE.BoxGeometry(L, 0.55, W).translate(0, 0.275, 0), stoneM), new THREE.Mesh(new THREE.BoxGeometry(L + 0.12, 0.08, W + 0.12).translate(0, 0.59, 0), stoneM), new THREE.Mesh(new THREE.BoxGeometry(L - 0.1, 0.02, W - 0.1).translate(0, 0.6, 0), soilM));
      for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(0.42 + rng() * 0.1, 2), P = g.attributes.position, ph = rng() * 9;
        for (let j = 0; j < P.count; j++) { const X = P.getX(j), Y = P.getY(j), Z = P.getZ(j), f = 0.9 + 0.1 * Math.sin(X * 9 + ph) * Math.sin(Y * 8 + Z * 7); P.setXYZ(j, X * f, Y * f * 0.8, Z * f); }
        const mg = mergeVerts(THREE, g); mg.computeVertexNormals(); o.add(new THREE.Mesh(mg.translate(-0.78 + i * 0.52, 0.86, (rng() - 0.5) * 0.12), shrubM)); }
      /* clipped box is a skin of small leaves with dark between them: the lumps alone were "smooth green pillows". Its own dice (boxR), so the square's layout does not move */
      { const p = [], n = [], u = [], c = [], v = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(); for (let i = 0; i < 520; i++) { v.set(boxR() * 2 - 1, boxR() * 1.35 - 0.35, boxR() * 2 - 1).normalize(); const x = -0.78 + (i % 4) * 0.52 + v.x * 0.43, y = 0.86 + v.y * 0.37, z = v.z * 0.44, sz = 0.1 + boxR() * 0.06, l = (0.5 + 0.55 * Math.max(0, v.y)) * (0.8 + 0.4 * boxR());
          t1.set(boxR() - 0.5, boxR() - 0.5, boxR() - 0.5).cross(v).normalize(); t2.crossVectors(v, t1).addScaledVector(v, 0.5 * (boxR() - 0.3)).normalize().multiplyScalar(sz); t1.addScaledVector(v, 0.5 * (boxR() - 0.3)).normalize().multiplyScalar(sz);
          for (const [a_, b_] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(x + t1.x * a_ + t2.x * b_, y + t1.y * a_ + t2.y * b_, z + t1.z * a_ + t2.z * b_); n.push(v.x, v.y, v.z); u.push(a_ * 0.5 + 0.5, b_ * 0.5 + 0.5); c.push(l, l, l); } }
        const g = new THREE.BufferGeometry(); for (const [k, A, q] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(A, q)); o.add(new THREE.Mesh(g, boxM)); }
      return o; };
    let np = 0;
    for (let k = 0; k < 30 && np < 4; k++) { const a = (k / 30) * Math.PI * 2 * 2 + 0.4 + rng() * 0.2, r = 9.5 + rng() * 4, x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r;
      if (!clear(x, z, 1.8) || G.children.some((q) => q !== G.children[0] && q.name !== 'street_underlay' && Math.hypot(q.position.x - x, q.position.z - z) < 3)) continue;
      if (onRoad && [[0, 0], [1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]].some(([dx, dz]) => onRoad(x + dx, z + dz, y0))) continue;
      const pl = planter(); put(pl, x, z, Math.atan2(centre.x - x, centre.z - z) + Math.PI / 2); pl.name = 'street_planter'; np++; } }
  // the everyday clutter of a Glasgow pavement: a row of Sheffield cycle stands, a green roadside cabinet and a cafe's A-board (blind
  // reviews r128, r129: "large empty paved areas", "almost no props or clutter")
  { const taken = (x, z, d) => G.children.some((q) => q !== G.children[0] && q.name !== 'street_underlay' && Math.hypot(q.position.x - x, q.position.z - z) < d);
    const nearRoad = (x, z, r) => onRoad && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => onRoad(x + dx, z + dz, y0));
    let aoM = null;   /* a soft dark smudge under each hoop: a 2.4 cm tube is below the sun's shadow-map texel, so the stands cast nothing and floated (blind review r142) */
    if (typeof document !== 'undefined') { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16; const g = cv.getContext('2d'), id = g.createImageData(64, 16);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 64; x++) { const fy = 1 - Math.abs((y + 0.5) / 8 - 1), fx = Math.min(1, Math.min(x + 0.5, 63.5 - x) / 8), v = Math.round(255 * fy * fy * fx), k = (y * 64 + x) * 4; id.data[k] = id.data[k + 1] = id.data[k + 2] = v; id.data[k + 3] = 255; }
      g.putImageData(id, 0, 0);   /* (grey, not alpha: an alphaMap is read from its green channel) */
      aoM = new THREE.MeshBasicMaterial({ name: 'mat_stand_ao', color: 0x000000, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }
    const stands = () => { const o = new THREE.Group();
      for (let i = 0; i < 4; i++) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.35, -0.05, 0), new THREE.Vector3(-0.35, 0.62, 0), new THREE.Vector3(-0.25, 0.8, 0), new THREE.Vector3(0.25, 0.8, 0), new THREE.Vector3(0.35, 0.62, 0), new THREE.Vector3(0.35, -0.05, 0)], false, 'catmullrom', 0.2);
        o.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.024, 8, false).translate(0, 0, -1.35 + i * 0.9), black));
        for (const x of [-0.35, 0.35]) o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.02, 12).translate(x, 0.01, -1.35 + i * 0.9), black));
        if (aoM) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.26).rotateX(-Math.PI / 2).translate(0, 0.004, -1.35 + i * 0.9), aoM); sh.userData.noShadow = true; sh.renderOrder = 1; o.add(sh); } }   /* (sunk 5 cm and set in a cast collar: on bare tube ends the hoops read as floating - blind review r142) */
      return o; };
    const cabinet = () => { const o = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.45).translate(0, 0.66, 0), green), new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.52).translate(0, 1.31, 0), green), new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.06, 0.48).translate(0, 0.03, 0), black));
      for (const x of [-0.27, 0.27]) o.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.01).translate(x, 0.68, 0.23), green), new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.02).translate(x + (x < 0 ? 0.2 : -0.2), 0.75, 0.24), black));
      return o; };
    let boardM = null;
    if (typeof document !== 'undefined') { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 192; const g = cv.getContext('2d');
      g.fillStyle = '#1d2420'; g.fillRect(0, 0, 128, 192); g.strokeStyle = '#8a6a3a'; g.lineWidth = 6; g.strokeRect(3, 3, 122, 186);
      g.fillStyle = '#f2ead8'; g.textAlign = 'center'; g.font = 'bold 22px Arial, sans-serif'; g.fillText('COFFEE', 64, 40); g.font = '15px Arial, sans-serif';
      ['Flat white', 'Tablet', 'Tattie scone', 'Soup o’ the day'].forEach((t, i) => g.fillText(t, 64, 78 + i * 26)); g.fillStyle = '#e8b04a'; g.font = 'bold 16px Arial, sans-serif'; g.fillText('Open 7 - 6', 64, 180);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; boardM = new THREE.MeshStandardMaterial({ name: 'mat_aboard', map: t, roughness: 0.7 }); }
    const aboard = () => { const o = new THREE.Group();
      for (const s of [-1, 1]) { const f = new THREE.Group(), face = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.025), [black, black, black, black, boardM || black, black]);
        face.position.set(0, 0.44, 0); f.add(face); f.rotation.x = -s * 0.17; f.position.z = s * 0.165;   /* (the two leaves lean together at the top: they were a V standing on its point) */ if (s < 0) f.rotation.y = Math.PI; o.add(f); }
      return o; };
    const spot = (r0, r1, clr, road, gap, tries = 40) => { for (let k = 0; k < tries; k++) { const a = rng() * 6.283, r = r0 + rng() * (r1 - r0), x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r;
      if (clear(x, z, clr) && !taken(x, z, gap) && !nearRoad(x, z, road)) return [x, z]; } return null; };
    let q = spot(8, 15, 1.6, 2.2, 3.2); if (q) { const o = stands(); put(o, q[0], q[1], Math.atan2(centre.x - q[0], centre.z - q[1]) + Math.PI / 2); o.name = 'street_cycle_stands'; }
    q = spot(11, 17, 0.9, 1.2, 2.5); if (q) { const o = cabinet(); put(o, q[0], q[1], Math.atan2(centre.x - q[0], centre.z - q[1])); o.name = 'street_cabinet'; }
    q = spot(6, 12, 0.6, 1.5, 2.0); if (q) { const o = aboard(); put(o, q[0], q[1], Math.atan2(centre.x - q[0], centre.z - q[1])); o.name = 'street_aboard'; } }
  // street trees in iron grilles round the square (graphics review r12: "an empty plaza, nothing but flags")
  { const grille = new THREE.MeshStandardMaterial({ color: 0x232426, roughness: 0.6, metalness: 0.5 });
    const { cardM, bark } = treeMats(THREE);
    const tree = () => { const o = new THREE.Group(), T = growPlane(THREE, mulberry32((rng() * 1e9) | 0)); for (const [g, m] of [[T.wood, bark], [T.leaves, cardM]]) { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; o.add(q); }
      return o; };
    /* the pit: a square of earth under a cast-iron grille in a frame, laid to the slope of the street */
    const pitT = canvasTex(THREE, 512, 512, (g, w) => { g.fillStyle = '#2f3133'; g.fillRect(0, 0, w, w); g.fillStyle = '#17110b'; g.fillRect(22, 22, w - 44, w - 44); const c = w / 2; g.save(); g.beginPath(); g.rect(26, 26, w - 52, w - 52); g.clip();
      g.strokeStyle = '#4a4c4f'; for (const [r, t] of [[106, 16], [150, 9], [196, 9], [240, 9], [284, 9], [326, 9]]) { g.lineWidth = t; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); } for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16; g.lineWidth = k % 8 === 4 ? 15 : 7; g.beginPath(); g.moveTo(c + Math.cos(a) * 106, c + Math.sin(a) * 106); g.lineTo(c + Math.cos(a) * 380, c + Math.sin(a) * 380); g.stroke(); } g.restore();
      const e = g.createRadialGradient(c, c, 30, c, c, 98); e.addColorStop(0, '#1d150d'); e.addColorStop(1, '#3a2c1d'); g.fillStyle = e; g.beginPath(); g.arc(c, c, 98, 0, 7); g.fill(); for (let k = 0; k < 500; k++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * 96; g.fillStyle = rng() < 0.5 ? 'rgba(98,78,54,0.55)' : 'rgba(14,10,6,0.55)'; g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 3, 3); }
      g.strokeStyle = '#6a6c6f'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, w - 6); g.strokeStyle = '#0d0d0d'; g.lineWidth = 4; g.strokeRect(22, 22, w - 44, w - 44); });
    pitT.anisotropy = 16; const pitM = grille.clone(); pitM.color.setHex(0xffffff); pitM.map = pitT; pitM.metalness = 0.15; pitM.roughness = 0.75; pitM.name = 'mat_tree_pit'; pitM.polygonOffset = true; pitM.polygonOffsetFactor = -5; pitM.polygonOffsetUnits = -5;
    const pit = (o) => { const g = new THREE.PlaneGeometry(1.44, 1.44, 4, 4).rotateX(-Math.PI / 2), P = g.attributes.position, c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y); for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getZ(i); P.setY(i, top(o.position.x + a * c + b * s, o.position.z - a * s + b * c) - o.position.y + 0.012); } g.computeVertexNormals(); const m = new THREE.Mesh(g, pitM); m.name = 'street_tree_pit'; m.receiveShadow = true; o.add(m); };
    /* the crown, 3 - 5 m up, against the shop fascias: clear() looks at waist height only, and a tree stood in front of one with its sign split round the leaves (blind reviews r143, r144: "BOOKS  ER") */
    const crownClear = (x, z, r, hs = [4.2]) => { if (!blockers.length) return true; for (const hy of hs) { from.set(x, y0 + hy, z); for (let k = 0; k < 16; k++) { dir.set(Math.cos(k * 0.3927), 0, Math.sin(k * 0.3927)); rc.set(from, dir); rc.far = r; if (rc.intersectObjects(blockers, false).length) return false; } } return true; };
    let trees = 0;
    for (let k = 0; k < 80 && trees < 5; k++) {   /* (80 sites, from 40: the crown test turns more of them away) */
      const a = (k / 80) * Math.PI * 2 * 3 + rng() * 0.3, r = 11 + rng() * 5, x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r;
      if (!clear(x, z, 2.2) || !crownClear(x, z, 2.8) || G.children.some((q) => q !== G.children[0] && q.name !== 'street_underlay' && Math.hypot(q.position.x - x, q.position.z - z) < 2.6)) continue;
      if (onRoad && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => onRoad(x + dx, z + dz, y0))) continue;
      const t = tree();   /* the crown measured as built, and tested out to its own reach at three heights through it: at one height and a fixed 2.8 m a wide crown still ran through a facade and its fascia (blind review r148) */
      { const bb = new THREE.Box3().setFromObject(t), rr = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) + 0.35, c0 = Math.max(2.2, bb.min.y + (bb.max.y - bb.min.y) * 0.45);
        if (!crownClear(x, z, rr, [c0, (c0 + bb.max.y) / 2, bb.max.y - 0.2])) continue; }
      put(t, x, z, rng() * 6.28); pit(t); t.name = 'street_tree'; trees++;
    }
  }
  /* a stall and two cafe terraces on the open paving (terrace.js) */
  if (typeof document !== 'undefined') { const road = G.userData.roadMask && G.userData.roadMask.userData.road, RIM = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [Math.cos(k * 0.7854), Math.sin(k * 0.7854)]), done = [];
    const quick = (x, z) => { if (Math.hypot(x - centre.x, z - centre.z) < 10) return false; if (road && [1.8, 4].some((r) => RIM.some(([c, s]) => road(x + c * r, z + s * r)))) return false;
      return !G.children.some((q) => q !== G.children[0] && !/^street_(underlay|zebra|slow|tactile|foot_shade)/.test(q.name) && q.position.lengthSq() > 0 && Math.hypot(q.position.x - x, q.position.z - z) < (q.name === 'street_tree' ? 5 : 3.9)); };
    const sure = (x, z) => { const h = RIM.map(([c, s]) => top(x + c * 3.4, z + s * 3.4)); if (Math.max(...h) - Math.min(...h) > 0.4) return false; for (const y of [1, 2.6]) { from.set(x, top(x, z) + y, z); for (const [c, s] of RIM) { dir.set(c, 0, s); rc.set(from, dir); rc.far = 3.9; if (rc.intersectObjects(blockers, false).length) return false; } } return clear(x, z, 3.9); };
    const TRIM = [0x1f5a45, 0x7a2226, 0x23406b]; for (let k = 0; k < 4; k++) { const at = (behind && k < 2 && placeOn(centre, quick, sure, done, 11, 30, behind[k])) || placeOn(centre, quick, sure, done); if (!at) break; done.push(at); const o = k % 2 ? fruitStall(THREE, seed + 91, seed % 2 ? 0xa8322a : 0x2f6b45) : cafeTerrace(THREE, seed + 31 * k, TRIM[(seed + k) % 3]); put(o, at[0], at[1], Math.atan2(at[0] - centre.x, at[1] - centre.z) + (k % 2 ? 0 : 0.35)); o.position.y += 0.005; } }
  // parked cars along the carriageway near the entrance (graphics review r12: "no road, no cars")
  if (onRoad) {
    const paints = [0x7a1f22, 0x1f3550, 0x8e9196, 0x2b2d30, 0x355a3a, 0x3f5f86, 0x5a5f66, 0xc9c6bd], glass = new THREE.MeshStandardMaterial({ name: 'mat_carglass', color: 0x1a2128, roughness: 0.08, metalness: 0.6 });
    const tyre = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }), hub = new THREE.MeshStandardMaterial({ color: 0x9a9ca0, roughness: 0.35, metalness: 0.8 });
    const lampF = new THREE.MeshStandardMaterial({ color: 0xe8e8e0, emissive: 0x404038, roughness: 0.2 }), lampR = new THREE.MeshStandardMaterial({ color: 0x9a1010, emissive: 0x500606, roughness: 0.3 }), trim = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.6 });
    const lampA = new THREE.MeshStandardMaterial({ color: 0xc87010, emissive: 0x301804, roughness: 0.3 }), seam = new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), plateF = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.5 }), plateR = new THREE.MeshStandardMaterial({ color: 0xe8c020, roughness: 0.5 });
    const aoMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      alphaMap: canvasTex(THREE, 128, 64, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.filter = 'blur(9px)'; g.fillStyle = '#d8d8d8'; g.fillRect(w * 0.16, h * 0.2, w * 0.68, h * 0.6); g.filter = 'none'; }) });
    /* a dark, tight print under each tyre where it meets the road: the soft wash under the whole car alone left the wheels standing on nothing
       (blind reviews r243: "low-poly cars with no tyre contact shadows") */
    const tyreM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      alphaMap: canvasTex(THREE, 64, 64, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#f4f4f4'); gr.addColorStop(0.35, '#c8c8c8'); gr.addColorStop(0.7, '#383838'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) });
    const tyrePrints = (o, L, zw) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36).rotateX(-Math.PI / 2).translate(sx * L * 0.33, 0.014, sz * zw), tyreM); q.renderOrder = 2; q.castShadow = q.receiveShadow = false; q.userData.noShadow = true; o.add(q); } };
    /* glass one sees into: dark, and mostly the reflection of the street */
    const glassIn = new THREE.MeshStandardMaterial({ name: 'mat_carglass_in', color: 0x141a1d, roughness: 0.04, metalness: 0.45, transparent: true, opacity: 0.8, depthWrite: false, envMap: carTpl ? streetReflection(THREE) : null, envMapIntensity: 1.5 });
    /* a registration to each car, front (black on white) and rear (on yellow). The year codes 31 - 48 have never been issued */
    const plateTex = (k) => { const A = 'ABCDEFGHJKLMNOPRSTUVWXY', ch = (n) => A[(k * 7 + n * 11 + 3) % A.length], t = `S${'ABCDEFGH'[k % 8]}${31 + (k * 5) % 18} ${ch(1)}${ch(2)}${ch(4)}`;
      return ['#f2f2ee', '#f0c21c'].map((bg) => canvasTex(THREE, 256, 52, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3f94'; g.fillRect(0, 0, 18, h); g.fillStyle = '#0c0c0c'; g.font = '700 42px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2 + 9, h / 2 + 2, w - 34); })); };
    const carEnv = carTpl ? streetReflection(THREE) : null, lens = new THREE.MeshPhysicalMaterial({ name: 'car_lens', color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false, envMap: carEnv, envMapIntensity: 1.6 });
    const LAMP = { car_lampR: 1.4, car_lampD: 1.2, car_lampA: 1.2, car_lampF: 1.5, car_lampH: 1.2, car_rim: 1.0, car_rail: 1.0, car_mirror: 1.2, car_gloss: 1.0 };   /* what shines on a car, and how strongly it takes the street's reflection */
    if (carTpl && !carTpl.userData.lit) { carTpl.userData.lit = true; carTpl.traverse((q) => { if (q.isMesh && LAMP[q.material.name]) { q.material.envMap = carEnv; q.material.envMapIntensity = LAMP[q.material.name]; } }); }
    const car = (paint) => {
      const o = new THREE.Group(), L = carTpl ? 3.82 + rng() * 0.16 : 3.8 + rng() * 0.5, W = 1.78, body = new THREE.MeshPhysicalMaterial({ name: 'mat_carpaint', color: paint, roughness: 0.42, metalness: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.06 });
      if (carTpl) { body.roughness = 0.5; body.metalness = 0.2; body.clearcoat = 1; body.clearcoatRoughness = 0.03; body.envMap = carEnv; body.envMapIntensity = 1.0; dusty(body, rng()); }
      if (carTpl) {   /* the modelled cars (tools/make_car.py): a hatchback and, every third, an estate, with see-through glass and seats inside; a light version beyond 24 m. */
        const kind = cars % 3 === 1 ? 'car_estate' : 'car_hatch', lod = new THREE.LOD(), near = carTpl.getObjectByName(kind).clone(true), far = carTpl.getObjectByName(kind + '_far').clone(true);
        lod.addLevel(near, 0); lod.addLevel(far, 24); lod.scale.x = L / 3.9; o.add(lod); const pane = glassIn.clone(), reg = plateTex(cars), ends = {};
        for (const [m, g] of [[near, pane], [far, glass]]) m.traverse((q) => { if (!q.isMesh) return; const nm = q.material.name; if (nm === 'mat_carpaint') q.material = body; else if (nm === 'car_lens') { q.material = lens; q.userData.noShadow = true; q.renderOrder = 4; } else if (nm === 'mat_carglass') { q.material = g; if (g === pane) { q.userData.noShadow = true; q.renderOrder = 3; } } else if (m === near && /^car_plate[FR]$/.test(nm)) ends[nm] = q; });
        /* the reflections turn with the car, so that its flanks always see the houses and its ends the open street: read once it stands */
        near.traverse((q) => { if (q.isMesh && (q.material === body || q.material === pane)) q.onBeforeRender = () => { const e = q.matrixWorld.elements; q.material.envMapRotation.y = Math.atan2(-e[2], e[0]); }; });
        for (const [nm, q] of Object.entries(ends)) { q.geometry.computeBoundingBox(); const bb = q.geometry.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = nm === 'car_plateF' ? 1 : -1; near.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.1).rotateY(s * Math.PI / 2).translate((s > 0 ? bb.max.x : bb.min.x) + s * 0.002, c.y, c.z), new THREE.MeshStandardMaterial({ map: reg[s > 0 ? 0 : 1], roughness: 0.5 }))); }
        { const ao = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.7, W + 0.6).rotateX(-Math.PI / 2).translate(0, 0.012, 0), aoMat); ao.renderOrder = 1; o.add(ao); } tyrePrints(o, L * 1.22 / 3.9 / 0.33, 0.77);
        return o;
      }
      // a side profile extruded across the car and rounded at its edges - bonnet, raked screen, roof, boot - with the glasshouse
      // set in from the flanks and dark wheel arches (graphics review r27: "the parked car is a low-poly brick")
      const ext = (pts, depth, bev, mat) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * L, y)));
        const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -(depth - 2 * bev) / 2);
        { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), u = Math.min(1, Math.abs(x) / (L / 2 + 0.1));   /* plan-view curve to the ends and tumblehome over the waist: a straight extrusion read as "boxy, low-poly blocks" (blind reviews r87 - r90) */
          P.setZ(i, P.getZ(i) * (1 - 0.1 * Math.pow(u, 3)) * (1 - 0.16 * Math.max(0, Math.min(1, (y - 0.88) / 0.6)))); } }
        g.computeVertexNormals(); return new THREE.Mesh(g, mat); };
      o.add(ext([[-0.5, 0.3], [0.5, 0.3], [0.5, 0.62], [0.47, 0.78], [0.38, 0.86], [0.2, 0.93], [-0.3, 0.96], [-0.47, 0.93], [-0.5, 0.78]], W, 0.08, body));
      o.add(ext([[0.19, 0.93], [0.04, 1.4], [-0.21, 1.42], [-0.34, 0.95]], W * 0.84, 0.05, glass));
      o.add(ext([[0.05, 1.39], [0.03, 1.45], [-0.2, 1.47], [-0.225, 1.4]], W * 0.86, 0.04, body));   /* the roof panel over the glass */
      o.add(new THREE.Mesh(new THREE.BoxGeometry(L * 0.72, 0.13, W + 0.04).translate(0, 0.34, 0), trim));   /* sills */ for (const ex of [-1, 1]) o.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, W * 0.9).translate(ex * (L / 2 - 0.09), 0.34, 0), trim));   /* bumpers, as narrow as the tapered ends */
      const arch = new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.DoubleSide });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.add(new THREE.Mesh(new THREE.CircleGeometry(0.4, 16, 0, Math.PI).translate(sx * L * 0.33, 0.31, sz * (W / 2 + 0.005)), arch));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 16).rotateX(Math.PI / 2).translate(sx * L * 0.33, 0.31, sz * (W / 2 - 0.08)), tyre); o.add(w);
        o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.21, 12).rotateX(Math.PI / 2).translate(sx * L * 0.33, 0.31, sz * (W / 2 - 0.07)), hub)); }
      { const ao = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.7, W + 0.6).rotateX(-Math.PI / 2).translate(0, 0.012, 0), aoMat); ao.renderOrder = 1; o.add(ao); } tyrePrints(o, L, W / 2 - 0.08);   // contact shade: the car sat on its sun shadow alone and read as floating (graphics review r23)
      /* the outline's bevel grows the body 8 cm past +-L/2, which buried the lamps inside it: blind review r30 saw the back of a car as a blank white slab ("placeholder art") */
      const X = L / 2 + 0.075, box = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), m); o.add(q); return q; };
      for (const sz of [-1, 1]) { box(0.04, 0.15, 0.4, X, 0.7, sz * 0.58, lampF); box(0.04, 0.17, 0.34, -X - 0.01, 0.74, sz * 0.6, lampR); box(0.03, 0.05, 0.14, -X - 0.012, 0.62, sz * 0.62, lampA); }
      box(0.03, 0.14, 0.62, X + 0.005, 0.52, 0, trim);   /* grille and front plate */ box(0.02, 0.11, 0.5, X + 0.025, 0.44, 0, plateF); box(0.02, 0.11, 0.5, -X - 0.02, 0.56, 0, plateR);   /* rear plate, yellow */
      for (const sz of [-1, 1]) { const zz = sz * (W / 2 + 0.006);
        box(L * 0.9, 0.05, 0.012, 0, 0.55, zz, trim);   /* rubbing strip */
        for (const fx of [0.13, -0.17]) box(0.012, 0.5, 0.01, fx * L, 0.68, zz, seam);   /* door shut lines */
        for (const fx of [0.05, -0.27]) box(0.12, 0.025, 0.02, fx * L, 0.8, sz * (W / 2 + 0.012), trim);   /* door handles */
        box(0.1, 0.1, 0.16, 0.17 * L, 0.98, sz * (W / 2 + 0.08), body); }   /* mirrors */
      return o;
    };
    let cars = 0; const spots = [];
    /* traffic: a bus coming down the near lane to the zebra and a car pulling away from it in the far one, each on its left, following the kerb. The road before the entrance was bare in every view across it (graphics round r142) */
    { const Z = G.userData.crossZone; if (Z) { const pt = (u, v) => [Z.x + Z.cx * u + Z.tx * v, Z.z + Z.cz * u + Z.tz * v], on = (u, v) => onRoad(...pt(u, v), y0), kerb = [], far = []; let u0 = null; for (let u = Z.u0; u < Z.u0 + 7 && u0 == null; u += 0.1) if (on(u, 0)) u0 = u;
      for (let v = 0, u = u0; u != null && v <= 60; v += 0.5) { let q = null; for (let e = 0; e <= 1.2 && q == null; e += 0.1) for (const s of [e, -e]) if (on(u + s, v) && !on(u + s - 0.1, v)) { q = u + s; break; } if (q == null) break; kerb.push(u = q); let f = u; while (f < u + 16 && on(f + 0.1, v)) f += 0.1; far.push(f); }   /* the near kerb, every half metre up the road */
      const lane = (v, L, kerb) => { const i = Math.round((v - L / 2) * 2), j = Math.round((v + L / 2) * 2); if (i < 0 || j >= kerb.length) return null; const a = kerb.slice(Math.max(0, i - 2), i + 3), b = kerb.slice(j - 2, j + 3), m = (q) => q.reduce((x, y) => x + y, 0) / q.length, ka = m(a), kb = m(b); let mx = -1e9; for (let k = i; k <= j; k++) mx = Math.max(mx, kerb[k] - (ka + (kb - ka) * (k - i) / (j - i))); return { u: (ka + kb) / 2 + Math.max(0, mx), sl: (kb - ka) / L }; };
      const drive = (o, L, W, v, off, name) => { const wy = off > 0 ? 1 : -1, q = lane(v, L, wy > 0 ? kerb : far); if (!q) return false; const dl = Math.hypot(1, q.sl), dv = 1 / dl, du = q.sl / dl; for (let s = -L / 2; s <= L / 2 + 1e-6; s += L / 8) for (const t of [-W / 2, 0, W / 2]) if (!on(q.u + off + du * s + t, v + dv * s)) return false;
        const [x, z] = pt(q.u + off, v), hx = -wy * (Z.tx * dv + Z.cx * du), hz = -wy * (Z.tz * dv + Z.cz * du); onRoad(x, z, y0); o.position.set(x, onRoad.y + 0.01, z); o.rotation.y = Math.atan2(-hz, hx); { const h = (s) => { const ok = onRoad(x + hx * s, z + hz * s, y0); return ok ? onRoad.y : null; }, a = h(L * 0.3), b = h(-L * 0.3); if (a != null && b != null) { o.rotation.order = 'YXZ'; o.rotation.z = Math.atan2(a - b, L * 0.6); o.position.y = (a + b) / 2 + 0.01; } } o.name = name; o.traverse((m) => { if (m.isMesh && !m.userData.noShadow) { m.castShadow = true; m.receiveShadow = true; } }); G.add(o); for (let s = -L / 2; s <= L / 2; s += 3) spots.push([x + hx * s, z + hz * s]); return true; };
      { const c = car(0x8c1c1f); c.add(carDriver(THREE)); for (const v of [13, 12, 14.5, 11, 16, 18]) if (drive(c, 4.1, 1.78, v, -2.1, 'street_car')) { cars++; break; } }
      const bus = cityBus(THREE), busEnv = streetReflection(THREE); bus.traverse((q) => { if (q.isMesh && /^bus_(glass|side|ends)$/.test(q.material.name)) { q.material.envMap = busEnv; q.material.envMapIntensity = q.material.name === 'bus_glass' ? 1.5 : 0.8; q.onBeforeRender = () => { const e = q.matrixWorld.elements; q.material.envMapRotation.y = Math.atan2(-e[2], e[0]); }; } }); { const ao = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 3.6).rotateX(-Math.PI / 2).translate(0, 0.012, 0), aoMat); ao.renderOrder = 1; ao.userData.noShadow = true; bus.add(ao); for (const x of [2.75, -3.15]) for (const z of [-1.1, 1.1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5).rotateX(-Math.PI / 2).translate(x, 0.014, z), tyreM); q.renderOrder = 2; q.userData.noShadow = true; bus.add(q); } }
      for (const v of [27, 25, 30, 33, 23, 36, 40]) if (drive(bus, 10.9, 2.6, v, 2.05, 'street_bus')) break; } }
    for (let k = 0; k < 9000 && cars < 24; k++) {   /* (24, packed to the near kerbs: with 14 spread over 20 - 65 m, shot 09b looked over an empty carriageway - blind review r29) */   /* (9000 tries, from 1400: a car is kept only within a lane of a kerb, and a random point on the road seldom is - 1400 tries placed 6 of the 24, and blind review r199 found "the scene is empty") */
      const a = rng() * Math.PI * 2, r = 14 + Math.pow(rng(), 1.6) * 56, x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r;
      { const Z = G.userData.crossZone; if (Z) { const u = (x - Z.x) * Z.cx + (z - Z.z) * Z.cz, v = (x - Z.x) * Z.tx + (z - Z.z) * Z.tz; if (Math.abs(v) < Z.v + 2.6 && u > Z.u0 - 1 && u < Z.u1 + 1) continue; } }   /* (nobody parks on a crossing's zig-zags) */
      if (!onRoad(x, z, y0)) continue; const y = onRoad.y; /* (beyond the forecourt disc: it paves over the road, and a car inside it stood on the flags) */
      let best = null;   // the heading along which the road runs: the car's length on the road, and road on one side only (so it parks at a kerb)
      for (let h = 0; h < 12; h++) { const th = (h / 12) * Math.PI, cx = Math.cos(th), cz = Math.sin(th);
        if (![-2.6, 2.6].every((s) => onRoad(x + cx * s, z + cz * s, y0))) continue;
        for (const side of [-1, 1]) if (onRoad(x - cz * side * 2.2, z + cx * side * 2.2, y0) && !onRoad(x + cz * side * 1.6, z - cx * side * 1.6, y0)) { best = { th, side }; break; }
        if (best) break; }
      if (!best || spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 5.4) || !clear(x, z, 1.4)) continue;
      { const cx = Math.cos(best.th), cz = Math.sin(best.th);   /* all four corners on the carriageway: on a curving kerb the centre-line test passed while a corner hung over the edge, and blind review r147 saw "a car half on the road edge" */
        if (![-2.25, 2.25].every((s) => [-1.05, 1.05].every((t) => onRoad(x + cx * s - cz * t, z + cz * s + cx * t, y0)))) continue;
        /* and all of the road under it, with the pavement alongside for its whole length: the tip of a corner's pavement ran in between the four, and a red estate stood across a side street with the kerb under its sills (blind reviews r137) */
        let ok = true; for (let s = -2.2; ok && s <= 2.21; s += 0.4) for (let t = -0.9; ok && t <= 0.91; t += 0.3) ok = onRoad(x + cx * s - cz * t, z + cz * s + cx * t, y0); for (const s of [-2.6, -1.3, 1.3, 2.6]) if (ok) ok = !onRoad(x + cx * s + cz * best.side * 2.1, z + cz * s - cx * best.side * 2.1, y0); if (!ok) continue; }
      const c = car(paints[cars % paints.length]); c.traverse((q) => { if (q.isMesh && !q.userData.noShadow) { q.castShadow = true; q.receiveShadow = true; } });
      c.position.set(x - Math.sin(best.th) * best.side * -0.15, y + 0.01, z); c.rotation.y = -best.th + (rng() < 0.5 ? Math.PI : 0); c.name = 'street_car'; G.add(c); spots.push([x, z]); cars++;
    }
    // lamp columns down the pavements, one every 20 m or so at the kerb, the lantern out over the road
    // (graphics review r27: "fill it with lamp columns at ~25 m spacing")
    const posts = []; G.children.forEach((q) => { if (q.name === 'street_lamp') posts.push([q.position.x, q.position.z]); });
    /* nor within 10 m of the kerb runs' columns or the forecourt's own lamps, which this loop did not see: a road lamp stood 6 m from a kerb one and the two read as a doubled pair down the street (blind review r146) */
    const others = _kerbPosts.map((q) => [q[0], q[2]]); G.children.forEach((q) => { if (q.name === 'street_forecourt_lamp') others.push([q.position.x, q.position.z]); });
    for (let k = 0; k < 900 && posts.length < 26; k++) {
      const a = rng() * Math.PI * 2, r = 16 + rng() * 60, x = centre.x + Math.cos(a) * r, z = centre.z + Math.sin(a) * r;
      if (onRoad(x, z, y0) || posts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 18) || others.some(([px, pz]) => Math.hypot(px - x, pz - z) < 10)) continue;
      let dir = null; for (let h = 0; h < 16 && !dir; h++) { const th = (h / 16) * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th); if (onRoad(x + cx * 0.7, z + cz * 0.7, y0) && onRoad(x + cx * 3, z + cz * 3, y0) && !onRoad(x - cx * 0.8, z - cz * 0.8, y0)) dir = th; }
      if (dir == null || !clear(x, z, 0.6)) continue;
      const gy = onRoad.y != null ? onRoad.y : y0, l = lamp(); put(l, x, z, -dir); l.position.y = Math.max(y0 - 4, Math.min(y0 + 4, gy + 0.15)); l.name = 'street_lamp'; posts.push([x, z]);
    }
  }
  /* a soft dark print where each piece meets the flags: a post, bin or trunk stood on the paving with nothing under it (blind A/B reviews s3, both: "weak contact shading") */
  { const Q = [], U = [], own = [], bb = new THREE.Box3(), foot = { street_bollard: 0.32, street_bin: 0.52, street_forecourt_lamp: 0.42, street_lamp: 0.42, street_belisha: 0.24, street_tree: 0.62, street_planter: 0, street_cabinet: 0 };
    for (const o of G.children) { const nm = Object.keys(foot).find((k) => o.name === k || o.name.startsWith(k)); if (!nm) continue; let rx = foot[nm], rz = rx, yaw = 0;
      if (!rx) { o.updateMatrixWorld(true); const y = o.rotation.y; o.rotation.y = 0; o.updateMatrixWorld(true); bb.setFromObject(o); o.rotation.y = y; o.updateMatrixWorld(true); rx = (bb.max.x - bb.min.x) / 2 + 0.28; rz = (bb.max.z - bb.min.z) / 2 + 0.28; yaw = y; }
      const c = Math.cos(yaw), s_ = Math.sin(yaw), P = (a, b) => { const x = o.position.x + a * rx * c + b * rz * s_, z = o.position.z - a * rx * s_ + b * rz * c, t = top(x, z); return [x, (Math.abs(t - o.position.y) < 0.2 ? t : o.position.y) + 0.012, z]; }; own.push(o); Q.push(...P(-1, -1), ...P(-1, 1), ...P(1, 1), ...P(-1, -1), ...P(1, 1), ...P(1, -1)); U.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0); }
    if (Q.length && typeof document !== 'undefined') { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      const am = canvasTex(THREE, 64, 64, (x, w, h) => { const d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { const u = Math.abs((i % w + 0.5) / w * 2 - 1), v = Math.abs(((i / w | 0) + 0.5) / h * 2 - 1), e = Math.pow(u * u * u + v * v * v, 1 / 3), k = Math.max(0, 1 - e); d.data.set([255 * Math.min(1, k * k * 2.6 + k * 0.35), 255 * Math.min(1, k * k * 2.6 + k * 0.35), 255 * Math.min(1, k * k * 2.6 + k * 0.35), 255], i * 4); } x.putImageData(d, 0, 0); }); am.colorSpace = THREE.NoColorSpace;
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'mat_foot_shade', color: 0x000000, alphaMap: am, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.name = 'street_foot_shade'; m.renderOrder = 1; m.userData.own = own; G.add(m); } }
  return G;
}

/* The city ground (terrain, road layer, the forecourt above) is built over the entrance model's own paved square and
 * stairwell, and covered it: you saw handrails standing out of the tarmac. A stencil mask the shape of that square
 * (convex hull of its 'pavement' mesh, just above the ground) is drawn first; the ground skips the masked pixels. */
export function maskEntranceGround(THREE, group, kiosk, y0) {
  // The mask is the stairwell's footprint (the entrance's own square is now paved like the forecourt, so the ground need only
  // give way over the stairs). It sits at the pavement's top: 0.12 m up, its far edge projected past the square's from eye
  // height and the sky showed in the sliver between.
  const src = kiosk && (kiosk.getObjectByName('stair_well') || kiosk.getObjectByName('pavement')); if (!src) return null;
  kiosk.updateMatrixWorld(true);
  const v = new THREE.Vector3(), pts = [];
  src.traverse((m) => { if (!m.isMesh || !m.geometry) return; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pts.push([v.x, v.z]); } });
  if (pts.length < 3) return null;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  const hull = lo.slice(0, -1).concat(hi.slice(0, -1)); if (hull.length < 3) return null;
  const shape = new THREE.Shape(hull.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2); geo.translate(0, y0 + 0.04, 0);
  const mask = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
  mask.name = 'entrance_ground_mask'; mask.renderOrder = -10; mask.frustumCulled = false; group.add(mask);
  const skip = (mt) => { mt.stencilWrite = true; mt.stencilRef = 1; mt.stencilFunc = THREE.NotEqualStencilFunc; mt.stencilWriteMask = 0; mt.stencilFail = mt.stencilZFail = mt.stencilZPass = THREE.KeepStencilOp; mt.needsUpdate = true; };
  const seen = new Set();
  group.traverse((m) => {
    if (!m.isMesh || !(/^(terrain|roads|green)/.test(m.name) || /^street_(plaza|underlay)$/.test(m.name))) return;
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt && !seen.has(mt)) { seen.add(mt); skip(mt); }
  });
  return mask;
}

/* A sky dome: a Glasgow afternoon - pale blue overhead, hazy warm white at the horizon, banks of cumulus and a thin cirrus veil
 * (graphics review r2: the flat blue fill read as an empty test map). Equirectangular canvas on an inside-out sphere, unfogged. */
export function skyDome(THREE, seed) {
  /* fair-weather cumulus on a real ceiling: one tile of cloud thickness, laid by the shader on a level deck overhead, so the clouds crowd and flatten toward the horizon as they do. (Painted on the sphere instead, they
   * were stretched along the horizon into "a smear of streaks", every street review to r271; the painted puffs before them read as cartoon blobs, r3.) Each is lit by how much cloud stands between it and the sun */
  const rng = mulberry32(seed + 99), S = 512, lat = new Float32Array(256 * 256).map(() => rng());
  const vn = (x, y, per) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = ((xi % per) + per) % per, b = ((yi % per) + per) % per, a1 = (a + 1) % per, b1 = (b + 1) % per;
    return (lat[a + b * 256] * (1 - u) + lat[a1 + b * 256] * u) * (1 - v) + (lat[a + b1 * 256] * (1 - u) + lat[a1 + b1 * 256] * u) * v; };
  const fbm = (x, y, f, n) => { let s = 0, a = 0.5; for (let o = 0; o < n; o++) { s += a * vn(x * f, y * f, f); a *= 0.52; f *= 2; } return s; };
  const D = new Uint8Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i / S, y = j / S, wx = fbm(x, y, 8, 3) - 0.45, wy = fbm(x + 0.37, y + 0.61, 8, 3) - 0.45, q = fbm(x + wx * 0.07, y + wy * 0.07, 4, 6), bil = 1 - Math.abs(2 * vn((x + wx * 0.05) * 16, (y + wy * 0.05) * 16, 16) - 1); D[j * S + i] = Math.max(0, Math.min(255, (q + 0.07 * bil) * 255)); }
  const tex = new THREE.DataTexture(D, S, S, THREE.RedFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  const mt = new THREE.MeshBasicMaterial({ name: 'mat_sky', side: THREE.BackSide, fog: false, depthWrite: false });
  mt.onBeforeCompile = (sh) => { sh.uniforms.uCloud = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkyD = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSkyD; uniform sampler2D uCloud;
float deck(vec2 p) { return texture2D(uCloud, p).r + (texture2D(uCloud, p * 4.7 + 0.31).r - 0.5) * 0.24 + (texture2D(uCloud, p * 17.0 + 0.7).r - 0.5) * 0.1; }`)
      .replace('#include <map_fragment>', `{ vec3 d = normalize(vSkyD), sun = normalize(vec3(-90.0, 75.0, 70.0)); float up = max(d.y, 0.0), mu = max(dot(d, sun), 0.0);
  vec3 sky = mix(vec3(0.60, 0.72, 0.80), vec3(0.15, 0.30, 0.56), pow(smoothstep(0.0, 1.0, up), 0.62)); sky += vec3(1.0, 0.88, 0.66) * (0.16 * pow(mu, 6.0) + 0.25 * pow(mu, 60.0));
  vec2 p = d.xz / (up + 0.16) * 0.30, tw = normalize(sun.xz) * 0.022; float n = deck(p), c = smoothstep(0.50, 0.63, n);
  float th = smoothstep(0.47, 0.75, n) * 0.5 + smoothstep(0.47, 0.75, deck(p + tw)) * 0.8 + smoothstep(0.47, 0.75, texture2D(uCloud, p + tw * 2.2).r) * 0.5;
  vec3 cl = mix(vec3(0.50, 0.56, 0.65), vec3(0.95, 0.93, 0.89), exp(-1.15 * th)); cl += vec3(0.5, 0.45, 0.36) * pow(mu, 5.0) * (1.0 - 0.6 * c);
  float far = smoothstep(0.0, 0.26, up); cl = mix(vec3(0.68, 0.74, 0.78), cl, 0.25 + 0.75 * far); sky = mix(sky, cl, c * smoothstep(0.0, 0.13, up) * 0.96);
  diffuseColor.rgb = min(mix(vec3(0.60, 0.66, 0.69), sky, smoothstep(-0.02, 0.02, d.y)), vec3(0.97)); }`); };
  mt.customProgramCacheKey = () => 'skydeck2';
  const m = new THREE.Mesh(new THREE.SphereGeometry(560, 48, 24), mt);
  m.name = 'street_sky'; m.renderOrder = -20; m.frustumCulled = false; return m;
}

/* the far city: rows of tenement blocks, the odd tower and spire, 280 - 520 m out round the entrance, past the loaded city chunks (blind review
 * r119: "a vast empty plane with a hard horizon and nothing in the distance"). Unlit and unfogged, each block's colour already carried most of
 * the way to the horizon haze by its distance (aerial perspective), its faces two-toned so the blocks read as solids, not a cut-out frieze */
export function farSkyline(THREE, seed, groundAt = () => 0) {   // groundAt(x, z): the ground's height under a local point, relative to the group
  const rng = mulberry32(seed + 57), haze = new THREE.Color().setRGB(205 / 255, 225 / 255, 232 / 255, THREE.SRGBColorSpace);
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), roof = new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1).rotateZ(Math.PI / 2).translate(0, 0.25, 0).scale(1, 1 / 0.75, 1 / 0.866);   // a prism, ridge along x, 0 - 1 high, +-0.5 deep
  roof.computeVertexNormals();
  const spire = new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
  const tone = (g) => { const N = g.attributes.normal, c = []; for (let i = 0; i < N.count; i++) { const x = N.getX(i), y = N.getY(i), z = N.getZ(i); const k = y > 0.5 ? 1.08 : y < -0.5 ? 0.6 : 0.8 + 0.2 * x + 0.06 * z; c.push(k, k, k); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  [box, roof, spire].forEach(tone);
  const items = { box: [], roof: [], spire: [] }, base = -8;
  const stone = [[0.36, 0.29, 0.22], [0.38, 0.22, 0.16], [0.3, 0.27, 0.24], [0.42, 0.36, 0.28]], slate = [0.2, 0.21, 0.24];
  for (const R of [290, 345, 410, 480]) {
    const hz = 0.22 + 0.3 * (R - 290) / 190;   /* (0.42 - 0.82 sank them into the sky, a ghost of a tower) */
    for (let a = rng() * 0.05; a < Math.PI * 2; ) {
      const w = 22 + rng() * 34, r = R + (rng() - 0.5) * 30, da = w / r; if (rng() < 0.12) { a += da * 0.7; continue; }   // a gap: a street or park
      const x = Math.sin(a + da / 2) * r, z = Math.cos(a + da / 2) * r, yaw = a + da / 2, d = 11 + rng() * 5;
      const col = stone[Math.floor(rng() * stone.length)], g0 = groundAt(x, z);   /* (set on the ground under it: at Hillhead the hills 300 m out stand 20 m over the entrance, and blocks at its height were buried) */
      if (rng() < 0.07) {   // a tower block or an office slab
        const h = 34 + rng() * 40; items.box.push([x, z, yaw, Math.min(w, 26), h, 16, [0.45, 0.46, 0.47], hz, g0]);
      } else {
        const h = 12 + rng() * 6; items.box.push([x, z, yaw, w, h, d, col, hz, g0]); items.roof.push([x, z, yaw, w, 4 + rng() * 1.5, d, slate, hz, g0 + h]);
        if (rng() < 0.03) { items.box.push([x, z, yaw, 6, h + 14, 6, col, hz, g0]); items.spire.push([x, z, yaw, 6.5, 22, 6.5, slate, hz, g0 + h + 14]); }   // a church tower and its spire
      }
      a += da + 0.004;
    }
  }
  const G = new THREE.Group(); G.name = 'street_far_skyline';
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const [key, geo] of [['box', box], ['roof', roof], ['spire', spire]]) {
    const L = items[key]; if (!L.length) continue;
    const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), L.length);
    L.forEach(([x, z, yaw, sx, sy, sz, col, hz, y = 0], i) => {
      o.position.set(x, key === 'box' ? y + base : y, z); o.rotation.set(0, yaw, 0); o.scale.set(sx, key === 'box' ? sy - base : sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      c.setRGB(...col, THREE.SRGBColorSpace).lerp(haze, hz); im.setColorAt(i, c); });
    im.frustumCulled = false; im.renderOrder = -10; G.add(im);
  }
  return G;
}

/* Rooflines: a moulded cornice along the top edge of every building wall (the walls stopped dead in a flat cut), and chimney
 * stacks with pots at intervals along it - the tenement skyline. Built from the dressed walls' own top edges. */
export function rooflines(THREE, group, centre, seed, R = 140) {
  const rng = mulberry32(seed + 31), pos = [], ccol = [], ce = [], ck_ = [], chim = [], edges = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  group.updateMatrixWorld(true); const roofed = new Set(), rk = (x, y, z) => Math.round(x / 1.5) + ',' + Math.round(y) + ',' + Math.round(z / 1.5);
  group.traverse((m) => { if (!m.isMesh || !/^buildings/.test(m.name || '')) return; const P = m.geometry.attributes.position, I = m.geometry.index, mats = Array.isArray(m.material) ? m.material : [m.material];   /* (where a block has kept a pitched roof of its own) */
    for (const g of Array.isArray(m.material) ? m.geometry.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }]) if ((mats[g.materialIndex ?? 0] || {}).name === 'mat_roof_slate') for (let k = g.start; k < g.start + g.count; k += 3) { const q = [0, 1, 2].map((j) => I ? I.getX(k + j) : k + j); if (q[0] === q[1] || q[1] === q[2]) continue; for (const i of q) { a.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); roofed.add(rk(a.x, a.y, a.z)); } } });
  const hasRoof = (v, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (roofed.has(rk(v.x + i * 1.5, y + k, v.z + j * 1.5))) return true; return false; };
  group.traverse((m) => {
    if (!m.isMesh || !/^buildings/.test(m.name || '')) return;
    const geo = m.geometry, P = geo.attributes.position, NA = geo.attributes.normal, idx = geo.index, cnt = idx ? idx.count : P.count, M = m.matrixWorld;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const isWall = (k) => { if (!Array.isArray(m.material)) return /wall_(plain|stone)_dressed/.test(m.material.name || ''); const gp = geo.groups.find((g) => k >= g.start && k < g.start + g.count); return gp && /wall_(plain|stone)_dressed/.test((mats[gp.materialIndex] || {}).name || ''); };
    for (let k = 0; k < cnt; k += 3) {
      if (!isWall(k)) continue;
      const ii = [0, 1, 2].map((j) => idx ? idx.getX(k + j) : k + j), v = [a, b, c];
      ii.forEach((i, j) => v[j].fromBufferAttribute(P, i).applyMatrix4(M));
      if (Math.hypot(a.x - centre.x, a.z - centre.z) > R) continue;
      n.subVectors(b, a).cross(t.subVectors(c, a)); n.y = 0; if (n.lengthSq() < 1e-9) continue; n.normalize();
      if (NA) { t.fromBufferAttribute(NA, ii[0]).transformDirection(M); if (t.x * n.x + t.z * n.z < 0) n.negate(); }   // outward, by the model's own normals (the winding is not to be trusted)
      const top = Math.max(a.y, b.y, c.y), hi = v.filter((p) => Math.abs(p.y - top) < 0.02); if (hi.length !== 2) continue;
      const bot = Math.min(a.y, b.y, c.y); if (top - bot < 4) continue;
      const [p, q] = hi, L = Math.hypot(q.x - p.x, q.z - p.z); if (L < 0.5) continue;
      const CA = geo.attributes.color, wc = STONE.map((f, i) => Math.min(1, (CA ? [CA.getX(ii[0]), CA.getY(ii[0]), CA.getZ(ii[0])][i] : [0.8, 0.75, 0.66][i]) * f * 1.08));   /* the wall's own stone (facadeTrim's rule): one cream cornice ran round every block, red or blond, like a painted stripe */
      const slate = top - bot > 7 && !(hasRoof(p, top) || hasRoof(q, top));   /* (a single-storey shop's flat can be seen over: its pitch was a hollow shell - review r158) */ edges.push({ p: p.clone(), q: q.clone(), n: n.clone(), top, wc, slate });
      for (let d = 2 + rng() * 4; d < L - 1.5; d += 7 + rng() * 6) if (rng() < 0.55) { const f = d / L; const o = slate ? 1.25 : 0.6; chim.push([p.x + (q.x - p.x) * f - n.x * o, top + (slate ? 0.85 : 0), p.z + (q.z - p.z) * f - n.z * o, Math.atan2(q.x - p.x, q.z - p.z), wc]); }
    }
  });
  /* the cornice along each eave: frieze 0.05 out, a corbel step, the projecting cap. Its corners are mitred with the wall it meets there at the same height, and closed off where it stops */
  const prof = [[0.0, -0.75], [0.05, -0.75], [0.05, -0.38], [0.16, -0.3], [0.26, -0.12], [0.28, 0], [0.0, 0.04]], near = new Map(), ck = (v) => Math.round(v.x / 0.5) + ',' + Math.round(v.z / 0.5);
  for (const e of edges) for (const v of [e.p, e.q]) { const h = ck(v); if (!near.has(h)) near.set(h, []); near.get(h).push([v, e]); }
  const mitre = (e, v) => { const ix = Math.round(v.x / 0.5), iz = Math.round(v.z / 0.5); let best = null, bd = 0.2; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [w, f] of near.get((ix + i) + ',' + (iz + j)) || []) { if (f === e || Math.abs(f.top - e.top) > 0.1) continue; const d = Math.hypot(w.x - v.x, w.z - v.z), k = f.n.dot(e.n); if (d >= bd || k < -0.6) continue; bd = d; best = f; }
    return best ? e.n.clone().add(best.n).divideScalar(1 + best.n.dot(e.n)) : null; };
  for (const e of edges) { const { p, q, n, top, wc } = e, mp = mitre(e, p), mq = mitre(e, q), at = (v, m, [o, h]) => [v.x + (m || n).x * o, top + h, v.z + (m || n).z * o];
    for (let s = 0; s < prof.length - 1; s++) { const P0 = at(p, mp, prof[s]), Q0 = at(q, mq, prof[s]), P1 = at(p, mp, prof[s + 1]), Q1 = at(q, mq, prof[s + 1]); const L_ = Math.hypot(q.x - p.x, q.z - p.z), h_ = Math.hypot(prof[s + 1][0] - prof[s][0], prof[s + 1][1] - prof[s][1]); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1], [0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { ccol.push(...wc); ce.push(u * L_, v * h_, L_, h_); ck_.push(1); }
      pos.push(...P0, ...Q0, ...Q1, ...P0, ...Q1, ...P1, ...P0, ...Q1, ...Q0, ...P0, ...P1, ...Q1); }   // both windings: the wall's own winding is not known
    for (const [v, m] of [[p, mp], [q, mq]]) if (!m) for (let s = 1; s < prof.length - 1; s++) { const A = at(v, null, prof[0]), B = at(v, null, prof[s]), C = at(v, null, prof[s + 1]); for (let i = 0; i < 6; i++) { ccol.push(...wc); ce.push(0.5, 0.5, 1, 1); ck_.push(1); } pos.push(...A, ...B, ...C, ...A, ...C, ...B); } }
  const out = new THREE.Group(); out.name = 'street_rooflines';
  /* and behind the cornice the slates: a steep pitch rising from a lead gutter to a flat that cannot be seen from the road. The misfit roofs had been taken off, and what was left were boxes with a chimney on the lid
     ("a plain box with a flat top and no visible roof", reviews r157, both) */
  { const sp = [], sn = [], su = [], IN = 1.55, UP = 1.75, ry = 0.02, len = Math.hypot(IN, UP);
    const tri = (A, B, C, N, uv) => { const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ok = g[0] * N[0] + g[1] * N[1] + g[2] * N[2] > 0; for (const k of ok ? [0, 1, 2] : [0, 2, 1]) { sp.push(...[A, B, C][k]); sn.push(...N); su.push(...uv[k]); } };
    for (const e of edges) { if (!e.slate) continue; const { p, q, n, top } = e, L = Math.hypot(q.x - p.x, q.z - p.z), mp = mitre(e, p), mq = mitre(e, q), at = (v, m, o, h) => [v.x - (m || n).x * o, top + h, v.z - (m || n).z * o]; if (L < 1) continue;
      const N = [n.x * UP / len, IN / len, n.z * UP / len], tx = (q.x - p.x) / L, tz = (q.z - p.z) / L, U = (V) => ((V[0] - p.x) * tx + (V[2] - p.z) * tz) / 4, a0 = at(p, mp, 0.12, ry), b0 = at(q, mq, 0.12, ry), a1 = at(p, mp, IN, UP), b1 = at(q, mq, IN, UP), v1 = len / 3;
      tri(a0, b0, b1, N, [[U(a0), 0], [U(b0), 0], [U(b1), v1]]); tri(a0, b1, a1, N, [[U(a0), 0], [U(b1), v1], [U(a1), v1]]);
      for (const [v, m, g] of [[p, mp, -1], [q, mq, 1]]) if (!m) tri(at(v, null, 0.12, ry), at(v, null, IN, UP), at(v, null, IN, ry), [tx * g, 0, tz * g], [[0, 0], [IN / 4, v1], [IN / 4, 0]]); }
    if (sp.length) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2));
      const rm = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ name: 'mat_roof_mansard', map: slateTex(THREE, rng), color: 0xe8e6e2, roughness: 0.92, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide })); rm.name = 'street_slates'; rm.castShadow = rm.receiveShadow = true; out.add(rm); } }
  if (pos.length) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(ccol, 3)); ge.setAttribute('aEdge', new THREE.Float32BufferAttribute(ce, 4)); ge.setAttribute('aStoneK', new THREE.Float32BufferAttribute(ck_, 1)); ge.computeVertexNormals();
    const cm = new THREE.Mesh(ge, stoneShade(THREE, new THREE.MeshStandardMaterial({ name: 'mat_cornice', vertexColors: true, roughness: 0.9 }), -100)); cm.castShadow = cm.receiveShadow = true; out.add(cm); }
  if (chim.length) {
    /* a stack of coursed stone with a plinth, a neck band and an oversailing cope, and a row of clay cans on its haunching: it was one bare box with
       three plain cylinders ("placeholder", every street round) */
    const parts = [[1.16, 0.3, 0.78, -0.1], [1.04, 1.35, 0.66, 0.2], [1.14, 0.09, 0.76, 1.5], [1.04, 0.22, 0.66, 1.59], [1.26, 0.07, 0.88, 1.81], [1.18, 0.08, 0.8, 1.88]], SP = [], SN = [], SU = [];
    for (const [w, h, d, y] of parts) { const b = new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0).toNonIndexed(), p_ = b.attributes.position, n_ = b.attributes.normal;
      for (let i = 0; i < p_.count; i++) { SP.push(p_.getX(i), p_.getY(i), p_.getZ(i)); SN.push(n_.getX(i), n_.getY(i), n_.getZ(i)); SU.push((Math.abs(n_.getX(i)) > 0.5 ? p_.getZ(i) : p_.getX(i)) / 1.5 + 0.5, p_.getY(i) / 1.5); } }
    { const hb = new THREE.CylinderGeometry(0.2, 0.36, 0.14, 4, 1).rotateY(Math.PI / 4).scale(1.9, 1, 1.1).translate(0, 2.02, 0).toNonIndexed(); SP.push(...hb.attributes.position.array); SN.push(...hb.attributes.normal.array); for (let i = 0; i < hb.attributes.position.count; i++) SU.push(0.5, 0.02); }
    const stack = new THREE.BufferGeometry(); stack.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); stack.setAttribute('normal', new THREE.Float32BufferAttribute(SN, 3)); stack.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2));
    const pot = new THREE.LatheGeometry([[0.125, 0], [0.125, 0.05], [0.105, 0.08], [0.092, 0.42], [0.118, 0.45], [0.118, 0.5], [0.08, 0.5], [0.075, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 9);   /* (no floor, and nine sides: seen from the street a pot is ten pixels across, and there are nine hundred) */
    const tex = canvasTex(THREE, 256, 256, (g, w, h) => { const r = mulberry32(77); g.fillStyle = '#6d6154'; g.fillRect(0, 0, w, h); for (let c = 0; c < 6; c++) for (let x = c % 2 ? -32 : 0; x < w; x += 64) { const v = 172 + r() * 50 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(x + 1, c * h / 6 + 1, 62, h / 6 - 2); }
      for (let i = 0; i < 2500; i++) { const v = r() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},0.08)`; g.fillRect(r() * w, r() * h, 2, 2); }
      const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(24,20,18,0.6)'); s.addColorStop(0.5, 'rgba(24,20,18,0.12)'); s.addColorStop(1, 'rgba(24,20,18,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); }, { repeat: true, aniso: 4 });   /* (soot down from the flues) */
    const sm = new THREE.MeshStandardMaterial({ name: 'mat_chimney', map: tex, roughness: 0.95 }), pm = new THREE.MeshStandardMaterial({ name: 'mat_chimney_can', roughness: 0.85, side: THREE.DoubleSide }), NP = 4;
    const S = new THREE.InstancedMesh(stack, sm, chim.length), Pt = new THREE.InstancedMesh(pot, pm, chim.length * NP), o = new THREE.Object3D(), kc = new THREE.Color();
    chim.forEach(([x, y, z, yaw, wc], i) => { o.position.set(x, y, z); o.rotation.set(0, yaw + Math.PI / 2, 0); o.scale.set(1, 1, 1); o.updateMatrix(); S.setMatrixAt(i, o.matrix); S.setColorAt(i, kc.setRGB(...wc.map((v) => Math.min(1, v * 1.5))));
      for (let j = 0; j < NP; j++) { const t = (j - (NP - 1) / 2) * 0.27; o.position.set(x + Math.sin(yaw) * t, y + 2.03, z + Math.cos(yaw) * t); o.scale.setScalar(0.95 + rng() * 0.2); o.updateMatrix(); Pt.setMatrixAt(i * NP + j, o.matrix); const v = 0.75 + rng() * 0.45; Pt.setColorAt(i * NP + j, rng() < 0.3 ? kc.setRGB(0.42 * v, 0.33 * v, 0.2 * v) : kc.setRGB(0.36 * v, 0.13 * v, 0.07 * v)); } });
    S.castShadow = Pt.castShadow = true; out.add(S, Pt);
  }
  return out;
}

/* welds a non-indexed geometry's coincident vertices, so its normals come out smooth */
function mergeVerts(THREE, g) {
  const P = g.attributes.position, key = new Map(), idx = [], pos = [];
  for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(4) + ',' + P.getY(i).toFixed(4) + ',' + P.getZ(i).toFixed(4); let n = key.get(k); if (n === undefined) { n = pos.length / 3; key.set(k, n); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } idx.push(n); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx);
  const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(Math.atan2(pos[i + 2], pos[i]) * 0.8, pos[i + 1] * 0.7); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return o;
}
/* a dappled leaf texture: light and dark leaf flecks over the canopy's base colour */
let _leaf = null;
let _leafCard = null;
function leafCardTex(THREE) {   /* a sprig of leaves on a clear ground, for the canopy's leaf cards */
  if (_leafCard || typeof document === 'undefined') return _leafCard;
  _leafCard = canvasTex(THREE, 1024, 1024, (ctx) => { ctx.clearRect(0, 0, 1024, 1024); ctx.scale(2, 2); const r = mulberry32(11);
    /* an uneven spray of a London plane: a few crooked shoots of different lengths, broad five-lobed leaves on their own stalks, the ones behind in shade, and sky between. (380 leaves thrown in a disc,
       all pure green, built crowns of "lumpy", "over-saturated" balls: blind reviews r199 - r255; plain ovals in an even wheel cut out as square blobs: r271.) Leaf green is a dull one - about 0.42 : 0.5 : 0.24 */
    const LOBE = [[0, 0.1], [0.1, 0.3], [-0.06, 0.52], [0.3, 0.4], [0.42, 0.6], [0.56, 0.3], [0.72, 0.28], [1, 0]];
    const leaf = (x, y, rot, L, shade) => { const v = (108 + r() * 50) * shade, hy = r() * 2 - 1, c = (k) => `rgb(${v * (0.82 + 0.07 * hy) * k | 0},${v * k | 0},${v * (0.6 - 0.06 * hy) * k | 0})`, w = 0.75 + r() * 0.35, half = (sg) => { ctx.beginPath(); ctx.moveTo(0, 0); for (const [u, q] of LOBE) ctx.lineTo(u * L, q * L * w * sg); ctx.closePath(); };
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.lineJoin = 'round'; for (const [sg, k] of [[-1, 1.14], [1, 0.86]]) { half(sg); const gr = ctx.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, c(k * 0.88)); gr.addColorStop(1, c(k * 1.1)); ctx.fillStyle = gr; ctx.strokeStyle = gr; ctx.lineWidth = L * 0.07; ctx.fill(); ctx.stroke(); }
      ctx.strokeStyle = c(1.25); ctx.lineWidth = Math.max(0.7, L * 0.022); for (const [u, q] of [[0.92, 0], [0.36, 0.48], [0.36, -0.48], [0.02, 0.42], [0.02, -0.42]]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(u * L, q * L * w); ctx.stroke(); } ctx.restore(); };
    const shoots = []; for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283 + (r() - 0.5) * 0.6, R = [205, 130, 225, 165, 215, 120, 190][k]; let x = 256, y = 256, d = a; const p = [[x, y, d]]; for (let j = 0; j < 7; j++) { x += Math.cos(d) * R / 7; y += Math.sin(d) * R / 7; d += (r() - 0.5) * 0.5; p.push([x, y, d]); } shoots.push(p); }
    for (const pass of [0, 1]) for (const p of shoots) { ctx.strokeStyle = pass ? 'rgb(88,74,54)' : 'rgb(46,40,30)'; ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.beginPath(); p.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (pass) ctx.stroke();
      p.forEach(([x, y, d], j) => { if (!j) return; for (const sd of [-1, 1]) { if (r() < 0.4) continue; const a = d + sd * (0.7 + r() * 0.7), st = 8 + r() * 14, lx = x + Math.cos(a) * st, ly = y + Math.sin(a) * st; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lx, ly); ctx.stroke(); leaf(lx, ly, a + (r() - 0.5) * 0.6, 44 + r() * 26, pass ? 1 : 0.7); } if (j === 7 && pass) leaf(x, y, d, 60, 1.05); }); } }, { aniso: 8 });
  return _leafCard;
}
function leafTex(THREE) {
  if (_leaf || typeof document === 'undefined') return _leaf;
  _leaf = canvasTex(THREE, 256, 256, (ctx) => { ctx.fillStyle = '#b8b8b8'; ctx.fillRect(0, 0, 256, 256); const r = mulberry32(5);
    for (let i = 0; i < 2600; i++) { const v = 120 + r() * 135 | 0; ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.beginPath(); ctx.ellipse(r() * 256, r() * 256, 2 + r() * 4, 1 + r() * 2.5, r() * 3.14, 0, 6.28); ctx.fill(); } });
  _leaf.wrapS = _leaf.wrapT = THREE.RepeatWrapping;
  return _leaf;
}

/* uv for a roof: u along the eaves, v up the pitch (4 m of slate a tile across, 3 m up); flat roofs take plan coordinates */
// a vertical gable apex: two corners level on the eave, the third well above and between them (not plumb over one, as a wall
// quad's top corner is). From the street these read as roof, and in the facade they cut the window grid off at a slant.
function gableApex(a, b, c, n) {
  const hl = Math.hypot(n.x, n.z); if (hl < 1e-9 || Math.abs(n.y) > 0.15 * n.length()) return false;
  const tx = -n.z / hl, tz = n.x / hl, P = [a, b, c].sort((p, q) => p.y - q.y);
  if (Math.abs(P[0].y - P[1].y) > 0.05 || P[2].y - P[1].y < 0.8) return false;
  const s0 = P[0].x * tx + P[0].z * tz, s1 = P[1].x * tx + P[1].z * tz, sa = P[2].x * tx + P[2].z * tz;
  return sa > Math.min(s0, s1) + 0.3 && sa < Math.max(s0, s1) - 0.3;
}

// reorders a group's triangles so its sloped ones (a pitch, |n.y| 0.15-0.98, or a gable apex) come last; returns their range, or null if none
/* The slate pitches met in a bare knife edge, so each roof read as a hollow prism (blind reviews r249: "roofs are single flat planes", "prism roofs").
   Every ridge and hip - an edge two pitches share, standing above both - gets a run of rounded ridge tiles. Edges are matched by their ends' positions
   (the faces do not share vertices); a valley (below both pitches) and a split across one pitch (the two coplanar) are left alone. World space. */
function ridgeEdges(THREE, mesh, grp, out) {
  /* (matched by shared corners, half the ridges were missed: the city meshes split a ridge at a T-junction on one side only, and a gable apex stands
     clear of its pitches' ends. So: every edge at the top of its face - the face's in-plane outward direction there climbs - is capped, unless a
     coplanar face carries on over it (a split across one pitch); where two faces' top edges lie along one line (a ridge, seen from both pitches)
     only the first is capped) */
  const geo = mesh.geometry, P = geo.attributes.position, idx = geo.index, M = mesh.matrixWorld, all = [], grid = new Map(), C = 4;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3();
  for (let k = grp.start; k < grp.start + grp.count; k += 3) {
    for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, idx ? idx.getX(k + j) : k + j).applyMatrix4(M);
    n.subVectors(v[1], v[0]).cross(t.subVectors(v[2], v[0])); const l = n.length(); if (l < 1e-8) continue; n.divideScalar(l); if (n.y < 0) n.negate();
    if ((n.y < 0.15 || n.y > 0.98) && !gableApex(v[0], v[1], v[2], n)) continue;   /* (a slated gable apex reads as a hip from the street: its verges too) */
    const cen = v[0].clone().add(v[1]).add(v[2]).divideScalar(3);
    for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3], d = new THREE.Vector3().subVectors(b, a), L = d.length(); if (L < 0.05) continue; d.divideScalar(L);
      const o = new THREE.Vector3().crossVectors(d, n).normalize(), mid = a.clone().add(b).multiplyScalar(0.5); if (o.dot(t.subVectors(cen, mid)) > 0) o.negate();
      const e = { a: a.clone(), d, L, n: n.clone(), i: all.length, top: o.y > 0.08 && L >= 0.3 }; all.push(e);
      const cells = new Set(); for (let w = 0; w <= L + 0.01; w += C / 2) { const q = a.clone().addScaledVector(d, Math.min(w, L)); cells.add(Math.floor(q.x / C) + ',' + Math.floor(q.z / C)); }
      for (const gk of cells) { if (!grid.has(gk)) grid.set(gk, []); grid.get(gk).push(e); } }
  }
  const lap = (e, f) => { if (Math.abs(e.d.dot(f.d)) < 0.995) return 0; const ta = t.subVectors(f.a, e.a).dot(e.d); if (t.addScaledVector(e.d, -ta).length() > 0.06) return 0;
    const tb = u.copy(f.a).addScaledVector(f.d, f.L).sub(e.a).dot(e.d); return Math.min(e.L, Math.max(ta, tb)) - Math.max(0, Math.min(ta, tb)); };
  for (const e of all) { if (!e.top) continue; let skip = false; const near = new Set();
    for (let w = 0; w <= e.L + 0.01; w += C / 2) { const q = e.a.clone().addScaledVector(e.d, Math.min(w, e.L)); for (const f of grid.get(Math.floor(q.x / C) + ',' + Math.floor(q.z / C)) || []) near.add(f); }
    for (const f of near) { if (f === e) continue; const ov = lap(e, f); if (ov < 0.5 * e.L) continue;
      if (e.n.dot(f.n) > 0.985 || (f.top && f.i < e.i)) { skip = true; break; } }
    if (!skip) out.push([e.a.clone(), e.a.clone().addScaledVector(e.d, e.L)]); }
}
function ridgeCaps(THREE, group, segs) {
  if (!segs.length) return null;
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), pos = [], nrm = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), M = new THREE.Matrix4();
  const tile = new THREE.CylinderGeometry(0.11, 0.11, 1, 7, 1, true).toNonIndexed(), TP = tile.attributes.position, TN = tile.attributes.normal, p = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [a0, b0] of segs) { const a = a0.clone().applyMatrix4(inv), b = b0.clone().applyMatrix4(inv), d = new THREE.Vector3().subVectors(b, a), L = d.length();
    q.setFromUnitVectors(up, d.clone().divideScalar(L)); const c = a.clone().add(b).multiplyScalar(0.5); c.y += 0.035;
    M.compose(c, q, new THREE.Vector3(1, L + 0.12, 1)); nm.getNormalMatrix(M);
    for (let i = 0; i < TP.count; i++) { p.fromBufferAttribute(TP, i).applyMatrix4(M); nv.fromBufferAttribute(TN, i).applyMatrix3(nm).normalize(); pos.push(p.x, p.y, p.z); nrm.push(nv.x, nv.y, nv.z); } }
  tile.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'mat_ridge_tile', color: 0x55504e, roughness: 0.72, metalness: 0.02 }));
  m.name = 'ridge_caps'; m.castShadow = m.receiveShadow = true; return m;
}
function splitSloped(THREE, mesh, grp, centre) {
  const geo = mesh.geometry, P = geo.attributes.position;
  if (!geo.index) { const ix = new Uint32Array(P.count); for (let i = 0; i < P.count; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
  const idx = geo.index, M = mesh.matrixWorld, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  const flat = [], slope = [];
  for (let k = grp.start; k < grp.start + grp.count; k += 3) {
    const tri = [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)];
    a.fromBufferAttribute(P, tri[0]).applyMatrix4(M); b.fromBufferAttribute(P, tri[1]).applyMatrix4(M); c.fromBufferAttribute(P, tri[2]).applyMatrix4(M);
    n.subVectors(b, a).cross(t.subVectors(c, a)); const l = n.length(); const ny = l > 1e-9 ? Math.abs(n.y) / l : 1;
    (ny > 0.15 && ny < 0.98 || (gableApex(a, b, c, n) && Math.hypot(a.x - centre.x, a.z - centre.z) > 75) ? slope : flat).push(tri);   /* (near the entrance a gable is stone to its apex, as built: the walls there carry no painted windows for it to cut) */
  }
  if (!slope.length) return null;
  let k = grp.start; for (const tri of flat.concat(slope)) for (const i of tri) idx.setX(k++, i);
  idx.needsUpdate = true;
  return { start: grp.start + flat.length * 3, count: slope.length * 3 };
}

/* takes off the roofs that do not sit on their buildings. The city build put one rectangular pitched roof on every block; where the block's plan is not a rectangle, the roof stood out over the
   street, a gable or a strip of slate hanging in the sky (every blind review of the street to r265). Each roof is the triangles that share corners; samples over it are dropped to just under its
   eaves, and one that finds itself outside the walls there (an odd-even count of the walls sliced at that height) is over nothing. The fits run to 0.25 of the roof (eaves, verges), the misfits from
   0.4. The block keeps its cornice and a flat top. Returns how many went */
function dropMisfitRoofs(THREE, group, centre, ridges, R = 150, most = 0.34) {
  const walls = [], tris = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  group.updateMatrixWorld(true);
  group.traverse((m) => { if (!m.isMesh || !/^buildings/.test(m.name || '')) return; const geo = m.geometry, P = geo.attributes.position, I = geo.index, mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const g of Array.isArray(m.material) ? geo.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }]) { const nm = (mats[g.materialIndex ?? 0] || {}).name || '', slate = nm === 'mat_roof_slate'; if (!slate && !/^mat_wall_/.test(nm)) continue;
      for (let k = g.start; k < g.start + g.count; k += 3) { [a, b, c].forEach((v, j) => v.fromBufferAttribute(P, I ? I.getX(k + j) : k + j).applyMatrix4(m.matrixWorld)); if (Math.hypot(a.x - centre.x, a.z - centre.z) > R + 40) continue;
        n.subVectors(b, a).cross(t.subVectors(c, a)); if (n.lengthSq() < 1e-10) continue; const V = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z];
        if (slate || gableApex(a, b, c, n)) { if (Math.hypot(a.x - centre.x, a.z - centre.z) < R) tris.push({ V, I, k }); } else if (Math.abs(n.y) < 0.15 * n.length()) walls.push([V, Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z), Math.min(a.y, b.y, c.y), Math.max(a.y, b.y, c.y)]); } } });
  const par = tris.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, at = new Map(), key = (V, j) => Math.round(V[j] * 10) + ',' + Math.round(V[j + 1] * 10) + ',' + Math.round(V[j + 2] * 10);
  tris.forEach(({ V }, i) => { for (const j of [0, 3, 6]) { const q = key(V, j); if (at.has(q)) par[find(i)] = find(at.get(q)); else at.set(q, i); } });
  const roofs = new Map(); tris.forEach((_, i) => { const r = find(i); (roofs.get(r) || roofs.set(r, []).get(r)).push(tris[i]); });
  const inside = (x, z, y) => { let odd = false; for (const [V, z0, z1, y0, y1] of walls) { if (z < z0 || z > z1 || y < y0 || y > y1) continue; const P = [];
      for (let j = 0; j < 9; j += 3) { const q = (j + 3) % 9; if ((V[j + 1] - y) * (V[q + 1] - y) < 0) { const f = (y - V[j + 1]) / (V[q + 1] - V[j + 1]); P.push(V[j] + (V[q] - V[j]) * f, V[j + 2] + (V[q + 2] - V[j + 2]) * f); } }
      if (P.length === 4 && (P[1] > z) !== (P[3] > z) && x < P[0] + (P[2] - P[0]) * (z - P[1]) / (P[3] - P[1])) odd = !odd; } return odd; };
  const gone = new Set(); let dropped = 0;
  for (const L of roofs.values()) { let y = Infinity, all = 0, out = 0; for (const { V } of L) y = Math.min(y, V[1], V[4], V[7]);
    for (const { V } of L) { const w = Math.hypot(V[3] - V[0], V[4] - V[1], V[5] - V[2]) * Math.hypot(V[6] - V[0], V[7] - V[1], V[8] - V[2]);
      for (const [u, v] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.15, 0.15], [0.8, 0.1], [0.1, 0.8]]) { all += w; if (!inside(V[0] * (1 - u - v) + V[3] * u + V[6] * v, V[2] * (1 - u - v) + V[5] * u + V[8] * v, y - 0.7)) out += w; } }
    if (out / all <= most) continue; dropped++; for (const { V, I, k } of L) { for (const j of [0, 3, 6]) gone.add(key(V, j)); if (I) { const i0 = I.getX(k); I.setX(k + 1, i0); I.setX(k + 2, i0); I.needsUpdate = true; } } }
  /* a gable stands on its own corners a little inside its roof's, so it was judged alone, and stayed: one grey triangle hung in the sky beside the lamp post where its roof had been (street review r271) */
  const ends = [...gone].map((q) => q.split(',').map((v) => v / 10)); for (const L of roofs.values()) { if (L.length > 2 || gone.has(key(L[0].V, 0))) continue; const { V } = L[0], top = V[1] > V[4] ? (V[1] > V[7] ? 0 : 6) : V[4] > V[7] ? 3 : 6; if (!ends.some((e) => Math.hypot(e[0] - V[top], e[1] - V[top + 1], e[2] - V[top + 2]) < 1)) continue;
    dropped++; for (const { V: Q, I, k } of L) { for (const j of [0, 3, 6]) gone.add(key(Q, j)); if (I) { const i0 = I.getX(k); I.setX(k + 1, i0); I.setX(k + 2, i0); I.needsUpdate = true; } } }
  if (gone.size && ridges) for (let i = ridges.length - 1; i >= 0; i--) if (ridges[i].every((p) => gone.has(key([p.x, p.y, p.z], 0)))) ridges.splice(i, 1);
  return dropped;
}
/* gives a roof's triangles their own corners, wound to face the sky and lit by their own plane. The city meshes wind half their pitches downward, and those were culled: what was left of
   a roof was slivers standing clear of the walls with sky under them (blind A/B reviews s3, both: "roofs are broken geometry") */
function faceSkyward(THREE, mesh, grp) {
  const geo = mesh.geometry, P = geo.attributes.position, idx = geo.index, n0 = P.count, m = grp.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  const src = new Uint32Array(m), nrm = new Float32Array(m * 3);
  for (let k = 0; k < m; k += 3) { const ii = [0, 1, 2].map((j) => (idx ? idx.getX(grp.start + k + j) : grp.start + k + j)); a.fromBufferAttribute(P, ii[0]); b.fromBufferAttribute(P, ii[1]); c.fromBufferAttribute(P, ii[2]);
    n.subVectors(b, a).cross(t.subVectors(c, a)).normalize(); let flip = n.y < 0;
    if (Math.abs(n.y) < 0.15 && geo.attributes.normal) { t.fromBufferAttribute(geo.attributes.normal, ii[0]); flip = t.dot(n) < 0; }   /* (an upright gable: outward, by the model's normal) */
    if (flip) { n.negate(); const q = ii[1]; ii[1] = ii[2]; ii[2] = q; } for (let j = 0; j < 3; j++) { src[k + j] = ii[j]; nrm.set([n.x, n.y, n.z], (k + j) * 3); } }
  const N = n0 + m, ix = new Uint32Array(idx ? idx.count : n0); for (let i = 0; i < ix.length; i++) ix[i] = idx ? idx.getX(i) : i; for (let k = 0; k < m; k++) ix[grp.start + k] = n0 + k;
  for (const [name, A] of Object.entries(geo.attributes)) { const z = A.itemSize, F = new Float32Array(N * z); for (let i = 0; i < N; i++) for (let j = 0; j < z; j++) F[i * z + j] = i >= n0 && name === 'normal' ? nrm[(i - n0) * 3 + j] : A.getComponent(i < n0 ? i : src[i - n0], j); geo.setAttribute(name, new THREE.BufferAttribute(F, z)); }
  geo.setIndex(new THREE.BufferAttribute(ix, 1));
}
function roofUVs(THREE, mesh, grp) {
  faceSkyward(THREE, mesh, grp);
  const geo = mesh.geometry, P = geo.attributes.position, idx = geo.index, n0 = P.count, uv = new Float32Array(n0 * 2), old = geo.attributes.uv;
  if (old) for (let i = 0; i < n0; i++) { uv[2 * i] = old.getX(i); uv[2 * i + 1] = old.getY(i); }
  const M = mesh.matrixWorld, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  for (let k = grp.start; k < grp.start + grp.count; k += 3) {
    const ii = [0, 1, 2].map((j) => (idx ? idx.getX(k + j) : k + j)); a.fromBufferAttribute(P, ii[0]).applyMatrix4(M); b.fromBufferAttribute(P, ii[1]).applyMatrix4(M); c.fromBufferAttribute(P, ii[2]).applyMatrix4(M);
    n.subVectors(b, a).cross(t.subVectors(c, a)); if (n.lengthSq() < 1e-10) continue; n.normalize(); if (n.y < 0) n.negate();
    const hx = n.x, hz = n.z, hl = Math.hypot(hx, hz);
    [a, b, c].forEach((p, j) => { const i = ii[j];
      if (hl < 0.15) { uv[2 * i] = p.x / 4; uv[2 * i + 1] = p.z / 3; return; }
      const tx = -hz / hl, tz = hx / hl, bx = -n.x * n.y / hl, by = hl, bz = -n.z * n.y / hl;   // along the eaves; up the pitch, in its plane
      uv[2 * i] = (p.x * tx + p.z * tz) / 4; uv[2 * i + 1] = (p.x * bx + p.y * by + p.z * bz) / 3; });
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/* slate courses: overlapping blue-grey slates, each its own tone, joints staggered course to course, a lap shadow under each */
let _slate = null;
function slateTex(THREE, rng) {
  if (_slate || typeof document === 'undefined') return _slate;
  _slate = canvasTex(THREE, 512, 512, (g, w, h) => {
    const rows = 24, rh = h / rows, sw = w / 16;   // ~0.125 m courses, 0.25 m slates
    for (let r = 0; r < rows; r++) { const off = (r % 2) * sw / 2;
      for (let x = -sw; x < w + sw; x += sw) { const v = rng() * 22 - 11, d = rng() < 0.06 ? -18 : 0;
        g.fillStyle = `rgb(${88 + v + d | 0},${89 + v + d | 0},${92 + v * 0.9 + d | 0})`; g.fillRect(x + off + 1, r * rh, sw - 2, rh);
        if (rng() < 0.3) { g.fillStyle = 'rgba(132,136,112,0.3)'; g.fillRect(x + off + 2, r * rh + rh * 0.4, sw * rng() * 0.6, rh * 0.5); } }   // lichen and weathering
      const gr = g.createLinearGradient(0, r * rh, 0, r * rh + rh * 0.35); gr.addColorStop(0, 'rgba(10,12,16,0.55)'); gr.addColorStop(1, 'rgba(10,12,16,0)'); g.fillStyle = gr; g.fillRect(0, r * rh, w, rh * 0.35); }
    for (let i = 0; i < 18; i++) {   // weathering at a scale that survives the mip chain: pale salt-bleached runs, lichen, darker damp (graphics review r106: "roofs untextured")
      const x = rng() * w, y = rng() * h, rr = 40 + rng() * 110, k = rng(), gr = g.createRadialGradient(x, y, 0, x, y, rr);
      const c = k < 0.4 ? 'rgba(170,176,180,' : k < 0.7 ? 'rgba(128,132,96,' : 'rgba(20,22,28,'; gr.addColorStop(0, c + (k < 0.7 ? '0.28)' : '0.3)')); gr.addColorStop(1, c + '0)');
      g.fillStyle = gr; g.fillRect(x - rr, y - rr, 2 * rr, 2 * rr); }
    for (let i = 0; i < 10; i++) { const x = rng() * w, ww = 10 + rng() * 40, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(180,184,188,0)'); gr.addColorStop(0.5, 'rgba(180,184,188,0.14)'); gr.addColorStop(1, 'rgba(180,184,188,0)'); g.fillStyle = gr; g.fillRect(x, 0, ww, h); }   // runs down the pitch
  }, { repeat: true, aniso: 8 });
  return _slate;
}
