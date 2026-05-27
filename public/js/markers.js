// ═══════════════════════════════════════════════════════
// MARKER SYSTEM
// ═══════════════════════════════════════════════════════

function openPopover(markerId, screenX, screenY, isNew = false) {
  const pair = S.pairs[S.activeIdx];
  if (!pair) return;
  const marker = pair.markers.find(m => m.id === markerId);
  if (!marker) return;

  S.editingMarkerId = markerId;
  $('markerTextInput').value = marker.text || '';
  $('popoverDelete').style.display = isNew ? 'none' : 'inline-flex';

  const pw = 260, ph = 160;
  let x = screenX + 14, y = screenY - ph / 2;
  if (x + pw > window.innerWidth)  x = screenX - pw - 14;
  if (y + ph > window.innerHeight) y = window.innerHeight - ph - 10;
  if (y < 10) y = 10;

  const popover = $('markerPopover');
  popover.style.left = x + 'px';
  popover.style.top  = y + 'px';
  popover.classList.add('visible');
  setTimeout(() => $('markerTextInput').focus(), 30);
}

function closePopover() {
  $('markerPopover').classList.remove('visible');
  S.editingMarkerId = null;
}

function deleteMarker(markerId) {
  const pair = S.pairs[S.activeIdx];
  if (!pair) return;
  const idx = pair.markers.findIndex(m => m.id === markerId);
  if (idx >= 0) pair.markers.splice(idx, 1);
  renderMarkers();
  renderMarkersList();
}

function clearAllMarkers() {
  const pair = S.pairs[S.activeIdx];
  if (!pair) return;
  pair.markers = [];
  renderMarkers();
  renderMarkersList();
}

function renderMarkers() {
  const markerOverlay = $('markerOverlay');
  if (!markerOverlay) return;
  markerOverlay.innerHTML = '';
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair) return;

  const mainCanvas = $('mainCanvas');
  const dW = mainCanvas.clientWidth  || mainCanvas.width;
  const dH = mainCanvas.clientHeight || mainCanvas.height;

  (pair.markers || []).forEach((m, i) => {
    const x = m.x * dW;
    const y = m.y * dH;

    const dot = document.createElement('div');
    dot.className = 'm-dot' +
      (m.id === S.editingMarkerId ? ' selected' : '') +
      (m.isAI ? ' ai-marker' : '');
    dot.dataset.markerId = m.id;
    dot.style.left = x + 'px';
    dot.style.top  = y + 'px';
    dot.innerHTML = `
      <div class="m-badge">${i + 1}</div>
      ${m.text ? `<div class="m-label">${escHtml(m.text.substring(0, 40))}</div>` : ''}
    `;
    markerOverlay.appendChild(dot);
  });

  $('markersPanel').style.display = pair.markers.length > 0 ? 'flex' : 'none';
}

function renderMarkersList() {
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair) return;

  const markersList  = $('markersList');
  const markersPanel = $('markersPanel');

  if (pair.markers.length === 0) {
    markersList.innerHTML = '<div class="markers-empty">暂无标记</div>';
    markersPanel.style.display = 'none';
    return;
  }
  markersPanel.style.display = 'flex';
  markersList.innerHTML = pair.markers.map((m, i) => `
    <div class="marker-list-item" data-scroll-marker="${m.id}">
      <div class="mli-num ${m.isAI ? 'ai' : ''}">${i + 1}</div>
      <div class="mli-text ${m.text ? '' : 'empty'}">${m.text ? escHtml(m.text) : '（未填写说明）'}</div>
      <button class="mli-del" data-del-marker="${m.id}">✕</button>
    </div>
  `).join('');
}

function scrollToMarker(markerId) {
  const dot = document.querySelector(`.m-dot[data-marker-id="${markerId}"]`);
  if (!dot) return;
  const scroller = $('canvasScrollArea') || $('canvasWrapper');
  const wRect = scroller.getBoundingClientRect();
  const dRect = dot.getBoundingClientRect();
  scroller.scrollTo({
    left: scroller.scrollLeft + dRect.left - wRect.left - wRect.width  / 2,
    top:  scroller.scrollTop  + dRect.top  - wRect.top  - wRect.height / 2,
    behavior: 'smooth',
  });
}

// Called by ai.js to place AI-generated markers
function addAIMarker(pair, fracX, fracY, text) {
  const marker = {
    id:    nextMarkerId(),
    x:     fracX,
    y:     fracY,
    text,
    isNew: false,
    isAI:  true,
  };
  pair.markers.push(marker);
  return marker;
}
