/* ---------- Shapes (kite lists on the kite grid) ----------
   Recovered by enumerating every polykite up to 10 kites and matching the boundary
   vertex-degree cycles in Table 1 of Jungck & Biswas (2025). Each match is unique. */
const BUILTIN = {
  hat:    { name: 'Hat', kites: [[0,0,0],[0,0,1],[0,0,2],[0,0,3],[0,1,0],[0,1,5],[1,0,3],[1,0,4]] },
  turtle: { name: 'Turtle', kites: [[0,0,0],[0,0,1],[0,0,2],[0,0,5],[0,1,0],[0,1,5],[1,-1,2],[1,-1,3],[1,0,3],[1,0,4]] },
  hare:   { name: 'Hare', kites: [[0,0,0],[0,0,1],[0,0,2],[0,0,5],[0,1,0],[0,1,5],[1,-1,2],[1,0,2],[1,0,3]] },
  red:    { name: 'Red squirrel', kites: [[0,0,0],[0,0,1],[0,0,2],[0,1,3],[0,1,4],[1,0,3]] },
  gray:   { name: 'Gray squirrel', kites: [[0,0,0],[0,0,1],[0,0,2],[0,0,3],[0,1,3],[0,1,4],[1,0,3]] },
};
const shapes = {};
function registerShape(id, name, kites, custom) {
  shapes[id] = { id, name, kites, custom: !!custom, orients: buildOrients(kites) };
}
for (const [id, s] of Object.entries(BUILTIN)) registerShape(id, s.name, s.kites);

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
(store.get('pk.custom') || []).forEach(s => { try { registerShape(s.id, s.name, s.kites, true); } catch (e) {} });

/* ---------- Supertiles: saved groups of tiles ---------- */
let supers = store.get('pk.supers') || [];
const superCache = new Map();
function superParts(sp, r, f) {
  const key = sp.id + '/' + r + '/' + f;
  if (superCache.has(key)) return superCache.get(key);
  const parts = sp.parts.map(p => ({ s: p.s, c: p.c ^ f, kites: p.kites.map(q => xformKite(q[0], q[1], q[2], r, f)) }));
  const all = parts.flatMap(p => p.kites);
  const ci = Math.round(all.reduce((a, q) => a + q[0], 0) / all.length);
  const cj = Math.round(all.reduce((a, q) => a + q[1], 0) / all.length);
  const out = parts.map(p => ({ s: p.s, c: p.c, kites: p.kites.map(([i, j, k]) => [i - ci, j - cj, k]) }));
  superCache.set(key, out);
  return out;
}

/* ---------- App state ---------- */
const st = {
  patch: new Patch(),
  undo: [],
  mode: 'place',
  tool: { kind: 'shape', id: 'hare' },
  r: 0, f: 0,
  sel: new Set(),
  seed: null,
  draft: new Set(),
  log: [],
  runs: [],
  superLog: [],
  hover: null,
  view: { x: 0, y: 0, upp: 0.06 }, // world units per CSS pixel
};
const $ = s => document.querySelector(s);
const svg = $('#board'), gGrid = $('#g-grid'), gTiles = $('#g-tiles'), gOver = $('#g-over');
const NS = 'http://www.w3.org/2000/svg';

function snapshot() { st.undo.push({ tiles: JSON.stringify(st.patch.toJSON()), log: st.log.length }); if (st.undo.length > 60) st.undo.shift(); }
function restore(snap) {
  const p = new Patch();
  for (const t of JSON.parse(snap.tiles)) p.add(t.s, t.k, t.c);
  st.patch = p; st.sel.clear(); st.seed = null; st.log.length = snap.log;
}

/* ---------- Reproducibility ----------
   Every change to the board is logged as an operation. Grow runs store their full
   parameters and seed; the search is capped by step count, not time, so replaying
   the log from an empty board rebuilds the same patch. */
const APP_VERSION = '0.2.2';
const tileOp = parts => parts.map(p => ({ s: p.s, c: p.c, k: p.kites }));
function logOp(op) { st.log.push(op); }
function growOrients(op) {
  const sh = shapes[op.shape];
  return sh.orients.list.filter(o => !op.homo || o.f === op.f).map(o => ({ s: sh.id, o }));
}
function applyOp(patch, op) {
  if (op.op === 'grow') return grow(patch, { orients: growOrients(op), R: op.R, cx: op.cx, cy: op.cy, seed: op.seed, maxSteps: op.maxSteps });
  if (op.op === 'add') op.tiles.forEach(t => patch.add(t.s, t.k, t.c));
  else if (op.op === 'remove') op.at.forEach(q => { const id = patch.occ.get(kkey(...q)); if (id) patch.remove(id); });
  else if (op.op === 'clear') for (const id of [...patch.tiles.keys()]) patch.remove(id);
}
function buildRecord() {
  const used = new Set([...st.patch.tiles.values()].map(t => t.s));
  st.log.forEach(o => o.op === 'grow' && used.add(o.shape));
  return {
    app: 'Polykite Playground', version: APP_VERSION, created: new Date().toISOString(),
    shapes: Object.fromEntries([...used].filter(id => shapes[id]).map(id => [id, { name: shapes[id].name, kites: shapes[id].kites }])),
    log: st.log,
    result: { tiles: st.patch.tiles.size, mirror: [...st.patch.tiles.values()].filter(t => t.c).length, hash: patchHash(st.patch) },
    patch: st.patch.toJSON(),
  };
}
function loadRecord(text) {
  let rec;
  try { rec = JSON.parse(text); } catch (e) { toast('That text is not valid JSON. Paste the whole record.'); return; }
  if (!rec || !Array.isArray(rec.log)) { toast('No operation log found in this record.'); return; }
  for (const [id, sh] of Object.entries(rec.shapes || {})) {
    const same = shapes[id] && normalize(shapes[id].kites).key === normalize(sh.kites).key;
    if (!same) registerShape(id, sh.name + (shapes[id] ? ' (from record)' : ''), sh.kites, true);
  }
  snapshot();
  const p = new Patch();
  for (const op of rec.log) applyOp(p, op);
  const h = patchHash(p), want = rec.result && rec.result.hash;
  st.patch = p; st.log = rec.log.slice(); st.sel.clear(); st.seed = null;
  if (!want) toast(`Replayed ${rec.log.length} steps (${p.tiles.size} tiles). The record has no fingerprint to compare.`);
  else if (h === want) toast(`Reproduced exactly: ${p.tiles.size} tiles, fingerprint ${h}.`);
  else {
    const q = new Patch(); (rec.patch || []).forEach(t => q.add(t.s, t.k, t.c)); st.patch = q;
    toast(`Replay gave fingerprint ${h}, record says ${want}. Showing the saved tiles instead.`);
  }
  fitView();
}

/* ---------- Placement ---------- */
function currentPlacement(px, py) {
  const [hi, hj] = locateHex(px, py);
  if (st.tool.kind === 'shape') {
    const sh = shapes[st.tool.id]; if (!sh) return null;
    const o = orientFor(sh);
    return [{ s: sh.id, c: o.f, kites: placeKites(o, hi - o.ci, hj - o.cj) }];
  }
  const sp = supers.find(s => s.id === st.tool.id); if (!sp) return null;
  return superParts(sp, st.r, st.f).map(p => ({ s: p.s, c: p.c, kites: p.kites.map(([i, j, k]) => [i + hi, j + hj, k]) }));
}
function orientFor(sh) {
  const want = normalize(sh.kites.map(q => xformKite(q[0], q[1], q[2], st.r, st.f))).key;
  return sh.orients.list[sh.orients.byKey.get(want)];
}
function placeAt(px, py) {
  const parts = currentPlacement(px, py); if (!parts) return;
  if (!parts.every(p => st.patch.fits(p.kites))) { toast('That spot overlaps existing tiles.'); return; }
  snapshot();
  const ids = parts.map(p => st.patch.add(p.s, p.kites, p.c));
  logOp({ op: 'add', tiles: tileOp(parts) });
  st.last = { x: px, y: py, ids, logIndex: st.log.length - 1 };
  if (st.tool.kind === 'super') { const [hi, hj] = locateHex(px, py); st.superLog.push({ id: st.tool.id, r: st.r, f: st.f, i: hi, j: hj }); }
  render();
}
function fillLattice() {
  const log = st.superLog.filter(e => e.id === st.tool.id && e.r === st.r && e.f === st.f).slice(-3);
  if (st.tool.kind !== 'super' || log.length < 3) { toast('Place three copies of the selected supertile, same orientation, then fill.'); return; }
  const [a, b, c] = log, v1 = [b.i - a.i, b.j - a.j], v2 = [c.i - a.i, c.j - a.j];
  if (v1[0] * v2[1] - v1[1] * v2[0] === 0) { toast('The three copies are in a line. Place the third one off that line.'); return; }
  snapshot();
  const sp = supers.find(s => s.id === st.tool.id), parts = superParts(sp, st.r, st.f);
  let n = 0; const added = [];
  for (let m = -7; m <= 7; m++) for (let q = -7; q <= 7; q++) {
    const i = a.i + m * v1[0] + q * v2[0], j = a.j + m * v1[1] + q * v2[1];
    const [x, y] = hexC(i, j); if (Math.hypot(x - a.i * 3, y - hexC(a.i, a.j)[1]) > 60) continue;
    const ps = parts.map(p => ({ s: p.s, c: p.c, kites: p.kites.map(([di, dj, k]) => [di + i, dj + j, k]) }));
    if (ps.every(p => st.patch.fits(p.kites))) { ps.forEach(p => { st.patch.add(p.s, p.kites, p.c); added.push(p); }); n++; }
  }
  if (added.length) logOp({ op: 'add', tiles: tileOp(added) });
  toast(n ? `Added ${n} copies along the lattice.` : 'No room for more copies.');
  render();
}

/* Rotate or mirror: if the tile just placed is still on the board, turn it in place. */
function reorient(change) {
  const L = st.last, fresh = L && L.logIndex === st.log.length - 1 && L.ids.every(id => st.patch.tiles.has(id));
  if (!fresh || st.mode !== 'place') { change(); render(); return; }
  const old = L.ids.map(id => st.patch.tiles.get(id));
  L.ids.forEach(id => st.patch.remove(id));
  st.log.pop();
  for (let tries = 0; tries < 12; tries++) {
    change();
    const parts = currentPlacement(L.x, L.y);
    if (parts && parts.every(p => st.patch.fits(p.kites))) {
      L.ids = parts.map(p => st.patch.add(p.s, p.kites, p.c));
      logOp({ op: 'add', tiles: tileOp(parts) }); L.logIndex = st.log.length - 1;
      if (tries) toast('Skipped orientations that overlap neighbouring tiles.');
      render(); return;
    }
  }
  old.forEach(t => st.patch.add(t.s, t.kites, t.c)); logOp({ op: 'add', tiles: old.map(t => ({ s: t.s, c: t.c, k: t.kites })) });
  toast('No other orientation fits in this spot.'); render();
}

/* ---------- Grow ---------- */
function growPatch() {
  const sh = shapes[st.tool.kind === 'shape' ? st.tool.id : 'hare'];
  const homo = $('#homo').checked, step = +$('#radius').value;
  const wantF = st.f;
  const orients = sh.orients.list.filter(o => !homo || o.f === wantF).map(o => ({ s: sh.id, o }));
  // Grow outward: cover the disk that reaches `step` units past the nearest gap from the view center.
  const cx = st.view.x, cy = st.view.y, [hi, hj] = locateHex(cx, cy);
  let gap = Infinity;
  for (let i = hi - 30; i <= hi + 30; i++) for (let j = hj - 32; j <= hj + 32; j++) for (let k = 0; k < 6; k++) {
    if (st.patch.occ.has(kkey(i, j, k))) continue;
    const [x, y] = kiteCen(i, j, k), d = Math.hypot(x - cx, y - cy); if (d < gap) gap = d;
  }
  const R = Math.min((gap === Infinity ? 0 : gap) + step, 60);
  const seedIn = $('#seed').value.trim();
  const seed = seedIn === '' ? Math.floor(Math.random() * 1e9) : (parseInt(seedIn, 10) >>> 0);
  const op = { op: 'grow', shape: sh.id, homo, f: homo ? wantF : null, step, R: +R.toFixed(4), cx: +cx.toFixed(4), cy: +cy.toFixed(4), seed, maxSteps: 300000 };
  snapshot();
  const before = st.patch.tiles.size;
  const res = applyOp(st.patch, op);
  const label = homo ? `same-handed ${sh.name.toLowerCase()}s` : `${sh.name.toLowerCase()}s and mirror images`;
  if (res.status === 'stuck') restore(st.undo.pop());
  else logOp(op);
  st.runs.unshift({ shape: sh.name, homo, seed, R: op.R, status: res.status, added: res.status === 'stuck' ? 0 : st.patch.tiles.size - before, steps: res.steps, hash: patchHash(st.patch) });
  st.runs.length = Math.min(st.runs.length, 12);
  if (res.status === 'stuck') toast(`Search exhausted (seed ${seed}): ${label} cannot cover this disk around the current patch.`);
  else if (res.status === 'timeout') toast(`Stopped on the time limit with ${res.added} tiles added. This run is not reproducible; try a smaller step.`);
  else if (res.status === 'limit') toast(`Stopped at the step cap with ${res.added} tiles added (seed ${seed}).`);
  else toast(`Added ${res.added} ${label} (seed ${seed}).`);
  if (res.added) fitView(); else render();
}

/* ---------- Pointer & view ---------- */
function toWorld(cx, cy) {
  const r = svg.getBoundingClientRect(), v = st.view;
  return [v.x + (cx - r.left - r.width / 2) * v.upp, v.y + (cy - r.top - r.height / 2) * v.upp];
}
const ptrs = new Map(); let drag = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, vx: st.view.x, vy: st.view.y, moved: false };
  else { drag = null; pinch = pinchState(); }
});
let pinch = null;
function pinchState() { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), upp: st.view.upp }; }
svg.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    st.view.upp = clampUpp(pinch.upp * pinch.d / Math.max(d, 1)); render(); return;
  }
  if (drag && ptrs.size === 1) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.moved || Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      st.view.x = drag.vx - dx * st.view.upp; st.view.y = drag.vy - dy * st.view.upp;
      render(); return;
    }
  }
  if (e.pointerType === 'mouse') { st.hover = toWorld(e.clientX, e.clientY); renderOverlay(); }
});
function endPtr(e) {
  const wasClick = drag && !drag.moved && ptrs.size === 1;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (wasClick) click(...toWorld(e.clientX, e.clientY));
  if (!ptrs.size) drag = null;
}
svg.addEventListener('pointerup', endPtr);
svg.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = null; pinch = null; });
svg.addEventListener('pointerleave', () => { st.hover = null; renderOverlay(); });
svg.addEventListener('wheel', e => {
  e.preventDefault();
  const before = toWorld(e.clientX, e.clientY);
  st.view.upp = clampUpp(st.view.upp * Math.exp(e.deltaY * 0.0015));
  const after = toWorld(e.clientX, e.clientY);
  st.view.x += before[0] - after[0]; st.view.y += before[1] - after[1];
  render();
}, { passive: false });
const clampUpp = u => Math.min(0.5, Math.max(0.012, u));

function tileAt(x, y) { return st.patch.occ.get(kkey(...locateKite(x, y))); }
function click(x, y) {
  if (st.mode === 'place') placeAt(x, y);
  else if (st.mode === 'select') {
    const id = tileAt(x, y); if (!id) return;
    st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id); render();
  } else if (st.mode === 'corona') {
    const id = tileAt(x, y); st.seed = id || null; render();
  } else if (st.mode === 'draw') {
    const k = kkey(...locateKite(x, y));
    st.draft.has(k) ? st.draft.delete(k) : st.draft.add(k); render();
  } else if (st.mode === 'erase') {
    const id = tileAt(x, y); if (!id) return; snapshot(); logOp({ op: 'remove', at: [st.patch.tiles.get(id).kites[0]] }); st.patch.remove(id); render();
  }
}

/* ---------- Rendering ---------- */
function polyPath(P) { return 'M' + P.map(p => p[0].toFixed(3) + ' ' + p[1].toFixed(3)).join('L') + 'Z'; }
function segPath(geo) { return geo.boundary.map(k => { const [a, b] = geo.seg.get(k); return `M${a[0].toFixed(3)} ${a[1].toFixed(3)}L${b[0].toFixed(3)} ${b[1].toFixed(3)}`; }).join(''); }
function el(tag, attrs, parent) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
const geoCache = new WeakMap();
function geoOf(t) { if (!geoCache.has(t)) geoCache.set(t, tileGeometry(t.kites)); return geoCache.get(t); }
function colorClass(s) { return BUILTIN[s] ? 'c-' + s : 'c-custom'; }

function render() {
  const r = svg.getBoundingClientRect(), v = st.view;
  const w = r.width * v.upp, h = r.height * v.upp;
  svg.setAttribute('viewBox', `${v.x - w / 2} ${v.y - h / 2} ${w} ${h}`);
  svg.style.setProperty('--sw', (v.upp * 1.6).toFixed(4));
  // grid
  gGrid.replaceChildren();
  const [i0] = locateHex(v.x - w / 2, 0), [i1] = locateHex(v.x + w / 2, 0);
  let d = '', n = 0;
  if (v.upp < 0.2) for (let i = i0 - 1; i <= i1 + 1; i++) {
    const jA = Math.floor((v.y - h / 2 - S3 * i) / (2 * S3)) - 1, jB = Math.ceil((v.y + h / 2 - S3 * i) / (2 * S3)) + 1;
    for (let j = jA; j <= jB; j++) for (let k = 0; k < 6; k++) { if (++n > 9000) break; d += polyPath(kitePoly(i, j, k)); }
  }
  el('path', { d, class: 'grid' }, gGrid);
  // tiles
  gTiles.replaceChildren();
  let co = null;
  if (st.mode === 'corona' && st.seed && st.patch.tiles.has(st.seed)) co = coronas(st.patch, st.seed);
  for (const t of st.patch.tiles.values()) {
    const g = geoOf(t);
    let cls = 'tile ' + colorClass(t.s) + (t.c ? ' mir' : '');
    if (co) { const rg = co.ring.get(t.id); cls = 'tile ' + (rg === undefined ? 'ring-out' : 'ring' + Math.min(rg, 6)); }
    if (st.sel.has(t.id)) cls += ' sel';
    const grp = el('g', { class: cls }, gTiles);
    el('path', { d: g.polys.map(polyPath).join(''), class: 'fill' }, grp);
    el('path', { d: segPath(g), class: 'edge' }, grp);
  }
  renderOverlay();
  renderPanel(co);
}
function renderOverlay() {
  gOver.replaceChildren();
  if (st.mode === 'place' && st.hover) {
    const parts = currentPlacement(...st.hover);
    if (parts) {
      const ok = parts.every(p => st.patch.fits(p.kites));
      for (const p of parts) {
        const g = tileGeometry(p.kites), grp = el('g', { class: 'ghost ' + (ok ? colorClass(p.s) : 'bad') + (p.c ? ' mir' : '') }, gOver);
        el('path', { d: g.polys.map(polyPath).join(''), class: 'fill' }, grp);
        el('path', { d: segPath(g), class: 'edge' }, grp);
      }
    }
  }
  if (st.mode === 'draw' && st.draft.size) {
    const ks = [...st.draft].map(s => s.split(',').map(Number)), g = tileGeometry(ks);
    const grp = el('g', { class: 'draft' }, gOver);
    el('path', { d: g.polys.map(polyPath).join(''), class: 'fill' }, grp);
    el('path', { d: segPath(g), class: 'edge' }, grp);
  }
}

/* ---------- Panel ---------- */
function renderPanel(co) {
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === st.mode));
  document.querySelectorAll('.only').forEach(n => n.hidden = !n.classList.contains('m-' + st.mode));
  // palette
  const pal = $('#palette'); pal.replaceChildren();
  for (const sh of Object.values(shapes)) pal.appendChild(toolButton('shape', sh.id, sh.name, sh.kites.length + ' kites', colorClass(sh.id)));
  const sl = $('#supers'); sl.replaceChildren();
  supers.forEach(sp => sl.appendChild(toolButton('super', sp.id, sp.name, sp.parts.length + ' tiles', 'c-super')));
  $('#supers-empty').hidden = supers.length > 0;
  $('#orient').textContent = `${st.r * 60}°` + (st.f ? ' · mirror image' : '');
  // stats
  const tiles = [...st.patch.tiles.values()], mir = tiles.filter(t => t.c).length;
  $('#stat-tiles').textContent = tiles.length;
  $('#stat-mir').textContent = mir;
  $('#stat-hand').textContent = !tiles.length ? '—' : (mir === 0 || mir === tiles.length) ? 'Homochiral' : 'Heterochiral';
  $('#sel-count').textContent = st.sel.size;
  $('#draft-count').textContent = st.draft.size;
  // corona
  $('#fingerprint').textContent = patchHash(st.patch);
  $('#log-count').textContent = st.log.length;
  $('#runs').innerHTML = st.runs.length ? '<table><thead><tr><th>Tile</th><th class="num">Seed</th><th class="num">Added</th><th>Result</th></tr></thead><tbody>' +
    st.runs.map(r => `<tr><td>${r.shape}${r.homo ? ' · one hand' : ''}</td><td class="num">${r.seed}</td><td class="num">${r.added}</td><td>${{ done: 'covered', stuck: 'exhausted', limit: 'step cap', timeout: 'time limit' }[r.status]}</td></tr>`).join('') + '</tbody></table>'
    : '<p class="muted">No runs yet.</p>';
  const out = $('#corona-out'), info = $('#board-info');
  info.hidden = st.mode !== 'corona';
  if (co) {
    let k = 0; while (k < co.closed.length && co.closed[k]) k++;
    info.innerHTML = `<b>${co.rings[1].length} tiles touch the seed</b> · ${k} closed corona${k === 1 ? '' : 's'}<br><span>` +
      co.rings.slice(1, 5).map((r, n) => `C${n + 1}: ${r.length}${co.closed[n] ? '' : ' open'}`).join(' · ') + '</span>';
  } else info.innerHTML = 'Tap a tile to use it as the seed.';
  if (!co) out.innerHTML = '<p class="muted">Tap a tile to use it as the seed.</p>';
  else {
    const rows = co.rings.slice(1).map((r, n) => `<tr><td><span class="sw ring${Math.min(n + 1, 6)}"></span>Corona ${n + 1}</td><td class="num">${r.length}</td><td>${co.closed[n] ? 'closed' : 'open'}</td></tr>`).join('');
    let k = 0; while (k < co.closed.length && co.closed[k]) k++;
    out.innerHTML = `<table><thead><tr><th>Ring</th><th class="num">Tiles</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="kv"><span>Tiles in corona 1 (this patch)</span><b class="num">${co.rings[1].length}</b></p>
      <p class="kv"><span>Closed coronas in this patch</span><b class="num">${k}</b></p>
      <p class="muted">A corona counts every tile touching the ring inside it, at an edge or a corner. Closed means the tiles fill 360° around every corner of the inner rings. The surround number is the smallest closed corona over all patches, so grow a few patches and compare.</p>`;
  }
}
function toolButton(kind, id, name, meta, cls) {
  const b = document.createElement('button');
  b.className = 'toolbtn'; b.type = 'button';
  b.setAttribute('aria-pressed', st.tool.kind === kind && st.tool.id === id);
  b.innerHTML = `<svg viewBox="-6 -6 12 12" aria-hidden="true" class="${cls}">${miniShape(kind, id)}</svg><span><b>${name}</b><small>${meta}</small></span>`;
  b.onclick = () => { st.tool = { kind, id }; if (st.mode !== 'place') st.mode = 'place'; render(); };
  return b;
}
function miniShape(kind, id) {
  const active = st.tool.kind === kind && st.tool.id === id;
  const parts = kind === 'shape'
    ? [{ kites: active ? shapes[id].kites.map(q => xformKite(q[0], q[1], q[2], st.r, st.f)) : shapes[id].kites, c: active ? st.f : 0 }]
    : (active ? superParts(supers.find(s => s.id === id), st.r, st.f) : supers.find(s => s.id === id).parts);
  const all = parts.flatMap(p => p.kites.map(q => kiteCen(...q)));
  const cx = all.reduce((a, p) => a + p[0], 0) / all.length, cy = all.reduce((a, p) => a + p[1], 0) / all.length;
  const ext = Math.max(...all.map(p => Math.max(Math.abs(p[0] - cx), Math.abs(p[1] - cy)))) + 2.2, s = 5 / ext;
  return parts.map(p => {
    const g = tileGeometry(p.kites), tf = P => P.map(([x, y]) => [(x - cx) * s, (y - cy) * s]);
    const dd = g.boundary.map(k => { const [a, b] = g.seg.get(k).map(q => tf([q])[0]); return `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`; }).join('');
    return `<g class="${p.c ? 'mir' : ''}"><path class="fill" d="${g.polys.map(P => polyPath(tf(P))).join('')}"/><path class="edge" d="${dd}" style="stroke-width:.35"/></g>`;
  }).join('');
}

/* ---------- Controls ---------- */
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { st.mode = b.dataset.mode; render(); });
$('#rot').onclick = () => reorient(() => { st.r = (st.r + 1) % 6; });
$('#flip').onclick = () => reorient(() => { st.f ^= 1; });
$('#undo').onclick = () => { if (st.undo.length) { restore(st.undo.pop()); st.last = null; render(); } };
$('#clear').onclick = () => { if (!st.patch.tiles.size) return; snapshot(); logOp({ op: 'clear' }); st.patch = new Patch(); st.sel.clear(); st.seed = null; st.superLog = []; render(); toast('Board cleared. Undo brings it back.'); };
$('#grow').onclick = growPatch;
$('#radius').oninput = () => $('#radius-out').textContent = $('#radius').value;
$('#fill').onclick = fillLattice;
$('#zin').onclick = () => { st.view.upp = clampUpp(st.view.upp / 1.3); render(); };
$('#zout').onclick = () => { st.view.upp = clampUpp(st.view.upp * 1.3); render(); };
$('#fit').onclick = fitView;
$('#save-super').onclick = () => {
  if (!st.sel.size) { toast('Tap tiles in Select mode first.'); return; }
  const parts = [...st.sel].map(id => st.patch.tiles.get(id)).map(t => ({ s: t.s, c: t.c, kites: t.kites }));
  const id = 'sp' + Date.now().toString(36);
  supers.push({ id, name: 'Supertile ' + (supers.length + 1), parts });
  store.set('pk.supers', supers);
  st.tool = { kind: 'super', id }; st.mode = 'place'; st.sel.clear();
  toast('Saved. Place copies, then use Fill lattice to repeat it.'); render();
};
$('#del-sel').onclick = () => { if (!st.sel.size) return; snapshot(); logOp({ op: 'remove', at: [...st.sel].map(id => st.patch.tiles.get(id).kites[0]) }); st.sel.forEach(id => st.patch.remove(id)); st.sel.clear(); render(); };
$('#clear-draft').onclick = () => { st.draft.clear(); render(); };
$('#save-shape').onclick = () => {
  const ks = [...st.draft].map(s => s.split(',').map(Number));
  if (ks.length < 2) { toast('Tap at least two kites.'); return; }
  const seen = new Set([kkey(...ks[0])]), q = [ks[0]];
  while (q.length) for (const n of kiteNeighbors(...q.pop())) { const k = kkey(...n); if (st.draft.has(k) && !seen.has(k)) { seen.add(k); q.push(n); } }
  if (seen.size !== ks.length) { toast('The kites must form one connected piece.'); return; }
  const name = ($('#shape-name').value || '').trim() || 'Custom ' + (Object.values(shapes).filter(s => s.custom).length + 1);
  const id = 'u' + Date.now().toString(36);
  registerShape(id, name, normalize(ks).rel, true);
  store.set('pk.custom', Object.values(shapes).filter(s => s.custom).map(s => ({ id: s.id, name: s.name, kites: s.kites })));
  st.draft.clear(); st.tool = { kind: 'shape', id }; st.mode = 'place'; $('#shape-name').value = '';
  toast(`Saved ${name} (${ks.length} kites).`); render();
};
$('#copy-record').onclick = async () => {
  const text = JSON.stringify(buildRecord());
  try { await navigator.clipboard.writeText(text); toast('Record copied. Save it as a .json file next to your results.'); }
  catch (e) { const ta = $('#record-io'); ta.value = text; ta.select(); toast('Copy blocked here. The record is in the box; select it and copy.'); }
};
$('#load-record').onclick = () => { const t = $('#record-io').value.trim(); if (!t) { toast('Paste a record into the box first.'); return; } loadRecord(t); };
$('#copy-svg').onclick = async () => {
  const clone = svg.cloneNode(true);
  clone.querySelector('#g-grid').remove(); clone.querySelector('#g-over').remove();
  const src = svg.querySelectorAll('#g-tiles path'), dst = clone.querySelectorAll('#g-tiles path');
  src.forEach((p, n) => { const cs = getComputedStyle(p); dst[n].setAttribute('fill', cs.fill); dst[n].setAttribute('stroke', cs.stroke); dst[n].setAttribute('stroke-width', cs.strokeWidth); dst[n].removeAttribute('class'); });
  clone.setAttribute('xmlns', NS); clone.removeAttribute('style'); clone.removeAttribute('class');
  const text = clone.outerHTML;
  try { await navigator.clipboard.writeText(text); toast('SVG copied. Paste it into a .svg file or Inkscape.'); }
  catch (e) { $('#svg-out').hidden = false; $('#svg-out').value = text; $('#svg-out').select(); toast('Copy blocked here. The SVG is in the box below; select it and copy.'); }
};
document.addEventListener('keydown', e => {
  if (e.target.matches('input, textarea')) return;
  if (e.key === 'r') $('#rot').click();
  else if (e.key === 'f') $('#flip').click();
  else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); $('#undo').click(); }
});
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3800); }
function fitView() {
  const tiles = [...st.patch.tiles.values()];
  if (!tiles.length) { st.view = { x: 0, y: 0, upp: 0.06 }; render(); return; }
  const pts = tiles.flatMap(t => t.kites.map(q => kiteCen(...q)));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const r = svg.getBoundingClientRect();
  st.view.x = (Math.min(...xs) + Math.max(...xs)) / 2; st.view.y = (Math.min(...ys) + Math.max(...ys)) / 2;
  st.view.upp = clampUpp(Math.max((Math.max(...xs) - Math.min(...xs) + 6) / r.width, (Math.max(...ys) - Math.min(...ys) + 6) / r.height));
  render();
}
new ResizeObserver(() => render()).observe(svg);

/* ---------- Opening state: a patch of same-handed hares ---------- */
{ const op = { op: 'grow', shape: 'hare', homo: true, f: 0, step: 15, R: 15, cx: 0, cy: 0, seed: 7, maxSteps: 300000 };
  const res = applyOp(st.patch, op); logOp(op);
  st.runs.push({ shape: 'Hare', homo: true, seed: 7, R: 15, status: res.status, added: st.patch.tiles.size, steps: res.steps, hash: patchHash(st.patch) }); }
requestAnimationFrame(fitView);
