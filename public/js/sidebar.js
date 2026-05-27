// ═══════════════════════════════════════════════════════
// SIDEBAR & PAIR MANAGEMENT
// ═══════════════════════════════════════════════════════

function renderSidebar() {
  const pairsList  = $('pairsList');
  const pairsEmpty = $('pairsEmpty');
  const pairsCount = $('pairsCount');

  pairsEmpty.style.display = S.pairs.length === 0 ? 'block' : 'none';
  pairsCount.textContent   = S.pairs.length;

  // Remove DOM items that no longer have a matching pair
  document.querySelectorAll('.pair-item').forEach(el => {
    if (!S.pairs.find(p => p.id === parseInt(el.dataset.pairId))) el.remove();
  });

  S.pairs.forEach((pair, idx) => {
    let el = document.querySelector(`[data-pair-id="${pair.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'pair-item';
      el.dataset.pairId = pair.id;
      el.innerHTML = `
        <div class="pair-thumbs-row">
          <div class="pt-half">
            <canvas class="pt-canvas pt-app" width="120" height="82" style="display:none"></canvas>
            <div class="pt-empty pt-empty-app">📱<span>未上传</span></div>
            <span class="pt-badge">APP</span>
          </div>
          <div class="pt-divider"></div>
          <div class="pt-half">
            <canvas class="pt-canvas pt-dsgn" width="120" height="82" style="display:none"></canvas>
            <div class="pt-empty pt-empty-dsgn">🎨<span>未上传</span></div>
            <span class="pt-badge">设计</span>
          </div>
        </div>
        <div class="pair-footer">
          <div class="pair-footer-top">
            <div class="pair-name" data-rename-id="${pair.id}">${pair.name}</div>
            <div class="pair-status">
              <div class="pair-state-dot"></div>
              <div class="pair-pct muted">—</div>
            </div>
          </div>
          <div class="pair-mini-bar"><div class="pair-mini-bar-fill"></div></div>
        </div>
        <button class="pair-del" data-del-id="${pair.id}">✕</button>
      `;
      el.addEventListener('click', () => selectPair(idx));
      pairsList.appendChild(el);
    }
    renderSidebarItem(idx);
  });
}

function renderSidebarItem(idx) {
  const pair = S.pairs[idx];
  if (!pair) return;
  const el = document.querySelector(`[data-pair-id="${pair.id}"]`);
  if (!el) return;

  el.classList.toggle('active', S.activeIdx === idx);
  renderThumb(pair);

  const dot  = el.querySelector('.pair-state-dot');
  const pct  = el.querySelector('.pair-pct');
  const bar  = el.querySelector('.pair-mini-bar-fill');
  const nm   = el.querySelector('.pair-name');
  if (nm && !nm.querySelector('input')) nm.textContent = pair.name;

  // AI badge
  let aiBadge = el.querySelector('.pair-ai-badge');
  if (pair.aiStatus === 'done' || pair.aiStatus === 'running') {
    if (!aiBadge) {
      aiBadge = document.createElement('div');
      aiBadge.className = 'pair-ai-badge';
      el.appendChild(aiBadge);
    }
    aiBadge.className = `pair-ai-badge ${pair.aiStatus === 'running' ? 'running' : 'done'}`;
    aiBadge.textContent = pair.aiStatus === 'running' ? 'AI…' : `AI ${pair.aiIssues.length}`;
  } else if (aiBadge) {
    aiBadge.remove();
  }

  if (pair.diff.result) {
    const p   = pair.diff.result.diff / pair.diff.result.total * 100;
    const cls = p > 10 ? 'red' : p > 3 ? 'orange' : 'green';
    const clr = p > 10 ? 'var(--red)' : p > 3 ? 'var(--orange)' : 'var(--green)';
    el.style.borderLeftColor = clr;
    dot.className  = 'pair-state-dot ready';
    pct.className  = `pair-pct ${cls}`;
    pct.textContent = p.toFixed(1) + '%';
    bar.style.width      = Math.min(100, p * 3) + '%';
    bar.style.background = clr;
  } else if (pair.app.img || pair.design.img) {
    el.style.borderLeftColor = 'var(--yellow)';
    dot.className  = 'pair-state-dot partial';
    pct.className  = 'pair-pct muted'; pct.textContent = '未完成';
    bar.style.width = '0';
  } else {
    el.style.borderLeftColor = 'transparent';
    dot.className  = 'pair-state-dot';
    pct.className  = 'pair-pct muted'; pct.textContent = '—';
    bar.style.width = '0';
  }
}

function renderThumb(pair) {
  const el = document.querySelector(`[data-pair-id="${pair.id}"]`);
  if (!el) return;

  const appCanvas  = el.querySelector('.pt-app');
  const dsgnCanvas = el.querySelector('.pt-dsgn');
  if (!appCanvas || !dsgnCanvas) return;

  if (pair.app.img) {
    const tc = appCanvas.getContext('2d');
    tc.clearRect(0, 0, 120, 82);
    tc.drawImage(pair.app.img, 0, 0, 120, 82);
    appCanvas.style.display = 'block';
    el.querySelector('.pt-empty-app').style.display = 'none';
  } else {
    appCanvas.style.display = 'none';
    el.querySelector('.pt-empty-app').style.display = 'flex';
  }

  if (pair.design.canvas) {
    const tc = dsgnCanvas.getContext('2d');
    tc.clearRect(0, 0, 120, 82);
    tc.drawImage(pair.design.canvas, 0, 0, 120, 82);
    dsgnCanvas.style.display = 'block';
    el.querySelector('.pt-empty-dsgn').style.display = 'none';
  } else {
    dsgnCanvas.style.display = 'none';
    el.querySelector('.pt-empty-dsgn').style.display = 'flex';
  }
}

function startRename(pairId) {
  const pair = S.pairs.find(p => p.id === pairId);
  if (!pair) return;
  const el = document.querySelector(`[data-pair-id="${pairId}"] .pair-name`);
  if (!el) return;
  el.innerHTML = `<input class="pair-name-input" value="${escHtml(pair.name)}">`;
  const input = el.querySelector('input');
  input.focus(); input.select();
  const finish = () => { pair.name = input.value.trim() || pair.name; el.textContent = pair.name; };
  input.addEventListener('blur', finish);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
}

function deletePair(pairId, e) {
  e?.stopPropagation();
  const idx = S.pairs.findIndex(p => p.id === pairId);
  if (idx < 0) return;
  S.pairs.splice(idx, 1);
  document.querySelector(`[data-pair-id="${pairId}"]`)?.remove();
  if (S.activeIdx >= S.pairs.length) S.activeIdx = S.pairs.length - 1;
  if (S.pairs.length === 0) { S.activeIdx = -1; renderDetailEmpty(); }
  else selectPair(S.activeIdx);
  renderSidebar();
  updateHeader();
}

function clearAll() {
  if (!S.pairs.length) return;
  S.pairs = []; S.activeIdx = -1;
  const pairsList = $('pairsList');
  const pairsEmpty = $('pairsEmpty');
  pairsList.innerHTML = ''; pairsList.appendChild(pairsEmpty);
  pairsEmpty.style.display = 'block';
  renderDetailEmpty();
  updateHeader();
}
