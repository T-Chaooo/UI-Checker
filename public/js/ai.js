// ═══════════════════════════════════════════════════════
// AI ANALYSIS  (calls /api/analyze on the Node backend)
// ═══════════════════════════════════════════════════════

// ── Static provider definitions (UI always works, even if server fetch fails) ──
const PROVIDER_DEFS = {
  qwen: {
    name: '通义千问',
    defaultModel: 'qwen-vl-plus',
    models: [
      { value: 'qwen-vl-plus', label: 'qwen-vl-plus（推荐）' },
      { value: 'qwen-vl-max',  label: 'qwen-vl-max（最强）'  },
    ],
  },
  openai: {
    name: 'OpenAI',
    defaultModel: 'gpt-4o',
    models: [
      { value: 'gpt-4o',      label: 'GPT-4o（推荐）'     },
      { value: 'gpt-4o-mini', label: 'GPT-4o mini（快速）' },
      { value: 'gpt-4-turbo', label: 'GPT-4 Turbo'         },
    ],
  },
  anthropic: {
    name: 'Anthropic / Claude',
    defaultModel: 'claude-sonnet-4-6',
    models: [
      { value: 'claude-opus-4-6',           label: 'Claude Opus 4.6（最强）'  },
      { value: 'claude-sonnet-4-6',         label: 'Claude Sonnet 4.6（推荐）' },
      { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5（快速）'  },
    ],
  },
  custom: {
    name: '自定义',
    defaultModel: '',
    models: [],
  },
};

// Runtime config state (configured status + saved models, loaded from server)
const providerState = {};

// ── Settings init ────────────────────────────────────────

async function initSettings() {
  // Step 1: always populate UI from static defs first
  const sel = $('providerSelect');
  sel.innerHTML = Object.entries(PROVIDER_DEFS)
    .map(([id, def]) => `<option value="${id}">${def.name}</option>`)
    .join('');

  let activeProvider = 'qwen';

  // Step 2: fetch saved config from server (configured status, saved models)
  try {
    const r = await fetch('/api/providers');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();

    // Merge server-side config into providerState
    for (const [id, sd] of Object.entries(d.providers || {})) {
      providerState[id] = {
        configured: !!(sd.configured),
        model:      sd.model || PROVIDER_DEFS[id]?.defaultModel || '',
        baseUrl:    sd.baseUrl || '',
        format:     sd.format  || 'openai',
        name:       sd.name    || PROVIDER_DEFS[id]?.name || id,
      };
    }
    activeProvider = d.activeProvider || 'qwen';
  } catch (err) {
    console.warn('initSettings: could not reach /api/providers —', err.message);
    // Still usable; no keys configured
  }

  // Ensure providerState has entries for all known providers
  for (const id of Object.keys(PROVIDER_DEFS)) {
    if (!providerState[id]) {
      providerState[id] = {
        configured: false,
        model: PROVIDER_DEFS[id].defaultModel || '',
        baseUrl: '', format: 'openai',
        name: PROVIDER_DEFS[id].name,
      };
    }
  }

  sel.value = activeProvider;
  onProviderChange(activeProvider);

  const ap  = activeProvider;
  const cfg = providerState[ap] || {};
  refreshKeyStatus(cfg.configured || false, ap);
}

function onProviderChange(providerId) {
  const def = PROVIDER_DEFS[providerId];
  const cfg = providerState[providerId] || {};
  if (!def) return;

  // Show/hide custom fields
  $('customProviderFields').style.display = providerId === 'custom' ? 'block' : 'none';
  if (providerId === 'custom') {
    $('customBaseUrlInput').value = cfg.baseUrl || '';
    $('customFormatSelect').value = cfg.format  || 'openai';
    $('customNameInput').value    = cfg.name    || '自定义';
  }

  // Update configured indicator dot
  const dot = $('providerKeyDot');
  if (dot) dot.className = 'provider-key-dot' + (cfg.configured ? ' active' : '');

  populateModelSelect(providerId);
}

function populateModelSelect(providerId) {
  const def     = PROVIDER_DEFS[providerId] || {};
  const cfg     = providerState[providerId] || {};
  const presets = def.models || [];
  const sel     = $('modelSelect');
  const inp     = $('customModelInput');

  sel.innerHTML = presets
    .map(m => `<option value="${escHtml(m.value)}">${escHtml(m.label)}</option>`)
    .join('') + '<option value="__custom__">自定义模型…</option>';

  const saved     = cfg.model || def.defaultModel || '';
  const hasPreset = presets.some(m => m.value === saved);

  if (hasPreset) {
    sel.value         = saved;
    inp.style.display = 'none';
  } else if (saved) {
    sel.value         = '__custom__';
    inp.value         = saved;
    inp.style.display = 'block';
  } else {
    sel.value         = presets[0]?.value || '';
    inp.style.display = 'none';
  }
}

// ── Save / Clear ─────────────────────────────────────────

async function saveApiKey() {
  const providerId = $('providerSelect').value;
  if (!providerId) { alert('请选择 AI 服务商'); return; }

  const apiKey = $('apiKeyInput').value.trim();
  const model  = $('modelSelect').value === '__custom__'
    ? $('customModelInput').value.trim()
    : $('modelSelect').value;

  if (!apiKey) { alert('请输入 API Key'); return; }
  if (!model)  { alert('请选择或输入模型名称'); return; }

  const body = { providerId, apiKey, model };

  if (providerId === 'custom') {
    body.baseUrl = $('customBaseUrlInput').value.trim();
    body.format  = $('customFormatSelect').value;
    body.name    = $('customNameInput').value.trim() || '自定义';
    if (!body.baseUrl) { alert('自定义服务商需填写 API 端点 URL'); return; }
  }

  try {
    const res = await fetch('/api/provider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    const d = await res.json();

    $('apiKeyInput').value = '';
    providerState[providerId] = {
      ...(providerState[providerId] || {}),
      configured: true,
      model,
      ...(providerId === 'custom' ? {
        baseUrl: body.baseUrl,
        format:  body.format,
        name:    body.name,
      } : {}),
    };
    onProviderChange(providerId);
    refreshKeyStatus(true, d.activeProvider || providerId);
  } catch (err) {
    alert('保存失败：' + err.message);
  }
}

async function clearApiKey() {
  const providerId = $('providerSelect').value;
  if (!providerId) { alert('请先选择服务商'); return; }

  try {
    const res = await fetch(`/api/provider/${encodeURIComponent(providerId)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await res.text());
    const d = await res.json();

    if (providerState[providerId]) providerState[providerId].configured = false;
    onProviderChange(providerId);

    const newAp  = d.activeProvider || 'qwen';
    const newCfg = providerState[newAp] || {};
    refreshKeyStatus(newCfg.configured || false, newAp);
  } catch (err) {
    alert('清除失败：' + err.message);
  }
}

async function refreshKeyStatus(configured, activeProvider) {
  if (configured === undefined) {
    try {
      const r = await fetch('/api/key/status');
      const d = await r.json();
      configured     = d.configured;
      activeProvider = d.activeProvider;
    } catch { configured = false; }
  }

  const dot   = $('keyDot');
  const label = $('keyLabel');
  dot.className = 'key-dot' + (configured ? ' active' : '');
  $('btnAiAnalyze').disabled = !configured;

  if (configured && activeProvider) {
    const def   = PROVIDER_DEFS[activeProvider];
    const state = providerState[activeProvider] || {};
    const pname = activeProvider === 'custom'
      ? (state.name || '自定义')
      : (def?.name || activeProvider);
    label.textContent = pname + ' 已就绪';
  } else {
    label.textContent = '未配置 AI';
  }
}

// ── Region crop → base64 (side-by-side: APP | Design) ───

function cropSideBySide(pair, region, padding = 20) {
  const { w, h } = pair.size;
  const x  = Math.max(0, region.x - padding);
  const y  = Math.max(0, region.y - padding);
  const rw = Math.min(w - x, region.w + padding * 2);
  const rh = Math.min(h - y, region.h + padding * 2);

  const GAP = 6, LABEL_H = 18;
  const c = document.createElement('canvas');
  c.width  = rw * 2 + GAP;
  c.height = rh + LABEL_H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#8b949e';
  ctx.font = '11px sans-serif';
  ctx.fillText('APP', 4, 13);
  ctx.fillText('Design', rw + GAP + 4, 13);

  ctx.strokeStyle = '#30363d'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rw + GAP / 2, 0); ctx.lineTo(rw + GAP / 2, c.height);
  ctx.stroke();

  ctx.drawImage(pair.app.canvas,    x, y, rw, rh, 0,        LABEL_H, rw, rh);
  ctx.drawImage(pair.design.canvas, x, y, rw, rh, rw + GAP, LABEL_H, rw, rh);

  if (c.width > 600) {
    const scale = 600 / c.width;
    const sc = document.createElement('canvas');
    sc.width  = 600;
    sc.height = Math.round(c.height * scale);
    sc.getContext('2d').drawImage(c, 0, 0, sc.width, sc.height);
    return sc.toDataURL('image/jpeg', 0.85);
  }
  return c.toDataURL('image/jpeg', 0.85);
}

// ── Call backend /api/analyze ────────────────────────────

async function analyzeRegion(imageBase64) {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64 }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  const data    = await res.json();
  const content = data.content || '';

  const arrMatch = content.match(/\[[\s\S]*?\]/);
  if (arrMatch) {
    try {
      const parsed = JSON.parse(arrMatch[0]);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  const objMatch = content.match(/\{[\s\S]*?\}/);
  if (objMatch) {
    try { return [JSON.parse(objMatch[0])]; } catch {}
  }
  return [];
}

// ── Main orchestrator ────────────────────────────────────

async function runAIAnalysis(pairIdx) {
  if (S.aiRunning) return;
  const pair = S.pairs[pairIdx];
  if (!pair?.diff.result) return;

  S.aiRunning   = true;
  pair.aiStatus = 'running';
  pair.aiIssues = [];
  pair.markers  = pair.markers.filter(m => !m.isAI);

  const btn = $('btnAiAnalyze');
  btn.disabled  = true;
  btn.classList.add('running');
  btn.textContent = '🤖 分析中…';

  renderSidebarItem(pairIdx);
  updateStats();
  renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair);

  const regions = pair.clusters.slice(0, S.maxRegions);

  for (let i = 0; i < regions.length; i++) {
    const region = regions[i];
    renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair, i, regions.length);

    try {
      const imgB64 = cropSideBySide(pair, region);
      const issues = await analyzeRegion(imgB64);

      // Pick the most severe issue from this region (1 result per region)
      const sevRank = { '高': 0, 'high': 0, '中': 1, 'medium': 1, '低': 2, 'low': 2 };
      const realIssues = issues.filter(x => x.type && x.type !== 'None' && x.type !== '无');
      const top = realIssues.sort((a, b) =>
        (sevRank[a.severity] ?? 2) - (sevRank[b.severity] ?? 2)
      )[0] || issues[0];

      if (top) {
        top.regionIdx = i;
        top.region    = region;
        pair.aiIssues.push(top);

        if (top.type && top.type !== 'None' && top.type !== '无') {
          const fracX  = (region.x + region.w / 2) / pair.size.w;
          const fracY  = (region.y + region.h / 2) / pair.size.h;
          const marker = addAIMarker(pair, fracX, fracY, `[${top.type}] ${top.description}`);
          top.markerId = marker.id;
        }
      } else {
        pair.aiIssues.push({
          regionIdx: i, region,
          type: '无', severity: '低',
          description: '该区域未发现明显差异',
          reason: '', suggestion: '',
        });
      }
    } catch (err) {
      pair.aiIssues.push({
        regionIdx: i, region,
        type: 'Error', severity: '低',
        description: `分析失败: ${err.message}`,
        reason: '', suggestion: '',
      });
    }
  }

  pair.aiStatus = 'done';
  S.aiRunning   = false;
  btn.classList.remove('running');
  btn.disabled  = false;
  btn.textContent = '🤖 重新分析';

  renderSidebarItem(pairIdx);
  updateStats();
  renderMarkers();
  renderMarkersList();
  renderAIPanel($('aiIssueList'), $('aiIssueCount'), pair);
}

// ── AI Issues Panel ──────────────────────────────────────

function renderAIPanel(listEl, countEl, pair, loadingIdx, totalRegions) {
  const reanalyzBtn = $('btnReanalyze');

  if (!pair?.diff.result) {
    if (listEl) listEl.innerHTML = '<div class="ai-empty">上传图片后点击控制栏<br>「🤖 AI 分析」开始检查</div>';
    if (countEl) countEl.textContent = '';
    if (reanalyzBtn) reanalyzBtn.style.display = 'none';
    return;
  }

  const issueCount = pair.aiIssues.filter(i =>
    i.type !== 'None' && i.type !== '无' && i.type !== 'Error' &&
    (i.regionIdx == null || i.regionIdx < S.maxRegions)
  ).length;
  if (countEl) {
    countEl.textContent = pair.aiStatus === 'done'
      ? `${issueCount} 个问题`
      : pair.aiStatus === 'running' ? '分析中…' : '';
  }
  if (reanalyzBtn) {
    reanalyzBtn.style.display = pair.aiStatus === 'done' ? 'inline-flex' : 'none';
  }

  if (!listEl) return;

  if (pair.aiStatus === 'running') {
    listEl.innerHTML =
      pair.aiIssues.map((issue, i) => issueHTML(issue, i)).join('') +
      `<div class="ai-loading-row">
        <div class="ai-spinner"></div>
        正在分析区域 ${pair.aiIssues.length + 1} / ${totalRegions || '?'}…
      </div>`;
    return;
  }

  if (!pair.aiStatus) {
    listEl.innerHTML = '<div class="ai-empty">点击控制栏「🤖 AI 分析」按钮，自动识别差异区域并分析原因</div>';
    return;
  }

  const displayIssues = pair.aiIssues.filter(i =>
    i.type !== '无' && i.type !== 'None' && (i.regionIdx == null || i.regionIdx < S.maxRegions)
  );
  if (!displayIssues.length) {
    listEl.innerHTML = '<div class="ai-empty">✅ 未发现明显 UI 差异</div>';
    return;
  }
  listEl.innerHTML = displayIssues.map((issue, i) => issueHTML(issue, i)).join('');
}

// ── Issue card HTML ──────────────────────────────────────

const TYPE_CLASS_MAP = {
  '字体排版': 'typography', 'typography': 'typography',
  '间距':     'spacing',    'spacing':    'spacing',
  '颜色':     'color',      'color':      'color',
  '布局':     'layout',     'layout':     'layout',
  '组件':     'component',  'component':  'component',
  '尺寸':     'size',       'size':       'size',
  '无':       'none',       'none':       'none',
};
const SEV_CLASS_MAP = {
  '高': 'high',   'high':   'high',
  '中': 'medium', 'medium': 'medium',
  '低': 'low',    'low':    'low',
};

function issueHTML(issue, idx) {
  const typeKey = TYPE_CLASS_MAP[issue.type] || TYPE_CLASS_MAP[(issue.type || '').toLowerCase()] || 'none';
  const sevKey  = SEV_CLASS_MAP[issue.severity] || SEV_CLASS_MAP[(issue.severity || '').toLowerCase()] || 'low';
  return `
    <div class="ai-issue-item" data-marker-id="${issue.markerId || ''}">
      <div class="ai-issue-num">${idx + 1}</div>
      <div class="ai-issue-body">
        <div class="ai-issue-top">
          <span class="issue-type-badge ${typeKey}">${escHtml(issue.type || '未知')}</span>
          <span class="sev-badge ${sevKey}">${escHtml(issue.severity || '低')}</span>
        </div>
        <div class="ai-issue-desc">${escHtml(issue.description || '')}</div>
        ${issue.suggestion
          ? `<div class="ai-issue-suggestion">建议：<code>${escHtml(issue.suggestion)}</code></div>`
          : ''}
      </div>
    </div>`;
}
