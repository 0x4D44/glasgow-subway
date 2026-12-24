// Street dressing for the city chunks around a station entrance (graphics review r0, E9 scored 2: "placeholder dark
// walls, olive ground, no props, no shadows"). The chunks are Blender-built OSM masses (data/city): the 'plain' walls
// (sheds and unclassified buildings) carry a 0..1 UV per wall and no texture, and the terrain is vertex colour only.
// Here, at load: plain walls get world-metric UVs and a rendered facade with windows, lifted out of the dark tint;
// the ground near the entrance gets a paving texture; lamp posts, bins and bollards go round the entrance; and the
// sun casts shadows from the buildings nearest the camera.
import { mulberry32 } from './util.js';
import { canvasTex } from './gfx.js';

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
function facadeTex(THREE, rng, blank = false) {   /* blank: the stone and string courses alone, for the walls that carry built windows (facadeTrim) */
  // 2 bays x 2 storeys of a Glasgow ashlar sandstone tenement front (6.8 m square): coursed blocks, a string course,
  // moulded architraves, deep reveals and sash windows that reflect the sky, each with its own blind or curtains.
  return canvasTex(THREE, 512, 512, (g, w, h) => {
    g.fillStyle = '#a3927a'; g.fillRect(0, 0, w, h);   /* (the mortar: at the stone's own tone the joints vanished and the courses read as planks - blind review r236) */
    const course = 512 / 20;                                     // ~0.34 m courses
    for (let r = 0; r < 20; r++) for (const [x, bw] of ashlarRow(r, w)) {   // blocks: each its own tone, joints offset course to course
      const v = rng() * 26 - 13; g.fillStyle = `rgb(${205 + v | 0},${191 + v | 0},${168 + v * 0.8 | 0})`; g.fillRect(x + 1, r * course + 1, bw - 2, course - 2);
      g.fillStyle = 'rgba(255,250,236,0.10)'; g.fillRect(x + 1, r * course + 1, bw - 2, 1); g.fillStyle = 'rgba(60,48,34,0.10)'; g.fillRect(x + 1, r * course + course - 2, bw - 2, 1);   /* (each block's arris: lit along the top, shaded along the foot) */
    }
    for (let i = 0; i < 9000; i++) { const v = 120 + rng() * 110 | 0; g.fillStyle = `rgba(${v},${v - 10},${v - 24},0.12)`; g.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 2); }
    for (let i = 0; i < 14; i++) {                               // soot and weathering streaks running down from ledges
      const x = rng() * w, y = rng() * h * 0.6, ww = 6 + rng() * 24, hh = 60 + rng() * 160; const gr = g.createLinearGradient(0, y, 0, y + hh);
      gr.addColorStop(0, 'rgba(60,50,40,0.16)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(x, y, ww, hh);
    }
    const kinds = [0, 1, 2, 3].sort(() => rng() - 0.5);
    for (let fy = 0; fy < 2; fy++) {
      const y0 = fy * 256; if (blank) break;   /* (the built walls' string courses are built too, at each wall's own storeys) */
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
    sh.uniforms.uPvO = { value: new Float32Array(UV_O ? [UV_O.x, UV_O.z] : [0, 0]) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPW; uniform vec2 uPvO;
float pH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float pN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pH(i), pH(i + vec2(1, 0)), f.x), mix(pH(i + vec2(0, 1)), pH(i + vec2(1, 1)), f.x), f.y); }
float pDamp;`)
      .replace('#include <map_fragment>', `diffuseColor *= texture2D(map, (vPW.xz - uPvO) / ${PAVE_M.toFixed(3)});   /* (by world position, as the tones below: by each mesh's own UVs one of them lay half a course out, tones cut across its flags and ended in a hard diagonal - blind A/B reviews s3, both) */
{ vec2 q = vPW.xz / ${(PAVE_M / 4).toFixed(3)}; q.x += 0.5 * mod(floor(q.y) + 1.0, 2.0); vec2 cell = floor(q);   /* (the texture's top row is its last in v: offset on the other rows, every tone ran over two half flags) */
  float ft = pH(cell + 7.3), n = pN(vPW.xz * 0.18) * 0.6 + pN(vPW.xz * 0.9) * 0.4;
  pDamp = smoothstep(0.5, 0.7, pN(vPW.xz * 0.16 + 3.7)) * (0.6 + 0.4 * pN(vPW.xz * 1.7));
  float g = (0.8 + 0.34 * ft) * mix(0.72, 1.15, n) * (1.0 - 0.45 * pDamp);
  diffuseColor.rgb *= g * mix(vec3(1.0), vec3(1.03, 1.0, 0.94), ft); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1.0, 0.4, pDamp);');
  };
  mt.customProgramCacheKey = () => 'pavingWear3'; mt.needsUpdate = true;
}

/* the carriageway, on top of tarmacTex's 4 m tile: "a large untextured asphalt plane" (blind reviews r149, both). In world space, so it never repeats: utility-trench
   and pothole repairs - squared patches of darker, newer tarmac with a pale sealed edge - big tonal blotches of old resurfacing, and oil drips */
function roadWear(mt) {
  if (!mt || mt.userData.roadWear) return; mt.userData.roadWear = true;
  mt.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRW;
float rH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float rN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 p = vRW.xz; float g = mix(0.93, 1.06, rN(p * 0.07)) * mix(0.93, 1.06, rN(p * 0.6 + 4.1));
  vec2 c = floor(p / 3.5), f = p / 3.5 - c; float h = rH(c + 2.7);
  if (h > 0.62) { vec2 lo = vec2(rH(c + 5.1), rH(c + 8.3)) * 0.35, hi = lo + 0.3 + vec2(rH(c + 1.9), rH(c + 6.6)) * 0.35;
    vec2 d = min(f - lo, hi - f); float inside = step(0.0, min(d.x, d.y)), edge = inside * (1.0 - smoothstep(0.004, 0.012, min(d.x, d.y)));
    g *= mix(1.0, 0.8 + 0.08 * rH(c + 3.3), inside); g = mix(g, 1.12, edge * 0.5); }
  diffuseColor.rgb *= g * vec3(1.05, 1.0, 0.92); }   /* (the sky's blue lay on it: "slate") */   /* (no oil stains: soft and metres long, they read as "big dark blotches with nothing casting them" - blind reviews r150, r151, and still as stray shadows at r267) */`);
  };
  mt.customProgramCacheKey = () => 'roadWear5'; mt.needsUpdate = true;
}

/* road paint, worn: scuffed through to the tarmac in patches and pitted all over, where it was flat clean white (blind A/B reviews s3: "unworn white paint") */
function paintWear(mt) {
  mt.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRW;
float rH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float rN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ /* flaked and scuffed: chips a centimetre or three across with the tarmac's own grey in them, thicker in patches where the wheels run. (Broad soft grey patches read as "leaf shade that darkens
     only the white paint, never the asphalt beside it" - blind reviews r267, both) */
  vec2 p = vRW.xz; float far = smoothstep(3.0, 14.0, length(vViewPosition)), worn = mix(0.05, 0.3, smoothstep(0.4, 0.8, rN(p * 0.8 + 3.7))), chip = rN(p * 38.0) * 0.55 + rN(p * 91.0 + 5.0) * 0.45, th = 0.24 + 0.62 * worn;
  float px = length(fwidth(p)) * 38.0, ed = 0.03 + 0.22 * clamp(px, 0.0, 1.0); far = max(far, smoothstep(0.5, 1.6, px));   /* (each chip's edge as soft as a pixel is wide, and the lot gone to its mean before they fall under one: hard, they speckled the far bars) */
  float m = mix(1.0 - smoothstep(th - ed, th + ed, chip), worn, far);
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.88 + 0.12 * rN(p * 7.0)), vec3(0.105, 0.107, 0.114), m * 0.85); }`);
  };
  mt.customProgramCacheKey = () => 'paintWear3'; return mt;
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
function facadeNormals(THREE, blank = false) {
  if (typeof document === 'undefined') return null;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const H = (v) => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})`; };
  g.fillStyle = H(blank ? 0.94 : 0.5); g.fillRect(0, 0, N, N);   /* (blank: the stone's face near the wall plane, its joints 3 - 4 cm deep, not half a metre in) */
  const course = N / 20; g.fillStyle = H(blank ? 0.88 : 0.38); for (let r = 0; r < 20; r++) { g.fillRect(0, r * course, N, 2); for (const [x] of ashlarRow(r, N)) g.fillRect(x - 1, r * course, 2, course); }   /* (perpends too: grooves along the courses alone modelled planks - blind review r236) */
  for (let fy = 0; fy < 2; fy++) {
    const y0 = fy * 256; if (blank) break;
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
  const src = g.getImageData(0, 0, N, N).data, out = g.createImageData(N, N), o = out.data, K = blank ? 10 : 6;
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
function facadeParallax(THREE, mat, height, ground = null, blank = null) {   /* blank { map, normal }: what the walls marked aDress wear (facadeTrim builds their windows; the painted ones slid out from behind those by parallax, a second grey window beside every real one) */
  if (!height) return;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.mapB = { value: blank.map }; sh.uniforms.normB = { value: blank.normal }; sh.uniforms.pomHeightB = { value: blank.normal.userData.height };
    sh.uniforms.pomHeight = { value: height }; sh.uniforms.pomDepth = { value: POM_DEPTH };
    /* the walls met the ground in a clean seam, lit as brightly at the pavement as at the eaves (graphics review r87: "no ambient
       occlusion where buildings meet the ground"): darken the bottom 1.2 m, near the entrance where the ground is the square's level */
    sh.uniforms.uGround = { value: new THREE.Vector3(ground ? ground.x : 0, ground && ground.y != null ? ground.y : -1e4, ground ? ground.z : 0) };
    sh.vertexShader = 'attribute float aDress; varying float vDress; varying vec3 vFacW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvDress = aDress; vFacW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float gh = vFacW.y - uGround.y, gr = length(vFacW.xz - uGround.xz), gk = 1.0 - smoothstep(55.0, 75.0, gr);
        float occ = mix(0.55, 1.0, smoothstep(-0.25, 1.2, gh)); reflectedLight.indirectDiffuse *= mix(1.0, occ, gk); reflectedLight.directDiffuse *= mix(1.0, mix(0.8, 1.0, smoothstep(-0.25, 0.7, gh)), gk); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D pomHeight; uniform float pomDepth; uniform vec3 uGround; varying vec3 vFacW; varying float vDress; uniform sampler2D mapB; uniform sampler2D normB; uniform sampler2D pomHeightB;\nfloat facH(vec2 u) { return vDress > 0.5 ? texture2D(pomHeightB, u).r : texture2D(pomHeight, u).r; }\n' +
        'float fgH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
        'float fgN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fgH(i), fgH(i + vec3(1,0,0)), f.x), mix(fgH(i + vec3(0,1,0)), fgH(i + vec3(1,1,0)), f.x), f.y), mix(mix(fgH(i + vec3(0,0,1)), fgH(i + vec3(1,0,1)), f.x), mix(fgH(i + vec3(0,1,1)), fgH(i + vec3(1,1,1)), f.x), f.y), f.z); }')
      .replace('#include <map_fragment>', `
      vec2 pomUv = vMapUv; vec3 pomV = vec3(0.0, 0.0, 1.0); vec3 roomE = vec3(0.0); float roomK = 0.0;
      {
        vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
        vec3 Ng = normalize(cross(dp1, dp2));
        vec3 d2p = cross(dp2, Ng), d1p = cross(Ng, dp1);
        vec3 T = d2p * du1.x + d1p * du2.x, B = d2p * du1.y + d1p * du2.y; float m2 = max(dot(T, T), dot(B, B));
        if (m2 > 1e-14) {
          float im = inversesqrt(m2); vec3 V = normalize(vViewPosition);
          vec3 vt = vec3(dot(V, T * im), dot(V, B * im), dot(V, Ng)); pomV = vt;
          if (vt.z > 0.05) {
            vec2 dir = -vt.xy / max(vt.z, 0.25) * pomDepth; const int L = 14; float stepD = 1.0 / float(L), d = 0.0;
            vec2 uv = vMapUv, duv = dir * stepD; float h = 1.0 - facH(uv), prevH = h; vec2 prevUv = uv;
            for (int i = 0; i < L; i++) { if (d >= h) break; prevUv = uv; prevH = h; uv += duv; d += stepD; h = 1.0 - facH(uv); }
            float a = h - d, b = prevH - (d - stepD); float w = a / (a - b + 1e-5); pomUv = mix(uv, prevUv, clamp(w, 0.0, 1.0));
          }
        }
      }
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = vDress > 0.5 ? texture2D(mapB, pomUv) : texture2D(map, pomUv);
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
          diffuseColor.rgb = mix(diffuseColor.rgb, col, 1.0 - roomK); }
      #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance += roomE * roomK;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)/g, '(vDress > 0.5 ? texture2D(normB, pomUv) : texture2D(normalMap, pomUv))').replace(/vNormalMapUv/g, 'pomUv'));
  };
  mat.customProgramCacheKey = () => 'facadePOM5';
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
  float bare = smoothstep(0.66, 0.8, gN(p * 0.31 + 21.0) * 0.7 + gN(p * 2.3) * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.125, 0.075) * (0.8 + 0.4 * gN(p * 6.0)), bare * 0.75);
  vec2 c = floor(p / 0.16), o = fract(p / 0.16) - 0.5 - 0.6 * (vec2(gH(c), gH(c + 31.7)) - 0.5); float k = gH(c + 5.3), on = smoothstep(0.35, 0.6, gN(p * 0.23 + 40.0)) * (1.0 - far);
  if (k > 0.86 && length(o) < 0.1) diffuseColor.rgb = mix(diffuseColor.rgb, k > 0.93 ? vec3(0.82, 0.82, 0.76) : vec3(0.4, 0.22, 0.06), on); }`); };
  mt.customProgramCacheKey = () => 'grassWear1';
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
let UV_O = null;
export function setGroundOrigin(x, z) { UV_O = { x: Math.round(x / 72) * 72, z: Math.round(z / 72) * 72 }; }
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

export function dressCity(THREE, group, centre, seed) {
  setGroundOrigin(centre.x, centre.z);
  const rng = mulberry32(seed);
  const facade = facadeTex(THREE, rng), facadeN = facadeNormals(THREE), blank = { map: facadeTex(THREE, mulberry32(seed + 977), true), normal: facadeNormals(THREE, true) }, tarmac = tarmacTex(THREE, rng);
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
        let nm = plainMats.get(mt); if (!nm) { nm = new THREE.MeshStandardMaterial({ name: stone ? 'mat_wall_stone_dressed' : 'mat_wall_plain_dressed', map: facade, normalMap: facadeN, normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });   /* (pushed back behind the glass and trim built 2 - 3 cm proud of it: a strip of its masonry won the depth test inside a shop window 25 m off - blind reviews r267) */ facadeParallax(THREE, nm, facadeN && facadeN.userData.height, centre, blank); plainMats.set(mt, nm); }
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
    const cardM = new THREE.MeshStandardMaterial({ name: 'mat_leaf_cards', map: lv, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75, color: 0xd2d6c0, vertexColors: true, emissive: 0x8c9a4e, emissiveMap: lv, emissiveIntensity: 0.07 });   /* (the faint glow: light coming through the leaves) */
    const barkT = canvasTex(THREE, 256, 512, (g, w, h) => { const r = mulberry32(31); g.fillStyle = '#77705f'; g.fillRect(0, 0, w, h);   /* a London plane's bark: olive-grey plates flaked off to cream, over fine vertical fissures */
      for (let k = 0; k < 90; k++) { const x = r() * w, y = r() * h, q = r(), c = q < 0.4 ? '#8f8972' : q < 0.65 ? '#a9a184' : q < 0.85 ? '#5e5a4b' : '#6a6b52'; g.fillStyle = c; g.globalAlpha = 0.75; g.beginPath(); for (let a = 0; a < 8; a++) { const t = a / 8 * 6.283, R = (8 + r() * 20); g.lineTo(x + Math.cos(t) * R * 0.7, y + Math.sin(t) * R * 1.5); } g.closePath(); g.fill(); }
      g.globalAlpha = 1; for (let k = 0; k < 420; k++) { const x = r() * w, y = r() * h; g.strokeStyle = r() < 0.6 ? 'rgba(40,34,26,0.35)' : 'rgba(190,182,156,0.22)'; g.lineWidth = 0.8 + r() * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 14 + r() * 50); g.stroke(); } }, { repeat: true, aniso: 4 });
    const bark = new THREE.MeshStandardMaterial({ name: 'mat_bark', map: barkT, bumpMap: barkT, bumpScale: 1.5, roughness: 0.95 });
  return { cardM, bark };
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
          ring.push(Array.from({ length: S + 1 }, (_, k) => { const t = k / S * 6.28319, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(a, Math.sin(t)); return [p.clone().addScaledVector(n, rad[i] * (i === 0 && S > 8 ? 1 + 0.16 * Math.cos(5 * t + H * 9) : 1)), n, k / S, len / 1.6]; })); });
        for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < S; k++) for (const q of [ring[i][k], ring[i][k + 1], ring[i + 1][k + 1], ring[i][k], ring[i + 1][k + 1], ring[i + 1][k]]) { P.push(q[0].x, q[0].y, q[0].z); N.push(q[1].x, q[1].y, q[1].z); U.push(q[2] * Math.max(1, Math.round(rad[0] * 8)), q[3]); } };
      const lean = v3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3), axis = (y) => v3(lean.x * Math.sin(y / H * 3), y, lean.z * Math.sin(y / H * 2.4));
      tube([0, 0.18, 0.5, 1.3, h0, h0 + 1.2, h0 + 2.6, H - 0.7].map(axis), [0.33, 0.23, 0.185, 0.165, 0.15, 0.115, 0.075, 0.02], 12); tips.push(axis(H - 0.6), axis(H - 1.1));
      const nB = 15; for (let b = 0; b < nB; b++) { const f = b / (nB - 1), y = h0 + 0.05 + f * (H - h0 - 1.5), a = b * 2.39996 + r() * 0.5, rise = 0.5 + 0.5 * f + r() * 0.2, p0 = axis(y); let L = 0.6;
        const out = v3(Math.cos(a), 0, Math.sin(a)); for (let k = 0; k < 30 && L < env(p0.y + L * rise * 0.75) * 0.9; k++) L += 0.1;
        const at = (t) => p0.clone().addScaledVector(out, L * t).addScaledVector(Y, L * rise * (0.35 * t + 0.4 * t * t)), r0 = 0.03 + 0.022 * L * (1 - 0.3 * f);
        tube([0, 0.33, 0.66, 1].map(at), [r0, r0 * 0.75, r0 * 0.5, r0 * 0.2], 7); tips.push(at(1), at(0.82), at(0.6));
        for (let k = 0; k < 6; k++) { const t = 0.32 + 0.12 * k + r() * 0.06, q = at(Math.min(1, t)), sd = k % 2 ? 1 : -1, aa = a + sd * (0.7 + r() * 0.6), l = (0.55 + r() * 0.5) * (1.15 - 0.5 * t) * Math.min(1.3, L * 0.7), e = q.clone().add(v3(Math.cos(aa) * l, (r() - 0.25) * l * 0.8, Math.sin(aa) * l)), m = q.clone().lerp(e, 0.55).addScaledVector(Y, 0.05);
          tube([q, m, e], [r0 * 0.4, r0 * 0.26, 0.006], 5); tips.push(e, m); } }
      { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); out0 = g; }
      { const CP = [], CN = [], CU = [], CC = [], d = v3(), n = v3(), t1 = v3(), t2 = v3(), c = v3();
        for (const tp of tips) for (let k = 0; k < 6; k++) { c.set(r() - 0.5, r() - 0.55, r() - 0.5).multiplyScalar(0.62).add(tp); d.subVectors(c, cen); const e = Math.max(0.3, env(c.y)), dep = Math.min(1.1, Math.hypot(d.x, d.z) / e), hi = Math.max(0, Math.min(1, (c.y - h0) / (H - h0)));
          const sz = 0.27 + r() * 0.16, lit = (0.34 + 0.66 * Math.max(dep * dep, Math.max(0, hi - 0.55) * 1.9)) * (0.72 + 0.4 * hi) * (0.88 + r() * 0.24), hj = (r() - 0.5) * 0.22; d.normalize();
          n.set(r() - 0.5, r() * 0.9 + 0.1, r() - 0.5).addScaledVector(d, 0.45).normalize(); t1.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); t2.crossVectors(n, t1).multiplyScalar(sz); t1.multiplyScalar(sz);
          const sn = d.clone().multiplyScalar(0.8).addScaledVector(Y, 0.3).addScaledVector(n, 0.45).normalize(), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
          for (const i of [0, 1, 2, 0, 2, 3]) { const [a_, b_] = q[i], dr = -0.12 * sz * (a_ * a_ + b_ * b_); CP.push(c.x + t1.x * a_ + t2.x * b_, c.y + t1.y * a_ + t2.y * b_ + dr, c.z + t1.z * a_ + t2.z * b_); CN.push(sn.x, sn.y, sn.z); CU.push(a_ * 0.5 + 0.5, b_ * 0.5 + 0.5); CC.push(lit * (1 + hj), lit, lit * (1 - hj)); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(CP, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(CN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(CU, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3));
        out1 = g; }
  return { wood: out0, leaves: out1, H, R: RM };
}

/* the city model's park trees (green_tree_*) were 30-triangle cones and balls in the grass material: "low-poly green blobs" in every street shot
   that looks past the square (blind reviews r145, r146). Each one is swapped, at its own size and place, for a trunk, a dark crown core and a
   shell of leaf cards in the street trees' sprig texture, shaded top-lit; all of them merged into three meshes. Broadleaves within PARK_GROWN m are the street's own
   grown trees, three of them instanced at each one's size and turned about: as cored shells they stood in the squares as balls on posts (blind reviews r265, r266) */
const PARK_GROWN = 150;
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
    if (near && !/conifer/.test(m.name) && Math.hypot(cx - near.x, cz - near.z) < PARK_GROWN) { grown.push([cx, y0, cz, H, R]); continue; }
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
  mk(P, N, new THREE.MeshStandardMaterial({ name: 'mat_leaf_cards', map: leafCardTex(THREE), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, color: 0xc8ccb8, vertexColors: true }),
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
function shopInteriorMat(THREE) {
  return new THREE.ShaderMaterial({ name: 'mat_shop_glass', side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aRoom; attribute vec4 aFrame; attribute float aSeed; attribute vec3 aStone;
      varying vec4 vRoom; varying vec3 vView; varying vec3 vT; varying vec3 vN; flat varying float vSeed; varying vec3 vStone;
      void main() { vRoom = aRoom; vSeed = aSeed; vStone = aStone; vec4 wp = modelMatrix * vec4(position, 1.0);
        vT = normalize(mat3(modelMatrix) * vec3(aFrame.x, 0.0, aFrame.y)); vN = normalize(mat3(modelMatrix) * vec3(aFrame.z, 0.0, aFrame.w));
        vView = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    /* (the seed is flat: interpolated over the pane it drifted in its last bits, and the hash blew those up into noise, so every room's curtains, paper and goods
         came out as jagged vertical stripes of a dozen rooms at once - blind reviews r250, r255: "generic window interiors", "flat cards") */
    fragmentShader: `varying vec4 vRoom; varying vec3 vView; varying vec3 vT; varying vec3 vN; flat varying float vSeed; varying vec3 vStone;
      float h1(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        vec3 V = normalize(vView); vec3 d = vec3(dot(V, vT), V.y, dot(V, vN));   /* local: x along the wall, y up, z out of it (into the room is -z) */
        float W = vRoom.z, H = vRoom.w, D = 3.0; vec2 p = vRoom.xy;
        d.z = min(d.z, -0.05);
        /* a tenement window's reveal: the pane spans the architrave's opening at its face, and the ray first crosses a stone recess REVEAL.depth deep -
           jambs, sill and soffit, darkening inwards - to the sash frame and glass at its back. The sashes were boxes 3 cm proud of the wall over a
           pane 1 cm proud, and the windows read as "painted textures with no depth" (blind reviews r180, both) */
        if (vSeed < 0.0) {
          float RD = ${REVEAL.depth.toFixed(3)}, FW = ${REVEAL.frame.toFixed(3)}, tR = -RD / d.z; vec2 h = p + d.xy * tR; vec3 rv = vec3(-1.0);
          if (h.x < 0.0 || h.x > W || h.y < 0.0 || h.y > H) {
            float tx_ = d.x < -1e-4 ? -p.x / d.x : (d.x > 1e-4 ? (W - p.x) / d.x : 1e9), ty_ = d.y < -1e-4 ? -p.y / d.y : (d.y > 1e-4 ? (H - p.y) / d.y : 1e9);
            float z = clamp(-d.z * min(tx_, ty_) / RD, 0.0, 1.0), sh = tx_ < ty_ ? ${REVEAL.jamb.toFixed(3)} : (d.y < 0.0 ? ${REVEAL.sill.toFixed(3)} : ${REVEAL.soffit.toFixed(3)});
            rv = pow(vStone, vec3(1.0 / 2.2)) * sh * mix(1.0, ${REVEAL.ao.toFixed(3)}, z);
          } else {
            float e = min(min(h.x, W - h.x), min(h.y, H - h.y)), ao = mix(${REVEAL.ao.toFixed(3)}, 1.0, smoothstep(0.0, 0.18, e));
            if (e < FW || abs(h.y - H * 0.5) < 0.05 || abs(h.x - W * 0.5) < 0.025) rv = vec3(0.8, 0.79, 0.75) * (e < 0.02 ? 0.6 : 0.82) * ao;
            else { p = h - vec2(FW); W -= 2.0 * FW; H -= 2.0 * FW; }
          }
          if (rv.x >= 0.0) { gl_FragColor = vec4(pow(rv, vec3(2.2)), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return; }
        }
        float shop = step(0.0, vSeed), wide = 5.0 * shop;   /* (a shop runs on past its window: a room as wide as the pane showed nothing at a slant but its own blank side wall, a grey gradient in every window - blind A/B reviews s3, both) */
        D = mix(D, 2.6, shop); float tb = -D / d.z, ts = ((d.x > 0.0 ? W + wide : -wide) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), tf = ((d.y > 0.0 ? H + 0.35 : -0.5) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
        ts = ts < 0.0 ? 1e9 : ts; tf = tf < 0.0 ? 1e9 : tf;
        float t = min(tb, min(ts, tf)); vec3 q = vec3(p, 0.0) + d * t; float dep = -q.z / D;
        float s1 = h1(vSeed), s2 = h1(vSeed + 3.1), s3 = h1(vSeed + 7.7);
        vec3 wall = mix(vec3(0.78, 0.72, 0.6), vec3(0.62, 0.7, 0.72), s1) * (0.85 + 0.2 * s2);
        vec3 c;
        if (vSeed < 0.0) {   /* a tenement flat: papered walls, a framed picture, carpet, a sofa, curtains and nets on the glass; lamp-lit or dim */
          float lit = step(0.62, h1(vSeed + 11.0)), sx = q.x / 0.09 + q.z / 0.09;
          vec3 paper = mix(vec3(0.72, 0.64, 0.5), vec3(0.55, 0.62, 0.6), s1) * (0.92 + 0.08 * step(0.5, fract(sx)));
          if (t == tb) { c = paper; vec2 pc = vec2(W * (0.3 + 0.3 * s3), 1.25); vec2 dd = abs(q.xy - pc);
            if (dd.x < 0.32 && dd.y < 0.24) c = (dd.x < 0.27 && dd.y < 0.19) ? mix(vec3(0.3, 0.38, 0.3), vec3(0.6, 0.5, 0.36), fract(q.y * 3.0 + s2)) : vec3(0.32, 0.22, 0.1); }
          else if (t == ts) c = paper * 0.82;
          else if (d.y < 0.0) c = mix(vec3(0.36, 0.16, 0.14), vec3(0.22, 0.24, 0.32), s2) * (0.9 + 0.1 * h1(floor(q.x * 8.0) + floor(q.z * 8.0) * 7.0));
          else { c = vec3(0.86, 0.84, 0.78); vec2 lp = vec2(q.x - W * 0.5, q.z + 1.5); if (lit > 0.5 && dot(lp, lp) < 0.04) c = vec3(2.0, 1.7, 1.2); }
          float tc = (-(1.2 + 0.8 * s2)) / d.z; vec3 qc = vec3(p, 0.0) + d * tc;
          if (tc < t && qc.y < 0.15 && qc.x > W * 0.1 && qc.x < W * 0.9) { c = mix(vec3(0.42, 0.2, 0.16), vec3(0.3, 0.34, 0.26), s3) * (qc.y > 0.05 ? 1.1 : 0.75); dep = (1.2 + 0.8 * s2) / D; }
          c *= mix(1.0, 0.5, dep) * (lit > 0.5 ? vec3(1.25, 1.0, 0.72) : vec3(0.42, 0.44, 0.48));
          float cw = W * (0.12 + 0.12 * s2);
          if (p.x < cw || p.x > W - cw) { float e = p.x < cw ? p.x / cw : (W - p.x) / cw; c = mix(vec3(0.42, 0.2, 0.18), vec3(0.5, 0.46, 0.34), h1(vSeed + 5.0)) * (0.68 + 0.1 * sin(p.x * 38.0) + 0.12 * e) * (lit > 0.5 ? 0.95 : 0.6); }
          else if (h1(vSeed + 9.0) > 0.45 && p.y < H * 0.55) c = mix(c, vec3(0.86, 0.86, 0.82) * (0.9 + 0.1 * sin(p.x * 140.0)), 0.62);
          float fr = 0.12 + 0.55 * pow(1.0 - clamp(-d.z, 0.0, 1.0), 3.0);
          vec3 refl = mix(vec3(0.3, 0.28, 0.26), vec3(0.62, 0.68, 0.74), clamp(V.y * 2.5 + 0.5, 0.0, 1.0));
          gl_FragColor = vec4(pow(mix(c * 0.8, refl, fr), vec3(2.2)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        if (t == tb) {   /* the back wall: shelving */
          float sy = (q.y + 0.5) / 0.42, row = floor(sy), fy = fract(sy);
          float sx = q.x / (0.16 + 0.1 * s3) + row * 3.3, fx = fract(sx), it = h1(floor(sx) * 1.7 + row * 9.1 + vSeed);
          vec3 goods = mix(vec3(0.5, 0.46, 0.4), vec3(0.35 + 0.6 * h1(it * 11.0), 0.3 + 0.55 * h1(it * 23.0), 0.25 + 0.5 * h1(it * 37.0)), 0.55);   /* (muted: packaging in a shop's own light, not swatches) */
          c = wall;
          /* three kinds of shop, not one (blind reviews r115, r116: "every shopfront shows the same bookshelf"): shelving, a cafe's menu board over a lit
             counter, or a clothes shop's rails of hanging garments */
          float kind = floor(vSeed / 100.0);
          if (kind < 0.5) { if (q.y > -0.2 && q.y < H - 0.1) { c = fy < 0.08 ? vec3(0.25, 0.2, 0.16) : (fy < 0.75 && fx > 0.1 && fx < 0.9 && it > 0.25 ? goods : wall * 0.55); } }
          else if (kind < 1.5) { c = mix(vec3(0.55, 0.3, 0.2), vec3(0.24, 0.3, 0.28), s3) * (0.9 + 0.1 * step(0.5, fract(q.x / 0.15)));
            vec2 mb = abs(q.xy - vec2(W * 0.5, H * 0.62)); if (mb.x < W * 0.32 && mb.y < 0.34) { c = vec3(0.1, 0.11, 0.1); if (mb.x < W * 0.3 && mb.y < 0.3 && fract(q.y / 0.1) < 0.35 && fract(q.x / 0.5) < 0.7) c = vec3(0.85, 0.82, 0.72); } }
          /* and each trade its own stock: "HARDWARE, OFF SALES and others share one bookshelf window" (blind reviews r137). Seen small, a row of narrow things melts to its mean colour (fw) */
          else if (kind > 3.5) {
            float pit = kind < 4.5 ? 0.34 : kind < 5.5 ? 0.37 : kind < 6.5 ? 0.27 : kind < 7.5 ? 0.3 : 0.4, cw = kind < 4.5 ? 0.05 : kind < 5.5 ? 0.095 : kind < 6.5 ? 0.21 : kind < 7.5 ? 0.12 : 0.25;
            float ry = (q.y + 0.5) / pit, rw = floor(ry), y = fract(ry), gx = q.x / cw + rw * 3.37, id = floor(gx), u = fract(gx) - 0.5, k1 = h1(id * 1.7 + rw * 9.1 + vSeed), k2 = h1(id * 5.3 + rw * 2.9 + vSeed), fw = smoothstep(0.35, 0.9, fwidth(gx)); vec3 bk = vec3(0.2, 0.15, 0.11), g = bk, mean = bk;
            if (kind < 4.5) { vec3 sp = k2 < 0.25 ? vec3(0.36, 0.12, 0.1) : k2 < 0.45 ? vec3(0.13, 0.19, 0.3) : k2 < 0.65 ? vec3(0.15, 0.26, 0.17) : k2 < 0.85 ? vec3(0.52, 0.42, 0.28) : vec3(0.72, 0.68, 0.58); mean = vec3(0.27, 0.22, 0.18); if (abs(u) < 0.45 && y < 0.6 + 0.26 * k1 && k1 > 0.06) g = sp * (0.8 + 0.4 * (0.5 - abs(u))) * (abs(y - 0.45) < 0.03 ? 1.5 : 1.0); }
            else if (kind < 5.5) { vec3 bt = k2 < 0.4 ? vec3(0.1, 0.24, 0.12) : k2 < 0.7 ? vec3(0.42, 0.22, 0.07) : k2 < 0.85 ? vec3(0.6, 0.64, 0.6) : vec3(0.3, 0.08, 0.09); bk = vec3(0.36, 0.3, 0.22); g = bk; mean = vec3(0.29, 0.24, 0.17); float hw = y < 0.5 ? 0.36 : mix(0.36, 0.11, smoothstep(0.5, 0.64, y)); if (y < 0.88 && abs(u) < hw) g = (y > 0.16 && y < 0.4 && k1 > 0.15 ? vec3(0.8, 0.76, 0.64) : bt) * (abs(u + 0.12) < 0.05 ? 1.5 : 0.95); }
            else if (kind < 6.5) { if (q.y < 0.72) { vec3 tn = k2 < 0.3 ? vec3(0.75, 0.73, 0.68) : k2 < 0.55 ? vec3(0.62, 0.16, 0.12) : k2 < 0.8 ? vec3(0.16, 0.32, 0.5) : vec3(0.72, 0.56, 0.16); mean = vec3(0.4, 0.33, 0.28); if (abs(u) < 0.42 && y < 0.84) g = (y > 0.18 && y < 0.62 ? tn : vec3(0.58, 0.59, 0.61)) * (0.65 + 0.5 * sqrt(max(0.0, 1.0 - u * u * 5.2))); }
              else { bk = vec3(0.6, 0.5, 0.36) * (length(fract(q.xy / 0.05) - 0.5) < 0.14 ? 0.7 : 1.0); float ty = fract((q.y - 0.72) / 0.5), tu = (fract(q.x / 0.17) - 0.5) * 0.17, ti = h1(floor(q.x / 0.17) * 3.1 + floor((q.y - 0.72) / 0.5) * 7.7 + vSeed); g = bk; mean = vec3(0.5, 0.43, 0.33); float hy = ty * 0.5; vec3 steel = vec3(0.62, 0.64, 0.67), hand = ti < 0.5 ? vec3(0.55, 0.13, 0.1) : vec3(0.5, 0.33, 0.16);
                if (ti < 0.35) { if (abs(tu) < 0.011 && hy > 0.08 && hy < 0.34) g = hand; if (abs(tu) < 0.05 && hy > 0.33 && hy < 0.37) g = steel; } else if (ti < 0.6) { if (abs(tu) < 0.014 + 0.16 * max(0.0, hy - 0.2) && hy > 0.08 && hy < 0.38) g = hy < 0.17 ? hand : steel; } else if (ti < 0.85) { if (abs(tu) < 0.009 && hy > 0.1 && hy < 0.36) g = steel; if (length(vec2(tu, hy - 0.36)) < 0.026) g = steel; if (length(vec2(tu, hy - 0.375)) < 0.011) g = bk; } } }
            else if (kind < 7.5) { bk = vec3(0.8, 0.82, 0.8); g = bk; mean = vec3(0.76, 0.79, 0.78); vec3 st = k2 < 0.35 ? vec3(0.16, 0.5, 0.36) : k2 < 0.65 ? vec3(0.2, 0.38, 0.6) : k2 < 0.85 ? vec3(0.75, 0.36, 0.42) : vec3(0.78, 0.6, 0.24); float tp = 0.45 + 0.4 * k1; if (abs(u) < 0.42 && y < tp && k1 > 0.12) g = (y > tp * 0.35 && y < tp * 0.62 ? st : vec3(0.95)) * (0.85 + 0.15 * step(abs(u), 0.36)); vec2 cr = abs(q.xy - vec2(W * 0.5, H * 0.74)); if (max(cr.x, cr.y) < 0.21) { g = vec3(0.92); if (min(cr.x, cr.y) < 0.055 && max(cr.x, cr.y) < 0.165) g = vec3(0.08, 0.55, 0.3); mean = g; } }
            else if (kind < 8.5) { bk = vec3(0.5, 0.58, 0.46); g = mean = bk * (0.9 + 0.1 * step(0.5, fract(q.x / 0.12))); }
            else if (kind < 9.5) { bk = vec3(0.88, 0.88, 0.85) * (0.9 + 0.1 * step(0.05, fract(q.x / 0.15)) * step(0.05, fract(q.y / 0.15))); g = bk; float ci = floor(q.x / 0.34), cu = (fract(q.x / 0.34) - 0.5) * 0.34, l = 0.42 + 0.35 * h1(ci * 4.1 + vSeed), cy = (1.62 - q.y) / l; float hw = 0.1 * sqrt(max(0.0, 1.0 - pow(2.0 * cy - 1.0, 2.0))) * (0.75 + 0.5 * cy); if (h1(ci * 2.3 + vSeed) > 0.2) { if (cy > 0.0 && cy < 1.0 && abs(cu) < hw) g = abs(cu) > hw * 0.72 ? vec3(0.86, 0.74, 0.62) : mix(vec3(0.55, 0.14, 0.12), vec3(0.7, 0.3, 0.26), h1(floor(cy * 5.0) + ci)); else if (abs(cu) < 0.006 && q.y > 1.6 && q.y < 1.75) g = vec3(0.6); } if (abs(q.y - 1.76) < 0.02) g = vec3(0.62, 0.63, 0.66); fw = 0.0; }
            else if (kind < 10.5) { bk = vec3(0.13, 0.15, 0.24); g = mean = bk * (0.85 + 0.3 * step(0.06, fract(q.x / 0.9))); float cy = abs(q.y - 1.0); if (cy < 0.28 && fract(q.x / 0.9) > 0.14 && fract(q.x / 0.9) < 0.92) g = vec3(0.85, 0.76, 0.55) * (cy > 0.26 ? 0.5 : 1.0 - 0.35 * step(0.9, h1(floor(q.x / 0.05) + floor(q.y / 0.05) * 31.0))); fw = 0.0; }
            else { bk = vec3(0.4, 0.26, 0.15); g = bk; mean = vec3(0.5, 0.33, 0.18); float lh = 0.34 + 0.16 * k1; float e = u * u / 0.19 + (y - lh * 0.5) * (y - lh * 0.5) / (lh * lh * 0.26); if (e < 1.0 && k1 > 0.12) g = mix(vec3(0.72, 0.46, 0.2), vec3(0.45, 0.24, 0.09), e * 0.8 + 0.2 * k2) * (abs(fract(u * 5.0 + y * 1.6) - 0.5) < 0.09 ? 1.25 : 1.0); }
            if (kind < 7.5 || kind > 10.5) { if (y > 0.92 && !(kind > 5.5 && kind < 6.5 && q.y > 0.72)) g = mean = vec3(0.3, 0.22, 0.15) * (kind > 6.5 && kind < 7.5 ? 2.6 : 1.0); }
            c = q.y < H - 0.05 ? mix(g, mean, fw) : wall; }
          else if (kind > 2.5) {   /* a barber's: white tile over a panelled dado, a framed mirror and a globe lamp to each chair, a shelf of bottles. (One dark band with black blocks under it read as "black rectangles over a blurred strip" - reviews r139, r140) */
            float mu = (fract(q.x / 1.15 + s3) - 0.5) * 1.15; c = q.y > 0.56 ? vec3(0.9, 0.9, 0.86) * (0.93 + 0.07 * step(0.05, fract(q.x / 0.15)) * step(0.05, fract(q.y / 0.15))) : vec3(0.36, 0.16, 0.13) * (0.8 + 0.2 * step(0.05, fract(q.x / 0.42)) * step(q.y, 0.47));
            float bi = h1(floor(q.x / 0.075) * 3.3 + vSeed); if (q.y > 0.62 && q.y < 0.68 + 0.12 * bi && abs(fract(q.x / 0.075) - 0.5) < 0.33 && bi > 0.3 && abs(mu) > 0.12) c = bi < 0.55 ? vec3(0.16, 0.42, 0.5) : bi < 0.75 ? vec3(0.62, 0.34, 0.12) : vec3(0.78, 0.76, 0.7); if (abs(q.y - 0.595) < 0.026) c = vec3(0.8, 0.79, 0.75);
            float mr = max(abs(mu) - 0.33, abs(q.y - 1.3) - 0.42); if (mr < 0.0) c = mr > -0.035 ? vec3(0.4, 0.24, 0.12) : mix(vec3(0.5, 0.55, 0.58), vec3(0.8, 0.83, 0.85), smoothstep(0.9, 1.7, q.y + mu * 0.7)) * (abs(mu * 0.8 + q.y - 1.35) < 0.05 ? 1.12 : 1.0);
            float gl = length(vec2(mu, q.y - 1.86)); if (gl < 0.17) c = mix(c, vec3(1.5, 1.35, 1.05), smoothstep(0.17, 0.07, gl)); }
          else { c = wall * 0.95; if (q.y > 0.35 && q.y < 1.55) { float gx = q.x / 0.07, gi = h1(floor(gx) + vSeed * 3.0), drop = 1.55 - (0.7 + 0.45 * gi);
              if (q.y > drop && fract(gx) > 0.12) c = mix(vec3(0.15, 0.17, 0.22), vec3(0.3 + 0.5 * h1(gi * 7.0), 0.25 + 0.4 * h1(gi * 13.0), 0.25 + 0.45 * h1(gi * 29.0)), 0.7) * (0.75 + 0.25 * fract(gx));
              if (abs(q.y - 1.58) < 0.015) c = vec3(0.7, 0.7, 0.72); } }
        } else if (t == ts) { c = wall * (0.72 + 0.12 * smoothstep(-0.5, H, q.y)); }   /* (shelf lines on the side walls aliased into streaks at a glance down the street) */
        else if (d.y < 0.0) { float tile = step(0.5, fract(q.x / 0.6 + 0.5 * step(0.5, fract(q.z / 0.6)))) ; c = mix(vec3(0.32, 0.27, 0.22), vec3(0.4, 0.36, 0.3), tile * 0.6); }
        else { c = vec3(0.86, 0.85, 0.8); if (abs(q.x - W * 0.5) < 0.12) c = vec3(1.6, 1.55, 1.4); }
        /* the window's own display, on a bed behind the glass: cartons, jars and stands a hand's breadth to two apart, each its own height and colour */
        float trade = floor(vSeed / 100.0);
        if (trade > 1.5 && trade < 2.5) {   /* an outfitter's: dressed forms on stands (it had the grocer's jars) */
          float td = -0.85 / d.z; vec3 qd = vec3(p, 0.0) + d * td; float cx = qd.x / 0.82 + 0.2, id = floor(cx), u = (fract(cx) - 0.5) * 0.82, y = qd.y + 0.05, k1 = h1(id * 5.3 + vSeed), k2 = h1(id * 9.1 + vSeed + 2.0);
          float tt = clamp((y - 0.38) / 0.86, 0.0, 1.0), hw = 0.165 - 0.045 * smoothstep(0.0, 0.42, tt) + 0.075 * smoothstep(0.42, 0.86, tt); hw *= mix(1.0, 0.28, smoothstep(0.9, 0.985, tt));
          float lo = k1 > 0.5 ? -0.1 : 0.38; if (y < 0.38) hw = 0.165 + (0.38 - y) * 0.3;
          bool body = y > lo && y < 1.27 && abs(u) < hw, stand = (abs(u) < 0.014 && y < lo + 0.02 && y > -0.3) || (y > 1.24 && y < 1.3 && abs(u) < 0.05);
          if (body || stand) { vec3 cl = k2 < 0.25 ? vec3(0.16, 0.18, 0.26) : k2 < 0.5 ? vec3(0.42, 0.36, 0.28) : k2 < 0.75 ? vec3(0.36, 0.12, 0.13) : vec3(0.2, 0.28, 0.22);
            float v = (tt - 0.52) * 0.2; if (k1 < 0.5 && tt > 0.52 && abs(u) < v) cl = abs(u) < 0.02 ? vec3(0.4, 0.1, 0.1) : vec3(0.84, 0.83, 0.79); else if (k1 < 0.5 && abs(u) < 0.004) cl *= 0.45; else if (k1 > 0.5 && abs(y - 0.74) < 0.022) cl *= 0.45;
            c = stand && !body ? vec3(0.5, 0.42, 0.3) : cl * (0.62 + 0.5 * sqrt(max(0.0, 1.0 - (u / hw) * (u / hw)))); dep = 0.0; t = td; } }
        if (trade > 7.5 && trade < 8.5) for (int i = 0; i < 2; i++) {   /* a florist's: pails of cut flowers in two banks, each pail one kind */
          float zd = i == 0 ? 1.0 : 0.45, td = -zd / d.z; vec3 qd = vec3(p, 0.0) + d * td; float cx = qd.x / 0.36 + float(i) * 0.43, id = floor(cx), u = (fract(cx) - 0.5) * 0.36, k1 = h1(id * 5.3 + vSeed + float(i) * 13.0), y = qd.y - (i == 0 ? 0.32 : -0.06); float hd = 0.2 + 0.1 * k1; vec2 o = vec2(u, y - 0.18 - hd * 0.7); float rr = length(o / vec2(0.19, hd));
          if (y < 0.18 && y > -0.2 && abs(u) < 0.085 + 0.1 * max(0.0, y)) { c = vec3(0.5, 0.52, 0.54) * (0.6 + 0.5 * sqrt(max(0.0, 1.0 - u * u * 100.0))); dep = 0.0; t = td; }
          else if (y > 0.1 && rr < 0.8 + 0.25 * h1(floor(atan(o.y, o.x) * 5.0) + id)) { vec2 fq = o / 0.05 + vec2(0.5 * mod(floor(o.y / 0.05), 2.0), 0.0), fc = floor(fq), fo = fract(fq) - 0.5; float fk = h1(fc.x * 3.7 + fc.y * 11.3 + id); fo += 0.34 * (vec2(h1(fk * 91.0), h1(fk * 57.0)) - 0.5); vec3 pet = k1 < 0.25 ? vec3(0.85, 0.2, 0.26) : k1 < 0.45 ? vec3(0.92, 0.75, 0.2) : k1 < 0.65 ? vec3(0.9, 0.88, 0.84) : k1 < 0.85 ? vec3(0.78, 0.4, 0.62) : vec3(0.45, 0.34, 0.68); c = length(fo) < 0.3 + 0.2 * h1(fk * 23.0) && fk > 0.3 ? pet * (0.7 + 0.5 * fk) : vec3(0.14, 0.3, 0.12) * (0.7 + 0.6 * fk); dep = 0.0; t = td; } }
        else if (trade > 9.5 && trade < 10.5) {   /* a jeweller's: velvet busts and pads in the window, gold on them */
          float td = -0.32 / d.z; vec3 qd = vec3(p, 0.0) + d * td; float cx = qd.x / 0.27, id = floor(cx), u = (fract(cx) - 0.5) * 0.27, k1 = h1(id * 5.3 + vSeed), top = 0.16 + 0.2 * k1, y = qd.y + 0.02; float hw = 0.085 * (1.0 - 0.55 * smoothstep(0.45, 1.0, y / top));
          if (y < 0.03) { c = vec3(0.2, 0.05, 0.1); dep = 0.0; t = td; } if (y > 0.0 && y < top && abs(u) < hw) { c = (k1 < 0.5 ? vec3(0.16, 0.17, 0.3) : vec3(0.82, 0.78, 0.7)) * (0.75 + 0.35 * (1.0 - abs(u) / hw)); float n = abs(length(vec2(u, y - top * 0.86)) - 0.045); if (n < 0.006 && y < top * 0.86) c = vec3(1.1, 0.85, 0.35); dep = 0.0; t = td; } }
        else for (int i = trade < 1.5 ? 0 : (trade > 4.5 && trade < 7.5) || trade > 10.5 ? 1 : 2; i < 2; i++) { float zd = i == 0 ? 0.75 : 0.35, td = -zd / d.z; vec3 qd = vec3(p, 0.0) + d * td; float cw = i == 0 ? 0.27 : 0.19, cx = qd.x / cw + float(i) * 0.37, id = floor(cx), fx2 = fract(cx), hh = h1(id * 3.7 + vSeed + float(i) * 17.0), top = (i == 0 ? 0.26 : 0.06) + h1(id * 7.9 + vSeed) * (i == 0 ? 0.42 : 0.2), hw = 0.5 - 0.06 - 0.2 * h1(id * 5.1 + vSeed);
          if (hh > 0.34 && qd.y < top && abs(fx2 - 0.5) < hw) { float ii = h1(id * 9.7 + vSeed); float kl = 0.2 + 0.5 * h1(ii * 11.0); vec3 k = mix(vec3(kl), mix(vec3(0.52, 0.2, 0.14), h1(ii * 23.0) < 0.5 ? vec3(0.16, 0.28, 0.36) : vec3(0.6, 0.48, 0.24), h1(ii * 37.0)), 0.6), band = mix(k * 0.6, vec3(0.86, 0.83, 0.75), step(0.5, h1(ii * 5.0)));
            c = mix(k, band, step(0.55, qd.y / top) * step(qd.y / top, 0.78)) * (0.6 + 0.35 * (1.0 - abs(fx2 - 0.5) / hw)); dep = 0.0; t = td; } }
        /* a counter across the room, part way back */
        float tc = (-(1.4 + 0.6 * s2)) / d.z; vec3 qc = vec3(p, 0.0) + d * tc;
        if (trade > 2.5 && trade < 3.5) {   /* the barber's chairs, half way back, and the striped pole in the window */
          float th = -1.3 / d.z; vec3 qd = vec3(p, 0.0) + d * th; float u = (fract(qd.x / 1.15 + s3 + 0.08) - 0.5) * 1.15, y = qd.y, au = abs(u); vec3 ch = vec3(0.7, 0.72, 0.75), ho = vec3(0.56, 0.1, 0.1); float bw = 0.25 - 0.05 * smoothstep(0.7, 0.92, y);
          if (th < t) { bool on = true; vec3 k = ho; if (y > 0.34 && y < 0.92 && au < bw) k = ho * (0.6 + 0.5 * sqrt(max(0.0, 1.0 - u * u / (bw * bw)))) * (abs(au - bw * 0.72) < 0.008 ? 0.6 : 1.0); else if (y > 0.97 && y < 1.11 && au < 0.13) k = ho * (0.6 + 0.5 * sqrt(max(0.0, 1.0 - au * au / 0.017))); else if (y > 0.2 && y < 0.35 && au < 0.3) k = ho * 0.75; else if (y > 0.2 && y < 0.56 && abs(au - 0.325) < 0.032) k = y > 0.5 ? ho * 0.9 : ch; else if (y > -0.44 && y < 0.2 && au < 0.05) k = ch * (0.55 + 0.6 * smoothstep(0.05, 0.0, abs(u + 0.015))); else if (y > -0.5 && y < -0.43 && au < 0.24) k = ch * 0.85; else if (y > 0.91 && y < 0.98 && au < 0.03) k = ch; else on = false;
            if (on) { c = k; dep = 1.3 / D; t = th; } }
          float tp = -0.16 / d.z; vec3 qp = vec3(p, 0.0) + d * tp; float pu = qp.x - (W - 0.24), py = qp.y;
          if (abs(pu) < 0.07 && py > 0.16 && py < 1.3) { float cap = step(py, 0.25) + step(1.21, py); if (cap > 0.5) c = ch * (0.6 + 0.5 * sqrt(max(0.0, 1.0 - pu * pu / 0.005))); else if (abs(pu) < 0.055) { float sp = fract((py + asin(clamp(pu / 0.055, -1.0, 1.0)) * 0.05) / 0.26); c = (sp < 0.25 ? vec3(0.8, 0.12, 0.13) : sp > 0.5 && sp < 0.75 ? vec3(0.13, 0.2, 0.55) : vec3(0.95)) * (0.6 + 0.5 * sqrt(max(0.0, 1.0 - pu * pu / 0.00303))); } if (cap > 0.5 || abs(pu) < 0.055) { dep = 0.0; t = tp; } } }
        else if (tc < t && qc.y < 0.45 && qc.x > W * (0.15 + 0.3 * s3) && qc.x < W * (0.75 + 0.2 * s3)) { c = mix(vec3(0.42, 0.28, 0.18), vec3(0.6, 0.6, 0.62), s1) * (qc.y > 0.4 ? 1.2 : 0.8); dep = (1.4 + 0.6 * s2) / D; }
        c *= mix(1.0, 0.55, dep) * (0.75 + 0.35 * smoothstep(-0.5, H, q.y));
        float fr = 0.1 + 0.6 * pow(1.0 - clamp(-d.z, 0.0, 1.0), 3.0);
        /* the far side of the street in the plate glass: a row of tenements 16 m off with their windows, the sky over them, the paving below */
        vec3 rd = V - 2.0 * dot(V, vN) * vN; float rt = 16.0 / max(dot(rd, vN), 0.08), rx = dot(rd, vT) * rt + p.x + vSeed, ry = V.y * rt + p.y, hb = 9.5 + 3.0 * h1(floor(rx / 13.0) + 3.0);
        vec3 sky = mix(vec3(0.8, 0.84, 0.87), vec3(0.5, 0.63, 0.78), clamp((ry - hb) / 26.0, 0.0, 1.0)), wallc = mix(vec3(0.5, 0.42, 0.32), vec3(0.46, 0.27, 0.2), step(0.55, h1(floor(rx / 13.0)))), refl;
        vec2 wn = abs(vec2(fract(rx / 3.4), fract(ry / 3.4)) - vec2(0.5, 0.52)); wallc *= wn.x < 0.23 && wn.y < 0.29 ? 0.42 : 1.0; refl = ry > hb ? sky : ry > -0.6 ? wallc : vec3(0.4, 0.39, 0.37);
        gl_FragColor = vec4(pow(mix(c * 0.8, refl, fr), vec3(2.2)), 1.0);   /* (authored as sRGB: to linear, before the tone map and the output conversion brighten it again) */
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
function shopSigns(THREE) {   /* 16 shop names, one per row, gilt on a clear ground (the fascia's paint shows through); 8 names came round again on every frontage (blind review r205: "the shopfronts repeat across several buildings") */
  const names = ['NEWSAGENT', 'CAFE', 'BAKERY', 'PHARMACY', 'BOOKSELLER', 'BARBER', 'OFF SALES', 'FISH  &  CHIPS', 'BUTCHER', 'TAILOR', 'FLORIST', 'HARDWARE', 'DELICATESSEN', 'OUTFITTERS', 'JEWELLER', 'TEA ROOM'];
  return canvasTex(THREE, 2048, 4096, (g, w, h) => {   /* (at 1024 the gilt names read "fuzzy, low-resolution shopfront text" - blind reviews r140, r141) */
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(2, 2); w /= 2;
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
  const pos = [], col = [], gpos = [], groom = [], gfr = [], gsd = [], gst = [], spos = [], suv = [], apos = [], acol = [];
  const gnd = []; group.traverse((m) => { if (m.isMesh && /^(terrain|roads|green$|green_\d|street_plaza|street_underlay)/.test(m.name || '')) gnd.push(m); });
  const rc = new THREE.Raycaster(), ro = new THREE.Vector3(), rd = new THREE.Vector3(0, -1, 0);
  const under = groundSampler(THREE, group, centre, R + 20), groundAt = (x, z, y) => { let gy = under(x, z, 0, y, 40); if (gy == null) { ro.set(x, y + 40, z); rc.set(ro, rd); rc.far = 80; const h = rc.intersectObjects(gnd, false)[0]; gy = h ? h.point.y : null; } if (plazaY != null) { const r = Math.hypot(x - centre.x, z - centre.z); if (r < 19) gy = Math.max(gy ?? -Infinity, squareLevel(plazaY, gy, r)); } return gy; };   /* (the entrance plaza, 18 m round, is laid later, and stands above the terrain) */   /* (a wall's foot can run below the street: the city's buildings stand on the terrain under it) */
  const box = (n, d, s0, s1, y0, y1, out, rgb, inset = 0, tp = pos, insetB = inset) => {   // a slab proud of the wall plane: s along the wall, y up, out from the face
    const tx = -n.z, tz = n.x, P = (s, y, o) => [n.x * (d + o) + tx * s, y, n.z * (d + o) + tz * s];
    const q = (p0, p1, p2, p3) => { tp.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); if (tp === pos) for (let i = 0; i < 6; i++) col.push(...rgb); };
    const f0 = P(s0, y0, out), f1 = P(s1, y0, out), f2 = P(s1, y1, out), f3 = P(s0, y1, out), b0 = P(s0 - inset, y0, 0), b1 = P(s1 + insetB, y0, 0), b2 = P(s1 + insetB, y1, 0), b3 = P(s0 - inset, y1, 0);
    q(f0, f1, f2, f3); q(f3, f2, b2, b3); q(b0, b1, f1, f0); q(b0, f0, f3, b3); q(f1, b1, b2, f2);   // front, top, underside, ends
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
    const stone = [0.61, 0.52, 0.39].map((k, i) => Math.min(1, base[i] * k * 1.12)), dark = stone.map((v) => v * 0.84);   // (the wall's tint times the facade texture's mean, in linear: as pale as the walls, not paler)
    for (const r of runs) {
      if (r.s1 - r.s0 < 2.5) continue;
      let y0 = Infinity, yMax = -Infinity; for (const t of r.tris) for (const y of t.ys) { y0 = Math.min(y0, y); yMax = Math.max(yMax, y); }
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
          if (ok && a0 === null) a0 = sq; else if (!ok && a0 !== null) { const a1 = Math.min(L1, sq - 0.25); if (a1 - a0 > 0.4) { const eA = a0 <= L0 + 0.01 ? (tA ? out * tA + 0.02 : ext) : 0, eB = a1 >= L1 - 0.26 ? (tB ? out * tB + L1 - a1 + 0.02 : ext) : 0; box(pl.n, pl.d, a0 - eA, a1 + eB, y0b, y1b, out, rgb, tA && eA ? -out * tA : 0, pos, tB && eB ? -out * tB : 0); } a0 = null; } } };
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
          box(pl.n, pl.d, a0, a1, y0 - 0.05, yb + 0.5, 0.07, fr);                      // stall riser
          box(pl.n, pl.d, a0, a1, yb + 0.5, yb + 0.58, 0.09, fc);                      // sill rail
          box(pl.n, pl.d, a0, a1, gt - 0.06, gt, 0.06, fc);                            // head rail
          box(pl.n, pl.d, a0, a1, gt - 0.42, gt - 0.36, 0.06, fc);                     // transom
          for (const f of [0, 1 / 3, 2 / 3, 1]) { const x = a0 + (a1 - a0) * f; box(pl.n, pl.d, x - (f === 0 ? 0 : 0.035), x + (f === 1 ? 0 : 0.035), yb + 0.58, gt - 0.06, 0.06, fc); }   // mullions
          { const tx = -pl.n.z, tz = pl.n.x, o = pl.d + 0.021, P = (s_, y) => [pl.n.x * o + tx * s_, y, pl.n.z * o + tz * s_], W = a1 - a0, H = gt - (yb + 0.5), sd = 100 * SHOP_KIND[(shopBay + bays) % 16] + (shopN * 7.31 + bays * 1.7) % 97;   // plate glass, with a room behind it (interior mapping, below); the hundreds carry the room's kind, matched to the name on the fascia above
            const q = [[a0, yb + 0.5, 0, 0], [a1, yb + 0.5, W, 0], [a1, gt, W, H], [a0, yb + 0.5, 0, 0], [a1, gt, W, H], [a0, gt, 0, H]];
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
      for (let k = 0; k < nSt; k++) {
        const sb = foot + k * sth; if (k > 0) band(sb - 0.05, sb + 0.11, 0.07, dark);   // string course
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
          box(pl.n, pl.d, s + 0.69, s + 2.71, w0 - 0.13, w0, 0.11, stone);   // sill
          box(pl.n, pl.d, s + 0.83, s + 2.57, w1 + 0.12, w1 + 0.26, 0.09, stone);   // a moulded hood over the architrave
          // the architrave's jambs and head stand 7 cm proud, the glass set back in a reveal behind them (graphics review r24: "windows with no depth at grazing angles")
          box(pl.n, pl.d, s + 0.74, s + 0.9, w0, w1 + 0.12, 0.07, stone); box(pl.n, pl.d, s + 2.5, s + 2.66, w0, w1 + 0.12, 0.07, stone);
          box(pl.n, pl.d, s + 0.9, s + 2.5, w1, w1 + 0.12, 0.07, stone);
          { const tx = -pl.n.z, tz = pl.n.x, o = pl.d + 0.071, P = (s_, y) => [pl.n.x * o + tx * s_, y, pl.n.z * o + tz * s_], a0 = s + 0.9, a1 = s + 2.5, y0_ = w0, y1_ = w1, W = a1 - a0, H = y1_ - y0_, sd = -(1 + ((Math.abs(Math.round(s * 7.3 + sb * 13.1 + pl.d * 3.7)) % 997)));   // the glass, with a room behind it (negative seed: a flat, not a shop)
            const q = [[a0, y0_, 0, 0], [a1, y0_, W, 0], [a1, y1_, W, H], [a0, y0_, 0, 0], [a1, y1_, W, H], [a0, y1_, 0, H]];
            for (const [s_, y, u, v] of q) { gpos.push(...P(s_, y)); groom.push(u, v, W, H); gfr.push(tx, tz, pl.n.x, pl.n.z); gsd.push(sd); gst.push(...stone); } }
        }
      }
      if (yMax - eave > 2.4) { let sa = 0; for (const t of r.tris) t.ys.forEach((y, j) => { if (y > yMax - 0.02) sa = t.ss[j]; });   /* a gable: an attic light under its apex, and skews up both slopes */
        const aw = 0.55, w0 = eave + 0.5, w1 = Math.min(w0 + 1.35, yMax - 0.75); if (w1 - w0 > 0.8 && cov(sa - aw - 0.15, w1 + 0.1) && cov(sa + aw + 0.15, w1 + 0.1)) {
          box(pl.n, pl.d, sa - aw - 0.18, sa + aw + 0.18, w0 - 0.13, w0, 0.11, stone); box(pl.n, pl.d, sa - aw - 0.14, sa - aw, w0, w1 + 0.12, 0.07, stone); box(pl.n, pl.d, sa + aw, sa + aw + 0.14, w0, w1 + 0.12, 0.07, stone); box(pl.n, pl.d, sa - aw, sa + aw, w1, w1 + 0.12, 0.07, stone);
          const tx = -pl.n.z, tz = pl.n.x, o = pl.d + 0.071, P = (s_, y) => [pl.n.x * o + tx * s_, y, pl.n.z * o + tz * s_], W = aw * 2, Hh = w1 - w0, q = [[-aw, w0, 0, 0], [aw, w0, W, 0], [aw, w1, W, Hh], [-aw, w0, 0, 0], [aw, w1, W, Hh], [-aw, w1, 0, Hh]];
          for (const [s_, y, u, v] of q) { gpos.push(...P(sa + s_, y)); groom.push(u, v, W, Hh); gfr.push(tx, tz, pl.n.x, pl.n.z); gsd.push(-(1 + Math.abs(Math.round(sa * 7.3 + pl.d * 3.7)) % 997)); gst.push(...stone); } } }
      /* quoins: long and short dressed stones up each corner of the block, where the courses had simply stopped at an arris */
      for (const [e0, sg] of [[L0, 1], [L1, -1]]) for (let y = Math.max(y0, 0.3), k = 0; y + 0.34 < eave - 0.45; y += 0.36, k++) { const w = k % 2 ? 0.58 : 0.34, a = Math.min(e0, e0 + sg * w), b = Math.max(e0, e0 + sg * w);
        if (!cov(e0 + sg * 0.1, y + 0.17) || shopSpans.some(([h0, h1]) => y < shopTop && Math.max(e0, e0 + sg * 0.58) > h0 && Math.min(e0, e0 + sg * 0.58) < h1)) continue; box(pl.n, pl.d, a, b, y + 0.012, y + 0.348, 0.035, k % 2 ? stone : stone.map((v) => v * 0.93)); }
      band(eave - 0.42, eave - 0.18, 0.12, dark); band(eave - 0.2, eave - 0.02, 0.3, stone, 0.1);   // cornice: a frieze and a projecting cap
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'mat_facade_trim', vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  mesh.name = 'street_facade_trim'; mesh.castShadow = true; mesh.receiveShadow = true;
  if (apos.length) { const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(apos, 3)); ag.setAttribute('color', new THREE.Float32BufferAttribute(acol, 4));
    const ao = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ name: 'mat_wall_contact', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ao.name = 'street_wall_contact'; ao.renderOrder = 1; mesh.add(ao); }
  if (!gpos.length) return mesh;
  const G = new THREE.Group(); G.name = 'street_facade_dressing'; G.add(mesh);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3)); gg.computeVertexNormals();
  gg.setAttribute('aRoom', new THREE.Float32BufferAttribute(groom, 4)); gg.setAttribute('aFrame', new THREE.Float32BufferAttribute(gfr, 4)); gg.setAttribute('aSeed', new THREE.Float32BufferAttribute(gsd, 1)); gg.setAttribute('aStone', new THREE.Float32BufferAttribute(gst, 3));
  const glass = new THREE.Mesh(gg, shopInteriorMat(THREE));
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
  const rc = new THREE.Raycaster(), o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0);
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
 *  pavement's edge for 2.5 m, then runs down to the ground again by 5 m; none on a carriageway or grass, nor where the ground is as high already. */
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
  for (let o = 0; o < NN; o++) { if (bar[o] || seed[o] < 0 || isNaN(gy[o])) continue; const d = dist(o, seed[o]); lift[o] = !isNaN(py[o]) ? py[o] - gy[o] : d > 5 ? 0 : Math.max(0, py[seed[o]] - gy[o]) * (1 - ss(2.5, 5, d)) * ss(0, 1.5, dg[o]); }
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
    if (u < 0.012 || u > 0.988) L *= 0.42; else if (u < 0.022 || u > 0.978) L *= 0.78;   /* the joint between stones */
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
    for (const x0 of [4, 234]) { g.fillStyle = 'rgba(56,56,57,0.9)'; g.beginPath(); g.moveTo(x0, 0); for (let y = 0; y <= 512; y += 32) g.lineTo(x0 + (y % 512 ? (r() - 0.5) * 5 : 0), y); for (let y = 512; y >= 0; y -= 32) g.lineTo(x0 + 13 + (y % 512 ? (r() - 0.5) * 5 : 0), y); g.fill(); }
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
  const m = new THREE.Mesh(g, _ironM); m.name = 'street_road_iron'; m.receiveShadow = true; m.userData.count = { covers: cov.length, trenches: tr.length }; k.add(m);
}

/* the kerb-run lamp columns of the last kerbs() built, so streetFurniture's forecourt lamps keep clear of them (r146: two columns side by side in 09b) */
let _kerbPosts = [];
function kerbs(THREE, group, centre, R = 45) {
  group.updateMatrixWorld(true);
  const roads = []; group.traverse((m) => { if (m.isMesh && /^roads/.test(m.name)) roads.push(m); });
  const isRoad = (m, fi) => { const mt = Array.isArray(m.material) ? (m.geometry.groups.find((g) => fi * 3 >= g.start && fi * 3 < g.start + g.count) || {}).materialIndex : null; const x = mt == null ? m.material : m.material[mt]; return !!x && /road/.test(x.name || '') && !/pavement/.test(x.name || ''); };
  const rc = new THREE.Raycaster(), o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0);
  const roadAt = (x, z, y) => { o.set(x, y + 3, z); rc.set(o, dn); rc.far = 6; for (const h of rc.intersectObjects(roads, false)) if (isRoad(h.object, h.faceIndex)) return true; return false; };
  const lpos = [], cpos = [], cdash = [], grates = [], posts = []; let run = 0, cl = 0, prun = 7; _kerbPosts = posts;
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
      segs.push([mx, mz, nx, nz, (a.y + b.y) / 2]);
      const ya = a.y + 0.005, yb = b.y + 0.005, [oax, oaz] = miter(i, nx, nz), [obx, obz] = miter(j, nx, nz);
      const us = KERB_STONE.phase(a.x, a.z), ue = us + L / KERB_STONE.len;   /* (u in stones along the run: a joint every 0.9 m) */
      quad([a.x, ya + H, a.z], [b.x, yb + H, b.z], [b.x + obx, yb + H, b.z + obz], [a.x + oax, ya + H, a.z + oaz], [0, 1, 0], [us, 0.02, ue, 0.02, ue, 0.5, us, 0.5], 1);   /* top: one shared up normal, so the short lengths shade as a single stone */
      quad([a.x, ya - 0.05, a.z], [b.x, yb - 0.05, b.z], [b.x, yb + H, b.z], [a.x, ya + H, a.z], [-nx, 0, -nz], [us, 0.52, ue, 0.52, ue, 0.98, us, 0.98], 0.72);  /* face to the road */
      // double yellow lines in the gutter, and a drain grate every 9 m or so (graphics review r13: "a muddy slab with no markings or gutters")
      for (const off of [0.16, 0.34]) { const ix = -nx * off, iz = -nz * off, jx = -nx * (off + 0.1), jz = -nz * (off + 0.1);
        lpos.push(a.x + ix, ya + 0.008, a.z + iz, b.x + ix, yb + 0.008, b.z + iz, b.x + jx, yb + 0.008, b.z + jz, a.x + jx, ya + 0.008, a.z + jz); }
      /* a dashed white centre line: the carriageway in front of every street shot was a bare grey plane (blind reviews r38 - r40: "a vast empty road") */
      cl += L; if (cl > 4.5) { cl = 0; let w = 0.5; const yy = (a.y + b.y) / 2; while (w < 18 && roadAt(mx - nx * w, mz - nz * w, yy)) w += 0.5;
        const cx = mx - nx * w / 2, cz = mz - nz * w / 2; if (w > 5.5 && w < 18 && !cdash.some(([qx, qz]) => Math.hypot(qx - cx, qz - cz) < 3)) { cdash.push([cx, cz]); const dx = (b.x - a.x) / L * 1.4, dz = (b.z - a.z) / L * 1.4, px = nx * 0.06, pz = nz * 0.06, Y = yy + 0.009;
          cpos.push(cx - dx - px, Y, cz - dz - pz, cx + dx - px, Y, cz + dz - pz, cx + dx + px, Y, cz + dz + pz, cx - dx + px, Y, cz - dz + pz); } }
      /* lamp columns and the odd litter bin along the pavement beyond the forecourt, set back from the kerb face: the streets away from the entrance stood bare (blind review r125: "no street furniture density") */
      prun += L; if (prun > 10 && dc > 14) { const px = mx + nx * 0.62, pz = mz + nz * 0.62; if (!posts.some((q) => Math.hypot(q[0] - px, q[2] - pz) < 11) && !roadAt(px + nx * 0.5, pz + nz * 0.5, (a.y + b.y) / 2)) { prun = 0; posts.push([px, (a.y + b.y) / 2 + H, pz, Math.atan2(-nx, -nz), posts.length % 2 === 1]); } }
      run += L; if (run > 9) { run = 0; grates.push([mx - nx * 0.25, (a.y + b.y) / 2 + 0.01, mz - nz * 0.25, Math.atan2(b.x - a.x, b.z - a.z)]); }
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
    if (Math.abs(v) < Zc.v && u > Zc.u0 && u < Zc.u1) continue; for (let e = 0; e < 6; e++) keep.push(I.getX(q + e)); }
  lm.geometry.setIndex(keep);
}
export function streetFurniture(THREE, centre, y0, blockers, seed, onRoad = null, carTpl = null, groundAt = null, inside = null) {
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
  const rc = new THREE.Raycaster(), from = new THREE.Vector3(), dir = new THREE.Vector3();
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
          let run = []; for (let j = 0; j <= 17; j++) { const q = j <= 16 ? P(j) : null; if (q) { run.push(q); continue; } if (run.length > 1) ribbon(run); run = []; } }
        const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); zg.setIndex(ix); zg.computeVertexNormals();
        const zm = new THREE.Mesh(zg, paintWear(new THREE.MeshStandardMaterial({ name: 'mat_zebra', color: 0xe8e6e0, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
        zm.name = 'street_zebra'; zm.receiveShadow = true; G.add(zm);
        /* no double yellows inside the zig-zag zone: the zig-zags replace them there, and the two ran side by side along one kerb (blind review r155: "wrong for a UK crossing") */
        G.userData.crossZone = { x: centre.x, z: centre.z, cx, cz, tx, tz, u0: best.r - 3, u1: r1 + 3, v: 2.1 + 16 * 1.0 + 0.3 };   /* (street.js trims the kerb lines, built in dressCity's group) */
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
          b.traverse((q) => { if (q.isMesh) q.castShadow = true; }); G.add(b);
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
      shrubM = new THREE.MeshStandardMaterial({ name: 'mat_shrub', color: 0x3d5a2c, roughness: 0.9, map: leafTex(THREE) });
    const planter = () => { const o = new THREE.Group(), L = 2.2, W = 0.9;
      o.add(new THREE.Mesh(new THREE.BoxGeometry(L, 0.55, W).translate(0, 0.275, 0), stoneM), new THREE.Mesh(new THREE.BoxGeometry(L + 0.12, 0.08, W + 0.12).translate(0, 0.59, 0), stoneM), new THREE.Mesh(new THREE.BoxGeometry(L - 0.1, 0.02, W - 0.1).translate(0, 0.6, 0), soilM));
      for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(0.42 + rng() * 0.1, 2), P = g.attributes.position, ph = rng() * 9;
        for (let j = 0; j < P.count; j++) { const X = P.getX(j), Y = P.getY(j), Z = P.getZ(j), f = 0.9 + 0.1 * Math.sin(X * 9 + ph) * Math.sin(Y * 8 + Z * 7); P.setXYZ(j, X * f, Y * f * 0.8, Z * f); }
        const mg = mergeVerts(THREE, g); mg.computeVertexNormals(); o.add(new THREE.Mesh(mg.translate(-0.78 + i * 0.52, 0.86, (rng() - 0.5) * 0.12), shrubM)); }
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
    const glassIn = new THREE.MeshStandardMaterial({ name: 'mat_carglass_in', color: 0x0a0e10, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.62, depthWrite: false });
    /* a registration to each car, front (black on white) and rear (on yellow). The year codes 31 - 48 have never been issued */
    const plateTex = (k) => { const A = 'ABCDEFGHJKLMNOPRSTUVWXY', ch = (n) => A[(k * 7 + n * 11 + 3) % A.length], t = `S${'ABCDEFGH'[k % 8]}${31 + (k * 5) % 18} ${ch(1)}${ch(2)}${ch(4)}`;
      return ['#f2f2ee', '#f0c21c'].map((bg) => canvasTex(THREE, 256, 52, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3f94'; g.fillRect(0, 0, 18, h); g.fillStyle = '#0c0c0c'; g.font = '700 42px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2 + 9, h / 2 + 2, w - 34); })); };
    const car = (paint) => {
      const o = new THREE.Group(), L = 3.8 + rng() * 0.5, W = 1.78, body = new THREE.MeshPhysicalMaterial({ name: 'mat_carpaint', color: paint, roughness: 0.42, metalness: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.06 });
      if (carTpl) {   /* the modelled cars (tools/make_car.py): a hatchback and, every third, an estate, with see-through glass and seats inside; a light version beyond 24 m */
        const kind = cars % 3 === 1 ? 'car_estate' : 'car_hatch', lod = new THREE.LOD(), near = carTpl.getObjectByName(kind).clone(true), far = carTpl.getObjectByName(kind + '_far').clone(true);
        lod.addLevel(near, 0); lod.addLevel(far, 24); lod.scale.x = L / 4.1; o.add(lod); const reg = plateTex(cars), ends = {};
        for (const [m, g] of [[near, glassIn], [far, glass]]) m.traverse((q) => { if (!q.isMesh) return; const nm = q.material.name; if (nm === 'mat_carpaint') q.material = body; else if (nm === 'mat_carglass') { q.material = g; if (g === glassIn) { q.userData.noShadow = true; q.renderOrder = 3; } } else if (m === near && /^car_plate[FR]$/.test(nm)) ends[nm] = q; });
        for (const [nm, q] of Object.entries(ends)) { q.geometry.computeBoundingBox(); const bb = q.geometry.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = nm === 'car_plateF' ? 1 : -1; near.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.1).rotateY(s * Math.PI / 2).translate((s > 0 ? bb.max.x : bb.min.x) + s * 0.002, c.y, c.z), new THREE.MeshStandardMaterial({ map: reg[s > 0 ? 0 : 1], roughness: 0.5 }))); }
        { const ao = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.7, W + 0.6).rotateX(-Math.PI / 2).translate(0, 0.012, 0), aoMat); ao.renderOrder = 1; o.add(ao); } tyrePrints(o, L, 0.77);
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
  /* a broken stratocumulus deck from tileable value-noise fBm (the painted puffs read as cartoon blobs - graphics review r3):
   * stretched along the horizon, thinning into haze below, each texel lit from above by how much cloud lies over it */
  const rng = mulberry32(seed + 99), W = 1024, H = 256, PX = 256, lat = new Float32Array(PX * 64).map(() => rng());   /* (PX >= the finest octave's period, 8 * 2^5: at 64 the fine octaves read past the lattice, NaN, drawn as black streaks) */
  const vn = (x, y, per) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const L = (i, j) => lat[(((i % per) + per) % per) + ((j & 63) * PX)];
    return (L(xi, yi) * (1 - u) + L(xi + 1, yi) * u) * (1 - v) + (L(xi, yi + 1) * (1 - u) + L(xi + 1, yi + 1) * u) * v; };
  const fbm = (x, y) => { let s = 0, a = 0.5, f = 1; for (let o = 0; o < 6; o++) { s += a * vn(x * f, y * f, 8 * f); a *= 0.5; f *= 2; } return s; };
  const dens = (x, y) => { const e = y / (H * 0.5); if (e >= 1) return 0; const k = Math.pow(1 - e, 0.6);   // elevation: e 0 zenith .. 1 horizon
    const d = fbm(x / W * 8, (y / (H * 0.5)) * 3.2 / Math.max(0.25, 1 - e * 0.75)); return Math.max(0, Math.min(1, (d - 0.47) * 3.2)) * (0.55 + 0.45 * k); };
  const tex = canvasTex(THREE, W, H, (g) => {
    const img = g.createImageData(W, H), D = img.data;
    for (let y = 0; y < H; y++) { const e = Math.min(1, y / (H * 0.5)), sk = [0x6f + 0x5e * e ** 1.6, 0x97 + 0x4a * e ** 1.6, 0xc6 + 0x22 * e ** 1.6];
      for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; let r = sk[0], gg = sk[1], b = sk[2];
        if (y >= H * 0.5) { const t = (y - H * 0.5) / (H * 0.5); r = 0xd8 - 0x18 * t; gg = 0xd9 - 0x18 * t; b = 0xd6 - 0x18 * t; }
        else { const d = dens(x, y); if (d > 0) { const over = dens(x, Math.max(0, y - 5)), lit = 1 - 0.18 * Math.min(1, over * 1.4) + 0.06 * (1 - d);   /* shaded where cloud lies above - never below the sky's own tone (at 0.38 the shaded underside fell to grey 146, darker than the blue round it: a dirty smudge mid-sky, blind review r146) */
          const c = 236 * lit; r += (c - r) * d; gg += (c + 2 - gg) * d; b += (c + 6 - b) * d; } }
        D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = 255; } }
    g.putImageData(img, 0, 0);
  });
  tex.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(new THREE.SphereGeometry(560, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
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
  const rng = mulberry32(seed + 31), pos = [], ccol = [], chim = [], edges = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  group.updateMatrixWorld(true);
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
      const CA = geo.attributes.color, wc = [0.61, 0.52, 0.39].map((f, i) => Math.min(1, (CA ? [CA.getX(ii[0]), CA.getY(ii[0]), CA.getZ(ii[0])][i] : [0.8, 0.75, 0.66][i]) * f * 1.15));   /* the wall's own stone (facadeTrim's rule): one cream cornice ran round every block, red or blond, like a painted stripe */
      edges.push({ p: p.clone(), q: q.clone(), n: n.clone(), top, wc });
      for (let d = 2 + rng() * 4; d < L - 1.5; d += 7 + rng() * 6) if (rng() < 0.55) { const f = d / L; chim.push([p.x + (q.x - p.x) * f - n.x * 0.6, top, p.z + (q.z - p.z) * f - n.z * 0.6, Math.atan2(q.x - p.x, q.z - p.z), wc]); }
    }
  });
  /* the cornice along each eave: frieze 0.05 out, a corbel step, the projecting cap. Its corners are mitred with the wall it meets there at the same height, and closed off where it stops */
  const prof = [[0.0, -0.75], [0.05, -0.75], [0.05, -0.38], [0.16, -0.3], [0.26, -0.12], [0.28, 0], [0.0, 0.04]], near = new Map(), ck = (v) => Math.round(v.x / 0.5) + ',' + Math.round(v.z / 0.5);
  for (const e of edges) for (const v of [e.p, e.q]) { const h = ck(v); if (!near.has(h)) near.set(h, []); near.get(h).push([v, e]); }
  const mitre = (e, v) => { const ix = Math.round(v.x / 0.5), iz = Math.round(v.z / 0.5); let best = null, bd = 0.2; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [w, f] of near.get((ix + i) + ',' + (iz + j)) || []) { if (f === e || Math.abs(f.top - e.top) > 0.1) continue; const d = Math.hypot(w.x - v.x, w.z - v.z), k = f.n.dot(e.n); if (d >= bd || k < -0.6) continue; bd = d; best = f; }
    return best ? e.n.clone().add(best.n).divideScalar(1 + best.n.dot(e.n)) : null; };
  for (const e of edges) { const { p, q, n, top, wc } = e, mp = mitre(e, p), mq = mitre(e, q), at = (v, m, [o, h]) => [v.x + (m || n).x * o, top + h, v.z + (m || n).z * o];
    for (let s = 0; s < prof.length - 1; s++) { const P0 = at(p, mp, prof[s]), Q0 = at(q, mq, prof[s]), P1 = at(p, mp, prof[s + 1]), Q1 = at(q, mq, prof[s + 1]); for (let i = 0; i < 12; i++) ccol.push(...wc);
      pos.push(...P0, ...Q0, ...Q1, ...P0, ...Q1, ...P1, ...P0, ...Q1, ...Q0, ...P0, ...P1, ...Q1); }   // both windings: the wall's own winding is not known
    for (const [v, m] of [[p, mp], [q, mq]]) if (!m) for (let s = 1; s < prof.length - 1; s++) { const A = at(v, null, prof[0]), B = at(v, null, prof[s]), C = at(v, null, prof[s + 1]); for (let i = 0; i < 6; i++) ccol.push(...wc); pos.push(...A, ...B, ...C, ...A, ...C, ...B); } }
  const out = new THREE.Group(); out.name = 'street_rooflines';
  if (pos.length) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(ccol, 3)); ge.computeVertexNormals();
    const cm = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ name: 'mat_cornice', vertexColors: true, roughness: 0.9 })); cm.castShadow = cm.receiveShadow = true; out.add(cm); }
  if (chim.length) {
    /* a stack of coursed stone with a plinth, a neck band and an oversailing cope, and a row of clay cans on its haunching: it was one bare box with
       three plain cylinders ("placeholder", every street round) */
    const parts = [[1.16, 0.3, 0.78, -0.1], [1.04, 1.35, 0.66, 0.2], [1.14, 0.09, 0.76, 1.5], [1.04, 0.22, 0.66, 1.59], [1.26, 0.07, 0.88, 1.81], [1.18, 0.08, 0.8, 1.88]], SP = [], SN = [], SU = [];
    for (const [w, h, d, y] of parts) { const b = new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0).toNonIndexed(), p_ = b.attributes.position, n_ = b.attributes.normal;
      for (let i = 0; i < p_.count; i++) { SP.push(p_.getX(i), p_.getY(i), p_.getZ(i)); SN.push(n_.getX(i), n_.getY(i), n_.getZ(i)); SU.push((Math.abs(n_.getX(i)) > 0.5 ? p_.getZ(i) : p_.getX(i)) / 1.5 + 0.5, p_.getY(i) / 1.5); } }
    { const hb = new THREE.CylinderGeometry(0.2, 0.36, 0.14, 4, 1).rotateY(Math.PI / 4).scale(1.9, 1, 1.1).translate(0, 2.02, 0).toNonIndexed(); SP.push(...hb.attributes.position.array); SN.push(...hb.attributes.normal.array); for (let i = 0; i < hb.attributes.position.count; i++) SU.push(0.5, 0.02); }
    const stack = new THREE.BufferGeometry(); stack.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); stack.setAttribute('normal', new THREE.Float32BufferAttribute(SN, 3)); stack.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2));
    const pot = new THREE.LatheGeometry([[0.0, 0], [0.125, 0], [0.125, 0.05], [0.105, 0.08], [0.092, 0.42], [0.118, 0.45], [0.118, 0.5], [0.08, 0.5], [0.075, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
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
  _leafCard = canvasTex(THREE, 512, 512, (ctx) => { ctx.clearRect(0, 0, 512, 512); const r = mulberry32(11);
    /* a flat spray as a lime or sycamore carries it: a stalk, side shoots off it in pairs, and broad leaves along each shoot with sky between them. (380 leaves thrown in a disc,
       all pure green, built crowns of "lumpy", "over-saturated" balls: blind reviews r199 - r255.) Leaf green is a dull one - about 0.42 : 0.5 : 0.24 - drifting to yellow and to blue */
    const leaf = (x, y, rot, L) => { const v = 96 + r() * 70, hy = r() * 2 - 1, c = (k) => `rgb(${v * (0.8 + 0.13 * hy) * k | 0},${v * k | 0},${v * (0.42 - 0.1 * hy) * k | 0})`;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); const gr = ctx.createLinearGradient(0, -L * 0.5, 0, L * 0.5); gr.addColorStop(0, c(1.18)); gr.addColorStop(0.48, c(1.02)); gr.addColorStop(0.52, c(0.82)); gr.addColorStop(1, c(0.9)); ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(L * 0.15, -L * 0.52, L * 0.65, -L * 0.46, L, 0); ctx.bezierCurveTo(L * 0.65, L * 0.46, L * 0.15, L * 0.52, 0, 0); ctx.fill(); ctx.restore(); };
    ctx.strokeStyle = 'rgb(74,62,46)'; ctx.lineCap = 'round';
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + (r() - 0.5) * 0.4, R = 150 + r() * 85; let x = 256, y = 256, d = a; ctx.lineWidth = 3.5;
      for (let j = 0; j < 9; j++) { const x1 = x + Math.cos(d) * R / 9, y1 = y + Math.sin(d) * R / 9; ctx.lineWidth = 3.6 - j * 0.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.stroke(); x = x1; y = y1; d += (r() - 0.5) * 0.3;
        for (const sd of [-1, 1]) if (r() < 0.93) leaf(x, y, d + sd * (0.75 + r() * 0.5), 27 + r() * 15); }
      leaf(x, y, d, 36); } }, { aniso: 8 });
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
