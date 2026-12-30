/* ---------- Kite-grid geometry (deltoidal trihexagonal tiling) ----------
   Hex centers sit on the lattice c(i,j) = (3i, sqrt3*i + 2*sqrt3*j).
   Each hex holds 6 kites; kite k points toward angle 60k degrees.
   A kite has vertices: hex center, edge midpoint (r = sqrt3, angle 60k-30),
   hex vertex (r = 2, angle 60k), edge midpoint (r = sqrt3, angle 60k+30).
   Kite angles: 60 (center), 90, 120 (outer vertex), 90. */
const S3 = Math.sqrt(3), DEG = Math.PI / 180;
const hexC = (i, j) => [3 * i, S3 * i + 2 * S3 * j];
const kkey = (i, j, k) => i + ',' + j + ',' + k;

function kitePoly(i, j, k) {
  const [cx, cy] = hexC(i, j);
  const p = (r, a) => [cx + r * Math.cos(a * DEG), cy + r * Math.sin(a * DEG)];
  return [[cx, cy], p(S3, 60 * k - 30), p(2, 60 * k), p(S3, 60 * k + 30)];
}
function kiteCen(i, j, k) {
  const [cx, cy] = hexC(i, j);
  return [cx + 1.25 * Math.cos(60 * k * DEG), cy + 1.25 * Math.sin(60 * k * DEG)];
}
function locateHex(x, y) {
  let best = null, bd = Infinity;
  const i0 = Math.round(x / 3);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const j0 = Math.round((y - S3 * i) / (2 * S3));
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const [cx, cy] = hexC(i, j), d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bd) { bd = d; best = [i, j]; }
    }
  }
  return best;
}
function locateKite(x, y) {
  const [i, j] = locateHex(x, y), [cx, cy] = hexC(i, j);
  const a = Math.atan2(y - cy, x - cx) / DEG;
  return [i, j, ((Math.round(a / 60) % 6) + 6) % 6];
}
/* Grid symmetry: mirror in the x-axis (f) then rotate by 60r about the origin hex center. */
function xformKite(i, j, k, r, f) {
  let [x, y] = kiteCen(i, j, k);
  if (f) y = -y;
  const a = r * 60 * DEG, c = Math.cos(a), s = Math.sin(a);
  return locateKite(x * c - y * s, x * s + y * c);
}
function normalize(kites) {
  const l = kites.map(q => q.slice()).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const i0 = l[0][0], j0 = l[0][1];
  const rel = l.map(([i, j, k]) => [i - i0, j - j0, k]);
  return { rel, i0, j0, key: rel.map(q => q.join(',')).join(';') };
}
/* All distinct placements of a shape up to translation: 6 rotations x 2 reflections. */
function buildOrients(kites) {
  const out = [], seen = new Map();
  for (let f = 0; f < 2; f++) for (let r = 0; r < 6; r++) {
    const n = normalize(kites.map(([i, j, k]) => xformKite(i, j, k, r, f)));
    if (seen.has(n.key)) continue;
    const ci = Math.round(n.rel.reduce((s, q) => s + q[0], 0) / n.rel.length);
    const cj = Math.round(n.rel.reduce((s, q) => s + q[1], 0) / n.rel.length);
    seen.set(n.key, out.length);
    out.push({ r, f, kites: n.rel, ci, cj, key: n.key });
  }
  return { list: out, byKey: seen };
}
function edgeKey(a, b) {
  const s = p => Math.round(p[0] * 1000) / 1000 + ':' + Math.round(p[1] * 1000) / 1000;
  const A = s(a), B = s(b);
  return A < B ? A + '|' + B : B + '|' + A;
}
const nbrCache = new Map();
function kiteNeighbors(i, j, k) {
  const key = kkey(i, j, k);
  if (nbrCache.has(key)) return nbrCache.get(key);
  const P = kitePoly(i, j, k), C = kiteCen(i, j, k), out = [];
  for (let e = 0; e < 4; e++) {
    const a = P[e], b = P[(e + 1) % 4], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = [m[0] - C[0], m[1] - C[1]], L = Math.hypot(d[0], d[1]);
    out.push(locateKite(m[0] + d[0] / L * 0.08, m[1] + d[1] / L * 0.08));
  }
  nbrCache.set(key, out);
  return out;
}
/* Boundary of a tile: kite edges used once. */
function tileGeometry(kites) {
  const polys = kites.map(q => kitePoly(...q)), cnt = new Map(), seg = new Map();
  for (const P of polys) for (let e = 0; e < 4; e++) {
    const a = P[e], b = P[(e + 1) % 4], kk = edgeKey(a, b);
    cnt.set(kk, (cnt.get(kk) || 0) + 1); seg.set(kk, [a, b]);
  }
  const boundary = [];
  for (const [kk, n] of cnt) if (n === 1) boundary.push(kk);
  return { polys, boundary, seg };
}

/* ---------- Patch state ---------- */
class Patch {
  constructor() { this.tiles = new Map(); this.occ = new Map(); this.nextId = 1; }
  clone() { const p = new Patch(); for (const t of this.tiles.values()) p.add(t.s, t.kites, t.c); return p; }
  fits(kites) { return kites.every(q => !this.occ.has(kkey(...q))); }
  add(s, kites, c) {
    if (!this.fits(kites)) return null;
    const id = this.nextId++;
    this.tiles.set(id, { id, s, kites, c });
    for (const q of kites) this.occ.set(kkey(...q), id);
    return id;
  }
  remove(id) {
    const t = this.tiles.get(id); if (!t) return;
    for (const q of t.kites) this.occ.delete(kkey(...q));
    this.tiles.delete(id);
  }
  toJSON() { return [...this.tiles.values()].map(t => ({ s: t.s, c: t.c, k: t.kites })); }
}
const placeKites = (o, i, j) => o.kites.map(([di, dj, k]) => [di + i, dj + j, k]);

/* ---------- Patch growth by backtracking ----------
   Repeatedly covers the uncovered kite nearest the center (inside radius R),
   trying every placement of every allowed tile; backtracks on dead ends.
   A placement is rejected early if it leaves a neighbouring kite uncoverable. */
function grow(patch, opts) {
  const { orients, R, cx, cy, budgetMs = 8000, maxSteps = 300000, seed = 1 } = opts;
  let rnd = seed >>> 0 || 1;
  const rand = () => (rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296;
  const region = [];
  const [hi, hj] = locateHex(cx, cy), span = Math.ceil(R / 3) + 2;
  for (let i = hi - span; i <= hi + span; i++) for (let j = hj - span - 2; j <= hj + span + 2; j++)
    for (let k = 0; k < 6; k++) {
      const [x, y] = kiteCen(i, j, k), d = Math.hypot(x - cx, y - cy);
      if (d <= R) region.push({ i, j, k, d });
    }
  region.sort((a, b) => a.d - b.d);
  const inRegion = new Set(region.map(q => kkey(q.i, q.j, q.k)));
  const byK = [[], [], [], [], [], []];
  for (const { s, o } of orients) o.kites.forEach((q, n) => byK[q[2]].push({ s, o, q }));
  const cands = (t, firstOnly) => {
    const out = [];
    for (const { s, o, q } of byK[t[2]]) {
      const ks = placeKites(o, t[0] - q[0], t[1] - q[1]);
      if (patch.fits(ks)) { out.push({ s, ks, c: o.f }); if (firstOnly) return out; }
    }
    return out;
  };
  const nextTarget = () => { for (const q of region) if (!patch.occ.has(kkey(q.i, q.j, q.k))) return [q.i, q.j, q.k]; return null; };
  const tryPlace = c => {
    const id = patch.add(c.s, c.ks, c.c);
    if (id === null) return null;
    for (const q of c.ks) for (const n of kiteNeighbors(...q)) {
      const nk = kkey(...n);
      if (inRegion.has(nk) && !patch.occ.has(nk) && cands(n, true).length === 0) { patch.remove(id); return null; }
    }
    return id;
  };
  const stack = [], t0 = performance.now();
  let steps = 0, status = 'done';
  const shuffle = a => { for (let n = a.length - 1; n > 0; n--) { const m = Math.floor(rand() * (n + 1)); [a[n], a[m]] = [a[m], a[n]]; } return a; };
  outer: for (;;) {
    if (++steps > maxSteps) { status = 'limit'; break; } // deterministic cap, so a seed always gives the same patch
    if (steps % 64 === 0 && performance.now() - t0 > budgetMs) { status = 'timeout'; break; }
    const t = nextTarget();
    if (!t) break;
    const list = shuffle(cands(t, false));
    let placed = false;
    for (let n = 0; n < list.length; n++) {
      const id = tryPlace(list[n]);
      if (id !== null) { stack.push({ list, n, id }); placed = true; break; }
    }
    if (placed) continue;
    for (;;) { // backtrack
      const top = stack.pop();
      if (!top) { status = 'stuck'; break outer; }
      patch.remove(top.id);
      for (let n = top.n + 1; n < top.list.length; n++) {
        const id = tryPlace(top.list[n]);
        if (id !== null) { stack.push({ list: top.list, n, id }); continue outer; }
      }
    }
  }
  return { status, added: stack.length, steps };
}

/* ---------- Coronas ----------
   Corona r = every tile that touches corona r-1 (along an edge or at a single vertex)
   and is not already counted. Corona r is closed when, at every vertex on the outer
   boundary of coronas 0..r-1, the tiles of coronas 0..r fill the full 360 degrees,
   so the inner patch sits in the interior of the union (the Heesch condition). */
const KITE_ANGLE = [60, 90, 120, 90]; // at hex center, edge midpoint, hex vertex, edge midpoint
const vkey = p => Math.round(p[0] * 1000) / 1000 + ':' + Math.round(p[1] * 1000) / 1000;
function tileVertices(kites) {
  const ang = new Map();
  for (const q of kites) kitePoly(...q).forEach((p, n) => { const k = vkey(p); ang.set(k, (ang.get(k) || 0) + KITE_ANGLE[n]); });
  return ang; // vertex -> angle covered by this tile
}
function coronas(patch, seedId, maxRing = 10) {
  const vt = new Map(), vtx = new Map();
  for (const t of patch.tiles.values()) {
    const a = tileVertices(t.kites); vtx.set(t.id, a);
    for (const [v, deg] of a) if (deg < 360) { if (!vt.has(v)) vt.set(v, []); vt.get(v).push(t.id); }
  }
  const ring = new Map([[seedId, 0]]), rings = [[seedId]];
  for (let r = 1; r <= maxRing; r++) {
    const next = new Set();
    for (const id of rings[r - 1]) for (const [v, deg] of vtx.get(id))
      if (deg < 360) for (const o of vt.get(v)) if (!ring.has(o)) next.add(o);
    if (!next.size) break;
    for (const o of next) ring.set(o, r);
    rings.push([...next]);
  }
  const closed = [], sum = new Map();
  const addRing = q => { for (const id of rings[q]) for (const [v, deg] of vtx.get(id)) sum.set(v, (sum.get(v) || 0) + deg); };
  addRing(0);
  for (let r = 1; r < rings.length; r++) {
    const open = [...sum].filter(([, deg]) => deg < 360).map(([v]) => v); // boundary of coronas 0..r-1
    addRing(r);
    closed.push(open.every(v => sum.get(v) >= 360));
  }
  return { ring, rings, closed };
}

/* Order-independent fingerprint of a patch: FNV-1a over the sorted tile kite lists. */
function patchHash(patch) {
  const keys = [...patch.tiles.values()].map(t => t.s + (t.c ? '*' : '') + ':' + t.kites.map(q => q.join(',')).sort().join(';')).sort();
  let h = 0x811c9dc5;
  for (const ch of keys.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
if (typeof module !== 'undefined') module.exports = { S3, hexC, kitePoly, kiteCen, locateHex, locateKite, xformKite, normalize, buildOrients, tileGeometry, kiteNeighbors, Patch, placeKites, grow, coronas, kkey, edgeKey, patchHash };
