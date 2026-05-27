import express from 'express';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load .env if present
if (existsSync(join(__dirname, '.env'))) {
  const lines = readFileSync(join(__dirname, '.env'), 'utf-8').split('\n');
  for (const line of lines) {
    const [k, ...rest] = line.split('=');
    if (k && !k.startsWith('#') && rest.length) {
      process.env[k.trim()] = rest.join('=').trim();
    }
  }
}

// ── Provider definitions (sent to client via /api/providers) ──
const PROVIDER_DEFS = {
  qwen: {
    name: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    format: 'openai',
    defaultModel: 'qwen-vl-plus',
    models: [
      { value: 'qwen-vl-plus', label: 'qwen-vl-plus（推荐）' },
      { value: 'qwen-vl-max',  label: 'qwen-vl-max（最强）'  },
    ],
  },
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    format: 'openai',
    defaultModel: 'gpt-4o',
    models: [
      { value: 'gpt-4o',      label: 'GPT-4o（推荐）'     },
      { value: 'gpt-4o-mini', label: 'GPT-4o mini（快速）' },
      { value: 'gpt-4-turbo', label: 'GPT-4 Turbo'         },
    ],
  },
  anthropic: {
    name: 'Anthropic / Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    format: 'anthropic',
    defaultModel: 'claude-sonnet-4-6',
    models: [
      { value: 'claude-opus-4-6',           label: 'Claude Opus 4.6（最强）'  },
      { value: 'claude-sonnet-4-6',         label: 'Claude Sonnet 4.6（推荐）' },
      { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5（快速）'  },
    ],
  },
  custom: {
    name: '自定义',
    baseUrl: '',
    format: 'openai',
    defaultModel: '',
    models: [],
  },
};

// ── Config file ──────────────────────────────────────────
const CONFIG_FILE = join(__dirname, 'config.local.json');

function defaultConfig() {
  return {
    activeProvider: 'qwen',
    providers: {
      qwen:      { apiKey: '', model: 'qwen-vl-plus'     },
      openai:    { apiKey: '', model: 'gpt-4o'           },
      anthropic: { apiKey: '', model: 'claude-sonnet-4-6' },
      custom:    { apiKey: '', model: '', baseUrl: '', format: 'openai', name: '自定义' },
    },
  };
}

let config = defaultConfig();

function loadConfig() {
  if (!existsSync(CONFIG_FILE)) return;
  try {
    const saved = JSON.parse(readFileSync(CONFIG_FILE, 'utf-8'));
    if (saved.activeProvider) config.activeProvider = saved.activeProvider;
    if (saved.providers) {
      for (const k of Object.keys(saved.providers)) {
        config.providers[k] = { ...config.providers[k], ...saved.providers[k] };
      }
    }
    // Migrate old single-key format
    if (saved.apiKey && !config.providers.qwen.apiKey) {
      config.providers.qwen.apiKey = saved.apiKey;
      config.activeProvider = 'qwen';
    }
  } catch {}
}

function saveConfig() {
  writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

loadConfig();

// Backward-compat: honour QWEN_API_KEY env var
if (process.env.QWEN_API_KEY && !config.providers.qwen.apiKey) {
  config.providers.qwen.apiKey = process.env.QWEN_API_KEY;
  config.activeProvider = 'qwen';
}

// ── Express app ──────────────────────────────────────────
const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(express.static(join(__dirname, 'public'), {
  etag: false,
  setHeaders: (res) => { res.set('Cache-Control', 'no-store'); },
}));

// ── GET /api/providers ───────────────────────────────────
app.get('/api/providers', (req, res) => {
  const result = {};
  for (const [id, def] of Object.entries(PROVIDER_DEFS)) {
    const pc = config.providers[id] || {};
    result[id] = {
      ...def,
      configured: !!(pc.apiKey),
      model: pc.model || def.defaultModel,
      ...(id === 'custom' ? {
        baseUrl: pc.baseUrl || '',
        format:  pc.format  || 'openai',
        name:    pc.name    || '自定义',
      } : {}),
    };
  }
  res.json({ providers: result, activeProvider: config.activeProvider });
});

// ── POST /api/provider — save one provider's config ──────
app.post('/api/provider', (req, res) => {
  const { providerId, apiKey, model, baseUrl, format, name } = req.body;
  if (!providerId || !PROVIDER_DEFS[providerId]) {
    return res.status(400).json({ error: 'invalid providerId' });
  }
  if (!config.providers[providerId]) config.providers[providerId] = {};
  if (apiKey !== undefined) config.providers[providerId].apiKey = String(apiKey).trim();
  if (model)                config.providers[providerId].model  = String(model).trim();
  if (providerId === 'custom') {
    if (baseUrl !== undefined) config.providers.custom.baseUrl = String(baseUrl).trim();
    if (format  !== undefined) config.providers.custom.format  = String(format);
    if (name    !== undefined) config.providers.custom.name    = String(name).trim();
  }
  if (config.providers[providerId].apiKey) config.activeProvider = providerId;
  saveConfig();
  res.json({ ok: true, activeProvider: config.activeProvider });
});

// ── DELETE /api/provider/:id — clear a provider's key ───
app.delete('/api/provider/:id', (req, res) => {
  const { id } = req.params;
  if (!config.providers[id]) return res.status(400).json({ error: 'invalid provider' });
  config.providers[id].apiKey = '';
  if (config.activeProvider === id) {
    const next = Object.keys(config.providers).find(k => config.providers[k].apiKey);
    config.activeProvider = next || 'qwen';
  }
  saveConfig();
  res.json({ ok: true, activeProvider: config.activeProvider });
});

// ── GET /api/key/status — backward compat ────────────────
app.get('/api/key/status', (req, res) => {
  const ap  = config.activeProvider;
  const pc  = config.providers[ap] || {};
  const def = PROVIDER_DEFS[ap]   || {};
  res.json({
    configured:     !!(pc.apiKey),
    activeProvider: ap,
    providerName:   ap === 'custom' ? (pc.name || '自定义') : (def.name || ap),
    model:          pc.model || def.defaultModel || '',
  });
});

// ── POST /api/key — backward compat (Qwen only) ──────────
app.post('/api/key', (req, res) => {
  const { key, model } = req.body;
  if (!key) return res.status(400).json({ error: 'key required' });
  config.providers.qwen.apiKey = String(key).trim();
  if (model) config.providers.qwen.model = String(model).trim();
  config.activeProvider = 'qwen';
  saveConfig();
  res.json({ ok: true });
});
app.delete('/api/key', (req, res) => {
  config.providers.qwen.apiKey = '';
  if (config.activeProvider === 'qwen') {
    const next = Object.keys(config.providers).find(k => config.providers[k].apiKey);
    config.activeProvider = next || 'qwen';
  }
  saveConfig();
  res.json({ ok: true });
});

// ── System prompt ────────────────────────────────────────
const SYSTEM_PROMPT = `你是一名专业的 UI 走查专家，请全面对比 APP 截图（左侧）与设计稿（右侧）的差异。

请检查以下 6 个维度：
1. 字体排版：字号大小、字重、行高、字体样式是否一致
2. 颜色：文字颜色、背景色、按钮色、图标颜色是否一致
3. 间距：内边距、外边距、元素间距是否符合设计
4. 布局：元素对齐方式、位置偏移是否正确
5. 尺寸：元素宽高、图片大小是否与设计一致
6. 组件：组件类型、状态、图标形状是否匹配

返回 JSON 数组，找到几个问题写几个（最多 4 个），没有问题返回空数组 []。
格式严格如下，只输出 JSON 不要其他文字：
[{"type":"字体排版|颜色|间距|布局|尺寸|组件","severity":"高|中|低","description":"具体描述这个差异","reason":"可能的原因","suggestion":"修改建议，如 color: #333 或 margin-top: 16px"}]`;

// ── POST /api/analyze ────────────────────────────────────
app.post('/api/analyze', async (req, res) => {
  const ap  = config.activeProvider;
  const pc  = config.providers[ap] || {};
  const def = PROVIDER_DEFS[ap]   || {};

  if (!pc.apiKey) {
    return res.status(401).json({ error: '未配置 API Key，请在设置面板中配置。' });
  }

  const { imageBase64, prompt } = req.body;
  if (!imageBase64) return res.status(400).json({ error: 'imageBase64 required' });

  const model   = pc.model || def.defaultModel || '';
  const sysText = prompt || SYSTEM_PROMPT;
  const format  = ap === 'custom' ? (pc.format || 'openai') : def.format;
  const baseUrl = ap === 'custom' ? pc.baseUrl : def.baseUrl;

  try {
    let content = '';

    if (format === 'anthropic') {
      // Strip data URL prefix — Anthropic needs raw base64
      const b64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const r = await fetch(`${baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'x-api-key':         pc.apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type':      'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 800,
          messages: [{
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
              { type: 'text',  text: sysText },
            ],
          }],
        }),
      });
      if (!r.ok) {
        const t = await r.text();
        return res.status(r.status).json({ error: `Anthropic API ${r.status}: ${t}` });
      }
      const d = await r.json();
      content = d.content?.[0]?.text || '';

    } else {
      // OpenAI-compatible (Qwen, OpenAI, Custom openai-format)
      const r = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${pc.apiKey}`,
          'Content-Type':  'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 800,
          messages: [{
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: imageBase64 } },
              { type: 'text',      text: sysText },
            ],
          }],
        }),
      });
      if (!r.ok) {
        const t = await r.text();
        return res.status(r.status).json({ error: `API ${r.status}: ${t}` });
      }
      const d = await r.json();
      content = d.choices?.[0]?.message?.content || '';
    }

    res.json({ content });

  } catch (err) {
    res.status(500).json({ error: `请求失败: ${err.message}` });
  }
});

// ── Start ────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3000', 10);
app.listen(PORT, () => {
  console.log(`\n  UI Checker v3.1  →  http://localhost:${PORT}\n`);
  const ap = config.activeProvider;
  const pc = config.providers[ap] || {};
  if (pc.apiKey) {
    const name = PROVIDER_DEFS[ap]?.name || ap;
    console.log(`  [✓] Active: ${name} · ${pc.model}\n`);
  } else {
    console.log('  [i] No API key configured. Enter your key in the Settings panel.\n');
  }
});
