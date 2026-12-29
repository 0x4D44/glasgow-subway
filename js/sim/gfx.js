// Rendering helpers: canvas textures, geometry builder, palettes. Needs THREE passed in.
import { hashStr, mulberry32 } from './util.js';

export function canvasTex(THREE, w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso || 16;   /* (at 4, a sign seen along the platform was read at the size of its narrow side and blurred; the driver caps it at what the card has) */
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.userData.canvas = c;
  return t;
}

/** Accumulating indexed geometry with positions/normals/uvs/colors. */
export class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, r = 1, g = 1, b = 1) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); this.c.push(r, g, b); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /** Quad from 4 corners (a,b,c,d counter-clockwise seen from the front), uv tiled by (ur, vr). */
  quad(A, B, C, D, uv = [0, 0, 1, 1], col = [1, 1, 1], flip = false) {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const [u0, v0, u1, v1] = uv;
    const a = this.vert(...A, nx, ny, nz, u0, v0, ...col), b = this.vert(...B, nx, ny, nz, u1, v0, ...col),
      c = this.vert(...C, nx, ny, nz, u1, v1, ...col), d = this.vert(...D, nx, ny, nz, u0, v1, ...col);
    if (flip) { this.tri(a, c, b); this.tri(a, d, c); } else { this.tri(a, b, c); this.tri(a, c, d); }
  }
  /** axis aligned box, min/max corners, uv scaled by texel density (metres per tile) */
  box(x0, y0, z0, x1, y1, z1, col = [1, 1, 1], tile = 1) {
    const dx = (x1 - x0) / tile, dy = (y1 - y0) / tile, dz = (z1 - z0) / tile;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, dx, dy], col);       // +z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, dx, dy], col);       // -z
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [0, 0, dz, dy], col);       // +x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [0, 0, dz, dy], col);       // -x
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 0, dx, dz], col);       // +y
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, 0, dx, dz], col);       // -y
  }
  build(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Station colour schemes (dado tile, upper tile, trim, accent) - hand picked so every stop reads differently.
export const STATION_STYLES = [
  { dado: '#1d5a8c', upper: '#e9e4d2', trim: '#f0a21a', accent: '#f08a1c' },
  { dado: '#7a1f2b', upper: '#efe6d6', trim: '#d9b25a', accent: '#c93b3b' },
  { dado: '#1f6b4a', upper: '#e8ecdf', trim: '#e9c46a', accent: '#2a9d6a' },
  { dado: '#4b3a7a', upper: '#ece7e0', trim: '#f2b134', accent: '#8a6bd6' },
  { dado: '#a35a1a', upper: '#f1e8d0', trim: '#2f4f6f', accent: '#e07a1a' },
  { dado: '#1a6f78', upper: '#e6efe9', trim: '#f4d35e', accent: '#25a3ae' },
  { dado: '#6b2d5c', upper: '#efe9e4', trim: '#e8a33d', accent: '#b04a98' },
  { dado: '#2e4d2c', upper: '#ebe9d8', trim: '#c97b2a', accent: '#6fa84a' },
  { dado: '#8c2f1e', upper: '#f0e8dc', trim: '#35505e', accent: '#e0603a' },
  { dado: '#264b7a', upper: '#e9eaee', trim: '#d9a521', accent: '#3d7bd0' },
  { dado: '#55602a', upper: '#efeadb', trim: '#9c3d2b', accent: '#aab83a' },
  { dado: '#7b5a1a', upper: '#f3ecd9', trim: '#2a4a6a', accent: '#d4a017' },
  { dado: '#1d4f5a', upper: '#e7ece8', trim: '#e07a2b', accent: '#2e8f9a' },
  { dado: '#6e2638', upper: '#ece6dc', trim: '#c9a64b', accent: '#c4486a' },
  { dado: '#3b4a6b', upper: '#eae7de', trim: '#e2992e', accent: '#6a86c8' },
];
export function styleFor(station, idx) { return STATION_STYLES[(idx ?? (hashStr(station.id) % STATION_STYLES.length)) % STATION_STYLES.length]; }

export function tileTexture(THREE, base, grout = '#c9c3b2', rows = 8, seed = 1, glossy = true) {
  const rng = mulberry32(seed);
  return canvasTex(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = grout; g.fillRect(0, 0, w, h);
    const tw = w / rows, th = h / rows;
    const col = new (globalThis.OffscreenCanvas ? OffscreenCanvas : Object)(1, 1);
    for (let y = 0; y < rows; y++) for (let x = 0; x < rows; x++) {
      const j = (rng() - 0.5) * 14;
      g.fillStyle = base; g.fillRect(x * tw + 1, y * th + 1, tw - 2, th - 2);
      g.fillStyle = `rgba(${j > 0 ? 255 : 0},${j > 0 ? 255 : 0},${j > 0 ? 255 : 0},${Math.abs(j) / 160})`;
      g.fillRect(x * tw + 1, y * th + 1, tw - 2, th - 2);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x * tw + 2, y * th + 2, tw - 4, 3);
    }
  }, { repeat: true });
}

/** SPT-style roundel (orange circle, white bar) */
/** The lettering of every sign, one family: the name boards are baked in Inter and the rest were drawn in whatever stood in for Arial (both reviews r153: "mismatched typefaces"). fonts/: a Latin subset, SIL Open Font License.
 *  Waited for before anything is drawn on a canvas; if it cannot be had the lettering falls back to Arial. */
export async function loadSignFont(url) {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return 0; let n = 0;
  await Promise.all([[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold']].map(async ([weight, f]) => { try { const q = new FontFace('Subway Sans', `url(${url('fonts/inter-' + f + '.woff2')})`, { weight: String(weight) }); await q.load(); document.fonts.add(q); n++; } catch (e) { console.warn('[sim] sign font', f, e && e.message); } }));
  return n;
}

/** The Subway's mark: a white S on an orange disc inside a thin white ring (the bar-through-a-ring roundel read as "a London Underground pastiche, not Glasgow Subway branding" - blind review r156). */
export function drawRoundel(g, cx, cy, r, accent = '#f08a1c') {
  g.save();
  /* the mark of the platform name boards (hall.js boardRoundels), the same on every sign: an orange ring, a white one, and the S on slate. In each station's own accent it came out yellow at one and red at the next (graphics round r153) */
  for (const [k, c] of [[1, '#f06218'], [0.8, '#f6f6f2'], [0.66, '#343840']]) { g.beginPath(); g.arc(cx, cy, r * k, 0, Math.PI * 2); g.fillStyle = c; g.fill(); }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(r * 1.1)}px "Subway Sans", Arial, Helvetica, sans-serif`; g.fillText('S', cx, cy + r * 0.06);
  g.restore();
}

export function nameSignTexture(THREE, name, style, opts = {}) {
  const W = opts.w || 1024, H = opts.h || 256;
  return canvasTex(THREE, W, H, (g, w, h) => {
    g.fillStyle = opts.bg || '#0f2a4a'; g.fillRect(0, 0, w, h);
    g.fillStyle = style.trim; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
    drawRoundel(g, h * 0.5, h * 0.5, h * 0.3, style.accent);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    let size = h * 0.42; g.font = `600 ${size}px "Subway Sans", "Helvetica Neue", Arial, sans-serif`;
    while (g.measureText(name).width > w - h * 1.25 && size > 20) { size -= 4; g.font = `600 ${size}px "Subway Sans", "Helvetica Neue", Arial, sans-serif`; }
    g.fillText(name, h * 0.95, h * 0.5 + 2);
    if (opts.sub) { g.font = `400 ${h * 0.13}px "Subway Sans", Arial`; g.fillStyle = '#ffd89a'; g.fillText(opts.sub, h * 0.97, h * 0.88); }
  });
}

export function wrapText(g, text, x, y, maxW, lh) {
  const words = text.split(/\s+/); let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); line = w; y += lh; } else line = t;
  }
  if (line) g.fillText(line, x, y);
  return y + lh;
}

/** Greedy word wrap into lines no wider than maxW at the context's current font. */
export function wrapLines(g, text, maxW) {
  const lines = []; let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line); return lines;
}

/**
 * Station info poster. Portrait 512x640 by default (concourse boards); `{ landscape: true }` gives the 1024x600 wall poster for the platform halls:
 * big header with the roundel and title, and body text sized to fill the sheet (the largest size whose wrapped lines fit).
 */
export function infoPanelTexture(THREE, title, body, style, opts = {}) {
  if (opts.landscape) return canvasTex(THREE, 1024, 600, (g, w, h) => {
    g.fillStyle = '#f4efe3'; g.fillRect(0, 0, w, h);
    g.fillStyle = style.dado; g.fillRect(0, 0, w, 124);
    drawRoundel(g, 76, 62, 38, style.accent);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    let ts = 58; g.font = `700 ${ts}px "Subway Sans", Arial`; while (g.measureText(title).width > w - 170 && ts > 28) { ts -= 2; g.font = `700 ${ts}px "Subway Sans", Arial`; }
    g.fillText(title, 138, 66);
    g.fillStyle = '#1a1a1a'; g.textBaseline = 'alphabetic';
    const top = 172, bottom = h - 46, maxW = w - 150;   /* (from w - 88: the frame lies over the canvas's edges and cut the longest lines' last words - blind reviews r167, r168: "beneath", "2008." clipped) */
    let size = 72, lines = [];   /* (from 56, and the block centred below: two short facts sat in the top third over an empty cream sheet - blind review r156) */
    for (; size >= 26; size -= 2) { g.font = `500 ${size}px "Subway Sans", Arial, Helvetica, sans-serif`; lines = wrapLines(g, body, maxW); if (lines.length * size * 1.28 <= bottom - top) break; }
    const lh = size * 1.28; g.font = `500 ${size}px "Subway Sans", Arial, Helvetica, sans-serif`;   /* (Georgia, absent on many machines, fell back to a default Times: "a browser fallback font, not a designed transit poster" - blind review r128) */
    const y0 = top + Math.max(0, (bottom - top - lines.length * lh) / 2); lines.forEach((l, i) => g.fillText(l, 64, y0 + size * 0.82 + i * lh));
    g.fillStyle = style.trim; g.fillRect(0, h - 22, w, 22);
  });
  return canvasTex(THREE, 512, 640, (g, w, h) => {
    g.fillStyle = '#f4efe3'; g.fillRect(0, 0, w, h);
    g.fillStyle = style.dado; g.fillRect(0, 0, w, 86);
    drawRoundel(g, 54, 43, 26, style.accent);
    g.fillStyle = '#fff'; g.font = '600 34px "Subway Sans", Arial'; g.textBaseline = 'middle'; g.fillText(title, 100, 46);
    g.fillStyle = '#1a1a1a'; g.textBaseline = 'alphabetic'; g.font = '500 30px "Subway Sans", Arial, Helvetica, sans-serif';
    wrapText(g, body, 34, 150, w - 68, 42);
    g.fillStyle = style.trim; g.fillRect(0, h - 14, w, 14);
  });
}

/** A 5 x 7 dot face for the board's second line. Two trains share an island platform's board, so its small text is 7 dots high, and a drawn typeface cut to whole dots at that size lost its strokes:
 *  "unit" and "anticlockwise" were unreadable at eleven of the fifteen stations. Rows top to bottom, five bits each. */
const DOTS = { a: [0, 0, 14, 1, 15, 17, 15], c: [0, 0, 14, 17, 16, 17, 14], e: [0, 0, 14, 17, 31, 16, 14], i: [4, 0, 12, 4, 4, 4, 14], k: [16, 16, 18, 20, 24, 20, 18], l: [12, 4, 4, 4, 4, 4, 14], n: [0, 0, 22, 25, 17, 17, 17], o: [0, 0, 14, 17, 17, 17, 14], s: [0, 0, 15, 16, 14, 1, 30], t: [8, 8, 28, 8, 8, 9, 6], u: [0, 0, 17, 17, 17, 19, 13], w: [0, 0, 17, 17, 21, 21, 10], ' ': [0, 0, 0, 0, 0, 0, 0],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12] };
/** t in the dot face, its feet on row `base`; right: x is its right-hand edge. false if it has a letter the face lacks */
function dotText(g, t, x, base, right) {
  t = String(t); for (const ch of t) if (!DOTS[ch]) return false; if (right) x -= t.length * 6 - 1;
  for (const ch of t) { DOTS[ch].forEach((r, y) => { for (let c = 0; c < 5; c++) if (r & (16 >> c)) g.fillRect(x + c, base - 7 + y, 1, 1); }); x += 6; } return true;
}

/** Lay the rows out as text on a small canvas: one canvas pixel = one LED (drawIndicator turns it into dots). */
function layoutIndicator(g, w, h, rows) {
  g.clearRect(0, 0, w, h);
  const n = Math.max(1, rows.length), rh = (h - 2) / n, F = (px, wt) => `${wt} ${Math.max(5, Math.round(px))}px Arial, Helvetica, sans-serif`;
  rows.forEach((r, i) => {
    const y0 = 1 + i * rh, cy = y0 + rh / 2;
    /* the name and the time on one baseline, 'clockwise' and the unit on another: each was centred on a height of its own (review r138) */
    const small = rh * 0.29 < 9, big = rh * (small ? 0.52 : 0.47), two = r.unit != null && r.eta !== '-', b1 = Math.round(cy + rh * 0.02), b2 = Math.round(cy + rh * 0.385); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = r.line === 'inner' ? '#7fd4ff' : '#ffb02e';
    g.font = F(big, 700); g.fillText(r.name, 5, b1);
    g.fillStyle = small ? '#e0932e' : '#c8822a'; g.font = F(rh * 0.29, 400); if (!small || !dotText(g, r.sub, 5, b2, false)) { let x = 5; for (const ch of r.sub) { g.fillText(ch, x, b2); x += Math.max(2, Math.ceil(g.measureText(ch).width + 0.35)); } }   /* (letter by letter on whole dots: spaced by the font at 6 dots high, the c ran into the l - reviews r139) */
    g.textAlign = 'right'; g.fillStyle = r.eta === 'Due' || r.eta === 'In station' ? '#fff1c8' : '#ffb02e';
    g.font = F(big, 700); const room = w - 14 - g.measureText(r.name).width;   /* the time shrinks to the space the line name leaves: 'In station' at full size ran into 'OUTER' (blind reviews r134, both: "garbled, overlapping glyphs") */
    let ep = big; g.font = F(ep, 700); const ew = g.measureText(r.eta).width; if (ew > room) { ep *= room / ew; g.font = F(ep, 700); }
    g.fillText(r.eta, w - 5, two ? b1 : Math.round(cy + rh * 0.17));
    if (two) { g.fillStyle = small ? '#e0932e' : '#c8822a'; g.font = F(rh * 0.29, 400); if (!small || !dotText(g, `unit ${r.unit}`, w - 5, b2, true)) g.fillText(`unit ${r.unit}`, w - 5, b2); }   // which train: small, under the time (never across the name: Hillhead)
  });
}

let _ledBuf = null, _ledOff = null;
const _ledOn = new Map();
/** one lit LED, 8 x 8 canvas px: a round lens, its middle nearly white, a soft spill round it that meets its neighbours' */
function ledDot(r, gn, b) {
  const key = r << 16 | gn << 8 | b; let c = _ledOn.get(key); if (c) return c; if (_ledOn.size > 40) _ledOn.clear();
  c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d'), up = (v, k) => Math.round(v + (255 - v) * k), gr = g.createRadialGradient(6, 6, 0, 6, 6, 6);
  gr.addColorStop(0, `rgb(${up(r, 0.4)},${up(gn, 0.3)},${up(b, 0.2)})`); gr.addColorStop(0.28, `rgb(${up(r, 0.12)},${up(gn, 0.08)},${up(b, 0.03)})`); gr.addColorStop(0.5, `rgb(${r},${gn},${b})`); gr.addColorStop(0.62, `rgba(${r},${gn},${b},0.5)`); gr.addColorStop(0.72, `rgba(${r},${gn},${b},0.24)`); gr.addColorStop(1, `rgba(${r},${gn},${b},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 12, 12); _ledOn.set(key, c); return c;
}
/** Dot-matrix "next train" board: rows = [{ name, sub, eta, unit? }] (eta already formatted: 'Due', '2 min', 'In station', '-'; unit = the fleet number of that train, shown under the time). Drawn as round LEDs, unlit ones faintly visible.
 *  w x h is the board's nominal size, 4 px to an LED; the canvas is taken to twice that, for at 4 px a dot has no room to be round and the lit strokes read as brickwork from under the board. */
export function drawIndicator(g, w, h, rows) {
  const cw = Math.floor(w / 4), ch = Math.floor(h / 4), P = 8, W = cw * P, H = ch * P;
  if (g.canvas.width !== W || g.canvas.height !== H) { g.canvas.width = W; g.canvas.height = H; }
  if (!_ledBuf || _ledBuf.width !== cw || _ledBuf.height !== ch) { _ledBuf = document.createElement('canvas'); _ledBuf.width = cw; _ledBuf.height = ch; _ledOff = null; }
  if (!_ledOff) {   // the board unlit: black louvre, a row of dead lenses each with a glint of the lamps on its upper edge
    _ledOff = document.createElement('canvas'); _ledOff.width = W; _ledOff.height = H; const o = _ledOff.getContext('2d'); o.fillStyle = '#060607'; o.fillRect(0, 0, W, H);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const cx = x * P + 4, cy = y * P + 4; o.fillStyle = '#1a150f'; o.beginPath(); o.arc(cx, cy, 2.7, 0, 6.2832); o.fill(); o.fillStyle = '#2b241b'; o.beginPath(); o.arc(cx, cy - 1, 1.2, 0, 6.2832); o.fill(); }
  }
  const b = _ledBuf.getContext('2d', { willReadFrequently: true }); layoutIndicator(b, cw, ch, rows);
  const px = b.getImageData(0, 0, cw, ch).data;
  g.globalCompositeOperation = 'source-over'; g.drawImage(_ledOff, 0, 0); g.globalCompositeOperation = 'lighten';   /* (added together, neighbouring spills turned amber to lemon) */
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const k = (y * cw + x) * 4; if (px[k + 3] / 255 > 0.42) g.drawImage(ledDot(px[k] & 252, px[k + 1] & 252, px[k + 2] & 252), x * P - 2, y * P - 2); }
  g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#2a2f36'; g.lineWidth = 12; g.strokeRect(6, 6, W - 12, H - 12);
}
