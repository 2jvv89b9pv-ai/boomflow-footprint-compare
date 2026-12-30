// Footprint geometry compiler + compare canvas renderer (vanilla ES module).

export const LAYER_DEFS = [
  { id: "etchTop", label: "Etch Top 铜皮/焊盘", defaultOn: true },
  { id: "etchBot", label: "Etch Bottom 底层", defaultOn: true },
  { id: "solderMask", label: "Solder Mask 阻焊", defaultOn: true },
  { id: "pasteMask", label: "Paste Mask 钢网", defaultOn: true },
  { id: "drill", label: "Drill 钻孔槽孔", defaultOn: true },
  { id: "silk", label: "Silkscreen 丝印", defaultOn: true },
  { id: "assembly", label: "Assembly 装配框", defaultOn: true },
  { id: "placeBound", label: "Place Bound 占位体", defaultOn: true },
  { id: "dfaBound", label: "DFA Bound 间距", defaultOn: false },
  { id: "keepout", label: "Route Keepout 禁布区", defaultOn: true },
  { id: "other", label: "Display / Mechanical", defaultOn: true },
  { id: "text", label: "Text 字符", defaultOn: true }
];

export const PALETTES = {
  dark: {
    bg: "#0d1117",
    grid: "rgba(148,163,184,0.10)",
    origin: "rgba(148,163,184,0.55)",
    etchTop: "#22c55e",
    etchTopTh: "#eab308",
    etchBot: "#38bdf8",
    solderMaskFill: "rgba(192,132,252,0.20)",
    solderMaskStroke: "rgba(192,132,252,0.68)",
    pasteMaskFill: "rgba(226,232,240,0.09)",
    pasteMaskStroke: "rgba(226,232,240,0.62)",
    drillFill: "#0b0f14",
    drillStroke: "#7dd3fc",
    silk: "#f1f5f9",
    assemblyFill: "rgba(45,212,191,0.08)",
    assemblyStroke: "rgba(45,212,191,0.78)",
    placeBoundFill: "rgba(59,130,246,0.11)",
    placeBoundStroke: "rgba(96,165,250,0.62)",
    dfaBoundFill: "rgba(168,85,247,0.08)",
    dfaBoundStroke: "rgba(192,132,252,0.55)",
    keepoutFill: "rgba(239,68,68,0.14)",
    keepoutStroke: "rgba(248,113,113,0.82)",
    other: "rgba(251,191,36,0.65)",
    textSilk: "rgba(241,245,249,0.88)",
    pinLabel: "#07130d",
    pinLabelHalo: "rgba(255,255,255,0.58)",
    diffAdded: "#22d3ee",
    diffRemoved: "#f87171",
    diffChanged: "#fbbf24",
    diffSame: "rgba(148,163,184,0.45)"
  },
  light: {
    bg: "#f8fafc",
    grid: "rgba(15,23,42,0.08)",
    origin: "rgba(15,23,42,0.45)",
    etchTop: "#16a34a",
    etchTopTh: "#ca8a04",
    etchBot: "#0284c7",
    solderMaskFill: "rgba(147,51,234,0.13)",
    solderMaskStroke: "rgba(126,34,206,0.62)",
    pasteMaskFill: "rgba(51,65,85,0.06)",
    pasteMaskStroke: "rgba(71,85,105,0.62)",
    drillFill: "#ffffff",
    drillStroke: "#0369a1",
    silk: "#0f172a",
    assemblyFill: "rgba(13,148,136,0.08)",
    assemblyStroke: "rgba(15,118,110,0.78)",
    placeBoundFill: "rgba(37,99,235,0.08)",
    placeBoundStroke: "rgba(37,99,235,0.62)",
    dfaBoundFill: "rgba(147,51,234,0.07)",
    dfaBoundStroke: "rgba(126,34,206,0.55)",
    keepoutFill: "rgba(220,38,38,0.10)",
    keepoutStroke: "rgba(220,38,38,0.78)",
    other: "rgba(180,83,9,0.75)",
    textSilk: "rgba(15,23,42,0.88)",
    pinLabel: "#0f172a",
    pinLabelHalo: "rgba(255,255,255,0.85)",
    diffAdded: "#0891b2",
    diffRemoved: "#dc2626",
    diffChanged: "#d97706",
    diffSame: "rgba(100,116,139,0.45)"
  }
};

export function defaultLayerVisibility() {
  const out = {};
  for (const d of LAYER_DEFS) out[d.id] = d.defaultOn;
  return out;
}

function n(v) {
  return typeof v === "number" && isFinite(v) ? v : 0;
}

export function classifyLayer(name) {
  const u = String(name || "").toUpperCase();
  if (u === "ETCH/TOP") return "etchTop";
  if (u === "ETCH/BOTTOM") return "etchBot";
  if (u.includes("PASTEMASK")) return "pasteMask";
  if (u.includes("SOLDERMASK")) return "solderMask";
  if (u.includes("SILKSCREEN")) return "silk";
  if (u.includes("ASSEMBLY")) return "assembly";
  if (u.includes("PLACE_BOUND")) return "placeBound";
  if (u.includes("DFA_BOUND")) return "dfaBound";
  if (u.includes("KEEPOUT")) return "keepout";
  return "other";
}

function sampleArc(x1, y1, x2, y2, cx, cy, cw, steps = 32) {
  const r = Math.hypot(x1 - cx, y1 - cy);
  if (r < 1e-6) return [[x2, y2]];
  const a0 = Math.atan2(y1 - cy, x1 - cx);
  const a1 = Math.atan2(y2 - cy, x2 - cx);
  let da;
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-4) {
    da = cw ? -Math.PI * 2 : Math.PI * 2;
  } else {
    da = a1 - a0;
    if (cw) {
      while (da >= 0) da -= Math.PI * 2;
    } else {
      while (da <= 0) da += Math.PI * 2;
    }
  }
  const count = Math.max(8, Math.ceil((Math.abs(da) / (Math.PI * 2)) * steps));
  const pts = [];
  for (let i = 1; i <= count; i++) {
    const a = a0 + (da * i) / count;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

function contourToPts(contour) {
  if (!Array.isArray(contour) || contour.length === 0) return [];
  const first = contour[0];
  let px = n(Array.isArray(first) ? first[0] : 0);
  let py = n(Array.isArray(first) ? first[1] : 0);
  const pts = [[px, py]];
  for (let i = 1; i < contour.length; i++) {
    const seg = contour[i];
    if (!Array.isArray(seg)) continue;
    if (seg[0] === "L") {
      px = n(seg[1]);
      py = n(seg[2]);
      pts.push([px, py]);
    } else if (seg[0] === "A") {
      const ex = n(seg[1]);
      const ey = n(seg[2]);
      const cx = n(seg[3]);
      const cy = n(seg[4]);
      const cw = n(seg[5]) !== 0;
      for (const pt of sampleArc(px, py, ex, ey, cx, cy, cw)) pts.push(pt);
      px = ex;
      py = ey;
    }
  }
  return pts;
}

function dbSegsToPts(segs) {
  const pts = [];
  if (!Array.isArray(segs)) return pts;
  for (const seg of segs) {
    if (!Array.isArray(seg)) continue;
    if (seg[0] === "C") {
      const cx = n(seg[1]);
      const cy = n(seg[2]);
      const r = n(seg[3]);
      for (let i = 0; i < 40; i++) {
        const a = (Math.PI * 2 * i) / 40;
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      return pts;
    }
    if (seg[0] === "L") {
      const x1 = n(seg[1]);
      const y1 = n(seg[2]);
      if (!pts.length) pts.push([x1, y1]);
      pts.push([n(seg[3]), n(seg[4])]);
    } else if (seg[0] === "A") {
      const x1 = n(seg[1]);
      const y1 = n(seg[2]);
      if (!pts.length) pts.push([x1, y1]);
      for (const pt of sampleArc(x1, y1, n(seg[3]), n(seg[4]), n(seg[5]), n(seg[6]), n(seg[7]) !== 0)) {
        pts.push(pt);
      }
    }
  }
  return pts;
}

function slotToPts(x, y, hole, rotDeg) {
  const rad = (rotDeg * Math.PI) / 180;
  const cr = Math.cos(rad);
  const sr = Math.sin(rad);
  const xf = (lx, ly) => {
    const tx = lx + n(hole.ox);
    const ty = ly + n(hole.oy);
    return [x + tx * cr - ty * sr, y + tx * sr + ty * cr];
  };
  const lt = String(hole.t || "").toLowerCase();
  if (lt.includes("rect") || lt.includes("square")) {
    const hw = n(hole.w) / 2;
    const hh = n(hole.h) / 2;
    return [xf(-hw, -hh), xf(hw, -hh), xf(hw, hh), xf(-hw, hh)];
  }
  const w = n(hole.w);
  const h = n(hole.h);
  if (Math.abs(w - h) < 1e-3 || lt.includes("circle")) {
    const r = w / 2;
    const pts = [];
    for (let i = 0; i < 32; i++) {
      const a = (Math.PI * 2 * i) / 32;
      pts.push(xf(r * Math.cos(a), r * Math.sin(a)));
    }
    return pts;
  }
  const pts = [];
  if (h > w) {
    const r = w / 2;
    const cy = (h - w) / 2;
    for (let i = 0; i <= 16; i++) {
      const a = (Math.PI * i) / 16;
      pts.push(xf(r * Math.cos(a), cy + r * Math.sin(a)));
    }
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + (Math.PI * i) / 16;
      pts.push(xf(r * Math.cos(a), -cy + r * Math.sin(a)));
    }
  } else {
    const r = h / 2;
    const cx = (w - h) / 2;
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 16;
      pts.push(xf(cx + r * Math.cos(a), r * Math.sin(a)));
    }
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI / 2 + (Math.PI * i) / 16;
      pts.push(xf(-cx + r * Math.cos(a), r * Math.sin(a)));
    }
  }
  return pts;
}

function polysBounds(polys) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polys) {
    for (const pt of poly) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] > maxY) maxY = pt[1];
    }
  }
  return Number.isFinite(minX) ? [minX, minY, maxX, maxY] : [0, 0, 0, 0];
}

export function compileFootprint(raw) {
  if (!raw || typeof raw !== "object") return null;
  const geoms = {};
  const rawGeoms = raw.padGeoms && typeof raw.padGeoms === "object" ? raw.padGeoms : {};
  for (const k of Object.keys(rawGeoms)) {
    const polys = (rawGeoms[k] || []).map(contourToPts);
    geoms[k] = { polys, bb: polysBounds(polys) };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expand = (x0, y0, x1, y1) => {
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  };

  const pins = (Array.isArray(raw.pins) ? raw.pins : []).map((p, idx) => {
    const pm = p.p || {};
    const refKey = pm.ET || pm.EB || pm.SMT || pm.SMB;
    const refGeom = refKey ? geoms[refKey] : undefined;
    const bb = refGeom ? refGeom.bb : [-0.2, -0.2, 0.2, 0.2];
    if (refGeom) {
      expand(n(p.x) + bb[0], n(p.y) + bb[1], n(p.x) + bb[2], n(p.y) + bb[3]);
    } else if (p.h) {
      expand(n(p.x) - n(p.h.w) / 2, n(p.y) - n(p.h.h) / 2, n(p.x) + n(p.h.w) / 2, n(p.y) + n(p.h.h) / 2);
    }
    return {
      idx,
      num: p.n == null ? "" : String(p.n),
      x: n(p.x),
      y: n(p.y),
      r: n(p.r),
      ps: p.ps || "",
      th: !!p.th,
      pm,
      hole: p.h || null,
      holePts: p.h ? slotToPts(n(p.x), n(p.y), p.h, n(p.r)) : null,
      bb
    };
  });

  const shapes = (Array.isArray(raw.shapes) ? raw.shapes : []).map((sh) => {
    const outer = dbSegsToPts(sh.o);
    const voids = Array.isArray(sh.v) ? sh.v.map(dbSegsToPts) : [];
    if (outer.length) {
      const sbb = polysBounds([outer]);
      expand(sbb[0], sbb[1], sbb[2], sbb[3]);
    }
    return { lyName: sh.l || "", group: classifyLayer(sh.l), outer, voids };
  });

  const paths = (Array.isArray(raw.paths) ? raw.paths : []).map((pa) => {
    const segs = (Array.isArray(pa.s) ? pa.s : []).map((sg) => {
      if (!Array.isArray(sg)) return null;
      if (sg[0] === "C") {
        const cx = n(sg[1]);
        const cy = n(sg[2]);
        const r = n(sg[3]);
        const w = n(sg[4]);
        const rr = w >= r * 1.9 ? r + w / 2 : r;
        expand(cx - rr, cy - rr, cx + rr, cy + rr);
        return { type: "C", cx, cy, r, w };
      }
      if (sg[0] === "L") {
        const x1 = n(sg[1]);
        const y1 = n(sg[2]);
        const x2 = n(sg[3]);
        const y2 = n(sg[4]);
        expand(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2));
        return { type: "L", pts: [[x1, y1], [x2, y2]], w: n(sg[5]) };
      }
      const x1 = n(sg[1]);
      const y1 = n(sg[2]);
      const pts = [[x1, y1], ...sampleArc(x1, y1, n(sg[3]), n(sg[4]), n(sg[5]), n(sg[6]), n(sg[7]) !== 0)];
      const abb = polysBounds([pts]);
      expand(abb[0], abb[1], abb[2], abb[3]);
      return { type: "A", pts, w: n(sg[8]) };
    }).filter(Boolean);
    return { lyName: pa.l || "", group: classifyLayer(pa.l), segs };
  });

  const texts = (Array.isArray(raw.texts) ? raw.texts : []).map((t) => {
    expand(n(t.x), n(t.y), n(t.x), n(t.y));
    return {
      lyName: t.l || "",
      isSilk: String(t.l || "").toUpperCase().includes("SILK"),
      text: String(t.t || ""),
      x: n(t.x),
      y: n(t.y),
      r: n(t.r),
      h: n(t.h) || 0.8,
      j: String(t.j || "LEFT").toUpperCase()
    };
  });

  const bb = Number.isFinite(minX) ? [minX, minY, maxX, maxY] : raw.bBox || [-1, -1, 1, 1];
  return {
    name: raw.name || "",
    symbolType: raw.symbolType || "PACKAGE",
    bb,
    w: Math.max(0, bb[2] - bb[0]),
    h: Math.max(0, bb[3] - bb[1]),
    geoms,
    pins,
    shapes,
    paths,
    texts
  };
}

function unionBBox(a, b) {
  if (!a && !b) return [-1, -1, 1, 1];
  if (!a) return b.slice();
  if (!b) return a.slice();
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

export function footprintBBox(fp) {
  return fp ? fp.bb : null;
}

export function makeFitView(width, height, bbox, padding = 24) {
  const bb = bbox || [-1, -1, 1, 1];
  const bw = Math.max(1e-3, bb[2] - bb[0]);
  const bh = Math.max(1e-3, bb[3] - bb[1]);
  const sx = Math.max(4, (width - padding * 2) / bw);
  const sy = Math.max(4, (height - padding * 2) / bh);
  const scale = Math.min(sx, sy);
  const cx = (bb[0] + bb[2]) / 2;
  const cy = (bb[1] + bb[3]) / 2;
  return {
    scale,
    tx: width / 2 - cx * scale,
    ty: height / 2 + cy * scale
  };
}

function beginWorld(ctx, view, ox, oy) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(ox + view.tx, oy + view.ty);
  ctx.scale(view.scale, -view.scale);
}

function drawPolygon(ctx, pts) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function layerStyle(pal, group) {
  switch (group) {
    case "etchTop":
      return { fill: pal.etchTop, stroke: pal.etchTop };
    case "etchBot":
      return { fill: pal.etchBot, stroke: pal.etchBot };
    case "solderMask":
      return { fill: pal.solderMaskFill, stroke: pal.solderMaskStroke };
    case "pasteMask":
      return { fill: pal.pasteMaskFill, stroke: pal.pasteMaskStroke };
    case "assembly":
      return { fill: pal.assemblyFill, stroke: pal.assemblyStroke };
    case "placeBound":
      return { fill: pal.placeBoundFill, stroke: pal.placeBoundStroke };
    case "dfaBound":
      return { fill: pal.dfaBoundFill, stroke: pal.dfaBoundStroke };
    case "keepout":
      return { fill: pal.keepoutFill, stroke: pal.keepoutStroke };
    case "silk":
      return { fill: null, stroke: pal.silk };
    default:
      return { fill: null, stroke: pal.other };
  }
}

const PIN_LAYER_GROUPS = [
  ["ET", "etchTop"],
  ["EB", "etchBot"],
  ["SMT", "solderMask"],
  ["SMB", "solderMask"],
  ["PMT", "pasteMask"],
  ["PMB", "pasteMask"]
];

const PIN_DIFF_COLORS = {
  added: "diffAdded",
  removed: "diffRemoved",
  moved: "diffChanged",
  rotated: "diffChanged",
  pad: "diffChanged",
  type: "diffChanged",
  same: "diffSame"
};

function drawFootprint(ctx, fp, opts) {
  const pal = opts.palette;
  const vis = opts.layerVis || {};
  const highlight = opts.highlightMap || null;
  const alpha = typeof opts.alpha === "number" ? opts.alpha : 1;
  ctx.globalAlpha = alpha;

  if (!opts.highlightOnly) {
  // Shapes
  for (const sh of fp.shapes) {
    if (!vis[sh.group]) continue;
    const st = layerStyle(pal, sh.group);
    if (!st) continue;
    if (st.fill) {
      drawPolygon(ctx, sh.outer);
      for (const v of sh.voids) {
        if (v && v.length >= 3) {
          ctx.moveTo(v[0][0], v[0][1]);
          for (let i = 1; i < v.length; i++) ctx.lineTo(v[i][0], v[i][1]);
          ctx.closePath();
        }
      }
      ctx.fillStyle = st.fill;
      ctx.fill("evenodd");
    }
    if (sh.outer && sh.outer.length >= 2) {
      drawPolygon(ctx, sh.outer);
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = 1.2 / opts.pxPerMm;
      ctx.stroke();
    }
  }

  // Paths
  for (const pa of fp.paths) {
    if (!vis[pa.group]) continue;
    const st = layerStyle(pal, pa.group);
    ctx.strokeStyle = st ? st.stroke : pal.other;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const seg of pa.segs) {
      const lw = Math.max(0.05, seg.w || 0.1);
      ctx.lineWidth = lw;
      if (seg.type === "C") {
        ctx.beginPath();
        ctx.arc(seg.cx, seg.cy, Math.max(1e-4, seg.r), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(seg.pts[0][0], seg.pts[0][1]);
        for (let i = 1; i < seg.pts.length; i++) ctx.lineTo(seg.pts[i][0], seg.pts[i][1]);
        ctx.stroke();
      }
    }
  }

  // Pins (pads + holes)
  for (const pin of fp.pins) {
    for (const [key, group] of PIN_LAYER_GROUPS) {
      const gk = pin.pm[key];
      if (!gk || !vis[group]) continue;
      const geom = fp.geoms[gk];
      if (!geom) continue;
      const st = layerStyle(pal, group);
      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.fillStyle = st.fill || st.stroke;
      ctx.strokeStyle = st.stroke;
      for (const poly of geom.polys) {
        drawPolygon(ctx, poly);
        ctx.fill();
        ctx.lineWidth = 0.8 / opts.pxPerMm;
        ctx.stroke();
      }
      ctx.restore();
    }
    if (pin.hole && pin.holePts && pin.holePts.length >= 3 && vis.drill) {
      drawPolygon(ctx, pin.holePts);
      ctx.fillStyle = pal.drillFill;
      ctx.fill();
      ctx.strokeStyle = pal.drillStroke;
      ctx.lineWidth = 0.8 / opts.pxPerMm;
      ctx.stroke();
    }
  }

  // Texts
  if (vis.text) {
    for (const t of fp.texts) {
      if (!t.text) continue;
      const size = Math.max(0.25, t.h);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate((t.r * Math.PI) / 180);
      ctx.scale(1, -1);
      ctx.font = size.toFixed(2) + "px sans-serif";
      ctx.fillStyle = pal.textSilk;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }

  } // end !highlightOnly

  // Pin highlight overlay
  if (highlight) {
    for (const entry of highlight.entries) {
      const colorKey = PIN_DIFF_COLORS[entry.kind];
      if (!colorKey) continue;
      const isSame = entry.kind === "same";
      if (opts.sameGrayOnly) {
        if (!isSame) continue;
      } else if (isSame) {
        continue;
      }
      const color = pal[colorKey];
      const drawPinMark = (pin, filled) => {
        if (!pin) return;
        const r = 0.22;
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, r, 0, Math.PI * 2);
        if (filled) {
          ctx.fillStyle = color;
          ctx.fill();
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 / opts.pxPerMm;
        ctx.stroke();
      };
      if (entry.kind === "removed") {
        drawPinMark(entry.oldPin, false);
      } else if (entry.kind === "added") {
        drawPinMark(entry.newPin, false);
      } else if (entry.kind === "same") {
        drawPinMark(entry.newPin, false);
      } else {
        drawPinMark(entry.newPin, false);
      }
    }
  }

  // Pin labels
  if (opts.showPinLabels) {
    ctx.save();
    ctx.font = "600 " + (0.55).toFixed(2) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const pin of fp.pins) {
      if (!pin.num) continue;
      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.scale(1, -1);
      ctx.lineWidth = 3 / opts.pxPerMm;
      ctx.strokeStyle = pal.pinLabelHalo;
      ctx.strokeText(pin.num, 0, 0);
      ctx.fillStyle = pal.pinLabel;
      ctx.fillText(pin.num, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function renderCompareCanvas(canvas, options) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(1, canvas.clientWidth);
  const cssH = Math.max(1, canvas.clientHeight);
  const pw = Math.round(cssW * dpr);
  const ph = Math.round(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const pal = PALETTES[options.isDark ? "dark" : "light"];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, pw, ph);

  const oldFp = options.oldFp;
  const newFp = options.newFp;
  if (!oldFp && !newFp) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.origin;
    ctx.font = "13px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("请导入旧库与新库快照 JSON 后选择封装", pw / 2, ph / 2);
    return;
  }

  const mode = options.mode || "overlay";
  const baseOpts = {
    palette: pal,
    layerVis: options.layerVis,
    showPinLabels: options.showPinLabels,
    pxPerMm: 1,
    highlightMap: options.highlightMap || null,
    sameGrayOnly: !!options.sameGray,
    diffOnly: false
  };

  if (mode === "side" && oldFp && newFp) {
    const halfW = cssW / 2;
    const viewOld = makeFitView(halfW, cssH, oldFp.bb);
    const viewNew = makeFitView(halfW, cssH, newFp.bb);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(0, 0, halfW, cssH);
    ctx.clip();
    ctx.restore();
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(viewOld.tx, viewOld.ty);
    ctx.scale(viewOld.scale, -viewOld.scale);
    drawFootprint(ctx, oldFp, { ...baseOpts, pxPerMm: viewOld.scale, highlightMap: null, sameGrayOnly: false });
    ctx.restore();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(halfW, 0, halfW, cssH);
    ctx.clip();
    ctx.translate(halfW + viewNew.tx, viewNew.ty);
    ctx.scale(viewNew.scale, -viewNew.scale);
    drawFootprint(ctx, newFp, { ...baseOpts, pxPerMm: viewNew.scale, highlightMap: null, sameGrayOnly: false });
    ctx.restore();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(halfW, 0);
    ctx.lineTo(halfW, cssH);
    ctx.stroke();
    ctx.fillStyle = pal.origin;
    ctx.font = "11px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("旧库 / OLD", 10, 8);
    ctx.fillText("新库 / NEW", halfW + 10, 8);
    return;
  }

  const view = options.view || makeFitView(cssW, cssH, unionBBox(oldFp && oldFp.bb, newFp && newFp.bb));
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(view.tx, view.ty);
  ctx.scale(view.scale, -view.scale);

  if (mode === "diff") {
    if (oldFp) drawFootprint(ctx, oldFp, { ...baseOpts, pxPerMm: view.scale, alpha: 0.22, highlightMap: null });
    if (newFp) drawFootprint(ctx, newFp, { ...baseOpts, pxPerMm: view.scale, alpha: 0.22, highlightMap: null });
    const diffTarget = newFp || oldFp;
    if (diffTarget && options.highlightMap) {
      drawFootprint(ctx, diffTarget, { ...baseOpts, pxPerMm: view.scale, alpha: 1, highlightOnly: true, highlightMap: options.highlightMap, sameGrayOnly: !!options.sameGray });
    }
  } else {
    if (oldFp) drawFootprint(ctx, oldFp, { ...baseOpts, pxPerMm: view.scale, alpha: oldFp && newFp ? 0.55 : 1, highlightMap: null });
    if (newFp) drawFootprint(ctx, newFp, { ...baseOpts, pxPerMm: view.scale, alpha: oldFp && newFp ? 0.55 : 1, highlightMap: null });
    const diffTarget = newFp || oldFp;
    if (diffTarget && options.highlightMap) {
      drawFootprint(ctx, diffTarget, { ...baseOpts, pxPerMm: view.scale, alpha: 1, highlightOnly: true, highlightMap: options.highlightMap, sameGrayOnly: !!options.sameGray });
    }
  }
  ctx.restore();
}
