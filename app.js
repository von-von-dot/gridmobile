// ============================================================
// Widmer Grid — Advanced v3 (fixed + improved)
// ============================================================

const canvas = document.getElementById("canvas");
const ctx    = canvas.getContext("2d");

// ── DOM refs ─────────────────────────────────────────────────
const els = {
  cols:       document.getElementById("cols"),
  rows:       document.getElementById("rows"),
  margin:     document.getElementById("margin"),
  showGrid:   document.getElementById("showGrid"),
  snap:       document.getElementById("snap"),

  toolSeg:    document.getElementById("toolSeg"),
  symV:       document.getElementById("symV"),
  symH:       document.getElementById("symH"),

  radius:     document.getElementById("radius"),
  fusion:     document.getElementById("fusion"),
  iso:        document.getElementById("iso"),
  res:        document.getElementById("res"),
  simplify:   document.getElementById("simplify"),
  smooth:     document.getElementById("smooth"),
  showAnchors:document.getElementById("showAnchors"),

  colsVal:    document.getElementById("colsVal"),
  rowsVal:    document.getElementById("rowsVal"),
  marginVal:  document.getElementById("marginVal"),
  radiusVal:  document.getElementById("radiusVal"),
  fusionVal:  document.getElementById("fusionVal"),
  isoVal:     document.getElementById("isoVal"),
  resVal:     document.getElementById("resVal"),
  simplifyVal:document.getElementById("simplifyVal"),
  smoothVal:  document.getElementById("smoothVal"),

  btnUndo:    document.getElementById("btnUndo"),
  btnRedo:    document.getElementById("btnRedo"),
  btnSave:    document.getElementById("btnSave"),
  btnLoad:    document.getElementById("btnLoad"),
  fileLoad:   document.getElementById("fileLoad"),
  btnClear:   document.getElementById("btnClear"),
  btnExportSvg:document.getElementById("btnExportSvg"),
  btnExportPng:document.getElementById("btnExportPng"),
  status:     document.getElementById("status"),
};

// ── State ─────────────────────────────────────────────────────
const state = {
  mode:   "point",   // point | fusionVisual | metaball | pixel
  points: [],
  pixels: new Set(),
};

// ── History (undo/redo) ───────────────────────────────────────
const history = { undo: [], redo: [], max: 120 };

function snapshot() {
  return {
    mode:   state.mode,
    points: state.points.map(p => ({ x: p.x, y: p.y })),
    pixels: Array.from(state.pixels),
  };
}

function restore(snap) {
  state.mode   = snap.mode;
  state.points = snap.points.map(p => ({ x: p.x, y: p.y }));
  state.pixels = new Set(snap.pixels);
  syncModeButtons(state.mode);
  updateUndoRedoUI();
  draw();
}

function pushUndo() {
  history.undo.push(snapshot());
  if (history.undo.length > history.max) history.undo.shift();
  history.redo = [];
  updateUndoRedoUI();
}

function doUndo() {
  if (!history.undo.length) return;
  history.redo.push(snapshot());
  restore(history.undo.pop());
}

function doRedo() {
  if (!history.redo.length) return;
  history.undo.push(snapshot());
  restore(history.redo.pop());
}

function updateUndoRedoUI() {
  if (els.btnUndo) els.btnUndo.disabled = history.undo.length === 0;
  if (els.btnRedo) els.btnRedo.disabled = history.redo.length === 0;
}

function syncModeButtons(mode) {
  els.toolSeg.querySelectorAll("button").forEach(b =>
    b.classList.toggle("active", b.dataset.mode === mode)
  );
}

// ── Helpers ───────────────────────────────────────────────────
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function dist(a, b)      { return Math.hypot(a.x - b.x, a.y - b.y); }

function updateVals() {
  els.colsVal.textContent    = els.cols.value;
  els.rowsVal.textContent    = els.rows.value;
  els.marginVal.textContent  = els.margin.value;
  els.radiusVal.textContent  = els.radius.value;
  els.fusionVal.textContent  = els.fusion.value;
  els.isoVal.textContent     = (+els.iso.value).toFixed(2);
  els.resVal.textContent     = els.res.value;
  els.simplifyVal.textContent= els.simplify.value;
  els.smoothVal.textContent  = (+els.smooth.value).toFixed(2);
}

// ── Grid ──────────────────────────────────────────────────────
// FIX: y-axis now uses rows, not cols, for correct non-square grid geometry
function grid() {
  const cols   = +els.cols.value;
  const rows   = +els.rows.value;
  const margin = +els.margin.value;
  const cell   = canvas.width / cols;
  const rowH   = canvas.height / rows;
  const inner  = {
    x0: margin * cell,
    y0: margin * rowH,
    x1: (cols - margin) * cell,
    y1: (rows - margin) * rowH,
  };
  return { cols, rows, margin, cell, rowH, inner };
}

function drawGrid(g) {
  ctx.save();
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth   = 1;
  for (let i = 0; i <= g.cols; i++) {
    const x = i * g.cell;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let j = 0; j <= g.rows; j++) {
    const y = j * g.rowH;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }
  if (g.margin > 0) {
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth   = 2;
    ctx.strokeRect(
      g.inner.x0, g.inner.y0,
      g.inner.x1 - g.inner.x0,
      g.inner.y1 - g.inner.y0
    );
  }
  ctx.restore();
}

// ── Canvas position (scroll-safe) ────────────────────────────
function getCanvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  const sx   = canvas.width  / rect.width;
  const sy   = canvas.height / rect.height;
  return {
    x: (evt.clientX - rect.left) * sx,
    y: (evt.clientY - rect.top)  * sy,
  };
}

// ── Inner bounds ──────────────────────────────────────────────
function inInnerPoint(p, g) {
  return p.x >= g.inner.x0 && p.x <= g.inner.x1 &&
         p.y >= g.inner.y0 && p.y <= g.inner.y1;
}
function inInnerCell(c, r, g) {
  return c >= g.margin && c <= g.cols - 1 - g.margin &&
         r >= g.margin && r <= g.rows - 1 - g.margin;
}

// ── Symmetry ──────────────────────────────────────────────────
function applySymmetryPoints(p) {
  const out = [p];
  const cx  = canvas.width  / 2;
  const cy  = canvas.height / 2;
  if (els.symV.checked) out.push({ x: 2 * cx - p.x, y: p.y });
  if (els.symH.checked) out.push({ x: p.x, y: 2 * cy - p.y });
  if (els.symV.checked && els.symH.checked)
    out.push({ x: 2 * cx - p.x, y: 2 * cy - p.y });
  const dedup = [];
  for (const q of out) {
    if (!dedup.some(t => Math.hypot(t.x - q.x, t.y - q.y) < 0.5)) dedup.push(q);
  }
  return dedup;
}

function applySymmetryCells(c, r, g) {
  const out = [{ c, r }];
  const vc  = (g.cols - 1) - c;
  const vr  = (g.rows - 1) - r;
  if (els.symV.checked) out.push({ c: vc, r });
  if (els.symH.checked) out.push({ c, r: vr });
  if (els.symV.checked && els.symH.checked) out.push({ c: vc, r: vr });
  const dedup = [];
  for (const t of out) {
    if (!dedup.some(u => u.c === t.c && u.r === t.r)) dedup.push(t);
  }
  return dedup;
}

// ── Point / pixel add/remove ──────────────────────────────────
function addPointAt(p, g) {
  if (!inInnerPoint(p, g)) return;
  const tol = Math.max(6, g.cell * 0.25);
  if (state.points.some(q => Math.hypot(q.x - p.x, q.y - p.y) <= tol)) return;
  state.points.push(p);
}

function erasePointAt(p, g) {
  const tol = Math.max(8, g.cell * 0.30);
  for (let i = state.points.length - 1; i >= 0; i--) {
    if (Math.hypot(state.points[i].x - p.x, state.points[i].y - p.y) <= tol) {
      state.points.splice(i, 1);
      return;
    }
  }
}

// ── Metaballs — scalar field ──────────────────────────────────
function fieldValue(x, y, r, fusion) {
  let v = 0;
  const rr  = r + fusion;
  const rr2 = rr * rr;
  for (const p of state.points) {
    const dx = x - p.x, dy = y - p.y;
    const d2 = dx * dx + dy * dy + 1e-6;
    v += rr2 / d2;
  }
  return v;
}

// ── Marching squares ──────────────────────────────────────────
function marchingSquares(g) {
  if (!state.points.length) return [];
  const iso    = +els.iso.value;
  const r      = +els.radius.value;
  const fusion = +els.fusion.value;
  const res    = +els.res.value;
  const step   = Math.max(2, Math.round(g.cell * (12 / res)));

  const x0   = g.inner.x0, y0 = g.inner.y0;
  const x1   = g.inner.x1, y1 = g.inner.y1;
  const cols = Math.ceil((x1 - x0) / step);
  const rows = Math.ceil((y1 - y0) / step);

  if (cols <= 0 || rows <= 0) return [];

  const gridVals = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) {
    const y = y0 + j * step;
    for (let i = 0; i <= cols; i++) {
      gridVals[j * (cols + 1) + i] = fieldValue(x0 + i * step, y, r, fusion);
    }
  }

  function interp(p1, p2, v1, v2) {
    const t = (iso - v1) / (v2 - v1 + 1e-9);
    return { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
  }

  const segs = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * step, y = y0 + j * step;
      const a = { x, y }, b = { x: x + step, y };
      const c = { x: x + step, y: y + step }, d = { x, y: y + step };
      const va = gridVals[j * (cols + 1) + i];
      const vb = gridVals[j * (cols + 1) + (i + 1)];
      const vc = gridVals[(j + 1) * (cols + 1) + (i + 1)];
      const vd = gridVals[(j + 1) * (cols + 1) + i];
      const ia = va >= iso ? 1 : 0, ib = vb >= iso ? 1 : 0;
      const ic = vc >= iso ? 1 : 0, id = vd >= iso ? 1 : 0;
      const idx = (ia << 3) | (ib << 2) | (ic << 1) | id;
      if (idx === 0 || idx === 15) continue;
      const pAB = interp(a, b, va, vb), pBC = interp(b, c, vb, vc);
      const pCD = interp(c, d, vc, vd), pDA = interp(d, a, vd, va);
      switch (idx) {
        case 1:  segs.push([pDA, pCD]); break;
        case 2:  segs.push([pCD, pBC]); break;
        case 3:  segs.push([pDA, pBC]); break;
        case 4:  segs.push([pAB, pBC]); break;
        case 5:  segs.push([pAB, pDA]); segs.push([pBC, pCD]); break;
        case 6:  segs.push([pAB, pCD]); break;
        case 7:  segs.push([pAB, pDA]); break;
        case 8:  segs.push([pAB, pDA]); break;
        case 9:  segs.push([pAB, pCD]); break;
        case 10: segs.push([pAB, pBC]); segs.push([pDA, pCD]); break;
        case 11: segs.push([pAB, pBC]); break;
        case 12: segs.push([pDA, pBC]); break;
        case 13: segs.push([pCD, pBC]); break;
        case 14: segs.push([pDA, pCD]); break;
      }
    }
  }
  return segs;
}

// ── Segment linking ───────────────────────────────────────────
// FIX: guard = segs.length * 2 (prevents near-infinite loop on complex meshes)
function linkSegments(segs) {
  if (!segs.length) return [];
  const key   = p => `${Math.round(p.x * 2) / 2},${Math.round(p.y * 2) / 2}`;
  const map   = new Map();
  for (const [p1, p2] of segs) {
    const k1 = key(p1), k2 = key(p2);
    if (!map.has(k1)) map.set(k1, []);
    if (!map.has(k2)) map.set(k2, []);
    map.get(k1).push(p2);
    map.get(k2).push(p1);
  }
  const used    = new Set();
  const polys   = [];
  const edgeKey = (a, b) => key(a) + "|" + key(b);
  const guard   = segs.length * 2 + 100;

  for (const [p1, p2] of segs) {
    const ek = edgeKey(p1, p2), rk = edgeKey(p2, p1);
    if (used.has(ek) || used.has(rk)) continue;

    const poly = [p1];
    let prev = p1, cur = p2;
    used.add(ek);

    for (let g = 0; g < guard; g++) {
      poly.push(cur);
      const neigh = map.get(key(cur)) || [];
      let next = null;
      for (const n of neigh) {
        if (Math.hypot(n.x - prev.x, n.y - prev.y) < 0.75) continue;
        const e = edgeKey(cur, n), r = edgeKey(n, cur);
        if (used.has(e) || used.has(r)) continue;
        next = n; used.add(e); break;
      }
      if (!next) break;
      prev = cur; cur = next;
      if (Math.hypot(cur.x - p1.x, cur.y - p1.y) < 1.0 && poly.length > 6) {
        poly.push({ ...p1 });
        break;
      }
    }
    if (poly.length > 4) {
      const a = poly[0], b = poly[poly.length - 1];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 1.5) poly.push({ ...a });
      polys.push(poly);
    }
  }
  return polys;
}

// ── RDP simplify (iterative to avoid stack overflow) ─────────
function simplifyRDP(pts, eps) {
  if (pts.length < 4) return pts;

  function perpDist(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  // FIX: iterative version avoids call-stack overflow on very large polygons
  const stack = [[0, pts.length - 1]];
  const keep  = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;

  while (stack.length) {
    const [first, last] = stack.pop();
    if (last - first < 2) continue;
    let maxD = 0, maxI = first;
    for (let i = first + 1; i < last; i++) {
      const d = perpDist(pts[i], pts[first], pts[last]);
      if (d > maxD) { maxD = d; maxI = i; }
    }
    if (maxD > eps) {
      keep[maxI] = 1;
      stack.push([first, maxI], [maxI, last]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// ── Chaikin smoothing (FIX: guard on empty/tiny arrays) ──────
function chaikin(pts, iterations, amount) {
  if (!pts || pts.length < 2) return pts || [];
  let p = pts.slice();
  for (let it = 0; it < iterations; it++) {
    if (p.length < 2) break;
    const out = [];
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i], p1 = p[i + 1];
      const t0 = 0.25 + 0.25 * amount;
      const t1 = 0.75 - 0.25 * amount;
      out.push(
        { x: p0.x + (p1.x - p0.x) * t0, y: p0.y + (p1.y - p0.y) * t0 },
        { x: p0.x + (p1.x - p0.x) * t1, y: p0.y + (p1.y - p0.y) * t1 }
      );
    }
    if (out.length) out.push({ ...out[0] });
    p = out;
  }
  return p;
}

function computeMetaballPolys(g) {
  const segs   = marchingSquares(g);
  const polys  = linkSegments(segs);
  const simp   = +els.simplify.value;
  const smooth = +els.smooth.value;
  const eps    = (simp / 12) * g.cell * 0.9;
  const out    = [];

  for (let poly of polys) {
    if (eps > 0.01) {
      poly = simplifyRDP(poly, eps);
      if (poly.length > 1) {
        const a = poly[0], b = poly[poly.length - 1];
        if (Math.hypot(a.x - b.x, a.y - b.y) > 1.5) poly.push({ ...a });
      }
    }
    if (smooth > 0 && poly.length >= 2) {
      const iters = smooth > 0.66 ? 2 : 1;
      poly = chaikin(poly, iters, smooth);
    }
    if (poly.length >= 3) out.push(poly);
  }
  return out;
}

// ── Fusion visuelle (raster) ──────────────────────────────────
// FIX: offscreen canvases resized dynamically — never stale after resize
const _fv = {
  off:  document.createElement("canvas"),
  mask: document.createElement("canvas"),
};

function ensureFVSize() {
  if (_fv.off.width !== canvas.width || _fv.off.height !== canvas.height) {
    _fv.off.width = _fv.mask.width   = canvas.width;
    _fv.off.height = _fv.mask.height = canvas.height;
  }
}

function isoToAlphaThreshold(iso) {
  const t = (iso - 0.5) / 2.0;
  return Math.round(60 + clamp(t, 0, 1) * 160);
}

function computeFusionVisualMask(g) {
  ensureFVSize();
  const o = _fv.off.getContext("2d");
  o.clearRect(0, 0, _fv.off.width, _fv.off.height);
  o.fillStyle = "#000";
  const r = +els.radius.value;
  for (const p of state.points) {
    o.beginPath(); o.arc(p.x, p.y, r, 0, Math.PI * 2); o.fill();
  }
  const m = _fv.mask.getContext("2d");
  m.clearRect(0, 0, _fv.mask.width, _fv.mask.height);
  m.save();
  m.filter = `blur(${(+els.fusion.value).toFixed(2)}px)`;
  m.drawImage(_fv.off, 0, 0);
  m.restore();

  // FIX: clamp getImageData region to canvas bounds (avoids crash on non-square grids)
  const ix = Math.max(0, Math.floor(g.inner.x0));
  const iy = Math.max(0, Math.floor(g.inner.y0));
  const iw = Math.min(_fv.mask.width  - ix, Math.ceil(g.inner.x1 - g.inner.x0));
  const ih = Math.min(_fv.mask.height - iy, Math.ceil(g.inner.y1 - g.inner.y0));

  if (iw <= 0 || ih <= 0) return _fv.mask;

  const img  = m.getImageData(ix, iy, iw, ih);
  const data = img.data;
  const thr  = isoToAlphaThreshold(+els.iso.value);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] >= thr) {
      data[i] = 11; data[i + 1] = 13; data[i + 2] = 18; data[i + 3] = 255;
    } else {
      data[i + 3] = 0;
    }
  }
  m.putImageData(img, ix, iy);
  return _fv.mask;
}

// ── Render ────────────────────────────────────────────────────
function draw() {
  const g = grid();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (els.showGrid.checked) drawGrid(g);
  ctx.fillStyle = "#0b0d12";

  if (state.mode === "pixel") {
    for (const k of state.pixels) {
      const [c, r] = k.split(",").map(Number);
      ctx.fillRect(c * g.cell, r * g.rowH, g.cell, g.rowH);
    }
    els.status.textContent = `${state.pixels.size} pixel${state.pixels.size > 1 ? "s" : ""}`;
    return;
  }

  if (state.mode === "point") {
    const r = +els.radius.value;
    for (const p of state.points) {
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    els.status.textContent = `${state.points.length} point${state.points.length > 1 ? "s" : ""}`;
    return;
  }

  if (state.mode === "fusionVisual") {
    const mask = computeFusionVisualMask(g);
    ctx.drawImage(mask, 0, 0);
    els.status.textContent = `${state.points.length} point${state.points.length > 1 ? "s" : ""}`;
    return;
  }

  // metaball vector
  const polys = computeMetaballPolys(g);
  if (polys.length) {
    ctx.beginPath();
    for (const poly of polys) {
      if (poly.length < 3) continue;
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
    }
    ctx.fill("nonzero");
  }

  // FIX: anchors now red/visible (was near-invisible dark gray on white canvas)
  if (els.showAnchors.checked && polys.length) {
    ctx.save();
    ctx.fillStyle = "rgba(220,50,50,0.85)";
    for (const poly of polys) {
      const step = Math.max(1, Math.floor(poly.length / 80));
      for (let i = 0; i < poly.length; i += step) {
        const p = poly[i];
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  els.status.textContent = `${state.points.length} point${state.points.length > 1 ? "s" : ""}`;
}

// ── Interaction ───────────────────────────────────────────────
let isDown   = false;
let dragMode = "draw";
let lastStamp = null;

function stampKeyPoint(p) { return `${Math.round(p.x * 2) / 2},${Math.round(p.y * 2) / 2}`; }
function stampKeyCell(c, r) { return `${c},${r}`; }

// FIX: stamp key now derived from final snapped position — prevents duplicate points
function applyPointStamp(pos, evt) {
  const g = grid();
  let p   = { x: pos.x, y: pos.y };
  if (els.snap.checked && !evt.altKey) {
    p.x = Math.round(p.x / g.cell) * g.cell;
    p.y = Math.round(p.y / g.cell) * g.cell;
  }
  p.x = clamp(p.x, g.inner.x0, g.inner.x1);
  p.y = clamp(p.y, g.inner.y0, g.inner.y1);
  if (!inInnerPoint(p, g)) return;

  const pts = applySymmetryPoints(p).map(q => ({
    x: clamp(q.x, g.inner.x0, g.inner.x1),
    y: clamp(q.y, g.inner.y0, g.inner.y1),
  })).filter(q => inInnerPoint(q, g));

  for (const q of pts) {
    const sk = stampKeyPoint(q);
    if (lastStamp === sk) continue;
    if (dragMode === "erase") erasePointAt(q, g);
    else addPointAt(q, g);
    lastStamp = sk;
  }
}

function applyPixelStamp(pos) {
  const g = grid();
  const c = Math.floor(pos.x / g.cell);
  const r = Math.floor(pos.y / g.rowH);
  for (const t of applySymmetryCells(c, r, g)) {
    if (!inInnerCell(t.c, t.r, g)) continue;
    const sk = stampKeyCell(t.c, t.r);
    if (lastStamp === sk) continue;
    if (dragMode === "erase") state.pixels.delete(sk);
    else state.pixels.add(sk);
    lastStamp = sk;
  }
}

canvas.addEventListener("pointerdown", evt => {
  if (evt.pointerType === "mouse" && evt.button !== 0) return;
  evt.preventDefault();
  isDown    = true;
  lastStamp = null;
  dragMode  = evt.shiftKey ? "erase" : "draw";
  pushUndo();
  canvas.setPointerCapture(evt.pointerId);
  const pos = getCanvasPos(evt);
  if (state.mode === "pixel") applyPixelStamp(pos);
  else applyPointStamp(pos, evt);
  draw();
});

canvas.addEventListener("pointermove", evt => {
  if (!isDown) return;
  evt.preventDefault();
  const pos = getCanvasPos(evt);

  if (state.mode !== "pixel" && (!els.snap.checked || evt.altKey)) {
    if (lastStamp) {
      const parts = lastStamp.split(",");
      if (parts.length === 2) {
        const lx = parseFloat(parts[0]), ly = parseFloat(parts[1]);
        if (Number.isFinite(lx) && Number.isFinite(ly)) {
          if (Math.hypot(pos.x - lx, pos.y - ly) < 10) return;
        }
      }
    }
    lastStamp = `${pos.x},${pos.y}`;
  }

  if (state.mode === "pixel") applyPixelStamp(pos);
  else applyPointStamp(pos, evt);
  draw();
});

function endDrag(evt) {
  if (!isDown) return;
  isDown    = false;
  lastStamp = null;
  try { canvas.releasePointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
}

canvas.addEventListener("pointerup",     endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("pointerleave",  endDrag);

// ── Mode switcher ─────────────────────────────────────────────
els.toolSeg.addEventListener("click", evt => {
  const btn = evt.target.closest("button[data-mode]");
  if (!btn) return;
  const next = btn.dataset.mode;
  if (!["point", "fusionVisual", "metaball", "pixel"].includes(next)) return;
  state.mode = next;
  syncModeButtons(next);
  draw();
});

// ── Clear — FIX: now pushes undo + confirmation before wipe ──
els.btnClear.addEventListener("click", () => {
  const hasContent = state.points.length > 0 || state.pixels.size > 0;
  if (hasContent && !confirm("Effacer toute la composition ?")) return;
  pushUndo();
  state.points = [];
  state.pixels.clear();
  draw();
});

// ── Save / Load ───────────────────────────────────────────────
function currentConfig() {
  return {
    version: 2,
    meta: { app: "Widmer Grid", exportedAt: new Date().toISOString() },
    ui: {
      cols:       +els.cols.value,
      rows:       +els.rows.value,
      margin:     +els.margin.value,
      showGrid:   !!els.showGrid.checked,
      snap:       !!els.snap.checked,
      symV:       !!els.symV.checked,
      symH:       !!els.symH.checked,
      radius:     +els.radius.value,
      fusion:     +els.fusion.value,
      iso:        +els.iso.value,
      res:        +els.res.value,
      simplify:   +els.simplify.value,
      smooth:     +els.smooth.value,
      showAnchors:!!els.showAnchors.checked,
    },
    data: snapshot(),
  };
}

function applyUIFromConfig(cfg) {
  if (!cfg || !cfg.ui) return;
  const u = cfg.ui;
  if (Number.isFinite(u.cols))     els.cols.value     = String(u.cols);
  if (Number.isFinite(u.rows))     els.rows.value     = String(u.rows);
  if (Number.isFinite(u.margin))   els.margin.value   = String(u.margin);
  if (Number.isFinite(u.radius))   els.radius.value   = String(u.radius);
  if (Number.isFinite(u.fusion))   els.fusion.value   = String(u.fusion);
  if (Number.isFinite(u.iso))      els.iso.value      = String(u.iso);
  if (Number.isFinite(u.res))      els.res.value      = String(u.res);
  if (Number.isFinite(u.simplify)) els.simplify.value = String(u.simplify);
  if (Number.isFinite(u.smooth))   els.smooth.value   = String(u.smooth);
  if (typeof u.showGrid    === "boolean") els.showGrid.checked    = u.showGrid;
  if (typeof u.snap        === "boolean") els.snap.checked        = u.snap;
  if (typeof u.symV        === "boolean") els.symV.checked        = u.symV;
  if (typeof u.symH        === "boolean") els.symH.checked        = u.symH;
  if (typeof u.showAnchors === "boolean") els.showAnchors.checked = u.showAnchors;
  updateVals();
}

function downloadJSON(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeInt(n, def) { return Number.isFinite(n) ? Math.round(n) : def; }

function validateConfig(cfg) {
  if (!cfg || typeof cfg !== "object")           return "Fichier invalide.";
  if (!cfg.data || typeof cfg.data !== "object") return "Fichier incomplet (data manquante).";
  if (!Array.isArray(cfg.data.points))           return "Fichier incomplet (points manquants).";
  // FIX: gracefully handle pixels that may be null/undefined in older saves
  if (!Array.isArray(cfg.data.pixels)) cfg.data.pixels = [];

  if (cfg.ui && typeof cfg.ui === "object") {
    cfg.ui.cols     = clamp(safeInt(cfg.ui.cols,     +els.cols.value),     6,   60);
    cfg.ui.rows     = clamp(safeInt(cfg.ui.rows,     +els.rows.value),     6,   60);
    cfg.ui.margin   = clamp(safeInt(cfg.ui.margin,   +els.margin.value),   0,    6);
    cfg.ui.res      = clamp(safeInt(cfg.ui.res,      +els.res.value),      4,   48);
    cfg.ui.simplify = clamp(safeInt(cfg.ui.simplify, +els.simplify.value), 0,   12);
    cfg.ui.radius   = clamp(safeInt(cfg.ui.radius,   +els.radius.value),   4,  140);
    cfg.ui.fusion   = clamp(safeInt(cfg.ui.fusion,   +els.fusion.value),   0,  160);
    cfg.ui.iso      = clamp(Number(cfg.ui.iso   ?? +els.iso.value),   0.5, 2.5);
    cfg.ui.smooth   = clamp(Number(cfg.ui.smooth ?? +els.smooth.value), 0,   1);
  }
  return null;
}

function loadFromObject(cfg) {
  const err = validateConfig(cfg);
  if (err) { alert(err); return; }
  pushUndo();
  applyUIFromConfig(cfg);
  restore(cfg.data);
}

function saveToDisk() {
  const stamp = new Date().toISOString().replaceAll(":", "-").slice(0, 19);
  downloadJSON(`widmer-grid-${stamp}.json`, currentConfig());
}

function openLoadDialog() {
  if (!els.fileLoad) return;
  els.fileLoad.value = "";
  els.fileLoad.click();
}

if (els.btnSave) els.btnSave.addEventListener("click", saveToDisk);
if (els.btnLoad) els.btnLoad.addEventListener("click", openLoadDialog);

if (els.fileLoad) {
  els.fileLoad.addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      loadFromObject(JSON.parse(await file.text()));
    } catch (err) {
      console.error(err);
      alert("Impossible de lire ce fichier JSON.");
    }
  });
}

// ── Undo / Redo ───────────────────────────────────────────────
if (els.btnUndo) els.btnUndo.addEventListener("click", doUndo);
if (els.btnRedo) els.btnRedo.addEventListener("click", doRedo);

// FIX: navigator.platform deprecated — use userAgentData with UA string fallback
const isMac = (navigator.userAgentData?.platform || navigator.platform || "").toUpperCase().includes("MAC");

window.addEventListener("keydown", e => {
  const mod = isMac ? e.metaKey : e.ctrlKey;
  if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey)                  { e.preventDefault(); doUndo(); }
  else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); doRedo(); }
});

// ── Export PNG ────────────────────────────────────────────────
// FIX: fusionVisual now renders correctly via isolated offscreen pass
function exportPNG() {
  const g    = grid();
  const off  = document.createElement("canvas");
  off.width  = canvas.width;
  off.height = canvas.height;
  const c    = off.getContext("2d");
  c.clearRect(0, 0, off.width, off.height);
  c.fillStyle = "#0b0d12";

  if (state.mode === "pixel") {
    for (const k of state.pixels) {
      const [cc, rr] = k.split(",").map(Number);
      c.fillRect(cc * g.cell, rr * g.rowH, g.cell, g.rowH);
    }
  } else if (state.mode === "point") {
    const r = +els.radius.value;
    for (const p of state.points) {
      c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
    }
  } else if (state.mode === "fusionVisual") {
    // Isolated offscreen pass — does not mutate shared _fv canvases
    const tmp  = document.createElement("canvas");
    tmp.width  = tmp.height = canvas.width;
    const tc   = tmp.getContext("2d");
    tc.fillStyle = "#000";
    const r    = +els.radius.value;
    for (const p of state.points) {
      tc.beginPath(); tc.arc(p.x, p.y, r, 0, Math.PI * 2); tc.fill();
    }
    const blurred = document.createElement("canvas");
    blurred.width = blurred.height = canvas.width;
    const bc = blurred.getContext("2d");
    bc.save();
    bc.filter = `blur(${(+els.fusion.value).toFixed(2)}px)`;
    bc.drawImage(tmp, 0, 0);
    bc.restore();

    const ix = Math.max(0, Math.floor(g.inner.x0));
    const iy = Math.max(0, Math.floor(g.inner.y0));
    const iw = Math.min(blurred.width  - ix, Math.ceil(g.inner.x1 - g.inner.x0));
    const ih = Math.min(blurred.height - iy, Math.ceil(g.inner.y1 - g.inner.y0));
    if (iw > 0 && ih > 0) {
      const img  = bc.getImageData(ix, iy, iw, ih);
      const data = img.data;
      const thr  = isoToAlphaThreshold(+els.iso.value);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] >= thr) { data[i] = 11; data[i+1] = 13; data[i+2] = 18; data[i+3] = 255; }
        else data[i + 3] = 0;
      }
      bc.putImageData(img, ix, iy);
    }
    c.drawImage(blurred, 0, 0);
  } else {
    const polys = computeMetaballPolys(g);
    if (polys.length) {
      c.beginPath();
      for (const poly of polys) {
        if (poly.length < 3) continue;
        c.moveTo(poly[0].x, poly[0].y);
        for (let i = 1; i < poly.length; i++) c.lineTo(poly[i].x, poly[i].y);
        c.closePath();
      }
      c.fill("nonzero");
    }
  }

  const a = document.createElement("a");
  a.href = off.toDataURL("image/png");
  a.download = "widmer-icon.png";
  a.click();
}

// ── Export SVG ────────────────────────────────────────────────
// FIX: fusionVisual now exports vectorised metaball paths (not plain circles)
function exportSVG() {
  const g    = grid();
  const fill = "#0b0d12";
  const num  = n => (Math.round(n * 100) / 100).toString();
  let body   = "";

  if (state.mode === "pixel") {
    body += `<g id="pixels" fill="${fill}">`;
    for (const k of state.pixels) {
      const [cc, rr] = k.split(",").map(Number);
      body += `<rect x="${num(cc * g.cell)}" y="${num(rr * g.rowH)}" width="${num(g.cell)}" height="${num(g.rowH)}" />`;
    }
    body += `</g>`;
  } else if (state.mode === "point") {
    const r = +els.radius.value;
    body += `<g id="points" fill="${fill}">`;
    for (const p of state.points) {
      body += `<circle cx="${num(p.x)}" cy="${num(p.y)}" r="${num(r)}" />`;
    }
    body += `</g>`;
  } else {
    // metaball & fusionVisual both export the vector field result
    const polys = computeMetaballPolys(g);
    const id    = state.mode === "fusionVisual" ? "shape-fusion" : "shape";
    body += `<g id="${id}" fill="${fill}" fill-rule="nonzero">`;
    polys.forEach((poly, idx) => {
      if (poly.length < 3) return;
      let d = `M ${num(poly[0].x)} ${num(poly[0].y)}`;
      for (let i = 1; i < poly.length; i++) d += ` L ${num(poly[i].x)} ${num(poly[i].y)}`;
      d += " Z";
      body += `<path id="p${idx}" d="${d}" />`;
    });
    body += `</g>`;
  }

  const svg =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" ` +
    `viewBox="0 0 ${canvas.width} ${canvas.height}">\n${body}\n</svg>\n`;

  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = "widmer-icon.svg"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

els.btnExportPng.addEventListener("click", exportPNG);
els.btnExportSvg.addEventListener("click", exportSVG);

// ── Re-render on all UI changes ───────────────────────────────
for (const k in els) {
  const el = els[k];
  if (!el || !el.addEventListener) continue;
  if (el.tagName === "INPUT") {
    el.addEventListener("input",  () => { updateVals(); draw(); });
    el.addEventListener("change", () => { updateVals(); draw(); });
  }
}

// ── Init ──────────────────────────────────────────────────────
updateVals();
updateUndoRedoUI();
draw();
