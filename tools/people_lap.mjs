// Skirts, dresses and kilts torn over a seated lap: how much of each one's drawn cloth is stretched far past its made size.
//   node tools/people_lap.mjs [--base URL] [--only a,b] [--all] [--max 0.06]
// Each skirted person who may sit (--all: also those people.js _canSit keeps standing) is seated as the game seats them, on the full model and the simplified one, in the clips a
// skirt is worn in there (sit, sitphone), and drawn from the front, both sides and above with the garment's own vertex shader (bodyfit.js fitLegs included). Per pixel the cloth's
// size here is compared with its size as made (the bind pose), along the worst direction; a hem thrown over the knee is a few triangles drawn out many times over.
// Exit 1 when more than --max of a garment's pixels are drawn out more than 4 times (the shader's old fault: 9 - 32 %; now under 1 %, the piper's kilt 5 %: its pleats spread where
// they pass under him). Serves the models folder unless --base is given. Needs Playwright.
import { createRequire } from 'module';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('--only', null), MAX = +arg('--max', 0.06), ALL = process.argv.includes('--all');
let BASE = arg('--base', null), server = null;
if (!BASE) { const port = 8390 + Math.floor(Math.random() * 50); server = spawn('python3', ['-I', '-m', 'http.server', String(port), '--directory', root], { stdio: 'ignore' }); BASE = `http://localhost:${port}`; await new Promise((r) => setTimeout(r, 1200)); }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const run = async (lod) => {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
  await page.goto(`${BASE}/glasgow-subway/tools/people_view.html?tint=0&luggage=0&cast=0&${lod ? 'forcelod=1' : 'lod=0'}`);
  await page.waitForFunction('window.__ready', null, { timeout: 300000 });
  const err = await page.evaluate('window.__err'); if (err) throw new Error('load: ' + err);
  const rows = await page.evaluate(([only, all]) => {
    const T = window.__THREE, r = window.__renderer, s = window.__scene, c = window.__cam, cr = window.__crowd, W = 400, buf = new Uint8Array(W * W * 4), rows = [];
    r.setPixelRatio(1); r.setSize(W, W, false); s.background = new T.Color(0, 0, 0); c.aspect = 1; c.fov = 30;
    const seat = { seatY: 0.45, y: 0, x: 0, z: 0, yaw: 0 }, sits = (ch) => cr._canSit(ch, seat);
    const stretch = (m0) => { const m = new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false });
      m.onBeforeCompile = (sh, rr) => { m0.onBeforeCompile(sh, rr);
        sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vMade, vWorn;\nvoid main() {').replace('#include <project_vertex>', 'vMade = position; vWorn = transformed;\n#include <project_vertex>');
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vMade, vWorn;\nvoid main() {').replace('#include <dithering_fragment>', `
          vec3 ax = dFdx( vMade ), ay = dFdy( vMade ), bx = dFdx( vWorn ), by = dFdy( vWorn ); float worst = 0.0;   // the largest stretch over the directions of this face
          for ( int i = 0; i < 16; i ++ ) { float a = float( i ) * 0.19635; vec2 d = vec2( cos( a ), sin( a ) ); worst = max( worst, length( bx * d.x + by * d.y ) / max( length( ax * d.x + ay * d.y ), 1e-7 ) ); }
          gl_FragColor = worst > 4.0 ? vec4( 1.0, 0.0, 0.0, 1.0 ) : vec4( 0.0, 1.0, 0.0, 1.0 );`); };
      m.customProgramCacheKey = () => 'lap' + m0.customProgramCacheKey(); return m; };
    for (const ch of cr.chars) {
      if (!cr._skirted(ch) || (only && !only.split(',').includes(ch.id)) || (!all && !sits(ch))) continue;
      for (const cat of ['sit', 'sitphone']) {
        const res = window.__clip(ch.id, cat, 0.3, 0, 0); if (!res || res.err) continue; const p = cr.people[0];
        p.state = 'sit'; cr._skirtSit(p, true); if (cr._seatDraped(ch)) { cr._seatMorph(p, 0); cr._seatMorph(p, 9); }
        p.obj.updateMatrixWorld(true); const h = new T.Vector3(), k = new T.Vector3(); p.obj.getObjectByName('pelvis').getWorldPosition(h); p.obj.getObjectByName('calf_l').getWorldPosition(k); const f = Math.sign(k.z - h.z);
        p.obj.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (o.isSkinnedMesh && m.userData && m.userData.legFit) o.material = stretch(m); else o.visible = false; });
        let red = 0, all_ = 0;
        for (const [x, y, z] of [[0, 0.3, 1.7], [1.7, 0.2, 0.3], [-1.7, 0.2, 0.3], [0, 1.6, 0.7]]) {
          c.position.set(h.x + x, h.y + y, h.z + z * f); c.lookAt(h.x, h.y - 0.1, h.z + 0.2 * f); c.updateProjectionMatrix(); r.render(s, c);
          const gl = r.getContext(); gl.readPixels(0, 0, W, W, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          for (let i = 0; i < buf.length; i += 4) { if (buf[i] > 200 && buf[i + 1] < 60) red++; if (buf[i] < 60 && buf[i + 1] > 200 || buf[i] > 200 && buf[i + 1] < 60) all_++; }
        }
        rows.push({ id: ch.id, cat, torn: all_ ? red / all_ : 1, px: all_ });
      }
    }
    return rows;
  }, [ONLY, ALL]);
  await page.close(); return rows.map((x) => ({ model: lod ? 'far' : 'near', ...x }));
};
let bad = 0;
try {
  const rows = (await Promise.all([run(false), run(true)])).flat();
  for (const x of rows) { const b = x.torn > MAX || x.px < 2000; if (b) bad++; console.log(b ? 'TORN' : 'ok  ', x.id.padEnd(20), x.model.padEnd(5), x.cat.padEnd(9), (x.torn * 100).toFixed(2) + ' %', x.px + ' px'); }
  if (!rows.length) bad++; console.log(`${bad} of ${rows.length} torn`);
} finally { await browser.close(); if (server) server.kill(); }
process.exit(bad ? 1 : 0);
