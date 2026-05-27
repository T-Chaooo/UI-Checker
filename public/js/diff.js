// ═══════════════════════════════════════════════════════
// PIXEL DIFF ENGINE
// ═══════════════════════════════════════════════════════

function computeDiff(data1, data2, thresh, W, H) {
  const p1 = data1.data, p2 = data2.data;
  const arr = new Uint8ClampedArray(p1.length);
  let diff = 0, severe = 0, medium = 0, slight = 0;

  for (let i = 0; i < p1.length; i += 4) {
    const dr = p1[i]   - p2[i];
    const dg = p1[i+1] - p2[i+1];
    const db = p1[i+2] - p2[i+2];
    const delta = Math.sqrt(dr*dr + dg*dg + db*db);

    if (delta > thresh) {
      diff++;
      const n = delta / 441;
      if (n > 0.5) {
        arr[i]=255; arr[i+1]=38;  arr[i+2]=38;  arr[i+3]=230; severe++;
      } else if (n > 0.2) {
        arr[i]=255; arr[i+1]=160; arr[i+2]=0;   arr[i+3]=210; medium++;
      } else {
        arr[i]=255; arr[i+1]=235; arr[i+2]=0;   arr[i+3]=185; slight++;
      }
    }
  }

  const dc = mkCanvas(W, H);
  dc.ctx.putImageData(new ImageData(arr, W, H), 0, 0);
  return { diffCanvas: dc.canvas, result: { total: W * H, diff, severe, medium, slight } };
}

// ═══════════════════════════════════════════════════════
// DIFF REGION CLUSTERING  (grid-based BFS)
// Groups adjacent diff pixels into bounding-box regions.
// ═══════════════════════════════════════════════════════

function clusterDiffRegions(pair) {
  const { w, h } = pair.size;
  if (!pair.diff.canvas || w === 0 || h === 0) return [];

  const BLOCK = 16; // pixels per grid cell
  const ctx   = pair.diff.canvas.getContext('2d');
  const data  = ctx.getImageData(0, 0, w, h).data;

  const cols = Math.ceil(w / BLOCK);
  const rows = Math.ceil(h / BLOCK);
  const blockDiff   = new Int32Array(cols * rows);
  const blockMaxSev = new Uint8Array(cols * rows);  // 1=slight 2=medium 3=severe

  // Aggregate diff pixels into blocks
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      if (data[i + 3] === 0) continue;
      const bi = Math.floor(py / BLOCK) * cols + Math.floor(px / BLOCK);
      blockDiff[bi]++;
      const r = data[i], g = data[i + 1];
      const sev = g < 50 ? 3 : g < 180 ? 2 : 1;
      if (sev > blockMaxSev[bi]) blockMaxSev[bi] = sev;
    }
  }

  // Mark blocks with enough diff as "active"
  const MIN_DIFF_PX = 4;
  const active  = new Uint8Array(cols * rows);
  for (let i = 0; i < active.length; i++) {
    active[i] = blockDiff[i] >= MIN_DIFF_PX ? 1 : 0;
  }

  // BFS to group adjacent active blocks → regions
  const visited = new Uint8Array(cols * rows);
  const regions = [];
  const DIRS = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];

  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      const bi = by * cols + bx;
      if (!active[bi] || visited[bi]) continue;

      const queue = [[bx, by]];
      visited[bi] = 1;
      let minBx = bx, maxBx = bx, minBy = by, maxBy = by;
      let totalDiff = 0, maxSev = 0;

      let qi = 0;
      while (qi < queue.length) {
        const [cx, cy] = queue[qi++];
        const ci = cy * cols + cx;
        totalDiff += blockDiff[ci];
        if (blockMaxSev[ci] > maxSev) maxSev = blockMaxSev[ci];
        minBx = Math.min(minBx, cx); maxBx = Math.max(maxBx, cx);
        minBy = Math.min(minBy, cy); maxBy = Math.max(maxBy, cy);

        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          const ni = ny * cols + nx;
          if (!active[ni] || visited[ni]) continue;
          visited[ni] = 1;
          queue.push([nx, ny]);
        }
      }

      if (totalDiff < 16) continue; // ignore noise

      const PAD = 1; // expand by 1 block for context
      const rx = Math.max(0, (minBx - PAD) * BLOCK);
      const ry = Math.max(0, (minBy - PAD) * BLOCK);
      const rw = Math.min(w - rx, (maxBx - minBx + 1 + PAD * 2) * BLOCK);
      const rh = Math.min(h - ry, (maxBy - minBy + 1 + PAD * 2) * BLOCK);
      const severity = maxSev === 3 ? 'severe' : maxSev === 2 ? 'medium' : 'slight';

      regions.push({ x: rx, y: ry, w: rw, h: rh, diffPixels: totalDiff, severity });
    }
  }

  // Sort by severity first (severe > medium > slight), then by diff pixel count
  const sevOrder = { severe: 0, medium: 1, slight: 2 };
  regions.sort((a, b) => {
    const sd = sevOrder[a.severity] - sevOrder[b.severity];
    return sd !== 0 ? sd : b.diffPixels - a.diffPixels;
  });
  return regions;
}

// ═══════════════════════════════════════════════════════
// RECOMPUTE (used after threshold change)
// ═══════════════════════════════════════════════════════

function recomputeActiveDiff() {
  if (S.activeIdx < 0) return;
  const pair = S.pairs[S.activeIdx];
  if (!pair?.app.data || !pair?.design.data) return;

  const thresh = (S.threshold / 80) * 354;
  const { diffCanvas, result } = computeDiff(
    pair.app.data, pair.design.data, thresh, pair.size.w, pair.size.h
  );
  pair.diff.canvas = diffCanvas;
  pair.diff.result = result;
  pair.clusters    = clusterDiffRegions(pair);
  pair.aiIssues    = [];
  pair.aiStatus    = null;

  renderThumb(pair);
  renderSidebarItem(S.activeIdx);
  renderView();
  updateStats();
  renderClusters();
  renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair);
}
