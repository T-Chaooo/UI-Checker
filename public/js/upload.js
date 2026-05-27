// ═══════════════════════════════════════════════════════
// FILE UPLOAD & LOADING
// ═══════════════════════════════════════════════════════

function triggerBatch(type) {
  $(type === 'app' ? 'batchApp' : 'batchDesign').click();
}

function sortedFiles(fl) {
  return Array.from(fl).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

function batchLoadFiles(files, type) {
  const existingForType = S.pairs.filter(p => p[type].img).length;
  files.forEach((file, i) => {
    const pairIdx = existingForType + i;
    while (S.pairs.length <= pairIdx) S.pairs.push(mkPair(nextId()));
    loadFileToPair(file, pairIdx, type);
  });
  renderSidebar();
}

function loadFileToPair(file, pairIdx, type) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = e => loadSrcToPair(e.target.result, pairIdx, type);
  reader.readAsDataURL(file);
}

async function loadSrcToPair(src, pairIdx, type) {
  const pair = S.pairs[pairIdx];
  if (!pair) return;

  const img = new Image();
  img.onload = async () => {
    pair[type].img = img;
    pair[type].src = src;
    renderSidebarItem(pairIdx);

    if (pair.app.img && pair.design.img) {
      await runPairComparison(pairIdx);
      renderSidebarItem(pairIdx);
      renderThumb(pair);
      updateHeader();
      if (S.activeIdx === pairIdx) renderDetailForActive();
    }

    if (S.activeIdx === -1 || S.activeIdx === pairIdx) {
      selectPair(pairIdx);
    } else if (S.activeIdx === pairIdx) {
      renderInlineUpload(pair);
    }
  };
  img.src = src;
}

async function runPairComparison(pairIdx) {
  const pair = S.pairs[pairIdx];
  if (!pair?.app.img || !pair?.design.img) return;

  $('loadingText').textContent = `正在对比 ${pair.name}…`;
  $('loadingOverlay').style.display = 'flex';
  await sleep(20);

  const W = pair.design.img.naturalWidth;
  const H = pair.design.img.naturalHeight;
  pair.size = { w: W, h: H };

  // pair.app.canvas: original image without offset (used for display in renderView)
  // diff computation uses a separate offset canvas so renderView's oy shift aligns correctly
  const oy = pair.offsetY || 0;
  const cA    = mkCanvas(W, H); cA.ctx.drawImage(pair.app.img,    0, 0,  W, H);
  const cAoff = mkCanvas(W, H); cAoff.ctx.drawImage(pair.app.img, 0, oy, W, H);
  const cD    = mkCanvas(W, H); cD.ctx.drawImage(pair.design.img, 0, 0,  W, H);
  pair.app.canvas    = cA.canvas;
  pair.app.data      = cAoff.ctx.getImageData(0, 0, W, H); // offset data for pixel diff
  pair.design.canvas = cD.canvas;
  pair.design.data   = cD.ctx.getImageData(0, 0, W, H);

  const thresh = (S.threshold / 80) * 354;
  const { diffCanvas, result } = computeDiff(pair.app.data, pair.design.data, thresh, W, H);
  pair.diff.canvas = diffCanvas;
  pair.diff.result = result;
  pair.clusters    = clusterDiffRegions(pair);
  pair.lastComparedOffsetY = oy; // record which offset was used

  $('loadingOverlay').style.display = 'none';
}

// ── Inline upload (active pair) ──────────────────────────

function triggerInline(type) {
  $(type === 'app' ? 'ifileApp' : 'ifileDesign').click();
}

function clearPairImage(pairId, type, e) {
  e?.stopPropagation();
  const pair = S.pairs.find(p => p.id === pairId);
  if (!pair) return;
  pair[type]    = { img: null, data: null, canvas: null, src: null };
  pair.diff     = { canvas: null, result: null };
  pair.clusters = [];
  pair.aiIssues = [];
  pair.aiStatus = null;
  renderSidebarItem(S.pairs.indexOf(pair));
  renderDetailForActive();
  updateHeader();
}

// ── Drag & drop for inline zones ─────────────────────────

function initInlineDrop() {
  [['idropApp', 'app'], ['idropDesign', 'design']].forEach(([id, type]) => {
    const zone = $(id);
    zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', ()  => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => {
      e.preventDefault(); zone.classList.remove('drag-over');
      const f = e.dataTransfer.files[0];
      if (f && S.activeIdx >= 0) loadFileToPair(f, S.activeIdx, type);
    });
    zone.addEventListener('click', () => {
      if (!zone.classList.contains('has-image')) triggerInline(type);
    });
  });
}
