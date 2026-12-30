// BoomFlow WebUI plugin: boomflow.footprint-compare
// Runs inside an opaque sandboxed iframe (bfplugin://) with connect-src 'none'.
// Communicates with the host exclusively via ./sdk.js (@boomflow/sdk).

import { bf } from "./sdk.js";
import {
  DEFAULT_TOL_MM,
  SNAPSHOT_SCHEMA,
  STATUS_LABELS,
  compareLibraries,
  computePinDiff,
  snapshotSummary,
  validateSnapshot
} from "./compare.js";
import {
  LAYER_DEFS,
  compileFootprint,
  defaultLayerVisibility,
  makeFitView,
  renderCompareCanvas
} from "./canvas.js";

const PREFS_KEY = "prefs";

const state = {
  oldSnap: null,
  newSnap: null,
  oldMeta: null,
  newMeta: null,
  result: null,
  selectedKey: null,
  statusFilter: "all",
  search: "",
  tolMm: DEFAULT_TOL_MM,
  mode: "overlay",
  layerVis: defaultLayerVisibility(),
  showPinLabels: true,
  highlightDiff: true,
  sameGray: false,
  view: null,
  isDark: false,
  compiled: { old: null, new: null, key: null }
};

const el = {
  pillHost: document.getElementById("pill-host"),
  pillTheme: document.getElementById("pill-theme"),
  pillStorage: document.getElementById("pill-storage"),
  fileOld: document.getElementById("file-old"),
  fileNew: document.getElementById("file-new"),
  oldFileName: document.getElementById("old-file-name"),
  newFileName: document.getElementById("new-file-name"),
  inputTol: document.getElementById("input-tol"),
  btnSample: document.getElementById("btn-sample"),
  btnReset: document.getElementById("btn-reset"),
  banner: document.getElementById("banner"),
  kpiTotalOld: document.getElementById("kpi-total-old"),
  kpiTotalNew: document.getElementById("kpi-total-new"),
  kpiAdded: document.getElementById("kpi-added"),
  kpiRemoved: document.getElementById("kpi-removed"),
  kpiModified: document.getElementById("kpi-modified"),
  kpiSame: document.getElementById("kpi-same"),
  kpiUnindexed: document.getElementById("kpi-unindexed"),
  filterTabs: document.getElementById("filter-tabs"),
  inputSearch: document.getElementById("input-search"),
  list: document.getElementById("list"),
  listEmpty: document.getElementById("list-empty"),
  canvasTitle: document.getElementById("canvas-title"),
  canvasReasons: document.getElementById("canvas-reasons"),
  canvasWrap: document.getElementById("canvas-wrap"),
  canvas: document.getElementById("fp-canvas"),
  layerToggles: document.getElementById("layer-toggles"),
  optHighlight: document.getElementById("opt-highlight"),
  optSameGray: document.getElementById("opt-same-gray"),
  optPinLabels: document.getElementById("opt-pin-labels"),
  btnZoomOut: document.getElementById("btn-zoom-out"),
  btnZoomIn: document.getElementById("btn-zoom-in"),
  btnFit: document.getElementById("btn-fit"),
  zoomLabel: document.getElementById("zoom-label"),
  modeGroup: document.querySelector(".mode-group")
};

function safeLog(level, message, details) {
  try {
    void bf.log(level, message, details).catch(() => {});
  } catch {
    /* host not connected */
  }
}

function showBanner(text, kind) {
  if (!text) {
    el.banner.className = "banner";
    el.banner.textContent = "";
    return;
  }
  el.banner.className = "banner show" + (kind ? " " + kind : "");
  el.banner.textContent = text;
}

function setPill(elNode, text) {
  if (elNode) elNode.textContent = text;
}

// ---------------------------------------------------------------------------
// Demo sample snapshots
// ---------------------------------------------------------------------------

function padRect(w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return [[[-hw, -hh], ["L", hw, -hh], ["L", hw, hh], ["L", -hw, hh]]];
}

function makeItem(name, extra) {
  return {
    id: name.toLowerCase(),
    name,
    nameKey: name.toLowerCase(),
    draPath: null,
    draSize: 1024,
    draMtimeMs: 0,
    psmPath: null,
    psmSize: 0,
    psmMtimeMs: 0,
    sourceKind: "dra_only",
    psmOutdated: false,
    duplicateDraPaths: [],
    duplicatePsmPaths: [],
    indexed: true,
    indexedFrom: "dra",
    loadError: null,
    units: "mm",
    symbolType: "PACKAGE",
    widthMm: 0,
    heightMm: 0,
    bBoxMm: [0, 0, 0, 0],
    pinCount: 0,
    thCount: 0,
    smdCount: 0,
    mountType: "SMD",
    estimatedPitchMm: null,
    padstacks: [],
    missingPadstacks: [],
    hasPlaceBound: true,
    placeBoundHeightMax: null,
    placeBoundHeightMin: null,
    hasSilk: true,
    hasAssembly: true,
    hasRefDesSilk: true,
    hasRefDesAssy: true,
    hasSolderMask: true,
    hasPaste: true,
    silkOverPadCount: 0,
    missingMaskPinCount: 0,
    missingPastePinCount: 0,
    pathCount: 0,
    shapeCount: 0,
    textCount: 0,
    issues: [],
    preview: null,
    ...extra
  };
}

function makeChipDetail(name, pins, padW, padH, bb) {
  const padGeoms = { "0": padRect(padW, padH) };
  return {
    name,
    symbolType: "PACKAGE",
    sourceKind: "dra",
    units: "mm",
    heightMax: "0.55",
    heightMin: "0.45",
    bBox: bb,
    layers: ["ETCH/TOP", "SILKSCREEN_TOP", "ASSEMBLY_TOP"],
    textBlocks: [],
    padGeoms,
    pins: pins.map((p) => ({
      n: p.n,
      x: p.x,
      y: p.y,
      r: 0,
      ps: p.ps || "SMD_0603",
      th: !!p.th,
      p: { ET: "0", SMT: "0", PMT: "0" },
      h: null
    })),
    paths: [
      {
        l: "SILKSCREEN_TOP",
        s: [
          ["L", bb[0], bb[1], bb[2], bb[1], 0.12],
          ["L", bb[2], bb[1], bb[2], bb[3], 0.12],
          ["L", bb[2], bb[3], bb[0], bb[3], 0.12],
          ["L", bb[0], bb[3], bb[0], bb[1], 0.12]
        ]
      }
    ],
    shapes: [
      {
        l: "PLACE_BOUND_TOP",
        o: [
          ["L", bb[0] - 0.2, bb[1] - 0.2, bb[2] + 0.2, bb[1] - 0.2],
          ["L", bb[2] + 0.2, bb[1] - 0.2, bb[2] + 0.2, bb[3] + 0.2],
          ["L", bb[2] + 0.2, bb[3] + 0.2, bb[0] - 0.2, bb[3] + 0.2],
          ["L", bb[0] - 0.2, bb[3] + 0.2, bb[0] - 0.2, bb[1] - 0.2]
        ]
      }
    ],
    texts: [{ l: "SILKSCREEN_TOP", t: name, x: 0, y: bb[3] + 0.6, r: 0, j: "CENTER", m: true, h: 0.6, pw: 0.1, tb: "1" }]
  };
}

function makeSoicDetail(pin1Y, pin8Ps, width) {
  const pins = [];
  for (let i = 0; i < 4; i++) {
    pins.push({ n: String(i + 1), x: -width / 2 - 0.5, y: pin1Y - i * 1.27, ps: "SOIC_PAD" });
  }
  for (let i = 0; i < 4; i++) {
    pins.push({ n: String(8 - i), x: width / 2 + 0.5, y: -1.905 + i * 1.27, ps: i === 3 ? pin8Ps : "SOIC_PAD" });
  }
  const bb = [-(width / 2 + 1.0), -3.1, width / 2 + 1.0, 3.1];
  const detail = makeChipDetail("SOIC-8", pins, 0.65, 0.45, bb);
  detail.padGeoms["1"] = padRect(0.9, 0.55);
  detail.pins[7].p = { ET: "1", SMT: "1", PMT: "1" };
  detail.heightMax = "1.75";
  return detail;
}

function buildSampleSnapshots() {
  const chipPins = [
    { n: "1", x: -0.5, y: 0 },
    { n: "2", x: 0.5, y: 0 }
  ];
  const sodPins = [
    { n: "1", x: -1.4, y: 0 },
    { n: "2", x: 1.4, y: 0 }
  ];
  const rDetail = makeChipDetail("R0402", chipPins, 0.55, 0.65, [-1.0, -0.6, 1.0, 0.6]);
  const oldItems = [
    {
      item: makeItem("R0402", { pinCount: 2, widthMm: 2.0, heightMm: 1.2, bBoxMm: [-1.0, -0.6, 1.0, 0.6] }),
      detail: rDetail
    },
    {
      item: makeItem("SOIC-8", { pinCount: 8, widthMm: 6.0, heightMm: 6.2, bBoxMm: [-4.0, -3.1, 4.0, 3.1] }),
      detail: makeSoicDetail(1.905, "SOIC_PAD", 3.9)
    },
    {
      item: makeItem("D_SOD123", { pinCount: 2, widthMm: 3.6, heightMm: 1.8, bBoxMm: [-1.8, -0.9, 1.8, 0.9] }),
      detail: makeChipDetail("D_SOD123", sodPins, 0.9, 1.1, [-1.8, -0.9, 1.8, 0.9])
    },
    {
      item: makeItem("Q_SOT23", { pinCount: 3, widthMm: 2.9, heightMm: 2.4, bBoxMm: [-1.45, -1.2, 1.45, 1.2], indexed: false }),
      detail: null
    }
  ];
  const cPins = [
    { n: "1", x: -0.75, y: 0 },
    { n: "2", x: 0.75, y: 0 }
  ];
  const newItems = [
    {
      item: makeItem("R0402", { pinCount: 2, widthMm: 2.0, heightMm: 1.2, bBoxMm: [-1.0, -0.6, 1.0, 0.6] }),
      detail: rDetail
    },
    {
      item: makeItem("SOIC-8", { pinCount: 8, widthMm: 6.2, heightMm: 6.2, bBoxMm: [-4.1, -3.1, 4.1, 3.1] }),
      detail: makeSoicDetail(2.055, "SOIC_PAD_BIG", 4.1)
    },
    {
      item: makeItem("C0603", { pinCount: 2, widthMm: 2.6, heightMm: 1.4, bBoxMm: [-1.3, -0.7, 1.3, 0.7] }),
      detail: makeChipDetail("C0603", cPins, 0.7, 0.8, [-1.3, -0.7, 1.3, 0.7])
    },
    {
      item: makeItem("Q_SOT23", { pinCount: 3, widthMm: 2.9, heightMm: 2.4, bBoxMm: [-1.45, -1.2, 1.45, 1.2], indexed: false }),
      detail: null
    }
  ];
  const base = {
    schema: SNAPSHOT_SCHEMA,
    exportedAtMs: 1767225600000,
    toolVersion: "1.0.0",
    itemCount: 4,
    detailCount: 3
  };
  return {
    oldSnap: { ...base, libraryPath: "demo/old_library", items: oldItems },
    newSnap: { ...base, libraryPath: "demo/new_library", items: newItems }
  };
}

// ---------------------------------------------------------------------------
// Snapshot loading & compare
// ---------------------------------------------------------------------------

async function readJsonFile(file) {
  const text = await file.text();
  return JSON.parse(text);
}

function applySnapshot(side, raw, fileName) {
  const check = validateSnapshot(raw);
  if (!check.ok) {
    showBanner((side === "old" ? "旧库" : "新库") + "快照无效：" + check.error, "error");
    return false;
  }
  const meta = snapshotSummary(raw);
  if (side === "old") {
    state.oldSnap = raw;
    state.oldMeta = meta;
    el.oldFileName.textContent = fileName + "（" + meta.itemCount + " 个封装 / 几何 " + meta.detailCount + "）";
    el.oldFileName.classList.add("loaded");
  } else {
    state.newSnap = raw;
    state.newMeta = meta;
    el.newFileName.textContent = fileName + "（" + meta.itemCount + " 个封装 / 几何 " + meta.detailCount + "）";
    el.newFileName.classList.add("loaded");
  }
  showBanner("");
  return true;
}

function emptySnapshot() {
  return { schema: SNAPSHOT_SCHEMA, items: [] };
}

function recompute() {
  if (!state.oldSnap && !state.newSnap) {
    state.result = null;
    state.selectedKey = null;
    renderAll();
    return;
  }
  const oldSnap = state.oldSnap || emptySnapshot();
  const newSnap = state.newSnap || emptySnapshot();
  const result = compareLibraries(oldSnap, newSnap, state.tolMm);
  state.result = result;
  const exists = state.selectedKey && result.items.some((it) => it.nameKey === state.selectedKey);
  if (!exists) {
    const priority = ["modified", "added", "removed", "unindexed", "same"];
    state.selectedKey = null;
    for (const st of priority) {
      const hit = result.items.find((it) => it.status === st);
      if (hit) {
        state.selectedKey = hit.nameKey;
        break;
      }
    }
  }
  state.view = null;
  state.compiled = { old: null, new: null, key: null };
  renderAll();
}

function selectedItem() {
  if (!state.result || !state.selectedKey) return null;
  return state.result.items.find((it) => it.nameKey === state.selectedKey) || null;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderKpis() {
  const r = state.result;
  el.kpiTotalOld.textContent = String(r ? r.totalOld : state.oldMeta ? state.oldMeta.itemCount : 0);
  el.kpiTotalNew.textContent = String(r ? r.totalNew : state.newMeta ? state.newMeta.itemCount : 0);
  el.kpiAdded.textContent = String(r ? r.added : 0);
  el.kpiRemoved.textContent = String(r ? r.removed : 0);
  el.kpiModified.textContent = String(r ? r.modified : 0);
  el.kpiSame.textContent = String(r ? r.same : 0);
  el.kpiUnindexed.textContent = String(r ? r.unindexed : 0);
}

function filteredItems() {
  const r = state.result;
  if (!r) return [];
  const q = state.search.trim().toLowerCase();
  return r.items.filter((it) => {
    if (state.statusFilter !== "all" && it.status !== state.statusFilter) return false;
    if (q && !it.name.toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderList() {
  const items = filteredItems();
  el.list.innerHTML = "";
  if (!state.result || items.length === 0) {
    el.listEmpty.style.display = "flex";
    el.listEmpty.textContent = !state.result
      ? "导入旧库与新库快照 JSON 后显示封装列表"
      : "当前筛选条件下没有封装";
    return;
  }
  el.listEmpty.style.display = "none";
  const frag = document.createDocumentFragment();
  for (const it of items) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "item-row" + (it.nameKey === state.selectedKey ? " selected" : "");
    row.dataset.key = it.nameKey;
    row.setAttribute("role", "option");
    const head = document.createElement("div");
    head.className = "item-head";
    const badge = document.createElement("span");
    badge.className = "badge badge-" + it.status;
    badge.textContent = STATUS_LABELS[it.status] || it.status;
    const name = document.createElement("span");
    name.className = "item-name";
    name.textContent = it.name;
    head.appendChild(badge);
    head.appendChild(name);
    row.appendChild(head);
    if (it.reasons && it.reasons.length) {
      const reason = document.createElement("div");
      reason.className = "item-reason";
      reason.textContent = it.reasons[0] + (it.reasons.length > 1 ? " 等 " + it.reasons.length + " 项" : "");
      row.appendChild(reason);
    }
    row.addEventListener("click", () => {
      state.selectedKey = it.nameKey;
      state.view = null;
      state.compiled = { old: null, new: null, key: null };
      renderList();
      renderCanvasPanel();
    });
    frag.appendChild(row);
  }
  el.list.appendChild(frag);
}

function unionBBox(a, b) {
  if (!a && !b) return [-1, -1, 1, 1];
  if (!a) return b.slice();
  if (!b) return a.slice();
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function ensureCompiled(item) {
  if (!item) return { oldFp: null, newFp: null, pinDiff: null };
  if (state.compiled.key !== item.nameKey) {
    state.compiled = {
      key: item.nameKey,
      old: item.oldDetail ? compileFootprint(item.oldDetail) : null,
      new: item.newDetail ? compileFootprint(item.newDetail) : null
    };
  }
  const oldFp = state.compiled.old;
  const newFp = state.compiled.new;
  const pinDiff = item.oldDetail && item.newDetail ? computePinDiff(item.oldDetail, item.newDetail, state.tolMm) : null;
  return { oldFp, newFp, pinDiff };
}

function fitView() {
  const item = selectedItem();
  if (!item) return;
  const { oldFp, newFp } = ensureCompiled(item);
  const w = el.canvas.clientWidth || 600;
  const h = el.canvas.clientHeight || 400;
  state.view = makeFitView(w, h, unionBBox(oldFp && oldFp.bb, newFp && newFp.bb));
  updateZoomLabel();
}

function updateZoomLabel() {
  if (state.view) {
    el.zoomLabel.textContent = Math.round(state.view.scale * 10) + "%";
  } else {
    el.zoomLabel.textContent = "自适应";
  }
}

function renderCanvasPanel() {
  const item = selectedItem();
  if (!item) {
    el.canvasTitle.textContent = state.result ? "请在左侧列表选择封装" : "未选择封装";
    el.canvasReasons.textContent = "";
    renderCompareCanvas(el.canvas, {
      isDark: state.isDark,
      mode: state.mode,
      layerVis: state.layerVis,
      oldFp: null,
      newFp: null
    });
    return;
  }
  const { oldFp, newFp, pinDiff } = ensureCompiled(item);
  el.canvasTitle.textContent =
    item.name + " · " + (STATUS_LABELS[item.status] || item.status) +
    (item.oldPinCount || item.newPinCount ? " · 引脚 " + item.oldPinCount + "→" + item.newPinCount : "");
  el.canvasReasons.textContent = item.reasons && item.reasons.length ? item.reasons.join("；") : "新旧封装几何一致";

  if (!state.view && state.mode !== "side") {
    const w = el.canvas.clientWidth || 600;
    const h = el.canvas.clientHeight || 400;
    state.view = makeFitView(w, h, unionBBox(oldFp && oldFp.bb, newFp && newFp.bb));
  }
  renderCompareCanvas(el.canvas, {
    isDark: state.isDark,
    mode: state.mode,
    layerVis: state.layerVis,
    showPinLabels: state.showPinLabels,
    highlightMap: state.highlightDiff ? pinDiff : null,
    sameGray: state.sameGray,
    view: state.view,
    oldFp,
    newFp
  });
  updateZoomLabel();
}

function renderLayerToggles() {
  el.layerToggles.innerHTML = "";
  for (const def of LAYER_DEFS) {
    const label = document.createElement("label");
    label.className = "layer-toggle";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = !!state.layerVis[def.id];
    input.addEventListener("change", () => {
      state.layerVis[def.id] = input.checked;
      persistPrefs();
      renderCanvasPanel();
    });
    const span = document.createElement("span");
    span.textContent = def.label;
    label.appendChild(input);
    label.appendChild(span);
    el.layerToggles.appendChild(label);
  }
}

function renderAll() {
  renderKpis();
  renderList();
  renderCanvasPanel();
}

// ---------------------------------------------------------------------------
// Prefs & theme
// ---------------------------------------------------------------------------

let prefsTimer = null;
function persistPrefs() {
  if (prefsTimer) clearTimeout(prefsTimer);
  prefsTimer = setTimeout(async () => {
    try {
      await bf.storage.set(PREFS_KEY, {
        tolMm: state.tolMm,
        mode: state.mode,
        layerVis: state.layerVis,
        showPinLabels: state.showPinLabels,
        highlightDiff: state.highlightDiff,
        sameGray: state.sameGray
      });
    } catch {
      /* storage unavailable outside host */
    }
  }, 300);
}

async function loadPrefs() {
  try {
    const raw = await bf.storage.get(PREFS_KEY);
    const prefs = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!prefs || typeof prefs !== "object") return;
    if (typeof prefs.tolMm === "number" && isFinite(prefs.tolMm)) state.tolMm = prefs.tolMm;
    if (prefs.mode === "overlay" || prefs.mode === "diff" || prefs.mode === "side") state.mode = prefs.mode;
    if (prefs.layerVis && typeof prefs.layerVis === "object") {
      for (const def of LAYER_DEFS) {
        if (typeof prefs.layerVis[def.id] === "boolean") state.layerVis[def.id] = prefs.layerVis[def.id];
      }
    }
    if (typeof prefs.showPinLabels === "boolean") state.showPinLabels = prefs.showPinLabels;
    if (typeof prefs.highlightDiff === "boolean") state.highlightDiff = prefs.highlightDiff;
    if (typeof prefs.sameGray === "boolean") state.sameGray = prefs.sameGray;
  } catch {
    /* defaults */
  }
}

function syncControlsFromState() {
  el.inputTol.value = String(state.tolMm);
  el.optHighlight.checked = state.highlightDiff;
  el.optSameGray.checked = state.sameGray;
  el.optPinLabels.checked = state.showPinLabels;
  if (el.modeGroup) {
    el.modeGroup.querySelectorAll(".tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === state.mode);
    });
  }
  renderLayerToggles();
}

function applyTheme(theme) {
  if (!theme || typeof theme !== "object") return;
  const mode = theme.mode === "dark" ? "dark" : "light";
  state.isDark = mode === "dark";
  document.documentElement.classList.toggle("dark", state.isDark);
  const vars = theme.vars && typeof theme.vars === "object" ? theme.vars : {};
  for (const key of Object.keys(vars)) {
    if (key.startsWith("--") && typeof vars[key] === "string") {
      document.documentElement.style.setProperty(key, vars[key]);
    }
  }
  setPill(el.pillTheme, mode + " · " + (theme.style || theme.name || "boomflow"));
  renderCanvasPanel();
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

function bindFileInput(input, side) {
  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const raw = await readJsonFile(file);
      if (applySnapshot(side, raw, file.name)) {
        recompute();
        safeLog("info", "Loaded footprint snapshot", { side, file: file.name });
      }
    } catch (err) {
      showBanner("读取快照失败：" + (err && err.message ? err.message : String(err)), "error");
    } finally {
      input.value = "";
    }
  });
}

function bindEvents() {
  bindFileInput(el.fileOld, "old");
  bindFileInput(el.fileNew, "new");

  el.inputTol.addEventListener("change", () => {
    let v = Number(el.inputTol.value);
    if (!isFinite(v) || v <= 0) v = DEFAULT_TOL_MM;
    v = Math.min(1, Math.max(0.0001, v));
    state.tolMm = v;
    el.inputTol.value = String(v);
    persistPrefs();
    recompute();
  });

  el.btnSample.addEventListener("click", () => {
    const sample = buildSampleSnapshots();
    state.oldSnap = sample.oldSnap;
    state.newSnap = sample.newSnap;
    state.oldMeta = snapshotSummary(sample.oldSnap);
    state.newMeta = snapshotSummary(sample.newSnap);
    el.oldFileName.textContent = "示例旧库（" + state.oldMeta.itemCount + " 个封装）";
    el.newFileName.textContent = "示例新库（" + state.newMeta.itemCount + " 个封装）";
    el.oldFileName.classList.add("loaded");
    el.newFileName.classList.add("loaded");
    state.selectedKey = null;
    showBanner("已加载内置示例快照：R0402 一致、SOIC-8 变更、C0603 新增、D_SOD123 删除、Q_SOT23 未提取", "ok");
    recompute();
  });

  el.btnReset.addEventListener("click", () => {
    state.oldSnap = null;
    state.newSnap = null;
    state.oldMeta = null;
    state.newMeta = null;
    state.result = null;
    state.selectedKey = null;
    state.view = null;
    state.compiled = { old: null, new: null, key: null };
    el.oldFileName.textContent = "未加载旧库快照";
    el.newFileName.textContent = "未加载新库快照";
    el.oldFileName.classList.remove("loaded");
    el.newFileName.classList.remove("loaded");
    showBanner("");
    renderAll();
  });

  el.filterTabs.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-status]");
    if (!btn) return;
    state.statusFilter = btn.dataset.status;
    el.filterTabs.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === btn));
    renderList();
  });

  el.inputSearch.addEventListener("input", () => {
    state.search = el.inputSearch.value;
    renderList();
  });

  if (el.modeGroup) {
    el.modeGroup.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-mode]");
      if (!btn) return;
      state.mode = btn.dataset.mode;
      state.view = null;
      el.modeGroup.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === btn));
      persistPrefs();
      renderCanvasPanel();
    });
  }

  el.optHighlight.addEventListener("change", () => {
    state.highlightDiff = el.optHighlight.checked;
    persistPrefs();
    renderCanvasPanel();
  });
  el.optSameGray.addEventListener("change", () => {
    state.sameGray = el.optSameGray.checked;
    persistPrefs();
    renderCanvasPanel();
  });
  el.optPinLabels.addEventListener("change", () => {
    state.showPinLabels = el.optPinLabels.checked;
    persistPrefs();
    renderCanvasPanel();
  });

  el.btnZoomOut.addEventListener("click", () => zoomBy(1 / 1.25));
  el.btnZoomIn.addEventListener("click", () => zoomBy(1.25));
  el.btnFit.addEventListener("click", () => {
    state.view = null;
    fitView();
    renderCanvasPanel();
  });

  el.canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      zoomBy(ev.deltaY < 0 ? 1.12 : 1 / 1.12);
    },
    { passive: false }
  );

  let dragging = null;
  el.canvas.addEventListener("pointerdown", (ev) => {
    if (!state.view) return;
    dragging = { x: ev.clientX, y: ev.clientY, tx: state.view.tx, ty: state.view.ty };
    el.canvas.setPointerCapture(ev.pointerId);
  });
  el.canvas.addEventListener("pointermove", (ev) => {
    if (!dragging || !state.view) return;
    state.view.tx = dragging.tx + (ev.clientX - dragging.x);
    state.view.ty = dragging.ty + (ev.clientY - dragging.y);
    renderCanvasPanel();
  });
  const endDrag = () => {
    dragging = null;
  };
  el.canvas.addEventListener("pointerup", endDrag);
  el.canvas.addEventListener("pointercancel", endDrag);

  window.addEventListener("resize", () => {
    renderCanvasPanel();
  });
}

function zoomBy(factor) {
  const item = selectedItem();
  if (!item) return;
  const { oldFp, newFp } = ensureCompiled(item);
  const w = el.canvas.clientWidth || 600;
  const h = el.canvas.clientHeight || 400;
  if (!state.view) {
    state.view = makeFitView(w, h, unionBBox(oldFp && oldFp.bb, newFp && newFp.bb));
  }
  const cx = w / 2;
  const cy = h / 2;
  const nextScale = Math.min(5000, Math.max(2, state.view.scale * factor));
  const k = nextScale / state.view.scale;
  state.view.tx = cx - (cx - state.view.tx) * k;
  state.view.ty = cy - (cy - state.view.ty) * k;
  state.view.scale = nextScale;
  renderCanvasPanel();
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot() {
  bindEvents();
  renderLayerToggles();
  renderAll();

  try {
    const info = await bf.ready(2500);
    setPill(el.pillHost, "BoomFlow 已连接");
    safeLog("info", "footprint-compare WebUI ready", { host: info && info.host });
    await loadPrefs();
    syncControlsFromState();
    if (state.oldSnap || state.newSnap) recompute();
    else renderAll();
    try {
      const usage = await bf.storage.usage();
      const bytes = usage && typeof usage.bytes === "number" ? usage.bytes : 0;
      setPill(el.pillStorage, "storage: " + bytes + " B");
    } catch {
      setPill(el.pillStorage, "storage: —");
    }
  } catch {
    setPill(el.pillHost, "离线预览模式");
  }

  try {
    const theme = bf.theme.currentTheme;
    if (theme) applyTheme(theme);
    bf.theme.onChange((next) => applyTheme(next));
  } catch {
    /* theme unavailable */
  }
}

void boot();
