// Fewer triangles for the made people (people_clachan.mjs) and for the children's new hair (people_rehair.mjs). `use(MeshoptSimplifier)` first: the packages are not in this repository.
let MeshoptSimplifier = null;
export const use = (m) => { MeshoptSimplifier = m; };

/** fewer triangles, the vertices kept being the source's own; open edges stay where they are if `lock` (the skin's pieces meet along them) */
export function thin(p, target, { lock = false, err = 0.004, uv = 0.5 } = {}) {
  if (p.I.length / 3 <= target) return p; const n = p.P.length / 3, ds = Object.values(p.D), S = 5 + ds.length * 3, A = new Float32Array(n * S), w = [0.25, 0.25, 0.25, uv, uv, ...ds.flatMap(() => [6, 6, 6])];
  for (let i = 0; i < n; i++) { A.set([p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2], p.UV[i * 2], p.UV[i * 2 + 1]], i * S); ds.forEach((d, k) => A.set(d.subarray(i * 3, i * 3 + 3), i * S + 5 + k * 3)); }
  const [I] = MeshoptSimplifier.simplifyWithAttributes(p.I, p.P, 3, A, S, w, null, target * 3, err, ['ErrorAbsolute', ...(lock ? ['LockBorder'] : [])]);
  return compact({ ...p, I });
}
export function compact(p) {
  const map = new Int32Array(p.P.length / 3).fill(-1), keep = []; for (const i of p.I) if (map[i] < 0) { map[i] = keep.length; keep.push(i); }
  const take = (a, k) => { const o = new a.constructor(keep.length * k); keep.forEach((i, j) => o.set(a.subarray(i * k, i * k + k), j * k)); return o; };
  return { P: take(p.P, 3), N: take(p.N, 3), UV: take(p.UV, 2), J: take(p.J, 4), W: take(p.W, 4), I: p.I.map((i) => map[i]), D: Object.fromEntries(Object.entries(p.D).map(([k, d]) => [k, take(d, 3)])) };
}
/** hair is thousands of separate ribbons: each is thinned along its length, and if that is not enough whole ribbons go, the smallest and best covered by neighbours first */
export function thinHair(p, target) {
  let q = thin(p, target, { err: 0.0035, uv: 0.15 }); const n = q.P.length / 3, up = new Int32Array(n).map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  if (q.I.length / 3 <= target * 1.05) return q;
  for (let t = 0; t < q.I.length; t += 3) for (const k of [1, 2]) { const a = root(q.I[t]), b = root(q.I[t + k]); if (a !== b) up[a] = b; }
  const by = new Map(); for (let t = 0; t < q.I.length; t += 3) { const r = root(q.I[t]); (by.get(r) || by.set(r, []).get(r)).push(t); }
  const S = [...by.values()], want = target / (q.I.length / 3); let h = 1; const rnd = () => ((h = (h * 48271) % 2147483647) / 2147483647), cut = S.map((ts) => [rnd(), ts]).sort((a, b) => a[0] - b[0]); let left = q.I.length / 3 * want; const I = [];
  for (const [, ts] of cut) { if (left <= 0) break; left -= ts.length; for (const t of ts) I.push(q.I[t], q.I[t + 1], q.I[t + 2]); }
  const grow = Math.min(1.6, 1 / Math.sqrt(want)); q = { ...q, I: Uint32Array.from(I), P: Float32Array.from(q.P) };   // (those left are widened to cover as much)
  const mid = new Map(), done = new Set(); for (const i of q.I) { if (done.has(i)) continue; done.add(i); const k = root(i) + ':' + Math.round(q.UV[i * 2 + 1] * 24), m = mid.get(k) || mid.set(k, [0, 0, 0, 0]).get(k); for (let c = 0; c < 3; c++) m[c] += q.P[i * 3 + c]; m[3]++; }
  for (const i of done) { const m = mid.get(root(i) + ':' + Math.round(q.UV[i * 2 + 1] * 24)); for (let c = 0; c < 3; c++) { const o = m[c] / m[3], d = q.P[i * 3 + c] - o; q.P[i * 3 + c] = o + Math.max(-0.006, Math.min(0.006, d * (grow - 1))) + d; } }
  return compact(q);
}
/** people.js's hair shader (HAIR_KK) greys a colour a little under its pale highlights, which clachan's does not: the colour goes in that much stronger */
export const hairTint = (f) => { const l = f[0] * 0.2126 + f[1] * 0.7152 + f[2] * 0.0722; return [0, 1, 2].map((c) => Math.min(1, Math.max(0, l + (f[c] - l) * 1.6))).concat(1); };
