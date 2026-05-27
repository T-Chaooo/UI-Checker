// ═══════════════════════════════════════════════════════
// GUIDE LINES — Figma-style horizontal / vertical guides
// ═══════════════════════════════════════════════════════
// pos is stored in canvas pixel coordinates (origin = canvas top-left).
// Rulers span the full preview area and tick numbers show canvas coords.
// Scroll offset is read from #canvasScrollArea so ticks stay aligned.

function initGuides() {
  const rulerH = $('rulerTop');
  const rulerV = $('rulerLeft');
  if (!rulerH || !rulerV) return;

  // Drag from horizontal ruler → create horizontal guide
  rulerH.addEventListener('mousedown', e => {
    e.preventDefault();
    S.draggingGuide = { stage: 'creating', guideType: 'h', id: null };
  });

  // Drag from vertical ruler → create vertical guide
  rulerV.addEventListener('mousedown', e => {
    e.preventDefault();
    S.draggingGuide = { stage: 'creating', guideType: 'v', id: null };
  });

  // Redraw rulers on scroll so tick labels track position
  const scrollArea = $('canvasScrollArea');
  if (scrollArea) {
    scrollArea.addEventListener('scroll', () => renderRulers(), { passive: true });
  }

  document.addEventListener('mousemove', _onGuideDragMove);
  document.addEventListener('mouseup',   _onGuideDragEnd);
}

// ── Drag handlers ─────────────────────────────────────

function _onGuideDragMove(e) {
  if (!S.draggingGuide) return;
  _updateGuidePreview(S.draggingGuide.guideType, e);
}

function _updateGuidePreview(type, e) {
  const overlay    = $('guideOverlay');
  const mainCanvas = $('mainCanvas');
  if (!overlay || !mainCanvas) return;
  const cRect = mainCanvas.getBoundingClientRect();

  let preview = document.getElementById('guidePreview');
  if (!preview) {
    preview = document.createElement('div');
    preview.id = 'guidePreview';
    overlay.appendChild(preview);
  }
  preview.className = `guide-line guide-${type} guide-preview`;

  if (type === 'h') {
    preview.style.top  = (e.clientY - cRect.top) + 'px';
    preview.style.left = '';
  } else {
    preview.style.left = (e.clientX - cRect.left) + 'px';
    preview.style.top  = '';
  }
}

function _onGuideDragEnd(e) {
  if (!S.draggingGuide) return;
  const drag = S.draggingGuide;
  S.draggingGuide = null;

  const preview = document.getElementById('guidePreview');
  if (preview) preview.remove();

  const pair = S.pairs[S.activeIdx];
  if (!pair) { renderGuides(); return; }

  const mainCanvas = $('mainCanvas');
  if (!mainCanvas) { renderGuides(); return; }
  const cRect = mainCanvas.getBoundingClientRect();

  const inside =
    e.clientX >= cRect.left && e.clientX <= cRect.right &&
    e.clientY >= cRect.top  && e.clientY <= cRect.bottom;

  if (drag.stage === 'moving' && drag.id !== null) {
    if (!inside) {
      pair.guides = pair.guides.filter(g => g.id !== drag.id);
    } else {
      const g = pair.guides.find(g => g.id === drag.id);
      if (g) g.pos = _canvasPosFromMouse(drag.guideType, e, cRect, pair.size);
    }
  } else if (drag.stage === 'creating' && inside) {
    pair.guides.push({
      id:   nextMarkerId(),
      type: drag.guideType,
      pos:  _canvasPosFromMouse(drag.guideType, e, cRect, pair.size),
    });
  }

  renderGuides();
}

function _canvasPosFromMouse(type, e, cRect, size) {
  if (type === 'h') {
    return Math.round(Math.max(0, Math.min(1, (e.clientY - cRect.top)  / cRect.height)) * size.h);
  } else {
    return Math.round(Math.max(0, Math.min(1, (e.clientX - cRect.left) / cRect.width))  * size.w);
  }
}

// ── Render guide lines ────────────────────────────────

function renderGuides() {
  renderRulers();

  const overlay = $('guideOverlay');
  if (!overlay) return;

  overlay.querySelectorAll('.guide-line:not(.guide-preview)').forEach(el => el.remove());

  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair?.guides?.length) return;

  const mainCanvas = $('mainCanvas');
  if (!mainCanvas) return;

  const dW  = mainCanvas.clientWidth  || parseInt(mainCanvas.style.width)  || mainCanvas.width;
  const dH  = mainCanvas.clientHeight || parseInt(mainCanvas.style.height) || mainCanvas.height;
  const scX = pair.size.w ? dW / pair.size.w : 1;
  const scY = pair.size.h ? dH / pair.size.h : 1;

  pair.guides.forEach(g => {
    const el = document.createElement('div');
    el.className = `guide-line guide-${g.type}`;
    el.dataset.guideId = g.id;

    if (g.type === 'h') {
      el.style.top  = (g.pos * scY) + 'px';
    } else {
      el.style.left = (g.pos * scX) + 'px';
    }

    el.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      S.draggingGuide = { stage: 'moving', guideType: g.type, id: g.id };
    });

    overlay.appendChild(el);
  });
}

// ── Ruler tick marks ──────────────────────────────────
// Rulers are fixed strips spanning the full preview area.
// We read the scroll offset from canvasScrollArea so that tick labels
// stay correctly aligned with the canvas content below/beside them.

function renderRulers() {
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair?.size.w) return;

  const mainCanvas = $('mainCanvas');
  const scrollArea = $('canvasScrollArea');
  if (!mainCanvas || !scrollArea) return;

  const dW = mainCanvas.clientWidth  || parseInt(mainCanvas.style.width)  || mainCanvas.width;
  const dH = mainCanvas.clientHeight || parseInt(mainCanvas.style.height) || mainCanvas.height;
  if (!dW || !dH) return;

  const scX = dW / pair.size.w;
  const scY = dH / pair.size.h;

  // Ruler canvas spans the full visible width/height of the scroll area viewport
  const vpW = scrollArea.clientWidth;
  const vpH = scrollArea.clientHeight;

  // getBoundingClientRect accounts for both scroll position and centering margin,
  // giving us exactly where canvas (0,0) lands inside the ruler strip.
  const canvasRect    = mainCanvas.getBoundingClientRect();
  const scrollRect    = scrollArea.getBoundingClientRect();
  const canvasOffX    = canvasRect.left - scrollRect.left;   // ruler-x where canvas x=0 appears
  const canvasOffY    = canvasRect.top  - scrollRect.top;    // ruler-y where canvas y=0 appears

  _drawRulerH($('rulerTop'),  vpW, scX, pair.size.w, canvasOffX);
  _drawRulerV($('rulerLeft'), vpH, scY, pair.size.h, canvasOffY);
}

// Draw horizontal ruler. canvasOffX = where canvas x=0 lands in ruler px coords.
function _drawRulerH(el, vpW, scX, canvasW, canvasOffX) {
  if (!el || vpW <= 0) return;

  let rc = el.querySelector('canvas');
  if (!rc) {
    rc = document.createElement('canvas');
    rc.style.display = 'block';
    el.appendChild(rc);
  }
  rc.width  = vpW; rc.height = 14;
  rc.style.width = vpW + 'px'; rc.style.height = '14px';

  const interval = _niceInterval(scX);
  const ctx = rc.getContext('2d');
  ctx.clearRect(0, 0, vpW, 14);
  ctx.strokeStyle  = 'rgba(255,255,255,.28)';
  ctx.fillStyle    = 'rgba(170,190,210,.85)';
  ctx.font         = '7.5px system-ui, sans-serif';
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'top';
  ctx.lineWidth    = 0.5;

  for (let px = 0; px <= canvasW; px += interval) {
    const x = canvasOffX + px * scX;   // position in ruler strip
    if (x > vpW) break;
    if (x < 0)   continue;

    const isMajor = (px % (interval * 5) === 0) || px === 0;
    const xi      = Math.round(x);

    ctx.beginPath();
    ctx.moveTo(xi + 0.5, 14 - (isMajor ? 8 : 4));
    ctx.lineTo(xi + 0.5, 14);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(String(px), Math.min(xi + 2, vpW - 26), 1);
    }
  }
}

// Draw vertical ruler. canvasOffY = where canvas y=0 lands in ruler px coords.
function _drawRulerV(el, vpH, scY, canvasH, canvasOffY) {
  if (!el || vpH <= 0) return;

  let rc = el.querySelector('canvas');
  if (!rc) {
    rc = document.createElement('canvas');
    rc.style.display = 'block';
    el.appendChild(rc);
  }
  rc.width  = 14; rc.height = vpH;
  rc.style.width = '14px'; rc.style.height = vpH + 'px';

  const interval = _niceInterval(scY);
  const ctx = rc.getContext('2d');
  ctx.clearRect(0, 0, 14, vpH);
  ctx.strokeStyle = 'rgba(255,255,255,.28)';
  ctx.fillStyle   = 'rgba(170,190,210,.85)';
  ctx.font        = '7.5px system-ui, sans-serif';
  ctx.lineWidth   = 0.5;

  for (let px = 0; px <= canvasH; px += interval) {
    const y = canvasOffY + px * scY;
    if (y > vpH) break;
    if (y < 0)   continue;

    const isMajor = (px % (interval * 5) === 0) || px === 0;
    const yi      = Math.round(y);

    ctx.beginPath();
    ctx.moveTo(14 - (isMajor ? 8 : 4), yi + 0.5);
    ctx.lineTo(14,                      yi + 0.5);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(9, Math.min(yi + 2, vpH - 14));
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign    = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(px), 0, 0);
      ctx.restore();
    }
  }
}

// Smallest interval so ticks are at least 8px apart in display space
function _niceInterval(scale) {
  const candidates = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  for (const c of candidates) {
    if (c * scale >= 8) return c;
  }
  return 2000;
}

// ── Public ────────────────────────────────────────────

function clearGuides() {
  const pair = S.pairs[S.activeIdx];
  if (!pair) return;
  pair.guides = [];
  renderGuides();
}
