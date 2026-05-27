// ═══════════════════════════════════════════════════════
// MAIN — Event binding & initialization
// ═══════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {

  // ── Batch upload ───────────────────────────────────────
  $('btnBatchApp').addEventListener('click',    () => triggerBatch('app'));
  $('btnBatchDesign').addEventListener('click', () => triggerBatch('design'));
  $('batchApp').addEventListener('change', e => {
    batchLoadFiles(sortedFiles(e.target.files), 'app');
    e.target.value = '';
  });
  $('batchDesign').addEventListener('change', e => {
    batchLoadFiles(sortedFiles(e.target.files), 'design');
    e.target.value = '';
  });
  $('btnClearAll').addEventListener('click', clearAll);

  // ── Inline upload file inputs ──────────────────────────
  $('ifileApp').addEventListener('change', e => {
    if (e.target.files[0] && S.activeIdx >= 0)
      loadFileToPair(e.target.files[0], S.activeIdx, 'app');
    e.target.value = '';
  });
  $('ifileDesign').addEventListener('change', e => {
    if (e.target.files[0] && S.activeIdx >= 0)
      loadFileToPair(e.target.files[0], S.activeIdx, 'design');
    e.target.value = '';
  });
  initInlineDrop();

  // ── Clipboard paste ────────────────────────────────────
  document.addEventListener('paste', e => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (!item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (S.activeIdx >= 0) {
        const pair = S.pairs[S.activeIdx];
        loadFileToPair(file, S.activeIdx, !pair.app.img ? 'app' : 'design');
      } else {
        S.pairs.push(mkPair(nextId()));
        selectPair(S.pairs.length - 1);
        loadFileToPair(file, S.activeIdx, 'app');
      }
      break;
    }
  });

  // ── View mode buttons ──────────────────────────────────
  $('viewModes').addEventListener('click', e => {
    const btn = e.target.closest('.view-btn');
    if (!btn) return;
    S.mode = btn.dataset.mode;
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b === btn));
    $('opacGrp').style.display   = S.mode === 'overlay' ? 'flex'  : 'none';
    $('flickGrp').style.display  = S.mode === 'flicker' ? 'flex'  : 'none';
    $('splitLine').style.display = S.mode === 'split'   ? 'block' : 'none';
    if (S.mode === 'flicker') startFlicker(); else { stopFlicker(); renderView(); }
  });

  // ── Sliders ────────────────────────────────────────────
  $('threshSlider').addEventListener('input', () => {
    S.threshold = parseInt($('threshSlider').value);
    $('threshVal').textContent = S.threshold;
    recomputeActiveDiff();
  });
  $('opacSlider').addEventListener('input', () => {
    S.opacity = parseInt($('opacSlider').value) / 100;
    $('opacVal').textContent = $('opacSlider').value + '%';
    if (S.mode === 'overlay') renderView();
  });
  $('flickSlider').addEventListener('input', () => {
    S.flickerInterval = parseInt($('flickSlider').value);
    $('flickVal').textContent = (S.flickerInterval / 1000).toFixed(1) + 's';
    if (S.flickerOn) startFlicker();
  });

  // ── Zoom ───────────────────────────────────────────────
  $('zoomIn') .addEventListener('click', () => changeZoom(+1));
  $('zoomOut').addEventListener('click', () => changeZoom(-1));
  $('zoomFit').addEventListener('click', fitZoom);
  // Attach wheel to both wrapper and scroll area (scroll area may not exist yet on first load)
  const _wheelTarget = $('canvasScrollArea') || $('canvasWrapper');
  _wheelTarget.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    changeZoom(e.deltaY < 0 ? +1 : -1);
  }, { passive: false });

  // ── Marker toggle ──────────────────────────────────────
  $('markerToggle').addEventListener('click', () => {
    S.markerMode = !S.markerMode;
    $('markerToggle').classList.toggle('active', S.markerMode);
    $('markerOverlay').classList.toggle('active', S.markerMode);
  });

  // Add marker on canvas click
  $('markerOverlay').addEventListener('click', e => {
    if (!S.markerMode) return;
    if (e.target.closest('.m-dot')) return;
    closePopover();
    const mainCanvas = $('mainCanvas');
    const cRect = mainCanvas.getBoundingClientRect();
    const fracX = (e.clientX - cRect.left) / cRect.width;
    const fracY = (e.clientY - cRect.top)  / cRect.height;
    if (fracX < 0 || fracY < 0 || fracX > 1 || fracY > 1) return;

    const pair = S.pairs[S.activeIdx];
    if (!pair) return;
    const marker = { id: nextMarkerId(), x: fracX, y: fracY, text: '', isNew: true, isAI: false };
    pair.markers.push(marker);
    renderMarkers();
    renderMarkersList();
    openPopover(marker.id, e.clientX, e.clientY, true);
  });

  // Click on existing marker dot
  document.addEventListener('click', e => {
    const dot = e.target.closest('.m-dot');
    if (!dot) return;
    e.stopPropagation();
    const markerId = parseInt(dot.dataset.markerId);
    if (isNaN(markerId)) return;
    $('popoverDelete').style.display = 'inline-flex';
    openPopover(markerId, e.clientX, e.clientY, false);
  });

  // ── Popover ────────────────────────────────────────────
  $('popoverSave').addEventListener('click', () => {
    if (!S.editingMarkerId) return closePopover();
    const pair = S.pairs[S.activeIdx];
    const marker = pair?.markers.find(m => m.id === S.editingMarkerId);
    if (marker) { marker.text = $('markerTextInput').value.trim(); marker.isNew = false; }
    closePopover(); renderMarkers(); renderMarkersList();
  });
  $('popoverCancel').addEventListener('click', () => {
    const pair = S.pairs[S.activeIdx];
    if (pair && S.editingMarkerId) {
      const idx = pair.markers.findIndex(m => m.id === S.editingMarkerId && m.isNew);
      if (idx >= 0) pair.markers.splice(idx, 1);
    }
    closePopover(); renderMarkers(); renderMarkersList();
  });
  $('popoverDelete').addEventListener('click', () => {
    if (!S.editingMarkerId) return closePopover();
    deleteMarker(S.editingMarkerId);
    closePopover();
  });
  $('markerTextInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('popoverSave').click();
    if (e.key === 'Escape') $('popoverCancel').click();
  });
  document.addEventListener('click', e => {
    const popover = $('markerPopover');
    if (popover.classList.contains('visible') &&
        !popover.contains(e.target) &&
        !e.target.closest('.m-dot')) {
      $('popoverCancel').click();
    }
  }, true);

  // ── Markers list interactions ──────────────────────────
  $('btnClearMarkers').addEventListener('click', clearAllMarkers);
  $('markersList').addEventListener('click', e => {
    const scrollEl = e.target.closest('[data-scroll-marker]');
    if (scrollEl) scrollToMarker(parseInt(scrollEl.dataset.scrollMarker));
    const delEl = e.target.closest('[data-del-marker]');
    if (delEl) { e.stopPropagation(); deleteMarker(parseInt(delEl.dataset.delMarker)); }
  });

  // ── Sidebar pair interactions ──────────────────────────
  $('pairsList').addEventListener('dblclick', e => {
    const nm = e.target.closest('[data-rename-id]');
    if (nm) startRename(parseInt(nm.dataset.renameId));
  });
  $('pairsList').addEventListener('click', e => {
    const delBtn = e.target.closest('[data-del-id]');
    if (delBtn) { e.stopPropagation(); deletePair(parseInt(delBtn.dataset.delId), e); }
  });

  // ── Inline upload clear buttons (delegated) ───────────
  $('canvasSection').addEventListener('click', e => {
    const clrBtn = e.target.closest('[data-clear-pair]');
    if (clrBtn) {
      e.stopPropagation();
      clearPairImage(parseInt(clrBtn.dataset.clearPair), clrBtn.dataset.clearType, e);
    }
  });

  // ── Split drag ─────────────────────────────────────────
  const mainCanvas    = $('mainCanvas');
  const _scrollArea   = () => $('canvasScrollArea') || $('canvasWrapper');
  _scrollArea().addEventListener('mousedown', e => {
    if (S.mode !== 'split' || S.markerMode) return;
    S.draggingSplit = true; updateSplit(e);
  });
  document.addEventListener('mousemove', e => { if (S.draggingSplit) updateSplit(e); });
  document.addEventListener('mouseup',   ()  => { S.draggingSplit = false; });

  function updateSplit(e) {
    const cRect = mainCanvas.getBoundingClientRect();
    S.splitPos = Math.max(0.01, Math.min(0.99, (e.clientX - cRect.left) / cRect.width));
    renderView();
    $('splitLine').style.left = (S.splitPos * cRect.width) + 'px';
  }

  // ── Pixel inspector ────────────────────────────────────
  _scrollArea().addEventListener('mousemove', e => {
    const inspector = $('inspector');
    if (S.markerMode || S.activeIdx < 0 || (S.mode !== 'diff' && S.mode !== 'overlay')) {
      inspector.style.display = 'none'; return;
    }
    const pair = S.pairs[S.activeIdx];
    if (!pair?.app.data) return;
    const cRect = mainCanvas.getBoundingClientRect();
    const px = Math.floor((e.clientX - cRect.left) / cRect.width  * pair.size.w);
    const py = Math.floor((e.clientY - cRect.top)  / cRect.height * pair.size.h);
    if (px < 0 || py < 0 || px >= pair.size.w || py >= pair.size.h) {
      inspector.style.display = 'none'; return;
    }
    const i  = (py * pair.size.w + px) * 4;
    const pA = pair.app.data.data, pD = pair.design.data.data;
    const cA = [pA[i], pA[i+1], pA[i+2]], cD = [pD[i], pD[i+1], pD[i+2]];
    const delta = Math.round(Math.sqrt((cA[0]-cD[0])**2 + (cA[1]-cD[1])**2 + (cA[2]-cD[2])**2));
    const hex = ([r,g,b]) => '#' + [r,g,b].map(x => x.toString(16).padStart(2,'0')).join('');
    inspector.innerHTML = `
      <div class="insp-row"><div class="insp-swatch" style="background:${hex(cA)}"></div><span>APP: ${hex(cA)}</span></div>
      <div class="insp-row"><div class="insp-swatch" style="background:${hex(cD)}"></div><span>设计: ${hex(cD)}</span></div>
      <div style="margin-top:4px;color:var(--muted)">Δ=${delta} · (${px},${py})</div>
    `;
    inspector.style.display = 'block';
    inspector.style.left = (e.clientX + 14) + 'px';
    inspector.style.top  = (e.clientY - 10) + 'px';
    const ir = inspector.getBoundingClientRect();
    if (ir.right  > window.innerWidth)  inspector.style.left = (e.clientX - ir.width - 14) + 'px';
    if (ir.bottom > window.innerHeight) inspector.style.top  = (e.clientY - ir.height + 10) + 'px';
  });
  _scrollArea().addEventListener('mouseleave', () => { $('inspector').style.display = 'none'; });

  // ── AI analyze button ──────────────────────────────────
  $('btnAiAnalyze').addEventListener('click', () => {
    if (S.activeIdx >= 0) runAIAnalysis(S.activeIdx);
  });
  $('btnReanalyze').addEventListener('click', () => {
    if (S.activeIdx >= 0) runAIAnalysis(S.activeIdx);
  });

  // AI issues panel: click to scroll to marker
  $('aiIssueList').addEventListener('click', e => {
    const item = e.target.closest('.ai-issue-item');
    if (!item) return;
    const mid = parseInt(item.dataset.markerId);
    if (!isNaN(mid) && mid) scrollToMarker(mid);
  });

  // ── Settings panel ─────────────────────────────────────
  $('settingsToggle').addEventListener('click', () => {
    const body  = $('settingsBody');
    const arrow = $('settingsArrow');
    const open  = body.style.display !== 'none';
    body.style.display = open ? 'none' : 'block';
    arrow.classList.toggle('open', !open);
  });
  $('btnKeySave').addEventListener('click', saveApiKey);
  $('btnKeyClear').addEventListener('click', clearApiKey);
  $('apiKeyInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveApiKey();
  });
  // Provider selector change
  $('providerSelect').addEventListener('change', e => {
    onProviderChange(e.target.value);
  });
  // Model select: show custom input when "自定义" chosen
  $('modelSelect').addEventListener('change', e => {
    $('customModelInput').style.display = e.target.value === '__custom__' ? 'block' : 'none';
  });
  // Click header status chip to open settings
  $('aiKeyStatus').addEventListener('click', () => {
    $('settingsBody').style.display = 'block';
    $('settingsArrow').classList.add('open');
    $('apiKeyInput').focus();
  });

  // Max regions slider
  $('maxRegionsSlider').addEventListener('input', () => {
    S.maxRegions = parseInt($('maxRegionsSlider').value);
    $('maxRegionsVal').textContent = S.maxRegions;
    renderClusters();
    const pair = S.pairs[S.activeIdx];
    if (pair) renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair);
  });

  // ── Offset controls ────────────────────────────────────
  $('offsetUp').addEventListener('click', () => {
    const pair = S.pairs[S.activeIdx];
    if (!pair) return;
    pair.offsetY -= 1;
    updateOffsetDisplay(pair);
    renderView();
  });
  $('offsetDown').addEventListener('click', () => {
    const pair = S.pairs[S.activeIdx];
    if (!pair) return;
    pair.offsetY += 1;
    updateOffsetDisplay(pair);
    renderView();
  });
  $('btnResetOffset').addEventListener('click', () => {
    const pair = S.pairs[S.activeIdx];
    if (!pair) return;
    pair.offsetY = 0;
    updateOffsetDisplay(pair);
    renderView();
  });
  $('btnConfirmOffset').addEventListener('click', async () => {
    const pair = S.pairs[S.activeIdx];
    if (!pair?.diff.result) return;
    const btn = $('btnConfirmOffset');
    btn.disabled = true;
    btn.textContent = '比对中…';
    await runPairComparison(S.activeIdx);
    // Directly refresh canvas with new diff — bypass renderDetailForActive to avoid stale state
    const mc = $('mainCanvas');
    mc.width  = pair.size.w;
    mc.height = pair.size.h;
    renderView();
    renderClusters();
    updateStats();
    renderMarkers();
    renderMarkersList();
    renderSidebarItem(S.activeIdx);
    renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair);
    updateHeader();
    updateOffsetDisplay(pair);
    btn.disabled = false;
    btn.textContent = '✓ 确认重新比对';
  });

  // ── Arrow keys: vertical offset adjustment ─────────────
  document.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (S.activeIdx < 0) return;
    const pair = S.pairs[S.activeIdx];
    if (!pair?.diff.result) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    pair.offsetY += e.key === 'ArrowDown' ? step : -step;
    updateOffsetDisplay(pair);
    renderView();
  });

  // ── Export ─────────────────────────────────────────────
  $('btnExportAll').addEventListener('click', exportAllReport);

  // ── Guide lines ────────────────────────────────────────
  initGuides();
  $('btnClearGuides').addEventListener('click', clearGuides);

  // ── Initialize settings (loads providers from server) ──
  initSettings();

});
