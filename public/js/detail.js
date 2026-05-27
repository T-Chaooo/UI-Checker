// ═══════════════════════════════════════════════════════
// DETAIL AREA — PAIR SELECTION & RENDERING
// ═══════════════════════════════════════════════════════

function selectPair(idx) {
  if (idx < 0 || idx >= S.pairs.length) return;
  S.activeIdx = idx;
  stopFlicker();
  closePopover();
  renderSidebar();
  renderDetailForActive();
  updateHeader();
}

function renderDetailForActive() {
  const pair = S.pairs[S.activeIdx];
  if (!pair) { renderDetailEmpty(); return; }

  $('detailEmpty').style.display = 'none';
  renderInlineUpload(pair);

  // Size mismatch warning
  const iA = pair.app.img, iD = pair.design.img;
  if (iA && iD && (iA.naturalWidth !== iD.naturalWidth || iA.naturalHeight !== iD.naturalHeight)) {
    const rW = (iA.naturalWidth / iD.naturalWidth).toFixed(2);
    $('sizeWarning').style.display = 'block';
    $('sizeWarning').innerHTML =
      `⚠️ <b>尺寸不一致</b>：APP 截图 ${iA.naturalWidth}×${iA.naturalHeight}，` +
      `设计图 ${iD.naturalWidth}×${iD.naturalHeight}（宽度比 ${rW}x）。已按设计图缩放对比。`;
  } else {
    $('sizeWarning').style.display = 'none';
  }

  if (pair.diff.result) {
    $('controlsBar').style.display   = 'flex';
    $('canvasWrapper').style.display = 'grid';

    const mainCanvas = $('mainCanvas');
    mainCanvas.width  = pair.size.w;
    mainCanvas.height = pair.size.h;
    // Restore saved zoom or auto-fit on first show
    if (pair.zoom !== null && pair.zoom !== undefined) {
      S.zoom = pair.zoom;
      applyZoom();
    } else {
      setTimeout(fitZoom, 50);
    }

    document.querySelectorAll('.view-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.mode === S.mode)
    );
    $('splitLine').style.display = S.mode === 'split'   ? 'block' : 'none';
    $('opacGrp').style.display   = S.mode === 'overlay' ? 'flex'  : 'none';
    $('flickGrp').style.display  = S.mode === 'flicker' ? 'flex'  : 'none';

    // Sync offset indicator
    updateOffsetDisplay(pair);

    if (S.mode === 'flicker') startFlicker(); else renderView();
    updateStats();
    renderMarkers();
    renderMarkersList();
    renderClusters();
    renderGuides();
    renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair);
  } else {
    $('controlsBar').style.display   = 'none';
    $('canvasWrapper').style.display = 'none';
    $('statsPanel').innerHTML = '';
    $('markersPanel').style.display = 'none';
  }
}

function renderDetailEmpty() {
  $('detailEmpty').style.display   = 'flex';
  $('inlineUpload').style.display  = 'none';
  $('sizeWarning').style.display   = 'none';
  $('controlsBar').style.display   = 'none';
  $('canvasWrapper').style.display = 'none';
  $('statsPanel').innerHTML = '';
  $('markersPanel').style.display  = 'none';
}

function renderInlineUpload(pair) {
  const renderZone = (zone, type) => {
    const p = pair[type];
    if (p.img) {
      zone.classList.add('has-image');
      zone.innerHTML = `
        <div class="idz-preview"><img src="${p.src}" alt="${type}"></div>
        <div class="idz-info">${p.img.naturalWidth}×${p.img.naturalHeight} px</div>
        <button class="idz-clear" data-clear-pair="${pair.id}" data-clear-type="${type}">✕</button>
      `;
    } else {
      zone.classList.remove('has-image');
      zone.innerHTML = `
        <div class="idz-icon">${type === 'app' ? '📱' : '🎨'}</div>
        <div class="idz-label">${type === 'app' ? 'APP 截图' : '设计图'}</div>
        <div class="idz-hint">拖拽 / 点击 / ⌘V</div>
        <input type="file" id="${type === 'app' ? 'ifileApp' : 'ifileDesign'}" accept="image/*" style="display:none">
      `;
      $(type === 'app' ? 'ifileApp' : 'ifileDesign')?.addEventListener('change', e => {
        if (e.target.files[0]) loadFileToPair(e.target.files[0], S.activeIdx, type);
        e.target.value = '';
      });
    }
  };

  renderZone($('idropApp'),    'app');
  renderZone($('idropDesign'), 'design');
  $('inlineUpload').style.display = (!pair.app.img || !pair.design.img) ? 'block' : 'none';
}

// ── Offset indicator ─────────────────────────────────────

function updateOffsetDisplay(pair) {
  const val = $('offsetVal');
  const confirmBtn = $('btnConfirmOffset');
  if (!val) return;
  const oy = pair?.offsetY || 0;
  val.textContent = (oy > 0 ? '+' : '') + oy + 'px';
  if (confirmBtn) {
    const pending = pair && pair.offsetY !== pair.lastComparedOffsetY;
    confirmBtn.classList.toggle('pending', pending);
  }
}

// ── Stats ────────────────────────────────────────────────

function updateStats() {
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  const r = pair?.diff?.result;
  if (!r) { $('statsPanel').innerHTML = ''; return; }

  const pct  = r.diff / r.total * 100;
  const sPct = (r.severe / r.total * 100).toFixed(1);
  const mPct = (r.medium / r.total * 100).toFixed(1);
  const slPct= (r.slight / r.total * 100).toFixed(1);
  const qc   = pct > 10 ? 'red' : pct > 3 ? 'orange' : 'green';
  const ql   = pct > 10 ? '❌ 差异较大' : pct > 3 ? '⚠️ 存在偏差' : '✅ 还原良好';
  const sz   = pair.size;
  const aiCount = pair.aiIssues.filter(i => i.type !== 'None').length;

  $('statsPanel').innerHTML = `
    <div class="stat-card">
      <div class="sc-label">总体评级</div>
      <div class="sc-value ${qc}" style="font-size:16px;padding-top:2px">${ql}</div>
      <div class="sev-bar" style="margin-top:9px">
        <div class="sev-seg" style="width:${sPct}%;background:var(--red)"></div>
        <div class="sev-seg" style="width:${mPct}%;background:var(--orange)"></div>
        <div class="sev-seg" style="width:${slPct}%;background:var(--yellow)"></div>
        <div class="sev-seg" style="flex:1;background:var(--green);opacity:.4"></div>
      </div>
    </div>
    <div class="stat-card">
      <div class="sc-label">差异占比</div>
      <div class="sc-value ${qc}">${pct.toFixed(2)}%</div>
      <div class="sc-sub">${r.diff.toLocaleString()} px</div>
    </div>
    <div class="stat-card">
      <div class="sc-label">🔴 严重</div>
      <div class="sc-value red">${r.severe.toLocaleString()}</div>
      <div class="sc-sub">${sPct}%</div>
    </div>
    <div class="stat-card">
      <div class="sc-label">🟠 中等</div>
      <div class="sc-value orange">${r.medium.toLocaleString()}</div>
      <div class="sc-sub">${mPct}%</div>
    </div>
    <div class="stat-card">
      <div class="sc-label">🟡 轻微</div>
      <div class="sc-value" style="color:var(--yellow)">${r.slight.toLocaleString()}</div>
      <div class="sc-sub">${slPct}%</div>
    </div>
    <div class="stat-card">
      <div class="sc-label">🤖 AI 问题</div>
      <div class="sc-value purple">${pair.aiStatus ? aiCount : '—'}</div>
      <div class="sc-sub">${pair.aiStatus === 'running' ? '分析中…' : pair.aiStatus === 'done' ? '已完成' : '未分析'}</div>
    </div>
    <div class="stat-card">
      <div class="sc-label">画布尺寸</div>
      <div class="sc-value white" style="font-size:16px;padding-top:2px">${sz.w}×${sz.h}</div>
      <div class="sc-sub">以设计图为基准</div>
    </div>
  `;
}

// ── Header summary ───────────────────────────────────────

function updateHeader() {
  const ready = S.pairs.filter(p => p.diff.result);
  $('pairsCount').textContent = S.pairs.length;
  if (!ready.length) {
    $('summaryChip').textContent = `${S.pairs.length} 组对比`;
    $('btnExportAll').disabled = true;
    return;
  }
  const avg = ready.reduce((s, p) => s + p.diff.result.diff / p.diff.result.total * 100, 0) / ready.length;
  $('summaryChip').textContent = `${ready.length}/${S.pairs.length} 组 · 平均差异 ${avg.toFixed(1)}%`;
  $('btnExportAll').disabled = false;
}
