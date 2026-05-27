// ═══════════════════════════════════════════════════════
// GLOBAL STATE
// ═══════════════════════════════════════════════════════
const S = {
  pairs:           [],
  activeIdx:       -1,
  mode:            'diff',       // 'diff' | 'overlay' | 'split' | 'flicker'
  threshold:       10,
  opacity:         0.5,
  splitPos:        0.5,
  flickerOn:       false,
  flickerTimer:    null,
  flickerPhase:    0,
  flickerInterval: 600,
  draggingSplit:   false,
  draggingGuide:   null,  // null | {stage:'creating'|'moving', guideType:'h'|'v', id:null|number}
  zoom:            1.0,
  ZOOM_LEVELS:     [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0],
  markerMode:      false,
  editingMarkerId: null,
  aiRunning:       false,
  maxRegions:      5,
};

let _nextId = 1, _nextMarkerId = 1;

// ── Factory Functions ────────────────────────────────────
function mkPair(id) {
  return {
    id,
    name: `页面 ${id}`,
    app:    { img: null, data: null, canvas: null, src: null },
    design: { img: null, data: null, canvas: null, src: null },
    diff:   { canvas: null, result: null },
    size:   { w: 0, h: 0 },
    zoom:     null, // null = auto-fit on first show; number = user/fit zoom
    offsetY:          0,   // visual + comparison offset (px, ↑↓ adjustable)
    lastComparedOffsetY: 0,  // offset used in last runPairComparison
    guides:   [],   // [{id,type:'h'|'v',pos}]  pos in canvas px
    markers:  [],
    clusters: [],   // [{x,y,w,h,diffPixels,severity}]
    aiIssues: [],   // [{region,type,severity,description,reason,suggestion,markerId}]
    aiStatus: null, // null | 'running' | 'done' | 'error' | 'none'
  };
}

function nextId()       { return _nextId++; }
function nextMarkerId() { return _nextMarkerId++; }

// ── Utilities ────────────────────────────────────────────
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Shorthand DOM selector
const $ = id => document.getElementById(id);
