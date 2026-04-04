#!/usr/bin/env bash
# generate-digest.sh — 生成指定日期的 AI Builders Digest Markdown 文件
# 用法: ./generate-digest.sh [YYYY-MM-DD]  （默认今天）

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
FORMAT_SCRIPT="$SCRIPT_DIR/format-digest.js"
FETCH_SCRIPT="$SCRIPT_DIR/fetch-feeds.js"
TRANSLATE_SCRIPT="$SCRIPT_DIR/translate-content.js"
LOG_DIR="$SCRIPT_DIR/logs"

mkdir -p "$LOG_DIR"

# 设置代理（macOS 系统代理，Node.js 原生 fetch 不支持 proxy env，所以用自定义脚本）
export PROXY_URL="${PROXY_URL:-http://127.0.0.1:7897}"

# 目标日期（默认今天）
TARGET_DATE="${1:-$(date +%Y-%m-%d)}"

# 解析年月和 ISO 周次
YEAR_MONTH=$(date -j -f "%Y-%m-%d" "$TARGET_DATE" "+%Y-%m" 2>/dev/null || date -d "$TARGET_DATE" "+%Y-%m")
WEEK_NUM=$(date -j -f "%Y-%m-%d" "$TARGET_DATE" "+%V" 2>/dev/null || date -d "$TARGET_DATE" "+%V")
WEEK_DIR="week-${WEEK_NUM}"

# 目标路径
OUTPUT_DIR="$PROJECT_DIR/$YEAR_MONTH/$WEEK_DIR"
OUTPUT_FILE="$OUTPUT_DIR/$TARGET_DATE.md"

# 检查是否已存在
if [[ -f "$OUTPUT_FILE" ]]; then
    echo "[跳过] $OUTPUT_FILE 已存在"
    exit 0
fi

# 创建目录
mkdir -p "$OUTPUT_DIR"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 正在为 $TARGET_DATE 生成 digest..." | tee -a "$LOG_DIR/generate.log"

# 获取原始 JSON 数据（使用支持代理的脚本）
DIGEST_JSON=$(node "$FETCH_SCRIPT" 2>/dev/null) || {
    echo "[错误] 获取 feed 数据失败" | tee -a "$LOG_DIR/generate.log"
    exit 1
}

# 检查是否有内容
STATS=$(echo "$DIGEST_JSON" | node -e "const d=JSON.parse(require('fs').readFileSync('/dev/stdin','utf8'));console.log(JSON.stringify(d.stats||{}))")
PODCAST_COUNT=$(echo "$STATS" | node -e "console.log(JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).podcastEpisodes||0)")
X_COUNT=$(echo "$STATS" | node -e "console.log(JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).xBuilders||0)")
BLOG_COUNT=$(echo "$STATS" | node -e "console.log(JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).blogPosts||0)")

if [[ "$PODCAST_COUNT" == "0" && "$X_COUNT" == "0" && "$BLOG_COUNT" == "0" ]]; then
    echo "[跳过] $TARGET_DATE 没有新内容" | tee -a "$LOG_DIR/generate.log"
    exit 0
fi

# AI 翻译（生成中文摘要，无 API key 时自动跳过）
DIGEST_JSON=$(echo "$DIGEST_JSON" | node "$TRANSLATE_SCRIPT" 2>>"$LOG_DIR/generate.log") || {
    echo "[警告] 翻译步骤失败，使用原始数据继续" | tee -a "$LOG_DIR/generate.log"
}

# 格式化为 Markdown
echo "$DIGEST_JSON" | node "$FORMAT_SCRIPT" "$TARGET_DATE" > "$OUTPUT_FILE" || {
    echo "[错误] format-digest.js 执行失败" | tee -a "$LOG_DIR/generate.log"
    rm -f "$OUTPUT_FILE"
    exit 1
}

FILE_SIZE=$(wc -c < "$OUTPUT_FILE" | tr -d ' ')
echo "[完成] $OUTPUT_FILE ($FILE_SIZE bytes)" | tee -a "$LOG_DIR/generate.log"
echo "  - Builders: $X_COUNT, Podcasts: $PODCAST_COUNT, Blogs: $BLOG_COUNT"

# 重新构建 digest.html（自包含日报查看器）
python3 "$SCRIPT_DIR/build_manifest.py" >> "$LOG_DIR/generate.log" 2>&1 || {
    echo "[警告] digest.html 构建失败，不影响日报生成" | tee -a "$LOG_DIR/generate.log"
}
