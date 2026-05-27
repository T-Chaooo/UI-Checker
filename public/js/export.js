// ═══════════════════════════════════════════════════════
// REPORT EXPORT — PDF (one page per pair)
// ═══════════════════════════════════════════════════════

async function exportAllReport() {
  const valid = S.pairs.filter(p => p.diff.result && p.app.canvas && p.design.canvas);
  if (!valid.length) return;

  if (!window.jspdf) {
    alert('PDF 库尚未加载，请稍后重试');
    return;
  }

  $('loadingText').textContent = '正在生成 PDF 报告…';
  $('loadingOverlay').style.display = 'flex';
  await sleep(30);

  const { jsPDF } = window.jspdf;

  // Page canvas dimensions (px) — landscape A4 equivalent at 96dpi
  const PAGE_W = 1120, PAGE_H = 794;
  const pad = 20, headerH = 80;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'px', format: [PAGE_W, PAGE_H] });

  for (let pi = 0; pi < valid.length; pi++) {
    if (pi > 0) doc.addPage();

    const pair = valid[pi];
    const r    = pair.diff.result;
    const pct  = (r.diff / r.total * 100).toFixed(1);
    const qc   = parseFloat(pct) > 10 ? '#f85149' : parseFloat(pct) > 3 ? '#d29922' : '#3fb950';

    // ── Render pair to an offscreen canvas ──
    const pc = document.createElement('canvas');
    pc.width  = PAGE_W;
    pc.height = PAGE_H;
    const px  = pc.getContext('2d');

    // Background
    px.fillStyle = '#0d1117';
    px.fillRect(0, 0, PAGE_W, PAGE_H);

    // Header bar
    px.fillStyle = '#161b22';
    px.fillRect(0, 0, PAGE_W, headerH);
    px.fillStyle = qc;
    px.fillRect(0, 0, 5, headerH);

    // Header text
    px.fillStyle = '#bc8cff';
    px.font = 'bold 16px -apple-system,sans-serif';
    px.fillText('🔍 UI Checker v3.1', pad + 6, 26);

    px.fillStyle = '#c9d1d9';
    px.font = 'bold 14px -apple-system,sans-serif';
    px.fillText(pair.name, pad + 6, 48);

    px.fillStyle = '#8b949e';
    px.font = '11px -apple-system,sans-serif';
    px.fillText(`生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`, pad + 6, 68);

    px.fillStyle = qc;
    px.font = 'bold 22px -apple-system,sans-serif';
    px.textAlign = 'right';
    px.fillText(`差异 ${pct}%`, PAGE_W - pad, 50);
    px.textAlign = 'left';

    // ── Three-column image section ──
    const imgAreaH = PAGE_H - headerH - 110 - pad * 2;
    const maxImgW  = Math.floor((PAGE_W - pad * 4) / 3);
    const scale    = Math.min(1, maxImgW / pair.size.w, imgAreaH / pair.size.h);
    const iW       = Math.round(pair.size.w * scale);
    const iH       = Math.round(pair.size.h * scale);

    const cols = [
      { label: 'APP 截图',  x: pad },
      { label: '差异高亮',  x: pad * 2 + iW },
      { label: '设计图',    x: pad * 3 + iW * 2 },
    ];
    const imgY = headerH + pad + 14;

    cols.forEach(({ label, x }) => {
      px.fillStyle = '#8b949e';
      px.font = '10px -apple-system,sans-serif';
      px.fillText(label, x, headerH + pad + 10);
      px.strokeStyle = '#30363d';
      px.lineWidth = 1;
      px.strokeRect(x, imgY, iW, iH);
    });

    // APP image
    px.drawImage(pair.app.canvas, cols[0].x, imgY, iW, iH);

    // Diff image + clusters + markers
    const dx = cols[1].x;
    px.globalAlpha = 0.35; px.drawImage(pair.app.canvas,  dx, imgY, iW, iH);
    px.globalAlpha = 1;    px.drawImage(pair.diff.canvas, dx, imgY, iW, iH);

    pair.clusters.forEach(c => {
      const sx = dx + c.x / pair.size.w * iW;
      const sy = imgY + c.y / pair.size.h * iH;
      px.strokeStyle = c.severity === 'severe' ? '#f85149' : c.severity === 'medium' ? '#d29922' : '#e3b341';
      px.lineWidth = 1.5;
      px.strokeRect(sx, sy, c.w / pair.size.w * iW, c.h / pair.size.h * iH);
    });

    let markerNum = 0;
    pair.markers.forEach(m => {
      markerNum++;
      const mx = dx + m.x * iW, my = imgY + m.y * iH;
      px.fillStyle = m.isAI ? '#bc8cff' : '#ffcc00';
      px.beginPath(); px.arc(mx, my, 7, 0, Math.PI * 2); px.fill();
      px.fillStyle = '#000';
      px.font = 'bold 8px sans-serif';
      px.textAlign = 'center';
      px.fillText(markerNum, mx, my + 3);
      px.textAlign = 'left';
    });

    // Design image
    px.drawImage(pair.design.canvas, cols[2].x, imgY, iW, iH);

    // ── Stats row ──
    const statsY = imgY + iH + pad;
    const statsH = 55;
    const sItems = [
      { l: '差异占比',  v: pct + '%',                   c: qc },
      { l: '🔴 严重',   v: r.severe.toLocaleString(),   c: '#f85149' },
      { l: '🟠 中等',   v: r.medium.toLocaleString(),   c: '#d29922' },
      { l: '🟡 轻微',   v: r.slight.toLocaleString(),   c: '#e3b341' },
      { l: '🤖 AI问题', v: String(pair.aiIssues.filter(i => i.type !== 'None' && i.type !== '无').length), c: '#bc8cff' },
      { l: '标记数',    v: String(pair.markers.length),  c: '#ffcc00' },
    ];
    const sW = Math.floor((PAGE_W - pad * (sItems.length + 1)) / sItems.length);
    sItems.forEach((s, i) => {
      const sx = pad + i * (sW + pad);
      px.fillStyle = '#161b22';
      px.fillRect(sx, statsY, sW, statsH);
      px.strokeStyle = '#30363d';
      px.lineWidth = 1;
      px.strokeRect(sx, statsY, sW, statsH);
      px.fillStyle = '#8b949e';
      px.font = '9px -apple-system,sans-serif';
      px.fillText(s.l, sx + 8, statsY + 14);
      px.fillStyle = s.c;
      px.font = 'bold 16px -apple-system,sans-serif';
      px.fillText(s.v, sx + 8, statsY + 40);
    });

    // ── AI issues summary ──
    const realIssues = pair.aiIssues.filter(i => i.type !== 'None' && i.type !== '无' && i.type !== 'Error');
    if (realIssues.length > 0) {
      const aiY = statsY + statsH + 8;
      px.fillStyle = '#161b22';
      px.fillRect(pad, aiY, PAGE_W - pad * 2, PAGE_H - aiY - pad);
      px.strokeStyle = '#30363d';
      px.lineWidth = 1;
      px.strokeRect(pad, aiY, PAGE_W - pad * 2, PAGE_H - aiY - pad);
      px.fillStyle = '#bc8cff';
      px.font = 'bold 10px -apple-system,sans-serif';
      px.fillText('🤖 AI 问题摘要', pad + 10, aiY + 15);
      realIssues.slice(0, 4).forEach((issue, ii) => {
        px.fillStyle = '#8b949e';
        px.font = '10px -apple-system,sans-serif';
        px.fillText(
          `${ii + 1}. [${issue.type}·${issue.severity}] ${issue.description}${issue.suggestion ? '  →  建议：' + issue.suggestion : ''}`,
          pad + 10, aiY + 30 + ii * 16
        );
      });
    }

    // ── Add page to PDF ──
    const imgData = pc.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, PAGE_W, PAGE_H);
  }

  $('loadingOverlay').style.display = 'none';
  doc.save(`ui-checker-report-${Date.now()}.pdf`);
}
