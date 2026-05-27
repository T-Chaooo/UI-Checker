#!/bin/bash

# ── 切换到脚本所在目录（双击时工作目录可能不对）──
cd "$(dirname "$0")"

# ── 检查 Node.js ──────────────────────────────────
if ! command -v node &> /dev/null; then
  osascript -e 'display alert "缺少 Node.js" message "请先安装 Node.js（https://nodejs.org），然后再运行此程序。" as critical'
  exit 1
fi

# ── 安装依赖（首次或 package.json 变更后）────────
if [ ! -d "node_modules" ]; then
  echo "📦 首次运行，正在安装依赖..."
  npm install
fi

# ── 启动服务器 ────────────────────────────────────
echo ""
echo "  ✅ UI Checker v3.1 启动中..."
echo "  🌐 浏览器将自动打开 http://localhost:3000"
echo ""
echo "  关闭此窗口即可停止服务器。"
echo "─────────────────────────────────────────────"

# 延迟 1.5 秒后打开浏览器（等服务器就绪）
(sleep 1.5 && open "http://localhost:3000") &

npm start
