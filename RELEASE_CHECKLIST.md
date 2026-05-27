# UI Checker 发布前检查清单

每次版本更新、代码修改后，打包前按此清单逐项检查。

---

## 1. 版本号同步

版本号分散在以下 **5 个位置**，必须全部同步修改：

| 文件 | 位置 | 示例 |
|------|------|------|
| `package.json` | `"version"` 字段 | `"version": "3.1.0"` |
| `public/index.html` | `<title>` 标签 | `UI Checker v3.1 — AI 视觉分析` |
| `public/index.html` | Header badge | `<span class="badge">v3.1</span>` |
| `public/js/export.js` | PDF 导出水印文字 | `UI Checker v3.1` |
| `server.js` | 启动日志 | `UI Checker v3.1 → http://localhost:3000` |
| `run.command` | 启动提示文字 | `UI Checker v3.1 启动中...` |

**检查命令**（在项目目录下执行，输出结果应全部一致）：

```bash
grep -rn "v3\." public/index.html public/js/export.js server.js run.command package.json
```

---

## 2. 文件夹重命名后的检查

若修改了项目文件夹名称，检查以下内容：

- [ ] `run.command` 使用 `cd "$(dirname "$0")"` 定位目录，无需修改
- [ ] `server.js` 使用 `import.meta.url` 动态计算路径，无需修改
- [ ] 确认 `node_modules` 在新目录下存在（若不存在，执行 `npm install`）

---

## 3. API Key 安全检查

打包前确认以下文件/内容**不被打包**：

- [ ] `config.local.json` — 存储用户 API Key，必须排除
- [ ] `.env` — 如存在，必须排除
- [ ] 源码中无硬编码 Key（运行下方命令，应无实际 Key 输出）：

```bash
grep -rn "sk-\|Bearer [a-zA-Z0-9]" public/ server.js
```

---

## 4. 服务器启动验证

打包前必须本地跑通：

```bash
# 1. 进入项目目录
cd /path/to/UI_Checker_V3.1

# 2. 启动服务器
node server.js

# 3. 新开终端，验证首页可访问（应返回 200）
curl -o /dev/null -w "%{http_code}" http://localhost:3000/

# 4. 验证 API 路由可用（应返回 JSON）
curl http://localhost:3000/api/providers
```

> 若返回 `Cannot GET /`：检查是否有旧进程占用 3000 端口。
> 
> ```bash
> lsof -i :3000        # 查看占用端口的进程
> kill <PID>           # 杀掉旧进程后重新启动
> ```

---

## 5. 打包命令

确认上述检查全部通过后，执行：

```bash
cd /path/to/父目录

zip -r UI_Checker_V3.x_share.zip UI_Checker_V3.x/ \
  --exclude "UI_Checker_V3.x/node_modules/*" \
  --exclude "UI_Checker_V3.x/config.local.json" \
  --exclude "UI_Checker_V3.x/.env" \
  --exclude "UI_Checker_V3.x/.DS_Store" \
  --exclude "*/.DS_Store"
```

**确认包内文件**（检查关键文件是否在包内，敏感文件是否被排除）：

```bash
unzip -l UI_Checker_V3.x_share.zip | grep -E "config|\.env|node_modules"
# 应无输出（表示这些敏感文件未被打包）
```

---

## 6. 快速检查脚本（可选）

将以下命令保存为一次性检查：

```bash
#!/bin/bash
VERSION="v3.1"
echo "=== 版本号检查 ==="
grep -n "$VERSION" public/index.html public/js/export.js server.js run.command package.json

echo ""
echo "=== API Key 安全检查 ==="
grep -rn "sk-\|apiKey.*[a-zA-Z0-9]\{20\}" public/ server.js && echo "⚠️  发现疑似 Key" || echo "✅ 未发现硬编码 Key"

echo ""
echo "=== 静态文件检查 ==="
[ -f "public/index.html" ] && echo "✅ index.html 存在" || echo "❌ index.html 缺失"
[ -d "node_modules" ]      && echo "✅ node_modules 存在" || echo "⚠️  node_modules 缺失，需运行 npm install"
```
