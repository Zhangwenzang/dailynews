#!/usr/bin/env bash
# launchd-wrapper.sh — launchd 调用的入口脚本
# 先运行今日生成，再做补漏检查

set -euo pipefail

export PATH="/Users/zhangwencang/.nvm/versions/node/v24.12.0/bin:$PATH"
export https_proxy="${https_proxy:-http://127.0.0.1:7897}"
export http_proxy="${http_proxy:-http://127.0.0.1:7897}"
export PROXY_URL="${PROXY_URL:-http://127.0.0.1:7897}"

# 从用户 shell 环境文件读取 API key（launchd 不继承用户环境变量）
if [[ -z "${ANTHROPIC_AUTH_TOKEN:-}" && -z "${ANTHROPIC_API_KEY:-}" ]]; then
    source ~/.zshrc 2>/dev/null || source ~/.bash_profile 2>/dev/null || true
fi

# 从 .env 补充剩余变量
ENV_FILE="$SCRIPT_DIR/.env"
[[ -f "$ENV_FILE" ]] && source "$ENV_FILE"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LOG="$SCRIPT_DIR/logs/launchd.log"

echo "==============================" >> "$LOG"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] launchd 触发执行" >> "$LOG"

# 生成今日 digest
"$SCRIPT_DIR/generate-digest.sh" >> "$LOG" 2>&1 || true

# 补漏最近 3 天
"$SCRIPT_DIR/catchup.sh" "$(date -v-3d +%Y-%m-%d)" >> "$LOG" 2>&1 || true

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 执行完毕" >> "$LOG"
