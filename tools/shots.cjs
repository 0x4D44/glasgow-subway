const { chromium } = require('playwright');
// node shots.cjs outdir [names...]  - the fixed review shot set. SHOT_Q=made=0 adds to every page's query (a before / after pair from one tree); SHOT_SEED=n seeds Math.random (who arrives, and when) and picks the crowd: 1 is the usual one
const SHOTS = [
  ['01_hall_hillhead', 'mode=walk&station=hillhead&line=outer', 0, ''],
  ['02_hall_kelvinbridge', 'mode=walk&station=kelvinbridge&line=outer', 25, 'S.sim.look.pitch = -0.12;'],
  ['03_hall_govan', 'mode=walk&station=govan&line=inner', 0, ''],
  ['04_hall_stenoch', 'mode=walk&station=st-enoch&line=outer', 0, ''],
  ['05_saloon_tunnel', 'mode=ride&station=hillhead&line=outer', 45, ''],
  ['06_saloon_station', 'mode=ride&station=partick&line=outer', 0, ''],
  ['07_cab_tunnel', 'mode=drive&station=hillhead&line=outer', 45, 'S.sim.look.pitch = -0.1;'],
  ['08_cab_station', 'mode=drive&station=st-enoch&line=outer', 0, 'S.sim.look.pitch = -0.1;'],
  ['10_train_platform', 'mode=ride&station=partick&line=outer', 0, 'let g = 0; while (!(S.svc().phase === "station" && S.svc().doorsOpen) && g++ < 6000) S.ff(0.5, 0.1); S.sim._alight(); await new Promise(r => setTimeout(r, 800)); { const w = S.sim.walker; w.place(w.x - Math.sin(w.yaw) * 1.6, w.z - Math.cos(w.yaw) * 1.6, w.yaw); } S.sim.look.yaw = S.sim.walker.yaw + Math.PI - 0.75; S.sim.look.pitch = -0.06;'],
  ['09_street', 'mode=walk&station=hillhead&line=outer', 0, 'await S.sim.enterStreet()'],
];
(async () => {
  const [out, ...only] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  for (const [name, q, ff, js] of SHOTS) {
    if (only.length && !only.some((o) => name.startsWith(o))) continue;
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    if (process.env.SHOT_SEED) await p.addInitScript((n) => { let a = n | 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      let S; Object.defineProperty(window, '__sim', { configurable: true, get: () => S, set: (v) => { S = v; if (v && v.sim) { v.sim._visits = (n - 1) * 5; for (const tv of Object.values(v.sim.views || {})) tv.trip = (n - 1) * 5; } } });   // (each station's crowd has its own dice, by its name and the count of visits)
    }, +process.env.SHOT_SEED);
    const msgs = []; p.on('pageerror', e => msgs.push('ERR ' + e.message));
    await p.goto(`http://127.0.0.1:8631/glasgow-subway/tools/test_sim.html?${q}${process.env.SHOT_Q ? '&' + process.env.SHOT_Q : ''}`);
    await p.waitForFunction('window.__sim && window.__sim.svc && window.__sim.svc()', null, { timeout: 120000 });
    await p.waitForTimeout(15000);
    await p.evaluate(() => window.__sim.sim.peopleFull);   // (the full-detail people are in: drawn in software they can take over a minute, and a shot taken before had the far models close up)
    await p.evaluate(async ([ff, js]) => { const S = window.__sim; if (+ff) { S.ato(true); S.ff(+ff, 0.05); } if (js) await eval('(async()=>{' + js + '})()'); S.sync(); await new Promise(r => setTimeout(r, 5000)); }, [ff, js]);
    await p.waitForTimeout(4000);
    await p.addStyleTag({ content: '#hud{display:none!important}' }).catch(() => {});
    await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, msgs.slice(0, 3).join(' | ') || 'ok'); await p.close();
  }
  await b.close();
})();
