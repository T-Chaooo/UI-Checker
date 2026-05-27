// ═══════════════════════════════════════════════════════
// VIEW RENDERING
// ═══════════════════════════════════════════════════════

function renderView() {
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair?.app.canvas || !pair?.design.canvas || !pair?.diff.canvas) return;

  const mainCanvas = $('mainCanvas');
  const splitLine  = $('splitLine');
  const ctx = mainCanvas.getContext('2d');
  const { w, h } = pair.size;

  ctx.clearRect(0, 0, w, h);
  const oy = pair.offsetY || 0; // vertical offset: positive = app shifts down

  switch (S.mode) {
    case 'diff':
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      ctx.globalAlpha = 0.38; ctx.drawImage(pair.app.canvas, 0, oy);
      ctx.globalAlpha = 1;    ctx.drawImage(pair.diff.canvas, 0, 0);
      ctx.restore();
      break;

    case 'overlay':
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      ctx.globalAlpha = 1 - S.opacity; ctx.drawImage(pair.design.canvas, 0, 0);
      ctx.globalAlpha = S.opacity;     ctx.drawImage(pair.app.canvas, 0, oy);
      ctx.globalAlpha = 1;
      ctx.restore();
      break;

    case 'split': {
      const sx = Math.round(w * S.splitPos);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, sx, h); ctx.clip();
      ctx.drawImage(pair.app.canvas, 0, oy); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(sx, 0, w - sx, h); ctx.clip();
      ctx.drawImage(pair.design.canvas, 0, 0); ctx.restore();
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 6;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
      ctx.restore();
      // Sync split line overlay (positioned relative to canvasInner)
      const cRect = mainCanvas.getBoundingClientRect();
      splitLine.style.left = (S.splitPos * cRect.width) + 'px';
      break;
    }

    case 'flicker':
      ctx.drawImage(S.flickerPhase === 0 ? pair.app.canvas : pair.design.canvas, 0, 0);
      break;
  }
}

// ═══════════════════════════════════════════════════════
// ZOOM
// ═══════════════════════════════════════════════════════

function applyZoom() {
  const pair = S.pairs[S.activeIdx];
  if (!pair?.diff.result) return;

  const mainCanvas  = $('mainCanvas');
  const canvasInner = $('canvasInner');
  const zoomDisplay = $('zoomDisplay');

  const { w, h } = pair.size;
  const dW = Math.round(w * S.zoom);
  const dH = Math.round(h * S.zoom);
  mainCanvas.style.width    = dW + 'px';
  mainCanvas.style.height   = dH + 'px';
  canvasInner.style.width   = dW + 'px';
  canvasInner.style.height  = dH + 'px';
  zoomDisplay.textContent   = Math.round(S.zoom * 100) + '%';
  renderMarkers();
  renderClusters();
  renderGuides();
}

function changeZoom(dir) {
  const lvls = S.ZOOM_LEVELS;
  let idx = lvls.findIndex(l => Math.abs(l - S.zoom) < 0.01);
  if (idx < 0) idx = lvls.findIndex(l => l >= S.zoom);
  idx = Math.max(0, Math.min(lvls.length - 1, idx + dir));
  S.zoom = lvls[idx];
  // Save zoom to current pair
  const pair = S.pairs[S.activeIdx];
  if (pair) pair.zoom = S.zoom;
  applyZoom();
}

function fitZoom() {
  const pair = S.pairs[S.activeIdx];
  if (!pair?.size.w) return;
  const canvasWrapper = $('canvasScrollArea') || $('canvasWrapper');
  const avW = canvasWrapper.clientWidth  - 40;
  const avH = canvasWrapper.clientHeight - 40;
  if (avW <= 0 || avH <= 0) return; // container not ready yet
  const newZoom = Math.min(1, avW / pair.size.w, avH / pair.size.h);
  if (Math.abs(newZoom - S.zoom) < 0.005 && pair.zoom !== null) return; // avoid shrink loop
  S.zoom = newZoom;
  pair.zoom = S.zoom; // save to pair
  applyZoom();
}

// ═══════════════════════════════════════════════════════
// FLICKER
// ═══════════════════════════════════════════════════════

function startFlicker() {
  stopFlicker();
  S.flickerOn = true; S.flickerPhase = 0;
  renderView();
  S.flickerTimer = setInterval(() => { S.flickerPhase ^= 1; renderView(); }, S.flickerInterval);
}

function stopFlicker() {
  S.flickerOn = false;
  if (S.flickerTimer) { clearInterval(S.flickerTimer); S.flickerTimer = null; }
}

// ═══════════════════════════════════════════════════════
// CLUSTER OVERLAY (bounding boxes on canvas)
// ═══════════════════════════════════════════════════════

function renderClusters() {
  const overlay = $('clusterOverlay');
  if (!overlay) return;
  overlay.innerHTML = '';
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair?.clusters?.length) return;

  const mainCanvas = $('mainCanvas');
  const dW = mainCanvas.clientWidth  || mainCanvas.width;
  const dH = mainCanvas.clientHeight || mainCanvas.height;
  const scaleX = dW / pair.size.w;
  const scaleY = dH / pair.size.h;

  pair.clusters.slice(0, S.maxRegions).forEach((c, i) => {
    const box = document.createElement('div');
    box.className = `cluster-box ${c.severity}`;
    box.style.left   = (c.x * scaleX) + 'px';
    box.style.top    = (c.y * scaleY) + 'px';
    box.style.width  = (c.w * scaleX) + 'px';
    box.style.height = (c.h * scaleY) + 'px';
    box.title = `区域 ${i + 1} · ${c.severity} · ${c.diffPixels}px`;

    const lbl = document.createElement('div');
    lbl.className = 'cluster-label';
    lbl.textContent = i + 1;
    box.appendChild(lbl);

    overlay.appendChild(box);
  });
}
